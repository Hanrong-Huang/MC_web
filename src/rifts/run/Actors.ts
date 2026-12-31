// The creatures of the rifts. They are not the main world's mobs: they live
// only while a run does, can stand on any face, and are made to be fought
// several at a time. What a kind does is up to its Kind (one file per rift);
// here is the body they share: falling, walking, being hit, thrown and beaten.

import * as THREE from 'three';
import { bake, EXPOSURE, instantiate, Kit, type Joints, type Template } from '../../engine/mobs/rig';
import type { Model, ModelMeta } from '../../engine/mobs/parts';
import { settled, type EntBox, type Vec3 } from '../../engine/Physics';
import { easeOut, turnTo } from '../../engine/ease';
import { buildOrbRig, disposeOrb } from '../../engine/CatcherOrb';
import type { Manner } from './Manner';
import { moveBody } from '../gravity';
import { CLOAK } from '../../gear/data';
import type { Run } from './Run';
import type { Tie } from '../together/Party';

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
  /** too large to be one body: you can go in under it and between its parts */
  open?: boolean;
  /** how much it takes to throw it off balance (a light blow 1, a heavy one 2.5,
   *  a charged one 4). Default: 9 for the big ones, none for small ones and bosses */
  poise?: number;
  /** thrown off balance: put away what it was doing */
  reels?(a: Actor, run: Run): void;
  /** what a blow meets, to the ear (default: Level.made) */
  made?: 'wood' | 'tile' | 'metal' | 'soft';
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
  /** where the thing that hits was a moment before, if it isn't the player (an arrow) */
  at?: { x: number; y: number; z: number };
  /** a slam, a third swing: staggers what a light blow doesn't */
  heavy: boolean;
  /** the blow is felt this long: only by the one it lands on */
  stop?: number;
  /** a charged blow or a counter: no shield keeps it out */
  breaks?: boolean;
  from: 'swing' | 'slam' | 'arrow' | 'world';
}

/** (by what makes the model: two rifts may each have a creature of the same name,
 *  and a level may add a kind of its own with more health) */
const templates = new Map<Model, { t: Template; meta: ModelMeta }>();
function template(k: Kind): { t: Template; meta: ModelMeta } {
  let c = templates.get(k.model);
  if (!c) {
    const kit = new Kit(), meta = k.model(kit, 0);
    templates.set(k.model, c = { t: bake(kit, !!meta.angry), meta });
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
  /** struck: stands dead still for a blink before it flies (real seconds) */
  held = 0;
  /** how near it is to losing its balance (0..1), and for how long it has lost it */
  shaken = 0;
  reeling = 0;
  /** seconds since it was last hit */
  sore = 99;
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
  /** friends in the same rift know this one too (together/Party.ts) */
  net: Tie | null = null;
  /** it has noticed the player */
  awake = false;
  walked = 0;
  /** 1 just hit, fading */
  /** the last blow hardly got through (its guard says so): no bright hit for that */
  dull = false;
  flash = 0;
  /** how things look where it lives (set when it is let loose there) */
  manner: Manner | null = null;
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

  /** `real`: seconds on the player's clock, however slowly this one's runs. */
  update(run: Run, dt: number, real = dt): void {
    if (this.held > 0 && !this.dead) {
      this.held -= real; this.flash = Math.max(this.flash, 0.6);
      this.place(real);
      this.group.position.x += Math.sin(this.held * 190) * 0.05; this.group.position.z += Math.cos(this.held * 170) * 0.05;
      return;
    }
    if (!this.dead && this.still > 0) { this.still -= real; this.flash = Math.max(0, this.flash - dt * 6); this.vel.x = this.vel.z = 0; this.place(0); return; }
    if (!this.dead && this.slow > 0) { this.slow -= real; dt *= CLOAK.pace; }
    // (cold: everything it does goes slower)
    if (this.n.chill > 0) { this.n.chill -= real; dt *= this.kind.weight >= 1 ? 0.8 : 0.45; }
    this.age += dt; this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.heat = Math.max(0, this.heat - dt * 5);
    if (this.dead) { this.gone += dt; this.place(); this.pose(dt); return; }
    this.rest = Math.max(0, this.rest - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.sore += real;
    if (this.reeling > 0) { this.reeling = Math.max(0, this.reeling - dt); this.stars(real); } else if (this.sore > 2.5) this.shaken = Math.max(0, this.shaken - real * 0.25);
    this.go.x = this.go.y = this.go.z = 0;
    if (this.stun <= 0) this.kind.think(this, run, dt);
    const fly = !!this.kind.flies, v = this.vel;
    const grip = this.stun > 0 ? (this.onGround ? 5 : 0.6) : fly ? 4 : this.onGround ? 12 : 2.5;
    const k = 1 - Math.exp(-grip * dt);
    v.x += (this.go.x - v.x) * k;
    v.z += (this.go.z - v.z) * k;
    if (fly) v.y += (this.go.y * this.up - v.y) * k;
    else { v.y = Math.max(-40, v.y - GRAVITY * dt); if (this.onGround) v.y = settled(v.y, dt); }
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

  /** Off balance: little lights go round its head. */
  private stars(dt: number): void {
    if (Math.random() > dt * 26) return;
    const u = performance.now() * 0.006 + Math.random() * 0.5, r = this.kind.box.w * 0.55 + 0.1, y = this.up > 0 ? this.pos.y + this.kind.box.h + 0.25 : this.pos.y - 0.25;
    this.manner?.dizzy(this.pos.x + Math.cos(u) * r, y, this.pos.z + Math.sin(u) * r);
  }

  /** Somewhere else, seen to be so: a puff here, and it pops up over there. */
  blink(x: number, y: number, z: number): void {
    this.manner?.blink(this.pos.x, this.pos.y, this.pos.z);
    this.pos.x = x; this.pos.y = y; this.pos.z = z; this.vel.x = this.vel.y = this.vel.z = 0; this.age = 0;
    this.manner?.blink(x, y, z);
  }

  /** Turn over onto the other face. */
  turn(): void { this.up = this.up > 0 ? -1 : 1; this.vel.y = Math.min(3, -this.vel.y); this.onGround = false; }

  /** Put somewhere by the level (time runs back in it): the model goes along. */
  sync(dt: number): void { this.place(dt); this.pose(dt); }

  private place(dt = 1): void {
    const g = this.group, want = this.up > 0 ? 0 : Math.PI;
    this.tilt += (want - this.tilt) * (1 - Math.exp(-12 * dt));
    const k = (1 - Math.cos(this.tilt)) / 2;
    g.position.set(this.pos.x, this.pos.y + this.kind.box.h * k, this.pos.z);
    g.rotation.set(this.spin, this.yaw, this.tilt);
    const dark = this.manner?.dark, e = dark ? 0 : this.flash, h = this.heat, c = EXPOSURE * (dark ? 1.2 - 1.05 * Math.min(1, this.flash) : 1.2 + e * 1.3);
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i];
      m.color.setRGB(c + h * 1.2, c + h * 0.12, c * (1 - h * 0.5));
      if (this.n.chill > 0) { m.color.r *= 0.72; m.color.g *= 1.02; m.color.b *= 1.4; }
      if (this.dye) { m.color.r *= this.dye[0]; m.color.g *= this.dye[1]; m.color.b *= this.dye[2]; }
      // (paint that shines keeps its own colour, only brighter)
      if (m.emissiveMap) m.emissive.copy(this.glow[i]).multiplyScalar(1.6 + e + h * 1.4); else m.emissive.copy(this.glow[i]).lerp(WHITE, e * 0.45);
    }
  }

  private pose(dt: number): void {
    this.kind.pose(this, dt);
    if (this.age < GROW) this.group.scale.setScalar((this.kind.scale ?? 1) * Math.max(0.05, easeOut(this.age / GROW)));
    else if (this.age - dt < GROW) this.group.scale.setScalar(this.kind.scale ?? 1);
    if (this.dead) { const s = (this.kind.scale ?? 1) * Math.max(0.01, 1 - this.gone * 4); this.group.scale.set(s * (1 + this.gone * 2), s, s * (1 + this.gone * 2)); }
  }

  /** how much of it is to be seen: 1 all, near 0 only a shade */
  see(k: number): void { for (const m of this.mats) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true; m.userData.cut = m.alphaTest; } m.opacity = k; if (m.userData.cut) m.alphaTest = m.userData.cut * k; } }

  dispose(): void { for (const m of this.mats) m.dispose(); }
}
/** what a kind calls it when it rushes or drops: then it goes through you, not against you */
const RUSHES = new Set(['rush', 'charge', 'dash', 'roll', 'leap', 'dive', 'drop']);
const WHITE = new THREE.Color(1, 1, 1), V: Vec3 = { x: 0, y: 0, z: 0 }, D: Vec3 = { x: 0, y: 0, z: 0 };
/** seconds in which a creature pops up out of nothing */
const GROW = 0.3;

/** All of them, and the hits between them and the player. */
export class Actors {
  readonly list: Actor[] = [];
  constructor(private run: Run) {}

  /** `y` is where the soles go, on either face. */
  add(kind: Kind, x: number, y: number, z: number, up: 1 | -1 = 1, yaw = 0): Actor {
    const a = new Actor(kind, x, y, z, up, yaw);
    a.manner = this.run.level.manner;
    this.list.push(a);
    this.run.scene.add(a.group);
    kind.start?.(a, this.run);
    return a;
  }

  private extras: { g: THREE.Object3D; mats: THREE.Material[]; end?: () => void }[] = [];
  private shown = 0;
  /** Everybody in front of the lens for a few frames behind the curtain, so that
   *  neither model nor shader is made in the middle of a fight. */
  rehearse(kinds: Kind[]): void {
    const p = this.run.player.pos;
    for (const k of kinds) {
      const c = template(k), b = instantiate(c.t, c.meta.jelly);
      b.group.position.set(p.x, p.y, p.z); b.group.traverse((o) => { o.frustumCulled = false; });
      this.run.scene.add(b.group); this.extras.push({ g: b.group, mats: b.mats });
    }
    // (and the orb a boss is sealed with)
    const orb = buildOrbRig(0.17, 0xffe9b0).root;
    orb.position.set(p.x, p.y, p.z); orb.traverse((o) => { o.frustumCulled = false; });
    this.run.scene.add(orb); this.extras.push({ g: orb, mats: [], end: () => disposeOrb(orb) });
    this.shown = 5;
  }
  private dismiss(): void { for (const x of this.extras) { this.run.scene.remove(x.g); if (x.end) x.end(); else for (const m of x.mats) m.dispose(); } this.extras.length = 0; }

  /** alive, of one kind or all */
  count(id?: string): number { let n = 0; for (const a of this.list) if (!a.dead && (!id || a.kind.id === id)) n++; return n; }

  hit(a: Actor, h: Hit): boolean {
    if (a.dead) return false;
    const run = this.run, far = run.party?.blow(a, h);
    if (far !== undefined) return far;
    let dmg = a.kind.guard ? a.kind.guard(a, h.dmg, h) : h.dmg;
    if (dmg <= 0 && h.breaks && a.kind.weight < 0.8 && !a.kind.open) { // the shield goes, and the balance with it
      a.kind.guard!(a, h.dmg, { ...h, from: 'slam' });
      dmg = h.dmg * 0.6; a.shaken = 1; run.sfx('break', { x: a.pos.x, y: a.my, z: a.pos.z });
    }
    if (dmg <= 0) { a.sore = 0; return false; }
    if (a.reeling > 0) dmg *= h.breaks ? 2.2 : 1.5;
    const need = a.kind.poise ?? (a.kind.open || a.maxHp >= 120 || a.maxHp < 30 ? 0 : 9);
    if (need > 0 && a.reeling <= 0) a.shaken = Math.min(1, a.shaken + (h.breaks ? 4 : h.heavy ? 2.5 : 1) / need);
    a.sore = 0;
    run.party?.hurt(a, dmg);
    a.hp -= dmg; a.flash = a.dull ? 0.12 : 1; a.awake = true;
    const dx = a.pos.x - h.x, dz = a.pos.z - h.z, l = Math.hypot(dx, dz) || 1, w = 1 - a.kind.weight * 0.85;
    a.vel.x += dx / l * h.push * w; a.vel.z += dz / l * h.push * w;
    if (h.lift > 0) { a.vel.y = Math.max(a.vel.y, h.lift * w); if (w > 0.4) a.onGround = false; }
    if (!a.dull) a.held = Math.max(a.held, h.stop ?? 0);
    if (h.heavy) a.stun = Math.max(a.stun, 0.55 * w + 0.15); else if (a.kind.weight < 0.5) a.stun = Math.max(a.stun, 0.16);
    if (a.shaken >= 1 && a.reeling <= 0) {
      a.shaken = 0; a.reeling = a.stun = Math.max(a.stun, 1.9); a.heat = 0; a.kind.reels?.(a, run);
      run.sfx('break', { x: a.pos.x, y: a.my, z: a.pos.z }); run.shake(0.2, 0.12);
    }
    const beat = a.hp <= 0;
    if (!run.party?.quietly) {
      run.great.struck(a, h, dmg);
      run.host.entities.onPlayerHit?.({ x: a.pos.x, y: a.pos.y + (a.up > 0 ? 0 : a.kind.box.h - 1), z: a.pos.z }, Math.round(dmg), h.heavy, false);
    }
    if (beat) this.beat(a); else a.kind.hurt?.(a, run);
    return true;
  }

  private beat(a: Actor): void {
    a.dead = true; a.hp = 0;
    this.run.level.manner.gone(a);
    this.run.beaten(a);
    a.kind.beaten?.(a, this.run);
  }

  /** It went over the edge and is gone: as good as beaten. */
  lost(a: Actor): void { if (!a.dead) { this.run.party?.gone(a); this.beat(a); } }

  /** Let go of one that nobody sees any more. */
  away(a: Actor): void { const i = this.list.indexOf(a); if (i < 0) return; this.list.splice(i, 1); this.run.scene.remove(a.group); a.dispose(); }

  update(dt: number, real = dt): void {
    const run = this.run, l = this.list;
    for (let i = 0; i < l.length; i++) if (!run.party?.follow(l[i], real)) l[i].update(run, dt, real);
    // they keep off one another as they go (`apart` sees to what still touches)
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
    }
    this.arrows();
    for (let i = l.length - 1; i >= 0; i--) if (l[i].dead && l[i].gone > 0.25) { run.scene.remove(l[i].group); l[i].dispose(); l.splice(i, 1); }
  }

  /** Bodies are solid: whoever stands in another gives way by their weight, on
   *  the player's clock (the creatures' own may be standing still), and never
   *  into a wall. Someone who rushes goes through. */
  apart(dt: number): void {
    if (this.extras.length && --this.shown <= 0) this.dismiss();
    const run = this.run, l = this.list, p = run.player;
    if (dt <= 0) return;
    for (let i = 0; i < l.length; i++) {
      const a = l[i], ab = a.kind.box;
      if (a.dead || a.age < 0.2) continue;
      for (let j = i + 1; j < l.length; j++) {
        const b = l[j], bb = b.kind.box;
        if (b.dead || a.kind.open || b.kind.open || Math.min(a.pos.y + ab.h, b.pos.y + bb.h) - Math.max(a.pos.y, b.pos.y) < 0.2) continue;
        const r = (ab.w + bb.w) / 2; let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d < 0.01) { this.aside(D); dx = D.x; dz = D.z; d = 1; }
        const wa = 1.02 - a.kind.weight, wb = 1.02 - b.kind.weight, s = Math.min(r - (d === 1 && r < 1 ? 0 : d), 5 * dt) / (wa + wb) / d;
        this.shove(a, -dx * s * wa, -dz * s * wa, dt); this.shove(b, dx * s * wb, dz * s * wb, dt);
      }
      if (p.dead || p.flying || a.kind.open || RUSHES.has(a.state) || run.view.moving || run.combat.darting || run.level.passes(a)) continue;
      const over = Math.min(a.pos.y + ab.h, p.pos.y + p.box.h) - Math.max(a.pos.y, p.pos.y);
      if (over < Math.min(0.35, ab.h * 0.4)) continue;
      const r = (ab.w + p.box.w) / 2 + 0.02; let dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 0.02) { this.aside(D); dx = D.x * 0.02; dz = D.z * 0.02; d = 0.02; }
      dx /= d; dz /= d;
      // (a small one is pushed along; against a big one you stop)
      const mine = Math.max(0.12, Math.min(0.95, a.kind.weight * 1.05)), s = Math.min(r - d, 11 * dt);
      const ax = a.pos.x, az = a.pos.z;
      this.shove(a, dx * s * (1 - mine), dz * s * (1 - mine), dt);
      // (what a wall wouldn't let it do is left to you)
      const back = Math.max(s * mine, s - ((a.pos.x - ax) * dx + (a.pos.z - az) * dz)), stop = s > 1e-6 ? back / s : mine;
      V.x = -dx * back / dt; V.y = 0; V.z = -dz * back / dt;
      moveBody(run.world, p.up, p.pos, V, dt, p.box, false);
      const into = p.vel.x * dx + p.vel.z * dz;
      if (into > 0) { p.vel.x -= dx * into * stop; p.vel.z -= dz * into * stop; }
    }
  }
  private shove(a: Actor, x: number, z: number, dt: number): void {
    V.x = x / dt; V.y = 0; V.z = z / dt;
    const ox = a.pos.x, oz = a.pos.z;
    moveBody(this.run.world, a.up, a.pos, V, dt, a.kind.box, false);
    a.group.position.x += a.pos.x - ox; a.group.position.z += a.pos.z - oz; // (seen in this frame, also while its own time stands)
  }
  /** which way two in one spot part: along the picture, away from where the player looks */
  private aside(o: Vec3): void { const y = this.run.view.away ? this.run.view.heading : this.run.player.yaw; o.x = -Math.sin(y); o.z = -Math.cos(y); }

  /** where each arrow was in the frame before */
  private flown = new WeakMap<object, { x: number; y: number; z: number; stuck: boolean }>();
  /** The player's arrows are the main world's: look whom they passed through
   *  since the last frame, all the way (also one that then hit the wall behind). */
  private arrows(): void {
    const p = this.run.player;
    for (const e of this.run.host.entities.entities) {
      if (e.kind !== 'arrow' || e.dead || e.owner !== 'player') continue;
      const was = this.flown.get(e) ?? { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, stuck: false }, { x, y, z } = e.pos, stuck = e.stuckT >= 0;
      this.flown.set(e, { x, y, z, stuck });
      if (was.stuck) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(x - was.x, y - was.y, z - was.z) / 0.4));
      let hit: Actor | undefined;
      for (let k = 1; k <= n && !hit; k++) {
        const X = was.x + (x - was.x) * k / n, Y = was.y + (y - was.y) * k / n, Z = was.z + (z - was.z) * k / n;
        hit = this.list.find((a) => { const w = a.kind.box.w / 2 + 0.2; return !a.dead && Math.abs(X - a.pos.x) < w && Math.abs(Z - a.pos.z) < w && Y > a.pos.y - 0.2 && Y < a.pos.y + a.kind.box.h + 0.2; });
      }
      if (!hit) continue;
      this.hit(hit, { dmg: Math.max(2, e.dmg), x: hit.pos.x - e.vel.x, z: hit.pos.z - e.vel.z, push: 3, lift: 0, heavy: false, from: 'arrow', at: { x: was.x, y: was.y, z: was.z } });
      e.dead = true;
    }
  }

  clear(): void { this.dismiss(); for (const a of this.list) { this.run.scene.remove(a.group); a.dispose(); } this.list.length = 0; }
}
