// Friends in the same rift: the room on the server (server/rooms.ts), who is in
// it, who leads, and the way to tell them something. What is told is Party.ts's
// business; this knows only the line.

import type { ClientMsg, Dim, ServerMsg } from '../../net/protocol';

export interface Line { id: number; open: boolean; name: string; send(m: ClientMsg): boolean }
export interface Friend { id: number; name: string; away: boolean }
/** something told: what it is, and what goes with it */
export type Told = [string, ...unknown[]];

export class Band {
  /** the room (0: in none) and the rift it is in */
  n = 0;
  id = '';
  private lead_ = 0;
  who: Friend[] = [];
  /** who listens: the run you are in */
  onTold: ((from: number, t: Told) => void) | null = null;
  onWho: (() => void) | null = null;
  private at: { id: string; x: number; z: number; d: Dim } | null = null;
  private wait: ((n: number) => void) | null = null;
  /** told before anybody listened */
  private early: [number, Told][] = [];

  constructor(readonly line: Line) {}

  get me(): number { return this.line.id; }
  /** Do you lead? Alone you do, and while your line is down: then your own game has to go on by itself. */
  get leads(): boolean { return !this.line.open || !this.lead_ || this.lead_ === this.me || !this.friends.length; }
  get lead(): number { return this.leads ? this.me : this.lead_; }
  /** the others who are there now */
  get friends(): Friend[] { return this.line.open ? this.who.filter((w) => w.id !== this.me && !w.away) : []; }

  /** Go in by a gate: joins whoever is in there, else opens a room (unless `only`). The number of the room; 0 when there is nobody. */
  join(id: string, at: { x: number; z: number; dim: Dim }, only: boolean): Promise<number> {
    this.at = { id, x: at.x, z: at.z, d: at.dim };
    this.early.length = 0;
    return new Promise((done) => {
      const t = setTimeout(() => { this.wait = null; done(0); }, 4000);
      this.wait = (n) => { clearTimeout(t); this.wait = null; done(n); };
      if (!this.line.send({ t: 'rift', op: 'in', id, x: at.x, z: at.z, d: at.dim, ...(only ? { only: true } : {}) })) this.wait(0);
    });
  }
  leave(): void {
    if (this.n || this.at) this.line.send({ t: 'rift', op: 'out' });
    this.n = this.lead_ = 0; this.who = []; this.at = null; this.early.length = 0;
  }
  /** Its boss is beaten: whoever comes now opens a new one. */
  shut(): void { if (this.leads) this.line.send({ t: 'rift', op: 'shut' }); }

  tell(t: Told, to?: number): void { if (this.friends.length) this.line.send({ t: 'rm', m: t, ...(to === undefined ? {} : { to }) }); }

  /** A message from the server: true when it was for us. */
  handle(m: ServerMsg): boolean {
    if (m.t === 'rm') { if (this.onTold) this.onTold(m.from, m.m as Told); else if (this.early.length < 200) this.early.push([m.from, m.m as Told]); return true; }
    if (m.t !== 'rift') return false;
    this.n = m.n; this.id = m.id; this.lead_ = m.lead;
    this.who = m.who.map((w) => ({ id: w.id, name: w.name, away: !!w.away }));
    if (this.wait) this.wait(m.n); else this.onWho?.();
    return true;
  }
  /** Somebody listens now: hand over what came before. */
  listen(told: (from: number, t: Told) => void, who: () => void): void {
    this.onTold = told; this.onWho = who;
    for (const [f, t] of this.early.splice(0)) told(f, t);
  }
  deaf(): void { this.onTold = this.onWho = null; }
  /** The line is back with a new session: go back to where you were. */
  back(fresh: boolean): void {
    if (this.at && fresh) this.line.send({ t: 'rift', op: 'in', ...this.at, back: this.n });
  }
}
