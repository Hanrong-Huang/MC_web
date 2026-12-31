// By paper plane to the shelf, and along it: what moves on the way. The plane
// carries a bean and nobody heavier; hold jump and it climbs, let go and it
// sinks. On the shelf: a pendulum, a toy wagon over a gap, and books that come
// down from the row behind.

import * as THREE from 'three';
import { clamp01, damp, smooth, smoother } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import { LANDING, PLANE } from './mapDesk';
import { LINE, LOWER, UPPER } from './mapShelf';
import { M, rnd, T, type Shape } from './room';
import { thing } from './set';
import type { Size } from './size';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, o: Shape['o']): Shape => ({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });
const DX = LANDING.x - PLANE.x, DZ = LANDING.z - PLANE.z, LEN = Math.hypot(DX, DZ), UX = DX / LEN, UZ = DZ / LEN;
/** the camera of the flight looks north-east, so the plane goes left */
export const FLIGHT = { kind: 'side' as const, yaw: Math.atan2(UZ, -UX), on: { x: PLANE.x, z: PLANE.z }, dist: 23, lift: 4, wide: 22, tall: 62 };
export const ALONG = { kind: 'side' as const, yaw: 0, on: { x: 0, z: LINE }, dist: 20, lift: 3.4, wide: 17, tall: 58 };
const SPEED = 6.4;

/** The paper plane. */
export class Plane {
  state: 'wait' | 'fly' | 'land' | 'there' = 'wait';
  private mesh: THREE.Mesh;
  private s = 0; private y = 0; private vy = 0; private tip = 0; private still = 0; private t = 0;
  /** in its way: hanging moons and a flock of paper birds; along the flight, height, size */
  private things: { mesh: THREE.Mesh; s: number; y: number; r: number; sway: number; string: boolean; hit: number }[] = [];
  private motes: { s: number; y: number; got: boolean }[] = [];
  /** too heavy: somebody full-sized climbed on */
  heavy = 0;
  bumps = 0; caught = 0;

  constructor(private run: Run, private size: Size) {
    const r = run.host.renderer, W = 0xe9e4d6;
    this.mesh = thing(r, [
      box(-2.6, 0.22, -2.1, 2, 0.3, -0.16, T.PAPER, { c: W, rx: 0.16, print: M.PRINT, sign: 8 }), box(-2.6, 0.22, 0.16, 2, 0.3, 2.1, T.PAPER, { c: W, rx: -0.16, print: M.PRINT, sign: 8 }),
      box(-3.4, 0.16, -0.9, -2.2, 0.24, 0.9, T.PAPER, { c: W }), box(-4, 0.12, -0.35, -3.3, 0.2, 0.35, T.PAPER, { c: W }),
      box(-2.8, -0.62, -0.1, 1.8, 0.28, 0.1, T.PAPER, { c: 0xcfc8b6 }), box(1.2, -0.1, -2.05, 2, 0.5, -1.95, T.PAPER, { c: 0xb9503c }), box(1.2, -0.1, 1.95, 2, 0.5, 2.05, T.PAPER, { c: 0xb9503c }),
    ]);
    run.scene.add(this.mesh);
    const hung = (s: number, y: number, rr: number, c: number, sway: number): void => { const m = thing(r, [{ form: 'ball', x0: -rr, y0: -rr, z0: -rr, x1: rr, y1: rr, z1: rr, t: T.PLAIN, o: { c, print: M.PRINT, sign: 10 }, n: 12, taper: 1 }, box(-0.06, rr, -0.06, 0.06, 34, 0.06, T.PLAIN, { c: 0xcfc8b6 })]); run.scene.add(m); this.things.push({ mesh: m, s, y, r: rr, sway, string: true, hit: 0 }); };
    hung(17, 68.5, 1.9, 0xc99a3c, 1.4); hung(27, 63, 1.5, 0x416f9a, 2.2); hung(37, 71.5, 2.2, 0xb9503c, 2.4); hung(46, 65, 1.6, 0x5f9272, 3.2); hung(54, 73, 1.8, 0x7f5475, 2.2);
    for (const [s, y] of [[11, 66], [17, 63.5], [22, 66.5], [27, 68], [32, 69], [37, 66.5], [42, 69.5], [46, 71], [50, 69], [55, 68]]) this.motes.push({ s, y, got: false });
    this.reset();
  }
  /** back on its pile (or already over there) */
  reset(there = false): void {
    this.state = there ? 'there' : 'wait'; this.s = there ? LEN : 0; this.y = there ? LANDING.y : PLANE.y; this.vy = this.tip = this.still = 0; this.t = 0;
    for (const m of this.motes) m.got = false;
    this.place();
  }
  /** friends in the air, each on a plane of their own */
  private guests = new Map<number, { mesh: THREE.Mesh; at: { x: number; y: number; z: number }; y0: number }>();
  flies(id: number, on: boolean): void {
    const g = this.guests.get(id);
    if (!on) { if (g) { this.run.scene.remove(g.mesh); this.guests.delete(id); } return; }
    if (g) return;
    const mesh = new THREE.Mesh(this.mesh.geometry, this.mesh.material); this.run.scene.add(mesh);
    this.guests.set(id, { mesh, at: { x: PLANE.x, y: PLANE.y + 0.86, z: PLANE.z }, y0: PLANE.y });
  }
  seat(id: number): { x: number; y: number; z: number } | null { return this.guests.get(id)?.at ?? null; }
  private others(dt: number): void {
    const party = this.run.party;
    for (const [id, g] of this.guests) {
      const m = party?.mates.get(id);
      if (!m || m.dead) { this.flies(id, false); continue; }
      const k = 1 - Math.exp(-7 * dt), a = g.at;
      a.x += (m.pos.x - a.x) * k; a.y += (m.pos.y - a.y) * k; a.z += (m.pos.z - a.z) * k;
      g.mesh.visible = !this.flying || Math.hypot(a.x - this.mesh.position.x, a.y - this.mesh.position.y, a.z - this.mesh.position.z) > 2.6; // (side by side: then it is one plane that carries both)
      const vy = dt > 0 ? (a.y - g.y0) / dt : 0; g.y0 = a.y;
      g.mesh.position.set(a.x, a.y - 0.31, a.z); g.mesh.rotation.order = 'YXZ'; g.mesh.rotation.set(Math.sin(this.t * 1.3 + id) * 0.05, Math.atan2(UZ, -UX), Math.max(-0.35, Math.min(0.35, -vy * 0.05)));
    }
  }
  private x(): number { return PLANE.x + UX * this.s; }
  private z(): number { return PLANE.z + UZ * this.s; }
  private place(): void {
    const m = this.mesh;
    m.position.set(this.x(), this.y + (this.state === 'wait' ? 0.62 : 0.55), this.z());
    m.rotation.set(0, Math.atan2(UZ, -UX), 0, 'YXZ');
    m.rotation.z = -this.vy * 0.05 + this.tip; m.rotation.x = Math.sin(this.t * 1.3) * 0.05;
  }
  get flying(): boolean { return this.state === 'fly' || this.state === 'land'; }

  update(dt: number, near: boolean): void {
    for (const o of this.things) o.mesh.visible = near && this.state !== 'there';
    this.mesh.visible = near;
    if (!near || dt <= 0) return;
    if (this.guests.size) this.others(dt);
    const run = this.run, p = run.player;
    this.t += dt; this.tip *= Math.exp(-3 * dt);
    if (this.state === 'wait') {
      const on = !p.dead && Math.abs(p.pos.x - PLANE.x) < 1.9 && Math.abs(p.pos.z - PLANE.z) < 1.6 && p.pos.y < PLANE.y + 0.5 && p.pos.y > PLANE.y - 0.3 && p.onGround;
      if (on && !this.size.small) { this.heavy += dt; this.tip = damp(this.tip, 0.12, 6, dt); if (this.still <= 0) { this.still = 1.4; run.sfx('flipDud', { vol: 0.5 }); } this.still -= dt; } else if (on) { this.still = Math.max(0, this.still) + dt; if (this.still > 0.55) this.off(); } else this.still = 0;
    } else if (this.state === 'fly') this.fly(dt);
    else if (this.state === 'land') this.lands(dt);
    for (const o of this.things) {
      o.hit = Math.max(0, o.hit - dt);
      const x = PLANE.x + UX * o.s, z = PLANE.z + UZ * o.s, sw = Math.sin(this.t * 1.1 + o.s) * 0.035 + o.hit * Math.sin(o.hit * 16) * 0.2;
      o.mesh.position.set(x + UX * sw * 20, o.y + Math.sin(this.t * 0.8 + o.s * 2) * o.sway, z + UZ * sw * 20);
      o.mesh.rotation.y = this.t * 0.6;
    }
    this.place();
  }
  private off(): void {
    this.run.party?.level('fly', 1);
    this.state = 'fly'; this.t = 0; this.vy = 3.6; this.size.held = true;
    this.run.view.set(FLIGHT); this.run.sfx('dive');
  }
  private fly(dt: number): void {
    const run = this.run, p = run.player, up = run.host.input.held('jump') || run.host.input.held('forward') || (run.host.input.moveAxis?.y ?? 0) > 0.35;
    // the camera swings round first; nothing happens until it has
    const go = run.view.moving ? 0.35 : 1;
    this.vy = damp(this.vy, run.view.moving ? 0.8 : up ? 6.2 : -4.6, 2.6, dt);
    this.s += SPEED * go * dt;
    this.y += this.vy * dt;
    // it finds the shelf by itself at the end; it stays clear of the ground and the lamp's heat
    const near = smooth(clamp01((this.s - LEN + 13) / 13)), lo = 60.4 + (LANDING.y + 1.2 - 60.4) * near, hi = 77 - 4 * near;
    if (this.y < lo) { this.y = damp(this.y, lo, 9, dt); this.vy = Math.max(this.vy, 1.5); }
    if (this.y > hi) { this.y = hi; this.vy = Math.min(0, this.vy); }
    this.carry();
    for (const m of this.motes) {
      if (m.got) continue;
      const x = PLANE.x + UX * m.s, z = PLANE.z + UZ * m.s;
      if (Math.abs(m.s - this.s) < 24 && Math.random() < dt * 16) { const u = Math.random() * 6.283; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * 0.4, y: m.y + Math.sin(u) * 0.4, z, vx: 0, vy: 0.3, vz: 0, life: 0.6, size: 0.12, grow: 0.02, r: 0.9, g: 0.72, b: 0.32, a: 0.9, lit: LIT.SELF, inT: 0.1, outT: 0.3 }); }
      if (Math.abs(m.s - this.s) < 1.7 && Math.abs(m.y - this.y - 0.4) < 1.9) { m.got = true; this.caught++; p.hp = Math.min(20, p.hp + 1); run.sfx('hit', { pitch: this.caught, vol: 0.6 }); for (let i = 0; i < 10; i++) { const u = i * 0.63; particles.add({ kind: P.PIXEL, x, y: m.y, z, vx: Math.cos(u) * 4, vy: Math.sin(u) * 4, vz: 0, life: 0.4, size: 0.066, grow: 0.02, r: 0.9, g: 0.72, b: 0.32, lit: LIT.SELF, drag: 3, outT: 0.2 }); } }
    }
    for (const o of this.things) {
      if (o.hit > 0 || Math.abs(o.s - this.s) > o.r + 1.8 || Math.abs(o.mesh.position.y - this.y - 0.3) > o.r + 0.7) continue;
      o.hit = 1.2; this.bumps++;
      this.vy = this.y > o.mesh.position.y ? 6 : -5; this.tip = 0.5; this.s -= 0.8;
      run.sfx('block', { pitch: 2 }); run.shake(0.25, 0.14); run.strike(2, o.mesh.position.x, o.mesh.position.z, 0);
    }
    if (this.s >= LEN - 5) { this.state = 'land'; this.t = 0; this.from = this.y; }
  }
  private from = 0;
  private lands(dt: number): void {
    const k = clamp01(this.t / 0.9);
    this.s = LEN - 5 + 5 * (1 - (1 - k) * (1 - k)); this.y = this.from + (LANDING.y - this.from) * smoother(k); this.vy = (1 - k) * -2;
    void dt;
    this.carry();
    if (k < 1) return;
    this.run.party?.level('fly', 0);
    this.state = 'there'; this.vy = 0; this.size.held = false;
    this.run.sfx('swish', { pitch: 2 }); this.run.view.set(ALONG);
    const p = this.run.player; p.vel.x = 3; p.pos.z = LINE;
  }
  private carry(): void { const p = this.run.player; p.pos.x = this.x(); p.pos.y = this.y + 0.86; p.pos.z = this.z(); p.vel.x = UX * 0.1; p.vel.z = 0; p.vel.y = 0; p.onGround = true; p.clearFall(); }
  dispose(): void { for (const id of [...this.guests.keys()]) this.flies(id, false); for (const m of [this.mesh, ...this.things.map((o) => o.mesh)]) { this.run.scene.remove(m); m.geometry.dispose(); } }
}

/** What moves on the shelf. */
export class ShelfLife {
  private bob: THREE.Mesh; private bobT = 0;
  private wagon: THREE.Mesh; private wx = 102; private wheel = 0; private wdir = -1; private wait = 0; private riding = false;
  private books: { mesh: THREE.Mesh; x: number; w: number; h: number; k: number; t: number; state: 'up' | 'warn' | 'fall' | 'down' | 'rise' }[] = [];
  private gapT = 0; private far = 72;
  hits = 0;

  constructor(private run: Run) {
    const r = run.host.renderer;
    // a pendulum from the board above
    this.bob = thing(r, [box(-0.18, -9.6, -0.18, 0.18, 0, 0.18, T.TIN, { c: 0xc99a3c }), { form: 'rodz', x0: -1.5, y0: -11.9, z0: -0.7, x1: 1.5, y1: -8.9, z1: 0.7, t: T.TIN, o: { c: 0xc99a3c, print: M.PRINT, sign: 4 }, n: 14, taper: 1 }]);
    this.bob.position.set(98.5, UPPER + 13, LINE);
    const wheel = (x: number, z: number): Shape => ({ form: 'rodz', x0: x - 0.6, y0: -0.9, z0: z - 0.25, x1: x + 0.6, y1: 0.3, z1: z + 0.25, t: T.PLAIN, o: { c: 0x3a3530, print: M.PRINT, sign: 7 }, n: 10, taper: 1 });
    this.wagon = thing(r, [box(-2.4, 0, -2, 2.4, 0.9, 2, T.PLAIN, { c: 0xb9503c, print: M.PRINT, sign: 11 }), box(-2.7, 0.2, -0.4, -2.4, 0.7, 0.4, T.TIN, { c: 0x9aa0a6 }), box(2.4, 0.2, -0.4, 2.7, 0.7, 0.4, T.TIN, { c: 0x9aa0a6 }), wheel(-1.4, 2.2), wheel(1.4, 2.2), wheel(-1.4, -2.2), wheel(1.4, -2.2)]);
    run.scene.add(this.bob, this.wagon);
    // the books that fall, from the row behind: x from 70 down to 48
    let x = 70;
    for (let k = 0; x > 49; k++) {
      const w = 3, h = 8 + rnd(k, 31) * 1.5, c = [0xb9503c, 0xc99a3c, 0x5f9272, 0x416f9a, 0x7f5475][k % 5], m = thing(r, [box(-w / 2 + 0.05, 0, -1.6, w / 2 - 0.05, h, 0, T.CLOTH, { c, print: M.SPINE, sign: k % 8 })]);
      m.position.set(x - w / 2, LOWER, 5); run.scene.add(m);
      this.books.push({ mesh: m, x: x - w / 2, w, h, k: 0, t: 0, state: 'up' });
      x -= w + 0.15;
    }
    this.reset();
  }
  reset(): void { this.wx = 108.5; this.wdir = -1; this.wait = 1; for (const b of this.books) { b.state = 'up'; b.k = b.t = 0; b.mesh.rotation.x = 0; } this.far = 72; this.gapT = 0; }

  update(dt: number, near: boolean): void {
    this.bob.visible = this.wagon.visible = near;
    for (const b of this.books) b.mesh.visible = near;
    if (!near || dt <= 0) return;
    this.swing(dt); this.roll(dt); this.fall(dt);
  }
  /** It passes over a bean, not over you. */
  private swing(dt: number): void {
    const run = this.run, p = run.player;
    if (run.party) this.bobT = run.party.clock; else this.bobT += dt; // (friends see it swing alike)
    const u = Math.sin(this.bobT * 1.75) * 0.62, x = 98.5 + Math.sin(u) * 10.4, y = UPPER + 13 - Math.cos(u) * 10.4;
    this.bob.rotation.z = u;
    if (Math.abs(Math.cos(this.bobT * 1.75)) > 0.995 && Math.abs(p.pos.x - 98) < 20) run.sfx('swish', { x, y, z: LINE, pitch: -5, vol: 0.5 });
    if (!p.dead && p.pos.y > UPPER - 1 && p.pos.y < UPPER + 8 && Math.abs(p.pos.x - x) < 1.6 + p.box.w / 2 && p.pos.y + p.box.h > y - 1.4 && p.pos.y < y + 1.4 && run.strike(3, x - Math.cos(this.bobT * 1.75) * 3, LINE, 10)) { this.hits++; run.shake(0.2, 0.14); }
  }
  /** To and fro over the gap; it carries whoever stands on it. */
  private roll(dt: number): void {
    const p = this.run.player, was = this.wx, top = LOWER + 0.02;
    if (this.run.party) { // (by the clock they all have: 16.8 blocks there, a rest, and back)
      const go = 16.8 / 3.6, T = (this.run.party.clock % (2 * go + 3) + 2 * go + 3) % (2 * go + 3), to = this.run.t < 1 ? 99 : 9 * dt;
      const at = T < go ? 108.4 - T * 3.6 : T < go + 1.5 ? 91.6 : T < 2 * go + 1.5 ? 91.6 + (T - go - 1.5) * 3.6 : 108.4;
      this.wx += Math.max(-to, Math.min(to, at - this.wx));
      this.wait = T < go ? 0 : T < go + 1.5 ? go + 1.5 - T : T < 2 * go + 1.5 ? 0 : 2 * go + 3 - T;
    } else if (this.wait > 0) this.wait -= dt; else { this.wx += this.wdir * 3.6 * dt; if (this.wx < 91.6 || this.wx > 108.4) { this.wx = Math.max(91.6, Math.min(108.4, this.wx)); this.wdir = -this.wdir; this.wait = 1.5; this.run.sfx('block', { x: this.wx, y: LOWER, z: LINE, pitch: -4, vol: 0.5 }); } }
    this.wagon.position.set(this.wx, LOWER - 0.9 + 0.04, 7.8);
    const on = !p.dead && Math.abs(p.pos.x - this.wx) < 2.55 + p.box.w / 2 && p.pos.y > top - 0.7 && p.pos.y < top + 0.25 && p.vel.y <= 0.1;
    this.riding = on;
    if (on) { p.pos.x += this.wx - was; p.pos.y = top; p.vel.y = 0; p.onGround = true; p.clearFall(); }
    this.wheel += this.wx - was;
  }
  get onWagon(): boolean { return this.riding; }
  /** One after another they lean out of the row and come down; get past before the next. */
  private fall(dt: number): void {
    const run = this.run, p = run.player, here = !p.dead && Math.abs(p.pos.y - LOWER) < 7 && p.pos.x < 71.5 && p.pos.x > 46 && !run.view.moving;
    this.gapT -= dt;
    if (here && this.gapT <= 0) { // the one you are at, or the next on the way
      const x = p.pos.x + Math.max(-3.5, Math.min(1, p.vel.x * 0.75)), b = this.books.find((o) => o.state === 'up' && Math.abs(o.x - x) < 1.7);
      if (b) { b.state = 'warn'; b.t = 0; this.gapT = 0.95; run.sfx('warnTiles', { x: b.x, y: LOWER + 5, z: LINE, vol: 0.75, pitch: 2 }); }
    }
    this.far = Math.min(this.far, p.pos.x);
    for (const b of this.books) {
      if (b.state === 'up') continue;
      b.t += dt;
      if (b.state === 'warn') { b.k = 0.1 * smooth(clamp01(b.t / 0.5)) + Math.sin(b.t * 38) * 0.006; if (b.t > 0.85) { b.state = 'fall'; b.t = 0; } } else if (b.state === 'fall') {
        const q = clamp01(b.t / 0.34); b.k = 0.1 + 0.9 * q * q;
        if (q >= 1) {
          b.state = 'down'; b.t = 0; b.k = 1;
          run.sfx('slam', { x: b.x, y: LOWER, z: LINE, pitch: -4, vol: 0.8 }); run.shake(0.22, 0.15);
          if (!p.dead && Math.abs(p.pos.x - b.x) < b.w / 2 + p.box.w / 2 - 0.1 && p.pos.y < LOWER + 2.5 && run.strike(p.size < 1 ? 2 : 3, b.x + (p.pos.x > b.x ? -2 : 2), LINE, 8)) this.hits++;
          for (let i = 0, n = particles.amount(14); i < n; i++) particles.add({ kind: P.PUFF, x: b.x + (Math.random() - 0.5) * 3, y: LOWER + 0.3, z: LINE + 1.6, vx: (Math.random() - 0.5) * 6, vy: 1, vz: 1, life: 0.6, size: 0.25, grow: 0.7, r: 0.6, g: 0.58, b: 0.55, a: 0.45, drag: 3, outT: 0.4 });
        }
      } else if (b.state === 'down') { if (b.t > 0.7) { b.state = 'rise'; b.t = 0; } } else { b.k = 1 - smooth(clamp01(b.t / 0.8)); if (b.t > 0.8) { b.state = 'up'; b.k = 0; } }
      b.mesh.rotation.x = b.k * (Math.PI / 2 - 0.1);
    }
  }
  dispose(): void { for (const m of [this.bob, this.wagon, ...this.books.map((b) => b.mesh)]) { this.run.scene.remove(m); m.geometry.dispose(); } }
}
