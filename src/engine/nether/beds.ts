// The Keepsake Beds in the game: prints torn in two, and how they are joined again. Walk
// against the end of a slab that stands out of the wall and it grinds along, a block at a
// time, till its half of the print meets the other. Then it sinks in, the print comes
// alight, and the fold about it has its colours back. With all five of one hill in their
// place the land remembers the rest by itself.

import * as THREE from 'three';
import { m } from '../../i18n';
import type { AudioEngine } from '../Audio';
import { B } from '../Blocks';
import { CX, CZ } from '../Chunk';
import { LIT, P, particles } from '../gfx/Particles';
import { TIDE_AIR } from './air';
import type { Part } from './guide';
import { N } from './ids';
import { type Bed, bedsNear, cell, DEEP, FOOT, groundSlipped, HALF, HILL, lanePath, type Slab, slabCells, slabLoose, TALL, wallCells } from './keepsake';
import type { LandGen } from './LandGen';
import { Mending } from './mend';
import type { LandHost } from './TideLand';

const { abs, cos, floor, hypot, max, min, random, sin } = Math;
/** slabs to push home, all on one hill */
export const PRINTS = 5;
/** seconds of pushing to a block; how long it stands in its place before it sinks in, and how long that is looked at */
const PUSH = 0.42, REST = 0.4, GLOW = 3.4;
const LINES = ['Something heavy went by here, long before you.', 'This was all sea once.', 'A tree stood here. Nobody planted it.', 'Somebody put a hand to the wall while it was still soft.', 'Your own size.'];
const DULL = new Set<number>([N.BED_UMBER_DULL, N.BED_AMBER_DULL, N.BED_PALE_DULL, N.PRINT_DULL, N.LOOSE, N.ASH_SOIL]);

export interface BedSave { ok?: 1; h?: string[] }

const air = TIDE_AIR.soul;
const WELL = { fog: air.fog.clone(), ambient: air.ambient.clone(), glow: air.glow.clone(), glowK: air.glowK };
const LOST = { fog: new THREE.Color(0x54483f), ambient: new THREE.Color(0.215, 0.195, 0.18), glow: new THREE.Color(0.85, 0.52, 0.34), glowK: 0.4 };

export class Beds {
  private near: Bed[] = [];
  /** how far each slab hereabouts still is from its place */
  private off = new Map<string, number>();
  private lookT = 0; private pushT = 0; private wrong = 0; private wrongT = 0; private healT = 0;
  private home: { b: Bed; s: Slab; t: number; done: boolean; seen: number } | null = null;
  /** what was printed there, on its way to the next slab: how far along it is */
  private soul: { print: number; way: [number, number][]; i: number; t: number; to: Slab } | null = null;
  private end5: { b: Bed; s: Slab; t: number } | null = null;
  /** for a while afterwards nobody comes to spoil it */
  private peace = 0;
  private aim: Slab | null = null;
  private k = -1; private to = 0;
  private mending: Mending;
  tell: (bit: number, text: string) => void = () => {};
  /** a print is whole again, or (`all`) every one */
  onWell: ((all: boolean) => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, ill: boolean) {
    g.slipped = ill;
    this.mending = new Mending(h.world, g, DULL, (x, z) => groundSlipped(g, x, z), () => ({ ...g.body, slipped: true, mended: [] }), 14);
  }

  save(): BedSave | undefined { return !this.g.slipped ? { ok: 1 } : this.g.mended.size ? { h: [...this.g.mended] } : undefined; }
  /** (before any land is made) */
  load(s: BedSave | undefined): void { this.h.world.setBody({ slipped: !s?.ok, mended: Array.isArray(s?.h) ? s!.h.filter((k) => typeof k === 'string') : [] }); }
  get slipped(): boolean { return this.g.slipped; }
  /** how many of a hill's prints are whole */
  private count(b: Bed): number { return b.slabs.filter((s) => !slabLoose(this.g, s)).length; }
  get done(): number { return this.near.length ? Math.max(...this.near.map((b) => this.count(b))) : 0; }
  /** A hill that has forgotten everything knows no foes, either. */
  calm(x: number, z: number): boolean { return (this.g.slipped || this.peace > 0) && bedsNear(this.g, x, z, HILL + 4).length > 0; }

  /** Read off the blocks how far a slab still has to go; -1 when there is not much left of it. */
  private read(s: Slab): number {
    const w = this.h.world;
    let best = -1, most = 0;
    for (let off = 0; off <= s.off; off++) {
      let k = 0;
      for (let a = -1; a <= HALF; a++) { const [x, z] = cell(s, HALF + a + off, 1), own = a >= 0 && a < HALF; for (let y = 0; y < TALL; y += 2) if ((w.getBlock(x, FOOT + y, z) === N.LOOSE) === own) k++; else k -= 2; }
      if (k > most) { most = k; best = off; }
    }
    return best;
  }
  private there(s: Slab): boolean { const [x, z] = cell(s, HALF, 0), [X, Z] = cell(s, HALF + s.off + HALF, 2), w = this.h.world; return !!w.getChunk(x >> 4, z >> 4)?.ready && !!w.getChunk(X >> 4, Z >> 4)?.ready; }
  /** Change blocks in as few goes as there are chunks. */
  private draw(cells: [number, number, number, number][]): void {
    const by = new Map<string, [number, number][]>();
    for (const [x, y, z, id] of cells) { const k = `${floor(x / CX)},${floor(z / CZ)}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push([(x & 15) | ((z & 15) << 4) | (y << 8), id]); }
    for (const [k, l] of by) { const [cx, cz] = k.split(',').map(Number); this.h.world.redraw(cx, cz, (c) => { for (const [i, id] of l) c.data[i] = id; }); }
  }
  /** Stand a slab so far from its place. */
  private stand(s: Slab, off: number, was = off): void {
    const now = slabCells(s, off), keep = new Set(now.map(([x, y, z]) => `${x},${y},${z}`));
    this.draw([...slabCells(s, was).filter(([x, y, z]) => !keep.has(`${x},${y},${z}`)).map(([x, y, z]) => [x, y, z, B.AIR] as [number, number, number, number]), ...now]);
    this.off.set(s.key, off);
  }

  /** The slab to go to next: the one you were about, unless another is much nearer. */
  private next(x: number, z: number): { b: Bed; s: Slab; off: number } | null {
    let best: { b: Bed; s: Slab; off: number } | null = null, bd = 1e9;
    if (this.g.slipped) for (const b of bedsNear(this.g, x, z, 210)) {
      const n = this.count(b);
      for (const s of b.slabs) {
        if (!slabLoose(this.g, s)) continue;
        const [sx, sz] = cell(s, 8, 3), d = hypot(sx - x, sz - z) - n * 25 - (this.aim === s ? 14 : 0);
        if (d < bd) { bd = d; best = { b, s, off: this.off.get(s.key) ?? s.off }; }
      }
    }
    this.aim = best?.s ?? null;
    return best;
  }
  /** Where one pushes from. */
  private end(s: Slab, off: number): { x: number; y: number; z: number } { const [x, z] = cell(s, HALF * 2 + off, 1); return { x, y: FOOT, z }; }

  /** What is next for whoever walks here (guide.ts). */
  readonly part: Part = {
    place: 'bone', bit: 262144, first: 'Something is pressed into these walls. Half of it has slid away.', hue: [1, 0.8, 0.46],
    last: m('The beds remember all of it again'), full: m('Prints {n}/{of}', { n: PRINTS, of: PRINTS }),
    lead: (p) => {
      if (!this.g.slipped && !this.home) return null;
      const of = PRINTS;
      if (this.home) { const { b, s, done } = this.home, [x, z] = cell(s, HALF, 1), n = this.g.slipped ? this.count(b) + (done ? 0 : 1) : of; return { id: 'up', text: m('Both halves meet'), at: null, near: 0, done: n, count: m('Prints {n}/{of}', { n, of }), look: { x, y: FOOT + 3, z } }; }
      const o = this.next(p.x, p.z);
      if (!o) return { id: 'far', text: m('Look for a hill of folded earth'), at: null, near: 0, done: 0, count: m('Prints {n}/{of}', { n: 0, of }) };
      const at = this.end(o.s, o.off), by = hypot(at.x + 0.5 - p.x, at.z + 0.5 - p.z), done = this.count(o.b), count = m('Prints {n}/{of}', { n: done, of });
      const cells = [0, 1, 2].flatMap((h) => [1, 2].map((n) => { const [x, z] = cell(o.s, HALF * 2 - 1 + o.off, n); return { x, y: FOOT + h, z }; }));
      if (by < 9 && abs(p.y - FOOT) < 5) return { id: 'push', text: m('Walk straight against it and push it back along the wall'), note: this.wrongT > 0 ? m('Not from here. Push where the lines of light are') : m('The other half of the print is waiting there'), at, near: 2.5, done, count, cells, side: [o.s.ax, o.s.az] };
      return { id: `find${done}`, text: done ? m('Go after what you woke. It knows the way to the next one') : m('Go in between the striped walls. One piece of wall has slid out into the lane'), at, near: 6, done, count, cells, side: [o.s.ax, o.s.az] };
    },
  };

  /** Whoever leans on the end of a slab is kept before it (it is easy to slip off its corner). */
  private hold(dt: number): void {
    const p = this.h.player, v = hypot(p.vel.x, p.vel.z), lean = hypot(p.press.x, p.press.z), X = lean > 0.2 ? p.press.x : p.vel.x, Z = lean > 0.2 ? p.press.z : p.vel.z, k = max(lean, v);
    if (k < 0.2 || p.flying || !p.onGround || abs(p.pos.y - FOOT) > 0.6) return;
    for (const b of this.near) for (const s of b.slabs) {
      if (!slabLoose(this.g, s)) continue;
      const off = this.off.get(s.key) ?? s.off, dx = p.pos.x - 0.5 - s.x, dz = p.pos.z - 0.5 - s.z, a = dx * s.ax + dz * s.az - HALF - off, n = dx * s.nx + dz * s.nz;
      if (a < HALF + 0.2 || a > HALF + 1.6 || n < -DEEP || n > DEEP + 0.7 || -(X * s.ax + Z * s.az) < k * 0.7) continue;
      const by = max(-dt * 2.6, min(dt * 2.6, 1.3 - n));
      p.pos.x += s.nx * by; p.pos.z += s.nz * by;
      return;
    }
  }
  /** Lean on a slab: does it move? */
  private push(dt: number): void {
    const p = this.h.player, { x: X, z: Z } = p.press, hard = hypot(X, Z);
    this.wrongT -= dt;
    if (hard < 0.2 || p.flying || p.pos.y < FOOT - 0.5 || p.pos.y > FOOT + 2.4) { this.pushT = Math.max(0, this.pushT - dt * 2); return; }
    for (const b of this.near) for (const s of b.slabs) {
      if (!slabLoose(this.g, s)) continue;
      const off = this.off.get(s.key) ?? s.off, dx = p.pos.x - 0.5 - s.x, dz = p.pos.z - 0.5 - s.z, a = dx * s.ax + dz * s.az - HALF - off, n = dx * s.nx + dz * s.nz;
      if (a < -1.1 || a > HALF + 0.2 || n < -0.6 || n > DEEP + 0.2) continue;
      if (a < HALF - 0.4 || -(X * s.ax + Z * s.az) < hard * 0.55) { // (against its face, or from the wrong end)
        if (a < HALF - 0.4 && (this.wrong += dt) > 0.7) { this.wrong = 0; this.wrongT = 5; }
        return;
      }
      this.wrong = this.wrongT = 0;
      if ((this.pushT += dt) < PUSH) return;
      this.pushT = 0;
      this.slide(b, s, off - 1, off);
      return;
    }
  }
  private slide(b: Bed, s: Slab, off: number, was: number): void {
    const { audio, player: p, entities } = this.h, fx = audio as AudioEngine;
    // (whoever stands in its way is moved along)
    for (const e of entities.entities) { const dx = e.pos.x - 0.5 - s.x, dz = e.pos.z - 0.5 - s.z, a = dx * s.ax + dz * s.az - HALF - off, n = dx * s.nx + dz * s.nz; if (a > -1.2 && a < 0.6 && n > -1 && n < DEEP + 0.2 && e.pos.y < FOOT + TALL) { e.pos.x += s.nx * (DEEP + 0.4 - n); e.pos.z += s.nz * (DEEP + 0.4 - n); } }
    this.stand(s, off, was);
    fx.dig('stone', 0.9, 0.5); fx.dig('sand', 0.8, 0.6);
    p.shakeT = p.shakeDur = 0.22; p.shakeMag = 0.035;
    for (let i = 0; i < 12; i++) { const [x, z] = cell(s, HALF + off + random() * HALF - 0.5, DEEP - 0.6 + random() * 0.4); particles.dust(x + 0.5, FOOT + 0.1 + random() * 0.5, z + 0.5, 0.5, 0.2, s.nx * 0.7, s.nz * 0.7); }
    for (let i = 0; i < 4; i++) { const [x, z] = cell(s, HALF + off + i, DEEP); particles.blockBurst(x, FOOT, z, N.LOOSE, 2); }
    if (off === 0) this.soul = null;
    if (off === 0) this.home = { b, s, t: 0, done: false, seen: 0 };
  }
  /** Its half is where it belongs. */
  private join(dt: number): void {
    const o = this.home;
    if (!o) return;
    o.t += dt;
    if (o.t < REST) return;
    if (!o.done) { o.done = true; this.mend(o.b, o.s); this.view = this.turn(o.s); return; }
    // (long enough to have turned round to it)
    const p = this.h.player, [x, z] = cell(o.s, HALF - 0.5, 0), dx = x + 0.5 - p.pos.x, dy = FOOT + 3 - p.pos.y - 1.6, dz = z + 0.5 - p.pos.z, v = p.lookDir();
    if ((dx * v.x + dy * v.y + dz * v.z) / hypot(dx, dy, dz) > 0.75) o.seen += dt;
    if (hypot(dx, dz) < 9 && (o.t < REST + GLOW || (o.seen < 1.2 && o.t < REST + GLOW * 2))) return;
    this.home = null;
    if (this.g.slipped) this.wake(o.b, o.s);
  }
  /** It sets you back a few steps, turned to what you have made whole. */
  private view: { x: number; z: number; yaw: number; pitch: number; t: number; was: number } | null = null;
  private turn(s: Slab): Beds['view'] {
    const p = this.h.player, [x, z] = cell(s, HALF - 0.5, 4.6), dx = p.pos.x - 0.5 - s.x, dz = p.pos.z - 0.5 - s.z, a = dx * s.ax + dz * s.az, n = dx * s.nx + dz * s.nz;
    if (a < -4 || a > 16 || n < -DEEP || n > 6 || abs(p.pos.y - FOOT) > 2) return null;
    // (never left standing where the wall has just closed)
    if (n < 1.32) { p.pos.x += s.nx * (1.32 - n); p.pos.z += s.nz * (1.32 - n); }
    if (p.flying) return null;
    return { x: x + 0.5, z: z + 0.5, yaw: Math.atan2(s.nx, s.nz), pitch: 0.29, t: 0, was: p.yaw };
  }
  private see(dt: number): void {
    const v = this.view, p = this.h.player;
    if (!v) return;
    // (a hand on the mouse is stronger)
    if (abs(p.yaw - v.was) > 0.02 || p.dead || (v.t += dt) > 1.5) { this.view = null; return; }
    const k = 1 - Math.exp(-dt * min(1, v.t * 3) * 5), d = Math.atan2(sin(v.yaw - p.yaw), cos(v.yaw - p.yaw));
    p.yaw += d * k; p.pitch += (v.pitch - p.pitch) * k; v.was = p.yaw;
    p.pos.x += (v.x - p.pos.x) * k; p.pos.z += (v.z - p.pos.z) * k; p.vel.x = p.vel.z = 0;
  }
  /** What had been printed there gets up and goes ahead to the next slab. */
  private wake(b: Bed, s: Slab): void {
    const [x, z] = cell(s, HALF, 2), o = this.next(x + 0.5, z + 0.5);
    if (!o || o.b !== b) return;
    const shut = new Set<string>();
    for (const q of b.slabs) if (slabLoose(this.g, q)) for (const [X, , Z] of slabCells(q, this.off.get(q.key) ?? q.off)) shut.add(`${X},${Z}`);
    const e = this.end(o.s, o.off), way = lanePath(b, [x, z], [e.x, e.z], (X, Z) => shut.has(`${X},${Z}`));
    if (way.length > 3) this.soul = { print: s.print, way, i: 0, t: 0, to: o.s };
  }
  private walk(dt: number): void {
    const o = this.soul;
    if (!o) return;
    const p = this.h.player.pos;
    if (this.home || !slabLoose(this.g, o.to)) { this.soul = null; return; }
    const last = o.way.length - 1, at = o.way[min(last, floor(o.i))], d = hypot(at[0] - p.x, at[1] - p.z);
    if (d > 60) { this.soul = null; return; }
    // (it waits when you fall behind, and does not let you run past it)
    const v = d > 13 ? 0 : d < 5 ? 7.5 : 5;
    const was = floor(o.t / 0.11); o.t += dt; o.i = min(last, o.i + v * dt);
    if (floor(o.t / 0.11) === was || !particles.room(0.7)) return;
    const [x, z] = o.way[floor(o.i)], [X, Z] = o.way[min(last, floor(o.i) + 1)], l = hypot(X - x, Z - z) || 1, ux = (X - x) / l, uz = (Z - z) / l, k = was;
    this.track(o.print, x, z, ux, uz, k, o.t, v > 0 && o.i < last);
  }
  /** One step of it: a glow at the height of its body, and what it leaves behind. */
  private track(print: number, x: number, z: number, ux: number, uz: number, k: number, t: number, on: boolean): void {
    const side = k & 2 ? 1 : -1, dot = (f: number, u: number, y: number, size: number, life: number, vy = 0, a = 0.9): void => particles.add({ kind: P.DOT, x: x + ux * f - uz * u, y: FOOT + y, z: z + uz * f + ux * u, vx: 0, vy, vz: 0, life, size, r: 1, g: 0.78, b: 0.42, a, add: true, lit: LIT.SELF, inT: 0.12, outT: min(1, life * 0.4) });
    const high = print === 1 ? 1.3 + sin(t * 3) * 0.35 : 0.9;
    dot(0, 0, high, 1.1, 0.5, 0, 0.3); dot(0, 0, high, 0.42, 0.4, 0, 0.8);
    if (!on) { dot((random() - 0.5) * 1.2, (random() - 0.5) * 1.2, 0.2, 0.13, 1.4, 1.2); return; }
    if (k % 2 === 0) {
      if (print === 0) { dot(0, side * 0.5, 0.13, 0.3, 3.4); for (const a of [-0.17, 0, 0.17]) dot(0.32, side * 0.5 + a, 0.13, 0.13, 3.4); }
      else if (print === 4) { dot(0, side * 0.24, 0.13, 0.24, 3.4); dot(0.26, side * 0.24, 0.13, 0.24, 3.4); }
      else if (print === 3) { dot(0, side * 0.4, 1.3 + sin(k) * 0.1, 0.22, 2.6); for (let i = -1; i < 2; i++) dot(i * 0.12, side * 0.4, 1.54, 0.1, 2.6); }
    }
    if (print === 1) for (let i = 0; i < 4; i++) dot(-i * 0.3, sin(t * 6 - i) * 0.26, high, 0.42 - i * 0.09, 0.8);
    else if (print === 2) dot((random() - 0.5) * 0.8, (random() - 0.5) * 1.2, 1.9, 0.2, 2, -0.8);
    dot((random() - 0.5) * 0.7, (random() - 0.5) * 0.7, 0.4 + random() * 1.3, 0.1, 0.6, 0.5);
  }
  /** All five: they go by before you, one behind the other, and then call out over the
   *  walls, each from its own place, and it is one tune. */
  private finale(dt: number): void {
    const o = this.end5;
    this.peace -= dt;
    if (!o) return;
    const was = o.t, fx = this.h.audio as AudioEngine; o.t += dt;
    const k = floor(o.t / 0.09), s = o.s;
    if (k !== floor(was / 0.09)) for (let i = 0; i < PRINTS; i++) {
      const a = 13 - (o.t - 1.1 - i * 0.75) * 5.4;
      if (a > 13 || a < -3 || !particles.room(0.6)) continue;
      const [x, z] = cell(s, a, 1.6);
      this.track((s.print + 1 + i) % PRINTS, x + 0.5, z + 0.5, -s.ax, -s.az, k, o.t, true);
    }
    const n = floor((o.t - 5.6) / 0.42);
    if (n === floor((was - 5.6) / 0.42) || n < 0) return;
    if (n > 8) { this.end5 = null; return; }
    if (n < PRINTS) {
      const [x, z] = cell(o.b.slabs[(s.i + 1 + n) % PRINTS], HALF, 1);
      fx.noteBlock('chime', [0, 4, 7, 9, 12][n], 1);
      for (let i = 0; i < 40; i++) { const a = random() * 6.28, r = 0.4 + random(); particles.add({ kind: random() < 0.4 ? P.SPARK : P.DOT, x: x + 0.5 + cos(a) * r, y: FOOT + random() * 14, z: z + 0.5 + sin(a) * r, vx: 0, vy: 3 + random() * 6, vz: 0, life: 2.6, size: 0.2 + random() * 0.2, r: 1, g: 0.78, b: 0.42, a: 0.9, add: true, lit: LIT.SELF, inT: 0.1, outT: 0.9 }); }
    } else if (n === 7) { fx.noteBlock('chime', 12, 0.7); fx.noteBlock('chime', 0, 0.9); fx.noteBlock('bass', 0, 0.8); this.tell(256, 'The ground moved. Only a little.'); }
  }
  private mend(b: Bed, s: Slab): void {
    const { world: w, audio, player: p } = this.h, before = this.g.body, all = this.count(b) + 1 >= PRINTS;
    // (as it was at first, so that the land about it can be brought up to date as a whole)
    this.stand(s, s.off, 0);
    w.setBody(all ? { slipped: false, mended: [] } : { mended: [...before.mended, s.key] });
    this.draw([...slabCells(s, s.off).map(([x, y, z]) => [x, y, z, B.AIR] as [number, number, number, number]), ...wallCells(this.g, b, s)]);
    const [x, z] = cell(s, HALF, 1);
    this.mending.start(x, z, all ? 208 : HILL + 24, before);
    audio.play('explode', 0.32); audio.play('level');
    (audio as AudioEngine).noteBlock('chime', 2 + s.print * 2, 0.9);
    p.shakeT = p.shakeDur = 0.45; p.shakeMag = 0.09;
    for (let i = 0; i < 46; i++) { const [a, c] = cell(s, random() * HALF * 2 - 0.5, 0.7 + random() * 0.5); particles.glint(a + 0.5, FOOT + random() * TALL, c + 0.5, 1); }
    this.h.toast(m(LINES[s.print]));
    if (all) { this.end5 = { b, s, t: 0 }; this.peace = 45; }
    this.onWell?.(all);
  }

  /** Broken instead of pushed: it is all there again in a moment. */
  changed(x: number, y: number, z: number, was: number): void {
    if (!this.g.slipped || (was !== N.LOOSE && was !== N.PRINT_DULL) || y < FOOT || y >= FOOT + TALL) return;
    for (const b of this.near) for (const s of b.slabs) if (slabLoose(this.g, s) && slabCells(s, this.off.get(s.key) ?? s.off).some(([a, , c]) => a === x && c === z)) { this.healT = 1.4; this.wrongT = 5; }
  }
  private heal(): void {
    if (this.home) return;
    for (const b of this.near) for (const s of b.slabs) if (slabLoose(this.g, s) && this.there(s)) {
      const off = this.off.get(s.key) ?? s.off, w = this.h.world, p = this.h.player.pos, cells = slabCells(s, off);
      if (cells.every(([x, y, z, id]) => w.getBlock(x, y, z) === id)) continue;
      if (cells.some(([x, , z]) => abs(x + 0.5 - p.x) < 0.9 && abs(z + 0.5 - p.z) < 0.9)) { this.healT = 0.6; continue; }
      this.stand(s, off);
      const [x, z] = cell(s, HALF + off + 2, DEEP);
      for (let i = 0; i < 10; i++) particles.dust(x + random() * 2 - 0.5, FOOT + random() * TALL, z + random() * 2 - 0.5, 0.6, 0.18);
    }
  }

  update(dt: number): void {
    const p = this.h.player.pos, g = this.g;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.6;
      this.near = g.slipped ? bedsNear(g, p.x, p.z, HILL + 40) : [];
      for (const b of this.near) for (const s of b.slabs) if (!this.off.has(s.key) && slabLoose(g, s) && this.there(s)) { const off = this.read(s); if (off > 0) this.off.set(s.key, off); else this.stand(s, s.off); }
      this.to = groundSlipped(g, floor(p.x), floor(p.z)) ? 0 : 1;
      if (this.k < 0) this.k = this.to;
    }
    if (g.slipped && (!this.home || this.home.done)) { this.hold(dt); this.push(dt); }
    if (this.healT > 0 && (this.healT -= dt) <= 0) this.heal();
    this.join(dt);
    this.see(dt);
    this.walk(dt);
    this.finale(dt);
    this.mending.update(dt, p);
    this.k += (this.to - this.k) * min(1, dt * 0.8);
    const k = this.k;
    air.fog.copy(LOST.fog).lerp(WELL.fog, k); air.ambient.copy(LOST.ambient).lerp(WELL.ambient, k); air.glow.copy(LOST.glow).lerp(WELL.glow, k); air.glowK = LOST.glowK + (WELL.glowK - LOST.glowK) * k;
  }

  clear(): void {
    if (this.home && !this.home.done) { const { b, s } = this.home; this.h.world.setBody(this.count(b) + 1 >= PRINTS ? { slipped: false, mended: [] } : { mended: [...this.g.mended, s.key] }); }
    this.home = null; this.soul = this.end5 = this.view = null; this.peace = 0; this.near = []; this.off.clear(); this.mending.clear(); this.lookT = 0; this.k = -1; this.healT = 0; this.aim = null;
  }
  dispose(): void { this.clear(); air.fog.copy(WELL.fog); air.ambient.copy(WELL.ambient); air.glow.copy(WELL.glow); air.glowK = WELL.glowK; }
}
