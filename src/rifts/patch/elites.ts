// 5, the clearing. Four strong ones stand about, a piece of each rift under
// their feet. They wake one after the other, and with each the place takes on
// the rule it comes from: seen from the side with ink in your hand, round the
// ring on borrowed time, in the open with a second ground overhead, and small.
//
// The four, their helpers and their rules are the rifts' own (foes.ts of each).

import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import { Pack as CityPack } from '../city/foePack';
import { Heave } from '../city/heave';
import { KINDS as CITY, setPack as setCity } from '../city/foes';
import { Pull } from '../city/pull';
import { Draw, T } from '../clock/draw';
import { KINDS as CLOCK, Pack as ClockPack, setPack as setClock } from '../clock/foes';
import { px, pz, R, sOf } from '../clock/plan';
import { Stop } from '../clock/stop';
import { Time } from '../clock/time';
import { LIGHT } from '../gate/signs';
import { Band } from '../giant/band';
import { KINDS as GIANT, setBand, setRun, setTricks } from '../giant/foes';
import { Size } from '../giant/size';
import { Tricks } from '../giant/tricks';
import { Stamp } from '../giant/stamp';
import '../giant/giant.css';
import { Blots } from '../ink/blots';
import { field, KINDS as INK } from '../ink/foes';
import { Flight } from '../ink/flight';
import { WALK } from '../ink/scroll';
import { Actor, type Kind } from '../run/Actors';
import type { Feat } from '../run/Great';
import type { Cue, Goal } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { Brush } from './brush';
import { ASLEEP, GY, OVER, SKY, WIDE } from './clearing';
import { hearts, Sand } from './kit';
import { air, Stage } from './stage';

type Id = 'ink' | 'clock' | 'city' | 'giant';
interface Elite { id: Id; kind: Kind; name: Msg; /** helpers that come with it, and again at each of these shares of its strength */ with: Kind[]; again: number[] }
const FOUR: Elite[] = [
  { id: 'ink', kind: { ...INK.seal, hp: 230 }, name: m('The Walking Seal'), with: [INK.man, INK.man, INK.lancer], again: [0.66, 0.33] },
  { id: 'clock', kind: { ...CLOCK.bell, hp: 250 }, name: m('The Quarter Bell'), with: [CLOCK.guard, CLOCK.bow], again: [0.6, 0.3] },
  { id: 'city', kind: { ...CITY.house, hp: 260 }, name: m('The Walking House'), with: [CITY.imp, CITY.imp, CITY.guard], again: [0.6] },
  { id: 'giant', kind: { ...GIANT.major, turn: 1.8 }, name: m('The Drum Major'), with: [GIANT.beetle, GIANT.soldier], again: [0.45] },
];
/** half of the ring's piece they fight on, and of the scroll's */
const ARC = 24, SPAN = 25;
/** how long the place takes a breath between two of them */
const LULL = 2.4;

export class Clearing extends Stage {
  readonly air = air([0.56, 0.54, 0.66], [0.3, 0.34, 0.56], [0.72, 0.58, 0.54], [0.46, 0.44, 0.5], [0.8, 0.74, 0.76], [0.75, 0.6, 0.45], 60, 150, [-0.5, 0.7, 0.35]);
  override tune = 0;
  readonly draw: Draw;
  readonly brush: Brush;
  readonly size: Size;
  readonly time = new Time();
  private city: CityPack; private clock: ClockPack; private band: Band; private blots: Blots;
  private pull_: Pull; private tricks: Tricks;
  private asleep: (Actor | null)[] = [];
  /** the one that is up, or 0..3 whose turn it is; 4: all beaten */
  n = 0;
  state: 'wait' | 'pull' | 'turn' | 'on' | 'over' | 'end' = 'wait';
  private t = 0;
  private boss_: Actor | null = null;
  private calls = 0;
  private queue: Kind[] = [];
  private next = 0;
  private s = 0; private s0 = 0;
  private sand = new Sand(); private asked = 0; private held = false;
  private readonly great: Record<Id, Feat>;
  private shot: Shot | null = null;
  private safe: Spot | null = null;
  private heard: Partial<Mood> = {};
  private name: { name: Msg; k: number } = { name: FOUR[0].name, k: 0 };
  private did = { ink: 0, small: 0, flips: 0 };

  constructor(run: Run) {
    super(run);
    this.draw = new Draw(run.scene);
    this.brush = new Brush(run);
    this.size = new Size(run);
    this.city = new CityPack(run); setCity(run, this.city);
    this.clock = new ClockPack(run, this.time); setClock(run, this.clock);
    this.band = new Band(run); setBand(run, this.band); setRun(run);
    // what the turn and the change do to others, as where they come from
    this.pull_ = new Pull(run, this.city);
    this.tricks = new Tricks(run, this.size); setTricks(this.tricks);
    this.size.onTurn = (big) => (big ? this.tricks.grown() : this.tricks.shrunk());
    this.blots = new Blots(run); field.run = run; field.blots = this.blots;
    this.great = { ink: new Flight(run), clock: new Stop(run), city: new Heave(run, this.city, () => true, [GY, SKY]), giant: new Stamp(run, this.size) };
    const key = { key: RiftUI.key() }, on = (id: Id): boolean => this.state === 'on' && FOUR[this.n].id === id, light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const cues: Cue[] = [
      { id: 'c-go', when: () => this.state === 'wait' && run.t > 1.5, done: () => this.state !== 'wait', text: () => m('Four of them, one from each world. Walk into the middle') },
      { id: 'c-ink', when: () => on('ink') && this.did.ink === 0, done: () => this.did.ink > 0, text: (t) => light(t ? m('Tap the brush to throw ink at the seal. Full of ink, it sticks to the floor when it stamps') : m('{key} throws ink at the seal. Full of ink, it sticks to the floor when it stamps', key), t) },
      { id: 'c-clock', when: () => on('clock'), done: () => this.time.spent > 0.8 || this.name.k < 0.7, text: (t) => light(m('Wait until the bell has rung and its ring runs at you. Then hold {key}: time runs back, and the ring hits the bell', { key: RiftUI.press(m('the clock button')) }), t) },
      { id: 'c-city', when: () => on('city') && this.did.flips === 0, done: () => this.did.flips > 0, text: (t) => light(t ? m('Turn over, then strike as you come down on it') : m('{key} turns you over. Strike as you come down on it', key), t) },
      { id: 'c-giant', when: () => on('giant'), done: () => this.tricks.log.flung > 0, text: (t) => light(t ? m('Shrink, run between his feet and grow there: he falls over. Then the key in his back is yours') : m('{key} makes you small. Run between his feet and press it again: he falls over. Then the key in his back is yours', key), t) },
    ];
    this.cues = cues;
  }

  // --- setting up --------------------------------------------------------------------------------

  begin(): void {
    const run = this.run, p = run.player;
    this.clean();
    this.n = Math.min(4, run.save.bag?.four ?? 0);
    this.state = this.n >= 4 ? 'end' : 'wait'; this.done = this.n >= 4; this.t = 0;
    p.untouchable = false;
    this.shot = null; run.view.flat = false;
    run.view.set(null, 0);
    // those still to come, without their colours
    for (const a of this.asleep) if (a) this.lay(a);
    this.asleep = FOUR.map((e, i) => {
      if (i < this.n) return null;
      const [x, z] = ASLEEP[i], a = new Actor(e.kind, x, GY, z, 1, Math.atan2(x, z - 8) );
      a.group.traverse((o) => { const q = (o as unknown as { material?: { color?: { multiplyScalar(k: number): void }; emissive?: { setScalar(k: number): void } } }).material; q?.color?.multiplyScalar(0.42); q?.emissive?.setScalar(0); });
      run.scene.add(a.group);
      return a;
    });
  }
  private lay(a: Actor): void { this.run.scene.remove(a.group); a.dispose(); }
  private clean(): void {
    this.city.clear(); this.clock.clear(); this.band.clear(); this.band.open(); this.blots.clear(); this.brush.off(); this.tricks.begin();
    this.queue.length = 0; this.boss_ = null; this.foe = null; this.size.reset();
    this.run.view.wide = 1;
  }

  // --- the key ----------------------------------------------------------------------------------------

  private get rule(): Id | null { return this.state === 'on' ? FOUR[this.n].id : null; }
  override ability(): boolean | null {
    const r = this.rule;
    if (r === 'ink') { const ok = this.brush.use(); if (ok) this.did.ink++; return ok; }
    if (r === 'giant') { const ok = this.size.turn(); if (ok) this.did.small++; return ok; }
    if (r === 'city') { if (this.run.flip.ready) this.did.flips++; return null; }
    if (r === 'clock') { if (this.time.sand <= 0.05) { this.run.sfx('flipDud'); return false; } this.asked = 0.13; return true; }
    return false;
  }
  override get charged(): boolean { const r = this.rule; return r === 'ink' ? this.brush.ink > 0 : r === 'city' ? this.run.flip.ready : r === 'clock' ? this.time.sand > 0.3 : r !== null; }
  override get feat(): Feat | null { return this.great[this.n < 4 ? FOUR[this.n].id : 'giant']; }
  override get feats(): Feat[] { return Object.values(this.great); }
  override goal(): Goal | null {
    if (this.state === 'wait' || this.state === 'pull') return { id: 'four', text: m('Step into the middle: four strong ones wake, one after another'), at: { x: 0.5, y: GY, z: 0.5 } };
    const b = this.boss_;
    return this.state === 'on' && b && !b.dead ? { id: `four${this.n}`, text: m('Beat {name}', { name: FOUR[this.n].name }), at: b.pos, foe: true, straight: true } : null;
  }
  override get glyph(): string { const r = this.rule; return r === 'ink' ? 'ink' : r === 'giant' ? (this.size.small ? 'giant-big' : 'giant-small') : r === 'clock' ? 'clock' : 'flip'; }

  // --- one after the other ---------------------------------------------------------------------------------

  /** Carried to the line the next one is fought on, gently. */
  private pull(dt: number): boolean {
    const p = this.run.player, id = FOUR[this.n].id;
    let x = p.pos.x, z = p.pos.z;
    if (id === 'ink') { z = WALK; x = Math.max(-SPAN + 4, Math.min(SPAN - 4, x)); } else if (id === 'clock') { const l = Math.hypot(x, z) || 1; x *= R / l; z *= R / l; }
    const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.2) return true;
    const v = Math.min(d, Math.min(15, 4 + this.t * 22) * dt);
    p.pos.x += dx / d * v; p.pos.z += dz / d * v; p.vel.x = p.vel.z = 0;
    if (particles.room(0.5)) particles.add({ kind: P.PIXEL, x: p.pos.x + Math.random() - 0.5, y: p.pos.y + Math.random() * 1.8, z: p.pos.z + Math.random() - 0.5, vx: -dx / d * 2, vy: 0.4, vz: -dz / d * 2, life: 0.6, size: 0.080, grow: 0.03, ...this.rgb(id), a: 0.8, lit: LIT.SELF, outT: 0.4 });
    return false;
  }
  private rgb(id: Id): { r: number; g: number; b: number } { const c = LIGHT[id]; return { r: (c >> 16) / 255, g: (c >> 8 & 255) / 255, b: (c & 255) / 255 }; }

  private look(): void {
    const run = this.run, id = FOUR[this.n].id, tall = run.host.renderer.camera.aspect < 1;
    this.shot = id === 'ink' ? { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 19.5, lift: 2.6, fov: 42, wide: 17, rise: 1.8, tall: 58 }
      : id === 'clock' ? { kind: 'tower', x: 0, z: 0, r: R, dist: tall ? 21 : 19, lift: 2.2, rise: 1.6, fov: tall ? 64 : 44, wide: tall ? 12.5 : 17 } : null;
    run.view.set(this.shot, 1.3);
  }

  private wake(): void {
    const run = this.run, e = FOUR[this.n], p = run.player, a0 = this.asleep[this.n];
    if (a0) { this.puff(a0.pos.x, GY + 1, a0.pos.z, e.id, 26); this.lay(a0); this.asleep[this.n] = null; }
    let [x, z] = ASLEEP[this.n];
    if (e.id === 'ink') { x = p.pos.x > 0 ? p.pos.x - 11 : p.pos.x + 11; z = WALK; }
    if (e.id === 'clock') { this.s = this.s0 = sOf(p.pos.x, p.pos.z, 0); x = px(this.s + 11); z = pz(this.s + 11); this.clock.a = this.s0 - ARC; this.clock.b = this.s0 + ARC; this.time.stop(); this.held = false; this.asked = 0; }
    if (e.id === 'city') { this.city.pen = { z0: -OVER, z1: OVER }; if (Math.hypot(x - p.pos.x, z - p.pos.z) < 7) { x = -x; z = -z; } }
    if (e.id === 'giant') { this.band.pen = { x0: -21, x1: 21, z0: -21, z1: 21 }; if (Math.hypot(x - p.pos.x, z - p.pos.z) < 7) { x = -x; z = -z; } }
    const a = this.boss_ = run.actors.add(e.kind, x, GY, z, 1, Math.atan2(x - p.pos.x, z - p.pos.z));
    this.puff(x, a.my, z, e.id, 34);
    this.name.name = e.name; this.name.k = 1; this.foe = this.name;
    this.calls = 0; this.tune = this.n; this.t = 0; this.state = 'on';
    for (const k of e.with) this.queue.push(k);
    this.next = 2;
    run.sfx('impact', { x, y: a.my, z }); run.shake(0.4, 0.2);
  }
  private puff(x: number, y: number, z: number, id: Id, n: number): void {
    const c = this.rgb(id);
    for (let i = 0, k = particles.amount(n); i < k; i++) { const u = Math.random() * 6.28, v = 2 + Math.random() * 5; particles.add({ kind: i % 2 ? P.PIXEL : P.PUFF, x, y: y + Math.random() * 1.5 - 0.7, z, vx: Math.cos(u) * v, vy: 1 + Math.random() * 4, vz: Math.sin(u) * v, life: 0.5 + Math.random() * 0.5, size: 0.2, grow: 0.2, ...c, a: 0.9, grav: 6, drag: 1.5, lit: LIT.WORLD, outT: 0.3 }); }
  }

  /** A helper comes up not too near. */
  private raise(k: Kind): void {
    const run = this.run, id = FOUR[this.n].id, p = run.player.pos;
    let x = 0, z = 0, best = -1e9;
    for (let i = 0; i < 10; i++) {
      let u: number, v: number;
      if (id === 'ink') { u = (Math.random() * 2 - 1) * (SPAN - 2); v = WALK; } else if (id === 'clock') { const q = this.s0 + (Math.random() * 2 - 1) * (ARC - 2); u = px(q); v = pz(q); } else { const w = Math.random() * 6.28, r = Math.random() * 18; u = Math.cos(w) * r; v = Math.sin(w) * r; }
      const d = Math.hypot(u - p.x, v - p.z); let c = Math.random() * 3 - Math.abs(d - 9) * 0.4 - (d < 5 ? 20 : 0);
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - u, a.pos.z - v) < 2) c -= 9;
      if (c > best) { best = c; x = u; z = v; }
    }
    this.puff(x, GY + 0.6, z, id, 10);
    const a = run.actors.add(k, x, GY, z, 1, Math.atan2(x - p.x, z - p.z));
    run.sfx('cog', { x, y: a.my, z, pitch: 3, vol: 0.5 });
  }

  private fight(dt: number): void {
    const run = this.run, e = FOUR[this.n], b = this.boss_!, list = run.actors.list;
    this.keep(e.id);
    this.name.k = b.dead ? 0 : b.hp / b.maxHp;
    if (b.dead) {
      // the others go with it
      for (const a of list) if (!a.dead) run.actors.lost(a);
      this.queue.length = 0;
      this.state = 'over'; this.t = 0; this.foe = null;
      this.city.clear(); this.clock.clear(); this.band.clear(); this.band.open(); this.blots.clear(); this.brush.off();
      this.n++; (run.save.bag ??= {}).four = this.n;
      hearts(run, 12); run.sfx('title', { vol: 0.7 }); run.shake(0.4, 0.15);
      if (this.n >= 4) { this.done = true; }
      return;
    }
    while (this.city.calls > 0) { this.city.calls--; this.queue.push(CITY.imp, CITY.imp); }
    while (this.band.calls > 0) { this.band.calls--; if (run.actors.count() + this.queue.length < 4) this.queue.push(GIANT.beetle); }
    if (this.calls < e.again.length && this.name.k < e.again[this.calls]) { this.calls++; for (const k of e.with) if (e.id !== 'giant' || run.actors.count() + this.queue.length < 4) this.queue.push(k); }
    if (this.queue.length && (this.next -= dt) <= 0 && run.actors.count() < 8) { this.raise(this.queue.shift()!); this.next = 0.35; }
  }

  /** Nobody leaves the ground of the fight. */
  private keep(id: Id): void {
    const run = this.run, p = run.player;
    if (id === 'ink') { const hold = (o: { pos: { x: number }; vel: { x: number } }, e: number): void => { const c = Math.max(-SPAN + e, Math.min(SPAN - e, o.pos.x)); if (c !== o.pos.x) { o.pos.x = c; o.vel.x = 0; } }; hold(p, 0.4); for (const a of run.actors.list) if (!a.dead) hold(a, a.kind.box.w / 2); return; }
    if (id === 'clock') {
      const c = Math.max(this.s0 - ARC + 0.4, Math.min(this.s0 + ARC - 0.4, this.s));
      if (c !== this.s) { p.pos.x = px(c); p.pos.z = pz(c); }
      for (const a of run.actors.list) if (!a.dead) { const q = this.clock.of(a), w = a.kind.box.w / 2 + 0.25, f = Math.max(this.s0 - ARC + w, Math.min(this.s0 + ARC - w, q)); if (f !== q) { a.pos.x = px(f); a.pos.z = pz(f); a.n.wall = 0.2; } }
      return;
    }
    const lim = id === 'city' ? OVER - 0.6 : 21, round = (o: { pos: { x: number; z: number }; vel: { x: number; z: number } }, e: number): boolean => { const l = Math.hypot(o.pos.x, o.pos.z), r = lim - e; if (l <= r) return false; o.pos.x *= r / l; o.pos.z *= r / l; const v = (o.vel.x * o.pos.x + o.vel.z * o.pos.z) / l; if (v > 0) { o.vel.x -= v * o.pos.x / l; o.vel.z -= v * o.pos.z / l; } return true; };
    round(p, 0.4);
    for (const a of run.actors.list) if (!a.dead && round(a, a.kind.box.w / 2 + 0.2)) a.n.wall = 0.2;
  }

  // --- each frame ---------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, id = this.n < 4 ? FOUR[this.n].id : null;
    this.t += real;
    switch (this.state) {
      case 'wait': if (!p.dead && Math.hypot(p.pos.x, p.pos.z) < 13 && run.t > 0.5) { this.state = 'pull'; this.t = 0; p.untouchable = true; run.sfx('flip', { pitch: -5 }); } break;
      case 'pull': if (this.pull(real) || this.t > 4) { this.state = 'turn'; this.t = 0; this.look(); if (!this.shot) this.t = 0.7; } break;
      case 'turn': if (!run.view.moving && this.t > 1.2) { p.untouchable = false; this.wake(); } break;
      case 'on': this.fight(dt); break;
      case 'over':
        if (p.up < 0 && this.t > 0.5 && this.t - real <= 0.5) { run.flip.ready = true; run.flip.turn(); run.sfx('flipBack'); }
        if (this.t > 0.9 && this.t - real <= 0.9) { this.size.reset(); if (this.shot) { this.shot = null; run.view.set(null, 1); } }
        if (this.t > LULL && p.onGround && p.up > 0) { if (this.n >= 4) this.state = 'end'; else { this.state = 'pull'; this.t = 0; p.untouchable = true; run.sfx('flip', { pitch: -5 }); } }
        break;
    }
    // the hour is walked, and theirs is yours
    if (this.rule === 'clock') {
      const now = sOf(p.pos.x, p.pos.z, this.s);
      this.s = now; this.asked = Math.max(0, this.asked - real);
      const t = this.time, want = !p.dead && run.host.playing() && !run.great.on && (this.asked > 0 || run.holding);
      if (t.run(real, want, true, real > 0 ? dt / real : 0)) this.clock.turned();
      else if (this.held && !t.back && t.flow >= 0) { this.clock.released(); if (want) run.sfx('flipDud'); }
      this.held = t.back || (this.held && t.flow < 0);
      const k = 1 - this.pace();
      if (k > 0) for (const a of run.actors.list) if (a.dead) a.update(run, dt * k);
      this.clock.s = this.s; this.clock.y = p.pos.y; this.clock.update(t.step, dt);
      this.heard.time = t.way;
    } else this.heard.time = 1;
    this.size.update(real);
    this.heard.small = this.size.k;
    this.heard.colour = this.rule === 'ink' ? 0.6 : 0;
    run.view.wide = 1;
    if (this.rule === 'city') this.pull_.update(dt);
    if (this.rule === 'city') for (const a of run.actors.list) (a as { floor: number }).floor = a.up > 0 ? GY : SKY; // (whoever goes over to the other ground hasn't fallen out of the place)
    if (this.rule === 'giant') this.tricks.update(dt);
    this.city.update(dt); this.band.update(dt, real); this.blots.update(dt); this.brush.update(real, this.rule === 'ink');
    if (p.onGround && p.up > 0 && Math.hypot(p.pos.x, p.pos.z) < WIDE - 2) this.safe = { x: p.pos.x, y: GY, z: p.pos.z, yaw: p.yaw };
    this.paint(real, id);
  }

  private paint(real: number, id: Id | null): void {
    const d = this.draw, p = this.run.player.pos, on = this.state === 'on' || this.state === 'turn';
    d.begin(real); d.light = 0.9;
    if (this.rule === 'clock') { this.clock.draw(d); d.plain(); (this.great.clock as Stop).draw(d, this.s, R, false); this.sand.draw(d, this.time, p, !this.run.player.dead, { s: this.s, r: R + 0.75 }); }
    if (id && on) {
      const { r, g, b } = this.rgb(id), k = this.state === 'on' ? Math.min(1, this.t * 1.5) : 0;
      d.glowing = 1; d.tint(r, g, b);
      // the edge of the ground that counts now
      if (id === 'ink' || id === 'clock') for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const h = (3.4 - i * 0.6) * k; if (id === 'ink') d.at(T.glow, e * (SPAN + i * 0.45), GY + h / 2, WALK, 1, 0, 0.13, h, 0.13); else d.box(T.glow, this.s0 + e * (ARC + i * 0.45), GY + h / 2, R, 0.13, h, 0.13); }
      else { const lim = id === 'city' ? OVER - 0.3 : 21.3; for (let i = 0; i < 36; i++) { const a = i / 36 * 6.2832; d.at(T.glow, Math.cos(a) * lim, GY + 0.1, Math.sin(a) * lim, -Math.sin(a), Math.cos(a), 2.3 * k, 0.14, 0.2); } }
      d.plain();
    }
    if (this.done) d.glow(0.5, GY + 1.2, 0.5, 4, 0.5, 0.42, 0.28);
    if (this.run.view.away) d.glow(p.x, p.y + 1, p.z, 2.4, 0.12, 0.1, 0.08);
    d.end();
  }

  // --- the rest ---------------------------------------------------------------------------------------------------

  override pace(): number { return this.rule === 'clock' ? Math.max(0, Math.min(1, this.time.flow)) : 1; }
  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [GY - 14, GY + 34]; }
  override rescue(): (Spot & { up?: 1 | -1 }) | null { return this.safe ? { ...this.safe, up: 1 } : null; }
  override beaten(a: Actor): void { a.n.tok = 0; if (this.rule === 'ink') this.brush.refill(1); if (this.rule === 'clock') this.time.give(0.8); }
  dispose(): void {
    const run = this.run;
    for (const f of this.feats) { f.stop(); f.dispose?.(); }
    run.player.untouchable = false; run.player.resize(1); run.view.wide = 1;
    for (const a of this.asleep) if (a) this.lay(a);
    this.asleep.length = 0;
    this.city.clear(); this.city.dispose(); this.clock.clear(); this.band.dispose(); this.blots.dispose(); this.brush.dispose(); this.draw.dispose();
    setRun(null); setTricks(null); field.run = null; field.blots = null;
  }
}
