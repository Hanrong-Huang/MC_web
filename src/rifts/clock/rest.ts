// The tower at rest: its clocks go, a lift runs up the middle, and in the
// glasshouse time still answers to whoever walks round with it, though only for
// what grows, and only forwards. Nothing the player put down is touched.

import { B, I } from '../../engine/Blocks';
import { damp } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { m } from '../../i18n';
import type { Air, Cue } from '../run/Level';
import type { Run } from '../run/Run';
import { T, type Draw } from './draw';
import type { Face } from './face';
import { GARDEN, STOPS } from './home';
import { baseAt, OUT, R, ROUND, sOf, TOP, WALL } from './plan';
import type { Scene } from './scene';
import type { Time } from './time';

/** half of the lift's floor, and how fast it goes */
const HALF = 2.95, SPEED = 9;
/** what a crop does by itself in a second (main.ts, growIndoors): a walk with the clock adds three times that */
const GROWTH = 0.0073;
const NEXT = new Map<number, number>([[B.WHEAT_0, B.WHEAT_1], [B.WHEAT_1, B.WHEAT_2], [B.CARROT_0, B.CARROT_1], [B.CARROT_1, B.CARROT_2], [B.POTATO_0, B.POTATO_1], [B.POTATO_1, B.POTATO_2], [B.BEETROOT_0, B.BEETROOT_1], [B.BEETROOT_1, B.BEETROOT_2]]);

export class Rest {
  /** the lift: where it is, where it goes */
  y = 14;
  goal = 14;
  private aboard = false;
  private held = false;
  private turn = 0;
  private s = 0;
  private angle = NaN;
  /** how briskly you walk round with the clock (0..1), and against it */
  private round = 0;
  way = 0;
  private crops: number[] = [];
  private look = 0;
  private due = 0;
  private hour = 10;
  readonly did = { rode: 0, grown: 0 };

  constructor(private run: Run, private time: Time, private draw: Draw, private place: Scene, private face: Face, private air: Air) {
    const a = air;
    // the fire outside is an evening sun by now
    a.fog.setRGB(0.44, 0.25, 0.14); a.top.setRGB(0.15, 0.11, 0.17); a.low.setRGB(1.05, 0.42, 0.13);
    a.ambient.setRGB(0.38, 0.32, 0.29); a.sky.setRGB(0.92, 0.76, 0.6); a.key.setRGB(0.95, 0.6, 0.32); a.dir.set(-0.5, 0.5, -0.62).normalize();
    a.near = 48; a.far = 140;
    place.alive = TOP + 20;
    run.host.renderer.culler.hidden = this.hidden;
  }
  dispose(): void { this.run.host.renderer.culler.hidden = null; }

  /** From the streets the tower stands before half the town, and nobody sees its
   *  innermost rooms: no chunk behind it is drawn, nor those four. (The camera's
   *  own way over the wall counts, not the player's feet.) */
  private hidden = (cx: number, cz: number): boolean => {
    const p = this.run.host.renderer.camera.position, d = Math.hypot(p.x, p.z);
    if (d < OUT + 1 || p.y > 44) return false;
    if (cx >= -1 && cx <= 0 && cz >= -1 && cz <= 0) return d > OUT + 10;
    for (let k = 0; k < 4; k++) {
      const x = (cx + (k & 1)) * 16 - p.x, z = (cz + (k >> 1)) * 16 - p.z, l2 = x * x + z * z, t = -(p.x * x + p.z * z) / l2; // (the nearest the line of sight comes to the axis)
      if (t <= 0 || t >= 1 || Math.hypot(p.x + x * t, p.z + z * t) > WALL - 3) return false;
    }
    return true;
  };

  // --- the lift ----------------------------------------------------------------------------------

  private stop(y: number): number { let b = 0; for (let i = 1; i < STOPS.length; i++) if (Math.abs(STOPS[i][0] - y) < Math.abs(STOPS[b][0] - y)) b = i; return b; }
  private lift(dt: number): void {
    const run = this.run, p = run.player, x = p.pos.x, z = p.pos.z, inside = Math.abs(x) < HALF && Math.abs(z) < HALF, feet = p.pos.y;
    const on = inside && !p.flying && !p.dead && p.up > 0 && p.vel.y <= 0.02 && feet <= this.y + 0.08 && feet > this.y - Math.max(0.7, -p.vel.y * dt * 1.6 + 0.2);
    if (inside && !p.flying && feet > this.y + 0.1 && p.vel.y < -8) { p.vel.y = -8; p.clearFall(); } // (it breaks a fall down the shaft)
    if (on || this.aboard && inside && !p.dead && !p.flying) {
      const up = run.host.input.held('jump'), down = p.sneaking, i = this.stop(this.goal);
      if (!this.held && (up || down) && Math.abs(this.goal - this.y) < 0.5) {
        const next = STOPS[Math.max(0, Math.min(STOPS.length - 1, i + (up ? 1 : -1)))][0];
        if (next !== this.goal) { this.goal = next; this.did.rode++; run.sfx('cog', { x: 0, y: this.y, z: 0, vol: 0.5 }); } else run.sfx('flipDud', { vol: 0.5 });
      }
      this.held = up || down; this.aboard = true;
    } else {
      this.aboard = false; this.held = false;
      // it waits on the storey you are on, once you come near the shaft
      const q = STOPS[this.stop(feet)][0];
      if (!inside && Math.hypot(x, z) < 15 && Math.abs(feet - q) < 2.5 && this.goal !== q) { this.goal = q; if (Math.abs(this.y - q) < 60) run.sfx('cog', { x: 0, y: q, z: 0, vol: 0.4 }); }
    }
    const d = this.goal - this.y, far = Math.min(Math.abs(d), Math.max(0.6, Math.min(this.aboard ? SPEED : SPEED * 3, Math.abs(d) * 2.4)) * dt);
    this.y += Math.sign(d) * far; this.turn += Math.sign(d) * far;
    if (Math.abs(d) > 0 && Math.abs(d) < 0.02) this.y = this.goal;
    if (this.aboard) { p.pos.y = this.y; p.vel.y = 0; p.onGround = true; p.clearFall(); }
  }

  // --- the garden -----------------------------------------------------------------------------------

  /** Round the garden with the clock, and what stands in it hurries: three steps for every one of its own. */
  private grow(dt: number): void {
    const p = this.run.player, { x0, x1, z0, z1, y } = GARDEN, cx = (x0 + x1) / 2, r = Math.hypot(p.pos.x, p.pos.z), here = r > 5 && r < 33 && p.pos.y > y - 13 && p.pos.y < y + 9;
    const a = Math.atan2(p.pos.x, -p.pos.z);
    let d = Number.isNaN(this.angle) ? 0 : a - this.angle;
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    this.angle = a;
    const v = dt > 0 && Math.abs(d) < 0.5 && !p.flying && !p.dead ? d * r / dt / 4 : 0;
    this.round = damp(this.round, Math.max(-1, Math.min(1, v)), 3, dt);
    this.way = this.round > 0.3 ? 1 : this.round < -0.3 ? -1 : 0;
    if (!here) return;
    const w = this.run.world;
    if ((this.look -= dt) < 0) { // what grows on any storey of the glasshouse, wherever it was sown
      this.look = 2; this.crops.length = 0;
      for (let q = y - 11; q <= y + 6; q++) for (let z = -29; z <= 29; z++) for (let x = -29; x <= 29; x++) if (x * x + z * z < 870 && NEXT.has(w.getBlock(x, q, z)) && w.getBlock(x, q - 1, z) === B.FARMLAND) this.crops.push(x, q, z);
    }
    if (this.way <= 0) return;
    const c = this.crops, n = c.length / 3;
    this.due += n * GROWTH * 3 * Math.min(1, this.round) * dt;
    if (n && particles.room(0.6) && Math.random() < dt * 26) { const i = Math.floor(Math.random() * n) * 3; particles.add({ kind: P.DOT, x: c[i] + Math.random(), y: c[i + 1] + 0.2 + Math.random() * 0.6, z: c[i + 2] + Math.random(), vx: 0, vy: 0.7, vz: 0, life: 1.1, size: 0.09, grow: 0.02, r: 1, g: 0.82, b: 0.32, a: 0.9, add: true, lit: LIT.SELF, inT: 0.2, outT: 0.6 }); }
    while (this.due >= 1 && n) {
      this.due--;
      const i = Math.floor(Math.random() * n) * 3, next = NEXT.get(w.getBlock(c[i], c[i + 1], c[i + 2]));
      if (next === undefined) continue;
      w.setBlock(c[i], c[i + 1], c[i + 2], next);
      this.did.grown++;
    }
    if (!n) this.due = 0;
    void cx; void x1; void z0; void z1;
  }

  // --- each frame ------------------------------------------------------------------------------------

  update(dt: number): void {
    const run = this.run, p = run.player, y = p.pos.y;
    this.lift(dt); this.grow(dt);
    this.hour += dt / 60; this.time.h = this.hour; this.time.dh = 0; this.time.flow = 0;
    this.face.rest(this.hour);
    // which turn of the way is this? (for the wheels and clocks on the wall)
    const a = sOf(p.pos.x, p.pos.z, 0);
    let best = 0, d = 1e9;
    for (let k = 0; k < 5; k++) { const e = Math.abs(baseAt(a + k * ROUND) + 1 - y); if (e < d) { d = e; best = a + k * ROUND; } }
    this.s = best;
    this.place.update(dt, this.time, best, y, false);
    this.paint(dt);
  }

  private paint(dt: number): void {
    const d = this.draw, p = this.run.player, r = Math.hypot(p.pos.x, p.pos.z), y = this.y, q = this.turn;
    d.begin(dt);
    if (p.pos.y > TOP - 12) { this.face.draw(d, this.run.t); d.plain(); }
    if (r < OUT + 6) this.place.props(d, this.s, p.pos.y, this.time);
    // the lift: a floor of brass and wood on wheels, chains, a lamp under its roof
    if (r < OUT || p.pos.y > TOP - 8) {
      d.plain(); d.light = 0.9;
      d.at(T.case, 0, y - 0.1, 0, 1, 0, 5.7, 0.2, 5.7); d.at(T.brass, 0, y - 0.32, 0, 1, 0, 5.9, 0.26, 5.9);
      for (const u of [-1, 1]) { d.at(T.brass, u * 2.75, y - 0.02, 0, 1, 0, 0.3, 0.2, 5.8); d.at(T.brass, 0, y - 0.02, u * 2.75, 1, 0, 5.8, 0.2, 0.3); d.flat(T.brass_old, u * 1.4, y - 0.62, 0, 1.45, 0.24, q * u * 0.8); }
      d.at(T.dial, 0, y + 0.02, 0, 1, 0, 1.6, 0.04, 1.6);
      for (const u of [-1, 1]) for (const v of [-1, 1]) for (let h = y + 5.5 - (y % 0.7), n = 0; h < Math.min(TOP + 4, y + 34); h += 0.7, n++) if (Math.abs(h - p.pos.y) < 30) d.at(n % 2 ? T.iron : T.brass_old, u * 2.6, h, v * 2.6, 1, 0, n % 2 ? 0.13 : 0.26, 0.5, 0.13);
      for (const u of [-1, 1]) for (const v of [-1, 1]) d.at(T.brass, u * 2.6, y + 2.7, v * 2.6, 1, 0, 0.16, 5.4, 0.16);
      d.at(T.brass, 0, y + 5.4, 0, 1, 0, 5.5, 0.2, 0.3); d.at(T.brass, 0, y + 5.4, 0, 1, 0, 0.3, 0.2, 5.5); d.glow(0, y + 4.9, 0, 1.1, 1, 0.66, 0.28); d.glow(0, y + 1.2, 0, 3.4, 0.2, 0.13, 0.06);
      d.at(T.iron, 0, y + 5.1, 0, 1, 0, 0.3, 0.5, 0.3);
    }
    // four great faces on the outside, for the town to go by
    if (r > OUT - 1) for (let i = 0; i < 4; i++) this.dial(d, i * Math.PI / 2 + 0.3, 47, 6.4);
    d.end();
  }
  private dial(d: Draw, a: number, y: number, rad: number): void {
    const sn = Math.sin(a), cs = -Math.cos(a), at = (tile: number, u: number, v: number, out: number, w: number, h: number, deep: number, tilt = 0): void => d.at(tile, sn * (OUT + out) - cs * u, y + v, cs * (OUT + out) + sn * u, -cs, sn, w, h, deep, tilt);
    d.plain(); d.light = 0.7; d.glowing = 0;
    for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283; at(T.brass, Math.sin(q) * rad, Math.cos(q) * rad, 0.35, 3.6, 0.9, 0.8, -q); }
    d.glowing = 0.55; for (let i = 0; i < 3; i++) at(T.dial, 0, 0, 0.2 + i * 0.01, rad * 1.72, rad * 1.0, 0.3, i * 1.047); d.glowing = 0;
    for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283; at(T.iron, Math.sin(q) * rad * 0.78, Math.cos(q) * rad * 0.78, 0.45, i % 3 ? 0.24 : 0.42, i % 3 ? 0.8 : 1.4, 0.2, -q); }
    const h = this.hour / 12 * 6.283, n = this.hour * 6.283;
    at(T.case, Math.sin(h) * 1.5, Math.cos(h) * 1.5, 0.55, 0.55, 3.8, 0.16, -h); at(T.case, Math.sin(n) * 2.2, Math.cos(n) * 2.2, 0.68, 0.36, 5.4, 0.16, -n); at(T.brass, 0, 0, 0.75, 0.8, 0.8, 0.2);
    d.glow(sn * (OUT + 2), y, cs * (OUT + 2), rad * 1.7, 0.2, 0.13, 0.05);
  }

  cues(): Cue[] {
    const p = this.run.player, { y } = GARDEN, in_ = (): boolean => p.pos.y > y - 3 && p.pos.y < y + 6 && Math.hypot(p.pos.x, p.pos.z) < 31;
    return [
      { id: 'cage', when: () => this.aboard && Math.abs(this.goal - this.y) < 0.1, done: () => this.did.rode > 1, text: () => m('{up} takes the lift up a storey, {down} takes it down', { up: keyMsg(bindingFor('jump')), down: keyMsg(bindingFor('sneak')) }) },
      { id: 'sow', when: () => in_() && this.did.grown < 6, done: () => this.did.grown > 5, text: () => m('Walk round the garden with the clock, to the right, and what is sown here grows up to four times as fast') },
      { id: 'under', when: () => p.swimming && p.pos.y < 11, done: () => false, text: () => m('Something shines at the bottom of the tank') },
    ];
  }
}
export { I, R };
