// Shows the way to the flag. The way itself is kept up to date while there is a
// flag (WaySearch.ts, a crumb of each frame) and drawn as dots on the maps. In
// the world small lights run along it close to the ground, for a short while:
// when the flag goes up, when you ask, and when you have been walking away.

import { lin, LIT, P, particles } from '../engine/gfx/Particles';
import { WaySearch, type Land, type Spot } from '../engine/WaySearch';
import type { Flag } from './MapFlag';

export interface Walker extends Spot { /** in the air of their own accord: no way on the ground */ aloft: boolean; boat: boolean }
/** between two lights, how many go ahead of you, and how fast they come up one after the other */
const GAP = 1.15, FIRST = 2.2, MANY = 14, PACE = 0.085, REST = 0.75;
/** milliseconds of a frame for looking */
const SPEND = 0.5;

export class WayGuide {
  /** goes up when the way changes (the maps look at it) */
  version = 0;
  /** seconds the lights still show */
  private on = 0;
  private flag: Flag | null = null;
  private dim = '';
  private find: WaySearch | null = null;
  private path: Spot[] = [];
  private whole = false;
  private seg = 0;
  private wait = 0;
  private k = 0; private t = 0;
  /** nearest you have come, and how long you have been further off than that */
  private near = Infinity; private astray = 0;
  private was: Spot = { x: 0, y: 0, z: 0 };

  constructor(private land: Land, private ground: (x: number, z: number) => number | null) {}

  get lit(): boolean { return this.on > 0; }
  /** Show the lights for a while. */
  ask(s = 10): void { this.on = Math.max(this.on, s); this.near = Infinity; this.astray = 0; this.k = 0; this.t = 0; }

  /** From where you are to the flag, for the maps: along the known way, then straight on. */
  line(me: Spot): { x: number; z: number }[] {
    const f = this.flag;
    if (!f) return [];
    return [{ x: me.x, z: me.z }, ...this.path.slice(this.seg + 1), ...(this.whole && this.path.length ? [] : [{ x: f.x, z: f.z }])];
  }

  /** The place so far ahead of you on the way, or the end of what is known of it. */
  ahead(me: Spot, d: number): Spot | null {
    if (!this.flag || this.path.length < 2) return null;
    return this.point(me, this.flag, d) ?? this.path[this.path.length - 1];
  }

  /** `out`: you are out in the world, and lights would be seen. */
  frame(dt: number, me: Walker, flag: Flag | null, dim: string, out: boolean): void {
    if (flag && flag.dim !== dim) flag = null;
    if (flag !== this.flag || dim !== this.dim) {
      this.flag = flag; this.dim = dim; this.clear();
      if (flag) this.ask(10); else this.on = 0;
    }
    if (!flag) return;
    if (me.aloft) { if (this.path.length || this.find) this.clear(); this.on = 0; return; }
    this.follow(dt, me, flag);
    if (!out) return;
    // walking away from it for a good while, and not because the way goes there
    const d = Math.hypot(flag.x - me.x, flag.z - me.z), moved = Math.hypot(me.x - this.was.x, me.z - this.was.z);
    this.was = { x: me.x, y: me.y, z: me.z };
    if (d < this.near || moved > 8) { this.near = d; this.astray = 0; } else if (d > this.near + 9 && moved > dt && !this.along(me)) { this.astray += dt; if (this.astray > 5) this.ask(7); }
    if (this.on > 0) { this.on -= dt; this.shine(dt, me, flag); }
  }

  private clear(): void { if (this.path.length) this.version++; this.path = []; this.whole = false; this.find = null; this.seg = 0; this.wait = 0; this.near = Infinity; this.astray = 0; }
  private along(me: Spot): boolean { const p = this.path[this.seg]; return !!p && this.path.length > 6 && Math.hypot(p.x - me.x, p.z - me.z) < 3; }

  /** Keep to the way as you go along it, and look again when you left it or come to its end. */
  private follow(dt: number, me: Walker, flag: Flag): void {
    this.wait -= dt;
    if (this.find) {
      if (!this.find.step(performance.now() + SPEND)) return;
      this.path = this.find.path; this.whole = this.find.whole; this.seg = 0; this.find = null; this.wait = 2.5; this.version++;
    }
    const p = this.path;
    let best = Infinity, at = this.seg;
    for (let i = Math.max(0, this.seg - 3); i < Math.min(p.length, this.seg + 12); i++) { const d = Math.hypot(p[i].x - me.x, p[i].z - me.z) + Math.abs(p[i].y - me.y) * 0.3; if (d < best) { best = d; at = i; } }
    this.seg = at;
    if (this.wait <= 0 && (best > 3.5 || (!this.whole && p.length - at < 16) || this.wait < -14)) this.find = new WaySearch(this.land, me, flag, me.boat);
  }

  /** The place `d` blocks along the way, or null where it is not known. */
  private point(me: Spot, flag: Flag, d: number): Spot | null {
    const p = this.path;
    let a: Spot = me;
    for (let i = this.seg + 1; i < p.length; i++) {
      const b = p[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (d <= l) { const k = l ? d / l : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; }
      d -= l; a = b;
    }
    if (this.whole) return null;
    // no way known: as the crow flies, over the ground there is
    const l = Math.hypot(flag.x - a.x, flag.z - a.z);
    if (d > l) return null;
    const x = a.x + (flag.x - a.x) * d / l, z = a.z + (flag.z - a.z) * d / l, y = this.ground(Math.floor(x), Math.floor(z));
    return y === null || Math.abs(y - me.y) > 7 ? null : { x, y, z };
  }

  /** The lights come up one after the other, away from you. */
  private shine(dt: number, me: Spot, flag: Flag): void {
    this.t -= dt;
    for (let n = 0; this.t <= 0 && n < 3; n++) {
      const q = this.point(me, flag, FIRST + this.k * GAP), far = this.k / MANY;
      if (q) {
        const c = lin(0xffe9b8), h = lin(0xf0982e), d = lin(0x6e3206), y = q.y + 0.3 + Math.sin(this.k * 1.7) * 0.04, o = { x: q.x, y, z: q.z, vy: 0.05, life: 1.35, lit: LIT.SELF, inT: 0.2, outT: 0.8 };
        // (a shade under it, or it would be lost on snow)
        particles.add({ ...o, kind: P.DOT, size: 0.6, r: d[0], g: d[1], b: d[2], a: 0.7 - far * 0.3 });
        particles.add({ ...o, kind: P.DOT, size: 0.66, r: h[0], g: h[1], b: h[2], a: 0.6 - far * 0.2, add: 0.6 });
        particles.add({ ...o, kind: P.PIXEL, size: 0.13, grow: 0.09, r: c[0], g: c[1], b: c[2], a: 0.95 - far * 0.35 });
      }
      this.k++;
      if (this.k >= MANY || (!q && this.k > 2)) { this.k = 0; this.t += REST; if (this.on < 1.2) this.on = 0; } else this.t += PACE;
    }
  }
}

/** Dots along a line on a map (`pts` in the canvas' own pixels), light on a dark edge. */
export function drawWay(c: CanvasRenderingContext2D, pts: { x: number; y: number }[], gap: number, r: number, skip = 0): void {
  const W = c.canvas.width, H = c.canvas.height, m = c.getTransform(), kx = m.a || 1;
  for (const [col, w] of [['#1c1511', r + Math.max(1, r * 0.5)], ['#fff2cf', r]] as const) {
    let left = skip || gap;
    c.fillStyle = col;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      // (only the piece of it that is on the map)
      let d0 = 0, d1 = l;
      for (const [p, v, hi] of [[a.x, b.x - a.x, W / kx], [a.y, b.y - a.y, H / kx]]) { if (!v) continue; const s = -p / v * l, e = (hi - p) / v * l; d0 = Math.max(d0, Math.min(s, e)); d1 = Math.min(d1, Math.max(s, e)); }
      let d = left + Math.max(0, Math.ceil((d0 - left) / gap)) * gap;
      for (; d <= d1; d += gap) { const x = a.x + (b.x - a.x) * d / l, y = a.y + (b.y - a.y) * d / l; c.fillRect(x - w, y - w, w * 2, w * 2); }
      left = left > l ? left - l : gap - (l - left) % gap;
    }
  }
}
