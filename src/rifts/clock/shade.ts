// The hall of mirrors, on the way up to the face. What you did a moment ago is
// still there: the mirrors show it, and when time runs back it steps out of them
// and walks backwards the way you came. It weighs what you weigh. So one of you
// can keep a door up while the other goes through, and two of you can stand in
// two places at once.

import { clamp01 } from '../../engine/ease';
import { T, type Draw } from './draw';
import { R, WALL } from './plan';
import type { Time } from './time';
import { Gate } from './works';

/** where you were: the tower's time, s, height, which way you looked */
interface Mark { w: number; s: number; y: number; dir: number; go: boolean }
/** the hall: from the top of the stair to the edge, and its floor */
export const HALL = { s0: 573, s1: 602, y: 88 };
/** how far behind the mirrors are, in seconds */
const LATE = 0.8;
const MIRRORS: [number, number][] = [[582.7, 4.8], [593.3, 10.4]];

/** You, a moment ago. */
export class Shade {
  private trail: Mark[] = [];
  /** where it is, while time runs back */
  now: Mark | null = null;
  /** how much of it there is to see */
  k = 0;
  /** It bears down on what it stands on. */
  weighs(): boolean { return !!this.now && this.k > 0.35; }
  /** `here`: the player is in the hall */
  update(time: Time, here: boolean, s: number, y: number, dt: number): void {
    const t = this.trail, w = time.w;
    if (time.step < 0) {
      let last: Mark | null = null;
      while (t.length && t[t.length - 1].w > w) last = t.pop()!;
      const a = t[t.length - 1];
      if (a && last && Math.abs(last.s - a.s) < 1.5) { const q = clamp01((w - a.w) / (last.w - a.w || 1)); this.now = { ...a, s: a.s + (last.s - a.s) * q, y: a.y + (last.y - a.y) * q }; t.push({ ...this.now, w }); } else this.now = a ?? null;
      this.k = Math.min(1, this.k + dt * 7);
      if (!a) this.k = 0;
      return;
    }
    this.k = Math.max(0, this.k - dt * 5);
    if (this.k <= 0) this.now = null;
    if (!here) { if (t.length) t.length = 0; return; }
    const b = t[t.length - 1], go = !!b && Math.abs(s - b.s) > 0.004;
    if (!b || w > b.w) t.push({ w, s, y, dir: go ? Math.sign(s - b!.s) : b?.dir ?? 1, go });
    if (t.length > 1500) t.splice(0, 300);
  }
  /** Where you were at a moment of the tower's time. */
  at(w: number): Mark | null { const t = this.trail; for (let i = t.length - 1; i >= 0; i--) if (t[i].w <= w) return t[i]; return null; }
  reset(): void { this.trail.length = 0; this.now = null; this.k = 0; }

  draw(d: Draw, time: Time): void {
    for (const [s, w] of MIRRORS) {
      d.plain(); d.light = 0.5;
      d.box(T.dial_dark, s, HALL.y + 2.6, WALL - 0.05, w, 5.2, 0.1); d.tint(0.045, 0.075, 0.13); d.glowing = 0.7; d.box(T.glow, s, HALL.y + 2.6, WALL - 0.12, w - 0.3, 4.9, 0.04); d.plain(); d.light = 0.8;
      for (const u of [-1, 1]) d.box(T.brass, s + u * w / 2, HALL.y + 2.6, WALL - 0.2, 0.28, 5.5, 0.4);
      d.box(T.brass, s, HALL.y + 5.3, WALL - 0.2, w + 0.5, 0.3, 0.44); d.gear(T.brass_old, s, HALL.y + 5.5, WALL - 0.45, 0.8, 0.24, time.h * 0.4);
    }
    // in the glass: a little late (so there is only somebody in it while you move, or walk backwards in there)
    const m = this.now ?? this.at(time.w - LATE);
    const you = this.trail[this.trail.length - 1];
    if (m && you && (this.now || Math.abs(you.s - m.s) > 0.6) && MIRRORS.some(([s, w]) => Math.abs(m.s - s) < w / 2 - 0.35)) figure(d, m, WALL - 0.2, 0.55, 0.04);
    const n = this.now, k = this.k;
    if (!n || k < 0.03) return;
    figure(d, n, R + 0.15, k, 0.42);
    d.glowAt(n.s, n.y + 1, R - 0.5, 1.9, 0.16 * k, 0.34 * k, 0.62 * k);
    // the way it still has to go
    const t = this.trail; let s = n.s;
    for (let i = t.length - 1, c = 0; i >= 0 && c < 16; i--) if (Math.abs(t[i].s - s) > 0.75) { s = t[i].s; c++; const f = k * (1 - c / 17); d.glowAt(s, t[i].y + 0.25, R - 0.8, 0.34, 0.2 * f, 0.45 * f, 0.8 * f); }
  }
}

/** Somebody made of light, about your size. */
function figure(d: Draw, m: Mark, r: number, k: number, deep: number): void {
  const { s, y, dir } = m, a = m.go ? Math.sin(s * 2.6) * 0.62 : 0;
  d.plain(); d.glowing = 1; d.tint(0.3 + 0.35 * k, 0.55 + 0.75 * k, 0.8 + 1.1 * k);
  if (k < 0.99) d.tint(0.45 * k + 0.05, 0.95 * k + 0.05, 1.5 * k + 0.08);
  const b = (x: number, h: number, w: number, hh: number, z = 1, tilt = 0): void => d.box(T.glow, s + x, y + h, r, w, hh, deep * z, tilt);
  b(0.04 * dir, 1.6, 0.44, 0.44); b(0, 1.06, 0.34, 0.64, 1.1);
  for (const q of [1, -1]) { b(Math.sin(a * q) * 0.34, 0.38, 0.19, 0.74, 0.6, a * q); b(Math.sin(-a * q) * 0.3, 1.08, 0.15, 0.62, 0.5, -a * q); }
  d.plain();
}

/** Something that wants to be weighed down, and the door it holds up. */
export class Plate {
  /** 0 up .. 1 down */
  k = 0;
  down = false;
  constructor(readonly s: number, readonly half = 0.95) {}
  /** `by`: who is about: s, y, feet on the ground */
  set(dt: number, by: [number, number, boolean][]): boolean {
    const was = this.down;
    this.down = by.some(([s, y, on]) => on && Math.abs(s - this.s) < this.half + 0.2 && Math.abs(y - HALL.y) < 0.35);
    this.k += Math.max(-7 * dt, Math.min(12 * dt, (this.down ? 1 : 0) - this.k));
    return this.down && !was;
  }
}

/** A door and the plates it hangs on. Two of them: once both are down it stays up. */
export class Weighed {
  open = false;
  constructor(readonly plates: Plate[], readonly gate: Gate) {}
  get all(): boolean { return this.plates.every((p) => p.down); }
  /** what there is to hear: a plate went down, the door goes up, for good */
  update(dt: number, by: [number, number, boolean][], s: number): 'cog' | 'gate' | 'open' | '' {
    let r: 'cog' | 'gate' | 'open' | '' = '';
    const was = this.gate.want;
    for (const p of this.plates) if (p.set(dt, by)) r = 'cog';
    if (!this.open && (this.plates.length > 1 ? this.all : s > this.gate.s + 0.9 && this.gate.k > 0)) { this.open = true; if (this.plates.length > 1) r = 'open'; }
    this.gate.want = this.open || this.all ? 1 : 0;
    if (r === 'cog' && this.gate.want > was) r = 'gate';
    return r;
  }
  draw(d: Draw): void {
    const g = this.gate, y = HALL.y;
    this.plates.forEach((p, i) => {
      const on = p.down || this.open, dir = Math.sign(g.s - p.s), h = y + 0.13 - 0.11 * p.k, lamp = this.plates.length > 1 ? (i ? 0.7 : -0.7) : 0;
      d.plain(); d.light = 0.8;
      d.box(T.iron, p.s, y + 0.03, R - 0.1, p.half * 2 + 0.5, 0.08, 2.7); if (on) { d.tint(0.75, 1.1, 1.5); d.glowing = 0.5; } d.box(T.brass, p.s, h, R - 0.1, p.half * 2, 0.16, 2.3); d.plain(); d.light = 0.8;
      // the wire to its lamp over the door
      d.glowing = on ? 1 : 0; if (on) d.tint(0.55, 1.1, 1.8); else d.tint(0.7, 0.6, 0.5);
      const from = p.s + dir * (p.half + 0.35), to = g.s + lamp - 0, q = R - 1.62;
      d.box(on ? T.glow : T.brass_old, (from + to) / 2, y + 0.05 - i * 0.16, q, Math.abs(to - from), 0.09, 0.09);
      d.plain(); d.glowing = on ? 1 : 0.1; if (on) d.tint(0.7, 1.3, 2); else d.tint(0.4, 0.42, 0.5);
      d.box(on ? T.glow : T.dial_dark, g.s + lamp, y + 7.6, R - 1.5, 0.5, 0.5, 0.3, 0.785); d.plain();
      if (on) d.glowAt(g.s + lamp, y + 7.6, R - 1.7, 0.9, 0.2, 0.45, 0.8);
    });
  }
  reset(): void { this.open = false; this.gate.want = 0; this.gate.k = 0; for (const p of this.plates) { p.k = 0; p.down = false; } }
}
