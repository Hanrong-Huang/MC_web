// The Listening Flats in the game: rings that run out from every step, and how the
// ear gets well. Notes are missing from the circle of singing glass. When the wind
// plays its tune, what is left of them answers from out on the flats, a ring of
// light about its foot. Knock it loose, carry it back into its gap, and walk the
// tune: then the sound winds into the shell and the floor hears again. Two ears
// are enough for the rest.

import * as THREE from 'three';
import type { AudioEngine } from '../Audio';
import { B } from '../Blocks';
import { Chunk, chunkKey, CX, CZ } from '../Chunk';
import { LIT, P, particles } from '../gfx/Particles';
import { TIDE_AIR } from './air';
import { RINGS, RINGS_MAX } from './breath';
import type { Choir } from './built';
import { N, PITCH } from './ids';
import type { Body, LandGen } from './LandGen';
import { type Ear, earDeaf, earsNear, groundDeaf, HEARD, type Piece } from './listening';
import { m } from '../../i18n';
import type { Part } from './guide';
import type { LandHost } from './TideLand';

const { abs, exp, floor, hypot, max, min, random } = Math;
/** ears to wake by hand before the rest follow */
export const EARS = 2;
const NOTES: readonly number[] = [N.GLASS_0, N.GLASS_1, N.GLASS_2, N.GLASS_3, N.GLASS_4], HUE = [0.1, 0.96, 0.73, 0.57, 0.42];
/** blocks a second a ring runs; seconds the sound takes to wind into the shell */
const RUN = 9, WIND = 3.4;

export interface FlatSave { ok?: 1; h?: string[] }
interface Ring { x: number; z: number; r: number; amp: number; hue: number; age: number; last: number; reach: number }
interface Wake { e: Ear; t: number; lit: number; before: Body | null }

const WELL = { fog: TIDE_AIR.wastes.fog.clone(), ambient: TIDE_AIR.wastes.ambient.clone(), glow: TIDE_AIR.wastes.glow.clone(), glowK: TIDE_AIR.wastes.glowK };
const DEAF = { fog: new THREE.Color(0x5b5262), ambient: new THREE.Color(0.27, 0.245, 0.285), glow: new THREE.Color(0.8, 0.46, 0.34), glowK: 0.45 };

/** Bring a chunk up to how the land is now: whatever still is as it was made goes over
 *  to how it would be made today, and what was built or dug since stays. */
export function renew(g: LandGen, c: Chunk, before: Body): boolean {
  const now = g.body, a = new Chunk(c.cx, c.cz), b = new Chunk(c.cx, c.cz);
  g.body = before; g.generate(a); g.body = now; g.generate(b);
  let any = false;
  for (let i = 0; i < c.data.length; i++) if (a.data[i] !== b.data[i] && c.data[i] === a.data[i]) { c.data[i] = b.data[i]; any = true; }
  return any;
}

export class Flats {
  private rings: Ring[] = [];
  private walked = 0; private high = 0; private mobT = 0; private lookT = 0; private nextT = 0;
  private near: Ear[] = [];
  private knocked = '';
  private wakes: Wake | null = null;
  /** chunks to bring up to date, and from where */
  private left = new Set<string>();
  private from: [number, number] = [0, 0];
  private front = 1e9;
  private before: Body | null = null;
  private seen = new WeakSet<object>();
  private filling = false;
  private air = -1; private airTo = 0;
  tell: (bit: number, text: string) => void = () => {};
  /** an ear hears again, or (`all`) every one */
  onWell: ((all: boolean) => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, deaf: boolean) { g.deaf = deaf; }

  save(): FlatSave | undefined { return !this.g.deaf ? { ok: 1 } : this.g.heard.size ? { h: [...this.g.heard] } : undefined; }
  /** (before any land is made) */
  load(s: FlatSave | undefined): void { this.h.world.setBody({ deaf: !s?.ok, heard: Array.isArray(s?.h) ? s!.h.filter((k) => typeof k === 'string') : [] }); }
  get deaf(): boolean { return this.g.deaf; }
  get done(): number { return this.g.heard.size; }
  get waking(): boolean { return !!this.wakes; }
  /** how much of the land's own sound is to be heard here, 0 to 1 */
  get loud(): number { return this.air < 0 ? 1 : 0.05 + 0.95 * this.air; }

  private earOf(c: Choir): Ear | null { return this.near.find((e) => e.choir === c || (e.choir.x === c.x && e.choir.z === c.z)) ?? earsNear(this.g, c.x, c.z, 2)[0] ?? null; }
  /** Does this circle belong to an ear that is still deaf? */
  waits(c: Choir): boolean { const e = this.earOf(c); return !!e && earDeaf(this.g, e) && this.wakes?.e !== e; }
  /** (`x`, `z`: a cell that was filled just now, not to be counted) */
  private open(c: Choir, note: number, x = NaN, z = NaN): boolean {
    const p = c.pads[note], w = this.h.world;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) if ((p.x + a !== x || p.z + b !== z) && w.getBlock(p.x + a, c.y - 1, p.z + b) === NOTES[note]) return false;
    return true;
  }
  /** Would a note put down here slide into its own gap? */
  slides(id: number, x: number, y: number, z: number): boolean {
    const note = NOTES.indexOf(id);
    if (note < 0 || !this.g.deaf || this.h.world.dimension !== 'nether') return false;
    return earsNear(this.g, x, z, 14).some((e) => { const c = e.choir, q = c.pads[note];
      return earDeaf(this.g, e) && (y === c.y || y === c.y - 1) && !!q && x >= q.x - 1 && x <= q.x + 2 && z >= q.z - 1 && z <= q.z + 2 && e.pieces.some((p) => p.note === note) && this.open(c, note); });
  }
  /** The gap a note belongs in, if you stand by it and look about there. */
  home(id: number): { x: number; y: number; z: number } | null {
    const note = NOTES.indexOf(id), { player: p } = this.h;
    if (note < 0 || !this.g.deaf || this.h.world.dimension !== 'nether') return null;
    for (const e of earsNear(this.g, p.pos.x, p.pos.z, 14)) {
      const c = e.choir, q = c.pads[note];
      if (!earDeaf(this.g, e) || !e.pieces.some((k) => k.note === note) || !this.open(c, note)) continue;
      const dx = q.x + 1 - p.pos.x, dy = c.y - 0.6 - p.pos.y - 1.6, dz = q.z + 1 - p.pos.z, l = hypot(dx, dy, dz), v = p.lookDir();
      if (l < 6 && (dx * v.x + dy * v.y + dz * v.z) / l > 0.88) return { x: q.x, y: c.y - 1, z: q.z };
    }
    return null;
  }
  /** How many notes are still missing from it. */
  gaps(c: Choir): number { const e = this.earOf(c); return e && earDeaf(this.g, e) ? e.pieces.filter((p) => this.open(c, p.note)).length : 0; }
  /** A deaf floor carries no steps, so nobody notices you on it. */
  calm(x: number, z: number): boolean { return this.g.deaf && this.g.placeAt(x, z) === 'glass' && groundDeaf(this.g, floor(x), floor(z)); }
  private there(p: Piece): boolean { return this.h.world.getBlock(p.x, p.y, p.z) === N.GLASS_HUSHED; }
  /** The piece, gap or circle to go to next. */
  nearest(x: number, z: number): { x: number; y: number; z: number; what: 'piece' | 'gap' | 'tune'; e: Ear } | null {
    let e: Ear | null = null, bd = 1e9;
    if (this.g.deaf) for (const q of earsNear(this.g, x, z, 260)) { const d = hypot(q.choir.x - x, q.choir.z - z); if (d < bd && earDeaf(this.g, q)) { bd = d; e = q; } }
    if (!e) return null;
    const c = e.choir, miss = e.pieces.filter((p) => this.open(c, p.note)), inv = this.h.player.inventory;
    const have = miss.find((p) => inv.count(NOTES[p.note]) > 0);
    if (have) { const p = c.pads[have.note]; return { x: p.x, y: c.y, z: p.z, what: 'gap', e }; }
    let best: Piece | null = null; bd = 1e9;
    for (const p of miss) { const d = hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best ? { x: best.x, y: best.y, z: best.z, what: 'piece', e } : { x: c.x, y: c.y, z: c.z, what: 'tune', e };
  }

  /** how the tune goes (PlaceLife.ts): plates right so far, seconds since a wrong one, and how often it went wrong */
  readonly tune = { right: 0, wrong: 0, slips: 0 };
  /** the circles whose tune has been heard */
  private heard = new Set<string>();
  /** What is next for whoever walks here (guide.ts). */
  readonly part: Part = {
    place: 'glass', bit: 131072, first: 'Not a sound here. Not even your own steps.', hue: [0.8, 0.72, 1],
    last: m('The floor hears every step again'), full: m('Shells {n}/{of}', { n: EARS, of: EARS }),
    lead: (p) => {
      if (!this.g.deaf) return null;
      const of = EARS, done = min(this.done, of - 1), count = m('Shells {n}/{of}', { n: done, of });
      if (this.wakes) return { id: 'up', text: m('The sound winds into the shell. Look up'), at: null, near: 0, done, count: m('Shells {n}/{of}', { n: min(of, this.wakes.before ? this.done : this.done + 1), of }), look: { x: this.wakes.e.x, y: this.wakes.e.y, z: this.wakes.e.z } };
      const o = this.nearest(p.x, p.z);
      if (!o) return { id: 'far', text: m('Look for a great coiled shell'), at: null, near: 0, done, count };
      const c = o.e.choir, left = this.gaps(c), by = hypot(o.x + 0.5 - p.x, o.z + 0.5 - p.z), miss = left > 1 ? m('{n} notes are missing from the circle', { n: left }) : left ? m('One note is missing from the circle') : undefined;
      if (o.what === 'gap') { const q = { x: o.x, y: c.y, z: o.z }, id = NOTES[c.pads.findIndex((k) => k.x === o.x && k.z === o.z)], deep = !this.h.player.inventory.slots.slice(0, 9).some((s) => s?.id === id); return { id: by < 8 ? 'fill' : 'carry', text: by < 8 ? m('Set the note into its gap') : m('Carry the note back to the circle'), note: deep ? m('It is in your bag') : by < 8 ? m('The pillar behind the gap shows the same colour') : undefined, at: q, near: 5, done, count, cells: [0, 1, 2, 3].map((i) => ({ x: o.x + (i & 1), y: c.y - 1, z: o.z + (i >> 1) })) }; }
      if (o.what === 'tune') {
        const s = this.tune, near = hypot(c.x - p.x, c.z - p.z) < 14, next = c.pads[c.tune[s.right]];
        return { id: 'tune', text: near ? m('Step on the glass plates in the order they light up') : m('Go back to the circle. The wind plays its tune'),
          note: !near ? undefined : s.right ? m('{n} of {of} right', { n: s.right, of: c.tune.length }) : s.wrong > 0 ? m('Not that one. The wind starts again, watch it') : m('Watch it once from the start'),
          at: { x: c.x, y: c.y, z: c.z }, near: 9, done, count,
          // (somebody it goes wrong for twice is shown the next one)
          cells: near && s.slips > 1 ? [0, 1, 2, 3].map((k) => ({ x: next.x + (k & 1), y: c.y - 1, z: next.z + (k >> 1) })) : undefined };
      }
      if (!this.heard.has(o.e.key)) return { id: 'listen', text: this.done ? m('Go to the next circle of glass and listen') : m('Go to the circle of glass and listen'), at: { x: c.x, y: c.y, z: c.z }, near: 9, done, count };
      const piece = o.e.pieces.find((q) => q.x === o.x && q.z === o.z)!;
      if (!this.there(piece) && this.lying(piece)) return { id: 'pick', text: m('Pick it up'), at: { x: o.x, y: o.y, z: o.z }, near: 4, done, count };
      return { id: by < 6 ? 'knock' : `seek${left}`, text: by < 6 ? m('Knock on it, and break it loose') : m('A ring of light answers the wind. Go to it'), note: miss, at: { x: o.x, y: o.y, z: o.z }, near: 4, done, count, cells: [{ x: o.x, y: o.y, z: o.z }] };
    },
  };

  // --- rings ---------------------------------------------------------------------------

  /** A sound on the floor: `hue` 0 plain, 1 to 5 the five notes. */
  ring(x: number, z: number, amp: number, hue = 0, last = hue ? 2.2 : 1.1, reach = 60): void {
    if (this.h.world.dimension !== 'nether') return;
    let r: Ring | undefined;
    if (this.rings.length < RINGS_MAX) this.rings.push(r = {} as Ring);
    else { let least = amp; for (const q of this.rings) { const k = q.amp * exp(-q.age / q.last); if (k < least) { least = k; r = q; } } if (!r) return; }
    Object.assign(r, { x, z, r: 0, amp: min(0.97, amp), hue, age: 0, last, reach });
  }
  private spread(dt: number): void {
    const u = RINGS.value;
    for (let i = 0; i < RINGS_MAX; i++) {
      const r = this.rings[i];
      if (!r) { u[i].w = 0; continue; }
      r.age += dt;
      // (on deaf ground a step's ring dies at your feet)
      r.r = r.reach < 4 ? r.reach * (1 - exp(-r.age * 7)) : r.r + RUN * dt;
      const k = r.amp * exp(-r.age / r.last) * (r.reach < 4 ? 1 : max(0, 1 - (r.r / r.reach) ** 4));
      if (k < 0.012) { this.rings.splice(i--, 1); u[this.rings.length].w = 0; continue; }
      u[i].set(r.x, r.z, r.r, r.hue + min(0.98, k));
    }
  }
  private step(x: number, z: number, amp: number, last = 1.1): void { if (groundDeaf(this.g, floor(x), floor(z))) this.ring(x, z, amp * 0.55, 0, 0.32, 1.7); else this.ring(x, z, amp, 0, last); }
  private floor(x: number, y: number, z: number): boolean { const id = this.h.world.getBlock(floor(x), floor(y - 0.1), floor(z)); return id === N.EAR || id === N.EAR_DULL || id === N.EAR_CRACKED; }
  private tread(dt: number): void {
    const p = this.h.player;
    if (!p.onGround) { this.high = max(this.high, p.pos.y); return; }
    const fell = this.high - p.pos.y; this.high = p.pos.y;
    if (!this.floor(p.pos.x, p.pos.y, p.pos.z)) return;
    if (fell > 0.6) { this.step(p.pos.x, p.pos.z, min(0.95, 0.5 + fell * 0.09), 1.3 + min(2, fell * 0.12)); this.walked = 0; return; }
    if ((this.walked += hypot(p.vel.x, p.vel.z) * dt) < 2.1) return;
    this.walked = 0;
    this.step(p.pos.x, p.pos.z, p.sneaking ? 0.14 : p.sprinting ? 0.6 : 0.42);
  }
  /** Whoever walks here is heard, too. */
  private others(): void {
    const { entities, player: { pos } } = this.h;
    let n = 0;
    for (const e of entities.entities) {
      if (n > 1 || !entities.isMob(e) || e.dead || hypot(e.vel.x, e.vel.z) < 0.7 || hypot(e.pos.x - pos.x, e.pos.z - pos.z) > 46 || random() < 0.4) continue;
      if (this.floor(e.pos.x, e.pos.y, e.pos.z)) { this.step(e.pos.x, e.pos.z, 0.26, 0.9); n++; }
    }
  }

  // --- the notes that are gone ------------------------------------------------------------

  /** Is a note of this kind lying about here? */
  private lying(p: Piece): boolean { return this.h.entities.entities.some((d) => d.kind === 'drop' && !d.dead && d.itemId === NOTES[p.note] && hypot(d.pos.x - p.x, d.pos.z - p.z) < 12); }
  private sing(note: number, x: number, y: number, z: number, vol: number, amp: number): void {
    (this.h.audio as AudioEngine).noteBlock('chime', PITCH[note], vol);
    particles.note(x, y, z, HUE[note]);
    this.ring(x, z, amp, note + 1, 1.7);
  }
  /** The wind comes to this note of a tune. Gone from the circle, its piece answers instead. */
  answer(c: Choir, note: number): boolean {
    const e = this.earOf(c);
    if (!e || !earDeaf(this.g, e) || !e.pieces.some((p) => p.note === note) || !this.open(c, note)) return false;
    const p = e.pieces.find((q) => q.note === note)!, me = this.h.player.pos;
    if (!this.there(p)) return true;
    this.heard.add(e.key);
    const far = hypot(p.x - me.x, p.z - me.z);
    this.sing(note, p.x + 0.5, p.y + 1, p.z + 0.5, 0.75 * max(0.25, 1 - far / 60), 0.95);
    this.beam(p.x + 0.5, p.y, p.z + 0.5, note, 15); // (to be seen from the circle)
    return true;
  }
  /** A tall glimmer in the colour of a note. */
  beam(x: number, y: number, z: number, note: number, high: number): void {
    const [r, g, b] = [[1, 0.72, 0.4], [1, 0.58, 0.68], [0.76, 0.6, 1], [0.52, 0.8, 1], [0.55, 1, 0.82]][note];
    for (let i = 0; i < 10 + high * 1.6; i++) particles.add({ kind: random() < 0.3 ? P.SPARK : P.DOT, x: x + (random() - 0.5) * 0.8, y: y + random() * random() * high, z: z + (random() - 0.5) * 0.8, vx: 0, vy: 1.2 + random() * 1.4, vz: 0, life: high > 10 ? 1.6 + random() * 0.8 : 0.9 + random() * 0.4, size: 0.24 + random() * 0.2, r, g, b, add: true, a: 0.9, lit: LIT.SELF, inT: 0.1, outT: high > 10 ? 0.8 : 0.45 });
  }
  private pieceAt(x: number, y: number, z: number): Piece | null {
    for (const e of earsNear(this.g, x, z, 50)) for (const p of e.pieces) if (p.x === x && p.y === y && p.z === z) return p;
    return null;
  }
  /** The first blow against a pillar is a knock. */
  private knock(): void {
    const b = this.h.player.breaking, key = b ? `${b.x},${b.y},${b.z}` : '';
    if (key === this.knocked) return;
    this.knocked = key;
    if (!b) return;
    const id = this.h.world.getBlock(b.x, b.y, b.z);
    if (id === N.GLASS_DUMB) { this.ring(b.x + 0.5, b.z + 0.5, 0.3, 0, 0.3, 1.7); if (!this.near.some((e) => e.pieces.some((p) => hypot(p.x - b.x, p.z - b.z) < 3 && this.there(p)))) this.tell(8192, 'Dumb all through. Somewhere there is one that still sounds.'); }
    else if (id === N.GLASS_HUSHED) { const p = this.pieceAt(b.x, b.y, b.z); if (p) for (const e of this.near) if (e.pieces.includes(p)) this.heard.add(e.key); if (p) this.sing(p.note, b.x + 0.5, b.y + 1, b.z + 0.5, 1, 0.9); }
  }
  /** Something was dug out or put down here. */
  changed(x: number, y: number, z: number, was: number, now: number): void {
    const w = this.h.world;
    if (!this.g.deaf || this.filling || w.dimension !== 'nether') return;
    if (was === N.GLASS_HUSHED && now === B.AIR) {
      const p = this.pieceAt(x, y, z);
      if (!p) return;
      this.h.entities.spawnDrop(x + 0.5, y + 0.4, z + 0.5, NOTES[p.note], 1);
      this.sing(p.note, x + 0.5, y + 1, z + 0.5, 1.1, 0.97);
      return;
    }
    const note = NOTES.indexOf(now);
    if (note < 0) return;
    for (const e of earsNear(this.g, x, z, 14)) {
      const c = e.choir;
      if (!earDeaf(this.g, e) || y < c.y - 1 || y > c.y) continue;
      // (put down on the rim of its own gap, it slides in)
      const own = c.pads[note], rim = x >= own.x - 1 && x <= own.x + 2 && z >= own.z - 1 && z <= own.z + 2 && this.open(c, note, x, z);
      const pad = rim ? note : y < c.y ? c.pads.findIndex((q) => x >= q.x && x <= q.x + 1 && z >= q.z && z <= q.z + 1) : -1;
      if (pad < 0 || !e.pieces.some((p) => p.note === pad)) continue;
      if (pad !== note) { this.tell(4096, 'That is not its note. The pillar behind each gap shows its colour.'); return; }
      // it takes hold: the whole gap closes
      this.filling = true;
      const q = c.pads[pad];
      if (y === c.y || x < q.x || x > q.x + 1 || z < q.z || z > q.z + 1) w.setBlock(x, y, z, y === c.y ? B.AIR : was);
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { w.setBlock(q.x + a, c.y - 1, q.z + b, now); particles.blockBurst(q.x + a, c.y, q.z + b, now, 4); }
      this.filling = false;
      this.sing(note, q.x + 1, c.y, q.z + 1, 1.1, 0.97);
      if (!this.gaps(c)) { this.h.audio.play('level'); }
      return;
    }
  }
  /** A piece that was lost on the way stands there again after a while. */
  private regrow(): void {
    const { world: w, player: { pos, inventory }, entities } = this.h;
    for (const e of this.near) if (earDeaf(this.g, e)) for (const p of e.pieces) {
      if (w.getBlock(p.x, p.y, p.z) !== B.AIR || !this.open(e.choir, p.note) || inventory.count(NOTES[p.note]) || hypot(p.x - pos.x, p.z - pos.z) < 14) continue;
      if (!entities.entities.some((d) => d.kind === 'drop' && d.itemId === NOTES[p.note] && !d.dead)) w.setBlock(p.x, p.y, p.z, N.GLASS_HUSHED);
    }
  }

  // --- how it gets well --------------------------------------------------------------------

  /** The tune has been walked to its end. */
  wake(c: Choir): void {
    const e = this.earOf(c);
    if (!e || this.wakes || !earDeaf(this.g, e)) return;
    this.wakes = { e, t: 0, lit: -1, before: null };
    this.ring(c.x + 0.5, c.z + 0.5, 0.97, 0, 3);
  }
  private wind(dt: number): void {
    const s = this.wakes;
    if (!s) return;
    const { world: w, audio, player: p } = this.h, { e } = s, c = e.choir;
    const was = s.t; s.t += dt;
    if (s.t < WIND) { // the line lights from the mouth inward, a note to every turn
      const to = floor((s.t / WIND) * 17);
      if (to === s.lit) return;
      const a = s.lit / 17, b = to / 17; s.lit = to;
      const by = new Map<string, number[]>();
      for (const [x, y, z, k] of e.line) if (k <= b && k > a - 0.001) { const q = chunkKey(floor(x / CX), floor(z / CZ)); let l = by.get(q); if (!l) by.set(q, l = []); l.push((x & 15) | ((z & 15) << 4) | (y << 8)); if (random() < 0.12) particles.glint(x + 0.5, y + 0.5, z + 0.5, 1); }
      for (const [q, l] of by) { const [x, z] = q.split(',').map(Number); w.redraw(x, z, (d) => { for (const i of l) if (d.data[i] === N.EAR_LINE_DULL || d.data[i] === B.AIR) d.data[i] = N.EAR_LINE; }); }
      if (to % 3 === 0) (audio as AudioEngine).noteBlock('chime', PITCH[c.tune[(to / 3) % 5 | 0]] + (to > 9 ? 12 : 0), 0.8);
      return;
    }
    if (was < WIND) { // and out it comes again, over the whole floor
      s.before = this.g.body;
      const all = this.g.heard.size + 1 >= EARS;
      w.setBody(all ? { deaf: false, heard: [] } : { heard: [...this.g.heard, e.key] });
      audio.play('explode', 0.25); audio.play('level');
      p.shakeT = p.shakeDur = 0.5; p.shakeMag = 0.08;
      this.before = s.before; this.from = [c.x, c.z]; this.front = 0;
      const cx = floor(c.x / CX), cz = floor(c.z / CZ), R = all ? 13 : floor(HEARD / 16) + 2;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (w.getChunk(cx + i, cz + j)?.ready) this.left.add(chunkKey(cx + i, cz + j));
    }
    // ring upon ring, a note each
    const n = floor((s.t - WIND) / 0.55);
    if (n < 5 && n !== floor((was - WIND) / 0.55)) { const q = c.tune[max(0, n)]; this.ring(c.x + 0.5, c.z + 0.5, 0.97, q + 1, 3.2, 70); (audio as AudioEngine).noteBlock('chime', PITCH[q], 1); }
    if (s.t < WIND + 6) return;
    this.wakes = null;
    if (!this.g.deaf) this.tell(256, 'The ground moved. Only a little.');
    this.onWell?.(!this.g.deaf);
  }
  /** Colour comes back into the floor as the ring passes over it. */
  private follow(dt: number): void {
    this.front += RUN * 1.25 * dt;
    if (!this.left.size || !this.before) return;
    for (let n = 0; n < 4 && this.left.size; n++) {
      let best = '', bd = 1e9;
      for (const k of this.left) { const [cx, cz] = k.split(',').map(Number), d = hypot(cx * CX + 8 - this.from[0], cz * CZ + 8 - this.from[1]); if (d < bd) { bd = d; best = k; } }
      if (bd > this.front + 6) return;
      this.left.delete(best);
      const [cx, cz] = best.split(',').map(Number), c = this.h.world.getChunk(cx, cz);
      if (!c?.ready || !this.dull(c)) continue;
      this.seen.add(c);
      if (renew(this.g, c, this.before)) this.h.world.redraw(cx, cz, () => {});
      return;
    }
  }
  private dull(c: { data: ArrayLike<number> }): boolean { const d = c.data; for (let i = 0; i < d.length; i++) { const v = d[i]; if (v === N.EAR_DULL || v === N.EAR_CRACKED || v === N.GLASS_DUMB || v === N.SHELL_DULL || v === N.EAR_LINE_DULL || v === N.GLASS_HUSHED) return true; } return false; }
  /** Land that was kept from before it got well (somebody had built there) follows, too. */
  private kept(): void {
    if (this.left.size) return;
    const p = this.h.player.pos, cx = floor(p.x / CX), cz = floor(p.z / CZ), w = this.h.world;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const c = w.getChunk(cx + i, cz + j);
      if (!c?.ready || this.seen.has(c)) continue;
      const x = (cx + i) * CX + 8, z = (cz + j) * CZ + 8;
      if (this.g.deaf && ![[-8, -8], [7, -8], [-8, 7], [7, 7]].some(([a, b]) => !groundDeaf(this.g, x + a, z + b))) continue;
      this.seen.add(c);
      if (this.dull(c) && renew(this.g, c, { ...this.g.body, deaf: true, heard: [] })) w.redraw(cx + i, cz + j, () => {});
      return;
    }
  }

  update(dt: number): void {
    const p = this.h.player.pos, g = this.g;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.6;
      this.near = earsNear(g, p.x, p.z, 90);
      this.airTo = groundDeaf(g, floor(p.x), floor(p.z)) ? 0 : 1;
      if (this.air < 0) this.air = this.airTo;
      this.regrow();
    }
    if ((this.nextT -= dt) <= 0) { this.nextT = 0.15; this.kept(); }
    if ((this.mobT -= dt) <= 0) { this.mobT = 0.4; this.others(); }
    if (!this.h.player.flying) this.tread(dt); else this.high = p.y;
    if (g.deaf) this.knock();
    this.wind(dt);
    this.follow(dt);
    this.spread(dt);
    this.air += (this.airTo - this.air) * min(1, dt * 0.8);
    const a = TIDE_AIR.wastes, k = this.air;
    a.fog.copy(DEAF.fog).lerp(WELL.fog, k); a.ambient.copy(DEAF.ambient).lerp(WELL.ambient, k); a.glow.copy(DEAF.glow).lerp(WELL.glow, k); a.glowK = DEAF.glowK + (WELL.glowK - DEAF.glowK) * k;
  }

  clear(): void {
    if (this.wakes && !this.wakes.before) { // (gone in the middle of it: it is done all the same)
      const all = this.g.heard.size + 1 >= EARS;
      this.h.world.setBody(all ? { deaf: false, heard: [] } : { heard: [...this.g.heard, this.wakes.e.key] });
    }
    this.wakes = null; this.left.clear(); this.near = []; this.rings.length = 0; this.air = -1; this.lookT = 0; this.knocked = '';
    for (const v of RINGS.value) v.w = 0;
  }
  dispose(): void { this.clear(); const a = TIDE_AIR.wastes; a.fog.copy(WELL.fog); a.ambient.copy(WELL.ambient); a.glow.copy(WELL.glow); a.glowK = WELL.glowK; }
}
