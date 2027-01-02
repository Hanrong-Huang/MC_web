// 6, the last block. The yard where the child stopped, all of it only drawn, and
// the Patchwork in the middle, the one thing here that has colours. This keeps
// the place, the view and the rule each stage of the fight wants; what the
// Patchwork does is patchwork.ts, its tail tail.ts, the way through its chest
// heart.ts, and what comes after it finish.ts.

import { share, turnTo } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import { Signs } from '../city/signs';
import { Draw, T } from '../clock/draw';
import { Heave } from '../city/heave';
import { Pack } from '../city/foePack';
import { Stop } from '../clock/stop';
import { Time } from '../clock/time';
import { Stamp } from '../giant/stamp';
import { Flight } from '../ink/flight';
import type { Feat } from '../run/Great';
import { Size } from '../giant/size';
import '../giant/giant.css';
import { Blots } from '../ink/blots';
import { field } from '../ink/foes';
import { INK_U } from '../ink/wash';
import type { Actor } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import type { Air, Goal } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { Brush } from './brush';
import { Finish } from './finish';
import { Heart } from './heart';
import { hearts, Sand } from './kit';
import { Patchwork } from './patchwork';
import { air, Stage } from './stage';
import { Tail } from './tail';
import { G, GAP, LID, WIDE, X, Z } from './yard';
import { turned } from '../clock/turned';

const PAPER = [0.835, 0.765, 0.625];
const LIDS: [number, number, number][] = [];
for (let i = -5; i <= 5; i++) for (let k = -5; k <= 5; k++) if (Math.hypot(i, k) < 5.6) LIDS.push([i * 4, k * 4, Math.abs(Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1]);

/** what each stage after the first is called, and what it comes from */
const NEXT: [Msg, Msg][] = [[m('The Tail'), m('It\'s a brush, full of ink')], [m('The Clock in Its Chest'), m('That clock in there? It put it there itself')], [m('Out of Breath'), m('Its heart is a gear')]];

export class Last extends Stage {
  private paper: Air = air(PAPER, PAPER.map((v) => v * 1.02), PAPER.map((v) => v * 1.01), [0.52, 0.5, 0.46], [1, 0.97, 0.92], [0.5, 0.46, 0.4], 60, 150, [-0.35, 0.8, 0.4]);
  private inside: Air = air([0.05, 0.025, 0.02], [0.03, 0.02, 0.03], [0.1, 0.05, 0.03], [0.36, 0.26, 0.2], [0.5, 0.36, 0.26], [0, 0, 0], 26, 60);
  private bright: Air = air([0.7, 0.8, 0.88], [0.2, 0.46, 0.86], [0.86, 0.8, 0.68], [0.42, 0.43, 0.47], [0.78, 0.8, 0.84], [0.95, 0.78, 0.54], 70, 190, [-0.45, 0.62, 0.5]);
  private now: Air;
  override tune = 4;
  readonly draw: Draw;
  readonly signs: Signs;
  readonly brush: Brush;
  readonly size: Size;
  readonly body: Patchwork;
  readonly tail: Tail;
  readonly heart: Heart;
  readonly end: Finish;
  private blots: Blots;
  /** the great one of each stage, and the sand of the third */
  private readonly great: Feat[];
  readonly time = new Time(); private sand = new Sand(); private asked = 0; private told = 1;
  state: 'ask' | 'fight' | 'heart' | 'end' = 'ask';
  /** the lid over the yard: 1 there .. 0 fallen */
  private lid = 1;
  private lidT = 0;
  private to: number | null = null;
  private busy = false; private gone = false;
  private safe: Spot | null = null;
  private heard: Partial<Mood> = {};
  private did = { ink: 0, small: 0 };

  constructor(run: Run) {
    super(run);
    this.now = air(PAPER, PAPER, PAPER, PAPER, PAPER, PAPER, 60, 150);
    this.mix(this.paper, this.paper, 0);
    this.draw = new Draw(run.scene);
    this.signs = new Signs(run.scene, 1);
    this.brush = new Brush(run);
    this.size = new Size(run);
    this.blots = new Blots(run); field.run = run; field.blots = this.blots;
    this.body = new Patchwork(run, this.signs);
    this.tail = new Tail(run, this.body, this.blots);
    this.heart = new Heart(run, this.draw);
    this.great = [new Heave(run, new Pack(run), () => true, [G, LID]), new Flight(run), new Stop(run), new Stamp(run, this.size)];
    this.end = new Finish(run, this.body);
    this.body.hearts = (n) => hearts(run, n);
    this.body.onShift = (n) => this.next(n);
    this.brush.landed = (x, y) => this.tail.inked(x, y);
    const b = this.body, key = { key: RiftUI.key() }, light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; }, at = (n: number): boolean => this.state === 'fight' && b.phase === n;
    this.cues = [
      { id: 'l-leap', when: () => at(1) && b.log.thrown === 0, done: () => b.log.thrown > 0, text: (t) => light(t ? m('It\'s jumping. Tap to turn over while it\'s in the air, and it lands on its back') : m('It\'s jumping. Press {key} while it\'s in the air, and it lands on its back', key), t) },
      { id: 'l-belly', when: () => at(1) && b.state === 'belly' && b.hp === b.maxHp, done: () => b.hp < b.maxHp, text: () => m('Its belly\'s soft. Hit it now') },
      { id: 'l-tail', when: () => at(2) && this.tail.log.held === 0, done: () => this.tail.log.held > 0, text: (t) => light(t ? m('When its tail gets stuck in the ground, tap the brush. With some colour on it, you can hit it') : m('When its tail gets stuck in the ground, press {key}. With some colour on it, you can hit it', key), t) },
      { id: 'l-clock', when: () => at(3) && b.log.opens < 4 && b.state !== 'bare', done: () => b.log.opens > 3 || this.time.spent > 1.5 && b.state === 'bare', text: (t) => light(m('Run round it to the right. Every step turns its clock back, and holding {key} is faster. When all the marks glow, its chest opens', { key: RiftUI.press(m('the clock button')) }), t) },
      { id: 'l-gasp', when: () => at(4) && this.heart.taken < 2 && b.state === 'gape', done: () => this.state === 'heart', text: (t) => light(t ? m('It\'s gasping. Tap to shrink and get into the light') : m('It\'s gasping. Press {key} to shrink and get into the light', key), t) },
      { id: 'l-hole', when: () => this.state === 'heart' && this.heart.taken === 0 && run.player.pos.z > this.heart.z - 9, done: () => run.player.pos.z < this.heart.z - 9, text: () => m('Shrink to fit through the hole under the yellow block') },
      { id: 'l-cog', when: () => this.state === 'heart' && this.heart.close && this.size.small, done: () => !this.size.small, text: (t) => light(m('Grow, and knock the gear out'), t) },
      { id: 'l-take', when: () => this.state === 'end' && this.end.state === 'offer', done: () => this.end.state !== 'offer', text: () => m('It\'s holding out the last block. Take it') },
      { id: 'l-place', when: () => this.state === 'end' && this.end.state === 'carry', done: () => this.end.state !== 'carry', text: () => m('Put it where there\'s one missing') },
      { id: 'l-orb', when: () => b.spent && this.end.state === 'little', done: () => this.end.state !== 'little', text: (t) => (t ? m('It wants to come with you. Tap to throw the orb of light') : m('It wants to come with you. Attack to throw the orb of light')) },
    ];
  }

  // --- setting up ------------------------------------------------------------------------------------------

  begin(): void {
    const run = this.run, bag = run.save.bag ??= {}, n = Math.min(5, Math.max(1, bag.last ?? 1));
    this.gone = false; this.busy = false; this.done = false; this.to = null; this.tune = 4;
    run.player.untouchable = false;
    this.size.reset(); this.size.held = false; this.brush.off(); this.blots.clear(); this.signs.clear(); this.tail.show(false); this.heart.leave();
    this.end.reset();
    this.lid = n === 1 ? 1 : 0; this.lidT = 9;
    INK_U.uInk.value.set(2, 0, 0, 0); INK_U.uInkBox.value.set(X, Z, -30, 0);
    run.view.wide = 1; run.view.lean.x = run.view.lean.z = 0;
    run.view.set(null, 0); this.safe = null;
    this.body.begin(Math.min(4, n), !!bag.met);
    this.heart.taken = bag.last === 4 && bag.half ? 1 : 0;
    if (this.heart.taken) this.body.hp -= this.body.maxHp / 8;
    if (n === 5) { this.body.hp = 0; this.body.phase = 4; this.body.enter('gone'); this.state = 'end'; this.end.heap(this.body.x, this.body.z, true); } else this.state = 'ask';
  }

  private shot(n: number): Shot | null {
    const tall = this.run.host.renderer.camera.aspect < 1;
    return n === 2 ? { kind: 'side', yaw: 0, on: { x: X, z: Z }, dist: tall ? 24 : 19.5, lift: 1.8, rise: 2.4, fov: 42, wide: 17, tall: 60 } : n === 3 ? { kind: 'top', yaw: 0, dist: tall ? 25 : 23, pitch: -0.95, fov: 46, wide: 20, tall: 58 } : null;
  }
  /** A stage is over: the light changes, and the way you see it. */
  private next(n: number): void {
    const run = this.run, bag = run.save.bag ??= {};
    bag.last = n; this.to = n;
    run.ui.act(NEXT[n - 2][0], NEXT[n - 2][1], 2.4);
    this.tail.show(false); this.brush.off(); this.blots.clear(); this.size.reset();
    for (const a of run.actors.list) if (!a.dead && a !== this.body.actor) run.actors.lost(a);
    if (n === 2) { this.lidT = 0; if (run.player.up < 0) { run.flip.ready = true; run.flip.turn(); run.sfx('flipBack'); } }
  }

  override get feat(): Feat { return this.great[Math.max(0, Math.min(3, (this.state === 'heart' ? 4 : this.body.phase || 1) - 1))]; }
  override get feats(): Feat[] { return this.great; }
  override goal(): Goal | null {
    const b = this.body, e = this.end, at = { x: b.x, y: G, z: b.z };
    if (this.state === 'ask') return { id: 'last', text: m('Go to the Patchwork in the middle of the yard'), at };
    if (this.state === 'heart') return this.heart.out ? null : { id: 'heart', text: m('Get in through its chest and knock the gear out'), at: this.run.map.all('heart:cog')[Math.max(0, this.heart.at)], straight: true };
    if (this.state === 'fight') return b.phase === 1 ? { id: 'l1', text: m('Put it on its back: turn over while it\'s jumping'), at, foe: true, straight: true } : b.phase === 2 ? { id: 'l2', text: m('Ink its tail while it\'s stuck, then hit it'), at: { x: this.tail.x, y: G, z: Z }, foe: true, straight: true } : b.phase === 3 ? { id: 'l3', text: b.state === 'bare' ? m('Its chest is open. Hit it now') : m('Run round it to the right. Its clock goes back and its chest opens'), at, foe: true, straight: true } : b.phase === 4 ? { id: 'l4', text: b.state === 'gape' ? m('Shrink, and into the light') : m('Hold on until it\'s out of breath'), at: b.state === 'gape' ? { x: b.mouth.x, y: G, z: b.mouth.z } : at, foe: true, straight: true } : null;
    if (e.state === 'offer') return { id: 'take', text: m('Take the last block'), at };
    if (e.state === 'carry') return { id: 'put', text: m('Put it where there\'s one missing'), at: { x: GAP.x + 0.5, y: G, z: GAP.z + 2.5 } };
    return null;
  }

  // --- the key --------------------------------------------------------------------------------------------------

  private get rule(): number { return this.state === 'heart' ? 4 : this.state === 'fight' ? this.body.phase : 0; }
  override ability(): boolean | null {
    const n = this.rule;
    if (n === 1) return null;
    if (n === 2) { const ok = this.brush.use(); if (ok) this.did.ink++; return ok; }
    if (n === 3) { if (this.time.sand <= 0.05) { this.run.sfx('flipDud'); return false; } this.asked = 0.13; return true; }
    if (n === 4) { const ok = this.size.turn(); if (ok) this.did.small++; return ok; }
    return false;
  }
  override get charged(): boolean { const n = this.rule; return n === 1 ? this.run.flip.ready : n === 2 ? this.brush.ink > 0 : n === 3 ? this.time.sand > 0.3 : n === 4 && !this.size.held; }
  override get glyph(): string { const n = this.rule; return n === 2 ? 'ink' : n === 3 ? 'clock' : n === 4 ? (this.size.small ? 'giant-big' : 'giant-small') : 'flip'; }

  // --- each frame ----------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, b = this.body;
    this.draw.begin(real); this.draw.light = 1;
    // the side view is always sure where a throw should go
    this.brush.target = this.tail.on && this.tail.state !== 'gone' ? this.tail : null;
    if (this.to !== null && b.t > 0.55) { const n = this.to; this.to = null; run.view.set(this.shot(n), 1.3); if (n === 2) this.tail.show(true); }
    if (this.state === 'ask') {
      const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z);
      b.omen = p.dead ? 0 : Math.max(0, Math.min(1, (22 - d) / 10));
      if (d < 12 && !p.dead && run.t > 0.6) { this.state = 'fight'; b.wake(); run.ui.title(b.name, m('It doesn\'t want to be finished')); (run.save.bag ??= {}).met = 1; const n = run.save.bag.last ?? 1; if (n === 2 || n === 3) this.to = n; b.omen = 1; }
    }
    if (this.state === 'fight') { this.tail.update(b.phase === 2 && b.state !== 'shift' ? dt : 0); this.slip(); }
    this.asked = Math.max(0, this.asked - real);
    { const t = this.time; if (this.rule === 3) { t.run(real, !p.dead && run.host.playing() && !run.great.on && (this.asked > 0 || run.holding), true); } else t.stop(); const way = this.rule === 3 && t.back ? -1 : 1; if (way !== this.told) this.told = turned(run, way, this.told); b.back = this.rule === 3 && t.back; }
    b.update(dt);
    if (b.state === 'fall' && this.state !== 'end') { (run.save.bag ??= {}).last = 5; this.state = 'end'; this.end.heap(b.x, b.z, false); for (const a of run.actors.list) if (!a.dead) run.actors.lost(a); }
    if (this.state === 'heart') { this.heart.update(dt, this.size.small); if (this.heart.out && !this.busy) void this.go(false); }
    if (this.state === 'end') { this.end.update(real, this.draw); this.done = this.end.state === 'out'; if (this.done || this.end.state === 'sealed') this.tune = 5; }
    this.size.update(real); this.blots.update(dt); this.signs.update(dt, real);
    this.brush.update(real, this.rule === 2);
    this.keep(real);
    // where to look from above: between the two of you
    const seen = run.view.shot, top = seen?.kind === 'top';
    // the picture goes round with you: you are always on the near side of it, and never behind it
    if (seen?.kind === 'top' && !p.dead) { const dx = p.pos.x - b.x, dz = p.pos.z - b.z, d = Math.hypot(dx, dz); if (d > 1.8) { const to = turnTo(seen.yaw, Math.atan2(dx, dz)); seen.yaw += to * share(Math.min(7, d * 1.4), real); } }
    run.view.lean.x = top ? (b.x - p.pos.x) * 0.42 : 0; run.view.lean.z = top ? (b.z - p.pos.z) * 0.42 : 0;
    this.look();
    this.paint();
    this.heard.small = this.size.k; this.heard.inside = this.state === 'heart' ? 1 : 0; this.heard.colour = this.state === 'end' ? this.end.day : this.tail.colour; this.heard.time = b.phase === 3 ? (b.state === 'bare' || this.time.back ? -1 : 1) : 1;
  }

  /** Nobody falls off the yard; and the lid is a floor to whoever hangs there. */
  private keep(dt: number): void {
    const p = this.run.player;
    if (this.state === 'heart' || this.end.free) return;
    const dx = p.pos.x - X, dz = p.pos.z - Z, l = Math.hypot(dx, dz), r = WIDE - 0.4;
    if (l > r) { p.pos.x = X + dx / l * r; p.pos.z = Z + dz / l * r; const v = (p.vel.x * dx + p.vel.z * dz) / l; if (v > 0) { p.vel.x -= v * dx / l; p.vel.z -= v * dz / l; } }
    // it is solid
    const b = this.body;
    if (this.state === 'fight' && b.phase !== 2 && b.state !== 'thrown' && b.state !== 'leap' && b.state !== 'roll' && Math.abs(p.pos.y - b.y) < 4) {
      const ex = p.pos.x - b.x, ez = p.pos.z - b.z, e = Math.hypot(ex, ez) || 1, near = b.phase === 4 ? 2 : 2.7;
      if (e < near) { const out = Math.min(near - e, dt * 9); p.pos.x += ex / e * out; p.pos.z += ez / e * out; }
    }
    if (p.up < 0 && this.lid > 0.5) { const soles = p.pos.y + p.box.h; if (soles >= LID - 0.02 && p.vel.y <= 0.02) { p.pos.y = LID - p.box.h; p.vel.y = 0; p.onGround = true; p.clearFall(); if (this.run.flip.since > 0.12) this.run.flip.refill(); if (this.run.combat.slam) this.run.combat.update(0); } } // (no block is there: what looks for ground under you is told)
    if (p.up > 0 && p.onGround) this.safe = { x: p.pos.x, y: G, z: p.pos.z, yaw: p.yaw };
    this.lidT += dt;
    if (this.lidT < 9) this.lid = this.lidT < 0.4 ? 1 : 0;
  }

  // --- into its chest and out ------------------------------------------------------------------------------------------------

  private slip(): void {
    const b = this.body, p = this.run.player;
    if (b.state !== 'gape' || this.busy || p.dead) return;
    const g = b.mouth;
    if (this.size.small && Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 1.25) void this.go(true);
  }
  private async go(inward: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const run = this.run, p = run.player, b = this.body;
    this.size.held = true; p.untouchable = true;
    run.sfx(inward ? 'shrink' : 'grow', { pitch: 3 });
    if (inward) b.entered();
    await run.host.cover(0.2);
    if (this.gone || p.dead || !this.busy) { p.untouchable = false; this.size.held = false; void run.host.lift(0.2); return; }
    if (inward) {
      b.list(false); run.actors.clear();
      this.state = 'heart';
      this.put(this.heart.enter());
      this.size.set(0.25);
    } else {
      const half = this.heart.taken;
      this.heart.leave(); run.actors.clear();
      this.state = 'fight';
      const g = b.mouth, u = Math.atan2(g.x - b.x, g.z - b.z);
      this.put({ x: g.x + Math.sin(u) * 2.2, y: G + 0.8, z: g.z + Math.cos(u) * 2.2, yaw: Math.atan2(Math.sin(u), Math.cos(u)) });
      p.vel.x = Math.sin(u) * 6; p.vel.y = 6; p.vel.z = Math.cos(u) * 6;
      this.size.set(1);
      b.left(); hearts(run, 6);
      (run.save.bag ??= {}).half = half < 2 ? 1 : 0;
      b.hurt(half >= 2 ? 999 : b.maxHp / 8);
    }
    run.host.arrive();
    this.busy = false; this.size.held = false;
    void run.host.lift(0.25);
    window.setTimeout(() => { p.untouchable = false; }, 700);
  }
  private put(s: Spot): void {
    const run = this.run, p = run.player;
    for (let dz = -2; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) run.world.ensureChunk(Math.floor(s.x / 16) + dx, Math.floor(s.z / 16) + dz);
    p.pos = { x: s.x, y: s.y + 0.01, z: s.z }; p.vel = { x: 0, y: 0, z: 0 }; p.yaw = s.yaw ?? 0; p.pitch = 0; p.clearFall();
    run.view.set(null, 0); run.view.cut();
  }

  // --- how it looks --------------------------------------------------------------------------------------------------------------

  private mix(a: Air, b: Air, k: number): void {
    const o = this.now;
    for (const c of ['fog', 'top', 'low', 'ambient', 'sky', 'key'] as const) o[c].copy(a[c]).lerp(b[c], k);
    o.dir.copy(a.dir).lerp(b.dir, k).normalize(); o.near = a.near + (b.near - a.near) * k; o.far = a.far + (b.far - a.far) * k;
  }
  /** Light of the place: paper, the glow in its chest, or day. */
  get air(): Air { return this.state === 'heart' ? this.inside : this.now; }
  private look(): void {
    const u = INK_U.uInk.value, box = INK_U.uInkBox.value;
    u.x = this.state === 'heart' ? 0 : 2;
    if (this.state === 'end' && this.end.flood > 0) { box.x = this.end.fx; box.y = this.end.fz; box.z = this.end.flood; if (this.end.flood > 80) u.x = 0; } else { box.x = X; box.y = Z; box.z = -30; }
    this.mix(this.paper, this.bright, this.state === 'end' ? this.end.day : 0);
  }

  private paint(): void {
    const d = this.draw, b = this.body, run = this.run, p = run.player.pos;
    d.plain(); d.light = 1;
    if (this.lidT < 4 || this.lid > 0) {
      for (const [x, z, r] of LIDS) {
        const t = this.lidT < 4 ? Math.max(0, this.lidT - 0.35 - r * 0.7) : 0;
        if (t > 1.3) continue;
        const odd = ((x + z) / 4) & 1; d.glowing = 0.75; d.tint(odd ? 0.62 : 0.74, odd ? 0.55 : 0.66, odd ? 0.44 : 0.53);
        d.at(T.glow, X + x, LID + 0.35 - t * t * 13, Z + z, Math.cos(t * r * 2), Math.sin(t * r * 2), 3.9, 0.6, 3.9, t * (r - 0.5) * 3);
      }
      d.plain();
    }
    if (this.state === 'fight') {
      this.tail.draw(d);
      if (b.state === 'gape') { const g = b.mouth; d.glow(g.x, G + 0.8, g.z, 2 + Math.sin(run.t * 5) * 0.15, 0.3, 0.17, 0.05); d.glow((g.x + b.x) / 2, G + 2.4, (g.z + b.z) / 2, 1.5, 0.2, 0.12, 0.04, 2); if (particles.room(0.6) && Math.random() < 0.4) particles.add({ kind: P.PIXEL, x: g.x + (Math.random() - 0.5) * 2, y: G + 0.2, z: g.z + (Math.random() - 0.5) * 2, vx: (b.x - g.x) * 0.4, vy: 1.4, vz: (b.z - g.z) * 0.4, life: 0.9, size: 0.070, grow: 0.02, r: 1, g: 0.7, b: 0.3, outT: 0.4 }); }
      if (b.phase === 3) this.clock(d);
      // the arm that comes round is a pencil as long as the yard is wide
      if (!Number.isNaN(b.swipeAt)) {
        const a = b.swipeAt, ux = Math.sin(a), uz = -Math.cos(a), up = b.state === 'swipeUp' ? 1 : 0, y = G + 0.45;
        d.tint(1.05, 0.78, 0.26); d.at(T.wax, b.x + ux * 5.6, y, b.z + uz * 5.6, ux, uz, 7.6, 0.62, 0.62); d.tint(0.95, 0.85, 0.66); d.at(T.wax, b.x + ux * 9.8, y, b.z + uz * 9.8, ux, uz, 0.9, 0.46, 0.46); d.tint(0.1, 0.1, 0.13); d.at(T.wax, b.x + ux * 10.4, y, b.z + uz * 10.4, ux, uz, 0.5, 0.26, 0.26);
        d.glowing = 1; for (let i = 1; i < 9; i++) { const q = a + i * 0.09, k = (1 - i / 9) * (up ? Math.min(1, b.t) : 1); d.tint(1.1 * k + 0.5 * (1 - k), 0.34 * k + 0.46 * (1 - k), 0.08 * k + 0.38 * (1 - k)); d.at(T.glow, b.x + Math.sin(q) * 6.4, G + 0.05, b.z - Math.cos(q) * 6.4, Math.sin(q), -Math.cos(q), 8.4, 0.04, 0.16); }
        d.plain();
      }
    }
    if (this.rule === 3) { (this.great[2] as Stop).draw(d, 0, 0, true, G); this.sand.draw(d, this.time, p, !run.player.dead); }
    if (run.view.away) d.glow(p.x, p.y + 1, p.z, 2.2, 0.05, 0.04, 0.03);
    d.end();
  }
  /** The hours it has left, on the ground round it. */
  private clock(d: Draw): void {
    const b = this.body, h = b.hour, left = (h - 6.6) / 5.4;
    d.glowing = 1;
    for (let i = 0; i < 24; i++) {
      const on = i / 24 < left, a = i / 24 * 6.2832; // (they go out as you run back)
      if (on) d.tint(0.16, 0.13, 0.14); else d.tint(1.15, 0.62, 0.14);
      d.at(T.glow, X + Math.sin(a) * 4.6, G + 0.06, Z - Math.cos(a) * 4.6, Math.sin(a), -Math.cos(a), 0.7, 0.05, i % 2 ? 0.14 : 0.26);
    }
    // which way to run
    const w = -this.run.t * 0.9; d.tint(0.62, 0.36, 0.16);
    for (let i = 0; i < 9; i++) { const a = w + i / 9 * 6.2832, x = X + Math.sin(a) * 6.4, z = Z - Math.cos(a) * 6.4; for (const s of [-1, 1]) d.at(T.glow, x, G + 0.05, z, -Math.cos(a) + Math.sin(a) * s, -Math.sin(a) - Math.cos(a) * s, 0.5, 0.04, 0.1); }
    d.plain();
  }

  // --- the rest -------------------------------------------------------------------------------------------------------------------------

  override get boss(): RiftBoss { return this.body; }
  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [G - 12, LID + 12]; }
  override rescue(): (Spot & { up?: 1 | -1 }) | null { if (this.state === 'heart') { this.size.set(0.25); return this.heart.back; } return this.end.free ? this.end.back : this.safe; }
  override beaten(a: Actor): void { a.n.tok = 0; }
  dispose(): void {
    this.gone = true; this.busy = false;
    const run = this.run;
    INK_U.uInk.value.set(0, 0, 0, 0);
    for (const f of this.great) { f.stop(); f.dispose?.(); }
    run.player.untouchable = false; run.player.resize(1); run.view.wide = 1; run.view.lean.x = run.view.lean.z = 0;
    this.tail.dispose(); this.body.dispose(); this.heart.dispose(); this.end.dispose(); this.blots.dispose(); this.brush.dispose(); this.signs.dispose(); this.draw.dispose();
    field.run = null; field.blots = null;
  }
}
