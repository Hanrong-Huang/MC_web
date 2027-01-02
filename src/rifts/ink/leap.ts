// The one great turn of the scroll. Once the Dragon Gate is open and you walk up
// to it, the big koi that has been keeping you company comes out of the rapids
// behind you, goes over the gate, close over your head, and up into the cloud.
// Meanwhile the picture swings a quarter round: the gate stands across the road
// and you walk on through it. Hands and feet stay yours, and nothing hurts.

import { clamp01, reducedMotion, smoother } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Cue } from '../run/Level';
import type { Run } from '../run/Run';
import { known, learn } from '../run/UI';
import { splash } from './foes';
import type { Garden } from './garden';
import { uOf } from './scroll';
import { INK_U } from './wash';

const SEEN = 'ink-koi-leapt';
/** when the picture is round, when it starts back and is flat again; the koi's own way ends later; how long it is, and up over the roofs (it is seen from far down there) */
const ROUND = 1.05, BACK = 3.7, FLAT = 4.9, LEN = 9.6, HIGH = 13;
/** its way, from the middle of the gate: when, along the road (on: +), over the ground, toward the eye, and how far it goes by where you
 *  are. Up out of the rapids, over the roofs, down at the eye and past it, round behind the picture, and up into the cloud there. */
const WAY = [[0.62, -24, -9, 0, 0], [0.95, -17, 1, 0, 0], [1.35, -8, 11.5, 1.5, 0], [1.75, -1, 16.8, 2.6, 0], [2.2, 3.4, 18.4, 0.6, 0], [2.65, 6.4, 16.6, -1.8, 0.3], [3.15, 11, 9.8, 0.4, 1], [3.5, 16, 7, 0.6, 1], [3.75, 21.5, 7.4, 0.4, 1], [4, 26.5, 12, -5, 1],
  [4.3, 23.5, 9.5, -10, 1], [4.75, 15, 6.6, -12, 1], [5.3, 8.5, 7, -12.5, 1], [6, 4.6, 12.5, -13, 1]] as const;
const FROM = WAY[0][0], TO = WAY[WAY.length - 1][0];

export class Leap {
  private t = -1;
  private tick = 0;
  constructor(private run: Run, private garden: Garden, private round: (on: boolean) => void, private open: () => boolean) {}

  get on(): boolean { return this.t >= 0; }
  get skippable(): boolean { return this.on && this.t > 0.35 && this.t < BACK && known().includes(SEEN); }
  private bag(): Record<string, number> { return (this.run.save.bag ??= {}); }

  private shift = 0;
  private at(t: number): [number, number, number] {
    let i = 0; while (i < WAY.length - 2 && t > WAY[i + 1][0]) i++;
    const q = (j: number): readonly number[] => WAY[Math.max(0, Math.min(WAY.length - 1, j))], a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), h = c[0] - b[0], f = clamp01((t - b[0]) / h), f2 = f * f, f3 = f2 * f;
    const g = (n: number): number => { const m0 = a === b ? (c[n] - b[n]) / h : (c[n] - a[n]) / (c[0] - a[0]), m1 = d === c ? (c[n] - b[n]) / h : (d[n] - b[n]) / (d[0] - b[0]); return (2 * f3 - 3 * f2 + 1) * b[n] + (f3 - 2 * f2 + f) * h * m0 + (3 * f2 - 2 * f3) * c[n] + (f3 - f2) * h * m1; };
    const arch = this.garden.arch!; return [arch.x - g(1) - this.shift * g(4), arch.y + g(2), 8.6 + g(3)];
  }

  update(dt: number, real: number): void {
    const r = this.run, p = r.player, arch = this.garden.arch, v = r.view, s = v.swing;
    if (!arch || this.garden.off) return;
    if (this.t < 0) {
      const u = uOf(p.pos.x);
      if (this.bag().leapt || p.dead || !p.onGround || v.moving || !v.away || u < arch.u - 7 || u > arch.u + 2 || Math.abs(p.pos.y - arch.y) > 1 || !this.open()) return;
      if (r.actors.list.some((a) => !a.dead && Math.abs(a.pos.x - p.pos.x) < 20 && Math.abs(a.pos.y - p.pos.y) < 9)) return;
      this.t = 0; this.tick = 0; this.garden.away = true; this.bag().leapt = 1; this.shift = 0; this.round_ = true; this.round(true); r.sfx('flip', { vol: 0.5, pitch: -5 });
    }
    const was = this.t; this.t += real;
    const t = this.t, k = smoother(clamp01(t / ROUND)) * (1 - smoother(clamp01((t - BACK) / (FLAT - BACK)))), still = reducedMotion();
    s.k = k; s.yaw = still ? 0 : -1.36; s.dist = still ? 34 : 19; s.rise = still ? 8 : 0.6; s.tilt = still ? 0 : 0.36; s.fov = still ? 0 : 22;
    INK_U.uInkSide.value.y = Math.max(INK_U.uInkSide.value.y, s.k * (still ? 0 : 1)); this.garden.turnArch(still ? 0 : s.yaw * k); this.shift += (Math.max(-6, Math.min(12, uOf(p.pos.x) - arch.u - 2.6)) - this.shift) * Math.min(1, real * 6);
    if (this.cut) this.cut = Math.max(0.001, this.cut - real * 4);
    // out of the rapids ... over ... past the eye ... and away into the cloud
    if (was < FROM + 0.15 && t >= FROM + 0.15) { const [x] = this.at(0.85); splash(x, arch.y - 4, 26); splash(x, arch.y - 2, 14); r.sfx('splash', { x, y: arch.y, z: 8.5, pitch: -6 }); r.sfx('brush', { pitch: -4, vol: 0.7 }); }
    if (t > FROM && t < TO && this.cut !== 0.001) {
      const [x, y, z] = this.at(t), [x1, y1] = this.at(t + 0.1), [x0, y0] = this.at(t - 0.1), a1 = Math.atan2(y1 - y, x1 - x), a0 = Math.atan2(y - y0, x - x0);
      let turn = a1 - a0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const d = Math.hypot(x1 - x0, y1 - y0) || 1, far = t > 3.8, len = LEN + (HIGH - LEN) * smoother(clamp01((t - 0.95) / 0.8)) * (1 - smoother(clamp01((t - 2.4) / 0.8))), a = clamp01((TO - t) / 0.9) * (this.cut || 1),
        side = reducedMotion() ? 0 : 1.2 * smoother(clamp01((t - 1.15) / 0.6)) * (1 - smoother(clamp01((t - 2.45) / 0.65))); // (up there it shows its side)
      this.garden.leap = { x, y, z, len, way: Math.atan2(y1 - y0, x1 - x0), bend: Math.max(-1.1, Math.min(1.1, turn / d * 2 * len * 0.8)), a, turn: side, roll: reducedMotion() ? 0 : Math.PI * 2 * smoother(clamp01((t - 1.55) / 1.45)) };
      // ink runs off it; toward the end there is more ink than fish
      if ((this.tick -= dt) < 0 && (t < 2.85 || t > 4.4) && particles.room(0.8)) { this.tick = 0.03; const n = a < 1 ? 6 : 2; for (let i = 0; i < n; i++) { const b = Math.random() * len * 0.6, w = this.garden.leap.way; particles.add({ kind: far ? P.PUFF : P.INK, x: x - Math.cos(w) * b + (Math.random() - 0.5) * 0.8, y: y - Math.sin(w) * b + (Math.random() - 0.5) * 0.9, z: z + (Math.random() - 0.5) * 0.9, vx: (Math.random() - 0.5) * 1.6, vy: (a < 1 ? 1.2 : -0.6) - Math.random(), vz: (Math.random() - 0.5), life: 1 + Math.random() * (far ? 1 : 0.5), size: (far ? 0.9 : 0.24) + Math.random() * 0.3, grow: far ? 1.8 : 0.5, r: 0.05, g: 0.05, b: 0.065, a: far ? 0.2 : 0.55, drag: 1.2, lit: LIT.SELF, inT: 0.03, outT: 0.8 }); } }
      if (was < 3.25 && t >= 3.25) r.sfx('flipBack', { pitch: -7, vol: 0.55 });
    } else this.garden.leap = null;
    if (this.round_ && t >= FLAT) { this.round_ = false; this.round(false); s.k = 0; }
    if (t >= TO || p.dead) this.stop();
  }
  private round_ = false;
  /** it was seen before, and that was enough: the fish goes to ink where it is */
  private cut = 0;
  private stop(): void { this.t = -1; this.cut = 0; this.run.view.swing.k = 0; this.garden.turnArch(0); this.garden.leap = null; this.garden.away = false; if (this.round_) this.round(false); this.round_ = false; learn(SEEN); }

  skip(): boolean { if (!this.skippable) return false; this.t = BACK; this.cut = 1; return true; }
  cues(): Cue[] { return [{ id: 'leap', when: () => this.skippable, done: () => false, text: (t) => (t ? m('Tap to skip') : m('Attack to skip')) }]; }
}
