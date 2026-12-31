// Learning the abilities. Each new one is used once by itself; then a shadow
// shows what it makes together with one you had before, you do it on practice
// figures, its sign flies to its place on the wheel, and you pick it from there.
// One line at a time, and it waits until that is done. At home it begins at a
// quiet moment, is offered and not forced, and goes on where it was left. What
// was learnt is kept with the abilities themselves (Abilities.used, known).

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { B, isSolid, isWet } from '../engine/Blocks';
import { CY } from '../engine/Chunk';
import type { EntityManager } from '../engine/EntityManager';
import type { Input } from '../engine/Input';
import { bindingFor, keyMsg } from '../engine/Keybinds';
import { P, particles } from '../engine/gfx/Particles';
import { reducedMotion } from '../engine/ease';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import { m, put, type Msg } from '../i18n';
import { el } from '../ui/dom';
import { touchUI } from '../ui/TouchControls';
import type { Abilities } from './Abilities';
import { picture } from './Badge';
import { ABILITIES, MOVES, idOf, type AbilityId, type Move } from './ids';
import { Scene } from './Scenes';
import { Show, shows, type Wall } from './Shadow';
import { sound } from './sounds';
import { Straw } from './Straw';

/** seconds: of quiet before it is offered, how long the offer stands, until it is made again */
const QUIET = 4, STANDS = 22, AGAIN = 420;
/** how far the figures stand from you, and how far you may walk from them */
const AHEAD = 5.6, LEASH = 17;
/** key words of each step: before the first press, before the second, and while it runs (seconds it may) */
interface Words { one: (tap: Msg) => Msg; two: (tap: Msg) => Msg; then?: Msg; secs: number }
const ALONE: Record<AbilityId, { one: (tap: Msg) => Msg; then: (tap: Msg) => Msg; secs: number }> = {
  flip: { one: (tap) => m('{tap} to fall up. You land softly', { tap }), then: () => m('Monsters near you fall up as well'), secs: 9 },
  brush: { one: (tap) => m('Look ahead and {tap} to paint a bridge', { tap }), then: () => m('Walk on it if you like'), secs: 2.2 },
  rewind: { one: (tap) => m('Walk a few steps, then {tap} to go back in time', { tap }), then: () => m('You are back, and as healthy as you were then'), secs: 3 },
  shrink: { one: (tap) => m('{tap} to become small', { tap }), then: (tap) => m('{tap} to grow again', { tap }), secs: 14 },
};
const TOGETHER: Record<string, Words> = {
  'flip+rewind': { one: (tap) => m('{tap} to fall up', { tap }), two: (tap) => m('{tap} to slam down', { tap }), then: m('Three slams, each harder than the last'), secs: 9 },
  'brush+rewind': { one: (tap) => m('{tap} to wet the brush', { tap }), two: (tap) => m('Run a circle round the straw figures, then {tap}', { tap }), then: m('Your path turns into a blade'), secs: 4 },
  'brush+flip': { one: (tap) => m('Face the straw figures and {tap} to paint under them', { tap }), two: (tap) => m('{tap} to turn the ink over', { tap }), then: m('Walk onto the ink and you go up too'), secs: 7 },
  'brush+shrink': { one: (tap) => m('Face the straw figures and {tap} to paint under them', { tap }), two: (tap) => m('{tap} and everyone on the ink turns tiny', { tap }), then: m('Walk into one and kick it away'), secs: 9 },
  'shrink+flip': { one: (tap) => m('{tap} to become small', { tap }), two: (tap) => m('{tap} to stick to walls', { tap }), then: m('Walk at the wall to climb it'), secs: 18 },
  'rewind+shrink': { one: (tap) => m('Walk up to the straw figures, then {tap} to go back', { tap }), two: (tap) => m('Now, quickly: {tap}. The one you were stays and fights', { tap }), then: m('They all go for the other you. Nobody sees you'), secs: 7 },
};
const NEEDS = new Set(['flip+rewind', 'brush+rewind', 'brush+flip']);
const WAY: readonly Msg[] = [m('up'), m('up and right'), m('down and right'), m('down'), m('down and left'), m('up and left')];

export type Task = { kind: 'solo'; a: AbilityId } | { kind: 'pair'; q: Move };
/** seconds after the first blow when a move has been seen at work; the others run to their end */
const ENOUGH: Record<string, number> = { 'shrink+flip': 0.9, 'brush+shrink': 2.2, 'rewind+shrink': 3.2 };
type Phase = 'rest' | 'offer' | 'walk' | 'show' | 'try' | 'runs' | 'fly' | 'pick' | 'gap';
export interface CourseHost {
  root: HTMLElement; scene: THREE.Scene; world: World; player: Player; entities: EntityManager; audio: AudioEngine; input: Input; abilities: Abilities;
  playing(): boolean;
  /** nothing else speaks or wants something, and you are where you may learn */
  free(): boolean;
}

export class Course {
  /** nobody has to be asked, and nothing disturbs (Trial.ts) */
  auto = false;
  /** a wall that is meant for climbing (Trial.ts) */
  wall: Wall | null = null;
  phase: Phase = 'rest';
  task: Task | null = null;
  private t = 0;
  private quiet = 0;
  private wait = 0;
  private agreed = false;
  private straws: Straw[] = [];
  private show: Show | null = null;
  private stage: { x: number; y: number; z: number; fx: number; fz: number; wall: Wall | null } | null = null;
  /** what of a move has been done: 1 the first press is due, 2 the second */
  private due = 1;
  private done = false;
  private missed = 0;
  /** blows the figures had taken when it began, and when the first of it fell */
  private before = 0; private metT = -1;
  private blows(): number { return this.straws.reduce((n, s) => n + s.hits, 0); }
  private once: Move | null = null;
  private keyT = -1;
  /** told when something has been learnt or skipped */
  onDone: ((x: Task) => void) | null = null;

  private box: HTMLElement; private head: HTMLElement; private line: HTMLElement; private keys: HTMLElement; private caps: HTMLElement[] = []; private foot: HTMLElement; private scene = new Scene();
  private said = '';

  constructor(private h: CourseHost) {
    const box = this.box = el('div', 'les mc-panel hidden', h.root); box.setAttribute('role', 'status');
    box.append(this.scene.canvas);
    const body = el('div', 'les-body', box);
    this.head = el('div', 'les-head', body); this.line = el('div', 'les-line', body); this.keys = el('div', 'les-keys', body); this.foot = el('div', 'les-foot', body);
    const a = h.abilities;
    a.onUse = (x) => this.used(x); a.onPair = (id) => this.paired(id); a.onPick.push(this.picked);
  }

  // --- what comes next -----------------------------------------------------------------------

  /** The next thing to learn: every ability once by itself, then what it makes with those before it. */
  next(): Task | null {
    if (this.once) return { kind: 'pair', q: this.once };
    const { abilities: a } = this.h, l = a.learnt(), order = [...a.used.filter((x) => l.includes(x)), ...l.filter((x) => !a.used.includes(x))];
    for (let i = 0; i < order.length; i++) {
      if (!a.used.includes(order[i])) return { kind: 'solo', a: order[i] };
      for (let j = 0; j < i; j++) { const q = MOVES.find((x) => x.ids.includes(order[i]) && x.ids.includes(order[j])); if (q && !a.known.has(idOf(q)) && TOGETHER[idOf(q)]) return { kind: 'pair', q }; }
    }
    return null;
  }
  /** Once more, from the almanac. */
  again(id: string): void { const q = MOVES.find((x) => idOf(x) === id || [...x.ids].reverse().join('+') === id); if (!q) return; this.stop(); this.once = q; this.agreed = true; this.wait = 0; this.quiet = QUIET; }
  get active(): boolean { return this.phase !== 'rest' && this.phase !== 'offer'; }

  // --- the key: G, or the buttons on the card -----------------------------------------------------

  /** The key of the tips. True when it was meant for this. */
  key(): boolean {
    if (this.phase === 'rest') return false;
    this.keyT = 0;
    return true;
  }
  private yes(): void { if (this.phase === 'offer') { this.agreed = true; this.begin(); } else if (this.active) this.skip(); }
  /** This one is taken as learnt. */
  skip(): void { const x = this.task; if (!x) return; this.credit(x); this.tidy(); this.to('gap'); this.onDone?.(x); }
  /** All of it. */
  skipAll(): void { const a = this.h.abilities; this.once = null; this.stop(); a.know(); this.onDone?.({ kind: 'solo', a: a.learnt()[0] }); }
  private credit(x: Task): void {
    const a = this.h.abilities;
    this.once = null;
    if (x.kind === 'solo') { if (!a.used.includes(x.a)) a.used.push(x.a); } else a.know(idOf(x.q));
  }

  // --- the course of one -------------------------------------------------------------------------------

  private to(p: Phase): void { this.phase = p; this.t = 0; this.said = ''; this.box.classList.toggle('over', p === 'pick'); }
  private begin(): void {
    const x = this.task = this.next(), a = this.h.abilities;
    if (!x) { this.stop(); return; }
    if (a.on) a.end();
    this.due = 1; this.done = false; this.missed = 0;
    if (x.kind === 'solo') a.pick(x.a); else a.lend(x.q);
    if (x.kind === 'solo') a.lend({ at: 0, ids: [x.a], name: ABILITIES[x.a].name, line: ABILITIES[x.a].line });
    a.fresh();
    if (x.kind === 'pair' || x.a === 'flip') this.set(); else this.clear();
    this.start();
  }
  /** First over there (a wall stands where it stands), then the shadow, then you. */
  private start(): void {
    const x = this.task!;
    if (x.kind !== 'pair' || !shows(idOf(x.q)) || (idOf(x.q) === 'shrink+flip' && !this.stage?.wall)) this.to('try');
    else if (this.stage?.wall && this.far() > 7) this.to('walk'); else { this.to('show'); this.play(); this.turn = { on: true, yaw: this.h.player.yaw, pitch: this.h.player.pitch, t: 0 }; }
  }
  /** Before the shadow begins your eyes are led to it, slowly, unless your own hand moves them. True once it is before you. */
  private turn = { on: false, yaw: 0, pitch: 0, t: 0 };
  private look(dt: number): boolean {
    const s = this.stage, p = this.h.player, l = this.turn;
    if (!l.on || !s || (l.t += dt) > 4) return true;
    const dx = s.x - p.pos.x, dz = s.z - p.pos.z, by = Math.atan2(-dx, -dz) - p.yaw, off = Math.atan2(Math.sin(by), Math.cos(by)), up = Math.atan2(s.wall ? 1.4 : -0.7, Math.hypot(dx, dz)) - p.pitch; // (up a wall: he climbs)
    if (Math.abs(off) < 0.12 && Math.abs(up) < 0.12) { l.on = false; return true; }
    if (Math.abs(p.yaw - l.yaw) > 0.01 || Math.abs(p.pitch - l.pitch) > 0.01) l.t = Math.max(l.t, 2.5); // (the hand knows better)
    else { const k = Math.min(1, l.t / 0.25), go = (d: number): number => Math.sign(d) * Math.min(Math.abs(d), dt * k * Math.min(3.2, 0.25 + Math.abs(d) * 5)); p.yaw += go(off); p.pitch += go(up); }
    l.yaw = p.yaw; l.pitch = p.pitch;
    return Math.abs(off) < 0.4;
  }
  private far(): number { const s = this.stage, p = this.h.player.pos; return s ? Math.hypot(p.x - s.x, p.z - s.z) : 0; }
  private play(): void {
    const s = this.stage, x = this.task;
    this.show?.stop(); this.show = null;
    if (!s || x?.kind !== 'pair') return;
    // (from the side, so that nobody stands before what is to be seen)
    const side = [1, -1].find((k) => [-4.6, -3, 3].every((q) => this.floor(s.x - s.fz * k * q, s.y, s.z + s.fx * k * q) === s.y)) ?? 1, over = s.wall ? s : { ...s, fx: -s.fz * side, fz: s.fx * side };
    this.show = new Show({ ...over, scene: this.h.scene, world: this.h.world, straws: this.straws, say: (n, k) => sound(this.h.audio, n, k, 0.7), dust: (px, py, pz, n) => this.dust(px, py, pz, n) }, idOf(x.q));
  }
  private dust(x: number, y: number, z: number, n: number): void { for (let i = 0, k = particles.amount(n); i < k; i++) { const u = i / k * 6.283; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * 0.3, y, z: z + Math.sin(u) * 0.3, vx: Math.cos(u) * 2, vy: 0.8, vz: Math.sin(u) * 2, life: 0.45, size: 0.08, grow: 0.03, r: 0.5, g: 0.36, b: 0.16, grav: 5, drag: 1.6, spin: 4, outT: 0.18 }); } }

  /** the ability began: the first press is done */
  private used(a: AbilityId): void {
    const x = this.task;
    if (!x || (this.phase !== 'show' && this.phase !== 'try' && this.phase !== 'walk')) return;
    if (this.show) { this.show.stop(); this.show = null; } // (whoever begins at once may)
    if (x.kind === 'solo') { if (a === x.a) { this.done = true; this.to('runs'); } } else if (a === x.q.ids[0]) { this.to('try'); this.due = 2; }
  }
  private paired(id: string): void { const x = this.task; if (x?.kind === 'pair' && id === idOf(x.q) && (this.phase === 'try' || this.phase === 'show' || this.phase === 'walk')) { this.done = true; this.before = this.blows(); this.metT = -1; this.to('runs'); } }
  private picked = (q: Move): void => {
    if (this.phase !== 'pick' || this.task?.kind !== 'pair') return;
    if (idOf(q) === idOf(this.task.q)) { sound(this.h.audio, 'ready'); this.finish(); } else { this.wrong = q; this.said = ''; }
  };
  private wrong: Move | null = null;
  private finish(): void { const x = this.task!; this.h.abilities.want(null); this.tidy(); this.to('gap'); this.onDone?.(x); }

  /** Whatever stands about for the lesson goes. */
  private clear(): void { this.show?.stop(); this.show = null; for (const s of this.straws.splice(0)) s.gone(); this.stage = null; }
  private tidy(): void { const a = this.h.abilities; if (a.on && this.phase !== 'pick') a.end(); this.show?.stop(); this.show = null; a.lend(null); a.want(null); a.fresh(); this.wrong = null; }
  /** Broken off: it is offered (or goes on) later. */
  stop(later = 0): void { if (this.phase !== 'rest') { this.tidy(); this.clear(); } this.task = null; this.to('rest'); this.quiet = 0; this.wait = later; this.box.classList.add('hidden'); document.documentElement.classList.remove('abi-card'); }

  // --- where the figures stand ------------------------------------------------------------------------------

  private floor(x: number, y: number, z: number): number | null {
    const w = this.h.world, X = Math.floor(x), Z = Math.floor(z);
    for (let k = Math.floor(y) + 2; k > Math.floor(y) - 4; k--) { const id = w.getBlock(X, k - 1, Z); if (isWet(id) || id === B.LAVA || id === B.FIRE) return null; if (isSolid(id)) return isSolid(w.getBlock(X, k, Z)) || isSolid(w.getBlock(X, k + 1, Z)) ? null : k; }
    return null;
  }
  /** A good stretch of ground, first where you look. */
  private spot(): { x: number; y: number; z: number; fx: number; fz: number } | null {
    const p = this.h.player;
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.14]) {
      const fx = -Math.sin(p.yaw + turn), fz = -Math.cos(p.yaw + turn), ys = [-4, -2, -1, 0, 1, 2, 3].map((a) => this.floor(p.pos.x + fx * (AHEAD + a), p.pos.y, p.pos.z + fz * (AHEAD + a)));
      if (ys.some((y) => y === null || Math.abs(y - p.pos.y) > 1.2) || Math.max(...ys as number[]) - Math.min(...ys as number[]) > 1) continue;
      return { x: p.pos.x + fx * AHEAD, y: ys[3]!, z: p.pos.z + fz * AHEAD, fx, fz };
    }
    return null;
  }
  /** The nearest wall to climb, three blocks or more. */
  private climb(): Wall | null {
    if (this.wall) return this.wall;
    const { world: w, player: p } = this.h, X = Math.floor(p.pos.x), Z = Math.floor(p.pos.z); let best: Wall | null = null, d = 12;
    for (let x = X - 11; x <= X + 11; x++) for (let z = Z - 11; z <= Z + 11; z++) {
      const l = Math.hypot(x + 0.5 - p.pos.x, z + 0.5 - p.pos.z); if (l >= d) continue;
      const y = this.floor(x, p.pos.y, z); if (y === null) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let h = 0; while (h < 7 && isSolid(w.getBlock(x - nx, y + h, z - nz)) && !isSolid(w.getBlock(x, y + h, z))) h++;
        if (h < 3 || this.floor(x + nx * 2, y, z + nz * 2) !== y) continue;
        best = { x: x + 0.5 - nx * 0.5, y, z: z + 0.5 - nz * 0.5, nx, nz, h }; d = l;
      }
    }
    return best;
  }
  private set(): void {
    this.clear();
    const x = this.task!, gecko = x.kind === 'pair' && idOf(x.q) === 'shrink+flip', wall = gecko ? this.climb() : null, s = this.spot();
    if (gecko) { if (!wall) return; this.stage = { x: wall.x + wall.nx * 1.8, y: wall.y, z: wall.z + wall.nz * 1.8, fx: -wall.nx, fz: -wall.nz, wall }; this.straw(this.stage.x, this.stage.y, this.stage.z, Math.atan2(-wall.nx, -wall.nz)); return; }
    if (!s) return;
    this.stage = { ...s, wall: null };
    const yaw = Math.atan2(s.fx, s.fz);
    for (const [a, b] of [[-0.75, -0.3], [0.45, 0.75], [0.75, -0.7]]) { const px = s.x + s.fx * a - s.fz * b, pz = s.z + s.fz * a + s.fx * b, y = this.floor(px, s.y, pz); this.straw(px, y ?? s.y, pz, yaw); }
  }
  private straw(x: number, y: number, z: number, yaw: number): void { this.straws.push(new Straw(this.h.entities, this.h.world, { x, y, z }, yaw)); }

  // --- each frame -----------------------------------------------------------------------------------------------

  /** Somebody who means it is near. */
  private danger(r: number): boolean { const { entities: n, player: p } = this.h; return n.entities.some((e) => !e.dead && !e.straw && n.isMob(e) && n.hostile(e) && !n.isPet(e) && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < r && Math.abs(e.pos.y - p.pos.y) < 9); }
  private roomy(): boolean { const { world: w, player: p } = this.h, x = Math.floor(p.pos.x), z = Math.floor(p.pos.z); for (let y = Math.floor(p.pos.y + 1.9); y < p.pos.y + 11; y++) if (y >= CY || isSolid(w.getBlock(x, y, z))) return false; return true; }

  update(dt: number): void {
    const { player: p, abilities: a, input } = this.h, free = this.h.playing() && !p.dead && (this.auto || this.h.free());
    if (this.keyT >= 0) { // (let go soon: yes; held: all of it)
      this.keyT += dt;
      if (!input.held('tip')) { const k = this.keyT; this.keyT = -1; if (k < 0.6) this.yes(); } else if (this.keyT >= 0.6 && this.phase === 'offer') { this.keyT = -1; this.skipAll(); return; }
    }
    if (this.phase === 'rest') {
      if ((this.wait -= dt) > 0) return;
      const calm = free && p.onGround && !p.isRiding() && !p.flying && !a.on && !a.open && p.hp > 6 && a.learnt().length > 0;
      this.quiet = calm ? this.quiet + dt : 0;
      if (this.quiet < (this.auto ? 0.5 : QUIET)) return;
      this.quiet = QUIET - 1;
      const x = this.next();
      if (!x || (!this.auto && (this.danger(20) || !this.roomy() || !this.spot()))) return;
      this.task = x;
      if (this.auto || this.agreed) this.begin(); else { this.to('offer'); sound(this.h.audio, 'ready'); }
      this.tell(); return;
    }
    if (!free || (!this.auto && this.phase !== 'offer' && (this.danger(9) || p.isRiding()))) { if (p.dead || !this.h.playing()) { if (p.dead) this.stop(8); else this.box.classList.add('hidden'); } else this.stop(20); return; }
    this.t += dt;
    if (!a.on) a.fresh();
    const x = this.task!;
    switch (this.phase) {
      case 'offer': if (this.t > STANDS || (this.t > 1 && this.danger(12))) { this.stop(AGAIN); return; } break;
      case 'walk': this.keep(x); if (this.far() < 5.5) this.start(); break;
      case 'show': if (this.look(dt) && this.show && !this.show.update(dt)) { this.show.stop(); this.show = null; this.to('try'); } break;
      case 'try': {
        this.keep(x);
        if (this.due === 2 && !a.on) { this.due = 1; this.missed++; this.t = 0; } // (it ran out, or was broken off)
        // whoever stands about sees it again
        if (this.show) { if (!this.show.update(dt)) { this.show.stop(); this.show = null; } } else if (x.kind === 'pair' && this.due === 1 && this.t > (this.missed ? 5 : 11) && this.stage && !a.on) { this.t = 0; this.play(); }
        break;
      }
      case 'runs': {
        const secs = x.kind === 'solo' ? ALONE[x.a].secs : TOGETHER[idOf(x.q)].secs;
        const met = this.blows() > this.before;
        if (met && this.metT < 0) this.metT = this.t;
        if (a.on && this.t < secs && !(met && x.kind === 'pair' && this.t > this.metT + (ENOUGH[idOf(x.q)] ?? secs))) break;
        if (this.t < 0.5) break;
        if (a.on) a.end();
        // (a move that met nobody has not been seen to work: once or twice more)
        if (x.kind === 'pair' && !met && this.missed < 2 && this.straws.length && NEEDS.has(idOf(x.q))) { this.missed++; this.due = 1; this.done = false; this.to('try'); break; }
        this.credit(x);
        if (x.kind === 'solo') { a.lend(null); a.pick(x.a); sound(this.h.audio, 'ready'); this.to('fly'); } else { a.lend(null); a.fresh(); this.to('fly'); a.enter(x.q); }
        break;
      }
      case 'fly':
        if (x.kind === 'solo') { if (this.t > 1.5) { this.tidy(); this.to('gap'); this.onDone?.(x); } } else if (!a.showing || a.open) { a.want(x.q); this.to('pick'); }
        break;
      case 'pick': if (this.t > 40) this.finish(); break;
      default: if (this.t > 0.5) { if (this.next() && !(this.once && !this.auto && !this.agreed)) this.begin(); else { this.clear(); this.stop(); return; } }
    }
    // walked away from the figures: they come after
    const s = this.stage;
    if (s && !a.on && (this.phase === 'try' || this.phase === 'show') && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > LEASH) { if (this.spot() || s.wall) { this.set(); if (this.phase === 'show') this.to('try'); } }
    if (!s && x.kind === 'pair' && this.phase === 'try' && !a.on && p.onGround && (this.missT -= dt) <= 0) { this.missT = 1; this.set(); if (this.stage && this.due === 1 && !this.show) this.play(); }
    this.tell(dt);
  }
  private missT = 0;
  /** What is to be learnt stays in the hand, whatever was picked meanwhile. */
  private keep(x: Task): void { const a = this.h.abilities; if (a.on || a.open || a.lent) return; if (x.kind === 'pair') a.lend(x.q); else a.lend({ at: 0, ids: [x.a], name: ABILITIES[x.a].name, line: ABILITIES[x.a].line }); }

  // --- what it says ---------------------------------------------------------------------------------------------------

  private tell(dt = 0): void {
    const x = this.task;
    if (!x) return;
    const pair = x.kind === 'pair', id = pair ? idOf(x.q) : x.a, touch = touchUI(), up = this.phase !== 'gap' && !(this.phase === 'fly' && pair);
    this.box.classList.toggle('hidden', !up); document.documentElement.classList.toggle('abi-card', up);
    if (!up) return;
    this.scene.play(dt, reducedMotion());
    const due = this.show ? this.show.key : this.due, down = this.show?.down ?? false, wall = id === 'shrink+flip' && !this.stage?.wall && this.due === 1, high = !!this.stage?.wall && this.phase === 'runs' && (this.h.player.pos.y > this.stage.wall.y + 1.6 || this.metT >= 0);
    const said = `${this.phase}${id}${due}${down ? 1 : 0}${this.missed > 0 ? 'm' : ''}${touch ? 't' : ''}${this.show ? 's' : ''}${wall ? 'w' : ''}${high ? 'h' : ''}${this.wrong?.at ?? ''}${this.done ? 'd' : ''}`;
    if (said === this.said) return;
    this.said = said;
    const key = keyMsg(bindingFor('ability')), one: Msg = touch ? m('tap the button') : m('press {key}', { key }), two: Msg = touch ? m('tap the button again') : m('press {key} again', { key });
    // head: what comes together, and what it makes
    this.head.replaceChildren(); this.scene.show(pair ? x.q.ids : [x.a]);
    if (pair) { const [p1, p2] = x.q.ids; this.head.append(picture([p1], 2)); el('span', 'plus', this.head).textContent = '+'; this.head.append(picture([p2], 2)); el('span', 'plus', this.head).textContent = '='; put(el('span', '', this.head), x.q.name); }
    else { this.head.append(picture([x.a], 2)); put(el('span', '', this.head), ABILITIES[x.a].name); }
    let line: Msg;
    if (this.phase === 'offer') line = pair ? m('Two abilities you have go together. Learn it now?') : m('You brought an ability home. Try it now?');
    else if (this.phase === 'walk') line = m('Walk over to the straw figure by the wall');
    else if (this.phase === 'show') line = m('Watch the shadow do it once');
    else if (this.phase === 'fly') line = m('You have it');
    else if (this.phase === 'pick') { const way = WAY[(x as { q: Move }).q.at], name = (x as { q: Move }).q.name; line = this.wrong ? m('That was {other}. Go {way} for {name}', { other: this.wrong.name, way, name }) : touch ? m('It has its place on the wheel now. Hold the button, slide {way} and let go', { way }) : m('It has its place on the wheel now. Hold {key}, flick {way} and let go', { key, way }); }
    else if (pair) { const w = TOGETHER[id]; line = high ? m('Jump to let go. Land on the straw figure\'s head') : this.phase === 'runs' ? w.then ?? x.q.line : wall ? m('Go and find a wall, three blocks high or more') : this.due === 2 ? w.two(two) : w.one(one); if (this.missed && this.due === 1 && this.phase === 'try' && !this.show) line = m('Once more: {line}', { line }); }
    else { const w = ALONE[x.a]; line = this.phase === 'runs' ? w.then(two) : w.one(one); }
    put(this.line, line);
    // the presses it takes
    const n = pair ? 2 : 1, at = this.phase === 'runs' || this.phase === 'fly' || this.phase === 'pick' ? 3 : this.show ? due : this.due;
    this.keys.replaceChildren(); this.caps = []; this.keys.classList.toggle('hidden', this.phase === 'pick' || this.phase === 'offer' || this.phase === 'walk');
    for (let i = 1; i <= n; i++) { const c = el('kbd', '', this.keys); if (touch) put(c, i === 1 ? m('Tap') : m('Again')); else put(c, key); c.classList.toggle('due', at === i && (!this.show || down)); c.classList.toggle('done', at > i); c.classList.toggle('down', !!this.show && down && due === i); this.caps.push(c); put(el('span', '', this.keys), ABILITIES[pair ? x.q.ids[i - 1] : x.a].name); }
    // how to say yes, and how to get past it
    const tip = keyMsg(bindingFor('tip')); this.foot.replaceChildren();
    if (touch) { const b = (t: Msg, cls: string, f: () => void): void => { const q = el('button', cls, this.foot); q.type = 'button'; q.tabIndex = -1; put(q, t); q.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); f(); }); }; if (this.phase === 'offer') { b(m('Learn it'), 'go', () => this.yes()); b(m('I know them all'), '', () => this.skipAll()); } else b(m('Skip'), '', () => this.yes()); }
    else put(el('span', '', this.foot), this.phase === 'offer' ? m('{key}: learn it    Hold {key}: I know them all', { key: tip }) : m('{key}: skip', { key: tip }));
  }

  dispose(): void { this.stop(); const a = this.h.abilities; a.onUse = a.onPair = null; a.onPick.splice(0); this.box.remove(); document.documentElement.classList.remove('abi-card'); }
}
