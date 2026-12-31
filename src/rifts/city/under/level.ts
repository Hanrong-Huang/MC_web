// Between the Weights, the other side of the Inverted City: under its floor hangs
// what turns it over. Here you stay where you are and the city turns round you.
// Everything loose falls to the ceiling and back: floors and shutters on their
// chains, stones, and those who live here. So a way is made by asking what hangs
// overhead to come down, and a fight is won by who stands under what. In the last
// court is a doll that always stands up again. (Land: plan.ts, map.ts.)

import { M } from '../../../engine/gfx/Marks';
import * as THREE from 'three';
import { LIT, P, particles } from '../../../engine/gfx/Particles';
import { B } from '../../../engine/Blocks';
import { m, type Msg } from '../../../i18n';
import type { Mood } from '../../audio';
import type { Spot } from '../../build';
import type { Cast } from '../../folk/cast';
import { TOPSY } from '../../folk/items';
import { GateFX, K as G } from '../../gate/GateFX';
import type { Actor, Kind } from '../../run/Actors';
import type { RiftBoss } from '../../run/Boss';
import { OUT } from '../../run/Guide';
import { Level, type Air, type Cue, type Goal, type Part } from '../../run/Level';
import { Chips } from '../../run/Manner';
import type { Run } from '../../run/Run';
import { RiftUI } from '../../run/UI';
import { Curtain } from '../foeLights';
import { Pack } from '../foePack';
import { dust, KINDS, setPack } from '../foes';
import { HIGH, LOW } from '../kit';
import { CityScene } from '../scene';
import { underCast } from './folk';
import { BOUTS, CAMPS, COURT, SCALES, SCALE_WALL, STONES, WEIGHTS, type Bout, type Who } from './plan';
import { shell, Tumbler } from './tumbler';
import { load, loose, Turning } from './turning';
import { Rings, Snow, Weight } from './works';

/** they are used to falling: it takes more than one to finish them */
const imp: Kind = { ...KINDS.imp, hp: 24 };
const bearer: Kind = { ...KINDS.bearer, hp: 26 };
/** (not quite so much of a house as the one upstairs: here the stones are the point, not the patience) */
const house: Kind = { ...KINDS.house, hp: 95 };
const WHO: Record<Who, Kind> = { imp, bearer, guard: KINDS.guard, house };

interface Fight { q: Bout; state: 'wait' | 'on' | 'done'; wave: number; t: number; todo: Who[]; next: number; walls: Curtain[] }
interface Lying { x: number; z: number; h: number; a: Actor | null; gone: number }

export class Under extends Level {
  readonly manner = new Chips(this.run, { cut: 0xdfe8f3, charged: 0xe8963c, counter: 0x8fb4e0, bits: [0x46525f, 0x5d6a77, 0x8a5a3c], dust: 0xb9c2cf });
  override readonly made = 'tile';
  readonly parts: Part[] = [
    { name: m('The First Weight'), camp: 'start' }, { name: m('The Stones'), camp: 'camp:stones' }, { name: m('The Shutters'), camp: 'camp:shutters' }, { name: m('The Music Box'), camp: 'camp:court' },
  ];
  readonly air: Air = {
    fog: new THREE.Color(0.075, 0.095, 0.17), top: new THREE.Color(0.03, 0.04, 0.095), low: new THREE.Color(0.035, 0.045, 0.1),
    ambient: new THREE.Color(0.15, 0.165, 0.24), sky: new THREE.Color(0.36, 0.42, 0.6),
    key: new THREE.Color(0.34, 0.42, 0.62), dir: new THREE.Vector3(-0.5, 0.35, -0.6).normalize(), near: 44, far: 122,
  };
  override readonly par: [number, number] = [480, 4];
  override readonly prize = { item: TOPSY, note: m('Whoever its third blow meets loses their weight: up they go, and down again, onto the others'), clue: 'clue:box' };
  readonly pack: Pack;
  readonly pull: Turning;
  readonly place = new CityScene(this.run, true);
  readonly weights: Weight[];
  readonly fights: Fight[];
  readonly tumbler: Tumbler;
  override readonly kinds: Readonly<Record<string, Kind>>;
  /** the two scales, and whether what they hold shut is open */
  readonly scales = { lit: SCALES.map(() => false), open: false, t: 0 };
  readonly stones: Lying[] = STONES.map(([x, z, h = 0]) => ({ x, z, h, a: null, gone: 0 }));
  readonly did = { turned: 0, ride: 0, falls: 0 };
  private wall: Curtain;
  private rings = new Rings(this.run.scene);
  private snow = new Snow(this.run.scene);
  private safe: Spot | null = null;
  private steady = 0;
  private stuck = { z: 0, t: 0 };
  private gate: GateFX | null = null;
  private seam = -1;
  private going = false;
  private tune = 0;

  constructor(run: Run) {
    super(run);
    this.pack = new Pack(run); setPack(run, this.pack);
    this.pull = new Turning(run, this.pack);
    this.weights = WEIGHTS.map((q) => new Weight(run, q, this.pull.w));
    this.fights = BOUTS.map((q) => ({ q, state: 'wait', wave: -1, t: 0, todo: [], next: 0, walls: [q.z0, q.z1].map((z) => new Curtain(run.scene, 48.5, (LOW + HIGH) / 2, z, 19, HIGH - LOW)) }));
    this.wall = new Curtain(run.scene, 48.5, (LOW + HIGH) / 2, SCALE_WALL, 19, HIGH - LOW);
    this.tumbler = new Tumbler(run, this.pack, this.pull, () => this.won());
    this.kinds = { imp, bearer, guard: KINDS.guard, house, load, shell, ...Object.fromEntries(this.tumbler.kinds.map((k) => [k.id, k])) };
    this.cues = this.hints();
  }
  private z(i: number): number { return CAMPS[i][1]; }
  override get leg(): number { let i = this.run.part; while (i + 1 < CAMPS.length && this.run.player.pos.z < this.z(i + 1) - 1) i++; return i; }
  override get soon(): number { let i = this.leg; while (i + 1 < CAMPS.length && this.run.player.pos.z < this.z(i + 1) + 34) i++; return i; }

  // --- what to do, and what helps ---------------------------------------------------------------------------------

  override goal(): Goal | null {
    if (this.tumbler.done) return { id: 'out', text: OUT, at: this.run.map.at('end') };
    if (this.fights.some((f) => f.state === 'on')) return { id: 'fight', text: m('Beat them all') };
    const z = this.run.player.pos.z;
    if (z < -126 && z > SCALE_WALL - 1) this.weighing = true; else if (z > -90) this.weighing = false;
    if (!this.scales.open && this.weighing) return this.scaling();
    if (this.run.part === 3) return this.tumbler.fighting ? null : { id: 'court', text: m('Go into the court'), at: { x: COURT.x, y: LOW, z: COURT.z + 9 } };
    return super.goal();
  }
  /** The nearest stone that isn't in its place yet; with one at hand, the scale it is for; with both there, nothing but the turn is left. */
  private weighing = false;
  private scaling(): Goal {
    const run = this.run, p = run.player.pos, text = m('Lay both golden scales on the ceiling'), under = (a: Actor, i: number): boolean => Math.abs(a.pos.x - SCALES[i][0]) < 1.5 && Math.abs(a.pos.z - SCALES[i][1]) < 1.5;
    const list = run.actors.list.filter((a) => !a.dead && loose(a) && a.pos.z < -100 && a.pos.z > SCALE_WALL), free = SCALES.map((_, i) => i).filter((i) => !list.some((a) => under(a, i)));
    if (!free.length) return { id: 'scales', text: this.pull.w > 0 ? m('Both stones are right under the scales. Turn the city') : text };
    let to: Actor | null = null, d = 1e9;
    for (const a of list) { if (SCALES.some((_, i) => under(a, i))) continue; const l = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (l < d) { d = l; to = a; } }
    if (to && d > 4) return { id: 'scales', text, at: { x: to.pos.x, y: LOW, z: to.pos.z }, straight: true };
    const [x, z] = SCALES[to ? free.reduce((b, i) => (Math.abs(SCALES[i][0] - to!.pos.x) < Math.abs(SCALES[b][0] - to!.pos.x) ? i : b), free[0]) : free[0]];
    return { id: 'scales', text, at: { x, y: LOW, z }, straight: true };
  }
  private hints(): Cue[] {
    const run = this.run, p = run.player, d = this.did, T = this.pull, key = (): { key: Msg } => ({ key: RiftUI.press(m('the arrows button')) }), here = (a: number, b: number, secs: number): boolean => p.pos.z < a && p.pos.z > b && this.stuck.t > secs;
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const on = (i: number): boolean => this.fights[i].state === 'on', boss = (): boolean => this.tumbler.fighting && !run.show.on;
    return [
      { id: 'turn', when: () => run.t > 2 && d.turned === 0, done: () => d.turned > 0, text: (t) => light(m('It snows upward here, and the floor you need hangs over the gap. Press {key} and the whole city turns, but not you', key()), t) },
      { id: 'send', when: () => on(0) && this.fights[0].t > 5 && T.did.sent < 3, done: () => T.did.brought > 3, text: (t) => light(m('Press {key} and they fall to the ceiling. Press it again and they come down, dizzy', key()), t) },
      { id: 'lift', when: () => here(-44, -56, 7) && p.pos.y < LOW + 3 && !on(0), done: () => p.pos.y > LOW + 5, text: (t) => light(m('Stand on the loose floor by the wall, and press {key}', key()), t) },
      { id: 'under', when: () => on(1) && T.did.held > 0 && this.pull.seen.crushed === 0, done: () => this.pull.seen.crushed > 0, text: (t) => light(m('A shield holds on when the city turns. Lead it into a golden ring, under a stone, and press {key}', key()), t) },
      { id: 'hurt', when: () => T.did.struck > 0 && T.since < 3, done: () => T.did.struck > 3, text: () => m('The golden rings show where a stone will come down. Don\'t stand in one when you turn the city') },
      { id: 'push', when: () => this.weighing && !this.scales.open && this.stuck.t > 5, done: () => this.scales.open || this.scales.lit.some(Boolean), text: () => m('Look up: the scales are on the ceiling. A stone slides away when you hit it, and further when you hold the blow') },
      { id: 'scale', when: () => here(-126, SCALE_WALL - 1, 16) && !this.scales.open, done: () => this.scales.open, text: () => m('The scales are on the ceiling. Push both stones right under them, then turn the city') },
      { id: 'shut', when: () => here(-164, -199, 13), done: () => p.pos.z < -199, text: () => m('Each turn opens one thing and shuts another. Turn, see what is open, go, and turn again') },
      { id: 'house', when: () => on(2) && run.actors.list.some((a) => a.kind.id === 'house' && !a.dead && a.age > 8), done: () => run.actors.list.every((a) => a.kind.id !== 'house' || a.n.crack > 1), text: () => m('It is too heavy to fall with the city. But three stones on its roof bring it to its knees') },
      { id: 'doll', when: () => boss() && this.tumbler.vain > 7 && this.tumbler.log.heads === 0, done: () => this.tumbler.log.heads > 0, text: (t) => light(m('Its base always finds the ground. Press {key}, and as soon as it has rolled over in the air, press it again: down it comes on its head', key()), t) },
      { id: 'bore', when: () => boss() && this.tumbler.phase === 2 && run.actors.list.some((a) => a.state === 'bore'), done: () => this.tumbler.log.crushed > 0, text: () => m('Stuck in the floor it doesn\'t fall. Its own shell does: turn the city, and turn it back') },
    ];
  }

  // --- setting up --------------------------------------------------------------------------------------------------------

  begin(i: number): void {
    const from = this.z(i);
    this.pack.clear(); this.pack.pen = { z0: -1e9, z1: 1e9 };
    this.pull.set(-1);
    for (const w of this.weights) w.set(-1);
    for (const f of this.fights) { f.state = f.q.part < i ? 'done' : 'wait'; f.wave = -1; f.t = 0; f.todo.length = 0; for (const w of f.walls) { w.shut = false; w.k = 0; } }
    for (const s of this.stones) { s.a = null; s.gone = 0; }
    this.scales.open = from < SCALE_WALL; this.scales.lit.fill(this.scales.open); this.scales.t = 0; this.wall.shut = !this.scales.open;
    this.tumbler.begin(); this.safe = null; this.steady = 0; this.stuck = { z: 0, t: 0 }; this.weighing = false;
    if (this.tumbler.done) this.light(); else this.dark();
  }
  /** On foot past a camp: all goes on as it is. */
  override pass(i: number): void { this.pack.pen = { z0: -1e9, z1: 1e9 }; for (const f of this.fights) if (f.q.part < i) f.state = 'done'; if (i === 3) this.tumbler.begin(); }
  override ready(): boolean { return this.fights.every((f) => f.state !== 'on') && this.run.player.onGround; }

  /** (it is a wide way: one may go by at the edge of it) */
  override past(i: number): boolean { return this.run.player.pos.z < this.z(i) - 2 && this.ready(); }

  /** The stones: put down once their floor is there, and again when one went over the edge. */
  private lay(dt: number): void {
    const w = this.run.world, p = this.run.player.pos, up = this.pull.w;
    for (const s of this.stones) {
      if (s.a) {
        const a = s.a;
        if (!a.dead && this.run.actors.list.includes(a)) { if (a.up > 0 && a.soles < LOW - 3) { a.dead = true; dust(a.pos.x, a.soles, a.pos.z, 1, 8, 3); } continue; }
        s.gone += dt; if (s.gone < 1.5) continue;
        s.a = null; s.gone = 0;
      }
      if (Math.abs(p.z - s.z) > 58 || !w.isSolidAt(Math.floor(s.x), LOW + s.h - 1, Math.floor(s.z)) || !w.isSolidAt(Math.floor(s.x), HIGH, Math.floor(s.z))) continue;
      s.a = this.run.actors.add(load, s.x, up > 0 ? LOW + s.h : HIGH, s.z, up, (s.x + s.z) % 0.7);
    }
  }

  // --- turning ----------------------------------------------------------------------------------------------------------------

  override ability(): boolean {
    const T = this.pull, run = this.run;
    if (run.show.on || !T.turn()) { run.sfx('flipDud'); return false; }
    this.did.turned++;
    const p = run.player, up = p.onGround && this.weights.some((w) => w.rest && !w.q.gate && w.over(p.pos.x, p.pos.z) && Math.abs(p.pos.y - w.top) < 0.2);
    for (const w of this.weights) w.turn(T.w);
    if (up) this.did.ride++;
    run.sfx('flip', { pitch: T.w > 0 ? -5 : -1 });
    return true;
  }
  override get charged(): boolean { return this.pull.cool <= 0; }
  /** Right after a turn a blow reaches all who hang in the air round you, and those who have just come down. */
  override follow(d: { x: number; y: number; z: number }, _counter: boolean, hit: (a: Actor, times: number, push: number, lift: number) => boolean): boolean {
    const run = this.run, p = run.player, y = p.pos.y + 1, list = run.actors.list.filter((a) => !a.dead && !loose(a) && (a.n.over > 0 || a.stun > 0.2) && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 4.6 && Math.abs(a.my - y) < 4.5);
    if (!list.length) return false;
    run.host.renderer.triggerSwing(); run.sfx('sweep', { pitch: 1 });
    this.manner.marks.add({ kind: M.CUT, x: p.pos.x + d.x * 2, y: y + 0.4, z: p.pos.z + d.z * 2, dx: -d.z, dy: 0.5, dz: d.x, w: 5, h: 1.6, bend: 0.7, life: 0.26, color: 0xdfe8f3, a: 0.8, grid: 16, dry: 0.4 });
    for (const a of list) hit(a, 1.5, 2, 4);
    return true;
  }

  // --- each frame ------------------------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, T = this.pull;
    this.lay(dt);
    for (const w of this.weights) w.update(dt);
    T.update(dt); this.pack.update(dt);
    this.fighting(dt, real);
    this.weigh(real);
    this.tumbler.update(dt);
    this.rings.begin(); T.rings(this.rings); this.rings.end();
    this.place.roll.value = T.angle; this.place.update(real);
    this.snow.update(real, T.w, run.host.renderer.canvas.height);
    const b = this.tumbler, big = run.actors.list.find((a) => a.kind.id === 'house' && !a.dead);
    run.ui.foe(b.fighting ? b.name : big ? m('The Walking House') : null, b.fighting ? b.hp / b.maxHp : big ? big.hp / big.maxHp : 0);
    // the last firm ground, for whoever falls
    if (p.onGround && p.pos.y >= LOW - 0.1 && !this.weights.some((w) => w.over(p.pos.x, p.pos.z, 0.6)) && [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([x, z]) => run.world.isSolidAt(Math.floor(p.pos.x + x), Math.floor(p.pos.y - 0.5), Math.floor(p.pos.z + z)))) { if ((this.steady += real) > 0.35) { this.steady = 0; this.safe = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw }; } } else this.steady = 0;
    if (Math.abs(p.pos.z - this.stuck.z) > 9) this.stuck = { z: p.pos.z, t: 0 }; else if (run.host.playing() && !p.dead) this.stuck.t += real;
    this.leave(real);
  }

  /** Both stones on both scales at once: the light goes. */
  private weigh(dt: number): void {
    const run = this.run, s = this.scales, p = run.player;
    this.wall.update(dt, p.pos.x, p.pos.y, p.pos.z);
    if (s.open) return;
    if (p.pos.z < SCALE_WALL + 0.45 && p.pos.z > SCALE_WALL - 3) { p.pos.z = SCALE_WALL + 0.45; p.vel.z = Math.max(0, p.vel.z); }
    if (p.pos.z > -120 || p.pos.z < SCALE_WALL) return;
    SCALES.forEach(([x, z], i) => {
      const on = run.actors.list.some((a) => !a.dead && loose(a) && a.up < 0 && a.onGround && !a.n.over && Math.abs(a.pos.x - x) < 1.5 && Math.abs(a.pos.z - z) < 1.5);
      if (on !== s.lit[i]) { s.lit[i] = on; run.world.setBlock(Math.floor(x), HIGH, Math.floor(z), on ? B.REDSTONE_LAMP_LIT : B.REDSTONE_LAMP); run.sfx(on ? 'camp' : 'flipDud', { x, y: HIGH, z, vol: 0.6 }); }
      // (light trickles down from a dark one: there the stone has to stand)
      if (s.lit[i] || !particles.room(0.7) || Math.random() > dt * 60) return;
      const gold = { kind: P.PIXEL, r: 0.95, g: 0.58, b: 0.18, lit: LIT.SELF, vx: 0, vz: 0 }, u = (Math.random() * 2 - 1) * 1.5, e = Math.random() < 0.5 ? -1.5 : 1.5, t = Math.random() < 0.5;
      particles.add({ ...gold, x: x + (Math.random() * 2 - 1) * 1.5, y: HIGH - 0.3, z: z + (Math.random() * 2 - 1) * 1.5, vy: -9, life: 1.9, size: 0.07, grow: 0, a: 0.75, outT: 0.4 });
      for (let k = 0; k < 4; k++) particles.add({ ...gold, x: x + (t ? u : e), y: LOW + 0.08, z: z + (t ? e : u), vy: 0.25, life: 0.7, size: 0.09, grow: 0, a: 0.9, outT: 0.4 });
    });
    if (s.lit.every(Boolean) && (s.t += dt) > 0.3) { s.open = true; this.wall.shut = false; run.sfx('gate'); run.sfx('title', { vol: 0.5 }); run.shake(0.25, 0.1); }
  }

  // --- fights --------------------------------------------------------------------------------------------------------------------------

  private fighting(dt: number, real: number): void {
    const run = this.run, p = run.player;
    for (const f of this.fights) {
      for (const w of f.walls) w.update(real, p.pos.x, p.pos.y, p.pos.z);
      const { z0, z1, waves } = f.q;
      if (f.state === 'wait' && !p.dead && p.pos.z < z1 - 2.5 && p.pos.z > z0 && p.pos.y < LOW + 3) {
        f.state = 'on'; f.wave = -1; f.t = 0; for (const w of f.walls) w.shut = true;
        this.pack.pen = { z0, z1 }; run.sfx('gate');
      }
      if (f.state !== 'on') continue;
      f.t += dt;
      if (p.pos.z > z1 - 0.4) { p.pos.z = z1 - 0.4; p.vel.z = Math.min(0, p.vel.z); } else if (p.pos.z < z0 + 0.4) { p.pos.z = z0 + 0.4; p.vel.z = Math.max(0, p.vel.z); }
      let left = 0;
      for (const a of run.actors.list) {
        if (a.pos.z > z1 + 3 || a.pos.z < z0 - 3) continue;
        const w = a.kind.box.w / 2; if (a.pos.z > z1 - w) { a.pos.z = z1 - w; a.vel.z = Math.min(0, a.vel.z); } else if (a.pos.z < z0 + w) { a.pos.z = z0 + w; a.vel.z = Math.max(0, a.vel.z); }
        if (!a.dead && !loose(a)) left++;
      }
      while (this.pack.calls > 0) { this.pack.calls--; f.todo.push('imp', 'imp'); }
      if (f.todo.length) { if ((f.next -= dt) <= 0) { f.next = 0.2; this.raise(f, f.todo.shift()!); } continue; }
      if (f.wave < waves.length - 1) { if (left <= (f.wave < 0 ? 0 : 1)) { f.wave++; f.next = f.wave ? 0.6 : 0.2; if (f.wave) p.hp = Math.min(20, p.hp + 12); for (const [id, n] of waves[f.wave]) for (let i = 0; i < n; i++) f.todo.push(id); } } else if (!left) {
        f.state = 'done'; this.pack.clear(); this.pack.pen = { z0: -1e9, z1: 1e9 }; for (const w of f.walls) w.shut = false;
        p.hp = Math.min(20, p.hp + 10); if (p.hunger < 14) p.hunger = 14; run.sfx('camp');
      }
    }
  }
  /** One more, where everything falls to just now; those with nails in their boots on the floor. */
  private raise(f: Fight, id: Who): void {
    const p = this.run.player, up = id === 'guard' || id === 'house' ? 1 : this.pull.w, big = id === 'house', w = big ? 5 : 7;
    let x = 48.5, z = (f.q.z0 + f.q.z1) / 2, best = -1e9;
    for (let i = 0; i < 14; i++) {
      const X = 48.5 + (Math.random() * 2 - 1) * w, Z = f.q.z0 + 3 + Math.random() * (f.q.z1 - f.q.z0 - 6), d = Math.hypot(X - p.pos.x, Z - p.pos.z);
      let v = Math.random() - Math.abs(d - (big ? 11 : 8)) * 0.4; for (const a of this.run.actors.list) if (!a.dead && a.up === up && Math.hypot(a.pos.x - X, a.pos.z - Z) < 1.8) v -= 9;
      if (v > best) { best = v; x = X; z = Z; }
    }
    const y = up > 0 ? LOW : HIGH, a = this.run.actors.add(WHO[id], x, y, z, up, Math.atan2(x - p.pos.x, z - p.pos.z));
    dust(x, y, z, up, big ? 24 : 9, big ? 5 : 2.5); this.run.sfx(big ? 'slam' : 'swish', { x, y: a.my, z, pitch: big ? -6 : 3, vol: big ? 1 : 0.6 }); if (big) this.run.shake(0.5, 0.25);
  }

  // --- the end ----------------------------------------------------------------------------------------------------------------------------

  private won(): void {
    this.run.sfx('seal'); this.run.shake(0.6, 0.2);
    this.run.cleared();
    this.light();
  }
  private light(): void {
    if (this.gate) return;
    const e = this.run.map.at('end'), c = 0x9fc0f0, g = this.gate = new GateFX(this.run.scene);
    g.begin();
    g.add(G.FLOOR, e.x, e.y + 0.03, e.z, 7, 0, 0, c, 0.5); g.add(G.HALO, e.x, e.y - 0.7, e.z, 5, 5, 0, c, 0.5);
    this.seam = g.add(G.SEAM, e.x, e.y - 0.05, e.z, 3.6, 3.6, 0, c, 1);
    g.done(); this.tune = 0;
  }
  private dark(): void { this.gate?.dispose(); this.gate = null; this.going = false; }
  private leave(dt: number): void {
    const g = this.gate, r = this.run.host.renderer, p = this.run.player, e = this.run.map.at('end');
    if (!g) return;
    this.tune += dt;
    g.frame(this.run.save.time, r.camera, r.canvas.clientHeight);
    g.open(this.seam, Math.min(1, this.tune) * (1 + 0.15 * Math.sin(this.run.save.time * 2)));
    if (!this.going && this.tune > 2.5 && !p.dead && Math.hypot(p.pos.x - e.x, p.pos.z - e.z) < 1.1 && Math.abs(p.pos.y - e.y) < 3) { this.going = true; this.run.finish(); }
  }

  // --- what Run asks ------------------------------------------------------------------------------------------------------------------------

  override get cast(): Cast { return underCast; }
  override footing(x: number, y: number, z: number): boolean { return this.weights.some((w) => !w.rest && !w.q.gate && w.over(x, z, 0) && Math.abs(y - w.top) < 1.2); }
  override bounds(): [number, number] { return [30, 98]; }
  override rescue(): (Spot & { up?: 1 | -1 }) | null { this.did.falls++; return this.safe ? { ...this.safe, up: 1 } : null; }
  override mood(): Partial<Mood> | null { return null; }
  override get boss(): RiftBoss | null { return this.tumbler.done || (this.tumbler.phase === 0 && this.tumbler.omen <= 0) ? null : this.tumbler; }
  override snatch(x: number, z: number, r: number): number {
    if (this.pull.w > 0) return 0;
    let n = 0; for (const a of this.run.actors.list) if (!a.dead && a.up < 0 && !a.n.over && !loose(a) && a.kind.weight < 0.8 && Math.hypot(a.pos.x - x, a.pos.z - z) < r + a.kind.box.w / 2) { this.pull.take(a); n++; }
    return n;
  }
  dispose(): void {
    this.dark(); this.place.dispose(); this.pack.dispose(); this.rings.dispose(); this.snow.dispose();
    for (const w of this.weights) w.dispose();
    this.wall.dispose(this.run.scene); for (const f of this.fights) for (const w of f.walls) w.dispose(this.run.scene);
  }
}
