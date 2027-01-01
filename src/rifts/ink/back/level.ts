// The Back of the Painting: the scroll's other side, walked from left to right,
// with its rule turned round. Drawings are solid here and ink eats them: walls
// open, floors drop whoever stands on them, and what comes back lifts you up.
// Where ink was spilled long ago the brush draws it out, and the drawing is
// there again. The land is in sheet.ts, what drawings do in lines.ts, the last
// fight in drafts.ts; here is what happens as you go.

import * as THREE from 'three';
import { M } from '../../../engine/gfx/Marks';
import { damp } from '../../../engine/ease';
import { LIT, P, particles } from '../../../engine/gfx/Particles';
import { m, type Msg } from '../../../i18n';
import type { Mood } from '../../audio';
import type { Spot } from '../../build';
import type { Cast } from '../../folk/cast';
import { FINISHING_STROKE } from '../../folk/items';
import { GateFX, K as G } from '../../gate/GateFX';
import type { Actor } from '../../run/Actors';
import type { RiftBoss } from '../../run/Boss';
import { OUT } from '../../run/Guide';
import { Level, type Air, type Cue, type Goal, type Part } from '../../run/Level';
import type { Run } from '../../run/Run';
import { RiftUI } from '../../run/UI';
import type { Shot } from '../../run/View';
import { Blots } from '../blots';
import { Colour } from '../colour';
import { Drink, THING, type Inked } from '../drink';
import { Flight } from '../flight';
import { field, hold, KINDS, splash } from '../foes';
import { FULL, Pot } from '../hud';
import { Brushwork, drops } from '../manner';
import { InkScene } from '../scene';
import { LOW, TALL, turnTo, uOf, WALK, wx, type Group } from '../scroll';
import { back, INK_GLSL, INK_U } from '../wash';
import { Drafts } from './drafts';
import { backCast } from './folk';
import { Lines, type Line } from './lines';
import { backSheet, HEAP, sOf, sx } from './sheet';

const SILK = new THREE.Color(0.105, 0.155, 0.225);
const SIDE: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 18.5, lift: 2.6, fov: 38, wide: 17 };
const HEAP_VIEW: Shot = { kind: 'side', yaw: 0, on: { x: 0, z: WALK }, dist: 25, lift: 0.8, fov: 38, wide: 20, rise: 3.6 };
/** blocks before a camp at which what belongs to it is put in place */
const SIGHT = 36;
/** how far one throw reaches: its middle, and round that (less than on the front: here it is the ground you stand on) */
const AHEAD = 4, RX = 3.8, RY = 3.4;
const DRIP = 1.7;
const RIGHT = -Math.PI / 2;

/** Ink lies on the silk behind everything too: where a drawing was, a dark stain is left. */
function blotted(run: Run): THREE.Mesh {
  const w = HEAP.s1 + 24, g = new THREE.PlaneGeometry(w, TALL), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...INK_U }, transparent: true, depthWrite: false, vertexShader: /* glsl */ `
varying vec2 vP;
void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: /* glsl */ `
varying vec2 vP;
${INK_GLSL}
void main() {
  float n = inkGrain(vP * 0.9);
  vec3 k = inkAt(vP, n);
  float a = k.x * (0.66 + 0.1 * n) + k.y * 0.25;
  if (a < 0.02) discard;
  gl_FragColor = vec4(SOOT * 1.2, a);
  #include <colorspace_fragment>
}` }));
  m.position.set(sx(w / 2), LOW + TALL / 2, 6.96); m.renderOrder = 1;
  run.scene.add(m);
  return m;
}

interface Fight { g: Group; state: 'wait' | 'on' | 'done'; wave: number; t: number; queue: number[] }

export class Back extends Level implements Inked {
  /** (before anything else here asks for the sheet) */
  readonly sheet = ((): ReturnType<typeof backSheet> => { const s = backSheet(); turnTo(s); back(true); return s; })();
  override readonly kinds = KINDS;
  readonly manner = new Brushwork(this.run);
  override readonly paper = true;
  readonly parts: Part[] = [
    { name: m('The Hem'), camp: 'start' }, { name: m('The Pillars'), camp: 'camp:pillars' }, { name: m('The Three Floors'), camp: 'camp:floors' }, { name: m('The Scrap Heap'), camp: 'camp:heap' },
  ];
  readonly air: Air = {
    fog: SILK.clone(), top: SILK.clone().multiplyScalar(0.9), low: SILK.clone().multiplyScalar(1.05),
    ambient: new THREE.Color(0.46, 0.5, 0.56), sky: new THREE.Color(0.9, 0.95, 1.02),
    key: new THREE.Color(0, 0, 0), dir: new THREE.Vector3(0.3, 0.8, 0.5).normalize(), near: 70, far: 150, open: true,
  };
  override readonly glyph = 'ink';
  override readonly par: [number, number] = [420, 3];
  override readonly prize = { item: FINISHING_STROKE, note: m('Every hit paints a stroke on them. The fourth finishes a dragon, and out it flies'), clue: 'clue:back' };
  readonly colour = new Colour();
  readonly place = new InkScene(this.run, 91);
  private stain = blotted(this.run);
  readonly lines = new Lines(this.run, this.place, this.colour);
  readonly blots = new Blots(this.run);
  readonly drafts: Drafts;
  readonly fights: Fight[] = backSheet().groups.map((g) => ({ g, state: 'wait', wave: -1, t: 0, queue: [] }));
  readonly did = { ink: 0, held: 0, empty: 0, thick: 0, pulled: 0, wall: 0, under: 0, drawn: 0, rode: 0 };
  readonly drink = new Drink(this);
  get host(): Run { return this.run; }
  ink = FULL;
  get full(): number { return FULL + (this.run.crew?.has('had:pouch') ? 1 : 0); }
  rich = 0;
  private pot = new Pot(this.run);
  private drip = 0;
  private wait = 0;
  private fly: { u: number; y: number; t: number; big: number } | null = null;
  private wet: { u: number; y: number; t: number }[] = [];
  private safe: Spot | null = null;
  private off = 0;
  private lost = { wall: 0, lid: 0, spilt: 0, pillar: 0 };
  private near = { u: 0, y: 0 };
  private camps: number[];
  private gate: GateFX | null = null;
  private seam = -1;
  private going = false;

  /** (the same dragon as on the front; the unfinished ones only feel it when they are open) */
  override readonly feat: Flight;
  override fills(a: Actor): boolean { return a.maxHp < 9000 || !!a.n.dragon; }
  constructor(run: Run) {
    super(run);
    run.host.root.classList.add('ink-rift');
    field.blots = this.blots; field.run = run;
    this.camps = this.parts.map((q) => sOf(run.map.at(q.camp).x) - 5);
    this.drafts = new Drafts(this); this.feat = new Flight(run);
    // (a blot that comes down on a drawing eats it as a throw does)
    this.blots.landed = (x, y) => { this.lines.ink(uOf(x), y, 0.9, 0.9); };
    this.cues = this.hints();
  }

  /** how far along the way you are; `u` is the cell of the sheet */
  get s(): number { return sOf(this.run.player.pos.x); }
  get u(): number { return uOf(this.run.player.pos.x); }
  override get leg(): number { const s = this.s; let i = this.run.part; while (i + 1 < this.parts.length && s > this.camps[i + 1]) i++; return i; }
  override get soon(): number { const s = this.s; let i = this.leg; while (i + 1 < this.parts.length && s > this.camps[i + 1] - SIGHT) i++; return i; }

  // --- hints -----------------------------------------------------------------------------------------

  override goal(): Goal | null {
    const run = this.run;
    if (this.drafts.done) return { id: 'out', text: OUT, at: run.map.at('end'), straight: true };
    if (run.part === 3) return this.drafts.fighting ? null : { id: 'heap', text: m('Go into the scrap heap'), at: { x: sx(HEAP.s0 + 6), y: HEAP.y, z: WALK }, straight: true };
    const g = super.goal();
    return g && { ...g, straight: true };
  }
  private hints(): Cue[] {
    const run = this.run, key = RiftUI.key;
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; };
    return [
      { id: 'wall', when: () => this.lost.wall > 1.5, done: () => this.did.wall > 0, text: (t) => light(t ? m('Lines are solid on this side. Tap the brush to ink them away') : m('Lines are solid on this side. Press {key} to ink them away', { key: key() }), t) },
      { id: 'lid', when: () => this.lost.lid > 5, done: () => this.did.under > 0, text: (t) => light(m('Solid rock ahead. Look at what you\'re standing on'), t) },
      { id: 'crowd', when: () => this.fights[0].state === 'on' && this.lines.log.dropped === 0, done: () => this.lines.log.dropped > 0, text: (t) => light(m('They\'re standing on a drawing. You aren\'t'), t) },
      { id: 'spilt', when: () => this.lost.spilt > 3, done: () => this.did.drawn > 0, text: (t) => light(t ? m('There\'s something under that old ink. Hold the brush button to soak it up') : m('There\'s something under that old ink. Hold {key} to soak it up', { key: key() }), t) },
      { id: 'pillar', when: () => this.lost.pillar > 7, done: () => this.did.rode > 0, text: () => m('Ink the pillar away, stand in its spot, and wait') },
      { id: 'rush', when: () => this.drafts.fighting && this.drafts.log.rushes > 0 && this.drafts.log.passed + this.drafts.log.faced === 0, done: () => this.drafts.log.passed + this.drafts.log.faced > 0, text: (t) => light(m('This one\'s a drawing as well. Ink its face, or ink away the floor and drop underneath'), t) },
      { id: 'empty', when: () => this.did.empty > 0 && this.ink === 0, done: () => false, text: () => m('Out of ink. It refills slowly, and faster when you beat enemies') },
    ];
  }

  // --- setting up ----------------------------------------------------------------------------------------

  begin(i: number): void {
    const run = this.run;
    this.colour.fill(0, 9999, 0, 200, 0);
    this.lines.reset(i);
    for (const f of this.fights) { f.state = f.g.part < i ? 'done' : 'wait'; f.wave = -1; f.t = 0; f.queue.length = 0; }
    this.blots.clear(); this.wet.length = 0;
    this.ink = this.full; this.drip = 0; this.rich = 0; this.drink.stop(); this.fly = null; this.safe = null;
    this.drafts.begin();
    if (this.drafts.done) this.light(); else this.dark();
    run.view.set(null, 0); run.view.set(i === 3 ? HEAP_VIEW : SIDE, 0); run.view.cut();
  }
  /** On foot past a camp: nothing is set up anew. */
  override pass(i: number): void {
    for (const f of this.fights) if (f.g.part < i) { f.state = 'done'; f.wave = -1; f.queue.length = 0; }
    this.ink = this.full; this.drip = 0;
    if (i === 3) this.drafts.begin();
  }

  // --- the end ----------------------------------------------------------------------------------------------

  /** The last of them is at peace. */
  won(): void {
    this.run.sfx('seal'); this.run.shake(0.6, 0.2);
    this.lines.restore();
    this.run.cleared();
    this.light();
  }
  private light(): void {
    if (this.gate) return;
    const p = this.run.map.at('end'), c = 0x9fc0f0, g = this.gate = new GateFX(this.run.scene);
    g.begin();
    g.add(G.FLOOR, p.x, p.y + 0.03, p.z, 7, 0, 0, c, 0.5); g.add(G.HALO, p.x, p.y - 0.7, p.z, 5, 5, 0, c, 0.5);
    this.seam = g.add(G.SEAM, p.x, p.y - 0.05, p.z, 3.6, 3.4, 0, c, 1);
    g.done();
  }
  private dark(): void { this.gate?.dispose(); this.gate = null; }
  private leaving(dt: number): void {
    const g = this.gate, r = this.run.host.renderer, p = this.run.player, e = this.run.map.at('end');
    if (!g) return;
    g.frame(this.run.save.time, r.camera, r.canvas.clientHeight);
    g.open(this.seam, 1 + 0.15 * Math.sin(this.run.save.time * 2));
    void dt;
    if (!this.going && !p.dead && this.run.seal.state === 'none' && Math.hypot(p.pos.x - e.x, p.pos.y - e.y) < 1) { this.going = true; this.run.finish(); }
  }

  // --- throwing ink, and drawing it out --------------------------------------------------------------------

  override wants(): boolean {
    const p = this.run.player, d = this.run.view.pointing;
    if (!this.run.view.away || this.ink <= 0) return false;
    const u = this.u + (d ? -d.x : Math.sin(p.yaw) >= 0 ? 1 : -1) * AHEAD, y = p.pos.y + 1 + (d ? d.y : 0.12) * AHEAD, off = (v: number, a: number, b: number): number => (v < a ? a - v : v > b ? v - b : 0);
    return this.lines.all.some((l) => this.lines.there(l) && (off(u, l.p.u0, l.p.u1) / RX) ** 2 + (off(y, l.p.y0, l.p.y1 + 1) / RY) ** 2 <= 1);
  }
  override ability(): boolean {
    const run = this.run, p = run.player;
    if (run.view.moving || !run.view.away) return false;
    this.drink.press();
    if (this.wait > 0) return false;
    if (this.ink <= 0) { this.did.empty++; run.sfx('flipDud'); return false; }
    const u = this.u, y = p.pos.y + 1, face = Math.sin(p.yaw) >= 0 ? 1 : -1, n = this.near, seen = run.view.pointing;
    let du = face, dy = 0.12, far = AHEAD;
    if (seen) { du = -seen.x; dy = seen.y; } else {
      if (!this.drafts.nearest(p.pos.x, y, n)) {
        // somebody close by; else the drawing before you; else the one under your feet
        let best: Actor | null = null, d = 5.5;
        for (const a of run.actors.list) { if (a.dead || a.stun > 0.4 || a.n.dragon) continue; const e = Math.hypot(a.pos.x - p.pos.x, a.my - y) + ((uOf(a.pos.x) - u) * face < -1 ? 3 : 0); if (e < d) { d = e; best = a; } }
        const line = this.lines.target(u, y - 0.6, face, 7.5, n);
        if (best && !(line && this.lines.bears(best))) { n.u = uOf(best.pos.x); n.y = best.my; } else if (best) { n.u = uOf(best.pos.x) + face * 0.6; n.y = best.pos.y; } else if (!line) { n.u = u + face * 5; n.y = y; }
      }
      const l = Math.hypot(n.u - u, n.y - y) || 1;
      du = (n.u - u) / l; dy = (n.y - y) / l; far = Math.min(5.6, l);
    }
    this.ink--; this.wait = 0.26; this.did.ink++;
    if (this.ink === 0) this.drip = 0;
    this.fly = { u: u + du * far, y: y + dy * far, t: 0, big: this.rich };
    this.rich = 0;
    run.host.renderer.triggerSwing(); run.sfx('splash');
    const tx = wx(this.fly.u), ty = this.fly.y;
    for (let i = 0, c = particles.amount(30); i < c; i++) {
      const a = Math.random() * 6.28, q = Math.sqrt(Math.random()), T = 0.2 + Math.random() * 0.2, ex = tx + Math.cos(a) * q * RX * 0.8, ey = ty + Math.sin(a) * q * RY * 0.8;
      particles.add({ kind: P.INK, x: p.pos.x, y: y + 0.2, z: 8.6 + Math.random() * 1.6, vx: (ex - p.pos.x) / T, vy: (ey - y) / T + 5 * T, vz: 0, life: T, size: 0.18, grow: 0.1, r: 0.012, g: 0.013, b: 0.018, a: 0.95, grav: 10, lit: LIT.SELF, inT: 0.02, outT: 0.12 });
    }
    return true;
  }
  override get charged(): boolean { return this.ink > 0; }
  override get cast(): Cast { return backCast; }
  override daub(x: number, y: number): boolean { this.land(uOf(x), y); return true; }
  override gust(x: number, y: number, _z: number, d: { x: number }, reach: number): void { this.blots.blow(x, y, d.x < 0 ? -1 : 1, reach); }

  private land(u: number, y: number, big = 0): void {
    const run = this.run, rx = big ? 6.6 : RX, ry = big ? 5.4 : RY, p = run.player, under = this.lines.under(p.pos.x, p.pos.y), x = wx(u);
    if (big) { run.shake(0.3, 0.16); run.sfx('slam', { vol: 0.6, pitch: -2 }); splash(x, y, 26); }
    this.colour.splash(u, y, rx * 0.8, ry * 0.8); this.wet.push({ u, y, t: 0 });
    const n = this.lines.ink(u, y, rx, ry);
    if (n) this.did.wall++;
    if (under && !this.lines.there(under)) this.did.under++;
    this.drafts.inked(x, y, rx, ry);
    let c = 0;
    for (const a of run.actors.list) {
      if (a.dead || a.n.dragon) continue;
      const q = (uOf(a.pos.x) - u) / (rx + a.kind.box.w / 2), e = (a.my - y) / (ry + a.kind.box.h / 2);
      if (q * q + e * e < 1) { hold(a, run); c++; }
    }
    this.did.held += c;
    if (n || c > 1) run.shake(0.12, 0.05);
  }

  /** The brush draws the ink out of a drawing's place: back it comes, at once. */
  sip(dt: number, d: Drink, x: number, y: number): boolean {
    let any = false;
    for (const l of this.lines.all) {
      if (!this.lines.wet(l)) continue;
      const q = l.p, u = Math.max(q.u0, Math.min(q.u1, this.u)), v = Math.max(q.y0, Math.min(q.y1 + 1, y));
      if (!d.reaches(u, v)) { l.out = Math.max(0, l.out - dt); continue; }
      any = true;
      l.out += dt / (THING * 1.4);
      d.stream(wx(q.u0 + Math.random() * (q.u1 - q.u0)), q.y0 + Math.random() * (q.y1 - q.y0 + 1), x, y, dt * 70);
      if (l.out < 1 || this.pressed(l)) continue;
      this.lines.draw(l); this.did.drawn++; d.log.things++; d.gain();
    }
    return any;
  }
  /** would it press you against a ceiling? */
  private pressed(l: Line): boolean { const p = this.run.player, w = this.run.world, u = this.u; if (u < l.p.u0 - 0.8 || u > l.p.u1 + 0.8 || p.pos.y >= l.p.y1 + 1 || p.pos.y + 1.8 <= l.p.y0) return false; for (let y = 1; y < 3; y++) if (w.isSolidAt(Math.floor(p.pos.x), l.p.y1 + y, 8)) return true; return false; }

  /** Right after a throw a blow reaches as far as the ink: everyone it holds takes it. */
  override follow(d: { x: number; y: number; z: number }, _counter: boolean, hit: (a: Actor, times: number, push: number, lift: number) => boolean): boolean {
    const run = this.run, p = run.player, y = p.pos.y + 1, s = d.x < 0 ? -1 : 1, list = run.actors.list.filter((a) => !a.dead && !a.n.dragon && a.n.held > 0 && (a.pos.x - p.pos.x) * s > -1 && Math.abs(a.pos.x - p.pos.x) < 7 && Math.abs(a.my - y) < 2.6);
    if (!list.length) return false;
    run.host.renderer.triggerSwing(); run.sfx('sweep', { pitch: 2 });
    this.manner.marks.add({ kind: M.CUT, x: p.pos.x + s * 3.9, y: y - 0.1, z: 10.25, dx: s, dy: 0.02, w: 7.4, h: 1.7, bend: 0.4 * s, life: 0.42, color: 0xe9e6dc, a: 0.9, dry: 0.5 }); drops(p.pos.x + s * 5, y, 10, s * 8, 2, 2);
    for (const a of list) { hit(a, 1.15, 0.5, 2.5); if (!a.dead) { a.stun = Math.max(a.stun, 1.2); a.n.held = Math.max(a.n.held, 1.2); } }
    return true;
  }
  override beaten(a: Actor): void { if (this.ink < this.full) this.ink++; splash(a.pos.x, a.my, 8); }

  // --- each frame --------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    if (!p.onGround && !p.onLadder && !run.combat.slam) { const w = run.view.push; p.vel.x = damp(p.vel.x, w * 6.5, Math.abs(w) > 0.2 ? 5 : 3.5, dt); }
    this.off = p.onGround ? 0 : this.off + dt;
    if (run.host.input.held('jump') && this.off > 0 && this.off < 0.11 && p.vel.y <= 0 && !p.dead) { p.vel.y = 8.9; this.off = 1; }
    p.clearFall();
    this.wait = Math.max(0, this.wait - real);
    if (this.fly && (this.fly.t += real) > 0.13) { const f = this.fly; this.fly = null; this.land(f.u, f.y, f.big); }
    if (this.ink < (this.drafts.fighting ? 3 : 2)) { this.drip += real / DRIP; if (this.drip >= 1) { this.ink++; this.drip = 0; } }
    this.drink.update(real);
    const lifted = this.lines.log.lifted;
    this.lines.update(dt, real);
    if (this.lines.log.lifted > lifted) this.did.rode++;
    this.fighting(dt);
    this.blots.update(dt);
    this.drafts.update(dt, real);
    this.leaving(real);
    this.puzzled(dt);
    // what was thrown dries: the silk takes it in
    for (let i = this.wet.length - 1; i >= 0; i--) { const w = this.wet[i]; if ((w.t += dt) < 1.6) continue; this.colour.wash(w.u - 8, w.u + 8, w.y - 7, w.y + 7, dt * 0.8); if (w.t > 3.4) this.wet.splice(i, 1); }
    // (old ink stays where it is)
    this.air.open = run.view.away;
    this.colour.update(real); this.place.update(real, 0);
    this.pot.update(real, this.ink, this.drip, run.host.playing() && run.view.away && !p.dead, this.full, this.rich > 0);
    if (run.view.shot === SIDE && this.leg === 3 && this.s > HEAP.s0 - 4) run.view.set(HEAP_VIEW);
    // land under you: where you are put back after a fall
    const u = Math.floor(this.u + 0.5), y = Math.round(p.pos.y), s = this.sheet;
    if (p.onGround && Math.abs(p.pos.y - y) < 0.05 && s.at(u, y - 1) && s.at(u + 1, y - 1) && s.at(u - 1, y - 1)) this.safe = { x: wx(u), y, z: WALK, yaw: RIGHT };
  }
  /** Standing about before something: how long. */
  private puzzled(dt: number): void {
    const l = this.lost, p = this.run.player.pos, u = this.u;
    const by = (name: string, d: number): Line | undefined => this.lines.named(name).find((q) => u > q.p.u0 - d && u < q.p.u1 + d && Math.abs(p.y - q.p.y0) < 4);
    const wall = by('wall', 5), lid = by('lid', 1.5), spilt = by('spilt', 4), pillar = by('pillar', 6);
    if (wall && this.lines.there(wall)) l.wall += dt;
    if (lid && this.lines.there(lid)) l.lid += dt;
    if (spilt && spilt.left === Infinity) l.spilt += dt;
    if (pillar && this.did.rode === 0) l.pillar += dt;
  }

  // --- fights --------------------------------------------------------------------------------------------------------

  private fighting(dt: number): void {
    const run = this.run, s = this.s, y = run.player.pos.y, list = run.actors.list;
    let big: Actor | null = null;
    for (const a of list) if (a.kind.id === 'seal' && !a.dead) big = a;
    if (this.drafts.fighting) run.ui.foe(this.drafts.name, this.drafts.hp / this.drafts.maxHp); else run.ui.foe(big ? m('The Walking Seal') : null, big ? big.hp / big.maxHp : 0);
    this.fights.forEach((f, k) => {
      if (f.state === 'done' || run.player.dead) return;
      const { g } = f;
      if (f.state === 'wait') {
        if (g.part !== this.leg || s < g.u || s > g.u1 + 5 || Math.abs(y - g.y) > 4.5) return;
        f.state = 'on'; f.wave = 0; f.t = 0; f.queue.length = 0;
      }
      const w = g.waves[f.wave];
      f.t += dt;
      let left = 0, alive = 0;
      w.forEach(([id, as, ay, at = 0], i) => {
        if (f.queue.includes(i)) return;
        if (f.t < 0.1 + at || run.actors.count() >= 12) { left++; return; }
        f.queue.push(i);
        const x = sx(as), a = run.actors.add(KINDS[id], x, ay + 0.02, WALK, 1, run.player.pos.x < x ? Math.PI / 2 : -Math.PI / 2);
        a.n.group = k + 1; splash(x, ay, id === 'seal' ? 30 : 9); run.sfx('swish', { x, y: ay, z: WALK, pitch: 2, vol: 0.5 });
      });
      for (const a of list) if (!a.dead && a.n.group === k + 1) alive++;
      if (left || alive > (f.wave < g.waves.length - 1 ? 1 : 0)) return;
      if (f.wave < g.waves.length - 1) { f.wave++; f.t = 0; f.queue.length = 0; } else f.state = 'done';
    });
  }

  override rescue(): (Spot & { up?: 1 | -1 }) | null { this.ink = Math.max(this.ink, 3); return this.safe ? { ...this.safe, up: 1 } : null; }
  override bounds(): [number, number] { return [38, 166]; }
  override mood(): Partial<Mood> { return { colour: this.drafts.fighting ? 0.7 : 0.1 }; }
  override get boss(): RiftBoss | null { return this.drafts.done || (this.drafts.phase === 0 && this.drafts.omen <= 0) ? null : this.drafts; }

  dispose(): void {
    this.run.host.root.classList.remove('ink-rift');
    this.stain.removeFromParent(); this.stain.geometry.dispose(); (this.stain.material as THREE.Material).dispose();
    this.feat.dispose(); this.drafts.dispose(); this.dark(); this.colour.dispose(); this.place.dispose(); this.blots.dispose(); this.pot.dispose();
    field.blots = null; field.run = null;
    turnTo(null); back(false);
  }
}
