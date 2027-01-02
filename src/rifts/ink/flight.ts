// The scroll's power let off all at once: the ink on your brush gets up as a
// small dragon, all brushwork, goes through everybody ahead of you, turns at the
// edge of the picture and comes back through the rest of them.

import { clamp01 } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Actor } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import { Body, GAP, NODES } from './dragonModel';
import { splash } from './foes';
import { WALK } from './scroll';

const SIZE = 0.5, SPEED = 27;
/** how far along the picture it goes for somebody, and where it turns */
const FAR = 17, EDGE = 6;
/** what one pass of it does */
const DMG = 20;

export class Flight implements Feat {
  readonly what = m('your ink turns into a dragon and sweeps across the whole painting');
  readonly glyph = 'great-ink';
  readonly pace = 0.3;
  private body: Body;
  /** the way it goes: x, y, and the length so far */
  private way: [number, number, number][] = [];
  private long = 1;
  private s = 0;
  private struck = new Map<Actor, number>();
  private jarred = 0;
  /** how far along the way the big one was when it set off (it may have moved on: it is grazed all the same) */
  private meets = 0;
  private drip = 0;
  constructor(private run: Run) { this.body = new Body(run, SIZE, true); this.body.root.visible = false; this.hide(); }
  get left(): number { return clamp01(1 - this.s / this.long); }

  private hide(): void { this.body.at.fill(0); for (let i = 0; i < NODES; i++) this.body.at[i * 3 + 1] = -200; }
  show(on: boolean): void {
    const p = this.run.player.pos;
    this.body.root.visible = on;
    if (on) { for (let i = 0; i < NODES; i++) { this.body.at[i * 3] = p.x + i * 0.1; this.body.at[i * 3 + 1] = p.y + 2; this.body.at[i * 3 + 2] = WALK - 3; } this.body.update(0); } else this.hide();
  }

  /** A friend's: it is only to be seen, their game says whom it strikes. */
  guest = false;
  /** on its way (a guest) */
  get out(): boolean { return this.body.root.visible; }
  /** ... along the way they tell */
  comes(at: [number, number][]): void { this.guest = true; this.trace(at); this.s = this.drip = 0; this.body.root.visible = true; this.body.fade = 1; this.run.sfx('roar', { x: at[0][0], y: at[0][1], z: WALK, pitch: 5, vol: 0.55 }); splash(at[0][0], at[0][1], 18); }

  start(): void {
    const run = this.run, p = run.player, x = p.pos.x, y = p.pos.y + 1.1, seen = run.view.pointing, w = seen && Math.abs(seen.x) > 0.15 ? Math.sign(seen.x) : -Math.sin(run.view.heading) >= 0 ? 1 : -1;
    const foes = run.actors.list.filter((a) => !a.dead && run.level.counts(a) && Math.abs(a.pos.x - x) < FAR && Math.abs(a.my - y) < 11).sort((a, b) => (a.pos.x - b.pos.x) * w), b = run.level.boss;
    const at: [number, number][] = [[x, y], [x - w * 1.6, y + 2.6], [x + w * 0.6, y + 4.2]], on = foes.filter((a) => (a.pos.x - x) * w > 0.8), end = x + w * Math.max(FAR * 0.7, on.length ? Math.abs(on[on.length - 1].pos.x - x) + EDGE : 0);
    if (b && b.phase > 0 && !b.spent) at.push([b.pos.x - w * 3, b.pos.y + 1], [b.pos.x + w * 3, b.pos.y - 0.5]);
    for (const a of on) at.push([a.pos.x, a.my]);
    if (!on.length) at.push([x + w * 6, y + 0.4]);
    at.push([end, y + 1.6], [end + w * 2.4, y + 4], [end, y + 6]);
    for (const a of foes.reverse()) at.push([a.pos.x, a.my + 0.2]);
    const back = Math.min(...foes.map((a) => (a.pos.x - x) * w), -4);
    at.push([x + w * (back - EDGE), y + 2.4], [x + w * (back - EDGE * 2.2), y + 9], [x + w * (back - EDGE * 3), y + 20]);
    this.trace(at); run.party?.level('flight', at.map((q) => q.map((v) => Math.round(v * 10) / 10)));
    this.meets = b && b.phase > 0 && !b.spent ? this.way.find((q) => Math.hypot(q[0] - at[4][0], q[1] - at[4][1]) < 0.01)?.[2] ?? 0 : 0;
    this.s = 0; this.struck.clear(); this.jarred = 0; this.drip = 0; this.body.root.visible = true; this.body.fade = 1;
    run.host.renderer.triggerSwing(); run.combat.shown = 2; run.combat.age = 0;
    run.sfx('splash', { pitch: -5 }); run.sfx('brush', { pitch: -6 }); run.sfx('roar', { pitch: 5, vol: 0.55 });
    splash(x + w, y - 0.6, 18);
    run.shake(0.3, 0.1);
  }
  /** One smooth line through all these places. */
  private trace(at: [number, number][]): void {
    const l = this.way; l.length = 0;
    let s = 0, px = at[0][0], py = at[0][1];
    for (let i = 0; i < at.length - 1; i++) {
      const a = at[Math.max(0, i - 1)], b = at[i], c = at[i + 1], d = at[Math.min(at.length - 1, i + 2)], n = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n, f = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t), x = f(0), y = f(1);
        s += Math.hypot(x - px, y - py); px = x; py = y; l.push([x, y, s]);
      }
    }
    this.long = s;
  }
  private at(s: number, o: { x: number; y: number }): void {
    const l = this.way, q = Math.max(0, Math.min(this.long, s));
    let a = 0, b = l.length - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (l[c][2] > q) b = c; else a = c; }
    const k = clamp01((q - l[a][2]) / Math.max(1e-4, l[b][2] - l[a][2]));
    o.x = l[a][0] + (l[b][0] - l[a][0]) * k; o.y = l[a][1] + (l[b][1] - l[a][1]) * k;
  }
  private o = { x: 0, y: 0 };

  update(dt: number): boolean {
    const run = this.run, a = this.body.at, o = this.o, was = this.s;
    this.s += SPEED * dt * (0.55 + 0.45 * clamp01(this.s / 5));
    for (let i = 0; i < NODES; i++) {
      const s = this.s - i * GAP * SIZE; this.at(s, o);
      // (it winds in front of them and behind them; what is not out of the brush yet waits in it)
      const w = Math.sin(s * 0.75);
      a[i * 3] = o.x; a[i * 3 + 1] = o.y + (s > 0 ? Math.sin(s * 0.9) * 0.25 : 0); a[i * 3 + 2] = WALK + (s > 0 ? 0.5 + w * 0.8 : 0);
    }
    this.body.jaw = 0.5 + 0.5 * Math.sin(this.s * 0.5); this.body.update(dt);
    // drops off its back
    for (this.drip += (this.s - was) * 1.5; this.drip > 1; this.drip--) { const i = Math.floor(Math.random() * NODES * 0.8) * 3; if (this.s > i / 3 * GAP * SIZE) particles.add({ kind: P.INK, x: a[i], y: a[i + 1] - 0.3, z: a[i + 2], vx: (Math.random() - 0.5) * 2, vy: -Math.random() * 2, vz: 0, life: 0.5, size: 0.12 + Math.random() * 0.12, grow: -0.04, r: 0.02, g: 0.02, b: 0.026, a: 0.9, grav: 9, drag: 0.4 }); }
    // whoever its head goes through
    if (!this.guest) for (let q = was; q < this.s; q += 0.5) {
      this.at(q, o);
      for (const f of [...run.actors.list]) {
        if (f.dead || !run.level.counts(f) || Math.hypot(f.pos.x - o.x, (f.my - o.y) * 0.8) > 1.5 + f.kind.box.w / 2 || this.s - (this.struck.get(f) ?? -99) < 9) continue;
        this.struck.set(f, this.s);
        if (run.actors.hit(f, { dmg: DMG, x: f.pos.x - (o.x - this.last), z: f.pos.z, push: 8, lift: 7, heavy: true, breaks: true, from: 'world' })) { run.combat.chain(); splash(f.pos.x, f.my, 12); run.sfx('hitHeavy', { x: f.pos.x, y: f.my, z: f.pos.z, pitch: this.struck.size }); run.shake(0.18, 0.1); }
      }
      const b = run.level.boss;
      if (b && this.jarred < 1 && b.phase > 0 && !b.spent && (Math.hypot(b.pos.x - o.x, b.pos.y - o.y) < 4 || (this.meets > 0 && q >= this.meets))) { this.jarred++; b.jar?.(0.22); splash(o.x, o.y, 22); run.sfx('impact', { x: o.x, y: o.y, z: WALK }); run.shake(0.4, 0.2); }
      this.last = o.x;
    }
    return this.s < this.long + NODES * GAP * SIZE * 0.4;
  }
  private last = 0;
  stop(): void { this.body.root.visible = false; this.hide(); }
  dispose(): void { this.body.dispose(); }
}
