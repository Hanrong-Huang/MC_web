// The creatures of the rifts. They are not the main world's mobs: they live
// only while a run does, can stand on any face, and are made to be fought
// several at a time. What a kind does is up to its Kind (one file per rift);
// here is the body they share: falling, walking, being hit, thrown and beaten.

import * as THREE from 'three';
import { bake, EXPOSURE, instantiate, Kit, type Joints, type Template } from '../../engine/mobs/rig';
import type { Model, ModelMeta } from '../../engine/mobs/parts';
import type { EntBox, Vec3 } from '../../engine/Physics';
import { easeOut, turnTo } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { moveBody } from '../gravity';
import { CLOAK } from '../../gear/data';
import type { Run } from './Run';

const GRAVITY = 32;

export interface Kind {
  id: string;
  hp: number;
  box: EntBox;
  /** 0 light: flies far when thrown. 1 heavy: hardly moves */
  weight: number;
  /** blocks per second at a run */
  speed: number;
  /** turns no faster than this (radians per second; default: as it likes) */
  turn?: number;
  model: Model;
  /** size of the model (default 1) */
  scale?: number;
  /** floats: no gravity, moves in all three directions */
  flies?: boolean;
  /** colour of the burst when it is beaten (0xrrggbb) */
  burst: number;
  start?(a: Actor, run: Run): void;
  /** once a frame while it can act: set `a.go`, start attacks, change `a.up` */
  think(a: Actor, run: Run, dt: number): void;
  /** pose the joints */
  pose(a: Actor, dt: number): void;
  /** about to take `dmg`: the damage it really takes (0 = turned aside) */
  guard?(a: Actor, dmg: number, hit: Hit): number;
  hurt?(a: Actor, run: Run): void;
  beaten?(a: Actor, run: Run): void;
}

/** A blow on its way to an actor. */
export interface Hit {
  dmg: number;
  /** where it comes from and how hard it pushes away and up (away from the feet) */
  x: number; z: number; push: number; lift: number;
  /** a slam, a third swing: staggers what a light blow doesn't */
  heavy: boolean;
  from: 'swing' | 'slam' | 'arrow' | 'world';
}

const templates = new Map<string, { t: Template; meta: ModelMeta }>();
function template(k: Kind): { t: Template; meta: ModelMeta } {
  let c = templates.get(k.id);
  if (!c) {
    const kit = new Kit(), meta = k.model(kit, 0);
    templates.set(k.id, c = { t: bake(kit, !!meta.angry), meta });
  }
  return c;
}

export class Actor {
  pos: Vec3;
  vel: Vec3 = { x: 0, y: 0, z: 0 };
  up: 1 | -1;
  yaw: number;
  hp: number;
  maxHp: number;
  onGround = false;
  dead = false;
  /** seconds alive, and since it was beaten */
  age = 0;
  gone = 0;
  /** where it wants to walk (blocks/s, world axes; y only for flyers) */
  go: Vec3 = { x: 0, y: 0, z: 0 };
  /** look this way (NaN: the way it walks) */
  face = NaN;
  /** can't act for this long (thrown, staggered) */
  stun = 0;
  /** seconds it stands stock-still, or goes slowly (src/gear) */
  still = 0; slow = 0;
  /** what it is doing and for how long: the kind's own */
  state = 'idle';
  t = 0;
  /** seconds until it may attack again */
  rest = 0;
  /** numbers the kind keeps */
  n: Record<string, number> = {};
  home: Vec3;
  /** where its soles started: far below that it has fallen off its face */
  readonly floor: number;
  /** it has noticed the player */
  awake = false;
  walked = 0;
  /** 1 just hit, fading */
  flash = 0;
  /** glows warm while it gets ready to strike (0..1, set by the kind; fades by itself) */
  heat = 0;
  /** a tint over its own colours (null: none) */
  dye: [number, number, number] | null = null;
  readonly group: THREE.Group;
  readonly joints: Joints;
  readonly meta: ModelMeta;
  private mats: THREE.MeshLambertMaterial[];
  private glow: THREE.Color[];
  private spin = 0;
  private tilt: number;

  constructor(readonly kind: Kind, x: number, y: number, z: number, up: 1 | -1, yaw = 0) {
    this.pos = { x, y: up > 0 ? y : y - kind.box.h, z };
    this.home = { ...this.pos }; this.floor = y;
    this.up = up; this.yaw = yaw; this.hp = this.maxHp = kind.hp;
    const c = template(kind), b = instantiate(c.t, c.meta.jelly);
    this.group = b.group; this.joints = b.joints; this.meta = c.meta; this.mats = b.mats;
    this.glow = b.mats.map((m) => m.emissive.clone());
    this.group.scale.setScalar(kind.scale ?? 1);
    this.group.rotation.order = 'YXZ';
    this.tilt = up > 0 ? 0 : Math.PI;
    this.place();
  }

  /** the middle of the body */
  get my(): number { return this.pos.y + this.kind.box.h / 2; }
  /** height of the soles */
  get soles(): number { return this.up > 0 ? this.pos.y : this.pos.y + this.kind.box.h; }
  enter(state: string): void { this.state = state; this.t = 0; }

  update(run: Run, dt: number): void {
    if (!this.dead && this.still > 0) { this.still -= dt; this.flash = Math.max(0, this.flash - dt * 6); this.vel.x = this.vel.z = 0; this.place(0); return; }
    if (!this.dead && this.slow > 0) { this.slow -= dt; dt *= CLOAK.pace; }
    this.age += dt; this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.heat = Math.max(0, this.heat - dt * 5);
    if (this.dead) { this.gone += dt; this.place(); this.pose(dt); return; }
    this.rest = Math.max(0, this.rest - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.go.x = this.go.y = this.go.z = 0;
    if (this.stun <= 0) this.kind.think(this, run, dt);
    const fly = !!this.kind.flies, v = this.vel;
    const grip = this.stun > 0 ? (this.onGround ? 5 : 0.6) : fly ? 4 : this.onGround ? 12 : 2.5;
    const k = 1 - Math.exp(-grip * dt);
    v.x += (this.go.x - v.x) * k;
    v.z += (this.go.z - v.z) * k;
    if (fly) v.y += (this.go.y * this.up - v.y) * k;
    else v.y = Math.max(-40, v.y - GRAVITY * dt);
    const r = moveBody(run.world, this.up, this.pos, v, dt, this.kind.box, this.onGround);
    this.onGround = r.onGround;
    run.view.hold(this.pos, v, dt);
    if (r.hitX || r.hitZ) this.n.wall = 0.2; else this.n.wall = Math.max(0, (this.n.wall ?? 0) - dt);
    const s = Math.hypot(v.x, v.z);
    if (this.onGround) this.walked += s * dt;
    if (this.stun <= 0) {
      const want = Number.isNaN(this.face) ? (s > 0.4 ? Math.atan2(-v.x, -v.z) : this.yaw) : this.face;
      const by = turnTo(this.yaw, want) * (1 - Math.exp(-9 * dt)), max = (this.kind.turn ?? 99) * dt;
      this.yaw += Math.max(-max, Math.min(max, by));
    }
    if ((this.floor - this.soles) * this.up > 12) run.actors.lost(this);
    this.place(dt);
    this.pose(dt);
  }

  /** Turn over onto the other face. */
  turn(): void { this.up = this.up > 0 ? -1 : 1; this.vel.y = Math.min(3, -this.vel.y); this.onGround = false; }

  private place(dt = 1): void {
    const g = this.group, want = this.up > 0 ? 0 : Math.PI;
    this.tilt += (want - this.tilt) * (1 - Math.exp(-12 * dt));
    const k = (1 - Math.cos(this.tilt)) / 2;
    g.position.set(this.pos.x, this.pos.y + this.kind.box.h * k, this.pos.z);
    g.rotation.set(this.spin, this.yaw, this.tilt);
    const e = this.flash, h = this.heat, c = EXPOSURE * (1.2 + e * 2.2);
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i];
      m.color.setRGB(c + h * 1.2, c + h * 0.12, c * (1 - h * 0.5));
      if (this.dye) { m.color.r *= this.dye[0]; m.color.g *= this.dye[1]; m.color.b *= this.dye[2]; }
      // (paint that shines keeps its own colour, only brighter)
      if (m.emissiveMap) m.emissive.copy(this.glow[i]).multiplyScalar(1.6 + e + h * 1.4); else m.emissive.copy(this.glow[i]).lerp(WHITE, e * 0.85);
    }
  }

  private pose(dt: number): void {
    this.kind.pose(this, dt);
    if (this.age < GROW) this.group.scale.setScalar((this.kind.scale ?? 1) * Math.max(0.05, easeOut(this.age / GROW)));
    else if (this.age - dt < GROW) this.group.scale.setScalar(this.kind.scale ?? 1);
    if (this.dead) { const s = (this.kind.scale ?? 1) * Math.max(0.01, 1 - this.gone * 4); this.group.scale.set(s * (1 + this.gone * 2), s, s * (1 + this.gone * 2)); }
  }

  dispose(): void { for (const m of this.mats) m.dispose(); }
}
const WHITE = new THREE.Color(1, 1, 1);
/** seconds in which a creature pops up out of nothing */
const GROW = 0.3;

/** All of them, and the hits between them and the player. */
export class Actors {
  readonly list: Actor[] = [];
  constructor(private run: Run) {}

  /** `y` is where the soles go, on either face. */
  add(kind: Kind, x: number, y: number, z: number, up: 1 | -1 = 1, yaw = 0): Actor {
    const a = new Actor(kind, x, y, z, up, yaw);
    this.list.push(a);
    this.run.scene.add(a.group);
    kind.start?.(a, this.run);
    return a;
  }

  /** alive, of one kind or all */
  count(id?: string): number { let n = 0; for (const a of this.list) if (!a.dead && (!id || a.kind.id === id)) n++; return n; }

  hit(a: Actor, h: Hit): boolean {
    if (a.dead) return false;
    const run = this.run, dmg = a.kind.guard ? a.kind.guard(a, h.dmg, h) : h.dmg;
    if (dmg <= 0) return false;
    a.hp -= dmg; a.flash = 1; a.awake = true;
    const dx = a.pos.x - h.x, dz = a.pos.z - h.z, l = Math.hypot(dx, dz) || 1, w = 1 - a.kind.weight * 0.85;
    a.vel.x += dx / l * h.push * w; a.vel.z += dz / l * h.push * w;
    if (h.lift > 0) { a.vel.y = Math.max(a.vel.y, h.lift * w); if (w > 0.4) a.onGround = false; }
    if (h.heavy) a.stun = Math.max(a.stun, 0.55 * w + 0.15); else if (a.kind.weight < 0.5) a.stun = Math.max(a.stun, 0.16);
    const beat = a.hp <= 0;
    run.host.entities.onPlayerHit?.({ x: a.pos.x, y: a.pos.y + (a.up > 0 ? 0 : a.kind.box.h - 1), z: a.pos.z }, Math.round(dmg), h.heavy, false);
    if (beat) this.beat(a); else a.kind.hurt?.(a, run);
    return true;
  }

  private beat(a: Actor): void {
    a.dead = true; a.hp = 0;
    const r = (a.kind.burst >> 16 & 255) / 255, g = (a.kind.burst >> 8 & 255) / 255, b = (a.kind.burst & 255) / 255;
    for (let i = 0, n = particles.amount(22); i < n; i++) {
      const u = Math.random() * 6.28, s = 1.5 + Math.random() * 3.5, y = Math.random() * 2 - 0.4;
      particles.add({ kind: P.PIXEL, x: a.pos.x, y: a.my, z: a.pos.z, vx: Math.cos(u) * s, vy: y * s * a.up, vz: Math.sin(u) * s, life: 0.35 + Math.random() * 0.5,
        size: 0.13, grow: 0.03, r: r * r, g: g * g, b: b * b, a: 1, lit: 1, grav: 9 * a.up, drag: 1, outT: 0.2 });
    }
    particles.poof(a.pos.x, a.pos.y, a.pos.z);
    this.run.beaten(a);
    a.kind.beaten?.(a, this.run);
  }

  /** It went over the edge and is gone: as good as beaten. */
  lost(a: Actor): void { if (!a.dead) this.beat(a); }

  update(dt: number): void {
    const run = this.run, l = this.list;
    for (let i = 0; i < l.length; i++) l[i].update(run, dt);
    // they don't stand inside one another, nor inside the player
    const pl = run.player;
    for (let i = 0; i < l.length; i++) {
      const a = l[i];
      if (a.dead) continue;
      for (let j = i + 1; j < l.length; j++) {
        const b = l[j];
        if (b.dead || Math.abs(a.my - b.my) > (a.kind.box.h + b.kind.box.h) / 2) continue;
        const r = (a.kind.box.w + b.kind.box.w) / 2 + 0.12;
        let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d < 0.01) { dx = 0.01 * Math.cos(i * 2.4); dz = 0.01 * Math.sin(i * 2.4); d = 0.01; }
        // apart at a steady pace; the heavier one gives way less
        dx /= d; dz /= d;
        const want = (r - d) * 9 - ((b.vel.x - a.vel.x) * dx + (b.vel.z - a.vel.z) * dz);
        if (want <= 0) continue;
        const wa = 1.05 - a.kind.weight, wb = 1.05 - b.kind.weight, s = want / (wa + wb);
        a.vel.x -= dx * s * wa; a.vel.z -= dz * s * wa; b.vel.x += dx * s * wb; b.vel.z += dz * s * wb;
      }
      const r = a.kind.box.w / 2 + 0.18 + pl.box.w / 2, dx = a.pos.x - pl.pos.x, dz = a.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < r && d > 0.01 && !pl.dead && a.my > pl.pos.y - a.kind.box.h / 2 && a.my < pl.pos.y + pl.box.h + a.kind.box.h / 2) {
        const want = (r - d) * 9 - (a.vel.x * dx + a.vel.z * dz) / d;
        if (want > 0) { const s = want / d * (1.05 - a.kind.weight * 0.8); a.vel.x += dx * s; a.vel.z += dz * s; }
      }
    }
    this.arrows();
    for (let i = l.length - 1; i >= 0; i--) if (l[i].dead && l[i].gone > 0.25) { run.scene.remove(l[i].group); l[i].dispose(); l.splice(i, 1); }
  }

  /** The player's arrows are the main world's: look whom they pass through. */
  private arrows(): void {
    for (const e of this.run.host.entities.entities) {
      if (e.kind !== 'arrow' || e.dead || e.stuckT >= 0 || e.owner !== 'player') continue;
      const back = Math.min(0.03, e.age), hit = this.list.find((a) => {
        if (a.dead) return false;
        const w = a.kind.box.w / 2 + 0.2;
        for (let k = 0; k < 3; k++) {
          const t = back * k / 2, x = e.pos.x - e.vel.x * t, y = e.pos.y - e.vel.y * t, z = e.pos.z - e.vel.z * t;
          if (Math.abs(x - a.pos.x) < w && Math.abs(z - a.pos.z) < w && y > a.pos.y - 0.2 && y < a.pos.y + a.kind.box.h + 0.2) return true;
        }
        return false;
      });
      if (!hit) continue;
      this.hit(hit, { dmg: Math.max(2, e.dmg), x: hit.pos.x - e.vel.x, z: hit.pos.z - e.vel.z, push: 3, lift: 0, heavy: false, from: 'arrow' });
      e.dead = true;
    }
  }

  clear(): void { for (const a of this.list) { this.run.scene.remove(a.group); a.dispose(); } this.list.length = 0; }
}
