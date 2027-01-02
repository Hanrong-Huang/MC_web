// The barrels that come down the water. Each stretch has a hatch they come out
// of and a pattern it keeps to, a row at a time: rows with a gap to step into,
// and full ones, for which the other city is the way out. They are creatures
// only so that a blow can land on one: a slam or a third swing breaks them.

import { P, particles } from '../../engine/gfx/Particles';
import type { Coat, Paint } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';

/** blocks per second, and the three lanes (middle of the water) */
const ROLL = 6.4, LANES = [45.5, 48.5, 51.5];
/** half its length across the water, half its thickness along it */
const HALF = 1.35, R = 0.72;

const wood: Coat = { base: '#8a5a32', alt: '#73472a', rate: 0.3, noise: 0.16 };
const staves: Paint = { a: (f) => { if (f.w < 20) return; for (let y = 0; y < f.h; y += 4) f.p('#5d3820', 0, y, f.w, 1); for (const x of [3, 4, 21, 22, 39, 40]) f.p(x % 2 ? '#8f8b86' : '#66625e', x, 0, 1, f.h); } };
const lid: Paint = { a: (f) => { for (let y = 1; y < f.h; y += 4) f.p('#5d3820', 0, y, f.w, 1); f.glow('#ffb545', (f.w >> 1) - 2, (f.h >> 1) - 2, 4, 4, 0.55); } };
const model: Model = (k) => {
  // eight-sided: two crossed boxes, lying along x
  k.bone('root', null, 0, R * 16, 0);
  for (const t of [0, Math.PI / 4]) k.box('root', 0, R * 16 - 10.6, 0, 43, 21.2, 9, wood, staves, { rot: [t, 0, 0], key: 'side' }).box('root', 0, R * 16 - 4.5, 0, 43, 9, 21.2, wood, staves, { rot: [t, 0, 0], key: 'top' });
  for (const s of [-1, 1]) k.box('root', s * 21.4, R * 16 - 7, 0, 1, 14, 14, '#6a4128', lid, { key: 'lid' });
  return { legLen: 1 };
};

export function shatter(a: Actor): void {
  a.dead = true; a.gone = 0.05;
  for (let i = 0, n = particles.amount(20); i < n; i++) {
    const u = Math.random() * 6.28, v = 2 + Math.random() * 4, wet = i % 3 === 0;
    particles.add({ kind: wet ? P.PUFF : P.PIXEL, x: a.pos.x + (Math.random() - 0.5) * HALF * 2, y: a.my, z: a.pos.z, vx: Math.cos(u) * v, vy: (2 + Math.random() * 4) * a.up, vz: Math.sin(u) * v + 2,
      life: 0.5 + Math.random() * 0.5, size: wet ? 0.5 : 0.2, grow: 0.06, r: wet ? 0.6 : 0.2, g: wet ? 0.55 : 0.1, b: wet ? 0.6 : 0.045, a: wet ? 0.4 : 1, grav: 14 * a.up, drag: 0.6, outT: 0.25 });
  }
}

export const cask: Kind = {
  id: 'cask', hp: 1, box: { w: 1.3, h: R * 2 }, weight: 1, speed: ROLL, model, burst: 0x8a5a32,
  start(a) { a.yaw = a.face = 0; a.vel.z = ROLL; },
  think(a, run) {
    a.face = 0;
    if ((a.floor - a.soles) * a.up > 2.5) { a.dead = true; return; } // over the edge with the water
    if (a.pos.z > a.n.end) { shatter(a); return; }
    if (a.onGround || a.age < 0.3) a.go.z = ROLL;
    const p = run.player, h = ((a.up > 0 ? p.pos.y : p.pos.y + 1.8) - a.soles) * a.up; // how far the player's near end is over its street
    if (Math.abs(p.pos.x - a.pos.x) < HALF + 0.24 && Math.abs(p.pos.z - a.pos.z) < R + 0.3 && h < R * 1.55 && h > -1 && !p.dead) {
      if (run.strike(3, p.pos.x, a.pos.z - 1, 8)) { run.shake(0.25, 0.16); run.sfx('hitHeavy', { x: a.pos.x, y: a.my, z: a.pos.z }); run.party?.level('cask', a.n.key); shatter(a); }
    }
    if (particles.room(0.75) && Math.random() < 0.12) particles.add({ kind: P.PUFF, x: a.pos.x + (Math.random() - 0.5) * 2.4, y: a.soles + 0.35 * a.up, z: a.pos.z + R, vx: 0, vy: 0.9 * a.up, vz: ROLL * 0.7, life: 0.4, size: 0.22, grow: 0.5, r: 0.7, g: 0.6, b: 0.64, a: 0.4, drag: 2, outT: 0.3 });
  },
  guard(a, dmg, h) { if (h.from === 'slam' || h.heavy) return dmg; if (h.from === 'swing') a.n.clang = 1; return 0; },
  pose(a, dt) { const j = a.joints.root; if (!a.dead) j.rotation.x += ((a.onGround || a.age < 0.3 ? ROLL : 3) / R) * dt; },
};

/** A stretch of water with barrels in it, from its hatch down. */
interface Stretch {
  up: 1 | -1;
  /** they come out here, and break up here */
  z0: number; z1: number;
  /** lanes of each row (1 left, 2 middle, 4 right as you walk), seconds between rows, and the first one's delay */
  rows: number[]; every: number; late: number;
  t: number; n: number;
  /** (together) the last row that came out, by the clock all of them share */
  row: number;
}

export class Barrels {
  private all: Stretch[] = [];
  constructor(private run: Run) {}

  add(up: 1 | -1, z0: number, z1: number, rows: number[], every: number, late = 0): void { this.all.push({ up, z0, z1, rows, every, late, t: late, n: 0, row: -1 }); }

  update(dt: number): void {
    const run = this.run, z = run.player.pos.z, party = run.party;
    for (const s of this.all) {
      if (party) { this.together(s, party.clock, z); continue; }
      // they start as you come near, and stop once you are past the hatch
      if (z > s.z1 + 11 || z < s.z0 + 3) { s.t = s.late; s.n = 0; continue; }
      if ((s.t -= dt) > 0) continue;
      s.t += s.every;
      this.row(s, s.n++, 0);
    }
  }
  /** One row out of the hatch, `on` seconds ago. */
  private row(s: Stretch, n: number, on: number): void {
    const run = this.run, row = s.rows[n % s.rows.length];
    for (let i = 0; i < 3; i++) if (row & (1 << i)) {
      const a = run.actors.add(cask, LANES[i], s.up > 0 ? 47 : 67, s.z0 + ROLL * on, s.up);
      a.n.end = s.z1; a.n.key = (this.all.indexOf(s) + 1) * 1e6 + (n % 99999) * 10 + i;
    }
    if (on < 0.5) run.sfx('dive', { x: 48.5, y: s.up > 0 ? 48 : 66, z: s.z0, vol: 0.8 });
  }
  /** With friends every game makes the same rows at the same moment, for whoever is there to see them. */
  private together(s: Stretch, clock: number, z: number): void {
    if (z > s.z1 + 11 || z < s.z0 + 3) { s.row = -1; return; }
    const n = Math.floor((clock - s.late) / s.every), first = s.row < 0;
    if (n === s.row) return;
    for (let k = first ? n - 4 : s.row + 1; k <= n; k++) { const on = clock - s.late - k * s.every; if (k >= 0 && s.z0 + ROLL * on < s.z1 - 2) this.row(s, k, on); }
    s.row = n;
  }
  /** A friend broke that one. */
  broken(key: number): void { const a = this.run.actors.list.find((x) => x.kind === cask && !x.dead && x.n.key === key); if (a) shatter(a); }
  clear(): void { for (const s of this.all) { s.t = s.late; s.n = 0; s.row = -1; } for (const a of this.run.actors.list) if (a.kind === cask) a.dead = true; }
}
