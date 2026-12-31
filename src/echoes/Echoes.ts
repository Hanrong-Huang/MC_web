// What beaten rifts leave in the main world, while the game runs: the first
// change before the player's eyes, the bell at midnight, cranes in the rain,
// dawns round a teacup, walking under an island. It also hands out what a
// boss gives and keeps the trophies and the gear. Where things stand is
// plan.ts; with nothing near, all of this is a look twice a second.

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { B, def, isSolid } from '../engine/Blocks';
import { CX, CZ } from '../engine/Chunk';
import type { Entity } from '../engine/EntityManager';
import { LIT, P, particles } from '../engine/gfx/Particles';
import type { SlotData } from '../engine/Persistence';
import { overlapsAny, wayOut } from '../engine/Physics';
import type { Input } from '../engine/Input';
import { GEAR_OF } from '../gear/data';
import { Gear } from '../gear/Gear';
import { m, type Msg } from '../i18n';
import { RIFT_IDS, type RiftId } from '../rifts/ids';
import { RIFT_LAND, riftPlaces } from '../rifts/places';
import { TROPHY_OF, type Placed } from '../trophies/data';
import { Trophies, type TrophyHost } from '../trophies/Trophies';
import { Cranes } from './Cranes';
import { Family, Prints, dawn, mist } from './Dawn';
import { NEWS, gift, type GIFTS } from './gifts';
import { BUTTONS } from './ids';
import { UNTIL, isMidnight, lower, raise, theirs } from './midnight';
import { begin, dialPiece, drawSpot, emptyPlan, firstOf, readPlan, ruinOf, spotsNear, type EchoPlan, type Spot } from './plan';
import { RELIC, ruinXZ, type RuinSpot } from './ruins';
import { Phrase, farBell, panOf } from './sounds';

type EchoId = 'city' | 'ink' | 'clock' | 'giant';
const ECHO: readonly RiftId[] = ['city', 'ink', 'clock', 'giant'];
export interface EchoHost extends TrophyHost {
  input: Input;
  /** in a shared world the land stays as it is: there are only trophies and gear */
  shared?: boolean;
  /** the world's day and the time of it */
  day(): number;
  /** nothing is being swapped behind a veil */
  live(): boolean;
  /** show the way there, unless the player is on the way to a place of their own */
  lead(x: number, y: number, z: number): void;
}
export interface EchoSave {
  v: 1;
  plan: EchoPlan;
  /** the rifts whose things were handed over */
  got: RiftId[];
  placed: Placed[];
  /** the day something was last taken: the bell houses, the teacups; pools painted over on that day */
  days?: Record<string, number>;
  told?: string[];
}
/** how far an island's underside may be above the head for Flip to reach it */
export const ISLE_REACH = 44;
/** a bell house is laid out when you are this near */
const HOUSE_NEAR = 84, BELL_FAR = 260;
/** pools a day */
const POOLS = 3;

const MET: Partial<Record<RiftId, string>> = { city: 'isle', ink: 'pool', clock: 'house', giant: 'cup' };

export class Echoes {
  readonly trophies: Trophies;
  readonly gear: Gear;
  plan: EchoPlan = emptyPlan();
  private got = new Set<RiftId>();
  private days: Record<string, number> = {};
  private told = new Set<string>();
  readonly phrase: Phrase;
  readonly cranes: Cranes;

  /** the island overhead (or underfoot, turned over) */
  private isle: Spot | null = null;
  private cup: Spot | null = null;
  private family: Family | null = null;
  private prints: Prints | null = null;
  private printsDay = -1;
  private house: { s: RuinSpot; key: string; relics: Entity[] } | null = null;
  /** ruins somebody lives in by now: not asked again this night */
  private lived = new Set<string>();
  private lookT = 0;
  private softT = 0;
  private lastT = -1;
  private lastDay = -1;
  private strokes: { at: number; n: number } | null = null;
  /** the first change still to be shown */
  private show: { id: EchoId; t: number; spot: Spot | null; step: number; aimed: boolean; cells?: [number, number, number, number][] } | null = null;
  private owed: RiftId[] = [];

  constructor(private h: EchoHost) {
    this.trophies = new Trophies(h);
    this.gear = new Gear({ player: h.player, entities: h.entities, audio: h.audio, renderer: h.renderer, rifts: h.rifts, toast: (x) => h.toast(x), soft: () => this.softT > 0 || this.trophies.mine('soft') });
    this.phrase = new Phrase(h.audio);
    this.cranes = new Cranes({
      scene: h.scene, world: h.world, audio: h.audio, eye: () => this.eye(), dark: () => Math.sin(h.time() * Math.PI * 2) < 0,
      landed: () => this.tell('pool', 'The crane left a pool of ink. Use Brushstroke on it.'),
    });
    h.player.gear = this.gear;
  }
  private eye(): { x: number; y: number; z: number; yaw: number } { const p = this.h.player; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw }; }
  /** Only in land that has the gates and the room for it. */
  private get land(): boolean { return !this.h.shared && this.h.world.generator.genV >= RIFT_LAND; }
  /** Which of the four changes this player has stood before (the book asks). */
  get met(): RiftId[] { return (Object.keys(MET) as RiftId[]).filter((id) => this.told.has(MET[id]!)); }
  private tell(key: string, x: string | Msg): void { if (this.told.has(key)) return; this.told.add(key); this.h.toast(x); }

  // --- a rift is beaten ------------------------------------------------------------------------

  /** The one call from Run.cleared(): the trophy, the gear, and the change that waits outside. */
  won(id: RiftId): void {
    this.hand([id]);
    if (this.begin(id, true)) this.show = { id: id as EchoId, t: 0, spot: null, step: 0, aimed: false };
  }

  private hand(ids: RiftId[]): void {
    const names: Msg[] = [];
    for (const id of ids) {
      const first = !this.got.has(id), had = this.h.player.inventory.count(TROPHY_OF[id]);
      this.got.add(id);
      this.trophies.won(id);
      if (this.h.player.inventory.count(TROPHY_OF[id]) > had) names.push(m(def(TROPHY_OF[id]).label));
      const g = GEAR_OF[id];
      if (first && g) { this.h.give([{ id: g, count: 1 }]); names.push(m(def(g).label)); }
    }
    if (names.length === 2) this.h.toast(m('You got: {a} and {b}', { a: names[0], b: names[1] }));
    else if (names.length === 1) this.h.toast(m('You got: {a}', { a: names[0] }));
    else if (names.length) this.h.toast('Trophies and gear from the rifts you beat are in your bag');
  }

  /** Begin a rift's echo, on land nobody has changed. */
  private begin(id: RiftId, hold: boolean): boolean {
    if (!ECHO.includes(id) || !this.land || this.plan.on[id as EchoId]) return false;
    const { world } = this.h, edited = (dim: 'overworld' | 'nether'): Set<string> => {
      const s = new Set(world.dimData[dim].savedChunks.keys());
      if (world.dimension === dim) for (const c of world.chunks.values()) if (c.modified) s.add(c.key);
      for (const k of world.dimData[dim].blockEntities.keys()) { const [x, , z] = k.split(',').map(Number); s.add(`${Math.floor(x / CX)},${Math.floor(z / CZ)}`); }
      return s;
    };
    this.plan = begin(world.generator, this.plan, id as EchoId, edited('overworld'), hold, edited('nether'));
    world.setEcho(this.plan);
    return true;
  }

  // --- saves -------------------------------------------------------------------------------------

  save(): EchoSave | undefined {
    if (!this.got.size && !this.trophies.list.length) return undefined;
    return JSON.parse(JSON.stringify({ v: 1, plan: { ...this.plan, hold: undefined }, got: [...this.got], placed: this.trophies.save(), days: this.days, told: [...this.told] })) as EchoSave;
  }
  /** Before any land is made. A save from before the echoes has none of this: its
   *  beaten rifts get theirs now. */
  load(v: unknown): void {
    const o = (v && typeof v === 'object' ? v : {}) as Partial<EchoSave>;
    this.plan = readPlan(o.plan);
    if (Array.isArray(o.got)) for (const r of o.got) if (RIFT_IDS.includes(r)) this.got.add(r);
    if (o.days && typeof o.days === 'object') for (const [k, d] of Object.entries(o.days)) if (Number.isFinite(d)) this.days[k] = d;
    if (Array.isArray(o.told)) for (const t of o.told) if (typeof t === 'string') this.told.add(t);
    this.trophies.load(o.placed);
    if (Object.keys(this.plan.on).length && this.land) this.h.world.setEcho(this.plan);
    for (const id of RIFT_IDS) if (this.h.rifts?.progress(id)?.cleared) { this.begin(id, false); if (!this.got.has(id)) this.owed.push(id); }
  }

  // --- what the engine asks -------------------------------------------------------------------------

  /** Nobody digs or builds in a house that isn't there. */
  locked(x: number, y: number, z: number): boolean {
    const s = this.house?.s;
    return !!s && this.h.world.dimension === 'overworld' && Math.abs(x - s.x) < 10 && Math.abs(z - s.z) < 10 && y >= s.y - 1 && y < s.y + 26;
  }
  /** Is this place under (or on the underside of) an island? */
  private under(x: number, y: number, z: number): Spot | null { const s = this.isle; return s && this.h.world.dimension === 'overworld' && Math.hypot(x - s.x - 0.5, z - s.z - 0.5) < s.r + 0.5 && y < s.y ? s : null; }
  /** How far Flip reaches here, and whether its time stands still. */
  reach(): number { const p = this.h.player.pos; return this.under(p.x, p.y, p.z) ? ISLE_REACH : 0; }
  free(): boolean { const p = this.h.player; return p.up < 0 && !!this.under(p.pos.x, p.pos.y, p.pos.z); }

  /** The brush came down: on a pool of ink it opens it. */
  brushed(): boolean {
    const q = this.cranes.puddle, p = this.h.player.pos;
    if (!q || q.t < 1 || Math.hypot(q.x - p.x, q.z - p.z) > 5 || Math.abs(q.y - p.y) > 4) return false;
    const at = this.cranes.open()!, day = this.h.day();
    this.h.audio.play('whoosh', 0.6); this.h.audio.play('splash', 0.6); this.h.audio.play('level', 0.7);
    this.days[`p${day}`] = (this.days[`p${day}`] ?? 0) + 1;
    this.scatter('ink', at.x, at.y + 1.2, at.z);
    return true;
  }
  /** What the chest of an island holds, or null for any other chest. */
  chest(x: number, y: number, z: number): SlotData[] | null {
    if (!this.plan.on.city || this.h.world.dimension !== 'overworld') return null;
    return spotsNear(this.h.world.generator, this.plan, 'i', x, z, 30).some((s) => Math.hypot(s.x - x, s.z - z) <= s.r && Math.abs(s.y - y) < 12) ? gift('isle') : null;
  }
  private scatter(what: keyof typeof GIFTS, x: number, y: number, z: number): Entity[] {
    const small = this.h.player.size < 0.5; // (in a tiny room they come to the hand by themselves)
    return gift(what).map((g) => { const e = this.h.entities.spawnDrop(x, y, z, g.id, g.count); if (small) { e.vel.x = e.vel.z = 0; e.vel.y = 0.5; } return e; });
  }

  // --- every frame ----------------------------------------------------------------------------------------

  update(dt: number): void {
    const { world, player, rifts } = this.h, here = world.dimension, main = here === 'overworld';
    this.gear.update(dt);
    this.trophies.update(dt);
    if (this.softT > 0) this.softT -= dt;
    if (rifts?.inside) { if (this.phrase.playing) this.phrase.stop(); if (world.lent) this.end(); this.still(); return; }
    const live = this.h.live();
    if (this.owed.length && live && this.h.playing()) this.hand(this.owed.splice(0));
    if (this.phrase.playing) this.phrase.update(dt, this.eye());
    if (this.show) this.reveal(dt, live);
    const day = this.h.day();
    if (day !== this.lastDay) { if (this.lastDay >= 0) { this.count = true; this.lived.clear(); this.forget(day); } this.lastDay = day; }
    if (this.count && this.h.playing()) { this.count = false; this.trophies.audit(); } // (not while one is on the pointer in a chest)
    if (!main || !this.land) { if (world.lent) this.end(); this.still(); this.lastT = -1; return; }
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.5; this.look(day); }
    this.ring(dt, live);
    if (this.plan.on.clock) this.midnight(dt, day);
    if (this.plan.on.ink) {
      const p = player.pos, w = this.h.weather(), wet = w.kind !== 'clear' && !world.generator.freezes(Math.floor(p.x), Math.floor(p.z)) ? w.intensity : 0;
      if (this.cranes.flying || this.cranes.puddle || wet > 0) this.cranes.update(dt, (this.days[`p${day}`] ?? 0) < POOLS ? wet : 0, player.up > 0 && world.skyLight(Math.floor(p.x), Math.floor(p.y) + 1, Math.floor(p.z)) >= 1);
    }
    if (this.family) this.visit(dt, day);
    const c = this.cup, k = c ? dawn(this.h.time()) : 0;
    if (c && k > 0) mist(dt, c.x, c.y, c.z, 26, k, player.pos);
    if (this.prints) this.prints.update(dt, this.show?.id === 'giant' || this.freshPrints > 0 ? 1 : k, this.h.audio, this.eye());
    if (this.freshPrints > 0) this.freshPrints -= dt;
  }
  private freshPrints = 0;
  /** All four are beaten: the ring of stones has something to say. (Once, a while after the last change was shown.) */
  private ring(dt: number, live: boolean): void {
    if (this.told.has('ring') || this.show || !live || !this.h.playing() || this.got.has('patch') || !ECHO.every((id) => this.got.has(id))) { this.ringT = 7; return; }
    if ((this.ringT -= dt) > 0) return;
    this.tell('ring', 'All four signs are lit in the ring of stones where you began. Look into the middle of it.');
    void this.phrase.play('patch', 9);
    this.h.lead(...this.middle());
  }
  private middle(): [number, number, number] { const g = riftPlaces(this.h.world.generator).ring.gate; return [g.x, g.y, g.z]; }
  private ringT = 7;
  /** a new day: are all the trophies still somewhere? */
  private count = false;

  /** Everything that only shows in the main world is put away. */
  private still(): void {
    this.isle = this.cup = null;
    this.family?.dispose(); this.family = null;
    if (this.prints && this.show?.id !== 'giant') { this.prints.dispose(); this.prints = null; this.printsDay = -1; }
    if (this.cranes.flying || this.cranes.puddle) this.cranes.dispose();
  }
  /** Days long gone are of no use. */
  private forget(day: number): void { for (const [k, d] of Object.entries(this.days)) if (k[0] === 'p' ? Number(k.slice(1)) !== day : d < day - 1) delete this.days[k]; }

  /** Twice a second: what is near? */
  private look(day: number): void {
    const { world, player } = this.h, g = world.generator, p = player.pos, plan = this.plan;
    const nearest = (l: Spot[]): Spot | null => l.reduce<Spot | null>((a, s) => (!a || Math.hypot(s.x - p.x, s.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? s : a), null);
    this.isle = plan.on.city ? nearest(spotsNear(g, plan, 'i', p.x, p.z, 40)) : null;
    if (this.isle && player.up > 0 && this.under(p.x, p.y, p.z)) this.tell('isle', 'Use Flip here to walk on the underside. It lasts as long as you like.');
    if (!plan.on.giant) return;
    const c = this.cup = nearest(spotsNear(g, plan, 'c', p.x, p.z, 80)), d = c ? Math.hypot(c.x - p.x, c.z - p.z) : 99;
    if (this.family && (!c || this.family.s.key !== c.key || d > 26 || !this.cupStands(c))) { this.family.dispose(); this.family = null; }
    if (c && !this.family && d < 18 && this.cupStands(c)) this.family = new Family(this.h.scene, world, c);
    const k = dawn(this.h.time());
    if (this.prints && this.show?.id !== 'giant' && this.freshPrints <= 0 && (k <= 0 || !c || this.prints.s.key !== c.key)) { this.prints.dispose(); this.prints = null; }
    if (c && k > 0 && !this.prints && this.printsDay !== day * 1000 + Math.floor(d / 20) && this.around(c, 62)) {
      this.printsDay = day * 1000 + Math.floor(d / 20);
      const f = new Prints(this.h.scene, world, c, day);
      if (f.count) this.prints = f; else f.dispose();
    }
  }
  /** Is the land there as far as `r` round it? */
  private around(s: { x: number; z: number }, r: number): boolean {
    for (const dx of [-r, 0, r]) for (const dz of [-r, 0, r]) if (!this.h.world.getChunk(Math.floor((s.x + dx) / CX), Math.floor((s.z + dz) / CZ))?.ready) return false;
    return true;
  }
  /** (somebody may have taken the cup apart) */
  private cupStands(c: Spot): boolean { const w = this.h.world; return w.getBlock(c.x, c.y - 1, c.z) === B.CHERRY_PLANKS && !isSolid(w.getBlock(c.x, c.y, c.z)) && isSolid(w.getBlock(c.x, c.y + 2, c.z)); }

  // --- under the teacup ----------------------------------------------------------------------------------------

  private greetT = 0;
  private visit(dt: number, day: number): void {
    const f = this.family!, p = this.h.player, small = p.size < 0.5;
    f.update(dt, p.pos, small);
    if (!small || !f.inside(p.pos)) { this.greetT = 0; return; }
    const was = this.greetT, at = { x: p.pos.x, y: p.pos.y + 0.1, z: p.pos.z };
    this.greetT += dt;
    if (was < 1.1 && this.greetT >= 1.1) {
      const key = f.s.key, inv = p.inventory, today = this.days[key] === day;
      if (!today) {
        this.days[key] = day;
        this.scatter('cup', at.x, at.y, at.z);
        this.tell('cup', 'The flufflings have something for you every day. They love coat buttons, too.');
        this.hearts(at);
      }
      const button = BUTTONS.find((b) => inv.count(b) > 0);
      if (button !== undefined && this.days[`b${key}`] !== day) {
        this.days[`b${key}`] = day;
        inv.removeOne(button);
        this.scatter('button', at.x, at.y, at.z);
        this.h.toast('They took a button and gave you something for it');
        this.hearts(at);
      }
    }
  }
  private hearts(at: { x: number; y: number; z: number }): void {
    this.h.audio.mobSound('fluffling', 0.5, 'idle'); this.h.audio.play('pop', 0.5);
    for (let i = 0; i < 6; i++) particles.add({ kind: P.HEART, x: at.x + (Math.random() - 0.5) * 1.6, y: at.y - 0.1, z: at.z + (Math.random() - 0.5) * 1.6, vx: 0, vy: 0.35, vz: 0, life: 1.1, size: 0.09, r: 1, g: 0.4, b: 0.5, outT: 0.4 });
  }

  // --- midnight -----------------------------------------------------------------------------------------------------

  private midnight(dt: number, day: number): void {
    const t = this.h.time(), on = isMidnight(t), p = this.h.player.pos, g = this.h.world.generator;
    // (only when the clock runs into it: not after a jump of the time, a night slept through)
    if (on && this.lastT >= 0 && this.lastT < 0.75 && t - this.lastT < 0.01) this.strokes = { at: 0, n: 0 };
    this.lastT = t;
    if (this.strokes) {
      const s = this.strokes, was = s.at;
      s.at += dt;
      if (was === 0 || Math.floor(was / 2.6) !== Math.floor(s.at / 2.6)) {
        let b: Spot | null = null, d = BELL_FAR;
        for (const x of spotsNear(g, this.plan, 'r', p.x, p.z, BELL_FAR)) { const q = Math.hypot(x.x - p.x, x.z - p.z); if (q < d) { d = q; b = x; } }
        farBell(this.h.audio, Math.pow(1 - d / BELL_FAR, 1.6), b ? panOf(p, this.h.player.yaw, b.x, b.z) : 0);
        if (++s.n >= 4) this.strokes = null;
      }
    }
    const h = this.house;
    if (!on) { if (h || this.h.world.lent) this.end(); return; }
    if (h) {
      if (Math.hypot(h.s.x - p.x, h.s.z - p.z) > HOUSE_NEAR + 30) { this.end(); return; }
      if (h.relics.length && h.relics.every((e) => e.dead)) { this.days[h.key] = day; h.relics.length = 0; }
      if (Math.random() < dt * 14 && particles.room(0.6)) particles.add({ kind: P.PIXEL, x: h.s.x + (Math.random() - 0.5) * 18, y: h.s.y + Math.random() * 14, z: h.s.z + (Math.random() - 0.5) * 18, vx: 0, vy: 0.25, vz: 0, life: 2.4, size: 0.09, r: 1, g: 0.76, b: 0.36, a: 0.8, lit: LIT.SELF, inT: 0.6, outT: 1 });
      if (t > UNTIL - 5 / 1200) this.fade(dt, h.s, (UNTIL - t) * 1200);
      return;
    }
    if ((this.houseT -= dt) > 0) return;
    this.houseT = 0.5;
    for (const s of spotsNear(g, this.plan, 'r', p.x, p.z, HOUSE_NEAR).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))) {
      if (this.lived.has(s.key) || !this.around(s, 12)) continue;
      const r = ruinOf(g, s), keep = theirs(this.h.world, r);
      if (!keep) { this.lived.add(s.key); continue; }
      if (!raise(this.h.world, r, keep)) continue;
      this.house = { s: r, key: s.key, relics: [] };
      this.flash(r);
      this.unstick();
      if (this.days[s.key] !== day) {
        const [rx, rz] = ruinXZ(r, RELIC[0], RELIC[2]);
        this.house.relics = this.scatter('bell', rx + 0.5, r.y + RELIC[1] + 0.1, rz + 0.5);
        for (const e of this.house.relics) { e.vel.x = e.vel.z = 0; e.vel.y = 1; e.age = 0; e.lent = true; }
      }
      this.tell('house', 'The old house stands again, for one minute. Take what lies on its table.');
      break;
    }
  }
  private houseT = 0;
  /** The house goes: the land as it was, and nobody hurt by it. */
  private end(): void {
    const h = this.house;
    this.house = null;
    if (h) for (const e of h.relics) e.dead = true;
    lower(this.h.world);
    if (!h || this.h.world.dimension !== 'overworld') return;
    this.softT = 4;
    this.flash(h.s);
    this.unstick();
  }
  /** Whoever a wall closed round is set beside it. */
  private unstick(): void {
    const { world, player: p } = this.h;
    if (!p.dead && overlapsAny(world, p.pos, p.box)) { const o = wayOut(world, p.pos, p.box); if (o) p.pos = o; }
  }
  private flash(s: RuinSpot): void {
    this.h.audio.play('anchorDeplete', 0.5);
    for (let i = 0, n = particles.amount(90); i < n; i++) {
      const a = Math.random() * 6.283, r = 4 + Math.random() * 5;
      particles.add({ kind: P.PIXEL, x: s.x + 0.5 + Math.cos(a) * r, y: s.y + Math.random() * 18, z: s.z + 0.5 + Math.sin(a) * r, vx: Math.cos(a) * 1.4, vy: 0.4, vz: Math.sin(a) * 1.4, life: 1.2 + Math.random(), size: 0.1, grow: 0, r: 1, g: 0.75, b: 0.35, a: 0.85, lit: LIT.SELF, outT: 0.8 });
    }
  }
  /** Its last seconds: it comes apart into light, and ticks. */
  private fadeT = 0;
  private fade(dt: number, s: RuinSpot, left: number): void {
    if ((this.fadeT -= dt) <= 0) { this.fadeT = left > 2 ? 0.5 : 0.25; if (Math.hypot(s.x - this.h.player.pos.x, s.z - this.h.player.pos.z) < 24) this.h.audio.play('click', 0.6); }
    for (let i = 0; i < 2; i++) if (particles.room(0.7)) particles.add({ kind: P.PIXEL, x: s.x + (Math.random() - 0.5) * 12, y: s.y + Math.random() * 12, z: s.z + (Math.random() - 0.5) * 14, vx: 0, vy: 1.6, vz: 0, life: 1.1, size: 0.12, r: 1, g: 0.74, b: 0.34, a: 0.9, lit: LIT.SELF, outT: 0.5 });
  }

  // --- the first change ----------------------------------------------------------------------------------------------------

  /** Out of the gate after the clear: the player looks towards it, and it comes. */
  private reveal(dt: number, live: boolean): void {
    const s = this.show!, { world, player: p, audio } = this.h, g = world.generator;
    if (!s.aimed) { // (still behind the veil: turn them to where it will be)
      s.aimed = true;
      const far = (q: Spot | null): boolean => !q || Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 110;
      let at: { x: number; y: number; z: number } | null = null;
      if (s.id === 'clock') { if (world.dimension === 'nether' && this.plan.hold) { s.cells = dialPiece(g, { ...this.plan, hold: undefined }).sort((a, b) => a[1] - b[1]); const c = s.cells[0]; if (c && Math.hypot(c[0] - p.pos.x, c[2] - p.pos.z) < 60) at = this.stepBack(riftPlaces(g).gates.clock); else s.cells = undefined; } } else if (s.id !== 'ink' && world.dimension === 'overworld') {
        s.spot = firstOf(g, { ...this.plan, hold: undefined }, s.id === 'city' ? 'i' : 'c');
        if (far(s.spot)) s.spot = null;
        at = s.spot;
      }
      if (at) {
        const dx = at.x + 0.5 - p.pos.x, dz = at.z + 0.5 - p.pos.z;
        p.yaw = Math.atan2(-dx, -dz);
        p.pitch = Math.max(-0.4, Math.min(0.7, Math.atan2(at.y - p.pos.y - 1.6, Math.hypot(dx, dz))));
      }
    }
    if (!live) return;
    const was = s.t;
    s.t += dt;
    const past = (t: number): boolean => was < t && s.t >= t;
    if (past(0.4)) { void this.phrase.play(s.id, 9); if (s.id === 'ink' && world.dimension === 'overworld') this.h.weather().setKind('rain'); }
    if (s.id === 'city') {
      const q = s.spot;
      if (q && s.t > 0.4 && s.t < 3) for (let i = 0; i < 5; i++) if (particles.room(0.95)) { const a = Math.random() * 6.283, r = Math.random() * (q.r + 3); particles.add({ kind: P.PUFF, x: q.x + Math.cos(a) * r, y: q.y - 5 + Math.random() * 9, z: q.z + Math.sin(a) * r, vx: -Math.sin(a) * 1.5, vy: 0.2, vz: Math.cos(a) * 1.5, life: 2.4 + Math.random() * 1.6, size: 4.5, grow: 7, r: 0.9, g: 0.9, b: 0.95, a: 0.55, inT: 0.5, outT: 1.4 }); }
      if (past(2.2)) this.release(q);
      if (past(2.3) && q) { audio.play('whoosh', 0.8); for (let i = 0, n = particles.amount(40); i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * q.r; particles.add({ kind: P.PIXEL, x: q.x + Math.cos(a) * r, y: q.y - 6, z: q.z + Math.sin(a) * r, vx: 0, vy: -1, vz: 0, life: 2.5, size: 0.16, r: 0.16, g: 0.24, b: 0.32, grav: 9, hit: 3 }); } }
      if (past(3.6)) this.news(s.id);
    } else if (s.id === 'giant') {
      const q = s.spot;
      if (past(0.5) && q) { this.prints?.dispose(); this.prints = new Prints(this.h.scene, world, q, this.h.day(), true); }
      if (q) mist(dt, q.x, q.y, q.z, 14, 2, p.pos);
      if (q && s.t > 4.4 && s.t < 6) for (let i = 0; i < 2; i++) if (particles.room(0.9)) particles.add({ kind: P.PUFF, x: q.x + (Math.random() - 0.5) * 9, y: q.y + Math.random() * 6, z: q.z + (Math.random() - 0.5) * 9, vx: 0, vy: 0.3, vz: 0, life: 1.8, size: 3, grow: 4.4, r: 0.9, g: 0.9, b: 0.92, a: 0.6, inT: 0.3, outT: 1 });
      if (past(5.4)) { this.release(q); if (q) audio.dig('stone', 1.1, 0.5, B.STONE); this.freshPrints = 60; }
      if (past(6.6)) this.news(s.id);
    } else if (s.id === 'clock') {
      const n = s.cells?.length ?? 0;
      if (n && s.t > 1.2 && s.step < n && s.t > 1.2 + s.step * 0.16) { // the missing piece, block by block
        const [x, y, z, id] = s.cells![s.step++];
        world.redraw(Math.floor(x / CX), Math.floor(z / CZ), (c) => { c.setRaw(x - c.cx * CX, y, z - c.cz * CZ, id); });
        audio.dig('stone', 0.8, 0.8 + s.step * 0.04, B.COPPER_BLOCK);
        for (let i = 0; i < 7; i++) particles.add({ kind: P.PIXEL, x: x + Math.random(), y: y + Math.random(), z: z + Math.random(), vx: 0, vy: 0.4, vz: 0, life: 0.8, size: 0.12, r: 1, g: 0.74, b: 0.34, a: 0.9, lit: LIT.SELF, outT: 0.4 });
      }
      if (past(1.4 + n * 0.16)) { this.release(null); if (n) farBell(audio, 0.8, 0); }
      if (past(2.6 + n * 0.16)) this.news(s.id);
    } else {
      if (past(3)) this.cranes.send(true);
      if (past(3.6)) this.news(s.id);
    }
  }
  /** Far enough from the dial to have all of it in view, where the way there allows it. */
  private stepBack(d: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    const { world: w, player: p } = this.h, dx = p.pos.x - d.x, dz = p.pos.z - d.z, l = Math.hypot(dx, dz) || 1, free = (x: number, y: number, z: number): boolean => !isSolid(w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
    const x0 = p.pos.x, z0 = p.pos.z;
    for (let k = 0.5; k <= 11 - l; k += 0.5) {
      const x = x0 + dx / l * k, z = z0 + dz / l * k, y = p.pos.y + 0.01;
      if (!free(x, y, z) || !free(x, y + 1, z) || !free(x, y + 2.5, z) || free(x, y - 0.5, z) || overlapsAny(w, { x, y, z }, p.box)) break;
      p.pos.x = x; p.pos.z = z;
    }
    return { x: d.x, y: d.y + 4.5, z: d.z };
  }
  private news(id: EchoId): void { this.h.toast(NEWS[id]); this.show = null; }
  /** From now on it is there, for good. */
  private release(q: Spot | null): void {
    if (!this.plan.hold) return;
    const { hold: _, ...plan } = this.plan, { world } = this.h;
    this.plan = plan;
    world.setEcho(plan);
    if (!q) return;
    const reach = q.kind === 'c' ? 46 : q.r + 1;
    for (let cz = Math.floor((q.z - reach) / CZ); cz <= Math.floor((q.z + reach) / CZ); cz++) for (let cx = Math.floor((q.x - reach) / CX); cx <= Math.floor((q.x + reach) / CX); cx++) if (!world.getChunk(cx, cz)?.modified) world.redraw(cx, cz, (c) => drawSpot(world.generator, c, q));
    this.unstick();
  }

  dispose(): void { this.h.player.gear = null; this.still(); this.prints?.dispose(); this.phrase.dispose(); this.trophies.dispose(); }
}
