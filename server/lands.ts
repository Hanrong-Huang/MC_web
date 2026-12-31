// The homes behind the rifts (src/rifts/home), one text for each player and rift.
// The server doesn't look into them: it checks sizes, keeps them, and hands them
// back. They are not part of the world's data, because they are large and only
// their owner ever asks for one: an adapter reads one when it is asked for and
// writes down those that changed together with the players.
//
// What is in a home's chests and what is in the player's bag must change
// together, so the last part of a home brings the player's save with it, and
// neither counts without the other.

import type { ClientMsg, LandId, ServerMsg } from '../src/net/protocol';

/** A home as it is stored: its changed chunks (base64) and everything else in one JSON text. */
export interface LandDoc { rest: string; world: Record<string, string> }

export const LAND_ID = /^[a-z]{2,16}$/;
const CHUNK = /^-?\d{1,6},-?\d{1,6}$/, BLOB = /^[A-Za-z0-9+/=]*$/;
/** the most one home may take, its text without the chunks, one chunk, and how many of those */
export const MAX_LAND = 1_200_000, MAX_REST = 260_000, MAX_BLOB = 180_000, MAX_CHUNKS = 1200;
/** characters of chunks in one message */
const PART = 300_000;

export const landKey = (name: string, id: string): string => `${name}|${id}`;
export const readLand = (text: string): LandDoc => {
  const d = JSON.parse(text) as LandDoc;
  if (typeof d?.rest !== 'string' || !d.world || typeof d.world !== 'object') throw new Error('not a home');
  return d;
};

type Put = Extract<ClientMsg, { t: 'land'; op: 'put' }>;

export class Lands {
  /** those asked for or changed since, while their owner is here */
  private docs = new Map<string, LandDoc | null>();
  /** ... and the number each was last taken in under */
  private at = new Map<string, number>();
  /** parts of one that is still on its way: by connection */
  private parts = new Map<number, { id: LandId; n: number; set: Record<string, string>; gone: string[]; size: number }>();
  /** changed since the adapter last wrote them down */
  readonly dirty = new Set<string>();
  /** taken in, but not on the disk yet: who waits for word of it */
  private waiting: { c: number; id: LandId; n: number }[] = [];

  /** `read`: a stored home, or undefined; it throws when there is one that can't be read. */
  constructor(private read: (key: string) => string | undefined) {}

  private get(key: string): LandDoc | null {
    let d = this.docs.get(key);
    if (d === undefined) { const text = this.read(key); d = text === undefined ? null : readLand(text); this.docs.set(key, d); }
    return d;
  }
  /** What the adapter writes down. */
  text(key: string): string | undefined { const d = this.docs.get(key); return d ? JSON.stringify(d) : undefined; }

  /** The messages that carry a home to its owner. */
  tell(name: string, id: LandId): ServerMsg[] {
    let d: LandDoc | null;
    try { d = this.get(landKey(name, id)); } catch { return [{ t: 'land', op: 'is', id, bad: true }]; }
    if (!d) return [{ t: 'land', op: 'is', id, none: true }];
    const out: ServerMsg[] = [];
    let set: Record<string, string> = {}, size = 0;
    for (const k in d.world) {
      if (size && size + d.world[k].length > PART) { out.push({ t: 'land', op: 'is', id, set }); set = {}; size = 0; }
      set[k] = d.world[k]; size += d.world[k].length;
    }
    out.push({ t: 'land', op: 'is', id, set, rest: d.rest });
    return out;
  }

  /** A part of a home. Null: more is to come. Otherwise: it can't be taken, or it is whole (`keep` makes it count). */
  take(c: number, name: string, m: Put): null | { no: 'big' | 'bad' } | { keep: () => void } {
    if (!LAND_ID.test(m.id) || !Number.isInteger(m.n)) return { no: 'bad' };
    let p = this.parts.get(c);
    if (!p || p.id !== m.id || p.n !== m.n) this.parts.set(c, p = { id: m.id, n: m.n, set: {}, gone: [], size: 0 });
    const drop = (no: 'big' | 'bad'): { no: 'big' | 'bad' } => { this.parts.delete(c); return { no }; };
    if (m.set !== undefined) {
      if (!m.set || typeof m.set !== 'object' || Array.isArray(m.set)) return drop('bad');
      for (const k in m.set) {
        const v: unknown = m.set[k];
        if (!CHUNK.test(k) || typeof v !== 'string' || !BLOB.test(v)) return drop('bad');
        if (v.length > MAX_BLOB || (p.size += v.length) > MAX_LAND) return drop('big');
        p.set[k] = v;
      }
    }
    if (Array.isArray(m.gone)) for (const k of m.gone.slice(0, MAX_CHUNKS)) if (typeof k === 'string') p.gone.push(k);
    if (m.rest === undefined) return null;
    this.parts.delete(c);
    if (typeof m.rest !== 'string' || m.rest[0] !== '{') return { no: 'bad' };
    if (m.rest.length > MAX_REST) return { no: 'big' };
    const key = landKey(name, m.id);
    let old: LandDoc | null;
    // (a few new chunks only go onto the home they were cut from; nor onto one that nobody could read)
    try { old = this.get(key); } catch { old = null; if (!m.whole) return { no: 'bad' }; }
    if (!m.whole && (!old || !Number.isInteger(m.from) || (m.from as number) > (this.at.get(key) ?? 0))) return { no: 'bad' };
    const world: Record<string, string> = Object.create(null) as Record<string, string>;
    if (!m.whole && old) for (const k in old.world) world[k] = old.world[k];
    for (const k of p.gone) delete world[k];
    for (const k in p.set) world[k] = p.set[k];
    let size = m.rest.length, n = 0;
    for (const k in world) { size += world[k].length + k.length + 6; n++; }
    if (size > MAX_LAND || n > MAX_CHUNKS) return { no: 'big' };
    const rest = m.rest, id = m.id, q = m.n;
    return { keep: () => { this.docs.set(key, { rest, world }); this.at.set(key, q); this.dirty.add(key); this.waiting.push({ c, id, n: q }); } };
  }

  /** All that was changed is written down: tell the owners, and forget the homes of those who have left. */
  stored(here: (name: string) => boolean, ok: (c: number, id: LandId, n: number) => void): void {
    this.dirty.clear();
    for (const w of this.waiting.splice(0)) ok(w.c, w.id, w.n);
    for (const key of [...this.docs.keys()]) if (!here(key.slice(0, key.indexOf('|')))) { this.docs.delete(key); this.at.delete(key); }
  }
  gone(c: number): void { this.parts.delete(c); }
}
