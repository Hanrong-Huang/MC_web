// The homes behind the rifts in a shared world: each is kept by the server, for
// its owner alone. It is asked for before the first step in, and what changes
// goes back in small parts (only the chunks that are new), always together
// with the player's things: a chest in there and the bag never disagree.
// See server/lands.ts for the other end.

import { b64ToU8, u8ToB64, type LandSave } from '../engine/Persistence';
import { landWhole } from '../engine/SaveCheck';
import type { ClientMsg, PlayerSave, ServerMsg } from './protocol';

export interface LandLine { readonly open: boolean; send(m: ClientMsg): boolean }
type Told = Extract<ServerMsg, { t: 'land' }>;
/** characters of chunks in one message */
const PART = 300_000, WAIT = 12_000;

interface Home {
  /** as the server surely has it, and the number it was stored under (0: as it was handed over) */
  safe: LandSave | null; n: number;
  /** sent on this line and not answered yet, oldest first */
  sent: { n: number; land: LandSave }[];
  /** the next one goes as a whole */
  whole: boolean;
}

export class LandSync {
  private homes = new Map<string, Home>();
  private asks = new Map<string, { set: Record<string, Uint8Array>; done: (l: LandSave | null) => void; no: (e: Error) => void }>();
  private n = 0;
  /** a home was stored, or could not be */
  onStored: (id: string, land: LandSave) => void = () => { /* nobody asked */ };
  onRefused: (id: string, why: 'big' | 'bad' | 'slow') => void = () => { /* nobody asked */ };

  constructor(private line: LandLine) {}

  /** The home as the server has it; null when there is none yet. Throws when it can't be had now: then nobody may go in. */
  fetch(id: string): Promise<LandSave | null> {
    return new Promise((done, no) => {
      const end = (): void => { clearTimeout(t); this.asks.delete(id); };
      const t = setTimeout(() => { end(); no(new Error('no answer')); }, WAIT);
      this.asks.set(id, { set: {}, done: (l) => { end(); done(l); }, no: (e) => { end(); no(e); } });
      if (!this.line.send({ t: 'land', op: 'get', id })) { end(); no(new Error('not connected')); }
    });
  }

  /** Send what is new in `land`, and `save` with it. False: we are offline, try again later. */
  put(id: string, land: LandSave, save: PlayerSave): boolean {
    if (!this.line.open) return false;
    let h = this.homes.get(id);
    if (!h) this.homes.set(id, h = { safe: null, n: 0, sent: [], whole: true });
    const last = h.sent[h.sent.length - 1], base = h.whole ? null : last?.land ?? h.safe, from = last?.n ?? h.n, n = ++this.n;
    const { world, ...rest } = land, head = { t: 'land', op: 'put', id, n } as const;
    const gone = base ? Object.keys(base.world).filter((k) => !(k in world)) : [];
    let set: Record<string, string> = {}, size = 0;
    const mark = base ? { from } : { whole: true as const };
    for (const k in world) {
      if (base && base.world[k] === world[k]) continue; // (a chunk nobody touched is the very same blob)
      const b = u8ToB64(world[k]);
      if (size && size + b.length > PART) { this.line.send({ ...head, ...mark, set }); set = {}; size = 0; }
      set[k] = b; size += b.length;
    }
    h.sent.push({ n, land }); h.whole = false;
    return this.line.send({ ...head, ...mark, set, ...(gone.length ? { gone } : {}), rest: JSON.stringify(rest), save });
  }

  /** The line broke: what was on its way may or may not have arrived. */
  lost(): void {
    for (const h of this.homes.values()) h.sent.length = 0;
    for (const a of [...this.asks.values()]) a.no(new Error('not connected'));
  }

  /** A message from the server: true when it was for us. */
  handle(m: ServerMsg): boolean {
    if (m.t !== 'land') return false;
    if (m.op === 'is') { this.comes(m); return true; }
    const h = this.homes.get(m.id), i = h?.sent.findIndex((s) => s.n === m.n) ?? -1;
    if (!h || i < 0) return true;
    if (m.op === 'ok') { const s = h.sent[i]; h.sent.splice(0, i + 1); h.safe = s.land; h.n = s.n; this.onStored(m.id, s.land); } else {
      // (what was sent after it was built on it, so it goes again too)
      h.sent.length = i; h.whole ||= m.why === 'bad';
      this.onRefused(m.id, m.why);
    }
    return true;
  }
  private comes(m: Extract<Told, { op: 'is' }>): void {
    const a = this.asks.get(m.id);
    if (!a) return;
    if (m.bad) { a.no(new Error('it can\'t be read')); return; }
    if (m.none) { this.homes.set(m.id, { safe: null, n: 0, sent: [], whole: true }); a.done(null); return; }
    try {
      for (const k in m.set) a.set[k] = b64ToU8(m.set[k]);
      if (m.rest === undefined) return;
      const land = { ...(JSON.parse(m.rest) as Omit<LandSave, 'world'>), world: a.set } as LandSave;
      if (!landWhole(land)) throw new Error('part of it is missing');
      this.homes.set(m.id, { safe: land, n: 0, sent: [], whole: false });
      a.done(land);
    } catch (err) { a.no(err as Error); }
  }
}
