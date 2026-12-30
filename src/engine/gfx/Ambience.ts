// The small life of a place. Each frame a few dozen random cells around the
// player are looked at, and what is there decides what happens: petals come off
// cherry leaves, coloured leaves off maples, sparks off fires, steam off vents,
// spores off glowing plants, glints off snow. Butterflies keep to the flowers,
// birds cross the sky by day and fireflies come out at dusk.

import { B, ID_LIMIT, LEAF_BLOCKS, WET_LUT, SOUL_LIGHTS } from '../Blocks';
import type { World } from '../World';
import { particles, P, LIT, lin } from './Particles';
import type { Put } from './Particles';
import { waterFX } from '../WaterFX';
import { ENV } from './Env';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

const E_CHERRY = 1, E_MAPLE = 2, E_ORANGE = 3, E_GOLD = 4, E_LEAF = 5, E_BAMBOO = 6, E_FLOWER = 7, E_DANDELION = 8, E_LICHEN = 9, E_BERRY = 10,
  E_AMETHYST = 11, E_PICKLE = 12, E_VENT = 13, E_CAMPFIRE = 14, E_SNOW = 15, E_GRASS = 16, E_FIRE = 17, E_LAVA = 18, E_WATER = 19, E_MYCELIUM = 20,
  E_PETALS = 21, E_LITTER = 22;
const EMIT = new Uint8Array(ID_LIMIT);
for (const id of LEAF_BLOCKS) EMIT[id] = E_LEAF;
const put = (e: number, ...ids: number[]): void => { for (const id of ids) EMIT[id] = e; };
put(E_CHERRY, B.CHERRY_LEAVES); put(E_MAPLE, B.MAPLE_LEAVES); put(E_ORANGE, B.ORANGE_MAPLE_LEAVES); put(E_GOLD, B.GOLDEN_MAPLE_LEAVES);
put(E_BAMBOO, B.BAMBOO_LEAVES, B.BAMBOO); put(E_PETALS, B.PINK_PETALS); put(E_LITTER, B.LEAF_LITTER);
put(E_FLOWER, B.POPPY, B.CORNFLOWER, B.ALLIUM, B.OXEYE_DAISY, B.LAVENDER, B.RED_TULIP, B.PINK_TULIP, B.YELLOW_TULIP, B.WHITE_TULIP, B.LOTUS_FLOWER);
put(E_DANDELION, B.DANDELION);
put(E_LICHEN, B.GLOW_LICHEN); put(E_BERRY, B.GLOW_BERRY_VINES); put(E_AMETHYST, B.AMETHYST_CLUSTER); put(E_PICKLE, B.SEA_PICKLE, B.SEA_LANTERN);
put(E_VENT, B.STEAM_VENT); put(E_CAMPFIRE, B.CAMPFIRE); put(E_SNOW, B.SNOW_BLOCK, B.SNOW_GRASS, B.PACKED_ICE); put(E_GRASS, B.GRASS);
put(E_FIRE, B.FIRE); put(E_LAVA, B.LAVA, B.MAGMA); put(E_WATER, B.WATER); put(E_MYCELIUM, B.MYCELIUM);

const CHERRY = [0xf7b6cf, 0xfbd2e0, 0xee95b8];
const MAPLE = [0xc8321e, 0xe0512a, 0xa82418], ORANGE = [0xe07a1c, 0xf09a34, 0xc85f14], GOLD = [0xe0b22c, 0xf2cc4a, 0xc89420];
const GREEN = [0x5f8f34, 0x7aa844, 0x4c7a2c], BAMBOO = [0x9cbc4a, 0xb8cc60, 0x86a83c];
const WING = [0xf2a01e, 0xf7f3e8, 0x4a90e2, 0xf6d63a, 0xe2602c, 0xb884e6];

/** What the emitters need to know about the hour and the place. */
export interface Scene {
  label: string; nether: boolean; night: number; day: number; rain: number; cold: boolean; snowing: boolean;
  /** key light strength 0..1 */ sun: number;
  eyeSky: number; underwater: boolean; surface: number;
}

interface Fly { x: number; y: number; z: number; tx: number; ty: number; tz: number; h: number; t: number; c: number; flap: number; rest: number; life: number; s: number }
interface Flock { x: number; y: number; z: number; h: number; turn: number; life: number; birds: { a: number; b: number; p: number; s: number }[] }

export class Ambience {
  private flies: Fly[] = [];
  private flock: Flock | null = null;
  private flockT = 12;
  private acc = 0;
  private torchT = 0;
  private moteAcc = 0;
  private rainAcc = 0;
  private time = 0;
  private wind = 0.5;

  constructor(private world: World) { particles.extras = this.draw; }

  clear(): void { this.flies.length = 0; this.flock = null; }

  update(dt: number, eye: { x: number; y: number; z: number }, s: Scene): void {
    this.time += dt;
    this.wind = 0.45 + 0.35 * Math.sin(this.time * 0.13) + 0.2 * Math.sin(this.time * 0.41 + 1);
    const lv = particles.level;
    // cells looked at per second; more would only find the same ones again
    this.acc += dt * [900, 3000, 7000][lv];
    const n = Math.min(260, Math.floor(this.acc));
    this.acc -= Math.floor(this.acc);
    const w = this.world;
    for (let i = 0; i < n; i++) {
      // the difference of two randoms: dense near the player, thin at the rim
      const x = Math.floor(eye.x + (Math.random() - Math.random()) * 20), z = Math.floor(eye.z + (Math.random() - Math.random()) * 20);
      const y = Math.floor(eye.y + (Math.random() - Math.random()) * 13);
      const id = w.getBlock(x, y, z), e = EMIT[id];
      if (e) this.emit(e, id, x, y, z, s);
      else if (id === B.AIR && lv > 0 && s.eyeSky < 0.75 && (i & 15) === 0) this.mote(x, y, z, s);
    }
    this.torchT -= dt;
    if (this.torchT <= 0) { this.torchT = 0.1; this.torches(eye); }
    if (s.rain > 0.05 && !s.snowing && !s.nether) this.rain(dt, eye, s);
    if (s.underwater) this.plankton(dt, eye, s);
    this.butterflies(dt, eye, s);
    this.birds(dt, eye, s);
  }

  private leaf(kind: number, x: number, y: number, z: number, cols: number[], size: number, fall: number): void {
    const c = lin(cols[(Math.random() * cols.length) | 0]), wd = this.wind;
    particles.add({ kind, x, y, z, vx: rnd(0.1, 0.5) * wd, vy: -fall * rnd(0.6, 1), vz: rnd(-0.25, 0.35) * wd, life: rnd(8, 14), size: size * rnd(0.8, 1.25),
      r: c[0], g: c[1], b: c[2], grav: fall * 0.35, drag: 0.35, swirl: rnd(0.5, 1.1), spin: rnd(0.8, 2.6) * (Math.random() < 0.5 ? 1 : -1), hit: 2, inT: 0.3, outT: 1.2 });
  }

  private emit(e: number, id: number, x: number, y: number, z: number, s: Scene): void {
    const w = this.world, r = Math.random();
    const px = x + Math.random(), pz = z + Math.random();
    const under = (): boolean => w.getBlock(x, y - 1, z) === B.AIR;
    const over = (): boolean => w.getBlock(x, y + 1, z) === B.AIR;
    const gust = 0.5 + this.wind;
    switch (e) {
      case E_CHERRY: if (r < 0.085 * gust && particles.room(0.75) && under()) this.leaf(P.PETAL, px, y - 0.05, pz, CHERRY, 0.13, 0.55); break;
      case E_MAPLE: if (r < 0.034 * gust && particles.room(0.7) && under()) this.leaf(P.LEAF, px, y - 0.05, pz, MAPLE, 0.21, 0.75); break;
      case E_ORANGE: if (r < 0.034 * gust && particles.room(0.7) && under()) this.leaf(P.LEAF, px, y - 0.05, pz, ORANGE, 0.21, 0.75); break;
      case E_GOLD: if (r < 0.034 * gust && particles.room(0.7) && under()) this.leaf(P.LEAF, px, y - 0.05, pz, GOLD, 0.2, 0.75); break;
      case E_LEAF: if (r < 0.004 * gust && particles.room(0.6) && under()) this.leaf(P.LEAF, px, y - 0.05, pz, GREEN, 0.15, 0.7); break;
      case E_BAMBOO: if (r < 0.004 * gust && particles.room(0.6) && w.getBlock(x + 1, y, z) === B.AIR) this.leaf(P.LEAF, x + 1.1, y + 0.5, pz, BAMBOO, 0.14, 0.7); break;
      // petals and litter lying about stir when the wind gets up
      case E_PETALS: if (r < 0.01 * gust * gust && particles.room(0.6)) this.stir(P.PETAL, px, y, pz, CHERRY, 0.12); break;
      case E_LITTER: if (r < 0.01 * gust * gust && particles.room(0.6)) this.stir(P.LEAF, px, y, pz, ORANGE, 0.18); break;
      case E_DANDELION: if (s.day > 0.4 && r < 0.06 * gust && particles.room(0.6)) {
        particles.add({ kind: P.FLUFF, x: px, y: y + 0.55, z: pz, vx: rnd(0.2, 0.6) * this.wind, vy: rnd(0.15, 0.4), vz: rnd(-0.2, 0.3), life: rnd(6, 11), size: rnd(0.09, 0.14),
          r: 0.92, g: 0.92, b: 0.9, a: 0.85, grav: 0.012, drag: 0.15, swirl: 0.5, hit: 1, inT: 0.4, outT: 1.5 });
      } else if (s.day > 0.5 && s.rain < 0.1 && r > 0.93) this.hatch(x + 0.5, y + 0.8, z + 0.5);
        break;
      case E_FLOWER: if (s.day > 0.5 && s.rain < 0.1 && r > 0.93) this.hatch(x + 0.5, y + 0.8, z + 0.5); break;
      case E_LICHEN: if (r < 0.03) this.spore(px, y + Math.random(), pz, 0xb8f0a0, 0.06, -0.08); break;
      case E_BERRY: if (r < 0.06) this.spore(px, y + Math.random() * 0.6, pz, 0xffc35a, 0.07, -0.16); break;
      case E_AMETHYST: if (r < 0.09) {
        const c = lin(Math.random() < 0.6 ? 0xc79cff : 0xf0dcff);
        particles.add({ kind: P.SPARK, x: x + rnd(0.15, 0.85), y: y + rnd(0.1, 0.9), z: z + rnd(0.15, 0.85), life: rnd(0.5, 0.9), size: 0.02, grow: rnd(0.12, 0.2), r: c[0], g: c[1], b: c[2], a: 0.9, add: true, lit: LIT.SELF, inT: 0.3, outT: 0.4 });
      } break;
      case E_PICKLE: if (r < 0.05) this.spore(px, y + rnd(0.3, 1), pz, 0xa8f6d8, 0.07, 0.12); break;
      case E_MYCELIUM: if (r < 0.03 && over()) this.spore(px, y + 1.05, pz, 0xb8a8c0, 0.05, 0.14, false); break;
      case E_VENT: if (particles.room(0.85) && r < 0.8) for (let k = 0; k < 2; k++) this.steam(x + rnd(0.3, 0.7), y + 1.05, z + rnd(0.3, 0.7), rnd(1.1, 1.9), 0.42, 1.7); break;
      case E_CAMPFIRE:
        if (r < 0.75) {
          particles.flame(x + rnd(0.25, 0.75), y + rnd(0.3, 0.5), z + rnd(0.25, 0.75), rnd(0.1, 0.17));
          if (r < 0.35) particles.ember(x + rnd(0.3, 0.7), y + 0.6, z + rnd(0.3, 0.7), 1.5);
          if (r < 0.16 && particles.room(0.8)) particles.add({ kind: P.PUFF, x: x + 0.5, y: y + 1, z: z + 0.5, vx: rnd(0, 0.2) * this.wind, vy: rnd(0.7, 1.1), vz: rnd(-0.1, 0.1), life: rnd(4, 6.5), size: 0.35, grow: 1.6, r: 0.3, g: 0.3, b: 0.32, a: 0.26, swirl: 0.15, spin: rnd(-0.4, 0.4), inT: 0.4, outT: 3 });
        }
        break;
      case E_FIRE: if (r < 0.7) { particles.ember(px, y + rnd(0.3, 0.8), pz, 1.8); if (r < 0.2) particles.smoke(px, y + 0.9, pz, 1); } break;
      case E_LAVA: if (r < 0.012 && over()) particles.ember(px, y + 1.02, pz, 1.4); break;
      case E_SNOW: if (r < 0.055 && particles.room(0.6) && s.rain < 0.3 && (s.sun > 0.2 || s.night > 0.5) && over()) {
        const k = s.night > 0.5 ? 0.55 : 1;
        particles.add({ kind: P.SPARK, x: px, y: y + 1.03, z: pz, life: rnd(0.25, 0.55), size: 0.01, grow: rnd(0.07, 0.12), r: 0.85 * k, g: 0.93 * k, b: k, a: 0.85, add: true, lit: LIT.SELF, inT: 0.15, outT: 0.2 });
      } break;
      case E_GRASS:
        if (s.night > 0.55 && s.rain < 0.1 && !s.cold && over()) {
          const wild = /lotus|bamboo|meadow|swamp|flower|cherry|lavender/.test(s.label);
          if (r < (wild ? 0.016 : 0.004) && particles.room(0.5)) particles.firefly(px, y + 1.3 + Math.random() * 1.3, pz);
        }
        break;
      case E_WATER:
        if (s.label === 'hot_springs' && over()) { if (r < 0.028 && particles.room(0.8)) this.steam(px, y + 0.95, pz, rnd(0.25, 0.55), 0.9, 2.3); }
        else if (s.label === 'lotus_marsh' && s.night > 0.5 && r < 0.004 && over() && particles.room(0.5)) particles.firefly(px, y + 1.2 + Math.random(), pz);
        break;
      default: break;
    }
    void id;
  }

  private stir(kind: number, x: number, y: number, z: number, cols: number[], size: number): void {
    const c = lin(cols[(Math.random() * cols.length) | 0]);
    particles.add({ kind, x, y: y + 0.08, z, vx: rnd(0.6, 1.5) * this.wind, vy: rnd(0.5, 1.1), vz: rnd(-0.6, 0.8) * this.wind, life: rnd(3, 6), size, r: c[0], g: c[1], b: c[2],
      grav: 0.7, drag: 0.5, swirl: 1.4, spin: rnd(-3, 3), hit: 2, inT: 0.1, outT: 1 });
  }

  private spore(x: number, y: number, z: number, hex: number, size: number, vy: number, glow = true): void {
    if (!particles.room(0.7)) return;
    const c = lin(hex);
    particles.add({ kind: P.DOT, x, y, z, vx: rnd(-0.1, 0.1), vy: vy * rnd(0.6, 1.4), vz: rnd(-0.1, 0.1), life: rnd(3, 6), size: size * rnd(1, 1.7), r: c[0], g: c[1], b: c[2],
      a: 0.8, add: glow, lit: glow ? LIT.SELF : LIT.WORLD, swirl: 0.25, drag: 0.2, hit: 1, inT: 0.7, outT: 1.2 });
  }

  private steam(x: number, y: number, z: number, vy: number, size: number, grow: number): void {
    particles.add({ kind: P.PUFF, x, y, z, vx: rnd(0, 0.35) * this.wind, vy, vz: rnd(-0.1, 0.15), life: rnd(2.2, 4.2), size, grow, r: 0.93, g: 0.95, b: 0.97, a: 0.17,
      drag: 0.25, swirl: 0.3, spin: rnd(-0.5, 0.5), inT: 0.5, outT: 1.8 });
  }

  /** Dust hanging in the air of dim places; it shows where light falls on it. */
  private mote(x: number, y: number, z: number, s: Scene): void {
    if (s.nether || s.underwater || !particles.room(0.5) || Math.random() > 0.5) return;
    particles.add({ kind: P.DOT, x: x + Math.random(), y: y + Math.random(), z: z + Math.random(), vx: rnd(-0.06, 0.06), vy: rnd(-0.05, 0.03), vz: rnd(-0.06, 0.06), life: rnd(5, 9), size: rnd(0.02, 0.045),
      r: 1, g: 0.93, b: 0.8, a: 0.6, swirl: 0.08, hit: 1, inT: 1.2, outT: 1.6 });
  }

  /** Flames and sparks on the torches of the nearest chunks. */
  private torches(eye: { x: number; y: number; z: number }): void {
    const w = this.world, pcx = Math.floor(eye.x / 16), pcz = Math.floor(eye.z / 16);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = w.getChunk(pcx + dx, pcz + dz);
        if (!c || !c.ready || c.torches.size === 0) continue;
        // a few of them each time, walking on through the set
        let skip = Math.floor(Math.random() * c.torches.size), left = Math.min(3, c.torches.size);
        for (const idx of c.torches) {
          if (skip-- > 0) continue;
          if (left-- <= 0) break;
          const x = c.cx * 16 + (idx & 15), y = idx >> 8, z = c.cz * 16 + ((idx >> 4) & 15);
          if (Math.abs(x - eye.x) + Math.abs(z - eye.z) > 26 || SOUL_LIGHTS.has(c.data[idx])) continue;
          const f = w.torchFacings.get(`${x},${y},${z}`);
          const ox = f === 0 ? -0.165 : f === 1 ? 0.165 : 0, oz = f === 2 ? -0.165 : f === 3 ? 0.165 : 0;
          const ty = y + (f === undefined ? 0.66 : 0.82);
          particles.flame(x + 0.5 + ox, ty, z + 0.5 + oz, 0.075);
          if (Math.random() < 0.1) particles.ember(x + 0.5 + ox, ty + 0.05, z + 0.5 + oz, 0.7);
        }
      }
    }
  }

  /** Drops bursting where the rain lands. */
  private rain(dt: number, eye: { x: number; y: number; z: number }, s: Scene): void {
    const w = this.world;
    this.rainAcc += dt * s.rain * [30, 110, 260][particles.level];
    for (; this.rainAcc >= 1; this.rainAcc--) {
      const x = eye.x + (Math.random() - Math.random()) * 15, z = eye.z + (Math.random() - Math.random()) * 15;
      const bx = Math.floor(x), bz = Math.floor(z), c = w.getChunk(bx >> 4, bz >> 4);
      if (!c || !c.ready || !particles.room(0.8)) continue;
      const h = c.heightmap[(bz & 15) * 16 + (bx & 15)];
      if (Math.abs(h - eye.y) > 12) continue;
      if (WET_LUT[w.getBlock(bx, h - 1, bz)]) { if (Math.random() < 0.4) waterFX.ripple(x, h - 0.5, z, 0.16); continue; }
      particles.add({ kind: P.RING, x, y: h + 0.02, z, life: 0.22, size: 0.04, grow: 0.3, r: 0.75, g: 0.82, b: 0.95, a: 0.4, inT: 0.01, outT: 0.16 });
      particles.add({ kind: P.PIXEL, x, y: h + 0.03, z, vx: rnd(-0.9, 0.9), vy: rnd(1, 1.9), vz: rnd(-0.9, 0.9), life: 0.22, size: 0.035, r: 0.7, g: 0.8, b: 0.95, a: 0.6, grav: 14, outT: 0.08 });
    }
  }

  /** Specks drifting in the water, and a bubble now and then off the bottom. */
  private plankton(dt: number, eye: { x: number; y: number; z: number }, s: Scene): void {
    this.moteAcc += dt * [8, 26, 60][particles.level];
    for (; this.moteAcc >= 1; this.moteAcc--) {
      const x = eye.x + rnd(-9, 9), y = eye.y + rnd(-6, 6), z = eye.z + rnd(-9, 9);
      if (!WET_LUT[this.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))] || y > s.surface - 0.2 || !particles.room(0.7)) continue;
      particles.add({ kind: P.DOT, x, y, z, vx: rnd(-0.1, 0.1), vy: rnd(-0.06, 0.07), vz: rnd(-0.1, 0.1), life: rnd(4, 8), size: rnd(0.025, 0.06), r: 0.75, g: 0.95, b: 0.95, a: 0.6,
        swirl: 0.12, drag: 0.1, inT: 1, outT: 1.4 });
      if (Math.random() < 0.03 && !WET_LUT[this.world.getBlock(Math.floor(x), Math.floor(y) - 1, Math.floor(z))]) waterFX.bubbles(x, Math.floor(y) + 0.2, z, 2);
    }
  }

  // --- butterflies --------------------------------------------------------------------

  private hatch(x: number, y: number, z: number): void {
    if (this.flies.length >= [1, 4, 9][particles.level]) return;
    this.flies.push({ x, y, z, tx: x, ty: y, tz: z, h: Math.random() * 6.28, t: 0, c: (Math.random() * WING.length) | 0, flap: 0, rest: rnd(0.5, 2), life: rnd(25, 60), s: 0 });
  }

  private butterflies(dt: number, eye: { x: number; y: number; z: number }, s: Scene): void {
    const w = this.world;
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      f.life -= dt;
      const gone = f.life < 0 || s.day < 0.3 || s.rain > 0.2;
      f.s += ((gone ? 0 : 1) - f.s) * Math.min(1, dt * 1.5);
      if ((gone && f.s < 0.03) || Math.abs(f.x - eye.x) > 34 || Math.abs(f.z - eye.z) > 34 || s.nether) { this.flies.splice(i, 1); continue; }
      f.t -= dt;
      const dx = f.tx - f.x, dy = f.ty - f.y, dz = f.tz - f.z, d = Math.hypot(dx, dy, dz);
      if (d < 0.25 || f.t < 0) {
        if (d < 0.25 && f.rest > 0) { f.rest -= dt; f.flap = 0.9 + 0.35 * Math.sin(this.time * 2.2 + i); continue; } // sits, wings half folded
        // on to the next: a flower if one turns up, else somewhere near the ground
        f.t = rnd(2, 5); f.rest = 0;
        f.tx = f.x + rnd(-5, 5); f.tz = f.z + rnd(-5, 5); f.ty = f.y;
        for (let k = 0; k < 14; k++) {
          const bx = Math.floor(f.x + rnd(-6, 6)), bz = Math.floor(f.z + rnd(-6, 6)), by = Math.floor(f.y + rnd(-3, 2)), e = EMIT[w.getBlock(bx, by, bz)];
          if (e !== E_FLOWER && e !== E_DANDELION) continue;
          f.tx = bx + 0.5; f.ty = by + 0.72; f.tz = bz + 0.5; f.rest = rnd(1.5, 5); f.t = 8;
          break;
        }
        if (!f.rest) { let g = Math.floor(f.y) + 2, n = 0; while (n++ < 8 && w.getBlock(Math.floor(f.tx), g - 1, Math.floor(f.tz)) === B.AIR) g--; f.ty = g + rnd(0.4, 1.7); }
      }
      const want = Math.atan2(dx, dz) + Math.sin(this.time * 3.1 + i * 2) * 0.8;
      let t = want - f.h; t = Math.atan2(Math.sin(t), Math.cos(t));
      f.h += t * Math.min(1, dt * 4);
      const sp = Math.min(1.5, 0.35 + d * 0.8);
      const nx = f.x + Math.sin(f.h) * sp * dt, nz = f.z + Math.cos(f.h) * sp * dt;
      const ny = f.y + Math.max(-0.9, Math.min(1, dy * 1.4)) * dt + Math.sin(this.time * 11 + i * 1.7) * 0.5 * dt;
      if (w.isSolidAt(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { f.t = 0; f.ty = f.y + 0.6; f.y += 0.5 * dt; f.h += 2 * dt; } else { f.x = nx; f.y = ny; f.z = nz; }
      f.flap = Math.sin(this.time * 19 + i * 2.3) * 1.15;
    }
  }

  // --- birds -----------------------------------------------------------------------------

  private birds(dt: number, eye: { x: number; y: number; z: number }, s: Scene): void {
    const k = this.flock;
    if (!k) {
      if (s.nether || s.day < 0.35 || s.rain > 0.2 || particles.level === 0) return;
      this.flockT -= dt;
      if (this.flockT > 0) return;
      this.flockT = rnd(25, 80);
      const a = Math.random() * 6.28, n = (particles.level === 2 ? 7 : 4) + ((Math.random() * 7) | 0);
      const birds: Flock['birds'] = [];
      for (let i = 0; i < n; i++) {
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1; // a ragged V
        birds.push({ a: -row * 2.6 + rnd(-0.7, 0.7), b: side * row * 2.3 + rnd(-0.6, 0.6), p: Math.random() * 6.28, s: rnd(0.9, 1.15) });
      }
      this.flock = { x: eye.x + Math.cos(a) * 130, y: Math.max(eye.y + 24, 96) + rnd(0, 26), z: eye.z + Math.sin(a) * 130, h: Math.atan2(-Math.cos(a), -Math.sin(a)) + rnd(-0.5, 0.5), turn: rnd(-0.035, 0.035), life: 46, birds };
      return;
    }
    k.life -= dt;
    k.h += k.turn * dt;
    k.x += Math.sin(k.h) * 7.5 * dt; k.z += Math.cos(k.h) * 7.5 * dt;
    if (k.life < 0 || Math.hypot(k.x - eye.x, k.z - eye.z) > 230 || s.nether) this.flock = null;
  }

  /** Butterflies and birds go into the particle draw. */
  private draw = (put: Put): void => {
    for (const f of this.flies) { const c = lin(WING[f.c]); put(P.WINGS, f.x, f.y, f.z, 0.26 * f.s, c[0], c[1], c[2], 1, LIT.WORLD, f.flap, f.h); }
    const k = this.flock;
    if (!k) return;
    const sn = Math.sin(k.h), cs = Math.cos(k.h), a = Math.min(1, k.life / 6, (46 - k.life) / 4), t = this.time, l = 0.05 + 0.12 * ENV.uLightP.value.x;
    for (const b of k.birds) {
      const glide = Math.sin(t * 0.7 + b.p) > 0.55 ? 0.12 : 1;
      put(P.BIRD, k.x + sn * b.a + cs * b.b, k.y + Math.sin(t * 0.9 + b.p) * 0.7, k.z + cs * b.a - sn * b.b, 1.7 * b.s, l * 0.9, l * 0.95, l * 1.1, a, LIT.SKY, Math.sin(t * 7.5 + b.p) * 0.75 * glide + 0.12, k.h);
    }
  };
}
