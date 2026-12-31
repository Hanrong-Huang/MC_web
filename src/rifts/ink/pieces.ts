// The line drawings, while the scroll is being walked: which of them have taken
// colour and are there, and which are only lines. A drawing is always whole:
// ink on any part of it makes all of it real.

import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import type { Colour } from './colour';
import type { InkScene } from './scene';
import { BACK, bx, FRONT, sheet, uOf, wx, type Piece } from './scroll';
import { ON } from './strokes';

export interface Live { p: Piece; real: boolean; /** seconds of colour left (fading ones) */ left: number; /** rows of it that are there */ rows: number; /** still to be put into a chunk that was away */ late: boolean; burn: number; gone: boolean; t: number; /** how far its ink has been drawn out (0..1) */ out: number; /** (friends) how often it was found to be otherwise */ off: number; /** its colour stays, whatever kind it is */ keep?: boolean }

const near = (v: number, a: number, b: number): number => (v < a ? a - v : v > b ? v - b : 0);

export class Pieces {
  readonly all: Live[];
  private t = 0;
  /** at home their blocks are the land's own (blankMap.ts): nothing here touches them */
  settled = false;
  /** (paper burning, lanterns lit: the level listens) */
  onReal: ((l: Live) => void) | null = null;

  constructor(private run: Run, private scene: InkScene, private colour: Colour) {
    this.all = sheet().pieces.map((p) => ({ p, real: false, left: 0, rows: 0, late: false, burn: 0, gone: false, t: 0, out: 0, off: 0 }));
  }
  /** With friends: which are there and which are gone for good, two bits each. */
  bits(): string { let s = ''; for (let i = 0; i < this.all.length; i += 2) { const a = this.all[i], b = this.all[i + 1]; s += ((a.real ? 1 : 0) | (a.gone || a.burn > 0 ? 2 : 0) | (b?.real ? 4 : 0) | (b && (b.gone || b.burn > 0) ? 8 : 0)).toString(16); } return s; }
  /** ... and over to what whoever leads says: at once, or what has been otherwise for a while. */
  agree(s: string, now: boolean): void {
    this.all.forEach((l, i) => {
      const v = parseInt(s[i >> 1] ?? '0', 16) >> (i % 2 ? 2 : 0), real = !!(v & 1), gone = !!(v & 2), same = gone === (l.gone || l.burn > 0) && (gone || real === l.real);
      if (same || (!now && ++l.off < 3)) { if (same) l.off = 0; return; }
      l.off = 0;
      if (gone) this.burn(l, now); else if (l.gone) return; else if (real) this.make(l, now); else { this.unmake(l); if (l.p.kind === 'ink') l.left = l.p.fade; }
    });
  }
  named(name: string): Live[] { return this.all.filter((l) => l.p.name === name); }

  // --- blocks -----------------------------------------------------------------------------------

  private blocks(l: Live, on: boolean, y0 = -1, y1 = 999): void {
    if (this.settled) return;
    const c = l.p.cells, w = this.run.world, thin = l.p.kind === 'vine' ? 8 : 0, back = l.p.kind === 'lamp';
    let ok = true;
    for (let i = 0; i < c.length; i += 3) {
      if (c[i + 1] < y0 || c[i + 1] > y1) continue;
      for (let z = thin || BACK; z <= (thin || (back ? BACK : FRONT)); z++) if (!w.setBlock(bx(c[i]), c[i + 1], z, on ? c[i + 2] : 0)) ok = false;
    }
    if (!ok) l.late = true;
  }

  /** It takes its colour and is there. */
  make(l: Live, quiet = false): void {
    if (l.gone) return;
    const { p } = l;
    l.left = p.fade;
    if (l.real) { if (p.fade && !quiet) this.stain(l); return; }
    l.real = true; l.t = 0;
    this.scene.strokes.set(p.id, ON.YES);
    if (p.kind === 'raft') this.scene.setBoat(p.name, true);
    else if (p.kind === 'flow') { l.rows = quiet ? 1 : 0; this.scene.setFlow(p, quiet ? 1 : 0.02); } else if (p.kind === 'vine' && !quiet) l.rows = 0;
    else { this.blocks(l, true); l.rows = 999; }
    if (p.kind === 'vine' && quiet) { this.blocks(l, true); l.rows = 999; }
    if (p.kind === 'ink') { if (!quiet) this.onReal?.(l); return; }
    if (quiet) this.colour.fill(p.u0 - 1, p.u1 + 1, p.y0 - 1, p.y1 + 1, 1); else { this.stain(l); this.onReal?.(l); }
  }
  /** Colour all over it, a little past its edge. */
  private stain(l: Live): void {
    const p = l.p, w = (p.u1 - p.u0 + 1) / 2, h = (p.y1 - p.y0 + 1) / 2;
    this.colour.splash((p.u0 + p.u1) / 2, (p.y0 + p.y1 + 1) / 2 + (p.kind === 'peach' ? 0.6 : 0), w * 1.35 + 1.3, h * 1.35 + 1.3, 0.4);
  }

  /** Back to lines. */
  unmake(l: Live, wipe = true): void {
    if (!l.real || l.gone) return;
    l.real = false; l.left = 0;
    this.scene.strokes.set(l.p.id, ON.LINE);
    if (l.p.kind === 'raft') this.scene.setBoat(l.p.name, false);
    else if (l.p.kind === 'flow') this.scene.setFlow(l.p, 0);
    else this.blocks(l, false);
    if (wipe) this.colour.fill(l.p.u0 - 1, l.p.u1 + 1, l.p.y0 - 1, l.p.y1 + 1, 0);
  }

  /** Paper goes up in flames (or, quietly, has already). */
  burn(l: Live, quiet = false): void {
    if (l.gone || l.burn > 0) return;
    if (quiet) { l.gone = true; this.blocks(l, false); this.scene.strokes.set(l.p.id, ON.NO); return; }
    l.burn = 0.01; l.rows = l.p.y0;
  }

  /** Everything up to this part is done; everything after it is still to do. */
  reset(part: number, burnt: (p: Piece) => boolean): void {
    for (const l of this.all) {
      const { p } = l;
      l.burn = 0; l.out = 0; l.keep = false;
      if (p.kind === 'ink') { if (!l.real) this.make(l, true); continue; }
      if (p.kind === 'paper') {
        const done = p.part < part || burnt(p);
        if (done) { if (!l.gone) this.burn(l, true); } else if (l.gone || l.rows) { l.gone = false; l.rows = 0; this.blocks(l, true); this.scene.strokes.set(p.id, ON.YES); }
      } else if (p.part < part && !p.fade && p.kind !== 'raft') this.make(l, true);
      else if (l.real) this.unmake(l);
      else this.scene.strokes.set(p.id, ON.LINE);
    }
  }

  // --- drawn out again ---

  /** Can its colour be drawn out? (Not from boats, lanterns, fruit, nor the dragon's own floor.) */
  static loose(l: Live): boolean { const { kind, name } = l.p; return l.real && !l.gone && name !== 'slab' && (kind === 'ink' || kind === 'solid' || kind === 'cloud' || kind === 'vine' || kind === 'spring' || kind === 'flow'); }
  /** All of it is out: only lines are left. Thick ink runs together again after a while. */
  drain(l: Live): void {
    l.out = 0;
    this.unmake(l);
    if (l.p.kind === 'ink') l.left = l.p.fade;
  }
  /** whoever stands where thick ink wants to come back (the level says) */
  inside: (l: Live) => boolean = () => false;

  // --- being reached --------------------------------------------------------------------------------

  /** Ink came down at (u, y), reaching rx and ry: how many drawings took it. */
  ink(u: number, y: number, rx: number, ry: number): number {
    let n = 0;
    for (const l of this.all) {
      const { p } = l;
      if (l.gone || p.kind === 'paper' || p.kind === 'ink' || (l.real && !p.fade)) continue;
      const a = near(u, p.u0, p.u1) / rx, b = near(y, p.y0, p.y1 + 1) / ry;
      if (a * a + b * b > 1 || this.cased(p)) continue;
      if (!l.real) n++;
      this.make(l);
    }
    return n;
  }

  /** Would ink that came down here give a drawing its body? */
  wants(u: number, y: number, rx: number, ry: number): boolean {
    return this.all.some((l) => (l.p.kind === 'ink' ? l.real : !l.real && !l.gone && l.p.kind !== 'paper') && (near(u, l.p.u0, l.p.u1) / rx) ** 2 + (near(y, l.p.y0, l.p.y1 + 1) / ry) ** 2 <= 1 && !this.cased(l.p));
  }

  /** shut up in thick ink? */
  cased(p: Piece): boolean { return p.kind === 'lamp' && this.all.some((l) => l.p.kind === 'ink' && l.real && l.p.u0 <= p.u0 && l.p.u1 >= p.u1 && l.p.y0 <= p.y0 && l.p.y1 >= p.y1); }

  /** Is there a paper wall between the two? */
  walled(a: number, b: number, y: number): boolean {
    for (const l of this.all) if ((l.p.kind === 'paper' ? !l.gone : l.p.kind === 'ink' && l.real) && l.p.u0 > Math.min(a, b) && l.p.u0 < Math.max(a, b) && y > l.p.y0 - 2 && y < l.p.y1 + 1) return true;
    return false;
  }
  /** The nearest drawing without colour: where to throw when nobody points. */
  target(u: number, y: number, dir: number, reach: number, out: { u: number; y: number }): boolean {
    let best = 1e9;
    for (const l of this.all) {
      const { p } = l;
      if (l.real || l.gone || p.kind === 'paper' || p.kind === 'ink' || p.u1 < u - reach || p.u0 > u + reach) continue;
      const a = Math.max(p.u0, Math.min(p.u1, u)), b = Math.max(p.y0, Math.min(p.y1 + 1, y)), d = Math.hypot(a - u, (b - y) * 1.1), side = a - u;
      if (d > reach) continue;
      const score = d + (side * dir < -1.5 ? 7 : 0);
      if (score < best) { best = score; out.u = a; out.y = b; }
    }
    return best < 1e9;
  }

  // --- each frame ----------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const pu = uOf(this.run.player.pos.x);
    for (const l of this.all) {
      const { p } = l;
      if (l.burn > 0) { this.flames(l, real); continue; }
      if (p.kind === 'ink') {
        if (!l.real && (l.left -= dt) <= 0) { if (this.inside(l)) l.left = 0.3; else { this.make(l); this.run.sfx('wash', { x: wx((p.u0 + p.u1) / 2), y: p.y1, z: 8.5, vol: 0.5, pitch: -5 }); } }
        else if (!l.real && l.left < 1.2) this.scene.strokes.set(p.id, Math.floor(l.left * 8) % 2 ? ON.YES : ON.LINE);
        continue;
      }
      if (!l.real) continue;
      l.t += dt;
      // vines grow and streams rise from their roots
      if (p.kind === 'vine' && l.rows < 900) {
        const y = Math.min(p.y1, p.y0 + Math.floor(l.t * 26));
        if (l.rows < y - p.y0 + 1) { this.blocks(l, true, p.y0 + l.rows, y); l.rows = y - p.y0 + 1; }
        if (y >= p.y1) l.rows = 999;
      } else if (p.kind === 'flow' && l.rows < 1) { l.rows = Math.min(1, l.t / 0.5); this.scene.setFlow(p, l.rows); }
      if (p.fade > 0 && !l.keep) {
        l.left -= dt;
        if (l.left < 1.6) { this.colour.wash(p.u0 - 1, p.u1 + 1, p.y0 - 1, p.y1 + 1, dt * 0.34); this.scene.strokes.set(p.id, ON.LINE); if (p.kind === 'flow') this.scene.setFlow(p, Math.max(0.05, l.left / 1.6)); }
        if (l.left <= 0) { this.unmake(l); this.run.sfx('wash', { x: wx((p.u0 + p.u1) / 2), y: p.y1, z: 8.5, vol: 0.4 }); }
      }
    }
    // a chunk that was away when its drawing changed
    if ((this.t += real) > 0.4) {
      this.t = 0;
      for (const l of this.all) if (l.late && Math.abs((l.p.u0 + l.p.u1) / 2 - pu) < 90) { l.late = false; this.blocks(l, !l.gone && (l.p.kind === 'paper' || l.real)); }
    }
  }

  private flames(l: Live, dt: number): void {
    const { p } = l;
    l.burn += dt;
    const top = p.y0 + Math.floor((l.burn - 0.25) * 7);
    if (particles.room(0.7)) for (let i = 0; i < 2; i++) {
      const y = Math.min(p.y1 + 1, p.y0 + (l.burn - 0.1) * 7 + Math.random());
      particles.add({ kind: P.INK, x: bx(p.u0) + Math.random(), y, z: BACK + Math.random() * 3.1, vx: (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 2, life: 0.5 + Math.random() * 0.3, size: 0.31, grow: 0.062, r: 0.5, g: 0.05 + Math.random() * 0.16, b: 0.02, a: 0.88, lit: LIT.SELF, outT: 0.3 });
      particles.add({ kind: P.INK, x: bx(p.u0) + Math.random(), y, z: 9.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 2, life: 1, size: 0.05, grow: 0.03, r: 0.03, g: 0.03, b: 0.03, a: 0.9, lit: LIT.SELF, outT: 0.4 });
    }
    for (; l.rows <= Math.min(p.y1, top); l.rows++) this.blocks(l, false, l.rows, l.rows);
    if (l.rows > p.y1) { l.gone = true; l.burn = 0; this.scene.strokes.set(p.id, ON.NO); }
  }
}
