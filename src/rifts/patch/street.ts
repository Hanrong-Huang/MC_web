// 2, the turning street. You walk round a tower and time walks with you, as in
// the clocktower long ago; but here gravity goes by the clock. From six to
// twelve the street stands on its head: everybody falls to the other one, you,
// the creatures and the houses, one after the other. Bells along the way put the
// hour on or back; the great ones turn it by six. Held, the button takes back the
// last seconds, and with them the hour and the way things fall (steps.ts).
//
// The guards, their time and the batches things are drawn with are the
// clocktower's (rifts/clock).

import { clamp01, damp, smooth } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import { Draw, T } from '../clock/draw';
import { KINDS, Pack, setPack, type FoeId } from '../clock/foes';
import { HOUR, px, pz, R, rnd, sOf } from '../clock/plan';
import { Stop } from '../clock/stop';
import type { Goal } from '../run/Level';
import { RiftUI } from '../run/UI';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Shot } from '../run/View';
import { hearts, Sand, treasure } from './kit';
import { BELLS, EXIT, FIGHTS, FIRST, groundAt, LANES, RUSH, TREAT, TURNERS } from './ring';
import { NightSky } from './sky';
import { air, Stage } from './stage';
import { Steps } from './steps';

const WAVES: Partial<Record<FoeId, number>>[][] = [
  [{ guard: 2 }, { guard: 3, beetle: 1 }, { beetle: 3, guard: 1 }],
  [{ guard: 4 }, { guard: 3, bow: 2 }, { beetle: 4, bow: 2 }],
  [{ guard: 3, beetle: 2 }, { bow: 3, guard: 3 }, { guard: 4, beetle: 3 }],
  [{ guard: 5 }, { beetle: 4, bow: 2 }, { guard: 4, bow: 3 }, { guard: 5, beetle: 4 }],
];
const MOST = 9;

interface Fight { a: number; b: number; lane: number; state: 'wait' | 'on' | 'over' | 'done'; wave: number; t: number; queue: FoeId[]; next: number; k: number }
interface Bell { s: number; lane: number; worth: number; ring: number; rest: number }

export class Street extends Stage {
  readonly air = air([0.045, 0.05, 0.14], [0.012, 0.018, 0.075], [0.2, 0.09, 0.11], [0.3, 0.27, 0.34], [0.56, 0.52, 0.68], [0, 0, 0], 28, 95);
  override tune = 2;
  readonly time = new Steps();
  private stop: Stop;
  override get feat(): Stop { return this.stop; }
  private sand = new Sand();
  /** the button went down since the last frame, and has hold of time */
  private asked = 0; private held = false;
  readonly draw: Draw;
  readonly pack: Pack;
  private sky: NightSky;
  readonly fights: Fight[] = FIGHTS.map(([a, b, lane]) => ({ a, b, lane, state: 'wait', wave: -1, t: 0, queue: [], next: 0, k: 0 }));
  readonly bells: Bell[] = BELLS.map(([s, lane, worth]) => ({ s, lane, worth, ring: 0, rest: 0 }));
  private swung = 9;
  s = 2;
  /** hours the bells still have to put on */
  private owed = 0;
  /** which way things fall here */
  up: 1 | -1 = 1;
  private turnT = 9;
  private turnS = 0;
  private pace_ = 0.05;
  private safe: { s: number; y: number; up: 1 | -1; h: number } = { s: 2, y: LANES[0][0], up: 1, h: FIRST };
  private flat: number[] = TURNERS.map(() => 0);
  private shot: Shot & { kind: 'tower' };
  private wide = false;
  private rush = false;
  private told = 0;
  private houses: number[] = [];
  private heard: Partial<Mood> = { time: 0 };
  private did = { bells: 0, great: 0, over: 0 };

  constructor(run: Run) {
    super(run);
    this.draw = new Draw(run.scene);
    this.sky = new NightSky(run.scene);
    this.pack = new Pack(run, this.time); setPack(run, this.pack);
    this.stop = new Stop(run);
    this.shot = this.frame();
    this.cues = [
      { id: 's-six', when: () => run.t > 1.5 && this.s > 8 && this.did.over === 0, done: () => this.did.over > 0, text: () => m('Walk right and time moves on. From six to twelve the whole street is upside down') },
      { id: 's-back', when: () => this.did.over > 0 && this.s > 30 && this.s < 46 && run.t < 40, done: () => this.s > 47, text: (t) => { if (t) run.ui.glow(true); return m('Walk back past the line, or hold {key} to run time back, and you\'ll come down', { key: RiftUI.press(m('the clock button')) }); } },
      { id: 's-house', when: () => this.s > 71 && this.s < 84 && this.up < 0, done: () => this.s > 88, text: () => m('When its hour comes, a house lies down and you can walk on it. Keep going') },
      { id: 's-bell', when: () => this.s > 94 && this.s < 105 && this.up < 0, done: () => this.did.bells > 0, text: () => m('Hit the bell and an hour goes by') },
      { id: 's-great', when: () => this.fights[1].state === 'on' && this.did.great === 0, done: () => this.did.great > 0, text: () => m('Stand right under the big bell and hit it. Six hours pass at once, and everybody falls') },
      { id: 's-four', when: () => this.lane === 0 && this.s > 127 && this.s < 142, done: () => this.s > 149, text: () => m('These houses lie down at four. One bell moves the clock on an hour, the other moves it back') },
      { id: 's-up', when: () => this.lane === 0 && this.s > 150, done: () => run.player.pos.y > 60, text: () => m('The sky\'s clear above you. Turn the street over and fall up') },
      { id: 's-rush', when: () => this.rush, done: () => this.s > 225, text: () => m('Time runs three times as fast here. Watch the next line') },
    ];
  }

  private frame(): Shot & { kind: 'tower' } {
    this.wide = this.run.host.renderer.camera.aspect < 1;
    return this.wide ? { kind: 'tower', x: 0, z: 0, r: R, dist: 21, lift: 0, rise: 0, fov: 64, wide: 12.5 } : { kind: 'tower', x: 0, z: 0, r: R, dist: 20.5, lift: 0, rise: 0, fov: 42, wide: 17 };
  }

  // --- the hour ----------------------------------------------------------------------------------------

  get h(): number { return this.time.h; }
  /** of the day, 0..12 */
  get day(): number { return ((this.h % 12) + 12) % 12; }
  get lane(): number { return this.run.player.pos.y > 57 ? 1 : 0; }
  private low(): number { return LANES[this.lane][0]; }

  /** A bell was struck. */
  private strike(b: Bell): void {
    const run = this.run;
    if (b.rest > 0) { if (b.worth === 6) run.sfx('flipDud', { vol: 0.5 }); return; }
    b.ring = 1; b.rest = b.worth === 6 ? 2.2 : 0.45;
    this.owed += b.worth;
    if (b.worth === 6) { this.did.great++; run.shake(0.3, 0.12); }
    this.did.bells++;
    run.sfx('hour', { x: px(b.s), y: LANES[b.lane][0] + 5, z: pz(b.s), pitch: b.worth === 6 ? -7 : b.worth > 0 ? 3 : -1 });
  }

  /** Gravity goes by the clock. */
  private turn(back = false): void {
    const run = this.run, p = run.player, want = this.day >= 6 ? -1 : 1;
    if (want === this.up) {
      // (it could not turn you then: just put back after a fall)
      if (p.up !== want && !p.dead && !run.view.moving) { run.flip.ready = true; run.flip.turn(); }
      return;
    }
    this.up = want; this.turnT = 0; this.turnS = this.s;
    if (want < 0) this.did.over++;
    run.sfx(want < 0 ? 'flip' : 'flipBack');
    run.shake(0.25, 0.1);
    if (p.up !== want) { run.flip.ready = true; run.flip.turn(); }
    // (taken back, they go where they came from by themselves: clock/past.ts)
    if (!back) for (const a of run.actors.list) if (!a.dead && a.up !== want) { a.turn(); a.n.fell = 1; a.stun = Math.max(a.stun, 1); this.pack.free(a, 0.4); a.enter('idle'); }
    if (!back) { this.pack.arrows.length = 0; for (const w of this.pack.waves) w.on = false; }
  }

  // --- setting up -------------------------------------------------------------------------------------------

  begin(): void {
    const run = this.run;
    this.done = false;
    this.pack.clear(); this.pack.a = -1e9; this.pack.b = 1e9;
    for (const f of this.fights) { f.state = 'wait'; f.wave = -1; f.queue.length = 0; f.k = 0; }
    this.time.stop(); this.time.set(FIRST); this.time.flow = 0; this.owed = 0; this.asked = 0; this.held = false;
    this.s = 2; this.up = 1; this.turnT = 9; this.rush = false;
    this.safe = { s: 2, y: LANES[0][0], up: 1, h: FIRST };
    for (const b of this.bells) b.ring = b.rest = 0;
    run.view.flat = true;
    run.view.set(this.shot = this.frame());
  }

  // --- each frame ------------------------------------------------------------------------------------------------

  /** Your steps, the hours they are worth, and what carries you over a gap. */
  private walk(dt: number): void {
    const p = this.run.player, now = sOf(p.pos.x, p.pos.z, this.s);
    let ds = now - this.s;
    if (Math.abs(ds) > 2.5 || p.dead) ds = 0;
    this.s = now;
    // the arch into the rush hour strikes twelve
    if (!this.rush && this.lane === 1 && now > RUSH[0] && now < RUSH[1] && ds > 0) { this.rush = true; const to = 12 - this.day; this.owed = to < 0.01 ? 0 : to; this.run.sfx('hour', { pitch: -5 }); }
    else if (this.rush && (now > RUSH[1] || now < RUSH[0] - 1.5)) this.rush = false;
    const by = Math.max(-1, Math.min(1, this.owed)) * Math.min(1, dt * 7) + Math.sign(this.owed) * Math.min(Math.abs(this.owed), dt * 1.5);
    const put = Math.abs(by) > Math.abs(this.owed) ? this.owed : by;
    // (steps taken while it stood still count afterwards)
    if (!this.run.great.on) this.owed -= put; else this.owed += ds / HOUR * (this.rush ? 3 : 1);
    const run = this.run, still = run.great.on, fight = this.fights.some((f) => f.state === 'on');
    this.asked = Math.max(0, this.asked - dt);
    const want = !p.dead && !still && run.host.playing() && (this.asked > 0 || run.holding);
    if (this.time.walk(dt, still ? 0 : ds, this.rush ? 3 : 1, still ? 0 : put, still ? 0 : this.pace_, want, fight)) this.pack.turned();
    else if (this.held && !this.time.back) { this.pack.released(); if (want) run.sfx('flipDud'); }
    this.held = this.time.back;
    if (this.held) this.owed = 0;
    this.turn(this.held);
    // houses that lie flat
    const soles = p.up > 0 ? p.pos.y : p.pos.y + p.box.h;
    for (let i = 0; i < TURNERS.length; i++) {
      const t = TURNERS[i], h = this.day, want = h > t.a - 0.35 && h < t.b ? smooth((h - t.a + 0.35) / 0.35) * smooth((t.b - h) / 0.2) : 0;
      this.flat[i] = damp(this.flat[i], want, 14, dt);
      if (this.flat[i] < 0.72 || p.up !== t.face || Math.abs(now - t.s) > 2.95 || p.vel.y > 0.02) continue;
      const y = LANES[t.lane][t.face > 0 ? 0 : 1], off = (soles - y) * p.up;
      if (off > 0.08 || off < -Math.max(0.5, -p.vel.y * dt * 1.6 + 0.15)) continue;
      p.pos.y = p.up > 0 ? y : y - p.box.h; p.vel.y = 0; p.onGround = true;
      p.clearFall();
    }
    if (p.vel.y < -4) p.clearFall();
    const lane = this.lane, up = p.up, y = LANES[lane][up > 0 ? 0 : 1];
    if (p.onGround && Math.abs(soles - y) < 0.3 && groundAt(now - 2.4, lane, up) && groundAt(now + 2.4, lane, up) && this.owed === 0) { this.safe.s = now; this.safe.y = y; this.safe.up = up; this.safe.h = this.h; }
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if ((run.host.renderer.camera.aspect < 1) !== this.wide) run.view.set(this.shot = this.frame(), 0.4);
    // the picture's middle is that of the lane; through the hole it goes with you
    const lane = LANES[this.lane], mid = p.pos.y > lane[1] + 1 || p.pos.y < lane[0] - 2.5 ? p.pos.y + 1 : (lane[0] + lane[1]) / 2;
    this.shot.rise = damp(this.shot.rise!, mid - p.pos.y - 1.2, 30, real);
    this.walk(real);
    this.turnT += real;
    this.pack.s = this.s; this.pack.y = p.pos.y;
    this.breath(dt);
    this.pack.update(run.great.on ? 0 : this.time.step, dt);
    // a blade that meets a bell rings it
    const age = run.host.renderer.swingAge(), hit = age < this.swung, dir = this.facing();
    this.swung = age;
    for (const b of this.bells) {
      b.ring = Math.max(0, b.ring - real * 0.7); b.rest = Math.max(0, b.rest - real);
      const d = b.s - this.s;
      // (in a crowd you turn to whoever is nearest: under the bell any blow will do)
      if (hit && !p.dead && b.lane === this.lane && Math.abs(d) < (b.worth === 6 ? 2.6 : 2) && d * dir > -1.3) this.strike(b);
    }
    // whoever fell with the street
    for (const a of run.actors.list) if (a.n.fell && a.onGround && !a.dead) {
      a.n.fell = 0;
      run.actors.hit(a, { dmg: 9, x: a.pos.x, z: a.pos.z, push: 0, lift: 3, heavy: true, from: 'world' });
      run.sfx('slam', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.4, pitch: 3 });
    }
    for (let i = 0; i < this.fights.length; i++) this.fight(this.fights[i], WAVES[i], dt);
    this.voice();
    this.sky.update(real, run.host.renderer.camera.position);
    TREAT.forEach(([s, y, up], i) => treasure(run, `t${i + 2}`, { x: px(s), y, z: pz(s) }, real, up));
    this.heard.time = this.time.way;
    this.done = this.fights[3].state === 'done';
    this.paint(real);
  }

  /** 1 looking to the right along the ring */
  private facing(): number { const q = this.s / R, y = this.run.player.yaw; return -Math.sin(y) * Math.cos(q) - Math.cos(y) * Math.sin(q) >= 0 ? 1 : -1; }

  /** The creatures' time is yours (as in the clocktower); a swing or a leap gives them a little. */
  private breath(dt: number): void {
    const run = this.run, p = run.player, swing = run.host.renderer.swingAge() < 0.42 ? 0.8 : 0, up = !p.onGround ? 0.35 : 0;
    this.pace_ = damp(this.pace_, Math.max(0.06, Math.min(1, this.time.flow), swing, this.time.flow < -0.1 ? 0 : up), 14, dt);
    const k = 1 - this.pace();
    if (k > 0) for (const a of run.actors.list) if (a.dead || (!this.held && (a.age < 0.36 || a.n.fell))) a.update(run, dt * k);
  }

  private fight(f: Fight, waves: Partial<Record<FoeId, number>>[], dt: number): void {
    const run = this.run, p = run.player, here = this.lane === f.lane && this.s > f.a + 1.6 && this.s < f.b - 0.6;
    if (f.state === 'wait') { if (here && !p.dead && this.turnT > 0.9) { f.state = 'on'; f.wave = -1; f.t = 0; run.sfx('gate'); this.pack.a = f.a + 0.5; this.pack.b = f.b - 0.5; } return; }
    f.k = damp(f.k, f.state === 'on' ? 1 : 0, 6, dt);
    if (f.state !== 'on') { if (f.state === 'over' && (f.t += dt) > 0.6) { f.state = 'done'; run.sfx('gate'); } return; }
    // nobody leaves while it lasts
    const c = Math.max(f.a + 0.4, Math.min(f.b - 0.4, this.s));
    if (c !== this.s) { p.pos.x = px(c); p.pos.z = pz(c); }
    let left = 0;
    for (const a of run.actors.list) {
      if (a.dead) continue;
      left++;
      const q = this.pack.of(a), w = a.kind.box.w / 2 + 0.25, e = Math.max(f.a + w, Math.min(f.b - w, q));
      if (e !== q) { a.pos.x = px(e); a.pos.z = pz(e); a.n.wall = 0.2; }
    }
    if (f.queue.length) { if ((f.next -= dt) <= 0 && left < MOST && this.turnT > 1) { this.raise(f); f.next = 0.22; } return; }
    if (left > (f.wave >= 0 && f.wave < waves.length - 1 ? 1 : 0)) return;
    if (f.wave < waves.length - 1) {
      const w = waves[++f.wave];
      for (const k of Object.keys(w) as FoeId[]) for (let i = 0; i < w[k]!; i++) f.queue.push(k);
      f.next = 0.2;
    } else { f.state = 'over'; f.t = 0; hearts(run, 8); this.pack.a = -1e9; this.pack.b = 1e9; this.pack.arrows.length = 0; }
  }
  private raise(f: Fight): void {
    const run = this.run, id = f.queue.shift()!;
    let best = f.a + 2, score = -1e9;
    for (let i = 0; i < 9; i++) {
      const s = f.a + 1.5 + (f.b - f.a - 3) * i / 8, d = Math.abs(s - this.s);
      let v = Math.random() * 3 - Math.abs(d - 8) * 0.5 - (d < 4 ? 20 : 0);
      for (const a of run.actors.list) if (!a.dead && Math.abs(this.pack.of(a) - s) < 1.6) v -= 10;
      if (v > score) { score = v; best = s; }
    }
    const y = LANES[f.lane][this.up > 0 ? 0 : 1], a = run.actors.add(KINDS[id], px(best), y, pz(best), this.up, Math.atan2(px(best) - run.player.pos.x, pz(best) - run.player.pos.z));
    for (let i = 0, n = particles.amount(12); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.PUFF, x: a.pos.x, y: y + 0.2 * this.up, z: a.pos.z, vx: Math.cos(u) * 2, vy: 0.8 * this.up, vz: Math.sin(u) * 2, life: 0.6, size: 0.3, grow: 0.7, r: 0.85, g: 0.78, b: 0.65, a: 0.5, drag: 3, outT: 0.45 }); }
    run.sfx('cog', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3, vol: 0.5 });
  }

  private voice(): void { const w = this.time.way; if (w === this.told) return; if (w > 0 && this.told <= 0) this.run.sfx('turnOn', { vol: 0.35 }); else if (w < 0 && this.told >= 0) this.run.sfx('turnBack', { vol: 0.45 }); this.told = w; }

  // --- how it looks ----------------------------------------------------------------------------------------------------

  private paint(real: number): void {
    const d = this.draw, s = this.s, L = LANES[this.lane], [lo, hi] = L;
    d.begin(real);
    d.light = 0.75;
    this.row(d, s, lo, hi, real);
    TURNERS.forEach((t, i) => { if (Math.abs(t.s - s) < 24 && t.lane === this.lane) this.lie(d, t, this.flat[i]); });
    for (const b of this.bells) if (Math.abs(b.s - s) < 24 && b.lane === this.lane) this.bell(d, b, lo, hi);
    for (const f of this.fights) if (f.k > 0.02 && f.lane === this.lane) for (const e of [f.a, f.b]) if (Math.abs(e - s) < 24) {
      d.glowing = 1; d.tint(1.1, 0.62, 0.24);
      for (let i = -2; i <= 2; i++) { const h = (hi - lo) * f.k * (0.6 + 0.4 * rnd(i, 3)); d.box(T.glow, e, this.up > 0 ? lo + h / 2 : hi - h / 2, R + i * 0.8, 0.12, h, 0.12); }
      d.plain();
    }
    this.line(d, s, lo, hi);
    this.dial(d, s, (lo + hi) / 2);
    this.pack.draw(d); d.plain();
    this.feat.draw(d, s, R, false); this.sand.draw(d, this.time, this.run.player.pos, !this.run.player.dead, { s, r: R + 0.75 });
    if (this.done) d.glowAt(EXIT, lo + 1.5, R, 3, 0.6, 0.45, 0.2);
    d.glowAt(s, this.run.player.pos.y + 1, R + 1.4, 2.4, 0.22, 0.16, 0.12);
    d.end();
  }

  /** A row of toy houses behind the street. When gravity turns they tip over one
   *  by one, from where you are outward. */
  private row(d: Draw, s: number, lo: number, hi: number, dt: number): void {
    const n0 = Math.floor((s - 23) / HOUSE), n1 = Math.floor((s + 23) / HOUSE);
    for (let n = n0; n <= n1; n++) {
      const i = ((n % 64) + 64) % 64, at = (n + 0.5) * HOUSE, late = Math.abs(at - this.turnS) * 0.045, want = this.turnT > late ? (this.up > 0 ? 0 : 1) : this.up > 0 ? 1 : 0;
      this.houses[i] = damp(this.houses[i] ?? want, want, 7, dt);
      this.house(d, n + this.lane * 40, at, lo, hi, this.houses[i]);
    }
  }
  /** `k` 0 on its feet .. 1 on its head; it swings round the middle of the lane. */
  private house(d: Draw, n: number, s: number, lo: number, hi: number, k: number): void {
    const a = rnd(n, 1), b = rnd(n, 2), c = Math.floor(rnd(n, 3) * COL.length), w = 3.4 + a * 1.4, h = 3.2 + Math.floor(b * 3) * 1.3, q = k * Math.PI, cs = Math.cos(q), sn = Math.sin(q), mid = (lo + hi) / 2, r = R + 5.6 + rnd(n, 4) * 0.8;
    const put = (t: number, x: number, y: number, z: number, W: number, H: number, D: number, tilt = 0): void => { const y0 = y - 5; d.box(t, s + x * cs - y0 * sn, mid + x * sn + y0 * cs, r + z, W, H, D, q + tilt); };
    if (rnd(n, 5) < 0.18) { // only marked out in pencil so far
      d.tint(0.5, 0.5, 0.56);
      for (const u of [-1, 1]) { put(T.glow, u * w / 2, h / 2, 0, 0.07, h, 0.07); put(T.glow, 0, u > 0 ? h : 0.04, 0, w, 0.07, 0.07); put(T.glow, u * w / 4, h + 0.9, 0, w * 0.64, 0.07, 0.07, -u * 0.7); }
      d.plain(); return;
    }
    const [R1, G1, B1] = COL[c];
    d.tint(R1, G1, B1); put(T.wax, 0, h / 2, 0.6, w, h, 2.6);
    d.tint(1.1, 0.36, 0.28); if (n % 3 === 0) d.tint(0.4, 0.55, 0.85);
    for (const u of [-1, 1]) put(T.wax, u * w * 0.27, h + 0.72, 0.4, w * 0.72, 0.42, 3.2, -u * 0.72);
    d.tint(R1, G1, B1); put(T.wax, 0, h + 0.4, 0.7, w * 0.62, 1.1, 2.2, 0); // (the gable)
    d.plain(); d.tint(0.5, 0.32, 0.2); put(T.case, -w * 0.22, 0.75, -0.75, 0.9, 1.5, 0.16);
    const lit = rnd(n, 6) < 0.8;
    for (let y = 0; y < Math.floor(h / 1.4); y++) for (const u of [-0.26, 0.24]) {
      if (y === 0 && u < 0) continue;
      d.glowing = lit ? 0.95 : 0.1; d.tint(lit ? 1.35 : 0.4, lit ? 0.95 : 0.42, lit ? 0.42 : 0.5); put(T.glow, u * w, 1 + y * 1.4, -0.72, 0.62, 0.72, 0.1);
    }
    d.plain();
    if (lit) { const y0 = 1.6 - 5; d.glowAt(s + 0.24 * w * cs - y0 * sn, mid + 0.24 * w * sn + y0 * cs, r - 1.4, 1.4, 0.24, 0.15, 0.06); }
  }

  /** A house that comes down on its back over a gap: its wall is the way across. */
  private lie(d: Draw, t: { s: number; lane: number; face: 1 | -1 }, k: number): void {
    const [lo, hi] = LANES[t.lane], y = t.face > 0 ? lo : hi, f = t.face, a = (1 - k) * 1.5, len = 5.3, on = k > 0.72;
    // hinged at the near end: from upright, against the wall, to flat
    const cs = Math.cos(a), sn = Math.sin(a), x0 = t.s - len / 2, at = (x: number, z: number, W: number, H: number, D: number, T0: number, r: number): void => { d.box(T0, x0 + x * cs - z * sn * -1, y - f * (z * cs) + f * x * sn - 0, R + r, W, H, D, f * a); };
    d.light = 0.9; d.tint(on ? 1.1 : 0.75, on ? 0.86 : 0.7, on ? 0.6 : 0.72); at(len / 2, 0.3, len, 0.6, 3.4, T.wax, 0.1);
    d.tint(1.05, 0.4, 0.3); at(len / 2, 0.9, len * 0.86, 0.6, 2.6, T.wax, 0.1);
    d.plain(); d.glowing = on ? 0.9 : 0.3; d.tint(1.3, 0.92, 0.4);
    for (const q of [0.28, 0.72]) at(len * q, 0.02, 0.8, 0.1, 0.8, T.glow, -0.9);
    d.plain(); d.light = 0.75;
    if (on) d.glowAt(t.s, y + f * 0.3, R - 1.4, 1.6, 0.3 * k, 0.2 * k, 0.08 * k);
  }

  private bell(d: Draw, b: Bell, lo: number, hi: number): void {
    const big = b.worth === 6, y = (lo + hi) / 2, r = R + 1.2, sw = Math.sin(b.ring * 22) * b.ring * 0.4, k = big ? 1.5 : 0.85;
    d.light = 1;
    // a rope from above to below, so it can be struck from either street
    d.box(T.brass_old, b.s, y, r + 0.3, 0.14, hi - lo, 0.14);
    for (const u of [lo + 0.4, hi - 0.4]) { d.box(T.brass, b.s, u, r + 0.3, 0.5, 0.5, 0.5); d.glowAt(b.s, u, r, 0.8, 0.45, 0.3, 0.12); }
    d.tint(1.15, 1.05, 0.9);
    for (const f of [1, -1]) { d.box(T.brass, b.s + sw * f, y + f * 0.5 * k, r, 1.5 * k, 0.9 * k, 1.5 * k, sw); d.box(T.brass, b.s + sw * f * 1.6, y + f * 1.05 * k, r, 1.95 * k, 0.32 * k, 1.95 * k, sw); }
    d.plain();
    // what it is worth: one tick, or a whole half turn
    d.glowing = 1;
    if (big) { d.tint(1.3, 0.5, 0.2); for (const f of [1, -1]) { d.box(T.glow, b.s, y + f * 0.45, r - 1.25, 0.16, 0.9, 0.08); for (const u of [-1, 1]) d.box(T.glow, b.s + u * 0.24, y + f * 0.8, r - 1.25, 0.62, 0.15, 0.08, -u * f * 0.8); } }
    else { d.tint(1.2, 0.9, 0.4); d.box(T.glow, b.s, y, r - 0.8, 0.74, 0.14, 0.08); if (b.worth > 0) d.box(T.glow, b.s, y, r - 0.8, 0.14, 0.74, 0.08); }
    d.plain(); d.light = 0.75;
    if (b.ring > 0) d.glowAt(b.s, y, r - 1, 2 + (1 - b.ring) * 5 * k, b.ring * 0.7, b.ring * 0.5, b.ring * 0.2);
  }

  /** Where on the way gravity will turn, both ahead and behind. */
  private line(d: Draw, s: number, lo: number, hi: number): void {
    const by = this.rush ? 3 : 1;
    for (const j of [-1, 0, 1, 2]) {
      const h = (Math.floor(this.h / 6) + j) * 6, x = s + (h - this.h) * HOUR / by;
      if (Math.abs(x - s) > 21 || (this.rush && x > RUSH[1])) continue;
      const over = (((h / 6) % 2) + 2) % 2 === 1, k = 0.55 + 0.45 * clamp01(1 - Math.abs(x - s) / 14), q = this.sky.time * 1.2 % 1; // over: past it, on its head
      d.glowing = 1; d.tint(over ? 0.55 * k : 1.2 * k, over ? 0.65 * k : 0.7 * k, over ? 1.4 * k : 0.3 * k);
      for (let i = 0; i < 11; i++) d.box(T.glow, x, lo + 0.45 + i * (hi - lo - 0.9) / 10, R + 1.6, 0.1, 0.5, 0.1);
      for (let i = 0; i < 3; i++) for (const u of [-1, 1]) { const y = lo + 2 + ((i / 3 + (over ? q : 1 - q)) % 1) * (hi - lo - 4); d.box(T.glow, x + u * 0.42, y, R + 1.5, 0.95, 0.16, 0.1, (over ? -1 : 1) * u * 0.75); }
      d.plain();
      d.glowAt(x, (lo + hi) / 2, R + 1.5, 3.4, over ? 0.1 : 0.26, over ? 0.13 : 0.15, over ? 0.34 : 0.05);
    }
  }

  /** The hour, on a dial that goes with you in the sky. */
  private dial(d: Draw, s: number, y: number): void {
    const r = R + 9.5, S = s, rad = 4.3, a = this.h / 12 * 6.2832;
    d.glowing = 0.75;
    for (let i = 0; i < 12; i++) { const q = i / 12 * 6.2832, late = i >= 6, big = i % 6 === 0; if (big) d.tint(1.5, 1.2, 0.7); else if (late) d.tint(0.42, 0.5, 1.05); else d.tint(1, 0.72, 0.36); d.box(T.glow, S + Math.sin(q) * rad, y + Math.cos(q) * rad, r, big ? 0.36 : 0.2, big ? 0.9 : 0.5, 0.1, -q); }
    d.tint(1.3, 1.1, 0.8); d.box(T.glow, S + Math.sin(a) * 1.4, y + Math.cos(a) * 1.4, r - 0.1, 0.34, 3, 0.1, -a);
    const b = this.h * 6.2832; d.tint(0.9, 0.8, 0.65); d.box(T.glow, S + Math.sin(b) * 2, y + Math.cos(b) * 2, r - 0.1, 0.18, 4.2, 0.1, -b);
    d.plain();
  }

  // --- what the run asks ---------------------------------------------------------------------------------------------------

  override goal(): Goal | null {
    if (this.fights.some((f) => f.state === 'on')) return { id: 'fight', text: m('Beat them all to open the way') };
    if (this.done) return null;
    const over = this.lane === 0, end = over ? 153.5 : EXIT, s = Math.min(end, this.s + 11);
    if (over && this.s > 149.5) return { id: 's-up', text: m('Turn the street over and fall up to the next one'), at: { x: px(153.5), y: LANES[1][0], z: pz(153.5) }, straight: true };
    return { id: over ? 's-1' : 's-2', text: over ? m('Go round the tower, on whichever street is underfoot') : m('Carry on along the upper alley'), at: { x: px(s), y: this.run.player.pos.y, z: pz(s) }, left: Math.max(0, end - this.s), straight: true };
  }

  /** Held, time runs back. */
  override ability(): boolean { if (this.run.view.moving || this.run.great.on) return false; if (this.time.sand <= 0.05) { this.run.sfx('flipDud'); return false; } this.asked = 0.1; return true; }
  override get charged(): boolean { return this.time.sand > 0.05; }
  override get glyph(): string { return 'clock'; }
  override pace(): number { return this.held ? 0 : Math.min(1, this.pace_); }
  override mood(): Partial<Mood> { return this.heard; }
  /** (Only by the hole at the end of the first lane is there a way from one to the other: a fall anywhere else ends before the next street.) */
  override bounds(): [number, number] { return this.s < 149 ? [31, 56] : this.s > 157.5 ? [58, 88] : [31, 88]; }
  override rescue(): Spot & { up?: 1 | -1 } {
    const f = this.safe;
    // (hours that were stopped or taken back are missing at the next house or line: whoever fell for it is given them)
    const day = ((f.h % 12) + 12) % 12, due = this.due(f.s);
    this.time.set(f.h + (due !== null && due > day && due - day < 6 ? due - day : 0)); this.owed = 0; this.up = f.up; this.turnT = 9; this.s = f.s;
    return { x: px(f.s), y: f.y, z: pz(f.s), yaw: -f.s / R, up: f.up };
  }
  /** The hour it is at s when you have only walked there, where the way needs it. */
  private due(s: number): number | null { return s < 96 ? FIRST + (s - 2) / HOUR : this.safe.y > 57 && s > RUSH[0] && s < RUSH[1] ? (s - RUSH[0]) * 3 / HOUR : null; }
  override beaten(a: Actor): void { a.n.tok = 0; this.time.give(0.8); }
  dispose(): void { this.feat.stop(); this.run.view.flat = false; this.pack.clear(); this.draw.dispose(); this.sky.dispose(); }
}
const HOUSE = 5.6;
const COL: [number, number, number][] = [[1.05, 0.62, 0.42], [0.62, 0.82, 0.95], [1.1, 0.95, 0.55], [0.7, 0.9, 0.62], [0.95, 0.72, 0.82], [1.05, 1, 0.92]];
