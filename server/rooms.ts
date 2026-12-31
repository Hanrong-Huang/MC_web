// Friends in a rift together. Whoever goes in by a gate opens a room there;
// others who come through the same gate join it, up to four. The server only
// knows who is in which room and who leads it (the member who has been there
// longest without a break), and passes on what they tell one another. What it
// means is the games' business (src/rifts/together): a rift is nobody's land,
// and nothing in it is stored here.

import { ROOM_MAX, type ServerMsg } from '../src/net/protocol';

const RIFTS = new Set(['city', 'ink', 'clock', 'giant', 'patch']);
/** two people came through the same gate when these stand so near each other */
const SAME_GATE = 32;
/** the longest thing they may tell one another, as text */
const LONGEST = 16_000;

export interface Member { id: number; name: string; away: number; joined: boolean }
interface Room<C> { n: number; id: string; at: { x: number; z: number; d: string }; who: C[]; /** its boss is beaten: nobody new */ shut: boolean }

export class Rooms<C extends Member> {
  private rooms: Room<C>[] = [];
  private next = 1;
  constructor(private send: (c: C, m: ServerMsg) => void) {}

  of(c: C): number { return this.room(c)?.n ?? 0; }
  private room(c: C): Room<C> | undefined { return this.rooms.find((r) => r.who.includes(c)); }

  /** Through a gate. `only`: join friends if there are any, but open nothing.
   *  `back`: the room this game was in before its session was lost. */
  enter(c: C, raw: { id?: unknown; x?: unknown; z?: unknown; d?: unknown; only?: unknown; back?: unknown }): void {
    const { id, x, z, d } = raw;
    if (typeof id !== 'string' || !RIFTS.has(id) || !Number.isFinite(x) || !Number.isFinite(z) || typeof d !== 'string' || d.length > 12) return;
    this.leave(c);
    const near = this.rooms.filter((r) => r.id === id && r.who.length < ROOM_MAX && (!r.shut || r.n === raw.back) && r.at.d === d && Math.hypot(r.at.x - (x as number), r.at.z - (z as number)) < SAME_GATE);
    let r = near.find((q) => q.n === raw.back) ?? near[0];
    if (!r) {
      if (raw.only) { this.send(c, { t: 'rift', n: 0, id, lead: 0, who: [] }); return; }
      r = { n: this.next++, id, at: { x: x as number, z: z as number, d }, who: [], shut: false };
      this.rooms.push(r);
    }
    r.who.push(c);
    this.tell(r);
  }

  leave(c: C): void {
    const r = this.room(c);
    if (!r) return;
    r.who.splice(r.who.indexOf(c), 1);
    if (r.who.length) this.tell(r); else this.rooms.splice(this.rooms.indexOf(r), 1);
  }

  /** Its leader says that nobody new should come in. */
  shut(c: C): void { const r = this.room(c); if (r && this.lead(r) === c) r.shut = true; }

  /** Somebody's connection dropped, or is back. Whoever was away has missed
   *  what happened meanwhile, so they come back at the end of the line. */
  changed(c: C): void {
    const r = this.room(c);
    if (!r) return;
    if (c.away) { r.who.splice(r.who.indexOf(c), 1); r.who.push(c); }
    this.tell(r);
  }

  /** Pass on what one tells the others, or one of them. */
  pass(from: C, msg: unknown, to?: unknown): void {
    const r = this.room(from);
    if (!r || !Array.isArray(msg) || JSON.stringify(msg).length > LONGEST) return;
    for (const c of r.who) if (c !== from && !c.away && (to === undefined || c.id === to)) this.send(c, { t: 'rm', from: from.id, m: msg });
  }

  private lead(r: Room<C>): C | undefined { return r.who.find((c) => !c.away); }
  private tell(r: Room<C>): void {
    const msg: ServerMsg = { t: 'rift', n: r.n, id: r.id, lead: this.lead(r)?.id ?? 0, who: r.who.map((c) => ({ id: c.id, name: c.name, ...(c.away ? { away: true as const } : {}) })) };
    for (const c of r.who) if (!c.away) this.send(c, msg);
  }
}
