// The Clockwork Cat in its corner. Blades do nothing to it. Stand by a shoebox
// when it leaps and it lands in there head first; shrink, and the warm breath
// from its keyhole takes you in. Inside is a short way to one wheel (works.ts);
// knock that out and it throws you out. Three wheels, and it is quicker each
// time. Then it runs down, the hatch opens, and out rolls who was driving.

import * as THREE from 'three';
import { m } from '../../i18n';
import { clamp01, damp, reducedMotion, smooth, smoother } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bake, instantiate, Kit, type Joints, type Template } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import { WARN_SECS } from '../audio';
import type { Spot } from '../build';
import { shimmer } from '../city/foeLights';
import { SIGN, type Sign } from '../city/signs';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import type { Band } from './band';
import { CatBody } from './cat';
import { KINDS, ring } from './foes';
import { G } from './blocks';
import { BOXES, IN, NEST } from './mapCat';
import type { Props } from './props';
import { FLOOR as F, M, T, type Shape } from './room';
import type { GiantScene } from './scene';
import { thing } from './set';
import type { Size } from './size';
import { Works } from './works';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: Shape['o'], t: number = T.CARD): Shape => ({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });
/** half a shoebox, and how near a leap must pass to end in it */
const HALF = 2.5, CATCH = 3.3;
type Move = 'under' | 'out' | 'prowl' | 'stalk' | 'gather' | 'leap' | 'land' | 'swipe' | 'tail' | 'stuck' | 'free' | 'inside' | 'hurt' | 'wind down' | 'asleep';

/** What was driving it: a ball of dust with eyes. */
const fluffModel: Model = (k) => {
  const D = '#a79db4', L = '#c9c1d2';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 0);
  k.box('body', 0, 2, 0, 13, 11, 12, { base: D, alt: L, rate: 0.35, top: '#d9d2e0', noise: 0.2 }, { f: (f) => { f.eyes('#8f859c', (g) => { g.p('#2a2433', 2, 3, 3, 4).p('#ffffff', 2, 3, 1, 2).p('#2a2433', 8, 3, 3, 4).p('#ffffff', 8, 3, 1, 2); }); f.p('#d99aa6', 1, 7, 2, 1).p('#d99aa6', 10, 7, 2, 1).p('#5a4f66', 6, 7, 1, 1); } });
  k.box('body', 0, 1, 0, 11, 13, 13, { base: D, alt: L, rate: 0.35, noise: 0.2 }, undefined, { rot: [0.5, 0, 0] }).box('body', 0, 1.5, 0.6, 14, 11, 10, { base: D, alt: L, rate: 0.35, noise: 0.2 }, undefined, { rot: [0, 0, 0.6] });
  for (const [x, z, h] of [[-4, 2, 4], [3, 3, 5], [0, -1, 5.5], [5, -2, 3]]) k.box('body', x, 11, z, 1.4, h, 1.4, L, undefined, { rot: [z * 0.1, 0, -x * 0.09], key: 'tuft' });
  k.box('body', 4.6, 12, 2, 4, 4, 1.2, '#b9503c', { a: (f) => f.p('#f0d0b0', 1, 1).p('#f0d0b0', 2, 2) }); // a lost button behind its ear
  for (const x of [-3, 3]) { k.bone(x < 0 ? 'footL' : 'footR', 'root', x, 2, -1); k.box(x < 0 ? 'footL' : 'footR', x, 0, -2, 3.4, 2.4, 5, '#8f859c', undefined, { key: 'foot' }); }
  return { legLen: 0.2 };
};

let fluffT: Template | null = null;

interface Crate { x: number; z: number; mesh: THREE.Mesh; state: 'up' | 'used' | 'flat' | 'coming'; t: number; yaw: number }

export class CatBoss implements RiftBoss {
  readonly name = m('The Clockwork Cat');
  readonly maxHp = 300;
  /** wheels knocked out so far */
  cogs = 0;
  phase = 0;
  spent = false;
  omen = 0;
  again = false;
  readonly size = 2.4;
  readonly pos = { x: NEST.x as number, y: F as number, z: 56 };
  readonly body: CatBody;
  readonly works: Works;
  readonly crates: Crate[] = [];
  state: Move = 'under';
  t = 0;
  /** the way out is open */
  won = false;
  readonly log = { leaps: 0, stuck: 0, ins: 0, hits: 0 };
  private fluff: { group: THREE.Group; joints: Joints; mats: THREE.Material[] };
  private fy = 0; private fvy = 0;
  private wait = 2; private n = 0; private ang = 1.6;
  private from = { x: 0, z: 0 }; private to = { x: 0, z: 0 }; private crate: Crate | null = null;
  private sign: Sign | null = null; private hole: Sign | null = null;
  private busy = false; private twice = false; private helpers = 0;
  private hot = new THREE.Vector3(); private losses = 0;

  constructor(private run: Run, private place: GiantScene, private sizes: Size, private band: Band, private props: Props, private hearts: (hp: number) => void) {
    this.body = new CatBody(run, place);
    this.body.onStep = () => run.sfx('slam', { x: this.body.pos.x, y: F, z: this.body.pos.z, pitch: -9, vol: 0.2 });
    this.works = new Works(run);
    for (const [x, z] of BOXES) {
      const c = 0xb08a5a, w = 0.18, mesh = thing(run.host.renderer, [box(-HALF, 0, -HALF, HALF, w, HALF, { c }), box(-HALF, 0, HALF - w, HALF, 5, HALF, { c, print: M.PRINT, sign: 3 }), box(-HALF, 0, -HALF, -HALF + w, 5, HALF, { c, print: M.PRINT, sign: 10 }), box(HALF - w, 0, -HALF, HALF, 5, HALF, { c, print: M.PRINT, sign: 10 }), box(-HALF, 5 - w, -HALF + 0.6, HALF, 5, HALF, { c }),
        box(-HALF, 4.4, -HALF - 1.4, HALF, 4.55, -HALF + 0.7, { c, rx: 0.5 }), box(-1.8, 0.2, -0.8, 1.8, 0.5, 2, { c: 0xe6e0d0, yaw: 0.3 }, T.PAPER)]);
      run.scene.add(mesh);
      this.crates.push({ x, z, mesh, state: 'flat', t: 0, yaw: 0 });
    }
    if (!fluffT) { const k = new Kit(); fluffModel(k, 0); fluffT = bake(k); }
    this.fluff = instantiate(fluffT); this.fluff.group.scale.setScalar(1.5); run.scene.add(this.fluff.group);
    this.show(false);
  }
  get hp(): number { return this.spent ? 0 : Math.max(1, this.maxHp - this.cogs * 100 - (this.works.wheel ? 100 * (1 - Math.max(0, this.works.wheel.hp) / this.works.wheel.maxHp) : 0)); }
  /** is it on? (names, bar) */
  get on(): boolean { return this.phase > 0 && !this.spent; }
  get within(): boolean { return this.state === 'inside'; }

  private show(on: boolean): void { this.body.show(on); this.fluff.group.visible = false; for (const c of this.crates) c.mesh.visible = on; }

  // --- setting up -------------------------------------------------------------------------------------

  begin(on: boolean): void {
    // after two losses the wheels already knocked out stay out
    if (!on) this.losses = this.cogs = 0; else if (this.phase > 0 && !this.won) { if (++this.losses < 2) this.cogs = 0; } else this.cogs = 0;
    this.phase = 0; this.spent = this.won = this.busy = false; this.omen = 0; this.wait = 1.4; this.n = 0; this.crate = null; this.helpers = 0;
    this.drop(); this.works.leave(); this.show(on);
    this.place.rain = 1;
    this.props.shut('quilt', false, true);
    for (const c of this.crates) { if (c.state === 'up') this.solid(c, false); c.state = 'flat'; if (on) this.stand(c); }
    if (!on) return;
    this.enter('under');
    const w = this.body.want; w.lids = 1; w.lie = 1;
    this.body.put(24, F, 57, Math.PI);
  }
  /** For good: it sleeps in the middle of its corner, and purrs. */
  sleep(): void {
    this.show(true); this.won = true; this.enter('asleep');
    for (const c of this.crates) { c.state = 'flat'; c.mesh.visible = false; }
    this.body.put(NEST.x, F, NEST.z - 5, Math.PI);
  }
  private solid(c: Crate, on: boolean): void { const w = this.run.world; for (let y = 0; y < 5; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) w.setBlock(Math.floor(c.x - HALF) + x, F + y, Math.floor(c.z - HALF) + z, on ? G.PAPER : 0); }
  private stand(c: Crate): void {
    c.state = 'up'; c.t = 0; c.yaw = Math.atan2(c.x - NEST.x, c.z - NEST.z) + 0; // (its mouth to the middle)
    c.mesh.position.set(c.x, F, c.z); c.mesh.rotation.set(0, c.yaw, 0); c.mesh.scale.set(1, 1, 1);
    this.solid(c, true);
  }
  private enter(s: Move): void {
    this.state = s; this.t = 0;
    Object.assign(this.body.want, { crouch: 0, reach: 0, lookX: 0, lookY: 0, lids: 0.05, jaw: 0, ears: 0.2, tail: 0.4, rear: 0, lie: 0, shake: 0, paw: 0, hatch: 0, key: 1.5 + this.cogs * 2.5 });
  }
  private drop(): void { if (this.sign) { this.sign.on = false; this.sign = null; } if (this.hole) { this.hole.on = false; this.hole = null; } }
  /** the first is slowest */
  private get pace(): number { return 1 + this.cogs * 0.18; }
  private pd(): number { const p = this.run.player.pos, c = this.body.pos; return Math.hypot(p.x - c.x, p.z - c.z); }
  private at(): { x: number; y: number; z: number } { const c = this.body.pos; return { x: c.x, y: F + 4, z: c.z }; }

  /** Where to be put back after a fall inside; null outside. */
  rescue(): Spot | null { return this.within ? this.run.map.all('in')[this.cogs] : null; }

  // --- in and out ---------------------------------------------------------------------------------------------

  private async go(inward: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const run = this.run, p = run.player, n = this.cogs;
    this.sizes.held = true; p.untouchable = true;
    run.sfx(inward ? 'shrink' : 'grow', { pitch: 3 });
    await run.host.cover(0.16);
    if (p.dead || this.phase === 0) { this.busy = false; this.sizes.held = false; p.untouchable = false; void run.host.lift(0.2); return; }
    if (inward) {
      this.log.ins++;
      this.enter('inside'); this.drop();
      this.sizes.set(0.25);
      const s = run.map.all('in')[n];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 3; dx++) run.world.ensureChunk(Math.floor(s.x / 16) + dx, Math.floor(s.z / 16) + dz);
      p.pos = { x: s.x, y: s.y + 0.01, z: s.z }; p.vel = { x: 0, y: 0, z: 0 }; p.clearFall();
      run.actors.clear();
      this.works.enter(n);
      run.view.set({ kind: 'side', yaw: 0, on: { x: 0, z: IN.z }, dist: 17, lift: 2.6, wide: 13.5, tall: 56 }, 0); run.view.cut();
    } else {
      this.cogs++;
      this.works.leave(); run.actors.clear();
      run.view.set(null, 0); run.view.cut();
      const c = this.body;
      // out by the keyhole and away from it, at full size
      const h = c.spot('plate', 0, 0, 0), u = Math.atan2(NEST.x - h.x, NEST.z - h.z), x = h.x + Math.sin(u) * 3.5, z = h.z + Math.cos(u) * 3.5;
      p.pos = { x, y: F + 3.2, z }; p.vel = { x: Math.sin(u) * 7, y: 5, z: Math.cos(u) * 7 }; p.clearFall(); this.sizes.set(1);
      p.yaw = Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z); p.pitch = 0.1;
      this.enter('hurt');
      this.hearts(6);
      if (this.crate) { this.crate.state = 'used'; this.crate.t = 0; }
      if (this.cogs >= 3) { this.phase = 3; this.enter('wind down'); } else this.phase = this.cogs + 1;
    }
    run.host.arrive();
    this.busy = false;
    void run.host.lift(0.25);
    window.setTimeout(() => { this.sizes.held = false; p.untouchable = false; }, 700);
  }

  // --- each frame -----------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    if (!this.body.shown) return;
    const c = this.body;
    if (dt > 0) { this.t += dt; if (!this.within) this.acts(dt); else this.workson(dt); }
    for (const k of this.crates) this.crateMoves(k, dt);
    if (dt > 0) c.update(dt);
    // its flank and its breath
    if (this.fluff.group.visible) this.fluffs(dt);
    if (!this.spent) { this.pos.x = c.pos.x; this.pos.y = F + 3; this.pos.z = c.pos.z; }
    if (this.won) this.place.rain = damp(this.place.rain, 0, 0.7, real);
  }

  private workson(dt: number): void {
    this.works.update(dt);
    if (this.works.wheel?.dead && !this.busy) {
      const p = this.run.player;
      this.run.sfx('cogOut'); this.run.shake(0.6, 0.3); p.vel.y = 9; p.vel.x = -5;
      if (!reducedMotion()) this.run.combat.stop = 0.3;
      void this.go(false);
    }
  }

  private acts(dt: number): void {
    const run = this.run, p = run.player, c = this.body, w = c.want, q = this.pace, d = this.pd();
    switch (this.state) {
      case 'under': {
        const l = Math.hypot(p.pos.x - NEST.x, p.pos.z - NEST.z);
        this.omen = p.pos.y < F + 8 && !p.dead ? clamp01((20 - l) / 11) : 0;
        w.lie = 1; w.lids = this.omen > 0.35 ? (this.t % 4 < 0.2 ? 1 : 0.35 - this.omen * 0.35) : 1; w.lookX = 0.1; w.tail = 0; c.watch(p.pos.x, p.pos.y, p.pos.z); w.lookX = 0.2;
        if (l < 9.5 && p.onGround && !p.dead && run.t > 0.5) { this.enter('out'); this.phase = this.cogs + 1; this.omen = 1; run.sfx('warnPurr', { ...this.at(), pitch: -3 }); run.ui.title(this.name, m('Nothing hurts it from outside')); this.gone = run.save.bag?.metcat === 1; (run.save.bag ??= {}).metcat = 1; this.again = this.gone; }
        break;
      }
      case 'out': { // two eyes; then all of it
        const T0 = this.gone ? 0.6 : 1.9, k = clamp01((this.t - T0) / 0.8);
        w.lids = 0; w.ears = 1; w.crouch = 1; w.shake = 1; w.lie = k > 0 ? 0 : 0.8;
        if (k > 0) { w.crouch = 0; w.shake = 0; w.reach = 1; w.jaw = 1; }
        c.pos.z = 57 + (30 - 57) * smooth(k); c.pos.x = 24 + (NEST.x - 24) * k; c.pos.y = F + Math.sin(k * Math.PI) * 5 * smooth(k * 3);
        c.yaw = 0; // out it comes, head first (north)
        if (k > 0 && this.t - dt <= T0) run.sfx('roar', this.at());
        const l = d || 1; if (k > 0.6 && d < 5 && !p.dead) p.applyKnockback((p.pos.x - c.pos.x) / l, (p.pos.z - c.pos.z) / l, 6 * dt * 10);
        if (k >= 1 && this.t > T0 + 0.8) { this.thud(4.5); this.props.shut('quilt', true); this.enter('prowl'); this.wait = 1.2; this.ang = 0; }
        break;
      }
      case 'prowl': {
        this.ang += dt * 0.42 * q * (this.n & 1 ? 1 : -1);
        const x = NEST.x + Math.sin(this.ang) * 9.5, z = NEST.z + Math.cos(this.ang) * 9.5, off = Math.hypot(x - c.pos.x, z - c.pos.z);
        const v = Math.min(off * 1.6, 4.6 * q) * dt; if (off > 0.4) { c.pos.x += (x - c.pos.x) / off * v; c.pos.z += (z - c.pos.z) / off * v; this.clear(c.pos); }
        c.turn(off > 2.5 ? c.toward(x, z) : c.toward(p.pos.x, p.pos.z), 2.6, dt); c.watch(p.pos.x, p.pos.y + 1, p.pos.z); w.tail = 0.6; w.crouch = 0.15;
        if ((this.wait -= dt * q) <= 0 && !p.dead) this.next(d);
        break;
      }
      case 'stalk': { // low, and straight at you
        w.crouch = 0.45; w.tail = 0.15; w.ears = 0.6; c.watch(p.pos.x, p.pos.y, p.pos.z); c.turn(c.toward(p.pos.x, p.pos.z), 3.4, dt);
        const v = Math.min(d - 4.5, 7.4 * q * dt); if (v > 0) { c.pos.x += (p.pos.x - c.pos.x) / d * v; c.pos.z += (p.pos.z - c.pos.z) / d * v; this.clear(c.pos); }
        if (d < 6.2) this.hits(); else if (this.t > 2.2) this.gather();
        break;
      }
      case 'gather': {
        const secs = this.twice ? 0.75 : WARN_SECS.warnPurr, s = this.sign, k = clamp01(this.t / secs);
        w.crouch = 1; w.shake = 1; w.ears = 1; w.reach = -0.7; w.tail = 0.1;
        c.turn(c.toward(p.pos.x, p.pos.z), this.t < secs - 0.36 ? 5 : 0, dt);
        if (d < 9 && this.t < 0.55 && !this.twice) { const v = 9 * dt / (d || 1); c.pos.x += (c.pos.x - p.pos.x) * v; c.pos.z += (c.pos.z - p.pos.z) * v; this.clear(c.pos); }
        if (s && this.t < secs - 0.36) { s.x = p.pos.x; s.z = p.pos.z; }
        if (s) s.k = k;
        if (k >= 1) this.leaps(s?.x ?? p.pos.x, s?.z ?? p.pos.z);
        break;
      }
      case 'leap': {
        const T = 0.46, k = clamp01(this.t / T);
        w.reach = 1; w.jaw = 1; w.ears = 1;
        c.pos.x = this.from.x + (this.to.x - this.from.x) * k; c.pos.z = this.from.z + (this.to.z - this.from.z) * k; c.pos.y = F + Math.sin(k * Math.PI) * 2.6;
        if (k > 0.4 && this.touch(2.6) && run.strike(5, this.from.x, this.from.z, 11)) this.log.hits++;
        if (k < 1) break;
        c.pos.y = F; this.drop();
        if (this.crate) { this.stick(); break; }
        this.thud(3.6);
        if (this.cogs >= 2 && !this.twice) { this.twice = true; this.gather(); break; }
        this.twice = false; this.enter('land');
        break;
      }
      case 'land': w.crouch = 0.7; w.lookY = Math.sin(this.t * 9) * 0.3; if (this.t > 1.2 / q) this.rest(1); break;
      case 'swipe': {
        const s = this.sign, k = clamp01(this.t / 0.85), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
        w.paw = this.t < 0.85 ? 1 : -0.6; w.crouch = 0.35; w.lookX = -0.5; w.ears = 0.8;
        if (this.t < 0.6) c.turn(c.toward(p.pos.x, p.pos.z), 3.4, dt);
        if (s) { s.x = c.pos.x + fx * 5.4; s.z = c.pos.z + fz * 5.4; s.k = k; }
        if (k >= 1 && s) {
          if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 3.5 && p.pos.y < F + 2 && run.strike(4, c.pos.x, c.pos.z, 10)) this.log.hits++;
          ring(s.x, F, s.z, 3.2); run.sfx('impact', { x: s.x, y: F, z: s.z, vol: 0.7 }); run.shake(0.25, 0.18); this.drop();
        }
        if (this.t > 1.5) this.rest(0.8);
        break;
      }
      case 'tail': { // round once with the tail out: it goes over a bean
        const s = this.sign, k = clamp01(this.t / 0.95);
        w.tail = 0; w.crouch = 0.3;
        if (s) { s.x = c.pos.x; s.z = c.pos.z; s.k = k; }
        if (this.t > 0.95) {
          c.yaw += dt * 12 * (this.n & 1 ? 1 : -1);
          if (this.t - dt <= 0.95) { run.sfx('sweep', { ...this.at(), pitch: -6 }); if (d < 8 && !this.sizes.small && p.pos.y < F + 1.6 && run.strike(3, c.pos.x, c.pos.z, 12)) this.log.hits++; this.drop(); }
          if (this.t > 1.5) this.rest(0.9);
        }
        break;
      }
      case 'stuck': this.held(dt); break;
      case 'free': w.shake = 1; w.lookY = Math.sin(this.t * 14) * 0.6; w.ears = 1; if (this.t > 1) this.rest(0.6); break;
      case 'hurt': { // it bucks, the box flies, something rattles in there
        w.shake = 1; w.ears = 1; w.jaw = 0.8; w.lookY = Math.sin(this.t * 10) * 0.7; w.crouch = 0.4 + 0.4 * Math.sin(this.t * 8);
        if (this.t - dt <= 0) run.sfx('roar', this.at());
        c.pos.x = damp(c.pos.x, NEST.x, 1.6, dt); c.pos.z = damp(c.pos.z, NEST.z - 6, 1.6, dt);
        if (this.t > 2) { this.helpers = 2; this.rest(0.8); }
        break;
      }
      case 'wind down': { // slower, and slower
        const k = clamp01(this.t / 4.2);
        c.pos.x = damp(c.pos.x, NEST.x - 1, 1.1, dt); c.pos.z = damp(c.pos.z, NEST.z - 5, 1.1, dt);
        c.turn(Math.PI, 1.2, dt);
        w.key = 6 * (1 - k) ** 2; w.crouch = k * 0.9; w.lie = smooth((k - 0.55) * 2.4); w.lids = smooth((k - 0.4) * 1.8); w.tail = 0.4 * (1 - k); w.lookX = -0.4 * k; w.lookY = Math.sin(this.t * 3) * 0.3 * (1 - k);
        const tick = 0.18 + k * 0.75; if (Math.floor(this.t / tick) !== Math.floor((this.t - dt) / tick)) run.sfx('cog', { ...this.at(), pitch: -Math.floor(k * 9), vol: 0.8 * (1 - k * 0.5) });
        if (k >= 1) { this.enter('asleep'); run.sfx('fall', this.at()); this.fluff.group.visible = true; this.pos.x = c.pos.x; this.pos.z = c.pos.z + 3; this.fy = 1.6; this.fvy = 6; this.fx = 0; }
        break;
      }
      case 'asleep': {
        w.lie = 1; w.lids = 1; w.crouch = 0.6; w.tail = 0; w.key = 0; w.hatch = 1; w.lookX = -0.3;
        if (this.won) { w.lids = 0.75 + 0.2 * Math.sin(this.t * 0.9); w.hatch = 0; w.key = 0.8; if (this.t % 3.2 < dt) run.sfx('warnPurr', { ...this.at(), vol: 0.35, pitch: -2 }); }
        break;
      }
    }
    // nobody stands inside it
    if (d < 2.7 && !p.dead && this.state !== 'leap' && this.state !== 'under' && p.pos.y < F + 4 && c.pos.y < F + 1) { const k = (2.7 - d) * 40 * dt / (d || 1); p.vel.x += (p.pos.x - c.pos.x) * k; p.vel.z += (p.pos.z - c.pos.z) * k; }
    // wind-up beetles it shook loose
    if (this.helpers > 0 && this.state === 'prowl' && run.actors.count() < 2) { this.helpers--; const u = this.ang + 2 + this.helpers; run.actors.add(KINDS.beetle, NEST.x + Math.sin(u) * 6, F, NEST.z + Math.cos(u) * 6); }
  }
  private gone = false;
  private fx = 0;

  private next(d: number): void {
    this.n++;
    // a paw, a paw or the tail, then the leap: the leap is what you wait for
    if (this.n % (this.cogs > 1 ? 4 : 3) === 0) { this.gather(); return; }
    if (d > 7) { this.enter('stalk'); return; }
    this.hits();
  }
  private hits(): void {
    if (this.cogs > 0 && this.n % 3 === 2) { this.enter('tail'); this.sign = this.band.disc(this.body.pos.x, F, this.body.pos.z, 8); this.run.sfx('warnWind', this.at()); return; }
    this.enter('swipe'); this.sign = this.band.disc(this.body.pos.x, F, this.body.pos.z, 3.4); this.run.sfx('warnSweep', { ...this.at(), in: 0.1 });
  }
  private gather(): void {
    const p = this.run.player.pos;
    this.enter('gather'); this.sign = this.band.disc(p.x, F, p.z, 2.8);
    if (this.twice) this.run.sfx('warnSweep', this.at()); else this.run.sfx('warnPurr', this.at());
  }
  private leaps(x: number, z: number): void {
    const c = this.body.pos, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    this.log.leaps++;
    let go = Math.min(l + 2.5, 24);
    this.crate = null;
    // a box on the way?
    for (const k of this.crates) {
      if (k.state !== 'up') continue;
      const s = (k.x - c.x) * ux + (k.z - c.z) * uz, off = Math.abs((k.x - c.x) * uz - (k.z - c.z) * ux);
      if (s > 2 && s < l + 6.5 && off < CATCH && (!this.crate || s < go)) { this.crate = k; go = s; }
    }
    this.from.x = c.x; this.from.z = c.z;
    if (this.crate) { const k = this.crate, a = k.x - c.x, b = k.z - c.z, m2 = Math.hypot(a, b) || 1; this.to.x = k.x - a / m2 * 5.6; this.to.z = k.z - b / m2 * 5.6; this.body.yaw = Math.atan2(-a, -b); } else {
      this.to.x = c.x + ux * go; this.to.z = c.z + uz * go;
      const r = Math.hypot(this.to.x - NEST.x, this.to.z - NEST.z); if (r > NEST.r) { this.to.x = NEST.x + (this.to.x - NEST.x) / r * NEST.r; this.to.z = NEST.z + (this.to.z - NEST.z) / r * NEST.r; }
    }
    this.enter('leap'); this.run.sfx('dive', this.at());
  }
  /** Keep off the boxes and inside the corner. */
  private clear(q: { x: number; z: number }): void {
    for (const k of this.crates) { if (k.state !== 'up') continue; const dx = q.x - k.x, dz = q.z - k.z, l = Math.hypot(dx, dz) || 1; if (l < 5.4) { q.x = k.x + dx / l * 5.4; q.z = k.z + dz / l * 5.4; } }
    const r = Math.hypot(q.x - NEST.x, q.z - NEST.z); if (r > NEST.r) { q.x = NEST.x + (q.x - NEST.x) / r * NEST.r; q.z = NEST.z + (q.z - NEST.z) / r * NEST.r; }
  }
  private touch(r: number): boolean { const p = this.run.player, c = this.body.pos; return !p.dead && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < r && p.pos.y < c.y + 5; }
  private thud(r: number): void { const c = this.body.pos; this.run.sfx('impact', { x: c.x, y: F, z: c.z, vol: 0.8 }); this.run.shake(0.35, 0.24); ring(c.x, F, c.z, r); }
  private rest(s: number): void { this.drop(); this.enter('prowl'); this.wait = s; const c = this.body.pos; this.ang = Math.atan2(c.x - NEST.x, c.z - NEST.z); }

  /** Head first into the box. */
  private stick(): void {
    const k = this.crate!, c = this.body;
    this.log.stuck++;
    this.solid(k, false); k.state = 'used'; k.t = -99; k.yaw = c.yaw + Math.PI;
    this.enter('stuck'); this.thud(4); this.run.sfx('slam', { x: k.x, y: F, z: k.z, pitch: 2 });
    this.run.actors.clear();
    this.hole = this.band.signs.get(SIGN.SAFE, c.pos.x, F, c.pos.z, 1, 2.6);
  }
  /** It pulls and kicks; its keyhole breathes, and takes in what is light. */
  private held(dt: number): void {
    const c = this.body, w = c.want, p = this.run.player, long = 9.5 - this.cogs * 1.2, h = c.spot('plate', 0, 0, 0, this.hot), k = this.crate!;
    w.rear = 1; w.tail = 1; w.shake = 0.6; w.lids = 0.05; w.key = 5;
    k.mesh.position.set(k.x + Math.sin(this.t * 13) * 0.12, F, k.z + Math.cos(this.t * 11) * 0.12); k.mesh.rotation.y = k.yaw + Math.sin(this.t * 12) * 0.05;
    const u = Math.atan2(h.x - c.pos.x, h.z - c.pos.z), gx = h.x + Math.sin(u) * 1.4, gz = h.z + Math.cos(u) * 1.4;
    if (this.hole) { this.hole.x = gx; this.hole.z = gz; this.hole.k = clamp01(this.t / long); }
    shimmer(gx, F + 0.3, gz, 1.2, dt, 34); if (Math.random() < dt * 14) particles.add({ kind: P.DOT, x: h.x, y: h.y, z: h.z, vx: Math.sin(u) * 1.5, vy: 0.6, vz: Math.cos(u) * 1.5, life: 0.8, size: 0.4, grow: 0.5, r: 1, g: 0.6, b: 0.25, a: 0.5, add: true, lit: LIT.SELF, outT: 0.5 });
    const d = Math.hypot(p.pos.x - gx, p.pos.z - gz);
    if (this.sizes.small && d < 3.1 && !p.dead) { // up it goes
      const q = 1 - Math.exp(-9 * dt);
      p.vel.x += ((h.x - p.pos.x) * 4 - p.vel.x) * q; p.vel.z += ((h.z - p.pos.z) * 4 - p.vel.z) * q; p.vel.y += ((h.y - p.pos.y) * 4 + 1.5 - p.vel.y) * q; p.clearFall(); p.untouchable = true;
      if (Math.hypot(p.pos.x - h.x, p.pos.y - h.y, p.pos.z - h.z) < 1.2) void this.go(true);
      this.t = Math.min(this.t, long - 0.5);
    } else if (!this.busy && p.untouchable && !this.sizes.held) p.untouchable = false;
    if (this.t > long && !this.busy) { k.state = 'used'; k.t = 0; this.run.sfx('sweep', this.at()); this.crate = null; this.drop(); this.enter('free'); }
  }

  private crateMoves(k: Crate, dt: number): void {
    if (k.state === 'up' || k.t < 0) return;
    k.t += dt;
    if (k.state === 'used') { // flattened
      const q = clamp01(k.t / 0.3); k.mesh.scale.set(1 + q * 0.25, 1 - q * 0.93, 1 + q * 0.25);
      if (q >= 1) { k.state = 'flat'; k.t = 0; }
    } else if (k.state === 'flat' && k.t > 7 && this.on && this.cogs < 3 && !this.within) {
      const p = this.run.player.pos, c = this.body.pos;
      if (Math.hypot(p.x - k.x, p.z - k.z) > 4.5 && Math.hypot(c.x - k.x, c.z - k.z) > 5.5) { k.state = 'coming'; k.t = 0; k.yaw = Math.atan2(k.x - NEST.x, k.z - NEST.z); }
    } else if (k.state === 'coming') { // another comes down from above
      const q = clamp01(k.t / 1.1); k.mesh.scale.set(1, 1, 1); k.mesh.rotation.set(0, k.yaw + (1 - q) * 2, 0); k.mesh.position.set(k.x, F + 26 * (1 - q * q), k.z);
      if (q >= 1) { this.stand(k); this.run.sfx('slam', { x: k.x, y: F, z: k.z, vol: 0.7 }); ring(k.x, F, k.z, 3); }
    }
  }

  /** The Fluffling tumbles out, looks about, and trembles. */
  private fluffs(dt: number): void {
    const g = this.fluff.group, j = this.fluff.joints, p = this.run.player.pos;
    this.fx += dt;
    const t = this.fx, k = clamp01(t / 1.5), c = this.body.pos;
    this.fvy -= 22 * dt; this.fy += this.fvy * dt; if (this.fy < 0) { this.fy = 0; if (Math.abs(this.fvy) > 2) { this.fvy *= -0.55; this.run.sfx('hit', { pitch: 7, vol: 0.4 }); } else this.fvy = 0; }
    this.pos.x = c.x; this.pos.z = c.z + 3 + 5.5 * smoother(k); this.pos.y = F + this.fy;
    g.position.set(this.pos.x, this.pos.y, this.pos.z);
    j.body.rotation.x = k < 1 ? t * 9 : damp(j.body.rotation.x % 6.283, 0, 10, dt);
    if (k >= 1 && this.fvy === 0 && !this.spent && t > 2.1) { this.spent = true; this.run.sfx('title', { vol: 0.4 }); }
    g.rotation.y = k < 1 ? 0 : damp(g.rotation.y, Math.atan2(this.pos.x - p.x, this.pos.z - p.z), 5, dt);
    j.body.scale.setScalar(1 + (this.spent ? Math.sin(t * 34) * 0.02 : 0));
  }

  // --- for the seal --------------------------------------------------------------------------------------------------

  sealed(): void { this.fluff.group.visible = false; this.won = true; this.enter('asleep'); }
  dispose(): void {
    this.body.dispose(); this.works.dispose(); this.run.scene.remove(this.fluff.group); for (const x of this.fluff.mats) x.dispose();
    for (const c of this.crates) { this.run.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
  }
}
