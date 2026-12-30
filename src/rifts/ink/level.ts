// The Living Scroll: a painting you walk through from the side, right to left.
// Only what has colour is there. The ability throws ink ahead of you; what it
// reaches takes its colour: boats, bridges, vines, streams, lanterns. What
// lives here goes stiff in it. The land is in scroll.ts, the look in wash.ts,
// strokes.ts and scene.ts; here is what happens as you go.

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { m, type Msg } from '../../i18n';
import type { Spot } from '../build';
import type { Mood } from '../audio';
import type { Actor } from '../run/Actors';
import type { RiftBoss } from '../run/Boss';
import { Level, type Air, type Cue, type Part } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { Blots } from './blots';
import { Colour } from './colour';
import { Carps } from './carps';
import { field, hold, KINDS, splash } from './foes';
import { FULL, Pot } from './hud';
import { Pieces, type Live } from './pieces';
import { InkScene } from './scene';
import { COURT, sheet, uOf, WALK, wx, type Group } from './scroll';

const PAPER = new THREE.Color(0.835, 0.765, 0.625);
const SIDE: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 18.5, lift: 2.6, fov: 38, wide: 17 };
/** how far one throw reaches: its middle, and round that */
const AHEAD = 4.3, RX = 5, RY = 4.3;
/** seconds for a drop to come back when there are none left */
const DRIP = 2.2;
/** the rain: blocks a second, and how close it may start */
const RAIN = 3.1, LEAD = 15;

interface Fight { g: Group; state: 'wait' | 'on' | 'done'; wave: number; t: number; queue: { k: Group['waves'][0][0]; }[] }

export class Ink extends Level {
  readonly parts: Part[] = [
    { name: m('The Ferry'), camp: 'start' }, { name: m('The Bamboo'), camp: 'camp:bamboo' }, { name: m('The Falls'), camp: 'camp:falls' },
    { name: m('The Sea of Cloud'), camp: 'camp:cloud' }, { name: m('The Dragon Gate'), camp: 'camp:gate' }, { name: m('The Ink Dragon'), camp: 'camp:dragon' },
  ];
  readonly air: Air = {
    fog: PAPER.clone(), top: PAPER.clone().multiplyScalar(1.02), low: PAPER.clone().multiplyScalar(1.01),
    ambient: new THREE.Color(0.5, 0.48, 0.44), sky: new THREE.Color(1.02, 1, 0.95),
    key: new THREE.Color(0, 0, 0), dir: new THREE.Vector3(-0.3, 0.8, 0.5).normalize(), near: 70, far: 150,
  };
  override readonly glyph = 'ink';
  override readonly par: [number, number] = [1500, 4];
  readonly sheet = sheet();
  readonly colour = new Colour();
  readonly place = new InkScene(this.run);
  readonly pieces = new Pieces(this.run, this.place, this.colour);
  readonly blots = new Blots(this.run);
  readonly carps = new Carps(this.run);
  readonly fights: Fight[] = sheet().groups.map((g) => ({ g, state: 'wait', wave: -1, t: 0, queue: [] }));
  private pot = new Pot(this.run);
  /** throws left, and how much of the next */
  ink = FULL;
  private drip = 0;
  private wait = 0;
  private fly: { u: number; y: number; t: number; x0: number; y0: number } | null = null;
  private seen = false;
  private safe: Spot | null = null;
  private lastY = 0;
  /** what you ride on, and where each has got to */
  readonly boats: { l: Live; u: number; from: number; to: number; on: number }[];
  /** where the rain has got to, and how hard it falls */
  rain = 0;
  private rainK = 0;
  private wet = 0;
  /** lanterns about to set something alight */
  private lit: { l: Live; t: number }[] = [];
  /** lowest ground anywhere near, for every 16 blocks of the way */
  private lows: number[] = [];
  private road: [number, number];
  private look_ = 0;
  /** for the hints */
  private did = { ink: 0, held: 0, spring: 0, climb: 0, hop: 0, empty: 0, fire: 0 };
  private near = { u: 0, y: 0 };

  constructor(run: Run) {
    super(run);
    run.host.root.classList.add('ink-rift');
    field.blots = this.blots; field.run = run;
    this.boats = this.pieces.all.filter((l) => l.p.kind === 'raft').map((l) => { const from = (l.p.u0 + l.p.u1) / 2; return { l, u: from, from, to: l.p.to + 2.5, on: 0 }; });
    const s = this.sheet;
    for (let i = 0; i * 16 < s.end + 32; i++) {
      let low = 999;
      for (let u = i * 16 - 14; u < i * 16 + 30; u++) for (let y = 150; y > 38; y--) if (s.at(u, y) && !s.at(u, y + 1)) low = Math.min(low, y);
      for (const p of s.pieces) if (p.u1 > i * 16 - 14 && p.u0 < i * 16 + 30) low = Math.min(low, p.y0);
      this.lows.push(low);
    }
    this.road = [uOf(run.map.at('camp:cloud').x) + 5.5, s.spots.shelter[s.spots.shelter.length - 1][0]];
    this.pieces.onReal = (l) => this.became(l);
    this.cues = this.hints();
  }

  get lamps(): Live[] { return this.pieces.all.filter((l) => l.p.kind === 'lamp'); }
  get u(): number { return uOf(this.run.player.pos.x); }

  // --- hints ----------------------------------------------------------------------------------

  private hints(): Cue[] {
    const run = this.run, p = run.player, key = RiftUI.key, jump = (): Msg => keyMsg(bindingFor('jump'));
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const close = (l: Live | undefined, d = 7): boolean => !!l && this.u > l.p.u0 - d && this.u < l.p.u1 + d && Math.abs(p.pos.y - l.p.y0) < 9;
    const some = (kind: string, real: boolean, d = 6): boolean => this.pieces.all.some((l) => l.p.kind === kind && l.real === real && close(l, d));
    const on = (id: string): boolean => this.fights.some((f) => f.g.id === id && f.state === 'on');
    return [
      { id: 'ink', when: () => this.u > 10 && !run.view.moving && !this.boats[0].l.real, done: () => this.boats[0].l.real,
        text: (t) => light(t ? m('Only a drawing. Tap the brush to throw ink') : m('Only a drawing. Press {key} to throw ink', { key: key() }), t) },
      { id: 'board', when: () => this.boats[0].l.real && this.boats[0].on <= 0 && this.u < 20, done: () => this.boats[0].on > 0, text: () => m('What has colour is real. Step aboard') },
      { id: 'lamp', when: () => this.lamps.some((l) => l.p.name === 'screen' && !l.real && close(l, 9)), done: () => this.lamps[0].real, text: (t) => light(m('Ink the lantern and it lights. Paper burns'), t) },
      { id: 'hold', when: () => on('first') || on('row') || on('both'), done: () => this.did.held > 4, text: (t) => light(m('Ink holds them for two seconds. Then sweep them away'), t) },
      { id: 'fire', when: () => on('lanterns'), done: () => this.did.fire > 0, text: (t) => light(m('A lantern over their heads: ink it, and paper burns'), t) },
      { id: 'climb', when: () => some('vine', true, 3) && this.did.climb < 1.2, done: () => this.did.climb >= 1.2, text: (t) => (t ? m('Hold the jump button to climb') : m('Hold {key} to climb', { key: jump() })) },
      { id: 'spring', when: () => some('spring', true, 4) && this.did.spring === 0, done: () => this.did.spring > 0, text: () => m('Step on the bent bamboo. It throws you up') },
      { id: 'wet', when: () => this.pieces.all.some((l) => l.p.name === 'wet' && l.real && close(l, 6)), done: () => run.part > 2, text: () => m('The falls wash the colour off again. Be quick') },
      { id: 'rain', when: () => this.rainK > 0.1, done: () => run.part > 3, text: () => m('Ink rain is behind you and washes the way out. Keep going') },
      { id: 'carp', when: () => run.part === 4 && some('solid', false, 5) && run.t > 1, done: () => this.did.hop > 1, text: () => m('Land on their backs and they throw you up') },
      { id: 'stamp', when: () => run.actors.list.some((a) => a.kind.id === 'seal' && !a.dead && (a.n.dull ?? 0) > 1), done: () => run.actors.list.some((a) => a.kind.id === 'seal' && a.state === 'stuck'), text: (t) => light(m('Hard as stone. Ink it, and it sticks to its own print'), t) },
      { id: 'empty', when: () => this.did.empty > 0 && this.ink === 0, done: () => false, text: () => m('Out of ink. It comes back drop by drop, and with everyone you beat') },
    ];
  }

  // --- setting up ---------------------------------------------------------------------------------

  begin(i: number): void {
    const run = this.run, bag = (run.save.bag ??= {}), at = uOf(run.map.at(this.parts[i].camp).x);
    this.colour.fill(0, 9999, 0, 200, 0);
    if (i > 0) this.colour.fill(0, Math.round(at) + 6, 0, 200, 1);
    this.pieces.reset(i, () => false);
    for (const f of this.fights) { f.state = f.g.part < i ? 'done' : 'wait'; f.wave = -1; f.t = 0; f.queue.length = 0; }
    this.blots.clear();
    this.ink = FULL; this.drip = 0; this.fly = null; this.safe = null;
    this.lit.length = 0;
    for (const b of this.boats) { const past = b.l.p.part < i; b.u = past ? b.to : b.from; b.on = 0; if (past) this.pieces.make(b.l, true); }
    this.rain = 0; this.rainK = 0;
    this.carps.begin(i);
    void bag;
    // the first time, the picture takes its depth away while you watch
    if (i === 0 && !this.seen) { run.view.set(null, 0); this.look_ = 0.9; } else { run.view.set(SIDE, 0); run.view.cut(); this.look_ = 0; }
    this.seen = true;
  }

  private became(l: Live): void {
    const { p } = l;
    if (p.kind === 'lamp') { this.run.sfx('gate', { x: wx(p.u0), y: p.y0, z: 8, vol: 0.5, pitch: 5 }); this.lit.push({ l, t: p.name === 'fire' ? 0.3 : 0.45 }); } else if (p.kind === 'peach') this.fruit(l);
  }
  private fruit(l: Live): void {
    const x = wx(l.p.u0 + 1), y = l.p.y0 + 3.4;
    this.run.player.hp = Math.min(20, this.run.player.hp + 8);
    this.run.sfx('camp', { x, y, z: 8, vol: 0.7, pitch: 5 });
    for (let i = 0, n = particles.amount(30); i < n; i++) particles.add({ kind: i % 3 ? P.PETAL : P.HEART, x: x + (Math.random() - 0.5) * 3, y: y + Math.random() * 1.4, z: 8 + Math.random() * 1.6, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.4, vz: 0, life: 1.4 + Math.random(), size: 0.2, r: 0.9, g: 0.28, b: 0.4, a: 0.95, grav: 1.4, drag: 1, lit: LIT.SELF, outT: 0.5 });
  }

  // --- throwing ink ------------------------------------------------------------------------------------

  override ability(): boolean {
    const run = this.run, p = run.player;
    if (run.view.moving || !run.view.away || this.wait > 0) return false;
    if (this.ink <= 0) { this.did.empty++; run.sfx('flipDud'); return false; }
    this.ink--; this.wait = 0.26; this.did.ink++;
    if (this.ink === 0) this.drip = 0;
    const u = this.u, y = p.pos.y + 1, face = Math.sin(p.yaw) >= 0 ? 1 : -1, n = this.near;
    let du = face, dy = 0.12, far = AHEAD;
    const seen = run.view.pointing;
    if (seen) { du = -seen.x; dy = seen.y; } else {
      // somebody close by, else the nearest drawing, else straight ahead
      let best: Actor | null = null, d = 7;
      for (const a of run.actors.list) { if (a.dead || a.stun > 0.4 || a.n.ink > 0) continue; const e = Math.hypot(a.pos.x - p.pos.x, a.my - y) + ((uOf(a.pos.x) - u) * face < 0 ? 3 : 0); if (e < d) { d = e; best = a; } }
      const line = this.pieces.target(u, y - 0.8, face, 9.5, n), dl = line ? Math.hypot(n.u - u, n.y - y) : 99;
      if (best && (d < 5 || !line || dl > 7)) { n.u = uOf(best.pos.x) + face * 0.8; n.y = best.my; } else if (!line) { n.u = u + face * 6; n.y = y; }
      const l = Math.hypot(n.u - u, n.y - y) || 1;
      du = (n.u - u) / l; dy = (n.y - y) / l; far = Math.max(3.2, Math.min(5.6, l));
    }
    this.fly = { u: u + du * far, y: y + dy * far, t: 0, x0: p.pos.x, y0: y + 0.2 };
    run.host.renderer.triggerSwing();
    run.sfx('splash');
    // the ink on its way: a sheet of drops
    const tx = wx(this.fly.u), ty = this.fly.y;
    for (let i = 0, c = particles.amount(34); i < c; i++) {
      const a = Math.random() * 6.28, q = Math.sqrt(Math.random()), T = 0.2 + Math.random() * 0.2, ex = tx + Math.cos(a) * q * RX * 0.85, ey = ty + Math.sin(a) * q * RY * 0.85;
      particles.add({ kind: P.DOT, x: p.pos.x, y: y + 0.2, z: 8.6 + Math.random() * 1.6, vx: (ex - p.pos.x) / T, vy: (ey - y) / T + 5 * T, vz: 0, life: T, size: 0.3, grow: 0.14 + Math.random() * 0.25, r: 0.02, g: 0.022, b: 0.03, a: 0.92, grav: 10, lit: LIT.SELF, inT: 0, outT: 0.05 });
    }
    return true;
  }
  override get charged(): boolean { return this.ink > 0; }

  /** It comes down: what is there takes its colour, who is there is held. */
  private land(u: number, y: number): void {
    const run = this.run;
    this.colour.splash(u, y, RX, RY);
    this.pieces.ink(u, y, RX, RY);
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead) continue;
      const x = (uOf(a.pos.x) - u) / (RX + a.kind.box.w / 2), e = (a.my - y) / (RY + a.kind.box.h / 2);
      if (x * x + e * e < 1) { hold(a, run); n++; }
    }
    this.did.held += n;
    if (n > 1) run.shake(0.12, 0.05);
    const X = wx(u);
    for (let i = 0, c = particles.amount(12); i < c; i++) particles.add({ kind: P.DOT, x: X + (Math.random() - 0.5) * RX * 1.7, y: y + (Math.random() - 0.3) * RY, z: 10.2, vx: 0, vy: -1 - Math.random() * 2, life: 0.5 + Math.random() * 0.5, size: 0.12, grow: 0.05, r: 0.02, g: 0.022, b: 0.03, a: 0.8, grav: 6, lit: LIT.SELF, outT: 0.3 });
  }

  override beaten(a: Actor): void {
    if (this.ink < FULL) this.ink++;
    splash(a.pos.x, a.my, 8);
    // where it fell, the paper keeps a little colour
    this.colour.splash(uOf(a.pos.x), a.my, 1.8, 1.4, 0.2);
  }

  // --- each frame -----------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if (this.look_ > 0 && (this.look_ -= real) <= 0) run.view.set(SIDE);
    // a jump can be steered: most of what you land on is small
    if (!p.onGround && !p.onLadder && run.view.away && !this.run.combat.slam) { const w = run.view.lean; p.vel.x = damp(p.vel.x, w * 5.8, Math.abs(w) > 0.2 ? 5 : 3.5, dt); }
    p.clearFall(); // nobody is hurt by falling in a painting
    this.wait = Math.max(0, this.wait - real);
    if (this.fly && (this.fly.t += real) > 0.13) { const f = this.fly; this.fly = null; this.land(f.u, f.y); }
    if (this.ink === 0) { this.drip += real / DRIP; if (this.drip >= 1) { this.ink = 1; this.drip = 0; } }
    for (let i = this.lit.length - 1; i >= 0; i--) {
      const { l } = this.lit[i];
      if ((this.lit[i].t -= real) > 0) continue;
      this.lit.splice(i, 1);
      if (l.p.name === 'fire') this.fire(l); else for (const q of this.pieces.all) if (q.p.kind === 'paper' && q.p.name === l.p.name) this.pieces.burn(q);
    }
    this.ferry(dt);
    this.lifts(real);
    this.fighting(dt);
    this.pieces.update(dt, real);
    this.raining(dt);
    this.carps.update(dt, this);
    this.blots.update(dt);
    this.colour.update(real);
    this.place.update(real, Math.min(1, this.shareK * 1.5));
    this.pot.update(real, this.ink, this.drip, run.host.playing() && run.view.away && !p.dead);
    if ((this.shareT -= real) < 0) { this.shareT = 0.3; this.shareNow = this.colour.share(this.u, p.pos.y); }
    this.shareK = damp(this.shareK, this.shareNow, 1.2, real);
    // solid ground under you: where you are put back after a fall
    const u = Math.floor(this.u + 0.5), y = Math.round(p.pos.y);
    if (p.onGround && Math.abs(p.pos.y - y) < 0.05 && sheet().at(u, y - 1) && sheet().at(u + 1, y - 1) && sheet().at(u - 1, y - 1) && this.rainK < 0.5) this.safe = { x: wx(u), y, z: WALK, yaw: Math.PI / 2 };
    this.lastY = p.pos.y;
  }
  private shareT = 0;
  private shareNow = 0;
  private shareK = 0;

  /** Boats: they go when you are on them, wait when you are not, and come back if they left without you. */
  private ferry(dt: number): void {
    const p = this.run.player, t = this.run.t;
    for (const b of this.boats) {
      const { p: q } = b.l, deck = q.y1 + 0.55 + Math.sin(t * 1.7) * 0.05, at = this.place.boats[q.name].at;
      at.position.set(wx(b.u), deck, WALK); at.rotation.z = Math.sin(t * 1.3) * 0.02;
      at.visible = Math.abs(this.u - b.u) < 60;
      if (!b.l.real || !at.visible) continue;
      const on = Math.abs(this.u - b.u) < 3.9 && p.vel.y <= 0.01 && p.pos.y > deck - 0.7 && p.pos.y - (this.lastY > deck - 0.01 ? 0 : 0.1) <= deck + 0.02;
      let v = 0;
      if (on) { p.pos.y = deck; p.vel.y = 0; p.onGround = true; b.on = 0.5; if (b.u < b.to) v = q.speed; } else {
        b.on -= dt;
        if (b.on < -2.5) v = this.u < b.u - 4 && b.u > b.from ? -6 : this.u > b.u + 4 && b.u < b.to ? 6 : 0;
      }
      const was = b.u;
      b.u = Math.max(b.from, Math.min(b.to, b.u + v * dt));
      if (on) {
        p.pos.x -= b.u - was;
        // (its ends hold you while it is out on the water)
        const o = this.u - b.u;
        if (b.u > b.from + 0.3 && b.u < b.to - 0.05 && Math.abs(o) > 3) { p.pos.x = wx(b.u + Math.sign(o) * 3); p.vel.x = 0; }
      }
      if (v && Math.random() < dt * 14) particles.add({ kind: P.PUFF, x: wx(b.u) + 3 * Math.sign(v), y: q.y1 + 0.1, z: 9 + Math.random() * 1.5, vx: 1, vy: 0.6, life: 0.7, size: 0.2, grow: 0.5, r: 0.5, g: 0.72, b: 0.8, a: 0.5, lit: LIT.SELF, outT: 0.4 });
    }
  }

  /** A lantern lit over their heads: whatever is paper below it goes up. */
  private fire(l: Live): void {
    const run = this.run, x = wx(l.p.u0), y = l.p.y0;
    run.sfx('slam', { x, y, z: WALK, vol: 0.6, pitch: 2 }); run.shake(0.2, 0.1);
    for (let i = 0, n = particles.amount(46); i < n; i++) { const u = Math.random() * Math.PI, v = 3 + Math.random() * 6; particles.add({ kind: P.DOT, x: x + (Math.random() - 0.5), y: y + 0.2, z: 8 + Math.random() * 2.4, vx: Math.cos(u) * v, vy: -Math.sin(u) * v * 0.9, life: 0.35 + Math.random() * 0.4, size: 0.6, grow: 0.15, r: 1, g: 0.4 + Math.random() * 0.3, b: 0.07, a: 0.85, add: 0.6, lit: LIT.SELF, drag: 1.5, outT: 0.3 }); }
    for (const a of run.actors.list) if (!a.dead && Math.abs(a.pos.x - x) < 4.4 && a.my < y + 1.5 && a.my > y - 6) run.actors.hit(a, { dmg: 14, x, z: WALK, push: 5, lift: 6, heavy: true, from: 'world' });
    this.did.fire++;
  }

  /** Streams that carry you up, bamboo that throws you, vines. */
  private lifts(dt: number): void {
    const p = this.run.player, u = this.u;
    if (p.onLadder) { this.did.climb += dt; if (this.run.host.input.held('forward')) p.vel.y = Math.max(p.vel.y, 3.4); }
    for (const l of this.pieces.all) {
      if (!l.real) continue;
      const q = l.p;
      if (q.kind === 'flow') {
        if (u < q.u0 - 0.75 || u > q.u1 + 0.75 || p.pos.y < q.y0 - 0.5 || p.pos.y > q.y1 + 1.2) continue;
        // up to the brim, and there it holds you till you step off
        const top = q.y1 + 0.95 - p.pos.y, v = Math.min(8.5, top * 6);
        if (p.vel.y < v) p.vel.y = damp(p.vel.y, v, 9, dt);
        if (Math.random() < dt * 30) particles.add({ kind: P.DOT, x: p.pos.x + (Math.random() - 0.5), y: p.pos.y + Math.random() * 1.5, z: 9.6, vy: 5, life: 0.4, size: 0.14, grow: 0.05, r: 0.5, g: 0.8, b: 0.9, a: 0.7, lit: LIT.SELF, outT: 0.2 });
      } else if (q.kind === 'spring') {
        if (p.onGround && u > q.u0 - 0.8 && u < q.u1 + 0.8 && Math.abs(p.pos.y - q.y1 - 1) < 0.1) {
          p.vel.y = Math.sqrt(2 * 32 * q.to) + 0.4; p.onGround = false;
          this.did.spring++;
          this.run.sfx('flip', { pitch: 5, vol: 0.7 });
          for (let i = 0; i < 8; i++) particles.add({ kind: P.LEAF, x: p.pos.x + (Math.random() - 0.5) * 2, y: q.y1 + 1, z: 8 + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, life: 0.9, size: 0.2, r: 0.16, g: 0.4, b: 0.1, a: 1, grav: 6, drag: 1, lit: LIT.SELF, outT: 0.3 });
        }
      }
    }
  }

  // --- fights ------------------------------------------------------------------------------------------------

  private fighting(dt: number): void {
    const run = this.run, u = this.u, list = run.actors.list;
    let big: Actor | null = null;
    for (const a of list) if (a.kind.id === 'seal' && !a.dead) big = a;
    if (!this.boss?.phase) run.ui.foe(big ? m('The Walking Seal') : null, big ? big.hp / big.maxHp : 0);
    for (const f of this.fights) {
      if (f.state === 'done' || run.player.dead) continue;
      if (f.state === 'wait') {
        if (f.g.part !== run.part || u < f.g.u || u > f.g.u1 + 6 || Math.abs(run.player.pos.y - f.g.y) > 9) continue;
        f.state = 'on'; f.wave = 0; f.t = 0;
      }
      const w = f.g.waves[f.wave];
      const was = f.t; f.t += dt;
      let left = 0;
      for (const [k, au, ay, at = 0] of w) {
        const when = 0.1 + at;
        if (f.t < when) left++;
        else if (was < when || (was === 0 && when <= 0)) { if (run.actors.count() < 12) this.raise(k, au, ay, f); else { f.t = was; left++; } }
      }
      if (left) continue;
      let alive = 0;
      for (const a of list) if (!a.dead && a.n.group === f.g.waves.length * 1000 + this.fights.indexOf(f)) alive++;
      if (alive > (f.wave < f.g.waves.length - 1 ? 1 : 0)) continue;
      if (f.wave < f.g.waves.length - 1) { f.wave++; f.t = 0; } else {
        f.state = 'done';
        for (const l of this.pieces.all) if (l.p.lock === f.g.id) this.pieces.burn(l);
        if (this.pieces.all.some((l) => l.p.lock === f.g.id)) { run.sfx('gate'); run.player.hp = Math.min(20, run.player.hp + 6); }
      }
    }
  }
  private raise(k: Group['waves'][0][0][0], u: number, y: number, f: Fight): void {
    const run = this.run, x = wx(u), a = run.actors.add(KINDS[k], x, y + (k === 'crane' ? 0 : 0.02), WALK, 1, run.player.pos.x < x ? Math.PI / 2 : -Math.PI / 2);
    a.n.group = f.g.waves.length * 1000 + this.fights.indexOf(f);
    splash(x, y, k === 'seal' ? 30 : 9);
    run.sfx('swish', { x, y, z: WALK, pitch: 2, vol: 0.5 });
  }

  // --- the rain ---------------------------------------------------------------------------------------------------

  /** Shelters: under a roof the rain stops, and starts again behind you when you leave. */
  private raining(dt: number): void {
    const run = this.run, p = run.player, u = this.u;
    let on = run.part === 3 && u > this.road[0] && u < this.road[1] && !p.dead;
    if (on) for (const s of this.sheet.spots.shelter) if (u > s[0] - 0.7 && u < s[1] + 0.7) on = false;
    if (on && this.rainK < 0.02) this.rain = u - LEAD;
    this.rainK = damp(this.rainK, on ? 1 : 0, on ? 1.6 : 2.4, dt);
    if (on) {
      const gap = u - this.rain;
      // it never falls far behind, and holds back a little when it has nearly got you
      this.rain += dt * (gap > 17 ? RAIN * 1.9 : gap < 4 ? RAIN * 0.5 : gap < 8 ? RAIN * 0.8 : RAIN);
    }
    this.place.setRain(this.rain, this.rainK);
    if (this.rainK < 0.4) return;
    // what it has passed is washed out
    this.colour.wash(this.rain - 16, this.rain, 100, 150, dt * 1.6);
    for (const l of this.pieces.all) if (l.real && l.p.part === 3 && l.p.kind !== 'raft' && l.p.u1 < this.rain - 1 && l.p.u1 > this.rain - 40) this.pieces.unmake(l, false);
    if (u < this.rain - 0.5 && !p.dead) {
      this.wet += dt;
      if (this.wet > 0.8) { this.wet = 0; run.strike(2, p.pos.x + 2, p.pos.z, 2, 'Washed out by the ink rain'); run.sfx('wash', { vol: 0.6 }); }
    } else this.wet = 0.4;
  }

  // --- the rest -----------------------------------------------------------------------------------------------------

  /** Backs of carp and boats are like ground: the level says when you stand on one. */
  hopped(): void { this.did.hop++; if (this.ink < FULL) this.ink++; }

  override bounds(): [number, number] {
    return [(this.lows[Math.max(0, Math.round(this.u / 16))] ?? 100) - 8, 178];
  }
  override rescue(): (Spot & { up?: 1 | -1 }) | null {
    this.rainK = 0; this.ink = Math.max(this.ink, 3);
    return this.safe ? { ...this.safe, up: 1 } : null;
  }
  override mood(): Partial<Mood> { return { colour: this.shareK * 1.3 }; }
  override get boss(): RiftBoss | null { return null; }

  dispose(): void {
    this.run.host.root.classList.remove('ink-rift');
    this.colour.dispose(); this.place.dispose(); this.blots.dispose(); this.carps.dispose(); this.pot.dispose();
    field.blots = null; field.run = null;
  }
}
export { COURT };
