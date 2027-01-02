// 1, the upside-down drawing. Seen from the side, a land below and one above.
// Ink makes what is drawn real, on either of them; turning over takes you from
// one to the other. One key for both: with something under your feet it is the
// brush, in the air it is gravity. The picture itself never turns.
//
// Drawings, colour, paper folk and the paper they are on are the scroll's own
// (rifts/ink), lent this sheet instead of theirs (page.ts).

import { damp } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Cue, Goal } from '../run/Level';
import { Flight } from '../ink/flight';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { Blots } from '../ink/blots';
import { Colour } from '../ink/colour';
import { field, hold, KINDS, splash } from '../ink/foes';
import { FULL, Pot } from '../ink/hud';
import { Pieces, type Live } from '../ink/pieces';
import { InkScene } from '../ink/scene';
import { turnTo, uOf, WALK, wx, type Group } from '../ink/scroll';
import { hearts, treasure } from './kit';
import { LOWER, page, UPPER } from './page';
import { air, Stage } from './stage';

const PAPER = [0.835, 0.765, 0.625];
/** middle of the picture between the two lands */
const MID = (LOWER + UPPER) / 2;
const RX = 5, RY = 4.3, FAR = 7.6, REACH = 13, DRIP = 2;
/** hours of the way where the picture follows you up instead (the shaft), and where it has arrived */
const CLIMB = 206, TOP = 228, RISE = 16;

interface Fight { g: Group; state: 'wait' | 'on' | 'done'; wave: number; t: number }

export class Drawing extends Stage {
  readonly air = air(PAPER, PAPER.map((v) => v * 1.02), PAPER.map((v) => v * 1.01), [0.5, 0.48, 0.44], [1.02, 1, 0.95], [0, 0, 0], 70, 150, [-0.3, 0.8, 0.5], true);
  override tune = 0;
  readonly sheet = page();
  readonly colour: Colour;
  readonly place: InkScene;
  readonly pieces: Pieces;
  private blots: Blots;
  private pot: Pot;
  private shot: Shot & { kind: 'side' } = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 22.5, lift: 1.2, fov: 38, wide: 18, rise: 0 };
  readonly fights: Fight[];
  ink = FULL;
  private drip = 0;
  private wait = 0;
  private off = 0;
  private fly: { u: number; y: number; t: number } | null = null;
  private near = { u: 0, y: 0 };
  private lit: { l: Live; t: number }[] = [];
  private safe: (Spot & { up: 1 | -1 }) | null = null;
  private boat: { l: Live; u: number; from: number; to: number; on: number };
  private shareT = 0; private share = 0; private shareK = 0;
  private look = 0;
  private heard: Partial<Mood> = { colour: 0 };
  private did = { flips: 0, sky: 0 };
  private flight: Flight;
  override get feat(): Flight { return this.flight; }

  constructor(run: Run) {
    super(run);
    turnTo(this.sheet);
    run.host.root.classList.add('ink-rift');
    this.colour = new Colour();
    this.place = new InkScene(run, 91);
    this.pieces = new Pieces(run, this.place, this.colour);
    this.blots = new Blots(run); this.flight = new Flight(run);
    this.pot = new Pot(run);
    field.blots = this.blots; field.run = run;
    this.fights = this.sheet.groups.map((g) => ({ g, state: 'wait', wave: -1, t: 0 }));
    const l = this.pieces.all.find((q) => q.p.kind === 'raft')!, from = (l.p.u0 + l.p.u1) / 2;
    this.boat = { l, u: from, from, to: l.p.to + 2.5, on: 0 };
    this.pieces.onReal = (q) => { if (q.p.kind === 'lamp') this.lit.push({ l: q, t: 0.45 }); else if (q.p.kind === 'peach') hearts(run, 8); };
    this.cues = this.hints();
  }

  get u(): number { return uOf(this.run.player.pos.x); }

  private hints(): Cue[] {
    const run = this.run, p = run.player, key = { key: RiftUI.key() }, near = (a: number, b: number): boolean => this.u > a && this.u < b;
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    const first = (name: string): Live => this.pieces.named(name)[0];
    return [
      { id: 'p-ink', when: () => near(12, 19) && !run.view.moving && !first('bridge').real, done: () => first('bridge').real, text: (t) => light(t ? m('It\'s a drawing. Tap the brush to ink it') : m('It\'s a drawing. Press {key} to ink it', key), t) },
      { id: 'p-two', when: () => near(27, 48) && !first('under').real, done: () => first('under').real, text: (t) => light(m('The next bridge is drawn on the sky. Ink it from here'), t) },
      { id: 'p-turn', when: () => near(27, 40) && first('under').real && this.did.sky === 0, done: () => this.did.sky > 0, text: (t) => light(t ? m('In the air, that button turns you over instead. Jump, then tap it') : m('In the air, that key turns you over instead. Jump, then press {key}', key), t) },
      { id: 'p-back', when: () => p.up < 0 && near(40, 52), done: () => this.u > 48 && p.up > 0, text: (t) => light(m('Turn over again, there\'s ground ahead'), t) },
      { id: 'p-fade', when: () => near(79, 92) && this.pieces.all.some((l) => l.p.fade && l.real), done: () => this.u > 100, text: (t) => light(m('This ink dries up. Get across before it fades'), t) },
      { id: 'p-lamp', when: () => near(106, 122) && !this.pieces.all.some((l) => l.p.kind === 'lamp' && l.real), done: () => this.pieces.all.some((l) => l.p.kind === 'lamp' && l.real), text: (t) => light(m('There\'s a lantern up the chimney in the sky. Light it to burn the paper'), t) },
      { id: 'p-boat', when: () => near(152, 160) && !this.boat.l.real, done: () => this.boat.l.real, text: (t) => light(m('There\'s a boat on the river overhead'), t) },
      { id: 'p-shaft', when: () => near(208, 228) && p.pos.y < 62, done: () => p.pos.y > 62, text: (t) => light(m('Turn over, walk to the edge, turn over again. You get higher each time'), t) },
    ];
  }

  // --- setting up ----------------------------------------------------------------------------------

  begin(): void {
    const run = this.run;
    this.done = false;
    this.colour.fill(0, 9999, 0, 200, 0);
    this.pieces.reset(0, () => false);
    for (const f of this.fights) { f.state = 'wait'; f.wave = -1; f.t = 0; }
    this.blots.clear();
    this.ink = FULL; this.drip = 0; this.fly = null; this.safe = null; this.lit.length = 0;
    this.boat.u = this.boat.from; this.boat.on = 0;
    this.did.sky = 0;
    run.view.flat = true;
    run.view.set(null, 0);
    this.look = 0.9; // (first your own eyes, then the picture loses its depth)
  }

  // --- one key, two rules --------------------------------------------------------------------------------

  override goal(): Goal | null {
    const run = this.run, u = this.u, p = run.player.pos, to = (id: string, text: Msg, a: number, y: number, left = 256 - u): Goal => ({ id, text, at: { x: wx(a), y, z: WALK }, left: Math.max(0, left), straight: true });
    if (this.fights.some((f) => f.state === 'on' && f.g.id !== 'river' && f.g.id !== 'shaft' && f.g.id !== 'stones')) return { id: 'fight', text: m('Beat them all to open the way') };
    if (this.done) return null;
    if (u > 107 && u < 121 && !this.pieces.all.some((l) => l.p.kind === 'lamp' && l.real)) return to('lamp', m('Burn the paper wall. Its lantern is up the chimney in the sky'), 113.5, UPPER + 6);
    if (u > 150 && !this.boat.l.real && u < 166) return to('boat', m('Ink the boat on the river overhead and ride it across'), 161, UPPER);
    if (u > 205 && u < 230) return to('shaft', m('Up the shaft: turn over, walk to the edge, turn over again'), 228, LOWER + 16);
    return to('on', m('Go left along the drawing, on the ground or upside down on the sky'), Math.min(256, u + 11), p.y);
  }
  override wants(): boolean {
    const run = this.run, p = run.player, d = run.view.pointing;
    if (!run.view.away || !this.stands || this.ink <= 0) return false;
    return this.pieces.wants(this.u + (d ? -d.x : Math.sin(p.yaw) >= 0 ? 1 : -1) * 5.6, p.pos.y + 1 + (d ? d.y : 0.12) * 5.6, RX, RY);
  }
  private get stands(): boolean { const p = this.run.player; return p.onGround || p.onLadder; }
  override ability(): boolean | null {
    const run = this.run;
    if (run.view.moving || !run.view.away) return false;
    if (!this.stands) { if (run.flip.ready) this.did.flips++; return null; } // turn over
    return this.brush();
  }
  override get charged(): boolean { return this.stands ? this.ink > 0 : this.run.flip.ready; }
  override get glyph(): string { return this.stands ? 'ink' : 'flip'; }

  private brush(): boolean {
    const run = this.run, p = run.player;
    if (this.wait > 0) return false;
    if (this.ink <= 0) { run.sfx('flipDud'); return false; }
    this.ink--; this.wait = 0.26;
    if (this.ink === 0) this.drip = 0;
    const u = this.u, y = p.pos.y + 0.9, face = Math.sin(p.yaw) >= 0 ? 1 : -1, n = this.near;
    let du: number, dy: number, far = 4.3;
    const seen = run.view.pointing;
    if (seen) { du = -seen.x; dy = seen.y; far = FAR; } else {
      let best: Actor | null = null, d = 7;
      for (const a of run.actors.list) { if (a.dead || a.stun > 0.4 || a.n.ink > 0 || this.pieces.walled(u, uOf(a.pos.x), p.pos.y)) continue; const e = Math.hypot(a.pos.x - p.pos.x, a.my - y) + ((uOf(a.pos.x) - u) * face < 0 ? 3 : 0); if (e < d) { d = e; best = a; } }
      const line = this.pieces.target(u, y, face, REACH, n), dl = line ? Math.hypot(n.u - u, n.y - y) : 99;
      if (best && (d < (this.sheet.at(Math.floor(u + 0.5), Math.round(p.pos.y) - 1) || p.up < 0 ? 4.5 : 2.5) || !line || dl > 11)) { n.u = uOf(best.pos.x) + face * 0.8; n.y = best.my; } else if (!line) { n.u = u + face * 6; n.y = y; }
      const l = Math.hypot(n.u - u, n.y - y) || 1;
      du = (n.u - u) / l; dy = (n.y - y) / l; far = Math.max(3.2, Math.min(FAR, l));
    }
    const f = this.fly = { u: u + du * far, y: y + dy * far, t: 0 };
    run.host.renderer.triggerSwing();
    run.sfx('splash');
    const tx = wx(f.u);
    for (let i = 0, c = particles.amount(34); i < c; i++) {
      const a = Math.random() * 6.28, q = Math.sqrt(Math.random()), T = 0.18 + Math.random() * 0.2, ex = tx + Math.cos(a) * q * RX * 0.85, ey = f.y + Math.sin(a) * q * RY * 0.85;
      particles.add({ kind: P.INK, x: p.pos.x, y, z: 8.6 + Math.random() * 1.6, vx: (ex - p.pos.x) / T, vy: (ey - y) / T, vz: 0, life: T, size: 0.186, grow: (0.14 + Math.random() * 0.25) * 0.62, r: 0.02, g: 0.022, b: 0.03, a: 0.92, lit: LIT.SELF, inT: 0, outT: 0.05 });
    }
    return true;
  }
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
    if (n > 1) run.shake(0.12, 0.05);
  }
  override beaten(a: Actor): void {
    if (this.ink < FULL) this.ink++;
    splash(a.pos.x, a.my, 8);
    this.colour.splash(uOf(a.pos.x), a.my, 1.8, 1.4, 0.2);
  }

  // --- each frame ----------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    this.frame(real);
    if (this.look > 0 && (this.look -= real) <= 0) run.view.set(this.shot);
    if (!p.onGround && run.view.away && !run.combat.slam) { const w = run.view.push; p.vel.x = damp(p.vel.x, w * 6.5, Math.abs(w) > 0.2 ? 5 : 3.5, dt); }
    const jump = run.host.input.held('jump');
    this.off = p.onGround ? 0 : this.off + dt;
    if (jump && this.off > 0 && this.off < 0.11 && p.vel.y <= 0 && !p.dead && run.flip.since > 0.3) { p.vel.y = 8.9; this.off = 1; }
    p.clearFall();
    this.wait = Math.max(0, this.wait - real);
    if (this.fly && (this.fly.t += real) > 0.13) { const f = this.fly; this.fly = null; this.land(f.u, f.y); }
    if (this.ink < 2) { this.drip += real / (this.ink ? DRIP * 1.7 : DRIP); if (this.drip >= 1) { this.ink++; this.drip = 0; } }
    for (let i = this.lit.length - 1; i >= 0; i--) {
      const { l } = this.lit[i];
      if ((this.lit[i].t -= real) > 0) continue;
      this.lit.splice(i, 1);
      run.sfx('gate', { x: wx(l.p.u0), y: l.p.y0, z: WALK, vol: 0.5, pitch: 5 });
      for (const q of this.pieces.all) if (q.p.kind === 'paper' && q.p.name === l.p.name) this.pieces.burn(q);
    }
    this.ferry(dt);
    this.fighting(dt);
    this.pieces.update(dt, real);
    this.blots.update(dt);
    this.colour.update(real);
    this.place.update(real, Math.min(1, this.shareK * 1.5));
    this.pot.update(real, this.ink, this.drip, run.host.playing() && run.view.away && !p.dead);
    if ((this.shareT -= real) < 0) { this.shareT = 0.3; this.share = this.colour.share(this.u, p.pos.y); }
    this.shareK = damp(this.shareK, this.share, 1.2, real);
    this.heard.colour = this.shareK * 1.3;
    this.stand();
    const low = this.sheet.spots.low[0]; // whoever got off the boat
    treasure(run, 't1', { x: wx(low[0]), y: LOWER, z: WALK }, real);
    if (this.fights[this.fights.length - 1].state === 'done') this.done = true;
  }

  /** The picture stands still between the two lands; only the shaft takes it along. */
  private frame(dt: number): void {
    const p = this.run.player, u = this.u, k = u < CLIMB ? 0 : 1;
    let mid = Math.max(MID, p.pos.y - 4); // (up the chimney it goes with you)
    if (k) mid = u > TOP ? MID + RISE : Math.max(MID, Math.min(MID + RISE, p.pos.y + 1));
    this.shot.rise = damp(this.shot.rise!, mid - (p.pos.y + 1.2), p.up > 0 && this.run.flip.since > 1 ? 30 : 30, dt);
  }

  /** Where you are put back after a fall: the last firm ground, on either side. */
  private stand(): void {
    const p = this.run.player, u = Math.floor(this.u + 0.5), up = p.up, soles = Math.round(up > 0 ? p.pos.y : p.pos.y + p.box.h), cell = up > 0 ? soles - 1 : soles, s = this.sheet;
    if (p.onGround && up < 0) this.did.sky++;
    if (p.onGround && s.at(u, cell) && s.at(u + 1, cell) && s.at(u - 1, cell)) this.safe = { x: wx(u), y: soles, z: WALK, yaw: Math.PI / 2, up };
  }

  /** The boat hangs under the river; you ride on its keel, head down. */
  private ferry(dt: number): void {
    const run = this.run, p = run.player, b = this.boat, q = b.l.p, at = this.place.boats.ferry.at, t = run.t;
    for (const [n, o] of Object.entries(this.place.boats)) if (n !== 'ferry') o.at.visible = false;
    const deck = q.y1 + 0.45 - Math.sin(t * 1.7) * 0.05, soles = p.pos.y + p.box.h;
    at.position.set(wx(b.u), deck, WALK); at.rotation.set(Math.PI, 0, Math.sin(t * 1.3) * 0.02);
    at.visible = Math.abs(this.u - b.u) < 60;
    if (!b.l.real || !at.visible) return;
    const on = p.up < 0 && Math.abs(this.u - b.u) < 3.9 && p.vel.y <= 0.01 && soles < deck + 0.7 && soles > deck - Math.max(0.12, -p.vel.y * dt * 1.4);
    let v = 0;
    if (on) { p.pos.y = deck - p.box.h; p.vel.y = 0; p.onGround = true; b.on = 0.5; if (b.u < b.to) v = q.speed; } else {
      b.on -= dt;
      if (b.on < -2.5) v = this.u < b.u - 4 && b.u > b.from ? -6 : this.u > b.u + 4 && b.u < b.to ? 6 : 0;
    }
    const was = b.u;
    b.u = Math.max(b.from, Math.min(b.to, b.u + v * dt));
    if (on) p.pos.x -= b.u - was;
    const o = this.u - b.u, lean = -run.view.push;
    if ((on || (b.on > 0 && p.up < 0)) && b.u > b.from + 0.3 && b.u < b.to - 0.05 && Math.abs(o) > 3.2 && Math.abs(o) < 4.5 && (on || lean * o <= 0.1)) { p.pos.x = wx(b.u + Math.sign(o) * 3.2); p.vel.x = 0; }
    if (v && Math.random() < dt * 14) particles.add({ kind: P.PUFF, x: wx(b.u) + 3 * Math.sign(v), y: UPPER + 1.6, z: 9 + Math.random() * 1.5, vx: 1, vy: -0.6, life: 0.7, size: 0.2, grow: 0.5, r: 0.5, g: 0.72, b: 0.8, a: 0.5, lit: LIT.SELF, outT: 0.4 });
  }

  // --- fights ----------------------------------------------------------------------------------------------------

  private fighting(dt: number): void {
    const run = this.run, u = this.u, list = run.actors.list;
    for (let i = 0; i < this.fights.length; i++) {
      const f = this.fights[i];
      if (f.state === 'done' || run.player.dead) continue;
      if (f.state === 'wait') {
        if (u < f.g.u || u > f.g.u1 + 6 || Math.abs(run.player.pos.y - f.g.y) > 9) continue;
        f.state = 'on'; f.wave = 0; f.t = 0;
      }
      const w = f.g.waves[f.wave], was = f.t;
      f.t += dt;
      let left = 0;
      for (const [k, au, ay, at = 0] of w) {
        const when = 0.1 + at;
        if (f.t < when) left++;
        else if (was < when) { if (run.actors.count() < 11) this.raise(k, au, ay, i); else { f.t = was; left++; } }
      }
      if (left) continue;
      let alive = 0;
      for (const a of list) if (!a.dead && a.n.group === i + 1) alive++;
      if (alive > (f.wave < f.g.waves.length - 1 ? 1 : 0)) continue;
      if (f.wave < f.g.waves.length - 1) { f.wave++; f.t = 0; } else { f.state = 'done'; hearts(run, 5); }
    }
  }
  private raise(k: Group['waves'][0][0][0], u: number, y: number, group: number): void {
    const run = this.run, x = wx(u), c = Math.floor(u + 0.5), up = k !== 'crane' && this.sheet.at(c, y) !== 0 && this.sheet.at(c, y - 1) === 0 ? -1 : 1;
    const a = run.actors.add(KINDS[k], x, y + (k === 'crane' ? 0 : 0.02 * up), WALK, up, run.player.pos.x < x ? Math.PI / 2 : -Math.PI / 2);
    a.n.group = group + 1;
    splash(x, y, 9);
    run.sfx('swish', { x, y, z: WALK, pitch: 2, vol: 0.5 });
  }

  // --- the rest -------------------------------------------------------------------------------------------------------

  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [LOWER - 9 + (this.u > TOP ? RISE : 0), UPPER + 9 + (this.u > CLIMB ? RISE : 0)]; }
  override rescue(): (Spot & { up?: 1 | -1 }) | null {
    this.ink = Math.max(this.ink, 3);
    const s = this.safe, b = this.boat;
    if (s && uOf(s.x) < b.u && uOf(s.x) < 159) { b.u = b.from; b.on = 0; }
    return s;
  }
  dispose(): void {
    this.flight.stop(); this.flight.dispose();
    this.run.view.flat = false;
    this.run.host.root.classList.remove('ink-rift');
    this.colour.dispose(); this.place.dispose(); this.blots.dispose(); this.pot.dispose();
    field.blots = null; field.run = null;
    turnTo(null);
  }
}
