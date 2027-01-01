// The drawings on the back: solid until ink reaches them. Then they are gone for
// a few seconds and come back from the bottom up, and whoever stands in their
// place is carried up on top of them. Some are missing from the start, under old
// ink, until the brush draws that out.

import { LIT, P, particles } from '../../../engine/gfx/Particles';
import type { Actor } from '../../run/Actors';
import type { Run } from '../../run/Run';
import type { Colour } from '../colour';
import { splash } from '../foes';
import type { InkScene } from '../scene';
import { BACK, bx, FRONT, sheet, uOf, WALK, wx, type Piece } from '../scroll';
import { ON } from '../strokes';

/** seconds a drawing stays away, and rows of it that come back in one */
export const AWAY = 4.2, RISE = 26;
/** whoever falls because the floor went takes this when they land */
const FALL = 14;

export interface Line { p: Piece; /** seconds until it comes back (Infinity: not by itself); 0 = it is there */ left: number; /** the next row to come back, while it does */ row: number; /** how far the brush has drawn its ink out */ out: number; late: boolean }

export class Lines {
  readonly all: Line[];
  readonly log = { gone: 0, drawn: 0, lifted: 0, dropped: 0, killed: 0 };
  private t = 0;
  constructor(private run: Run, private scene: InkScene, private colour: Colour) { this.all = sheet().pieces.map((p) => ({ p, left: 0, row: 0, out: 0, late: false })); }

  named(name: string): Line[] { return this.all.filter((l) => l.p.name === name); }
  there(l: Line): boolean { return l.left <= 0 && l.row === 0; }

  private blocks(l: Line, on: boolean, y0 = l.p.y0, y1 = l.p.y1): void {
    const c = l.p.cells, w = this.run.world;
    let ok = true;
    for (let i = 0; i < c.length; i += 3) if (c[i + 1] >= y0 && c[i + 1] <= y1) for (let z = BACK; z <= FRONT; z++) if (!w.setBlock(bx(c[i]), c[i + 1], z, on ? c[i + 2] : 0)) ok = false;
    if (!ok) l.late = true;
  }

  /** As it is when you come to this part: everything back, old ink where it was, but for what lies behind you. */
  reset(part: number): void {
    for (const l of this.all) {
      const spilt = l.p.name === 'spilt' && l.p.part >= part;
      l.out = 0; l.row = 0;
      if (spilt) { if (this.there(l)) this.blocks(l, false); l.left = Infinity; this.stain(l, 1); this.scene.strokes.set(l.p.id, ON.LINE); } else {
        const was = l.left !== 0 || l.p.name === 'spilt';
        l.left = 0; if (was) { this.blocks(l, true); this.stain(l, 0); }
        this.scene.strokes.set(l.p.id, ON.YES);
      }
    }
  }
  private stain(l: Line, k: number): void { const p = l.p; if (k > 0) this.colour.fill(p.u0, p.u1, p.y0, p.y1, k); else this.colour.fill(p.u0 - 4, p.u1 + 4, p.y0 - 4, p.y1 + 4, 0); }

  // --- ink on them, and out of them again -------------------------------------------------------------------

  /** Ink came down at (u, y): what it reaches is gone. How many. */
  ink(u: number, y: number, rx: number, ry: number): number {
    let n = 0;
    for (const l of this.all) {
      const p = l.p, a = (u < p.u0 ? p.u0 - u : u > p.u1 ? u - p.u1 : 0) / rx, b = (y < p.y0 ? p.y0 - y : y > p.y1 + 1 ? y - p.y1 - 1 : 0) / ry;
      if (a * a + b * b > 1 || l.left === Infinity) continue;
      n++;
      this.melt(l);
    }
    return n;
  }
  private melt(l: Line): void {
    const { p } = l, fresh = this.there(l);
    l.left = AWAY; l.out = 0;
    if (!fresh && l.row === 0) return;
    l.row = 0;
    this.log.gone++;
    this.fallers(l);
    this.blocks(l, false);
    this.scene.strokes.set(p.id, ON.LINE);
    this.colour.splash((p.u0 + p.u1) / 2, (p.y0 + p.y1 + 1) / 2, (p.u1 - p.u0) / 2 + 2, (p.y1 - p.y0) / 2 + 2, 0.25);
    this.run.sfx('wash', { x: wx((p.u0 + p.u1) / 2), y: p.y1, z: WALK, vol: 0.55 });
    // it runs down in dust and drops
    for (let i = 0, n = particles.amount(Math.min(60, 12 + p.cells.length / 2)); i < n; i++) {
      const x = bx(p.u0) + 1 - Math.random() * (p.u1 - p.u0 + 1), y = p.y0 + Math.random() * (p.y1 - p.y0 + 1), white = i % 3 > 0, c = white ? 0.78 : 0.02;
      particles.add({ kind: white ? P.PIXEL : P.INK, x, y, z: 9 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 1.4, vy: -0.5 - Math.random() * 2, vz: 0, life: 0.5 + Math.random() * 0.5, size: white ? 0.07 : 0.12, grow: 0.02, r: c, g: c, b: c * 0.95, a: 0.9, grav: 9, lit: LIT.SELF, outT: 0.4 });
    }
  }
  /** Whoever stood on it: coming down will hurt them. */
  private fallers(l: Line): void {
    for (const a of this.run.actors.list) if (!a.dead && !a.n.dragon && !a.kind.flies && this.over(l, a.pos.x, a.kind.box.w / 2) && a.pos.y > l.p.y1 + 0.4 && a.pos.y < l.p.y1 + 2.4) { a.n.fell = a.pos.y; a.stun = Math.max(a.stun, 0.4); a.onGround = false; this.log.dropped++; }
  }
  private over(l: Line, x: number, r: number): boolean { const u = uOf(x); return u + r > l.p.u0 - 0.5 && u - r < l.p.u1 + 0.5; }

  /** Is there ink to be drawn out of it? */
  wet(l: Line): boolean { return l.left > 0 && l.row === 0; }
  /** All of it is out: back it comes at once. */
  draw(l: Line): void { l.out = 0; l.left = 0; l.row = 1; this.log.drawn++; this.stain(l, 0); this.start(l); }

  /** Everything comes back now (and lifts whoever is in the way). */
  restore(): void { for (const l of this.all) if (l.left > 0) { this.stain(l, 0); this.start(l); } }

  // --- coming back ---------------------------------------------------------------------------------------------

  private start(l: Line): void {
    const { p } = l;
    l.row = 1; this.t0.set(l, 0); l.left = 0;
    this.scene.strokes.set(p.id, ON.YES);
    this.run.sfx('brush', { x: wx((p.u0 + p.u1) / 2), y: p.y1, z: WALK, vol: 0.6, pitch: 3 });
  }
  private t0 = new Map<Line, number>();
  /** Would whoever is in there have room on top? */
  private room(l: Line, x: number, r: number, h: number): boolean {
    const w = this.run.world;
    for (const q of [-r, r]) for (let y = 0; y < h; y++) if (w.isSolidAt(Math.floor(x + q), l.p.y1 + 1 + y, 8)) return false;
    return true;
  }
  private inside(l: Line, x: number, y: number, r: number, h: number): boolean { return this.over(l, x, r) && y < l.p.y1 + 1 && y + h > l.p.y0; }
  /** Rows come up from the bottom; what stands there goes up with them. */
  private rise(l: Line, dt: number): void {
    const { p } = l, run = this.run, t = (this.t0.get(l) ?? 0) + dt, n = p.y1 - p.y0 + 1, to = Math.min(n, Math.floor(t * RISE) + 1), P0 = run.player;
    this.t0.set(l, t);
    const top = p.y0 + to;
    const lift = (o: { pos: { x: number; y: number }; vel: { y: number } }, r: number, h: number): boolean => {
      if (!this.inside(l, o.pos.x, o.pos.y, r, h) || o.pos.y >= top - 0.001) return false;
      o.pos.y = top + 0.001; o.vel.y = Math.max(0, o.vel.y);
      return true;
    };
    if (!P0.dead && lift(P0, 0.3, 1.8)) { P0.onGround = true; P0.clearFall(); if (l.row === 1) this.log.lifted++; }
    for (const a of run.actors.list) if (!a.dead && !a.n.dragon && lift(a, a.kind.box.w / 2, a.kind.box.h)) { a.n.fell = 0; if (to >= n) { a.vel.y = 7 * (1 - a.kind.weight * 0.6); a.onGround = false; a.stun = Math.max(a.stun, 0.8); } }
    this.blocks(l, true, p.y0 + l.row - 1, p.y0 + to - 1);
    l.row = to + 1;
    if (to < n) return;
    l.row = 0;
    if (n > 3) { run.shake(0.12, 0.05); splash(wx((p.u0 + p.u1) / 2), p.y1 + 1, 6); }
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, pu = uOf(p.pos.x);
    for (const l of this.all) {
      if (l.row > 0) { this.rise(l, real); continue; }
      if (l.left <= 0 || l.left === Infinity) continue;
      l.left -= dt;
      const q = l.p;
      if (l.left < 1.4) { this.colour.wash(q.u0 - 3, q.u1 + 3, q.y0 - 3, q.y1 + 3, dt * 0.8); this.scene.strokes.set(q.id, Math.floor(l.left * 7) % 2 ? ON.YES : ON.LINE); }
      if (l.left > 0) continue;
      // (nobody is pressed against a ceiling: it waits until they have gone)
      if (!p.dead && this.inside(l, p.pos.x, p.pos.y, 0.3, 1.8) && !this.room(l, p.pos.x, 0.3, 2)) { l.left = 0.3; continue; }
      this.start(l);
    }
    // who fell because their floor went comes down hard
    for (const a of run.actors.list) {
      if (!(a.n.fell > 0) || a.dead || !a.onGround) continue;
      const far = a.n.fell - a.pos.y; a.n.fell = 0;
      if (far < 2.5) continue;
      splash(a.pos.x, a.pos.y, 12);
      run.actors.hit(a, { dmg: a.kind.id === 'seal' ? 55 : FALL, x: a.pos.x, z: WALK, push: 0, lift: 3, heavy: true, from: 'world' });
      if (a.dead) this.log.killed++;
    }
    if ((this.t += real) > 0.4) {
      this.t = 0;
      for (const l of this.all) if (l.late && Math.abs((l.p.u0 + l.p.u1) / 2 - pu) < 90) { l.late = false; this.blocks(l, this.there(l)); }
    }
  }

  /** The nearest one to throw at when nobody points. */
  target(u: number, y: number, dir: number, reach: number, out: { u: number; y: number }): boolean {
    let best = 1e9;
    for (const l of this.all) {
      const { p } = l;
      if (l.left > 0 || p.u1 < u - reach || p.u0 > u + reach) continue;
      const a = Math.max(p.u0, Math.min(p.u1, u)), b = Math.max(p.y0, Math.min(p.y1 + 1, y)), d = Math.hypot(a - u, (b - y) * 1.1);
      if (d > reach) continue;
      // (what you stand on comes last: first what is before you)
      const under = y > p.y1 + 0.5 && u > p.u0 - 0.6 && u < p.u1 + 0.6, score = d + ((a - u) * dir < -1 ? 7 : 0) + (under ? 4 : 0);
      if (score < best) { best = score; out.u = a; out.y = b; }
    }
    return best < 1e9;
  }
  /** Is one of them (there now) under this point? */
  under(x: number, y: number): Line | null { const u = uOf(x); return this.all.find((l) => this.there(l) && u > l.p.u0 - 0.6 && u < l.p.u1 + 0.6 && Math.abs(y - l.p.y1 - 1) < 0.2) ?? null; }
  /** Somebody's floor is one of them. */
  bears(a: Actor): boolean { return !!this.under(a.pos.x, a.pos.y); }
}
