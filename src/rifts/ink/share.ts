// The living scroll with friends: one picture. Ink that anybody throws comes down
// in every game, so the same drawings are there for all; what is drawn out again
// is gone for all. Whoever leads says who comes in the fights, where the rain and
// the boats have got to, and what the dragon does; from time to time also which
// drawings are there, so that nobody walks on a bridge of their own.
// (The creatures: together/Party.ts.)

import type { Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Told } from '../together/Band';
import type { Shared } from '../together/Party';
import type { DragonTold } from './dragon';
import { hold, KINDS, seem, splash } from './foes';
import { Flight } from './flight';
import type { Ink } from './level';

interface State { f: ['wait' | 'on' | 'done', number][]; p: string; b: number[]; r: number; /** the dragon: not met; met, from which stage, and how */ c: [0 | 1, number, number]; d?: DragonTold }
const r2 = (v: number): number => Math.round(v * 100) / 100;

export class InkShare implements Shared {
  readonly kinds: Record<string, Kind> = KINDS;
  readonly own = new Set(['tok', 'seed', 'hop', 'pull', 'miss', 'dull', 'gap', 'seen', 'wall', 'clang']);
  private said = ''; private again = 0; private t = 0; private boatT = 0;
  constructor(private ink: Ink, private run: Run) {}

  /** (the places where the dragon can be struck: every game has its own) */
  local(k: Kind): boolean { return k.id === 'dragon'; }
  say(...t: Told): void { this.run.party?.level(...t); }

  tell(): State {
    const c = this.ink, d = c.dragon, on = d.state !== 'away';
    return { f: c.fights.map((f) => [f.state, f.wave]), p: c.pieces.bits(), b: c.boats.map((b) => r2(b.u)), r: r2(c.rain), c: [on ? 1 : 0, d.from0, d.again ? 1 : 0], ...(on ? { d: d.report() } : {}) };
  }
  take(raw: unknown, now = true): void {
    const s = raw as State, c = this.ink;
    if (!s || !Array.isArray(s.f)) return;
    s.f.forEach(([state, wave], i) => { const f = c.fights[i]; if (!f) return; if (state === 'done' && f.state !== 'done') { if (now) f.state = 'done'; else c.won(f); } else { f.state = state; f.wave = wave; } });
    c.pieces.agree(s.p, now);
    s.b.forEach((u, i) => { if (now) c.boats[i].u = u; else if (c.riding !== i) c.led[i] = u - c.boats[i].u; });
    if (now || Math.abs(c.rain - s.r) > 2) c.rain = s.r;
    if (s.c[0] && c.dragon.state === 'away') c.dragon.meet(s.c[1], !!s.c[2]);
    if (s.d) c.dragon.take(s.d);
  }

  hear(t: Told, _from: number): void {
    const c = this.ink, lead = this.run.party!.leads, n = t.slice(1) as number[], one = c.pieces.all[n[0]];
    switch (t[0]) {
      case 's': if (!lead) this.take(t[1], false); break;
      case 'ink': c.land(n[0], n[1], n[2], false); break;
      case 'hold': { const a = this.actor(t[1]); if (a && this.run.party!.owns(a)) hold(a, this.run); break; }
      case 'pop': { const a = this.actor(t[1]); if (a && this.run.party!.owns(a)) { a.n.ink = 0; a.n.marks = 0; a.n.popped = 1; a.dye = null; a.enter('idle'); a.rest = 1.4; } break; }
      case 'drain': if (one?.real) c.pieces.drain(one); break;
      case 'make': if (one) c.pieces.make(one, true); break;
      case 'line': for (const [x, y, q] of t[1] as [number, number, number][]) if (!this.run.world.getBlock(x, y, 8)) c.draws({ x, y, t: q }); break;
      case 'boat': { const b = c.boats[n[0]]; if (!b || c.riding === n[0]) break; if (n[2]) { b.u = n[1]; b.on = 0; } else c.led[n[0]] = n[1] - b.u; break; }
      case 'came': splash(n[0], n[1], n[2]); break;
      case 'blot': c.blots.told(n); break;
      case 'flight': (c.guest ??= new Flight(this.run)).comes(t[1] as [number, number][]); break;
      case 'dm': if (lead && c.dragon.state === 'away') c.dragon.meet(); break;
      case 'd': if (!lead) c.dragon.take(t[1] as DragonTold); break;
      case 'db': case 'ds': case 'df': case 'rip': case 'dh': case 'dj': case 'dc': case 'dk': case 'du': case 'dot': case 'dr': c.dragon.hear(t); break;
    }
  }
  private actor(id: unknown): ReturnType<Run['actors']['add']> | null { return this.run.actors.list.find((a) => a.net?.id === id && !a.dead) ?? null; }

  update(dt: number): void {
    const party = this.run.party!, c = this.ink;
    for (const a of this.run.actors.list) if (a.net && !a.dead && !party.owns(a)) seem(a, dt);
    if (c.dragon.led !== party.leads) c.dragon.leads(party.leads);
    if (!party.with) return;
    // where the boat is that carries you
    if ((this.boatT -= dt) <= 0 && c.riding >= 0) { this.boatT = 0.25; this.say('boat', c.riding, r2(c.boats[c.riding].u), 0); }
    if (!party.leads || (this.t -= dt) > 0) return;
    this.t = 0.25;
    const s = this.tell(), key = JSON.stringify([s.f, s.c, s.p]);
    if (key === this.said && (this.again += 0.25) < 1) return;
    this.said = key; this.again = 0; delete s.d; // (it speaks for itself)
    party.level('s', s);
  }

  seat(id: number): { x: number; y: number; z: number } | null { return this.ink.dragon.sits(id); }
  led(): void { /* the next one says how things stand */ }
}
