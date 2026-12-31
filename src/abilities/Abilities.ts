// The abilities a player brings home from the rifts, used in the main world, in
// the Nether and in the rifts that are their own: turning over, an ink bridge,
// four seconds back, being small. One is chosen; its key uses it and ends it,
// held down it opens a small wheel. While one runs, sneak and the key lay the
// second choice over it. In a shared world the others are told of it (Friends.ts).

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { isSolid, isWet, B } from '../engine/Blocks';
import type { EntityManager } from '../engine/EntityManager';
import { clamp01, reducedMotion } from '../engine/ease';
import type { Input } from '../engine/Input';
import { LIT, P, particles } from '../engine/gfx/Particles';
import { overlapsAny, wayOut, type Vec3 } from '../engine/Physics';
import type { Player } from '../engine/Player';
import { CY } from '../engine/Chunk';
import type { World } from '../engine/World';
import { m, type Msg } from '../i18n';
import type { PlayerRules } from '../rifts/gravity';
import { Flip } from '../rifts/run/Flip';
import type { Rifts } from '../rifts/Rifts';
import { RIFT_IDS } from '../rifts/ids';
import { Badge } from './Badge';
import { Bridge, LONG, carry, roomFor } from './Bridge';
import { ring, type Tell } from './Friends';
import { ABILITIES, ABILITY_IDS, ABILITY_OF, PAIR_REST, type AbilityId } from './ids';
import { Trail } from './Rewind';
import { body } from './Shrink';

const BOX = { w: 0.6, h: 1.8 }, UPTO = 24, HOLD = 0.28;
/** how long the way back takes to see */
const REEL = 0.55;
/** which two go together, in any order */
const PAIRS: readonly [AbilityId, AbilityId][] = [['flip', 'brush'], ['flip', 'rewind'], ['brush', 'rewind']];
export const pairs = (a: AbilityId, b: AbilityId): boolean => PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export interface AbilityHost {
  root: HTMLElement; scene: THREE.Scene;
  world: World; player: Player; audio: AudioEngine; entities: EntityManager; input: Input;
  rifts: Rifts;
  playing(): boolean;
  toast(x: string | Msg): void;
  /** under an island that hangs upside down (src/echoes): how far up it may be, and
   *  that you may stay; and the brush over something that waits for it */
  reach?(): number; free?(): boolean; brushed?(): boolean;
  /** in a shared world: what the others get to see, and their strokes of ink */
  tell?: Tell; inks?(): readonly Bridge[];
}
interface Running { id: AbilityId; t: number; total: number }

export class Abilities {
  /** learnt without a rift (a console, a test) */
  private given = new Set<AbilityId>();
  chosen: AbilityId | null = null;
  second: AbilityId | null = null;
  /** the one that runs, and the one laid over it */
  on: Running | null = null;
  over: AbilityId | null = null;
  readonly rest: Record<AbilityId, number> = { flip: 0, brush: 0, rewind: 0, shrink: 0 };
  /** (what the rest began at, for the ring) */
  readonly restOf: Record<AbilityId, number> = { flip: 1, brush: 1, rewind: 1, shrink: 1 };
  readonly flip: Flip;
  private bridges: Bridge[] = [];
  private trail = new Trail();
  private reel: { t: number; from: number; x: number; y: number; z: number } | null = null;
  private badge: Badge;
  /** the key (or the button) is down for this long; the wheel is open */
  private held = -1;
  private byTouch = false;
  open = false;
  private point_ = { x: 0, y: 0 };
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  private wasGround = false;
  private dim = '';
  private falling = false;

  constructor(private host: AbilityHost) {
    this.flip = new Flip(host.player);
    this.badge = new Badge(host.root, this);
  }

  // --- what is learnt and chosen ----------------------------------------------------------

  learnt(): readonly AbilityId[] { return this.list; }
  private list: AbilityId[] = [];
  private lookT = 0;
  private count(): AbilityId[] {
    const r = this.host.rifts;
    return this.list = ABILITY_IDS.filter((a) => (this.given.has(a) || RIFT_IDS.some((id) => ABILITY_OF[id] === a && !!r.progress(id)?.cleared)) && (a !== 'shrink' || !!body.set));
  }
  /** Learn one without its rift: __game.abilities.grant('brush') */
  grant(...ids: AbilityId[]): void { for (const a of ids.length ? ids : ABILITY_IDS) this.given.add(a); this.look(); }
  /** The rule of the rift you are at home in, if it is one of these: used freely there. */
  own(): AbilityId | null { const r = this.host.rifts; return r.home && r.run ? ABILITY_OF[r.run.id] ?? null : null; }

  choose(a: AbilityId, second = false): void {
    this.guest = false; // (picked by hand: it stays)
    if (second) { if (a !== this.chosen) this.second = a; } else if (a !== this.chosen) { if (this.chosen) this.second = this.chosen; this.chosen = a; }
    this.badge.draw();
  }
  /** in a home the key is that place's own rule to begin with; what was chosen before comes back outside */
  private guest = false;
  private entered = true;
  private before_: AbilityId | null = null;
  private atHome(): void {
    const own = this.own();
    if (own && this.list.includes(own) && own !== this.chosen) { this.before_ = this.chosen; this.chosen = own; this.guest = true; this.badge.draw(); }
    else if (!own && this.guest) { this.chosen = this.before_ ?? this.chosen; this.guest = false; this.badge.draw(); }
  }
  /** Something was learnt since: say so, once. */
  private look(): void {
    const old = this.list, l = this.count();
    if (l.length === old.length) return;
    if (!this.chosen || !l.includes(this.chosen)) this.chosen = l[0] ?? null;
    if (!this.second || !l.includes(this.second)) this.second = l.find((a) => a !== this.chosen) ?? null;
    this.badge.draw();
    const news = l.find((a) => !old.includes(a));
    if (news) this.badge.hint(news);
  }
  save(): { chosen?: string; second?: string } { const c = this.guest ? this.before_ : this.chosen; return { ...(c ? { chosen: c } : {}), ...(this.second ? { second: this.second } : {}) }; }
  load(s: { chosen?: string; second?: string } | undefined): void {
    const l = this.count(), pick = (v: unknown): AbilityId | null => (l.includes(v as AbilityId) ? v as AbilityId : null);
    this.chosen = pick(s?.chosen) ?? this.chosen; this.second = pick(s?.second) ?? this.second;
    if (!this.chosen) this.chosen = l[0] ?? null;
    if (!this.second || this.chosen === this.second) this.second = l.find((a) => a !== this.chosen) ?? null;
    this.badge.draw();
  }

  // --- the key -------------------------------------------------------------------------------

  /** The key, or the button on the screen, went down. */
  press(touch = false): void {
    if (!this.host.playing() || !this.chosen || this.host.player.dead) return;
    this.byTouch = touch;
    // something runs: its answer can't wait. Nor is there a choice with only one learnt.
    if (this.on || this.learnt().length < 2) { this.use(); return; }
    this.held = 0;
    this.point_.x = this.point_.y = 0;
  }
  release(): void {
    if (this.held < 0) return;
    this.held = -1;
    if (!this.open) { this.use(); return; }
    this.open = false;
    const a = this.badge.pointed();
    if (a) { this.choose(a, this.host.player.sneaking && !this.byTouch); this.host.audio.play('select'); }
    this.badge.wheel(false);
  }
  /** The hand moves while the wheel is open. */
  point(dx: number, dy: number): void {
    if (this.byTouch || (!dx && !dy)) return;
    const p = this.point_, l = Math.hypot(p.x += dx, p.y += dy);
    if (l > 70) { p.x *= 70 / l; p.y *= 70 / l; }
    this.badge.aim(p.x, p.y);
  }
  /** The finger: how far it is from where it came down. */
  slide(dx: number, dy: number): void {
    if (this.held < 0) return;
    if (!this.open && Math.hypot(dx, dy) > 18) this.unfold();
    if (this.open) this.badge.aim(dx * 1.4, dy * 1.4);
  }
  private unfold(): void { this.open = true; this.badge.wheel(true); }

  // --- using one -----------------------------------------------------------------------------------

  private no(why?: Msg): false {
    this.host.audio.play('fail');
    if (why) this.host.toast(why);
    this.badge.dud();
    return false;
  }

  /** The key's answer: start the chosen one, end it, or lay the second over it. */
  use(): boolean {
    const p = this.host.player, a = this.chosen;
    if (!a || p.dead || this.reel) return false;
    if (this.on) {
      if (p.sneaking) return this.pair();
      this.end();
      return true;
    }
    if (a === this.own() && a !== 'rewind') { this.host.rifts.ability(); return true; } // (the way back is the same everywhere)
    if (this.rest[a] > 0) return this.no(m('Ready again in {n} s', { n: Math.ceil(this.rest[a]) }));
    return this.start(a);
  }

  private start(a: AbilityId): boolean {
    const p = this.host.player, i = ABILITIES[a];
    if (p.isRiding()) return this.no(m('Get off first'));
    if (a === 'flip') {
      if (p.flying) return this.no(m('Not while flying'));
      if (p.swimming) return this.no(m('Not in water'));
      if (!this.ceiling()) return this.no(m('No ceiling within {n} blocks', { n: UPTO }));
      this.turn();
    } else if (a === 'brush') {
      if (this.host.brushed?.()) { this.tire('brush', 1.5); this.badge.kick(); return true; }
      if (!this.stroke(i.secs)) return this.no(m('No room to paint here'));
    } else if (a === 'rewind') {
      if (!this.goBack()) return this.no(m('Nothing to go back to yet'));
      this.tire('rewind', i.rest);
      this.badge.kick();
      return true;
    } else if (!body.set?.(p, true, this.host.world)) return this.no();
    this.on = { id: a, t: i.secs, total: i.secs };
    this.over = null;
    this.badge.kick();
    return true;
  }

  /** The second choice over the one that runs. */
  pair(): boolean {
    const on = this.on, p = this.host.player;
    if (!on) return false;
    if (this.over) return this.no();
    const b = this.partner();
    if (!b) return this.no();
    if (this.rest[b] > 0) return this.no(m('Ready again in {n} s', { n: Math.ceil(this.rest[b]) }));
    if (b === 'rewind') { // it holds time back: the other lasts longer
      const more = on.id === 'flip' ? 10 : 20;
      on.t += more - on.total; on.total = more;
      if (on.id === 'brush') for (const x of this.bridges) { x.t = on.t; this.told(x); }
      this.ring(p.pos.x, p.pos.y + 0.9, p.pos.z, 1, 0.75, 0.35);
      this.host.audio.play('anchorCharge', 0.6);
    } else if (b === 'brush') { // on a ceiling: the bridge hangs under the soles
      if (!this.stroke(ABILITIES.brush.secs)) return this.no(m('No room to paint here'));
      on.t = Math.max(on.t, ABILITIES.brush.secs); on.total = Math.max(on.total, on.t);
    } else { // a bridge overhead, and up to its underside
      if (p.flying || p.swimming) return this.no();
      if (!this.overhead()) return this.no(m('No room to paint here'));
      this.turn();
      on.t = ABILITIES.brush.secs; on.total = on.t;
    }
    this.over = b;
    this.badge.kick();
    return true;
  }
  /** What sneak and the key would lay over the one that runs. */
  partner(): AbilityId | null {
    const on = this.on, l = this.learnt();
    if (!on || this.over) return null;
    if (this.second && this.second !== on.id && l.includes(this.second) && pairs(on.id, this.second)) return this.second;
    return l.find((x) => x !== on.id && pairs(on.id, x)) ?? null;
  }

  private tire(a: AbilityId, secs: number): void { this.rest[a] = this.restOf[a] = secs; }

  /** The one that runs is over, by the key or by the clock. */
  end(): void {
    const on = this.on, p = this.host.player;
    if (!on) return;
    if (on.id === 'shrink' && !body.set?.(p, false, this.host.world)) { on.t = 0.4; return; } // (no room to grow yet)
    if (p.up < 0) this.turn();
    this.wipe();
    const o = this.over;
    this.on = null; this.over = null;
    this.tire(on.id, o ? PAIR_REST : ABILITIES[on.id].rest);
    if (o) this.tire(o, PAIR_REST);
    this.badge.draw();
  }
  /** Everything back to normal at once: another place, death, a saddle. */
  private drop(): void {
    const p = this.host.player;
    if (this.on) {
      if (this.on.id === 'shrink' && !body.set?.(p, false, this.host.world)) p.resize(1);
      this.tire(this.on.id, this.over ? PAIR_REST : ABILITIES[this.on.id].rest);
      if (this.over) this.tire(this.over, PAIR_REST);
      this.on = null; this.over = null;
      if (!this.host.rifts.inside) this.flip.set(1);
      p.clearFall();
    }
    this.wipe();
    for (const b of this.bridges.splice(0)) b.dispose();
    if (this.reel) { this.reel = null; p.untouchable = false; }
    this.flip.roll = this.flip.shift = 0;
    this.falling = false;
    this.trail.clear();
  }

  // --- turning over --------------------------------------------------------------------------------

  private turn(): void {
    const p = this.host.player, up = p.up > 0;
    this.flip.ready = true;
    p.gliding = false;
    this.flip.turn(); // (the landing it leads to doesn't hurt)
    this.falling = true;
    this.host.audio.play('whoosh', 0.8);
    this.ring(p.pos.x, p.pos.y + 0.9, p.pos.z, up ? 0.62 : 0.45, 0.42, 1);
    this.host.tell?.('turn', p.pos.x, p.pos.y, p.pos.z, up ? 1 : -1);
  }
  /** Something to land on overhead, near enough, with nothing burning before it. */
  private ceiling(): boolean {
    const { world, player: p } = this.host, y0 = Math.floor(p.pos.y + BOX.h + 0.01), upto = Math.max(UPTO, this.host.reach?.() ?? 0);
    if (this.inkOver() !== null) return true;
    for (const [dx, dz] of [[0, 0], [-0.29, -0.29], [0.29, 0.29], [0.29, -0.29], [-0.29, 0.29]]) {
      const x = Math.floor(p.pos.x + dx), z = Math.floor(p.pos.z + dz);
      for (let y = y0; y <= y0 + upto && y < CY - 1; y++) {
        const id = world.getBlock(x, y, z);
        if (id === B.LAVA || id === B.FIRE) return false;
        if (isWet(id)) break;
        if (isSolid(id)) return true;
      }
    }
    return false;
  }
  /** The nearest stroke of ink over the head. */
  private inkOver(): number | null {
    const p = this.host.player.pos;
    let best: number | null = null;
    for (const b of [...this.bridges, ...(this.host.inks?.() ?? [])]) { const h = b.at(p.x, p.z); if (h !== null && h > p.y + BOX.h - 0.3 && h < p.y + BOX.h + UPTO && (best === null || h < best)) best = h; }
    return best;
  }

  // --- the brush --------------------------------------------------------------------------------------

  /** From the soles along the way you look, level or rising with a steep look. */
  private stroke(secs: number): boolean {
    const { world, player: p, scene } = this.host, up = p.up, y = up > 0 ? p.pos.y + 0.015 : p.pos.y + BOX.h - 0.015;
    const tilt = Math.abs(p.pitch) < 0.24 ? 0 : Math.tan(Math.max(-0.95, Math.min(0.95, p.pitch - Math.sign(p.pitch) * 0.24)));
    let slope = Math.max(-0.5, Math.min(0.5, tilt));
    if (p.onGround && slope * up < 0) slope = 0; // (not into the ground you stand on)
    const long = roomFor(world, p.pos.x, y, p.pos.z, p.yaw, slope, up);
    if (long < 1.4) return false;
    this.paint(new Bridge(scene, p.pos.x, y, p.pos.z, p.yaw, slope, long, secs), long);
    return true;
  }
  /** A stroke over the head, as high as you look (up to 12), to walk along underneath. */
  private overhead(): boolean {
    const { world, player: p, scene } = this.host, head = p.pos.y + BOX.h, want = 3 + 9 * clamp01((p.pitch - 0.15) / 0.9);
    let h = 0;
    while (h < want && head + h < CY - 3 && !isSolid(world.getBlock(Math.floor(p.pos.x), Math.floor(head + h + 0.2), Math.floor(p.pos.z)))) h += 0.25;
    if (h < 1) return false;
    const y = head + h, long = roomFor(world, p.pos.x, y, p.pos.z, p.yaw, 0, -1);
    if (long < 1.4) return false;
    this.wipe();
    this.paint(new Bridge(scene, p.pos.x, y, p.pos.z, p.yaw, 0, long, ABILITIES.brush.secs), long);
    return true;
  }
  private strokes = 0;
  private told(b: Bridge): void { this.host.tell?.('ink', b.x, b.y, b.z, b.n, b.yaw, b.slope, b.long, b.t); }
  /** What is painted goes. */
  private wipe(): void {
    if (!this.bridges.length) return;
    for (const b of this.bridges) b.t = Math.min(b.t, 0.6);
    this.host.tell?.('inkoff', this.host.player.pos.x, this.host.player.pos.y, this.host.player.pos.z);
  }
  private paint(b: Bridge, long: number): void {
    this.bridges.push(b);
    b.n = ++this.strokes; this.told(b);
    this.host.audio.play('whoosh', 0.5); this.host.audio.play('splash', 0.35);
    const p = this.host.player, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
    for (let i = 0, n = particles.amount(26); i < n; i++) {
      const s = Math.random() * long, w = (Math.random() - 0.5) * 1.6;
      particles.add({ kind: P.DOT, x: b.x + dx * s - dz * w, y: b.y + b.slope * s, z: b.z + dz * s + dx * w, vx: dx * 2, vy: 0.5 + Math.random() * 1.6, vz: dz * 2, life: 0.5 + Math.random() * 0.4, size: 0.1 + Math.random() * 0.12, r: 0.02, g: 0.025, b: 0.04, a: 0.9, grav: 9, outT: 0.2 });
    }
  }

  // --- the way back ------------------------------------------------------------------------------------------

  private goBack(): boolean {
    const { world, player: p } = this.host, t = this.trail;
    if (!t.ready) return false;
    const i = t.target((q) => !!world.getChunk(Math.floor(q.x / 16), Math.floor(q.z / 16))?.ready && !this.stuck(q));
    if (i === null) return false;
    this.reel = { t: 0, from: i, x: p.pos.x, y: p.pos.y, z: p.pos.z };
    p.untouchable = true;
    p.gliding = false;
    this.host.audio.play('whoosh', 0.6); this.host.audio.play('anchorDeplete', 0.5);
    this.ring(p.pos.x, p.pos.y + 0.9, p.pos.z, 1, 0.72, 0.3);
    { const q = t.back(i); this.host.tell?.('back', p.pos.x, p.pos.y, p.pos.z, q.x, q.y, q.z); }
    return true;
  }
  /** Is this place walled up by now, with no way out beside it either? */
  private stuck(q: Vec3): boolean { const w = this.host.world; return overlapsAny(w, q, BOX) && !wayOut(w, q, BOX); }

  /** Along the way you came, fast; then you stand there as you were. */
  private rewinding(dt: number): void {
    const r = this.reel!, p = this.host.player, t = this.trail;
    r.t += dt / (reducedMotion() ? 0.05 : REEL);
    const end = r.t >= 1, k = end ? r.from : r.from * r.t * r.t * (3 - 2 * r.t), i = Math.floor(k), f = k - i, a = t.back(i), b = t.back(Math.min(r.from, i + 1));
    p.pos.x = a.x + (b.x - a.x) * f; p.pos.y = a.y + (b.y - a.y) * f; p.pos.z = a.z + (b.z - a.z) * f;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.clearFall();
    if (particles.room(0.7)) particles.add({ kind: P.DOT, x: p.pos.x + (Math.random() - 0.5) * 0.6, y: p.pos.y + Math.random() * 1.7, z: p.pos.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0, vz: 0, life: 0.7, size: 0.16, grow: 0.02, r: 1, g: 0.74, b: 0.32, a: 0.8, add: true, lit: LIT.SELF, outT: 0.5 });
    if (!end) return;
    const m0 = t.back(r.from), out = overlapsAny(this.host.world, m0, BOX) ? wayOut(this.host.world, m0, BOX) : null;
    p.pos = out ?? { x: m0.x, y: m0.y, z: m0.z };
    p.hp = Math.max(p.hp, m0.hp); // (it never takes away what you healed since)
    p.fireT = Math.min(p.fireT, m0.fire);
    p.air = Math.max(p.air, m0.air);
    p.untouchable = false;
    this.reel = null;
    this.trail.clear(); // (not back and back again)
    this.ring(p.pos.x, p.pos.y + 0.9, p.pos.z, 1, 0.72, 0.3);
  }

  // --- each frame ---------------------------------------------------------------------------------------------

  /** What the player's body goes by while it hangs from a ceiling: nothing of its own, but no wings and no wall climbing. */
  private rules: PlayerRules = { swing: () => false, fights: () => false };

  /** Right before the player moves: where the feet are now. */
  before(): void {
    const p = this.host.player;
    this.was.x = p.pos.x; this.was.y = p.pos.y; this.was.z = p.pos.z; this.wasGround = p.onGround;
  }

  /** Right after the player moved. `live` = nothing is being swapped behind a veil. */
  update(dt: number, live: boolean): void {
    const { player: p, world, rifts, input } = this.host, run = rifts.inside && !rifts.home;
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.5; this.look(); }
    if (!this.chosen) return;
    if (world.dimension !== this.dim || !live || p.dead || run || p.isRiding()) {
      this.dim = world.dimension; this.entered = true;
      this.drop();
      if (this.held >= 0) { this.held = -1; this.open = false; this.badge.wheel(false); }
      this.badge.update(dt, !run && !p.dead && this.host.playing());
      return;
    }
    if (this.entered) { this.entered = false; this.atHome(); }
    for (const a of ABILITY_IDS) if (this.rest[a] > 0) this.rest[a] = Math.max(0, this.rest[a] - dt);
    // the key
    if (this.held >= 0) {
      this.held += dt;
      if (!this.host.playing()) { this.held = -1; this.open = false; this.badge.wheel(false); } else {
        if (!this.open && this.held > HOLD) this.unfold();
        if (!this.byTouch && !input.held('ability')) this.release();
      }
    }
    if (this.reel) this.rewinding(dt);
    else {
      if (p.up > 0) this.trail.note(dt, p.pos, p.yaw, p.hp, p.fireT, p.air);
      if (this.bridges.length && !p.flying) carry(p, this.bridges, this.was, this.wasGround, (y) => !overlapsAny(world, { x: p.pos.x, y: y + (p.up > 0 ? 0.002 : -0.002), z: p.pos.z }, BOX));
      this.hanging();
    }
    this.flip.update(dt);
    for (let i = this.bridges.length - 1; i >= 0; i--) if (!this.bridges[i].update(dt)) this.bridges.splice(i, 1)[0].dispose();
    const on = this.on;
    if (on) {
      if (on.id === 'flip' && this.host.free?.()) on.t = Math.max(on.t, on.total - 0.01); // (as long as you like)
      else if ((on.t -= dt) <= 0) this.end();
      // slowed: you drift rather than drop
      else if (this.over === 'rewind' && on.id === 'flip' && !p.onGround) p.vel.y = Math.max(p.vel.y, -6);
    }
    this.badge.update(dt, this.host.playing());
  }

  /** On a ceiling, or on the way there or back. */
  private hanging(): void {
    const { player: p, rifts } = this.host;
    if (!rifts.home) p.rules = p.up < 0 ? this.rules : null;
    const ours = !!this.on && p.up < 0 && this.own() !== 'flip';
    // walked past its edge: never on into the sky
    if (ours && !p.onGround && this.flip.since > 0.05 && !this.ceiling()) { this.end(); return; }
    if (this.falling && p.onGround && this.flip.since > 0.15) { this.falling = false; p.clearFall(); }
  }

  private ring = ring;

  /** For the camera: the head's roll and how far the eyes still are from their new place. */
  get roll(): number { return this.flip.roll; }
  get shift(): number { return this.flip.shift; }

  dispose(): void { this.drop(); this.badge.dispose(); if (!this.host.rifts.inside) { this.host.player.up = 1; this.host.player.rules = null; } }
}
