// A fight on the ring: two gates come down, creatures come up in waves, and the
// gates go up again. The first try at each is the same every time but for where
// they come up.

import type { Chips } from '../run/Manner';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import { KINDS, type FoeId, type Pack } from './foes';
import { px, pz, R, sOf } from './plan';
import type { Prey } from '../together/Party';
import type { Gate } from './works';

export interface FightPlan { s0: number; s1: number; y: number; /** won within so many seconds: a grain of sand */ par?: number; waves: Partial<Record<FoeId, number>>[]; /** none: nobody is shut in */ open?: boolean }

export class Fight {
  state: 'wait' | 'on' | 'over' | 'done' = 'wait';
  wave = -1;
  t = 0;
  /** seconds it has lasted */
  took = 0;
  queue: FoeId[] = []; private next = 0; private turn = 0;
  /** (friends) you are in there: the gates let you in, and not out again */
  in = true;
  constructor(readonly plan: FightPlan, private run: Run, private pack: Pack, readonly gates: [Gate, Gate] | null, private won: () => void) { for (const g of gates ?? []) g.k = g.want = 1; }

  reset(done: boolean): void { this.state = done ? 'done' : 'wait'; this.wave = -1; this.took = 0; this.in = true; this.queue.length = 0; for (const g of this.gates ?? []) g.k = g.want = 1; }

  /** You went past it and into the next one: who is left here stays behind. */
  leave(): void { if (this.run.party && this.hunted().length) return; this.queue.length = 0; this.state = 'done'; for (const a of this.run.actors.list) if (!a.dead && (!this.run.party || a.n.of === this.plan.s0)) { this.run.party?.gone(a); a.dead = true; a.gone = 0; } }

  /** is that between its gates, on its storey? */
  has(p: { x: number; y: number; z: number }): boolean { const q = this.plan, s = sOf(p.x, p.z, (q.s0 + q.s1) / 2); return Math.abs(p.y - q.y) < 4 && s > q.s0 && s < q.s1; }
  /** those of you who are in there */
  hunted(): { id: number; p: Prey }[] { return this.run.party!.standing().filter((q) => this.has(q.p.pos)); }
  /** It is on: somebody is in there. */
  begin(): void {
    this.state = 'on'; this.took = 0;
    if (!this.run.party || (this.in = this.has(this.run.player.pos))) this.range();
    if (this.gates) { for (const g of this.gates) g.want = 0; this.run.sfx('gate'); }
  }
  close(): void { this.begin(); this.call(0); }
  /** (this game leads now) what was still to come has to be thought of anew */
  takes(): void { this.next = 0.5; }
  /** they stay between its gates */
  range(): void { this.pack.a = this.plan.s0 + 0.4; this.pack.b = this.plan.s1 - 0.4; }
  /** how many are left in there */
  private get left(): number { return this.run.party ? this.run.actors.list.filter((a) => !a.dead && a.n.of === this.plan.s0).length : this.run.actors.count(); }
  /** It is won, somebody says who knows. */
  finish(): void { this.queue.length = 0; if (this.state === 'on') { this.state = 'over'; this.t = 0; this.won(); } else if (this.state === 'wait') this.state = 'done'; }

  update(dt: number, s: number, y: number): void {
    const p = this.plan, run = this.run;
    if (this.state === 'wait') {
      if (run.player.dead || Math.abs(y - p.y) > 2.5 || s < p.s0 + (this.gates ? 2.4 : 0) || s > p.s1) return;
      if (run.party && !run.party.leads) { this.near(); return; }
      this.close();
    }
    if (this.state === 'over') { if ((this.t += dt) > 0.7) { this.state = 'done'; for (const g of this.gates ?? []) g.want = 1; run.sfx('gate'); } return; }
    if (this.state !== 'on') return;
    this.took += dt;
    // nobody leaves while it lasts
    for (const a of run.actors.list) {
      if (a.dead || (run.party && !(run.party.owns(a) && a.n.of === p.s0))) continue;
      const q = sOf(a.pos.x, a.pos.z, (p.s0 + p.s1) / 2), w = a.kind.box.w / 2 + 0.25, c = Math.max(p.s0 + w, Math.min(p.s1 - w, q));
      if (a.pos.y < p.y - 1.5) { a.blink(px(c), p.y + 0.1, pz(c)); continue; }
      if (c !== q) { // (back in at a walk, and it stops where the gate is)
        const far = Math.max(-6 * dt, Math.min(6 * dt, c - q)), to = Math.abs(c - q) < 0.35 ? c : q + far;
        a.pos.x = px(to); a.pos.z = pz(to); a.n.wall = 0.2;
        const u = q / 26, out = (a.vel.x * Math.cos(u) + a.vel.z * Math.sin(u)) * Math.sign(q - c);
        if (out > 0) { a.vel.x -= Math.cos(u) * out * Math.sign(q - c); a.vel.z -= Math.sin(u) * out * Math.sign(q - c); }
      }
    }
    if (run.party && !run.party.leads) return;
    if (this.queue.length) { if ((this.next -= dt) <= 0 && this.left < (run.party ? 16 : 12)) { this.raise(s); this.next = 0.22; } return; }
    const left = this.left, last = this.wave >= p.waves.length - 1;
    if (!last && left <= (this.wave && p.waves[this.wave + 1].bell === undefined ? 1 : 0)) this.call(this.wave + 1);
    else if (last && !left) { this.state = 'over'; this.t = 0; this.won(); }
  }
  private call(n: number): void { this.wave = n; this.next = n ? 0.5 : 0.8; for (const [id, c] of Object.entries(this.plan.waves[n])) for (let i = 0; i < this.many(id, c); i++) this.queue.push(id as FoeId); }
  /** with friends more of them come, but for the great one */
  private many(id: string, c: number): number { return this.run.party && id !== 'bell' ? Math.ceil(c * (1 + 0.5 * (this.run.party.size - 1))) : c; }
  /** You are at a fight that has not begun: whoever leads begins it. */
  private near(): void { if (this.run.t - this.asked < 0.4 && this.run.t >= this.asked) return; this.asked = this.run.t; this.run.party!.level('near', this.plan.s0); }
  private asked = -9;

  /** Up through the floor, at a clear place not too near. */
  private raise(s: number): void {
    const party = this.run.party, who = party ? this.hunted() : [], one = who.length ? who[this.turn++ % who.length] : null;
    if (one) s = sOf(one.p.pos.x, one.p.pos.z, (this.plan.s0 + this.plan.s1) / 2);
    const id = this.queue.shift()!, p = this.plan, big = id === 'bell', w = big ? 2.4 : 1;
    let best = 0, score = -1e9;
    for (let i = 0; i < 14; i++) {
      const c = p.s0 + 1.4 + w + Math.random() * (p.s1 - p.s0 - 2.8 - w * 2), d = Math.abs(c - s);
      let v = Math.random() * 2 - (d < 4.5 ? 20 - d : 0) - Math.abs(d - (id === 'bow' || id === 'cuckoo' ? 11 : 8)) * 0.3;
      for (const a of this.run.actors.list) if (!a.dead && Math.abs(sOf(a.pos.x, a.pos.z, c) - c) < w + 0.6) v -= 9;
      if (v > score) { score = v; best = c; }
    }
    const x = px(best), z = pz(best), a = this.run.actors.add(KINDS[id], x, p.y, z, 1, -best / R + (best > s ? 1.57 : -1.57));
    if (party) { a.n.of = p.s0; if (big) a.hp = a.maxHp = Math.round(a.maxHp * (1 + 0.6 * (party.size - 1))); party.add(a, one?.id); party.level('rise', p.s0, id, x, z, a.my); }
    this.rises(id, x, z, a.my);
  }
  /** What it looks like when one does. */
  rises(id: string, x: number, z: number, my: number): void {
    const p = this.plan, big = id === 'bell';
    (this.run.level.manner as Chips).burst(x, p.y, z, 1, big ? 3 : 1.4, false);
    this.run.sfx(big ? 'slam' : 'turnOn', { x, y: my, z, vol: big ? 1 : 0.45, pitch: big ? -5 : 5 });
    if (big) this.run.shake(0.5, 0.22);
  }
}
