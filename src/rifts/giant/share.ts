// The giant's room with friends: one room, and everybody has their own size in
// it. Whoever leads says who comes in the fights, what the cat on the rug does
// and what the great one in the corner does next; a tower pushed over, a button
// stood on, and a cat sat down are told by whoever did it.
// (The creatures: together/Party.ts.)

import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Told } from '../together/Band';
import type { Shared } from '../together/Party';
import type { CatTold } from './boss';
import type { Fight } from './fights';
import { KINDS } from './foes';
import type { Giant } from './level';
import type { TowerThing } from './props';
import { cog } from './works';

interface State {
  f: [Fight['state'], number, number][];
  /** buttons that are down, towers that lie and which way */
  p: string[]; t: [string, TowerThing['way']][];
  h?: unknown[]; k?: CatTold;
}

export class GiantShare implements Shared {
  readonly kinds: Record<string, Kind> = { ...KINDS, cog };
  readonly own = new Set(['tok', 'side', 'seed', 'key', 'wind', 'high', 'cut', 'came', 'lurk', 'ram', 'wall', 'plan', 'dir', 'idle', 'jolt', 'lx', 'lz', 'slide']);
  /** a friend leans on the tower by the lane: seconds since */
  lean = 9;
  private said = ''; private t = 0; private again = 0;
  constructor(private room: Giant, private run: Run) {}

  local(): boolean { return false; }

  tell(): State {
    const c = this.room;
    return {
      f: c.fights.all.map((f) => [f.state, f.wave, f.queue.length]),
      p: c.props.pads.filter((q) => q.down).map((q) => q.def.id), t: c.props.towers.filter((q) => q.state !== 'stand').map((q) => [q.def.id, q.way]),
      h: c.hunt.tell(), k: c.boss.tell(),
    };
  }
  take(raw: unknown, now = true): void {
    const s = raw as State, c = this.room;
    if (!s || !Array.isArray(s.f)) return;
    for (const [id, way] of s.t) { const q = c.props.tower(id); if (q && q.state === 'stand') { if (now) c.props.lay(q, way); else c.props.push(q, way, true); } }
    for (const id of s.p) c.props.pressed(id);
    s.f.forEach(([state, wave, more], i) => { const f = c.fights.all[i]; if (f) { f.more = more; c.fights.told(f, state, wave); } });
    if (s.h) c.hunt.take(s.h);
    if (s.k) c.boss.take(s.k, now);
  }

  hear(t: Told, from: number): void {
    const c = this.room, lead = this.run.party!.leads;
    switch (t[0]) {
      case 's': if (!lead) this.take(t[1], false); break;
      case 'near': if (lead) c.fights.start(t[1] as number); break;
      case 'calls': if (lead && c.fights.on?.d.n === t[1]) c.band.calls++; break;
      case 'push': { const q = c.props.tower(t[1] as string); if (q) c.props.push(q, t[2] as TowerThing['way'], true); break; }
      case 'lean': if (t[1] === 'lane') this.lean = 0; break;
      case 'pad': c.props.pressed(t[1] as string); break;
      case 'top': { const a = this.actor(t[1]); if (a && this.run.party!.owns(a)) a.n.toppled = 1; break; }
      case 'fly': c.plane.flies(from, !!t[1]); break;
      case 'h': if (!lead) c.hunt.take(t[1] as unknown[]); break;
      case 'got': if (lead) c.hunt.got(); break;
      case 'trip': if (lead) c.hunt.sat(); break;
      case 'easy': c.hunt.easy = true; break;
      default: c.boss.hear(t);
    }
  }
  private actor(id: unknown): Actor | null { return this.run.actors.list.find((a) => a.net?.id === id && !a.dead) ?? null; }

  update(dt: number): void {
    const party = this.run.party!;
    this.lean += dt;
    if (!party.leads || !party.with || (this.t -= dt) > 0) return;
    this.t = 0.2;
    const s = this.tell(), key = JSON.stringify([s.f, s.p, s.t]);
    if (key === this.said && (this.again += 0.2) < 1.2) return;
    this.said = key; this.again = 0; delete s.h; delete s.k; // (the cats speak for themselves)
    party.level('s', s);
  }
  seat(id: number): { x: number; y: number; z: number } | null { return this.room.plane.seat(id); }
  /** You lead now: whoever is still to come comes from you. */
  led(): void { this.room.fights.led(); this.room.hunt.led(); this.room.boss.lead(); }
}
