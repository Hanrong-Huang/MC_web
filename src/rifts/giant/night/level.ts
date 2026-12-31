// After Lights Out, the other side of the Giant's Room: the same room on the
// last night, everything in cartons, and the cat awake. The front of it is about
// what you can do big and small. Here being big is a noise, and the cat comes to
// it: so what is too heavy for you is done by calling the cat there and not being
// there any more. Its eyes are the only light, and what they light up, it sees.
// (Room: plan.ts, map.ts. The cat: prowl.ts, ground.ts. What gives way: things.ts.)

import * as THREE from 'three';
import { m, type Msg } from '../../../i18n';
import { LIT, P, particles } from '../../../engine/gfx/Particles';
import { riftMap, type Spot } from '../../build';
import type { Cast } from '../../folk/cast';
import { CATS_PAW } from '../../folk/items';
import { GateFX, K as G } from '../../gate/GateFX';
import type { Actor } from '../../run/Actors';
import { OUT } from '../../run/Guide';
import { Level, type Air, type Cue, type Goal, type Part } from '../../run/Level';
import { Chips } from '../../run/Manner';
import type { Run } from '../../run/Run';
import { RiftUI } from '../../run/UI';
import { Band } from '../band';
import { BIG, Fights } from '../fights';
import { cogs, KINDS, setBand, setRun, setTricks } from '../foes';
import { Props } from '../props';
import { FLOOR as F, roomOf } from '../room';
import { GiantScene } from '../scene';
import { prepare, RoomSet, U } from '../set';
import { Size } from '../size';
import { Tricks } from '../tricks';
import { nightCast } from './folk';
import { BOX, BUTTON, CAMPS, EAR, GATE, HUTS, PEN, RULER } from './plan';
import { Prowl } from './prowl';
import { Things } from './things';
import '../giant.css';

/** what the night does to the light of the room (all colours linear) */
const DARK: [keyof typeof U, number, number, number][] = [['uMoon', 0.2, 0.29, 0.46], ['uSky', 0.085, 0.105, 0.17], ['uGround', 0.035, 0.034, 0.055], ['uLamp', 0, 0, 0], ['uDimCol', 2.3, 1.05, 0.55], ['uHall', 0, 0, 0], ['uAir', 0.014, 0.02, 0.042], ['uYou', 0.2, 0.17, 0.15]];

export class Night extends Level {
  readonly manner = new Chips(this.run, { cut: 0xf2e6cf, charged: 0xd98a4a, counter: 0x6aa6b5, bits: [0xb98a5a, 0xe2d6bd, 0xa9523c], dust: 0xcdbfa6 });
  override readonly made = 'wood';
  override readonly kinds = KINDS;
  override readonly tight = true;
  readonly parts: Part[] = [{ name: m('Under the Bed'), camp: CAMPS[0][0] }, { name: m('The Packed Room'), camp: CAMPS[1][0] }, { name: m('The Night Watch'), camp: CAMPS[2][0] }, { name: m('Its Own Box'), camp: CAMPS[3][0] }];
  readonly air: Air = {
    fog: new THREE.Color(0.014, 0.02, 0.042), top: new THREE.Color(0.01, 0.015, 0.032), low: new THREE.Color(0.01, 0.012, 0.022),
    ambient: new THREE.Color(0.1, 0.11, 0.16), sky: new THREE.Color(0.2, 0.22, 0.33),
    key: new THREE.Color(0.12, 0.17, 0.27), dir: new THREE.Vector3(0.8232, 0.5659, -0.0515), near: 34, far: 110,
  };
  override readonly par: [number, number] = [420, 4];
  override readonly prize = { item: CATS_PAW, note: m('Its third blow is a paw out of the dark, down on all of them at once'), clue: 'clue:label' };
  readonly size = new Size(this.run);
  readonly tricks = new Tricks(this.run, this.size);
  readonly band = new Band(this.run);
  readonly place: GiantScene;
  readonly set: RoomSet;
  readonly props: Props;
  readonly fights: Fights;
  readonly things: Things;
  readonly cat: Prowl;
  /** for the hints and the tests */
  readonly did = { thumps: 0, crushed: 0, squashed: 0, vain: 0 };
  won = false;
  private was: [THREE.Color, THREE.Color][] = [];
  private airP = new THREE.Vector2();
  private gate: GateFX | null = null; private seam = -1; private tune = 0; private going = false;
  private step = 0; private gait = 0;
  private stuck = { id: '', t: 0 };
  /** grown in the air: the noise comes when you land */
  private due = false;
  private safe: Spot | null = null;
  private thump: { x: number; y: number; z: number; t: number } | null = null;

  constructor(run: Run) {
    super(run);
    const room = roomOf(run.map);
    for (const [k, r, g, b] of DARK) { const c = U[k].value as THREE.Color; this.was.push([c, c.clone()]); c.setRGB(r, g, b); }
    this.airP.copy(U.uAirP.value); U.uAirP.value.set(24, 120);
    setTricks(this.tricks); setBand(run, this.band); setRun(run);
    this.set = new RoomSet(run.scene, run.host.renderer, room, 'night');
    this.place = new GiantScene(run, true);
    this.props = new Props(run, room, this.size, { pad: () => { this.props.shut('gate', false); this.cat.ground.survey(GATE.x0, 52, GATE.x1, 57); }, fell: () => { /* */ }, pushing: () => { /* */ } });
    this.fights = new Fights(run, this.band, [{ n: 1, part: 2, y: F, pen: PEN, most: 7, waves: [[['soldier', 3], ['beetle', 2]], [['major', 1], ['soldier', 2], ['beetle', 2]]], gates: [[86, 43.5, 12, false, 6]] }], () => { /* */ });
    this.things = new Things(run);
    this.cat = new Prowl(run, this.place, this.size, this.band, { bait: (x, z) => this.bait(x, z), landed: (x, z) => this.landed(x, z), within: (x, z) => this.within(x, z) });
    this.size.onTurn = (big) => { this.due = false; if (!big) { this.tricks.shrunk(); return; } this.tricks.grown(); const p = run.player.pos; if (run.player.onGround) this.noise(p.x, p.y, p.z); else this.due = true; };
    this.tricks.onFall = (x, y, z) => this.noise(x, y, z);
    this.tricks.under = () => this.cat.tripped();
    this.cues = this.hints();
  }
  /** (the way over is shown from the top of the high wall) */
  override get leg(): number { const p = this.run.player.pos, i = this.run.part; return i === 1 && p.z < 53 && p.x > 80 ? 2 : i === 2 && ((p.x < 64.5 && p.y > F + 4) || this.over) ? 3 : i; }
  get fought(): boolean { return this.fights.get(1).state === 'done'; }
  private within(x: number, z: number): boolean { return x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1; }

  // --- noise, and who comes for it ------------------------------------------------------------------------------------

  /** You are big all at once: the boards say so. */
  private noise(x: number, y: number, z: number): void {
    const run = this.run;
    this.did.thumps++;
    this.thump = { x, y, z, t: 0 };
    run.sfx('impact', { x, y, z, vol: 0.4, pitch: -3 });
    if (run.part === 3 || this.leg === 3) this.things.pop(x, z, this.cat.inBox);
    this.count();
    if (!this.won) this.cat.hear(x, z, true);
  }
  /** All four folded: it can't get out any more, and lies down. */
  private count(): void {
    if (this.won || this.things.left || !this.cat.inBox) return;
    this.won = true; this.cat.sleep();
    this.run.sfx('seal'); this.run.shake(0.4, 0.15);
    (this.run.save.bag ??= {}).flaps = 15;
    this.run.crew.again.in(1.6, null, () => { this.run.cleared(); this.light(); });
  }
  private bait(x: number, z: number): { x: number; z: number; grace?: number } | null {
    if (this.within(x, z)) return { x: Math.max(BOX.x0 + 6, Math.min(BOX.x1 - 6, x)), z: Math.max(BOX.z0 + 6, Math.min(BOX.z1 - 6, z)) };
    const b = BUTTON, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (!this.props.isDown(b.id) && Math.hypot(x - cx, z - cz) < 3) return { x: cx, z: cz };
    return this.things.bait(x, z);
  }
  private landed(x: number, z: number): void {
    const run = this.run;
    this.props.struck(x, F, z, 9);
    const c = this.things.struck(x, z); if (c) { this.did.crushed++; this.cat.ground.survey(...c); }
    let n = 0;
    for (const a of [...run.actors.list]) {
      const d = Math.hypot(a.pos.x - x, a.pos.z - z) - a.kind.box.w / 2;
      if (a.dead || d > 4 || Math.abs(a.pos.y - F) > 3) continue;
      if (run.actors.hit(a, { dmg: a.kind.weight > 0.9 ? 62 : 40, x, z, push: 7, lift: 9, heavy: true, breaks: true, stop: 0.05, from: 'world' })) n++;
    }
    if (n) { this.did.squashed += n; run.combat.chain(n); cogs(x, F + 1, z, 10 * n, 7); run.punch(0, 6); }
  }

  // --- what to do, and what helps ---------------------------------------------------------------------------------------

  override goal(): Goal | null {
    const run = this.run, p = run.player.pos, i = this.leg, at = (x: number, z: number, y = F): { x: number; y: number; z: number } => ({ x, y, z });
    if (this.won) return { id: 'out', text: OUT, at: run.map.at('end') };
    if (i === 0) return this.things.crate('bed').down ? { id: 'bedout', text: m('Out from under the bed'), at: at(42, 64.5) } : { id: 'bed', text: m('Find a way out from under the bed'), at: at(32, 64.5) };
    if (i === 1) return this.props.isDown(BUTTON.id) ? { id: 'gate', text: m('Through the gate'), at: at((GATE.x0 + GATE.x1) / 2, 51) } : { id: 'button', text: m('Open the gate: there is a stiff button'), at: at((BUTTON.x0 + BUTTON.x1) / 2, (BUTTON.z0 + BUTTON.z1) / 2) };
    if (i === 2) {
      const s = this.fights.get(1).state;
      if (s === 'wait') return { id: 'watch', text: m('Past the night watch'), at: at(86, 40) };
      if (s !== 'done') { const a = this.fights.left; return { id: 'fight', text: m('Get rid of the night watch'), ...(a ? { at: a.pos, foe: true, straight: true } : {}) }; }
      const e = RULER.high * (RULER.half - 1), hx = RULER.x + e; // (first where the cat is wanted, then where you are)
      return { id: 'over', text: m('Get over the high wall'), at: at(this.cat.coming(hx, RULER.z) ? RULER.x - e : hx, RULER.z) };
    }
    if (p.x > 57.5 && p.y > F + 4) return { id: 'down', text: m('Down to the box with the holes in it'), at: at(52, 31), straight: true };
    return this.cat.inBox ? { id: `flap${this.things.left}`, text: m('Shut a flap while it is in there') } : { id: `box${this.things.left}`, text: m('Get the cat into its own box'), at: at((BOX.x0 + BOX.x1) / 2, (BOX.z0 + BOX.z1) / 2) };
  }
  private hints(): Cue[] {
    const run = this.run, p = run.player, d = this.did, T = this.things, C = this.cat, key = (): { key: Msg } => ({ key: RiftUI.key() });
    const light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; }, here = (id: string, secs: number): boolean => this.stuck.id === id && this.stuck.t > secs;
    return [
      { id: 'heavy', when: () => here('bed', 9) && d.thumps === 0, done: () => d.thumps > 0, text: () => m('You can\'t move that carton. Something out there could') },
      { id: 'call', when: () => here('bed', 20) && !T.crate('bed').down, done: () => T.crate('bed').down, text: (t) => light(t ? m('Beside the carton, tap to be small and tap again to grow: that thumps, and the cat jumps on it') : m('Beside the carton, press {key} to be small and again to grow: that thumps, and the cat jumps on it', key()), t) },
      { id: 'dark', when: () => this.leg === 1 && C.log.seen > 0, done: () => C.log.seen === 0 || run.t > 40, text: () => m('What the light touches, it sees. Go round behind the cartons, small') },
      { id: 'button', when: () => this.leg === 1 && !this.props.isDown(BUTTON.id) && (this.props.stiff > 0 || here('button', 40)), done: () => this.props.isDown(BUTTON.id), text: (t) => light(m('Too stiff for you, but not for the cat. Grow on it, be small again, and run'), t) },
      { id: 'watch', when: () => !!this.fights.on && this.fights.on.t > 6 && d.squashed === 0, done: () => d.squashed > 0, text: (t) => light(m('Grow in the middle of them, be small again and slip away. The cat lands on them all'), t) },
      { id: 'ruler', when: () => this.leg === 2 && this.fought && here('over', 10), done: () => T.ruler.thrown > 0, text: (t) => light(T.ruler.heavy > 0 ? m('Small, you fly much higher') : m('Grow under the red end of the ruler. Then be small and run through the hole to the green end, before the cat lands on the red one'), t) },
      { id: 'boxin', when: () => run.part === 3 && !C.inBox && C.log.boxed === 0 && p.pos.y < F + 3 && this.stuck.t > 12, done: () => C.log.boxed > 0, text: (t) => light(m('In by the hole at the foot of the box. Grow in there, be small again, and out by the hole'), t) },
      { id: 'flap', when: () => run.part === 3 && C.log.boxed > 0 && T.left === 4 && (C.inBox || this.stuck.t > 6), done: () => T.left < 4, text: (t) => light(m('While it is in there, grow under a flap from outside: it pulls the flap shut'), t) },
    ];
  }

  // --- setting up -------------------------------------------------------------------------------------------------------------

  begin(i: number): void {
    const run = this.run, bag = (run.save.bag ??= {});
    this.size.reset(); this.band.clear(); this.tricks.begin(); this.fights.begin(i); this.things.begin(i);
    this.props.reset(() => i <= 1); if (i > 1) { this.props.shut('gate', false, true); }
    this.won = !!bag.paid; this.going = false; this.thump = null; this.safe = null;
    this.things.flaps.forEach((f, n) => { f.shut = !!((bag.flaps ?? 0) >> n & 1); f.k = f.shut ? 1 : 0; });
    this.cat.begin(i); this.harder();
    this.stuck = { id: '', t: 0 };
    if (this.won) { this.cat.body.put((BOX.x0 + BOX.x1) / 2, F, (BOX.z0 + BOX.z1) / 2, 0.6); this.cat.sleep(); this.light(); } else this.dark();
  }
  /** On foot past a camp: all goes on as it is, and the cat comes after. */
  override pass(i: number): void { this.band.open(); this.fights.pass(i); this.cat.follow(i); }
  override ready(i: number): boolean { return !this.fights.on && this.run.player.onGround && (i < 3 || this.run.player.pos.y > F + 6); } // (the last one is up on the wall, not beside it)
  /** (the ruler throws you over the wall wherever it likes) */
  override past(i: number): boolean { return i === 3 && this.over && this.run.player.onGround; }
  private get over(): boolean { const p = this.run.player.pos; return p.z < 48 && (p.x < 57.7 || (p.x < 64.5 && p.y > F + 6)); }
  /** Each time it has got out again it knows a little more. */
  private harder(): void {
    const n = this.run.part === 3 ? 4 - this.things.left : 0, c = this.cat;
    c.stay = [5.2, 4.8, 4.4, 4.2][Math.min(3, n)]; c.gather = n === 1 ? 1.25 : 0.8; c.shut = n === 2 && !c.inBox;
  }

  // --- each frame -----------------------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, C = this.cat;
    this.size.update(real); this.tricks.update(dt); this.band.update(dt, real); this.props.update(dt); this.fights.update(dt, real);
    const folded = this.things.left; this.things.update(dt); if (this.things.left !== folded) this.harder();
    if (C.log.boxed && !this.won) { const n = this.things.flaps.reduce((v, f, i) => v | (f.shut ? 1 << i : 0), 0), bag = (run.save.bag ??= {}); if (bag.flaps !== n) { bag.flaps = n; this.harder(); } }
    C.update(dt);
    if (run.part < 3 && this.leg === run.part + 1 && C.part !== this.leg && run.part !== 2) C.follow(this.leg);
    if (this.due && p.onGround) { this.due = false; this.noise(p.pos.x, p.pos.y, p.pos.z); }
    if (run.crew.talking) C.hush(); // (it lets people finish)
    this.fetch(dt);
    this.steps(dt); this.ringing(dt); this.leave(real);
    // out of its sight you get your breath back
    if (!p.dead && p.hp < 14 && this.size.small && !C.lit && !C.busy) p.hp = Math.min(14, p.hp + dt * 0.6);
    const big = run.actors.list.find((a) => !!BIG[a.kind.id] && !a.dead);
    run.ui.foe(big ? BIG[big.kind.id]! : null, big ? big.hp / big.maxHp : 0);
    U.uIn.value.set(p.pos.x, p.pos.y + 1.6 + p.box.h, p.pos.z);
    { const id = this.goal()?.id ?? ''; if (id !== this.stuck.id) this.stuck = { id, t: 0 }; else if (!p.dead && run.host.playing()) this.stuck.t += real; }
    if (p.onGround && p.pos.y > F - 0.1) this.safe = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw };
    const g = this.size.small ? 'giant-big' : 'giant-small';
    if (this.glyph !== g) (this as { glyph: string }).glyph = g;
    this.place.update(real);
  }
  /** Nobody of the watch stays under a book, where you can't get at them. */
  private fetch(dt: number): void {
    if (!this.fights.on) return;
    for (const a of this.run.actors.list) for (const [x0, z0, x1, z1] of HUTS) {
      if (a.dead || a.pos.y > F + 1 || a.pos.x < x0 - 0.3 || a.pos.x > x1 + 0.3 || a.pos.z < z0 - 0.3 || a.pos.z > z1 + 0.3) continue;
      const s = a.pos.z < (z0 + z1) / 2 ? -1 : 1; a.vel.z += s * 46 * dt;
    }
  }
  /** Big steps on bare boards can be heard from near by. */
  private steps(dt: number): void {
    const p = this.run.player, v = Math.hypot(p.vel.x, p.vel.z);
    if (this.size.small || p.dead || !p.onGround || v < 2) { this.gait = 0; return; }
    if ((this.gait += v * dt) < 3.2) return;
    this.gait = 0; this.step++;
    if (Math.hypot(p.pos.x - this.cat.body.pos.x, p.pos.z - this.cat.body.pos.z) < EAR.step) this.cat.hear(p.pos.x, p.pos.z, false);
  }
  /** The noise goes out over the floor, so that one sees that it is one. */
  private ringing(dt: number): void {
    const q = this.thump;
    if (!q || dt <= 0) return;
    const was = q.t; q.t += dt;
    if (q.t > 0.9) { this.thump = null; return; }
    if (Math.floor(was * 24) === Math.floor(q.t * 24)) return;
    const r = 0.8 + q.t * 17, n = particles.amount(Math.round(10 + r * 2.4));
    for (let i = 0; i < n; i++) { const u = (i + (Math.floor(q.t * 24) & 1) * 0.5) / n * 6.283; particles.add({ kind: P.DOT, x: q.x + Math.cos(u) * r, y: q.y + 0.12, z: q.z + Math.sin(u) * r, vx: Math.cos(u) * 5, vy: 0, vz: Math.sin(u) * 5, life: 0.3, size: 0.07, grow: 0.02, r: 0.95, g: 0.84, b: 0.6, a: 0.55 * (1 - q.t), lit: LIT.SELF, inT: 0.03, outT: 0.2 }); }
  }

  // --- the end ----------------------------------------------------------------------------------------------------------------------

  private light(): void {
    if (this.gate) return;
    const e = this.run.map.at('end'), c = 0xffb27a, g = this.gate = new GateFX(this.run.scene);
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

  // --- what Run asks -------------------------------------------------------------------------------------------------------------------

  override ability(): boolean { return this.size.turn(); }
  override get charged(): boolean { return !this.size.held; }
  override readonly glyph: string = 'giant-small';
  override get cast(): Cast { return nightCast; }
  override launched(): void { this.tricks.shot = 0.7; }
  override mood(): { small: number; inside: number } { return { small: this.size.k, inside: 0 }; }
  /** it has seen or heard you, and you are not under anything */
  override get tense(): boolean { return !this.won && this.cat.busy && !this.cat.hidden(); }
  override bounds(): [number, number] { return [F - 14, 150]; }
  override rescue(): Spot | null { return this.safe; }
  override beaten(a: Actor): void { if (a.kind.weight > 0.9) cogs(a.pos.x, a.my, a.pos.z, 20); }
  dispose(): void {
    this.dark();
    for (const [c, w] of this.was) c.copy(w);
    U.uAirP.value.copy(this.airP); U.uFlash.value = 0; U.uYou.value.setRGB(0, 0, 0);
    this.run.player.resize(1); setRun(null); setTricks(null);
    this.cat.dispose(); this.things.dispose(); this.fights.dispose(); this.band.dispose(); this.props.dispose(); this.place.dispose(); this.set.dispose();
  }
}
// (fetched on the way in: the room is lit while the light opens)
prepare(roomOf(riftMap('giant-')), 'night');
