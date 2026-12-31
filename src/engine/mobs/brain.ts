// Behaviour of the newcomers (and the idle life of the original animals):
// swimmers that school and shy from the shore, flyers that perch and visit
// flowers, hoppers, floaters, guards, a stalker that only moves unseen, and
// the everyday business of grazing, sitting and sleeping. EntityManager calls
// in at a few points and keeps the shared parts (ground walking, combat,
// taming, breeding, the network).

import type { World } from '../World';
import type { AudioEngine } from '../Audio';
import type { Player } from '../Player';
import type { Entity, MobKind, PlayerLike } from '../EntityManager';
import { B, allDefs, def, hasDef, registryId } from '../Blocks';
import { moveEntity, type MoveResult } from '../Physics';
import { SEA_LEVEL } from '../WorldGenerator';
import { TideFolk, isTideKind } from '../nether/folk';
import { FoodWeb } from './web/Web';
import { waterFX } from '../WaterFX';
import { particles } from '../gfx/Particles';
import {
  AIR_KINDS, COMPANIONS, COMPANION_FIGHTS, HERDERS, Herd, LAND_TABLE, NEW_DIET, NEW_LOOT, NEW_STATS, NO_BREED, NOCTURNAL, NewKind,
  SCHOOL_KINDS, SLEEPERS, TAME_CHANCE, WADERS, WATER_KINDS, biomeCoat, isSnowy, waterHerds,
  type Interaction,
} from './kinds';

/** What the brain needs from the entity manager. */
export interface Host {
  world: World; audio: AudioEngine; player: Player | null; mobList: Entity[]; entities: Entity[];
  spawnMob(kind: MobKind, x: number, y: number, z: number, variant?: number): Entity;
  spawnBaby(kind: MobKind, x: number, y: number, z: number): Entity;
  spawnDrop(x: number, y: number, z: number, id: number, n: number): Entity;
  spawnHearts(x: number, y: number, z: number): void;
  spawnSmoke(x: number, y: number, z: number, n?: number): void;
  spawnPoof(x: number, y: number, z: number): void;
  spawnAngry(x: number, y: number, z: number): void;
  hurt(e: Entity, dmg: number, kx: number, kz: number, by?: Entity | Player): void;
  animateMob(e: Entity, dt: number, p: PlayerLike): void;
  placeMob(e: Entity, dt: number, yOff?: number): void;
  tintMob(e: Entity): void;
  applyGroundMove(e: Entity, dt: number, wx: number, wz: number, speed: number): MoveResult;
  isPet(e: Entity): boolean;
  isLureFood(kind: MobKind, held: number): boolean;
  netApplying: boolean;
}

const { sin, cos, abs, max, min, floor, random, hypot, atan2 } = Math;
const PI = Math.PI;
const GRAV = 24;

let WATERY: Uint8Array | null = null;
/** Water, and the plants that grow in it. */
function wateryIds(): Uint8Array {
  if (!WATERY) {
    WATERY = new Uint8Array(4096);
    WATERY[B.WATER] = 1;
    for (const d of allDefs()) if (d.block && !d.solid && /kelp|sea_?grass|coral|sea_pickle|seaweed|water_plant/.test(d.name)) WATERY[d.id] = 1;
  }
  return WATERY;
}
let FLOWERS: Set<number> | null = null;
function flowerIds(): Set<number> {
  if (!FLOWERS) {
    FLOWERS = new Set();
    for (const d of allDefs()) if (d.block && !d.solid && /poppy|dandelion|cornflower|allium|daisy|tulip|lavender|lotus|orchid|azalea|rose|lilac|peony|bluebell|sunflower|petal|blossom|marigold|hyacinth/.test(d.name)) FLOWERS.add(d.id);
  }
  return FLOWERS;
}
const idMemo = new Map<string, number>();
/** Registry id by name (or the fallback's), -1 when this build has neither. */
export function idOf(name: string, fallback: string | null = null): number {
  const key = fallback ? `${name}|${fallback}` : name;
  let id = idMemo.get(key);
  if (id === undefined) {
    id = registryId(name, -1);
    if (id < 0 && fallback) id = registryId(fallback, -1);
    idMemo.set(key, id);
  }
  return id;
}
const dietMemo = new Map<string, number[]>();
/** What a newcomer eats, as the ids that exist in this build. */
export function dietOf(kind: string): number[] | undefined {
  let d = dietMemo.get(kind);
  if (!d) {
    const names = NEW_DIET[kind as NewKind];
    if (!names) return undefined;
    d = names.map((n) => idOf(n)).filter((id) => id > 0);
    dietMemo.set(kind, d);
  }
  return d;
}

/** Idle pastimes: [act, weight, min s, max s]. */
type Pastime = [string, number, number, number];
const PASTIMES: Record<string, Pastime[]> = {
  pig: [['sniff', 3, 2, 4]], cow: [['graze', 4, 3, 7]], sheep: [], horse: [], chicken: [['peck', 5, 1.5, 3.5]],
  rabbit: [['graze', 3, 2, 4], ['sit', 2, 2, 4]], wolf: [['sniff', 2, 1.5, 3], ['sit', 1, 4, 9]], cat: [['sit', 3, 4, 12]],
  fox: [['sit', 3, 4, 9], ['sniff', 3, 1.5, 3]], deer: [['graze', 5, 3, 8]], goat: [['graze', 4, 3, 6]], camel: [['graze', 2, 3, 6]],
  capybara: [['graze', 3, 3, 6], ['sit', 3, 8, 20]], panda: [['eat', 5, 5, 11], ['sit', 2, 4, 8]], red_panda: [['sit', 3, 4, 9], ['sniff', 2, 1.5, 3]],
  polar_bear: [['sit', 2, 5, 10], ['sniff', 2, 2, 4]], hedgehog: [['sniff', 5, 2, 4]], duck: [['peck', 3, 1.5, 3], ['preen', 3, 2, 4]],
  parrot: [['preen', 3, 2, 4]], penguin: [['preen', 1, 2, 3]],
};
/** How near you may come before it takes fright (sneaking halves it). */
const SHY: Record<string, number> = { deer: 7.5, fox: 5, duck: 2.6, frog: 2.2, hedgehog: 3, shroomling: 3.2, red_panda: 3.4, goat: 2.2 };
/** Wants to float this deep (feet below the surface, blocks). */
const DRAFT: Record<string, number> = { duck: 0.13, capybara: 0.62, polar_bear: 0.95, penguin: 0.42, frog: 0.28, turtle: 0.4 };
/** Depth a swimmer keeps, as cells of water overhead [min, max]. */
const DEPTH: Record<string, [number, number]> = {
  cod: [2, 9], salmon: [1, 7], tropical_fish: [1, 7], squid: [3, 12], glow_squid: [8, 24], dolphin: [0, 5], turtle: [1, 6], jellyfish: [1, 8],
};
const TURN = [0.7, -0.7, 1.4, -1.4, 2.2, -2.2, PI];

export class MobBrain {
  /** fewer animals on phones */
  private scale = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 0.65 : 1;
  /** the creatures of the tide lands have a mind of their own (nether/folk.ts) */
  readonly tide: TideFolk;
  /** who eats whom, and whose fright starts whose */
  readonly web: FoodWeb;
  constructor(private h: Host) { this.web = new FoodWeb(h, this); this.tide = new TideFolk(h, this.web.shore); }

  // --- water helpers ------------------------------------------------------------------

  watery(x: number, y: number, z: number): boolean {
    return wateryIds()[this.h.world.getBlock(floor(x), floor(y), floor(z))] === 1;
  }
  isWet(e: Entity): boolean {
    return this.watery(e.pos.x, e.pos.y + min(0.3, e.box.h * 0.5, (DRAFT[e.kind as string] ?? 9) * 0.5), e.pos.z);
  }
  /** cells of water above this one, up to n */
  private over(x: number, y: number, z: number, n: number): number {
    let i = 0;
    while (i < n && this.watery(x, y + i + 1, z)) i++;
    return i;
  }

  // --- per frame -------------------------------------------------------------------------

  /** Drive a mob that doesn't walk. False = the shared ground code moves it. */
  update(e: Entity, dt: number, p: PlayerLike): boolean {
    if (isTideKind(e.kind)) return this.tide.update(e, dt, p);
    const x = e.mx;
    if (e.box.h > 0 && !e.limbs?.rig) return false;
    x.actT -= dt;
    if (x.act && x.actT <= 0) x.act = '';
    x.cool -= dt;
    switch (e.kind) {
      case 'cod': case 'salmon': case 'tropical_fish': case 'squid': case 'glow_squid': case 'jellyfish': case 'dolphin':
        this.swim(e, dt, p);
        return true;
      case 'turtle':
        x.wet = this.isWet(e);
        if (!x.wet) { x.pitch *= 0.9; return false; }
        if (!this.watery(e.pos.x, e.pos.y + 1.1, e.pos.z) && !this.watery(e.pos.x, e.pos.y - 0.6, e.pos.z)) return false; // paddling in the shallows
        this.swim(e, dt, p);
        return true;
      case 'drowned':
        x.wet = this.isWet(e);
        if (!x.wet || this.h.isPet(e)) return false;
        this.prowl(e, dt, p);
        return true;
      case 'parrot': this.flyParrot(e, dt, p); return true;
      case 'bee': this.flyBee(e, dt, p); return true;
      case 'fox':
        x.wet = this.isWet(e);
        return this.web.drive(e, dt, p);
      default:
        x.wet = this.isWet(e);
        return false;
    }
  }

  /** Should this walker stand still right now? */
  holds(e: Entity): boolean {
    const a = e.mx.act;
    return a !== '' && a !== 'slide' && a !== 'flop' && a !== 'fly';
  }

  /** Leapers only cover ground in the air: true while sitting between hops. */
  hop(e: Entity, dt: number): boolean {
    e.shootCooldown -= dt;
    if (!e.onGround || e.mx.wet) return false;
    if (e.shootCooldown > 0) return true;
    const flee = e.state === 'flee', hunt = e.state === 'chase';
    switch (e.kind) {
      case 'slime': {
        const big = e.variant;
        e.vel.y = hunt ? 7.4 + big * 0.9 : 5.8 + big * 0.7;
        e.shootCooldown = hunt ? 0.35 + random() * 0.45 : 1 + random() * 1.4;
        this.h.audio.mobSound('slime', this.vol(e) * 0.7, 'idle');
        break;
      }
      case 'frog': e.vel.y = flee ? 7.4 : 5.6 + random(); e.shootCooldown = flee ? 0.18 : 0.7 + random() * 1.6; break;
      default: e.vel.y = flee ? 6.2 : 5.2; e.shootCooldown = flee ? 0.05 : 0.25 + random() * 0.35; break;
    }
    return false;
  }

  /** Buoyancy for things that ride the surface instead of bobbing through it.
   *  True when it set the vertical speed. */
  float(e: Entity, dt: number): boolean {
    const d = DRAFT[e.kind as string];
    if (d === undefined || (e.kind === 'turtle' && this.watery(e.pos.x, e.pos.y - 0.6, e.pos.z))) return false;
    const { x, y, z } = e.pos;
    let fy = floor(y + 0.02);
    if (!this.watery(x, fy, z)) { if (!this.watery(x, fy - 0.5, z)) return false; fy--; }
    const up = this.over(x, fy, z, 3);
    const draft = d * (e.baby ? 0.6 : 1), want = fy + up + 0.88 - draft;
    e.vel.y += (max(-3, min(4, (want - y) * 7)) - e.vel.y) * min(1, 9 * dt);
    return true;
  }

  private vol(e: Entity): number {
    const p = this.h.player;
    return p ? max(0, 1 - hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) / 24) * 0.9 : 0.4;
  }

  // --- swimming ----------------------------------------------------------------------------

  private swim(e: Entity, dt: number, p: PlayerLike): void {
    const x = e.mx, h = this.h;
    h.tintMob(e);
    x.wet = this.watery(e.pos.x, e.pos.y + e.box.h * 0.5, e.pos.z);
    if (!x.wet) { this.stranded(e, dt, p); return; }
    x.dry = 0;
    if (x.act === 'flop') x.act = '';
    x.retarget -= dt;
    if (x.retarget <= 0) { x.retarget = 0.14 + random() * 0.1; this.steer(e, p); }
    const flee = e.state === 'flee';
    let sp = e.moveSpeed * (flee ? 2.5 : 1), grip = 2.6;
    if (e.kind === 'squid' || e.kind === 'glow_squid') {
      // jet propulsion: gather, squeeze, glide
      x.beat += dt * (flee ? 1.5 : 0.62);
      const c = x.beat % 1;
      sp *= c > 0.55 && c < 0.8 ? 2.6 : 0.35; grip = c > 0.55 && c < 0.8 ? 7 : 1.1;
    } else if (e.kind === 'jellyfish') {
      x.beat += dt * 0.55;
      const c = x.beat % 1;
      sp *= c < 0.35 ? 1.9 : 0.5; grip = 2;
    } else if (e.kind === 'dolphin') sp *= flee ? 0.8 : 0.8 + 0.25 * sin(e.age * 0.5 + x.seed);
    const k = min(1, grip * dt);
    e.vel.x += (x.tx * sp - e.vel.x) * k;
    e.vel.y += (x.ty * sp - e.vel.y) * k;
    e.vel.z += (x.tz * sp - e.vel.z) * k;
    this.glide(e, dt);
    e.onGround = false;
    const hs = hypot(e.vel.x, e.vel.z);
    if (hs > 0.12) e.yaw = atan2(-e.vel.x, -e.vel.z);
    const squid = e.kind === 'squid' || e.kind === 'glow_squid';
    const el = atan2(e.vel.y, max(0.25, hs));
    const want = squid ? max(-1.9, min(0, el - PI / 2 * min(1, hs * 1.6 + 0.15))) : max(-0.8, min(0.8, el));
    x.pitch += (want - x.pitch) * min(1, 5 * dt);
    let dy = e.yaw - e.visYaw; dy = atan2(sin(dy), cos(dy));
    x.roll += (max(-0.45, min(0.45, dy * 0.8)) - x.roll) * min(1, 4 * dt);
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
    if ((e.kind === 'dolphin' || flee) && random() < dt * 5) waterFX.bubbles(e.pos.x, e.pos.y + e.box.h, e.pos.z, 1);
    // a jellyfish brushes you with its stingers
    if (e.kind === 'jellyfish' && e.attackCooldown <= 0 && !p.dead && p.mode === 'survival' &&
      hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 0.85 && p.pos.y + p.box.h > e.pos.y - 0.7 && p.pos.y < e.pos.y + e.box.h) {
      e.attackCooldown = 1.6;
      p.damage(1, e, 'Stung by a Jellyfish');
    }
  }

  /** Move through open water, one axis at a time: a step that would leave it
   *  isn't taken, so swimmers never beach themselves or breach by accident. */
  private glide(e: Entity, dt: number): void {
    const v = e.vel, q = e.pos, r = e.box.w * 0.5, mid = e.box.h * 0.5, x = e.mx;
    const sx = max(-0.45, min(0.45, v.x * dt)), sy = max(-0.45, min(0.45, v.y * dt)), sz = max(-0.45, min(0.45, v.z * dt));
    if (this.watery(q.x + sx + Math.sign(sx) * r, q.y + mid, q.z)) q.x += sx; else { v.x *= -0.35; x.tx *= -0.6; x.retarget = 0; }
    if (this.watery(q.x, q.y + mid, q.z + sz + Math.sign(sz) * r)) q.z += sz; else { v.z *= -0.35; x.tz *= -0.6; x.retarget = 0; }
    const edge = sy > 0 ? q.y + sy + e.box.h + 0.12 : q.y + sy - 0.05;
    if (this.watery(q.x, edge, q.z)) q.y += sy; else if (sy > 0 && !this.watery(q.x, q.y + e.box.h + 0.12, q.z)) { q.y -= min(0.6 * dt, 0.05); v.y = 0; } else v.y = 0;
  }

  /** Pick a heading: keep with the shoal, keep off the shore, the bed and the
   *  surface, and away from whoever is frightening. */
  private steer(e: Entity, p: PlayerLike): void {
    const x = e.mx, q = e.pos, h = this.h;
    let dx = x.tx, dy = x.ty * 0.8, dz = x.tz;
    if (dx * dx + dz * dz < 0.01) { const a = random() * PI * 2; dx = cos(a); dz = sin(a); }
    // idle wander: a slow meander, now and then a new idea
    const turn = (random() - 0.5) * (e.kind === 'jellyfish' ? 1.2 : 0.5) + (random() < 0.02 ? (random() - 0.5) * 3 : 0);
    const c = cos(turn), s = sin(turn);
    [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    if (SCHOOL_KINDS.has(e.kind as string)) {
      let n = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0;
      for (const o of h.mobList) {
        if (o === e || o.kind !== e.kind || o.dead) continue;
        const ox = o.pos.x - q.x, oy = o.pos.y - q.y, oz = o.pos.z - q.z, d2 = ox * ox + oy * oy + oz * oz;
        if (d2 > 49) continue;
        n++;
        cx += ox; cy += oy; cz += oz;
        if (d2 < 25) { ax += o.vel.x; ay += o.vel.y; az += o.vel.z; }
        if (d2 < 0.5) { const d = Math.sqrt(d2) + 0.05; dx -= ox / d * 0.9; dy -= oy / d * 0.7; dz -= oz / d * 0.9; }
      }
      if (n) {
        const al = hypot(ax, ay, az) || 1, cl = hypot(cx, cy, cz) || 1, far = min(1, cl / n / 3);
        dx += ax / al * 0.75 + cx / cl * far * 0.8; dy += ay / al * 0.3 + cy / cl * far * 0.5; dz += az / al * 0.75 + cz / cl * far * 0.8;
      }
    }
    // people: fish scatter, dolphins come and play
    const px = p.pos.x - q.x, py = p.pos.y + 0.9 - q.y, pz = p.pos.z - q.z, pd = hypot(px, py, pz) || 1;
    const lured = h.isLureFood(e.kind as MobKind, p.heldId()) && pd < 9;
    if (e.kind === 'dolphin') {
      if (!p.dead && pd < 12 && this.watery(p.pos.x, p.pos.y + 0.4, p.pos.z)) {
        const orbit = pd < 3.2 ? -0.6 : 0.8;
        dx += px / pd * orbit - pz / pd * 0.7; dz += pz / pd * orbit + px / pd * 0.7; dy += py / pd * 0.6;
      }
    } else if (!p.dead && e.kind !== 'jellyfish' && !lured) {
      const shy = e.kind === 'turtle' ? 0 : (SCHOOL_KINDS.has(e.kind as string) ? 3.6 : 4) * ('sneaking' in p && p.sneaking ? 0.5 : 1);
      if (pd < shy) { dx -= px / pd * 2.4; dy -= py / pd * 1.2; dz -= pz / pd * 2.4; if (e.state !== 'flee') { e.state = 'flee'; e.stateTime = 0.8 + random(); } }
    }
    if (lured && pd > 1.4) { dx = px / pd * 2; dy = py / pd * 2; dz = pz / pd * 2; }
    // depth: stay in this species' band, off the bed
    const over = this.over(q.x, q.y, q.z, 12), [lo, hi] = DEPTH[e.kind as string] ?? [1, 8];
    const breach = e.kind === 'dolphin' && x.cool <= 0;
    if (over < lo && !breach) dy -= 0.5; else if (over > hi) dy += 0.4; else dy += (random() - 0.5) * 0.25;
    if (!this.watery(q.x, q.y - 0.9, q.z)) dy = max(dy, over >= 1 ? 0.35 : 0.05);
    if (breach) {
      dy += 0.9;
      if (over === 0 && hypot(e.vel.x, e.vel.z) > 1.4 && this.over(q.x, q.y - 3, q.z, 3) >= 2) { this.breach(e); return; }
    }
    // the shore: look ahead, and turn to whichever way stays open
    let l = hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const look = e.kind === 'dolphin' ? 3.4 : 1.7, mid = q.y + e.box.h * 0.5;
    const clear = (ux: number, uz: number): boolean =>
      this.watery(q.x + ux * look * 0.5, mid, q.z + uz * look * 0.5) && this.watery(q.x + ux * look, mid, q.z + uz * look)
      && (this.watery(q.x + ux * look, mid - 1, q.z + uz * look) || this.watery(q.x + ux * look, mid + 1, q.z + uz * look));
    if (!clear(dx, dz)) {
      const a0 = atan2(dz, dx), flip = random() < 0.5 ? 1 : -1;
      let found = false;
      for (const t of TURN) {
        const a = a0 + t * flip, ux = cos(a), uz = sin(a);
        if (clear(ux, uz)) { dx = ux; dz = uz; found = true; break; }
      }
      if (!found) { dy = over > 0 ? 0.6 : -0.6; dx *= -0.3; dz *= -0.3; }
    }
    if (e.kind === 'jellyfish') { dx *= 0.5; dz *= 0.5; dy = dy * 0.7 + (over > (lo + hi) / 2 ? 0.25 : -0.1); }
    l = max(1, hypot(dx, dy, dz));
    x.tx = dx / l; x.ty = max(-0.75, min(0.75, dy / l)); x.tz = dz / l;
  }

  /** A dolphin throws itself out of the sea. */
  private breach(e: Entity): void {
    const x = e.mx, s = hypot(e.vel.x, e.vel.z) || 1, go = 4.6 + random() * 1.4;
    e.vel.x = e.vel.x / s * go; e.vel.z = e.vel.z / s * go;
    e.vel.y = 7.2 + random() * 1.8;
    e.pos.y += 0.35;
    x.cool = 5 + random() * 9;
    waterFX.splash(e.pos.x, e.pos.y, e.pos.z, 0.55, 0.9);
    this.h.audio.mobSound('dolphin', this.vol(e), 'idle');
    x.voice = 0.6;
  }

  /** Out of the water: a leaping dolphin arcs, anything else flops and gasps
   *  its way back. */
  private stranded(e: Entity, dt: number, p: PlayerLike): void {
    const x = e.mx, h = this.h;
    e.vel.y -= GRAV * dt * (e.kind === 'dolphin' && !e.onGround ? 0.75 : 1);
    const res = moveEntity(h.world, e.pos, e.vel, dt, e.box);
    e.onGround = res.onGround;
    if (!e.onGround && e.kind === 'dolphin' && x.dry < 1.6) {
      x.dry += dt;
      e.yaw = atan2(-e.vel.x, -e.vel.z);
      x.pitch += (atan2(e.vel.y, hypot(e.vel.x, e.vel.z)) - x.pitch) * min(1, 8 * dt);
      x.roll = sin(x.dry * 3) * 0.3;
    } else {
      x.dry += dt; x.pitch *= 0.9;
      if (e.onGround) {
        x.act = 'flop'; x.actT = 0.5;
        const f = min(1, 9 * dt);
        e.vel.x -= e.vel.x * f; e.vel.z -= e.vel.z * f;
        x.retarget -= dt;
        if (x.retarget <= 0) {
          x.retarget = 0.45 + random() * 0.5;
          // toward the nearest water it can feel, else anywhere
          let ax = random() - 0.5, az = random() - 0.5;
          for (let i = 0; i < 12; i++) {
            const a = random() * PI * 2, r = 1 + random() * 4;
            if (this.watery(e.pos.x + cos(a) * r, e.pos.y - 0.4, e.pos.z + sin(a) * r)) { ax = cos(a); az = sin(a); break; }
          }
          const l = hypot(ax, az) || 1;
          e.vel.x = ax / l * 2.6; e.vel.z = az / l * 2.6; e.vel.y = 4.6;
          e.yaw = random() * PI * 2;
        }
      }
      if (x.dry > (e.kind === 'dolphin' ? 60 : 14) && random() < dt) h.hurt(e, 1, 0, 0);
    }
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  /** A drowned under water: walks the bed until it scents someone, then swims
   *  at them with its arms out. */
  private prowl(e: Entity, dt: number, p: PlayerLike): void {
    const h = this.h, foe = e.foe && !e.foe.dead ? e.foe : null;
    h.tintMob(e);
    const tx = foe ? foe.pos.x : p.pos.x, ty = foe ? foe.pos.y : p.pos.y, tz = foe ? foe.pos.z : p.pos.z;
    const dx = tx - e.pos.x, dy = ty - e.pos.y, dz = tz - e.pos.z, d = hypot(dx, dz) || 1;
    let wx = 0, wz = 0, vy = -1.6;
    if (e.state === 'chase') {
      const near = d < 0.75 ? 0 : 1;
      wx = dx / d * near; wz = dz / d * near; vy = max(-2, min(2, dy * 1.2));
      e.yaw = atan2(-dx, -dz);
      if (e.attackCooldown <= 0 && d < 1.3 && abs(dy) < 2 && (foe || !p.dead)) {
        e.attackCooldown = 1; e.swingT = 0.3;
        if (foe) h.hurt(foe, 3, dx, dz, e); else if (p.mode === 'survival') { p.damage(3, e, 'Dragged under by a Drowned'); p.applyKnockback(dx, dz, 3); }
      }
    } else if (e.state === 'wander') { wx = -sin(e.yaw) * 0.5; wz = -cos(e.yaw) * 0.5; }
    const k = min(1, 4 * dt), sp = e.moveSpeed * 1.15;
    e.vel.x += (wx * sp - e.vel.x) * k; e.vel.z += (wz * sp - e.vel.z) * k; e.vel.y += (vy - e.vel.y) * k;
    if (e.state === 'chase' && !this.watery(e.pos.x, e.pos.y + 1.5, e.pos.z) && dy > 0.4) e.vel.y = max(e.vel.y, 1.4);
    const res = moveEntity(h.world, e.pos, e.vel, dt, e.box);
    e.onGround = res.onGround;
    if ((res.hitX || res.hitZ) && (wx || wz)) e.vel.y = max(e.vel.y, 4.5);
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  // --- flying --------------------------------------------------------------------------------

  /** Fly toward a point: arcs up on the way, settles on arrival. */
  private wing(e: Entity, dt: number, gx: number, gy: number, gz: number, sp: number, arc: number): number {
    const dx = gx - e.pos.x, dy = gy - e.pos.y, dz = gz - e.pos.z, d = hypot(dx, dz);
    const k = min(1, 3.2 * dt), s = min(sp, d * 1.8 + 0.2), l = d || 1;
    e.vel.x += (dx / l * s - e.vel.x) * k; e.vel.z += (dz / l * s - e.vel.z) * k;
    const lift = d > 2.5 ? arc : 0;
    e.vel.y += (max(-2.6, min(3.2, (dy + lift) * 1.6)) - e.vel.y) * min(1, 3.5 * dt);
    const res = moveEntity(this.h.world, e.pos, e.vel, dt, e.box);
    if (res.hitX || res.hitZ) e.vel.y = max(e.vel.y, 2.6);
    e.onGround = res.onGround && d < 1.2;
    if (d > 0.3) e.yaw = atan2(-dx, -dz);
    return d;
  }

  /** The top of whatever stands at a column (a treetop, the ground), or -1. */
  private roost(wx: number, wz: number): number {
    const c = this.h.world.getChunk(floor(wx / 16), floor(wz / 16));
    if (!c || !c.ready) return -1;
    const y = c.heightmap[(floor(wz) & 15) * 16 + (floor(wx) & 15)];
    return y > 0 && !this.watery(wx, y - 1, wz) ? y : -1;
  }

  private flyParrot(e: Entity, dt: number, p: PlayerLike): void {
    const x = e.mx, h = this.h, pet = h.isPet(e), o = h.player!;
    h.tintMob(e);
    x.wet = this.isWet(e);
    const pd = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    if (pet && !e.sitting) {
      const od = hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y, o.pos.z - e.pos.z);
      if (od > 28) { e.pos.x = o.pos.x + 1; e.pos.y = o.pos.y + 2; e.pos.z = o.pos.z; }
      if (!x.hasGoal && od > 5) { const a = random() * PI * 2; x.gx = o.pos.x + cos(a) * 1.8; x.gz = o.pos.z + sin(a) * 1.8; x.gy = o.pos.y; x.hasGoal = true; x.retarget = 6; }
    } else if (!pet && !x.hasGoal && x.act !== 'sleep') {
      const lured = h.isLureFood('parrot' as MobKind, p.heldId()) && pd < 10;
      const scared = pd < 3 && !lured && !p.dead && !(p as Player).sneaking;
      if (lured && pd > 2.6) { x.gx = p.pos.x + (e.pos.x - p.pos.x) / pd * 1.8; x.gz = p.pos.z + (e.pos.z - p.pos.z) / pd * 1.8; x.gy = p.pos.y; x.hasGoal = true; x.retarget = 5; } else if (scared || x.wet || e.state === 'flee' || (x.cool <= 0 && !lured)) {
        for (let i = 0; i < 6; i++) {
          const a = random() * PI * 2, r = 5 + random() * 11, gx = floor(e.pos.x + cos(a) * r) + 0.5, gz = floor(e.pos.z + sin(a) * r) + 0.5;
          const gy = this.roost(gx, gz);
          if (gy < 0 || abs(gy - e.pos.y) > 16 || (scared && hypot(gx - p.pos.x, gz - p.pos.z) < 6)) continue;
          x.gx = gx; x.gy = gy; x.gz = gz; x.hasGoal = true; x.retarget = 9; x.act = '';
          break;
        }
        x.cool = 5 + random() * 11;
      }
    }
    if (x.hasGoal) {
      x.retarget -= dt;
      const d = this.wing(e, dt, x.gx, x.gy, x.gz, e.moveSpeed * (e.state === 'flee' ? 1.6 : 1.15), 2.4);
      if ((d < 0.5 && e.onGround) || x.retarget <= 0) { x.hasGoal = false; x.cool = 5 + random() * 11; e.state = 'idle'; }
    } else {
      e.vel.x *= max(0, 1 - 10 * dt); e.vel.z *= max(0, 1 - 10 * dt);
      e.vel.y = x.wet ? 2.4 : max(-2.2, e.vel.y - 9 * dt); // parachutes down
      e.onGround = moveEntity(h.world, e.pos, e.vel, dt, e.box).onGround;
      if (e.onGround && !x.act) { x.act = random() < 0.25 ? 'preen' : 'perch'; x.actT = 2 + random() * 4; }
    }
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  private flyBee(e: Entity, dt: number, p: PlayerLike): void {
    const x = e.mx, h = this.h, w = h.world;
    h.tintMob(e);
    x.wet = this.isWet(e);
    const pd = hypot(p.pos.x - e.pos.x, p.pos.y + 1 - e.pos.y, p.pos.z - e.pos.z) || 1;
    if (e.angryT > 0 && !p.dead && p.mode === 'survival' && pd < 18) {
      const d = this.wing(e, dt, p.pos.x, p.pos.y + 1.1, p.pos.z, e.moveSpeed * 2.1, 0);
      if (d < 0.7 && abs(p.pos.y + 1 - e.pos.y) < 1.3 && e.attackCooldown <= 0) {
        e.attackCooldown = 2; e.angryT = 0;
        p.damage(2, e, 'Stung by a Bee'); p.applyKnockback(p.pos.x - e.pos.x, p.pos.z - e.pos.z, 3);
        h.audio.mobSound('bee', 0.8, 'hurt');
      }
    } else {
      const lured = h.isLureFood('bee' as MobKind, p.heldId()) && pd < 9;
      x.retarget -= dt;
      if (lured) { x.gx = p.pos.x + sin(e.age) * 1.4; x.gz = p.pos.z + cos(e.age) * 1.4; x.gy = p.pos.y + 1.2; x.hasGoal = false; } else if (x.retarget <= 0) {
        if (x.hasGoal && hypot(x.gx - e.pos.x, x.gz - e.pos.z) < 1) { // just finished with a flower
          e.sheared = true;
          particles.pollen(e.pos.x, e.pos.y, e.pos.z);
        }
        x.hasGoal = false; x.retarget = 2.5 + random() * 3;
        const fl = flowerIds();
        for (let i = 0; i < 26 && fl.size; i++) {
          const fx = floor(e.pos.x + (random() - 0.5) * 16), fz = floor(e.pos.z + (random() - 0.5) * 16), gy = this.roost(fx, fz);
          if (gy < 1 || abs(gy - e.pos.y) > 7) continue;
          for (const y of [gy - 1, gy]) if (fl.has(w.getBlock(fx, y, fz))) { x.gx = fx + 0.5; x.gy = y + 0.75; x.gz = fz + 0.5; x.hasGoal = true; }
          if (x.hasGoal) { x.retarget = 5 + random() * 4; break; }
        }
        if (!x.hasGoal) {
          const a = random() * PI * 2; x.gx = e.pos.x + cos(a) * 5; x.gz = e.pos.z + sin(a) * 5;
          const gy = this.roost(x.gx, x.gz); x.gy = (gy > 0 && abs(gy - e.pos.y) < 8 ? gy : floor(e.pos.y)) + 1.2 + random() * 1.6;
        }
      }
      if (x.wet) x.gy = e.pos.y + 3;
      this.wing(e, dt, x.gx, x.gy + sin(e.age * 1.7 + x.seed) * 0.12, x.gz, e.moveSpeed * (e.state === 'flee' ? 1.8 : 1), 0.6);
      e.onGround = false;
      if (e.sheared && random() < dt * 0.02) e.sheared = false;
    }
    h.animateMob(e, dt, p);
    h.placeMob(e, dt);
  }

  // --- 20 Hz ---------------------------------------------------------------------------------

  /** Moods and pastimes. True when the mob runs its own steering, so the
   *  shared idle / wander picker leaves it alone. */
  tick(e: Entity, isNight: boolean, d: number, p: PlayerLike): boolean {
    const kind = e.kind as string, x = e.mx;
    if (!e.limbs?.rig) return false;
    if (isTideKind(kind)) return this.tide.tick(e, d);
    if (WATER_KINDS.has(kind)) {
      if (d > 56 && !e.tamed) { e.dead = true; return true; }
      if (e.state === 'flee' && e.stateTime <= 0) e.state = 'idle';
      return kind !== 'turtle' || x.wet;
    }
    if (AIR_KINDS.has(kind)) {
      if (e.state === 'flee' && e.stateTime <= 0) e.state = 'idle';
      return true;
    }
    if (this.web.leads(e)) return true;
    if (kind === 'stone_guardian') this.guard(e, p);
    else if (kind === 'gloomlure') this.stalk(e, p, isNight);
    if (NEW_STATS[kind as NewKind]?.hostile) return false;

    // frights: anything alarming ends a pastime
    if (e.state === 'flee' || e.state === 'chase') { if (x.act !== 'slide') x.act = ''; return false; }
    const shy = SHY[kind], calm = p.dead || e.tamed || h_lured(this.h, e, p);
    if (shy && !calm && !e.baby) {
      const sneaking = (p as Player).sneaking, near = d < shy * (sneaking ? 0.45 : 1) && abs(p.pos.y - e.pos.y) < 5;
      if (near && (kind === 'hedgehog' || kind === 'shroomling')) { x.act = 'hide'; x.actT = 1.2; return false; }
      if (near && x.act !== 'hide') {
        x.act = '';
        e.state = 'flee'; e.stateTime = 1.4 + random() * 1.4;
        e.yaw = atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z) + (random() - 0.5) * 0.7;
        if (kind === 'deer') { this.startle(e); this.web.alarm(e, p.pos.x, p.pos.z); }
        return false;
      }
    }
    // turn in for the night (or the day, for the night shift)
    if (SLEEPERS.has(kind) && !e.sitting && !e.ridden && !x.wet) {
      const bedtime = NOCTURNAL.has(kind) ? false : isNight;
      if (x.act === 'sleep') {
        if (!bedtime || (d < 2.6 && !(p as Player).sneaking && !e.tamed)) x.act = ''; else x.actT = 2;
      } else if (bedtime && e.state === 'idle' && e.onGround && random() < 0.004 && d > 3) { x.act = 'sleep'; x.actT = 2; e.grazeT = 0; }
      if (x.act === 'sleep') {
        e.state = 'idle'; e.stateTime = max(e.stateTime, 1);
        if (random() < 0.012) this.zzz(e);
        return false;
      }
    }
    // penguins toboggan where it is slippery
    if (kind === 'penguin') {
      if (x.act !== 'slide' && e.state === 'wander' && e.onGround && random() < 0.02 && this.icy(e)) { x.act = 'slide'; x.actT = 1.2 + random() * 1.6; }
      if (x.act === 'slide' && !this.icy(e)) x.act = '';
    }
    if (e.state === 'idle' && !x.act && e.grazeT <= 0 && !e.sitting && random() < 0.009) {
      const list = PASTIMES[kind];
      if (x.wet) { if (kind === 'duck') { x.act = random() < 0.6 ? 'dabble' : 'preen'; x.actT = 1.6 + random() * 2; } else if (kind === 'capybara') { x.act = 'still'; x.actT = 6 + random() * 14; } } else if (list?.length && e.onGround) {
        let r = random() * list.reduce((s, a) => s + a[1], 0);
        for (const a of list) { r -= a[1]; if (r <= 0) { x.act = a[0]; x.actT = a[2] + random() * (a[3] - a[2]); break; } }
        if (x.act === 'graze' && !this.grassy(e)) x.act = '';
        if (x.act) e.stateTime = max(e.stateTime, x.actT);
      }
    }
    // water lovers head back to it; ducks and capybaras like to stay in
    if ((kind === 'turtle' || kind === 'duck' || kind === 'penguin') && e.state === 'wander' && !x.wet && e.stateTime > 1 && random() < 0.05) {
      const a = random() * PI * 2, r = 4 + random() * 9;
      if (this.watery(e.pos.x + cos(a) * r, SEA_LEVEL - 1, e.pos.z + sin(a) * r)) e.yaw = atan2(-cos(a), -sin(a));
    }
    return false;
  }

  private startle(e: Entity): void {
    // one deer's alarm lifts the whole herd
    for (const o of this.h.mobList) {
      if (o === e || o.kind !== e.kind || o.dead || o.state === 'flee' || hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > 9) continue;
      o.state = 'flee'; o.stateTime = 1.2 + random(); o.yaw = e.yaw + (random() - 0.5) * 0.6; o.mx.act = '';
    }
  }
  private grassy(e: Entity): boolean {
    const id = this.h.world.getBlock(floor(e.pos.x), floor(e.pos.y - 0.4), floor(e.pos.z));
    return id === B.GRASS || id === B.SNOW_GRASS || (hasDef(id) && /grass|moss|podzol|mycel/.test(def(id).name));
  }
  private icy(e: Entity): boolean {
    const id = this.h.world.getBlock(floor(e.pos.x), floor(e.pos.y - 0.2), floor(e.pos.z));
    return id === B.ICE || id === B.PACKED_ICE || id === B.SNOW_BLOCK || id === B.SNOW_GRASS;
  }
  private zzz(e: Entity): void {
    particles.zzz(e.pos.x - sin(e.yaw) * e.box.w * 0.5, e.pos.y + e.box.h * 0.7, e.pos.z - cos(e.yaw) * e.box.w * 0.5);
  }

  /** The guardian picks out monsters near the village and walks them down. */
  private guard(e: Entity, p: PlayerLike): void {
    if (e.angryT > 0) { e.state = !p.dead && p.mode === 'survival' ? 'chase' : 'idle'; e.foe = null; return; }
    if (e.foe && (e.foe.dead || hypot(e.foe.pos.x - e.pos.x, e.foe.pos.z - e.pos.z) > 20)) e.foe = null;
    if (!e.foe && random() < 0.15) {
      let bd = 14 * 14;
      for (const m of this.h.mobList) {
        if (m.dead || m.tamed || m.kind === 'creeper' || !this.isFoe(m) || abs(m.pos.y - e.pos.y) > 6) continue;
        const d2 = (m.pos.x - e.pos.x) ** 2 + (m.pos.z - e.pos.z) ** 2;
        if (d2 < bd) { bd = d2; e.foe = m; }
      }
    }
    if (e.foe) { e.state = 'chase'; e.mx.act = ''; } else if (e.state === 'chase') { e.state = 'idle'; e.stateTime = 1; }
  }
  isFoe: (m: Entity) => boolean = () => false;

  /** The gloomlure freezes while you watch it and comes on when you look
   *  away. Stare it down too long and it stops caring. */
  private stalk(e: Entity, p: PlayerLike, isNight: boolean): void {
    const x = e.mx, w = this.h.world;
    if (this.h.isPet(e)) { x.act = ''; return; }
    const ex = floor(e.pos.x), ey = floor(e.pos.y + 1), ez = floor(e.pos.z);
    if (!isNight && w.skyLight(ex, ey, ez) >= 0.9) { this.h.spawnPoof(e.pos.x, e.pos.y + 1, e.pos.z); e.dead = true; return; } // daylight dissolves it
    if (e.state !== 'chase' || e.foe || e.angryT > 0 || p.dead) { if (x.act === 'still') x.act = ''; x.fly = max(0, x.fly - 0.02); return; }
    const dx = e.pos.x - p.pos.x, dy = e.pos.y + 1.4 - (p.pos.y + 1.6), dz = e.pos.z - p.pos.z, d = hypot(dx, dy, dz) || 1;
    const pit = 'pitch' in p ? (p as Player).pitch : 0, cp = cos(pit);
    const seen = d < 24 && (-sin(p.yaw) * cp * dx + sin(pit) * dy - cos(p.yaw) * cp * dz) / d > 0.8
      && !w.raycast(p.pos.x, p.pos.y + 1.6, p.pos.z, dx / d, dy / d, dz / d, d - 0.6);
    if (seen) {
      x.act = 'still'; x.actT = 0.3; x.fly += 0.05;
      if (x.fly > 5 || d < 1.8) { e.angryT = 9; x.act = ''; x.fly = 0; x.voice = 1; this.h.audio.mobSound('gloomlure', 0.9, 'hurt'); }
    } else { x.act = ''; x.fly = max(0, x.fly - 0.02); }
  }

  /** Bodies don't share a spot: a soft shove between overlapping neighbours,
   *  so a mob (or a flock) spreads round you instead of merging into one. */
  separate(): void {
    const l = this.h.mobList;
    for (let i = 0; i < l.length; i++) {
      const a = l[i];
      if (a.dead || SCHOOL_KINDS.has(a.kind as string)) continue;
      for (let j = i + 1; j < l.length; j++) {
        const b = l[j], dx = b.pos.x - a.pos.x;
        if (dx > 1.4 || dx < -1.4) continue;
        const dz = b.pos.z - a.pos.z;
        if (dz > 1.4 || dz < -1.4 || b.dead) continue;
        const r = (a.box.w + b.box.w) * 0.45, d2 = dx * dx + dz * dz;
        if (d2 >= r * r || b.pos.y > a.pos.y + a.box.h || a.pos.y > b.pos.y + b.box.h) continue;
        const d = Math.sqrt(d2), ux = d > 0.01 ? dx / d : sin(a.mx.seed), uz = d > 0.01 ? dz / d : cos(a.mx.seed);
        const f = (r - d) / r * 1.5, wa = b.box.w / (a.box.w + b.box.w) * 2; // the bigger one gives less
        if (!a.remote && !a.ridden && !a.sitting) { a.vel.x -= ux * f * wa; a.vel.z -= uz * f * wa; }
        if (!b.remote && !b.ridden && !b.sitting) { b.vel.x += ux * f * (2 - wa); b.vel.z += uz * f * (2 - wa); }
      }
    }
  }

  // --- being hit, fed, killed -------------------------------------------------------------------

  /** A blow landed: true when the mob fights back instead of fleeing. */
  onHurt(e: Entity, byPlayer: boolean): boolean {
    if (isTideKind(e.kind)) return this.tide.onHurt(e, byPlayer);
    const kind = e.kind as string, x = e.mx;
    x.act = ''; x.hasGoal = false;
    if ((kind === 'squid' || kind === 'glow_squid') && x.wet) {
      const glow = kind === 'glow_squid';
      particles.ink(e.pos.x, e.pos.y, e.pos.z, glow);
      x.beat = 0.54;
    }
    if (byPlayer && !e.tamed && (kind === 'polar_bear' || kind === 'bee' || kind === 'stone_guardian' || (kind === 'goat' && !e.baby))) {
      const r = kind === 'bee' ? 12 : 10;
      for (const o of this.h.mobList) {
        if (o.kind !== e.kind || o.tamed || o.dead || o.baby || hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > r) continue;
        if (o !== e && kind === 'goat') continue;
        if (o.angryT <= 0) this.h.spawnAngry(o.pos.x, o.pos.y + o.box.h + 0.2, o.pos.z);
        o.angryT = kind === 'goat' ? 4 : 18; o.state = 'chase'; o.mx.act = '';
      }
      return true;
    }
    if (kind === 'polar_bear' && e.baby && byPlayer) { // hurting a cub brings the mother
      for (const o of this.h.mobList) if (o.kind === e.kind && !o.baby && !o.dead && hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 20) { o.angryT = 20; o.state = 'chase'; o.mx.act = ''; }
    }
    return kind === 'stone_guardian' || kind === 'turtle';
  }
  /** Peaceful until provoked, then hunts you with its teeth (or horns). */
  angry(e: Entity): boolean { return e.angryT > 0 && e.state === 'chase' && (e.kind === 'polar_bear' || e.kind === 'goat' || e.kind === 'stone_guardian'); }
  /** Keep provoked animals on you, and let them cool off. */
  calmDown(e: Entity, d: number, p: PlayerLike): void {
    if (e.kind !== 'polar_bear' && e.kind !== 'goat') return;
    if (e.angryT > 0 && d < 20 && !p.dead && p.mode === 'survival') e.state = 'chase';
    else if (e.state === 'chase') { e.state = 'wander'; e.stateTime = 2; e.angryT = 0; }
  }

  /** Loot for a newcomer. True when this kind is ours. */
  loot(e: Entity): boolean {
    const kind = e.kind as NewKind;
    if (!(kind in NEW_STATS)) return false;
    if (e.baby) return true;
    if (kind === 'slime') { if (e.variant === 0) this.give(e, 'slime_ball', 'lime_dye', 0, 2); return true; }
    for (const [name, fb, lo, hi, chance] of NEW_LOOT[kind] ?? []) if (chance === undefined || random() < chance) this.give(e, name, fb, lo, hi);
    return true;
  }
  private give(e: Entity, name: string, fb: string | null, lo: number, hi: number): void {
    const n = lo + floor(random() * (hi - lo + 1)), id = idOf(name, fb);
    if (n > 0 && id > 0) this.h.spawnDrop(e.pos.x, e.pos.y + 0.4, e.pos.z, id, n);
  }
  /** Bigger slimes burst into smaller ones. */
  burst(e: Entity): void {
    if (e.kind !== 'slime' || e.variant <= 0) return;
    const n = 2 + floor(random() * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + random(), c = this.h.spawnMob('slime' as MobKind, e.pos.x + cos(a) * e.box.w * 0.25, e.pos.y + 0.2, e.pos.z + sin(a) * e.box.w * 0.25, e.variant - 1);
      c.vel.x = cos(a) * 2.6; c.vel.y = 5; c.vel.z = sin(a) * 2.6; c.shootCooldown = 0.6 + random() * 0.5;
      if (e.tamed) { c.tamed = true; c.ownerName = e.ownerName; }
    }
  }

  /** Right-click with something in hand. undefined = not ours to answer. */
  interact(e: Entity, held: number): 'tamed' | 'saddle' | 'sit' | 'mount' | 'trade' | null | undefined {
    if (isTideKind(e.kind)) return this.tide.interact(e);
    const kind = e.kind as string, h = this.h;
    if (COMPANIONS.has(kind) && !e.tamed && !e.baby && dietOf(kind)?.includes(held)) {
      e.mx.act = '';
      if (random() < (TAME_CHANCE[kind] ?? 0.34)) {
        e.tamed = true; e.ownerName = 'player'; e.state = 'idle';
        h.spawnHearts(e.pos.x, e.pos.y + e.box.h, e.pos.z);
        return 'tamed';
      }
      h.spawnSmoke(e.pos.x, e.pos.y + e.box.h, e.pos.z, 3);
      return null;
    }
    if (kind === 'bee' && e.sheared && held > 0 && held === idOf('glass_bottle') && idOf('honey_bottle') > 0) {
      e.sheared = false;
      h.spawnDrop(e.pos.x, e.pos.y, e.pos.z, idOf('honey_bottle'), 1);
      return 'saddle';
    }
    if (kind === 'dolphin' && dietOf(kind)?.includes(held)) { h.spawnHearts(e.pos.x, e.pos.y + 0.6, e.pos.z); e.mx.cool = 0; e.hp = min(14, e.hp + 4); return 'saddle'; }
    return undefined;
  }
  interactLabel(e: Entity, held: number): Interaction | undefined {
    if (isTideKind(e.kind)) return this.tide.label(e);
    const kind = e.kind as string;
    if (COMPANIONS.has(kind) && !e.tamed && !e.baby && dietOf(kind)?.includes(held)) return 'Tame';
    if (kind === 'bee' && e.sheared && held > 0 && held === idOf('glass_bottle') && idOf('honey_bottle') > 0) return 'Collect';
    if (kind === 'dolphin' && dietOf(kind)?.includes(held)) return 'Feed';
    return undefined;
  }
  /** Newcomers that must be befriended before they breed. */
  mustTame(kind: string): boolean { return COMPANIONS.has(kind); }
  canEverBreed(kind: string): boolean { return !NO_BREED.has(kind) && !isTideKind(kind); }
  /** A gentle companion never joins a fight. */
  pacifist(e: Entity): boolean { return COMPANIONS.has(e.kind as string) && !COMPANION_FIGHTS.has(e.kind as string); }

  // --- populating the world ------------------------------------------------------------------------

  /** Swap a stock monster for the local kind, or null where none should be. */
  regional(kind: MobKind, label: string): MobKind | null {
    if (label === 'mushroom_island') return null;
    const r = random();
    if (kind === 'zombie' && (label === 'desert' || label === 'badlands')) return (r < 0.8 ? 'husk' : kind) as MobKind;
    if (kind === 'skeleton' && isSnowy(label)) return (r < 0.8 ? 'stray' : kind) as MobKind;
    if ((label === 'swamp' || label === 'lotus_marsh') && r < 0.35) return 'slime' as MobKind;
    if ((label === 'dark_forest' || label === 'old_growth_taiga') && r < 0.12) return 'gloomlure' as MobKind;
    return kind;
  }
  caveKind(kind: MobKind, y: number): MobKind {
    const r = random();
    if (y < 34) return (r < 0.14 ? 'gloomlure' : r < 0.3 ? 'cave_spider' : r < 0.44 ? 'slime' : kind) as MobKind;
    return (kind === 'spider' && r < 0.4 ? 'cave_spider' : kind) as MobKind;
  }

  /** Once a second: fish in the sea, animals on the land, a guard for each
   *  village, all under their own caps. */
  spawns(isNight: boolean, hostile: number): void {
    const p = this.h.player!, w = this.h.world;
    let fish = 0, sea = 0, land = 0, air = 0, guards = 0, villagers = 0, drowned = 0;
    for (const e of this.h.mobList) {
      const k = e.kind as string;
      if (SCHOOL_KINDS.has(k)) fish++; else if (WATER_KINDS.has(k)) sea++; else if (AIR_KINDS.has(k)) air++;
      else if (k === 'stone_guardian') guards++; else if (k === 'villager') villagers++; else if (k === 'drowned') drowned++;
      else if (k in NEW_STATS && !NEW_STATS[k as NewKind].hostile && !e.tamed) land++;
    }
    const S = this.scale;
    for (let i = 0; i < 3 && (fish < 15 * S || sea < 6 * S); i++) {
      const n = this.waterSpawn(isNight, fish < 15 * S, sea < 6 * S, hostile < 10 && drowned < 3 && p.mode === 'survival');
      if (n > 0) fish += n; else sea -= n;
    }
    if (land < 9 * S && random() < 0.45) this.landSpawn(isNight, air < 5 * S);
    this.web.stock(isNight, land, 9 * S);
    // a stone guardian keeps watch over any peopled village
    const vs = w.generator.villageSpawns;
    if (villagers >= 3 && guards === 0 && vs.length) {
      const s = vs[floor(random() * vs.length)];
      if (hypot(s.x - p.pos.x, s.z - p.pos.z) < 44) {
        const gx = floor(s.x + (random() - 0.5) * 16), gz = floor(s.z + (random() - 0.5) * 16), gy = this.roost(gx, gz);
        if (gy > 0 && abs(gy - s.y) < 6 && w.isSolidAt(gx, gy - 1, gz) && this.airy(gx, gy, gz, 3) && !this.leafy(gx, gy - 1, gz)) this.h.spawnMob('stone_guardian' as MobKind, gx + 0.5, gy, gz + 0.5);
      }
    }
  }
  private airy(x: number, y: number, z: number, n: number): boolean {
    for (let i = 0; i < n; i++) { const id = this.h.world.getBlock(x, y + i, z); if (id !== B.AIR && (this.h.world.isSolidAt(x, y + i, z) || id === B.WATER || id === B.LAVA)) return false; }
    return true;
  }
  private leafy(x: number, y: number, z: number): boolean {
    const id = this.h.world.getBlock(x, y, z);
    return !hasDef(id) || /leaves|log|plank|stairs|slab|glass|wool|brick|magma|cactus|fence/.test(def(id).name);
  }
  private pick(list: Herd[]): Herd | null {
    let r = random() * list.reduce((s, h) => s + h[1], 0);
    for (const h of list) { r -= h[1]; if (r <= 0) return h[1] > 0 ? h : null; }
    return null;
  }
  private column(minR: number, maxR: number): [number, number] {
    const p = this.h.player!, a = random() * PI * 2, r = minR + random() * (maxR - minR);
    return [floor(p.pos.x + cos(a) * r), floor(p.pos.z + sin(a) * r)];
  }

  /** One try at stocking a patch of water. Returns how many came: shoaling
   *  fish as a positive number, the rest negative. */
  private waterSpawn(isNight: boolean, fishOk: boolean, seaOk: boolean, foeOk: boolean): number {
    const w = this.h.world, [wx, wz] = this.column(12, 36);
    const c = w.getChunk(floor(wx / 16), floor(wz / 16));
    if (!c || !c.ready) return 0;
    let top = c.heightmap[(wz & 15) * 16 + (wx & 15)] - 1;
    if (!this.watery(wx, top, wz)) { top = SEA_LEVEL - 1; if (!this.watery(wx, top, wz)) return 0; }
    let depth = 0;
    while (depth < 40 && this.watery(wx, top - depth, wz)) depth++;
    const label = w.generator.biomeLabel(wx, wz), temp = w.generator.temperatureAt(wx, wz);
    if (foeOk && depth >= 3 && (isNight || top - depth < SEA_LEVEL - 14) && random() < 0.12) { this.h.spawnMob('drowned' as MobKind, wx + 0.5, top - depth + 1, wz + 0.5); return 0; }
    const h = this.pick(waterHerds(label, depth, temp, isNight));
    if (!h) return 0;
    const [kind, , lo, hi] = h, school = SCHOOL_KINDS.has(kind);
    if (kind !== 'duck' && (school ? !fishOk : !seaOk)) return 0;
    if (kind === 'duck' && this.count('duck') >= 5) return 0;
    if (kind === 'dolphin' && depth < 5) return 0;
    const n = lo + floor(random() * (hi - lo + 1)), coat = biomeCoat(kind, label, temp), shared = school ? floor(random() * 8) : -1;
    const [dlo, dhi] = DEPTH[kind] ?? [0, 0];
    const base = kind === 'duck' ? top + 0.8 : top - min(depth - 1, dlo + floor(random() * max(1, min(dhi, depth - 1) - dlo + 1)));
    let put = 0;
    for (let i = 0; i < n; i++) {
      const gx = wx + (i ? (random() - 0.5) * 5 : 0.5), gz = wz + (i ? (random() - 0.5) * 5 : 0.5), gy = base + (kind === 'duck' ? 0 : (random() - 0.5) * 1.6);
      if (kind !== 'duck' && (!this.watery(gx, gy, gz) || !this.watery(gx, gy + 0.9, gz))) continue;
      if (kind === 'duck' && !this.watery(gx, top, gz)) continue;
      put++;
      this.h.spawnMob(kind as MobKind, gx, gy, gz, coat ?? (kind === 'tropical_fish' ? (random() < 0.85 ? shared : undefined) : undefined));
    }    return school ? put : -put;
  }
  private count(kind: string): number { let n = 0; for (const e of this.h.mobList) if (e.kind === kind) n++; return n; }

  private landSpawn(isNight: boolean, airOk: boolean): void {
    const w = this.h.world, [wx, wz] = this.column(14, 38);
    const y = this.roost(wx, wz);
    if (y < 5 || y >= 160) return;
    const label = w.generator.biomeLabel(wx, wz), temp = w.generator.temperatureAt(wx, wz);
    const h = this.pick(LAND_TABLE[label] ?? LAND_TABLE.forest);
    if (!h) return;
    const [kind, , lo, hi] = h, flies = AIR_KINDS.has(kind);
    if (isNight && !NOCTURNAL.has(kind)) return;
    if (flies && !airOk) return;
    if (this.count(kind) >= (kind === 'bee' ? 4 : 7)) return;
    const n = lo + floor(random() * (hi - lo + 1)), coat = biomeCoat(kind, label, temp);
    for (let i = 0; i < n; i++) {
      const gx = wx + (i ? floor((random() - 0.5) * 7) : 0), gz = wz + (i ? floor((random() - 0.5) * 7) : 0);
      const gy = i ? this.roost(gx, gz) : y;
      if (gy < 0 || abs(gy - y) > 3 || !w.isSolidAt(gx, gy - 1, gz) || !this.airy(gx, gy, gz, NEW_STATS[kind].box.h > 1.9 ? 3 : 2)) continue;
      if (!flies && this.leafy(gx, gy - 1, gz)) continue;
      if (i > 0 && !flies && random() < 0.18) this.h.spawnBaby(kind as MobKind, gx + 0.5, gy, gz + 0.5);
      else this.h.spawnMob(kind as MobKind, gx + 0.5, gy + (kind === 'bee' ? 1.4 : 0), gz + 0.5, coat ?? undefined);
    }
  }

  /** A few of one kind from beyond, on open ground (a fox or a rabbit missing from the web). */
  bring(kind: 'rabbit' | 'fox' | 'deer', n: number): void {
    const w = this.h.world, p = this.h.player!;
    let [wx, wz] = this.column(17, 32);
    // rabbits and deer like each other's company
    const friend = kind === 'rabbit' ? 'deer' : kind === 'deer' ? 'rabbit' : '';
    for (const o of this.h.mobList) if (o.kind === friend && !o.tamed && hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 36) {
      const a = random() * PI * 2, x = floor(o.pos.x + cos(a) * 9), z = floor(o.pos.z + sin(a) * 9);
      if (hypot(x - p.pos.x, z - p.pos.z) > 18) { wx = x; wz = z; break; }
    }
    const y = this.roost(wx, wz);
    if (y < 5 || y >= 160 || w.anyTorchNear(wx, y, wz, 9)) return;
    const label = w.generator.biomeLabel(wx, wz);
    for (let i = 0; i < n; i++) {
      const gx = wx + (i ? floor((random() - 0.5) * 6) : 0), gz = wz + (i ? floor((random() - 0.5) * 6) : 0), gy = i ? this.roost(gx, gz) : y;
      if (gy < 0 || abs(gy - y) > 3 || !w.isSolidAt(gx, gy - 1, gz) || !this.airy(gx, gy, gz, 2) || this.leafy(gx, gy - 1, gz)) continue;
      const coat = kind === 'rabbit' ? (isSnowy(label) ? 1 : [0, 0, 4, 3][floor(random() * 4)]) : biomeCoat(kind, label, 0.5);
      this.h.spawnMob(kind as MobKind, gx + 0.5, gy, gz + 0.5, coat ?? undefined);
    }
  }

  wades(kind: string): boolean { return WADERS.has(kind); }
  herds(kind: string): boolean { return HERDERS.has(kind); }
}

function h_lured(h: Host, e: Entity, p: PlayerLike): boolean { return h.isLureFood(e.kind as MobKind, p.heldId()); }
