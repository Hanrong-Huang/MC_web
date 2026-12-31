// 3, the clock on the table, from above. Time follows your steps: stand still and
// the wheels, the hands and the toys all but stop. On the way the wheels carry
// you; on the face three waves of toys come, and the great hands sweep round and
// take along whoever stands in their way, toys too. Small, between two teeth,
// they go over your head.
//
// The toys and the rule of size are the giant's room's (rifts/giant), the
// wheels and hands are drawn as in the tower (rifts/clock/draw.ts).

import { damp } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import { Draw, T } from '../clock/draw';
import { Band } from '../giant/band';
import { KINDS, setBand, setRun, type FoeId } from '../giant/foes';
import { Size } from '../giant/size';
import { Stamp } from '../giant/stamp';
import type { Goal } from '../run/Level';
import '../giant/giant.css';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { hearts, treasure } from './kit';
import { NightSky } from './sky';
import { air, Stage } from './stage';
import { CX, CZ, FACE, TY, WHEELS } from './table';

const WAVES: { foes: [FoeId, number][]; hands: number; v: number }[] = [
  { foes: [['beetle', 5], ['soldier', 2]], hands: 1, v: 0.42 },
  { foes: [['soldier', 4], ['top', 3], ['beetle', 4]], hands: 1, v: 0.55 },
  { foes: [['beetle', 6], ['top', 4], ['soldier', 6]], hands: 2, v: 0.5 },
];
const HAND = 17.2;

export class ClockFace extends Stage {
  readonly air = air([0.06, 0.035, 0.03], [0.03, 0.025, 0.05], [0.1, 0.05, 0.03], [0.34, 0.27, 0.22], [0.86, 0.7, 0.52], [0, 0, 0], 40, 110);
  override tune = 1;
  readonly size: Size;
  private stamp: Stamp;
  override get feat(): Stamp { return this.stamp; }
  readonly band: Band;
  readonly draw: Draw;
  private sky: NightSky;
  private shot: Shot;
  /** how fast time runs (0..1.2) and what has run so far */
  flow = 0;
  private turns = WHEELS.map((_, i) => i * 0.7);
  /** where the hands point (world angle), and how fast they go */
  hands: number[] = [];
  private speed = 0;
  private flash = 0;
  state: 'way' | 'on' | 'over' = 'way';
  wave = -1;
  private t = 0;
  private queue: FoeId[] = [];
  private next = 0;
  private gate = 0;
  private safe: Spot | null = null;
  private hurt = 0;
  private heard: Partial<Mood> = { time: 0, small: 0 };
  readonly log = { swept: 0, ducked: 0, hit: 0 };

  constructor(run: Run) {
    super(run);
    this.size = new Size(run); this.stamp = new Stamp(run, this.size); this.band = new Band(run); this.draw = new Draw(run.scene);
    setBand(run, this.band); setRun(run);
    this.sky = new NightSky(run.scene, 60);
    this.shot = this.frame();
    const p = run.player, light = (touch: boolean): void => { if (touch) run.ui.glow(true); };
    this.cues = [
      { id: 'f-step', when: () => run.t > 1.5 && p.pos.z > CZ + 57, done: () => p.pos.z < CZ + 45, text: () => m('Time follows your steps here. Stand still and the wheels stand still') },
      { id: 'f-hand', when: () => this.state === 'on' && this.hands.length > 0 && this.log.ducked < 2, done: () => this.log.ducked > 1,
        text: (t) => { light(t); return t ? m('The hand is coming round. Tap the arrows button and hide small between two teeth') : m('The hand is coming round. Press {key} and hide small between two teeth', { key: RiftUI.key() }); } },
      { id: 'f-sweep', when: () => this.state === 'on' && this.wave > 0 && this.log.swept === 0, done: () => this.log.swept > 0, text: () => m('It sweeps the toys along as well. Let them stand in its way') },
    ];
  }
  private frame(): Shot { return { kind: 'top', yaw: 0, dist: 23.5, pitch: -1.12, fov: 42, wide: 17, tall: 52 }; }

  begin(): void {
    const run = this.run;
    this.done = false; this.state = 'way'; this.wave = -1; this.queue.length = 0; this.hands.length = 0; this.speed = 0; this.gate = 0;
    this.size.reset(); this.band.clear(); this.band.open();
    this.safe = null;
    run.view.set(this.shot, 0); run.view.cut();
  }

  override goal(): Goal | null {
    const p = this.run.player.pos;
    if (this.state === 'on') return { id: 'fight', text: m('Beat them all and the way opens') };
    if (this.state === 'over') return null;
    const w = WHEELS.find((q) => q.open && p.z > q.z - 2);
    return w ? { id: 'wheels', text: m('Over the wheels to the clock face. They turn while you walk'), at: { x: w.x, y: TY, z: w.z }, straight: true, left: Math.max(0, p.z - CZ - 16) } : { id: 'face', text: m('Step onto the clock face'), at: { x: CX, y: TY, z: CZ }, straight: true };
  }
  override ability(): boolean { return this.size.turn(); }
  override get charged(): boolean { return !this.size.held; }
  override get glyph(): string { return this.size.small ? 'giant-big' : 'giant-small'; }

  // --- what turns ----------------------------------------------------------------------------------------

  /** Something of wheel i under this place? (they have holes between their spokes) */
  private solid(i: number, x: number, z: number, m0 = 0.25): boolean {
    const w = WHEELS[i], dx = x - w.x, dz = z - w.z, r = Math.hypot(dx, dz) / w.r, e = m0 / w.r;
    if (r > 1 + e) return false;
    if (r < 0.24 + e || (r > 0.62 - e && r < 0.88 + e)) return true;
    const u = this.turns[i] - Math.atan2(dz, dx);
    if (r >= 0.88) { const q = u / 6.2832 * 12; return Math.abs(q - Math.round(q)) * 6.2832 / 12 * r < 0.13 + e; }
    const q = (u - 0.26) / 6.2832 * 6;
    return Math.abs(q - Math.round(q)) * 6.2832 / 6 * r < 0.075 + e;
  }

  /** The wheels go round and take along what stands on them. */
  private wheels(dt: number): void {
    const run = this.run, p = run.player, by = this.flow * dt * 0.34;
    for (let i = 0; i < WHEELS.length; i++) {
      const w = WHEELS[i], a = by * w.d * (w.open ? 1 : 1.7);
      if (Math.abs(p.pos.z - w.z) > 40) continue;
      const carry = (pos: { x: number; z: number }): void => { const dx = pos.x - w.x, dz = pos.z - w.z, c = Math.cos(a), s = Math.sin(a); pos.x = w.x + dx * c - dz * s; pos.z = w.z + dx * s + dz * c; };
      const near = Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < w.r + 0.3;
      if (w.open) {
        const y = p.pos.y;
        if (near && p.vel.y <= 0.02 && y <= TY + 0.06 && y > TY - Math.max(0.35, -p.vel.y * dt * 1.6 + 0.1) && this.solid(i, p.pos.x, p.pos.z)) { p.pos.y = TY; p.vel.y = 0; p.onGround = true; p.clearFall(); carry(p.pos); if (Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < w.r * 0.3) this.safe = { x: w.x, y: TY, z: w.z }; }
      } else {
        if (near && p.onGround) carry(p.pos);
        for (const q of run.actors.list) if (!q.dead && q.onGround && Math.hypot(q.pos.x - w.x, q.pos.z - w.z) < w.r) carry(q.pos);
      }
      this.turns[i] += a;
    }
  }

  /** Small, and walled in on two sides: the hand passes overhead. */
  private hidden(): boolean {
    const w = this.run.world, p = this.run.player.pos, x = Math.floor(p.x), y = Math.floor(p.y + 0.1), z = Math.floor(p.z);
    if (!this.size.small) return false;
    return (w.isSolidAt(x - 1, y, z) && w.isSolidAt(x + 1, y, z)) || (w.isSolidAt(x, y, z - 1) && w.isSolidAt(x, y, z + 1));
  }
  private sweep(dt: number): void {
    const run = this.run, p = run.player, v = this.speed * (0.1 + 0.9 * Math.min(1, this.flow));
    this.hurt = Math.max(0, this.hurt - dt);
    for (let i = 0; i < this.hands.length; i++) {
      const was = this.hands[i], a = this.hands[i] = was + v * dt, step = v * dt;
      /** how far behind the hand a place is (radians; small and positive: it just passed) */
      const past = (x: number, z: number, wide: number): boolean => { const r = Math.hypot(x - CX, z - CZ); if (r < 1 || r > HAND) return false; let d = a - Math.atan2(z - CZ, x - CX); d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; const e = wide / r; return d > -e && d < e + step; };
      const push = (x: number, z: number): [number, number] => { const r = Math.hypot(x - CX, z - CZ) || 1; return [x + (z - CZ) / r, z - (x - CX) / r]; }; // (a place behind it, so that the blow goes with the hand)
      if (!p.dead && p.pos.y < TY + 1.5 && past(p.pos.x, p.pos.z, 0.75)) {
        if (this.hidden()) { if (this.hurt <= 0) { this.log.ducked++; this.hurt = 0.8; run.sfx('swish', { pitch: -5 }); } } else if (this.hurt <= 0) { const [x, z] = push(p.pos.x, p.pos.z); if (run.strike(4, x, z, 13)) { this.log.hit++; this.hurt = 1; run.sfx('hitHeavy', { pitch: 0 }); run.shake(0.3, 0.2); } }
      }
      for (const q of run.actors.list) if (!q.dead && q.pos.y < TY + 1.6 && !(q.n.hand > q.age) && past(q.pos.x, q.pos.z, 0.6 + q.kind.box.w / 2)) {
        const [x, z] = push(q.pos.x, q.pos.z); q.n.hand = q.age + 1; this.log.swept++;
        run.actors.hit(q, { dmg: 9, x, z, push: 11, lift: 7, heavy: true, from: 'world' });
        run.sfx('hitHeavy', { x: q.pos.x, y: q.my, z: q.pos.z, pitch: 2 });
      }
    }
  }

  // --- the waves ----------------------------------------------------------------------------------------------------

  private call(n: number): void {
    const w = WAVES[this.wave = n];
    this.t = 0; this.next = 0.3; this.speed = w.v;
    for (const [id, c] of w.foes) for (let i = 0; i < c; i++) this.queue.push(id);
    const p = this.run.player.pos, a = Math.atan2(p.z - CZ, p.x - CX);
    while (this.hands.length < w.hands) this.hands.push(this.hands.length ? this.hands[0] + Math.PI : a + 2.6);
    this.flash = 1;
    this.run.sfx('hour', { x: CX, y: TY, z: CZ, pitch: -4 + n * 2 });
  }
  private raise(): void {
    const run = this.run, id = this.queue.shift()!, p = run.player.pos;
    let best = run.map.all('foe:table')[0], score = -1e9;
    for (const s of run.map.all('foe:table')) { const d = Math.hypot(s.x - p.x, s.z - p.z); let v = Math.random() * 4 - Math.abs(d - 9) * 0.4 - (d < 4.5 ? 20 : 0); for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < 1.5) v -= 12; if (v > score) { score = v; best = s; } }
    const a = run.actors.add(KINDS[id], best.x, best.y, best.z, 1, Math.atan2(best.x - p.x, best.z - p.z));
    for (let i = 0, n = particles.amount(12); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.PUFF, x: best.x, y: TY + 0.2, z: best.z, vx: Math.cos(u) * 2, vy: 0.8, vz: Math.sin(u) * 2, life: 0.6, size: 0.3, grow: 0.7, r: 0.75, g: 0.68, b: 0.58, a: 0.5, drag: 3, outT: 0.45 }); }
    run.sfx('cog', { x: best.x, y: a.my, z: best.z, pitch: 3, vol: 0.5 });
  }
  private fight(dt: number): void {
    const run = this.run, p = run.player, r = Math.hypot(p.pos.x - CX, p.pos.z - CZ);
    if (this.state === 'way') {
      if (r < FACE - 2 && !p.dead) { this.state = 'on'; this.band.pen = { x0: CX - FACE, x1: CX + FACE, z0: CZ - FACE, z1: CZ + FACE }; run.sfx('gate'); this.call(0); }
      return;
    }
    if (this.state !== 'on') return;
    // nobody leaves the round
    const keep = (pos: { x: number; z: number }, vel: { x: number; z: number }, e: number): void => { const x = pos.x - CX, z = pos.z - CZ, l = Math.hypot(x, z), lim = FACE - e; if (l <= lim) return; pos.x = CX + x / l * lim; pos.z = CZ + z / l * lim; const v = (vel.x * x + vel.z * z) / l; if (v > 0) { vel.x -= v * x / l; vel.z -= v * z / l; } };
    keep(p.pos, p.vel, 0.5);
    for (const a of run.actors.list) if (!a.dead) { keep(a.pos, a.vel, a.kind.box.w / 2 + 0.2); if (a.pos.y > TY + 0.9 && a.onGround && a.n.tok <= 0) { a.vel.y = 5; a.vel.x += (CX - a.pos.x) * 0.3; a.vel.z += (CZ - a.pos.z) * 0.3; } }
    this.t += dt;
    while (this.band.calls > 0) { this.band.calls--; this.queue.push('beetle'); }
    const up = run.actors.count();
    if (this.queue.length) { if ((this.next -= dt) <= 0 && up < 10) { this.raise(); this.next = 0.2; } return; }
    const last = this.wave >= WAVES.length - 1;
    if (!last && this.t > 1.5 && up <= 2) { hearts(run, 5); this.call(this.wave + 1); } else if (last && up === 0) {
      this.state = 'over'; this.done = true; this.speed = 0.12; this.band.clear(); this.band.open(); hearts(run, 10); run.sfx('gate');
    }
  }

  // --- each frame -------------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    // steps are time
    const v = p.dead || real <= 0 ? 0 : Math.min(1.2, Math.hypot(p.vel.x, p.vel.z) / 4.6), swing = run.host.renderer.swingAge() < 0.42 ? 0.75 : 0;
    this.flow = damp(this.flow, Math.max(v, swing, !p.onGround && v > 0.1 ? 0.4 : 0), v > this.flow ? 12 : 7, real);
    this.size.update(real);
    this.wheels(real);
    if (this.state !== 'way') this.sweep(real);
    this.band.update(dt * Math.max(0.12, this.flow), real);
    for (const a of run.actors.list) if (a.dead || a.age < 0.36) a.update(run, dt * (1 - this.pace()));
    this.fight(real);
    this.gate = damp(this.gate, this.state === 'on' ? 1 : 0, 5, real);
    if (p.onGround && p.pos.z > CZ + 59) this.safe = { ...run.map.at('camp:table') };
    const s = run.map.at('treasure:3'); treasure(run, 't4', s, real);
    run.view.wide = this.size.small ? 0.8 : this.state === 'on' ? 1.08 : 1;
    this.heard.time = this.flow > 0.3 ? 1 : 0; this.heard.small = this.size.k;
    this.flash = Math.max(0, this.flash - real);
    this.sky.update(real, run.host.renderer.camera.position);
    this.paint(real);
  }

  private paint(real: number): void {
    const d = this.draw, p = this.run.player.pos;
    d.begin(real); d.light = 0.85;
    for (let i = 0; i < WHEELS.length; i++) {
      const w = WHEELS[i];
      if (Math.abs(w.z - p.z) > 34) continue;
      if (w.open) { d.flat(i % 2 ? T.brass_old : T.brass, w.x, TY - 0.44, w.z, w.r, 1.2, this.turns[i]); d.flat(T.iron, w.x, TY - 2.2, w.z, w.r * 0.8, 1, -this.turns[i] * 1.3); } else { d.light = 0.7; d.flat(T.brass, w.x, TY - 0.28, w.z, w.r, 0.8, this.turns[i]); d.light = 0.85; }
      d.at(T.iron, w.x, TY + 0.12, w.z, 1, 0, w.r * 0.14, 0.3, w.r * 0.14);
    }
    for (const a of this.hands) {
      const c = Math.cos(a), s = Math.sin(a), on = this.state === 'on', at = (r: number, y: number, w: number, h: number, dd: number, t: number): void => d.at(t, CX + c * r, TY + y, CZ + s * r, c, s, w, h, dd);
      // a long blade on a boss, tapering, and the light that runs before it
      d.light = 1; d.tint(1.1, 0.9, 0.62);
      at(4.6, 1.15, 8.2, 0.7, 1.15, T.brass); at(11, 1.15, 5.6, 0.6, 0.8, T.brass); at(15.2, 1.15, 3.6, 0.5, 0.5, T.brass); at(-1.8, 1.15, 3, 0.7, 1.3, T.brass); d.plain();
      if (on) for (let i = 1; i < 7; i++) { const b = a + i * 0.075, k = (1 - i / 7) * (0.35 + 0.65 * Math.min(1, this.flow)); d.glowing = 1; d.tint(1.1 * k, 0.36 * k, 0.08 * k); d.at(T.glow, CX + Math.cos(b) * 9.2, TY + 0.05, CZ + Math.sin(b) * 9.2, Math.cos(b), Math.sin(b), 15.4, 0.04, 0.16); d.plain(); }
    }
    if (this.hands.length) { d.light = 1; d.at(T.brass, CX, TY + 0.8, CZ, 1, 0, 2.4, 1.7, 2.4); d.at(T.brass_old, CX, TY + 1.7, CZ, 0.707, 0.707, 1.6, 0.4, 1.6); }
    if (this.gate > 0.03) { d.glowing = 1; for (const [x, z, w] of [[CX - 4, CZ + 18.2, 3], [CX, CZ - 18.6, 2.6]]) for (let i = -3; i <= 3; i++) { d.tint(1.1, 0.6, 0.22); d.at(T.glow, x + i * w / 3, TY + 1.2 * this.gate, z, 1, 0, 0.14, 2.4 * this.gate, 0.14); } d.plain(); }
    d.glow(CX, TY + 0.6, CZ, 6 + this.flash * 12, 0.25 + this.flash * 0.5, 0.17 + this.flash * 0.3, 0.07 + this.flash * 0.1);
    d.glow(p.x, TY + 0.5, p.z, 3.2, 0.24, 0.18, 0.11);
    d.end();
  }

  // --- the rest ---------------------------------------------------------------------------------------------------------------

  override pace(): number { return Math.max(0.05, Math.min(1, this.flow)); }
  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [TY - 6, TY + 40]; }
  override rescue(): Spot { return this.safe ?? this.run.map.at('camp:table'); }
  override beaten(a: Actor): void { a.n.tok = 0; }
  dispose(): void { this.stamp.stop(); this.stamp.dispose(); this.run.player.resize(1); setRun(null); this.run.view.wide = 1; this.band.dispose(); this.draw.dispose(); this.sky.dispose(); }
}
