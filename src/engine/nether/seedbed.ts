// The Seedbed in the game: how the land is brought to grow again. A cord that is alive
// has a seed at its end. Sow the four where the ground has opened, and the lava comes in
// round the island to water them, sooner than its tide. The crabs come up with it and are
// after the sprouts: knock them back. The more has grown, the larger the egg; and when
// all four stand curled, what lies in it turns over, and the whole of the moss is green.

import * as THREE from 'three';
import { m } from '../../i18n';
import type { AudioEngine } from '../Audio';
import { B } from '../Blocks';
import { CX, CZ } from '../Chunk';
import type { Entity, MobKind } from '../EntityManager';
import { LIT, P, particles } from '../gfx/Particles';
import { TIDE_AIR } from './air';
import { back, bed, cordAlive, CORDS, eggCells, GROUND, groundOf, HOLLOW, type Hollow, ISLE, pod, seat, STAND } from './cradle';
import type { Part } from './guide';
import { N, PLACE_NAMES } from './ids';
import type { LandGen } from './LandGen';
import { Mending } from './mend';
import type { LandHost } from './TideLand';

const { atan2, cos, floor, hypot, max, min, random, sin } = Math;
export const SEEDS = 4;
/** seconds to grow one step, of three; how fast a crab undoes it; seconds between two crabs */
const GROW = 11, NIBBLE = 0.2, CRAB = 6.5;
const STEPS: readonly number[] = [N.SEED, N.SPROUT_1, N.SPROUT_2, N.SPROUT_3];
const DULL = new Set<number>([N.MOSS_DRY, N.MOSS_SPLIT, N.WOMB_DULL, N.EGG_DULL, N.CORD_DULL, N.POD_DRY, N.DRY_SOIL, N.WOMB_RIB_DULL]);

export interface SeedSave { ok?: 1; s?: number[] }

const air = TIDE_AIR.warped;
const WELL = { fog: air.fog.clone(), ambient: air.ambient.clone(), glow: air.glow.clone(), glowK: air.glowK, near: air.near, far: air.far };
/** the moss when it has dried; in the hollow, well and ill */
const DRY = { fog: new THREE.Color(0x3d4447), ambient: new THREE.Color(0.24, 0.24, 0.235), glow: new THREE.Color(0.8, 0.6, 0.45), glowK: 0.4 };
const WARM = { fog: new THREE.Color(0x4f2a20), ambient: new THREE.Color(0.38, 0.255, 0.21), glow: new THREE.Color(1, 0.6, 0.35), glowK: 0.8 };
const COLD = { fog: new THREE.Color(0x4a4542), ambient: new THREE.Color(0.4, 0.375, 0.355), glow: new THREE.Color(0.8, 0.55, 0.4), glowK: 0.45 };

export class Seedbed {
  private near: Hollow | null = null;
  /** what is sown, and how far each has come (0 to 3) */
  private sown = new Set<number>();
  private grown = [0, 0, 0, 0];
  private step = [0, 0, 0, 0];
  private act: '' | 'rise' | 'guard' | 'birth' = '';
  private t = 0; private crabT = 0; private lookT = 0; private beat = 0; private egg = 0; private busy = false; private peace = 0;
  private crabs: { e: Entity; to: number; gone: number; fed: number }[] = [];
  private mending: Mending;
  private mood = -1; private moodTo = 0; private inside = 0;
  tell: (bit: number, text: string) => void = () => {};
  onWell: ((all: boolean) => void) | null = null;

  constructor(private h: LandHost, private g: LandGen, ill: boolean) {
    g.barren = ill;
    this.mending = new Mending(h.world, g, DULL, () => g.barren, () => ({ ...g.body, barren: true }), 16);
  }
  save(): SeedSave | undefined { return !this.g.barren ? { ok: 1 } : this.sown.size ? { s: [...this.sown] } : undefined; }
  /** (before any land is made) */
  load(s: SeedSave | undefined): void { this.h.world.setBody({ barren: !s?.ok }); this.sown = new Set(Array.isArray(s?.s) && !s!.ok ? s!.s.filter((i) => i >= 0 && i < SEEDS) : []); }
  get barren(): boolean { return this.g.barren; }
  get phase(): string { return this.act; }
  get steps(): readonly number[] { return this.grown; }
  /** How much faster the tide runs while the land is about it. */
  get haste(): number {
    const p = this.h.world.tide?.phase;
    return this.act === 'rise' ? (p === 'high' ? 0 : p === 'rising' ? 6 : 16) : this.act === 'birth' && p !== 'low' ? 16 : this.act === 'guard' ? 0 : 1; // (once it is born it has drunk the ditch dry: the way back is safe)
  }
  calm(x: number, z: number): boolean { return (this.g.barren || this.peace > 0) && seat(this.g, x, z, HOLLOW + 8).length > 0; }

  private at(f: Hollow, i: number): { x: number; y: number; z: number } { const [x, z] = bed(f, i); return { x, y: STAND, z }; }
  private lying(f: Hollow): Entity | undefined { return this.h.entities.entities.find((d) => d.kind === 'drop' && !d.dead && d.itemId === N.SEED && hypot(d.pos.x - f.x, d.pos.z - f.z) < HOLLOW); }
  /** Where a seed in hand belongs, if you look about there. */
  home(id: number): { x: number; y: number; z: number } | null {
    const p = this.h.player, f = this.near;
    if (id !== N.SEED || !f || !this.g.barren) return null;
    for (let i = 0; i < SEEDS; i++) {
      if (this.sown.has(i)) continue;
      const q = this.at(f, i), dx = q.x + 0.5 - p.pos.x, dy = q.y - p.pos.y - 1.6, dz = q.z + 0.5 - p.pos.z, l = hypot(dx, dy, dz), v = p.lookDir();
      if (l < 5.5 && (dx * v.x + dy * v.y + dz * v.z) / l > 0.86) return q;
    }
    return null;
  }

  readonly part: Part = {
    place: 'glowmoss', bit: 524288, first: 'All dried out. Nothing comes up here any more.', hue: [0.5, 1, 0.86],
    last: m('The Seedbed is warm again'), full: m('Seeds {n}/{of}', { n: SEEDS, of: SEEDS }),
    lead: (p) => {
      const of = SEEDS, w = this.h.world, count = m('Seeds {n}/{of}', { n: this.sown.size, of });
      if (this.act === 'birth' && this.near) {
        const f = this.near, up = { x: f.x, y: STAND + 9, z: f.z }, n = m('Seeds {n}/{of}', { n: of, of }), [x, z] = back(f, 25, 0);
        return this.over >= 0 ? { id: 'up', text: m('What sleeps in the egg has turned over'), at: null, near: 0, done: of, count: n, look: up }
          : hypot(f.x - p.x, f.z - p.z) > 19 ? { id: 'look', text: m('It is beating. Look at it'), at: null, near: 0, done: of, count: n, look: up }
            : { id: 'back', text: m('It is beating. Go back over a cord and look at it from there'), at: { x: floor(x), y: STAND, z: floor(z) }, near: 5, done: of, count: n };
      }
      if (!this.g.barren) return null;
      const f = this.near ?? seat(this.g, p.x, p.z, 260).sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))[0];
      if (!f) return { id: 'far', text: m('Look for a great hollow in the moss'), at: null, near: 0, done: 0, count };
      const cell = (q: { x: number; y: number; z: number }): { x: number; y: number; z: number }[] => [q], by = hypot(f.x - p.x, f.z - p.z);
      if (by > HOLLOW - 6) { const [x, z] = back(f, 26, 0); return { id: 'find', text: m('Go into the great hollow'), at: { x: floor(x), y: STAND, z: floor(z) }, near: 6, done: this.sown.size, count }; }
      if (this.act === 'rise') return { id: 'rise', text: m('The lava comes in to water them. Wait by the great egg in the middle'), at: null, near: 0, done: of, count };
      if (this.act === 'guard') {
        const done = this.grown.filter((v) => v >= 3).length, n = m('Grown {n}/{of}', { n: done, of });
        // to the one that is being eaten, or that something is on its way to
        let to = -1, bd = 1e9;
        for (const c of this.crabs) if (!c.gone) { const q = this.at(f, c.to), d = hypot(c.e.pos.x - q.x - 0.5, c.e.pos.z - q.z - 0.5); if (d < bd) { bd = d; to = c.to; } }
        const q = to >= 0 ? this.at(f, to) : null;
        return { id: 'guard', text: m('The crabs are after the sprouts. Knock them back'), note: bd < 1.6 ? m('Quick, one is being eaten') : m('One blow turns a crab over'), at: q, near: 4, done, count: n, cells: q && bd < 6 ? cell(q) : undefined, look: q && hypot(q.x - p.x, q.z - p.z) > 6 ? { x: q.x, y: q.y, z: q.z } : undefined };
      }
      const nearest = (l: { x: number; y: number; z: number }[]): { x: number; y: number; z: number } | null => l.sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))[0] ?? null;
      if (this.h.player.inventory.count(N.SEED) > 0) {
        const q = nearest([0, 1, 2, 3].filter((i) => !this.sown.has(i)).map((i) => this.at(f, i)));
        if (q) return { id: hypot(q.x - p.x, q.z - p.z) < 6 ? 'sow' : 'bring', text: m('Plant the seed where the ground has opened'), note: this.h.player.inventory.slots.slice(0, 9).some((s) => s?.id === N.SEED) ? undefined : m('It is in your bag'), at: q, near: 3, done: this.sown.size, count, cells: [{ x: q.x, y: STAND - 1, z: q.z }] };
      }
      const lies = this.lying(f);
      if (lies) return { id: 'pick', text: m('Pick it up'), at: { x: floor(lies.pos.x), y: floor(lies.pos.y), z: floor(lies.pos.z) }, near: 2, done: this.sown.size, count };
      const pods = [0, 1, 2, 3].map((i) => { const [x, z] = pod(f, i); return { x, y: STAND, z }; }), full = nearest(pods.filter((q) => w.getBlock(q.x, q.y, q.z) === N.POD));
      if (full) return { id: `pod${this.sown.size}`, text: m('A seed hangs at the end of a living cord. Break it off'), at: full, near: 3, done: this.sown.size, count, cells: cell(full) };
      const dead = CORDS.findIndex((_, i) => !cordAlive(this.g, i));
      if (dead >= 0) return { id: `dead${dead}`, text: m('This cord is withered. {place}, at its other end, is still ill', { place: m(PLACE_NAMES[CORDS[dead].of]) }), at: pods[dead], near: 5, done: this.sown.size, count };
      return { id: 'wait', text: m('Plant the seed where the ground has opened'), at: null, near: 0, done: this.sown.size, count };
    },
  };

  // --- sowing --------------------------------------------------------------------------

  /** Something was put down or broken here. */
  changed(x: number, y: number, z: number, was: number, now: number): void {
    const f = this.near;
    if (!this.g.barren || this.busy || !f || y !== STAND || this.h.world.dimension !== 'nether') return;
    const i = [0, 1, 2, 3].findIndex((k) => { const [a, b] = bed(f, k); return a === x && b === z; });
    if (now === N.SEED) {
      if (i < 0) { // (only where it is open)
        this.set(x, y, z, B.AIR); this.h.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, N.SEED, 1);
        this.tell(1048576, 'It takes only where the ground has opened.');
        return;
      }
      this.sown.add(i); this.grown[i] = this.step[i] = 0;
      this.h.audio.play('level'); (this.h.audio as AudioEngine).noteBlock('chime', [0, 4, 7, 12][this.sown.size - 1], 0.9);
      for (let k = 0; k < 26; k++) { const a = random() * 6.28; particles.add({ kind: P.DOT, x: x + 0.5 + cos(a) * 0.3, y: y + 0.1, z: z + 0.5 + sin(a) * 0.3, vx: cos(a) * 1.6, vy: 0.5 + random(), vz: sin(a) * 1.6, life: 1.1, size: 0.13, r: 0.45, g: 0.95, b: 0.8, a: 0.9, add: true, lit: LIT.SELF, outT: 0.5 }); }
      if (this.sown.size === SEEDS) this.water();
    } else if (i >= 0 && STEPS.includes(was) && now === B.AIR && !this.act) { this.sown.delete(i); if (was !== N.SEED) this.h.entities.spawnDrop(x + 0.5, y + 0.3, z + 0.5, N.SEED, 1); }
    else if (i >= 0 && now === B.AIR && this.act) { // (a blow that was meant for a crab: its root holds)
      this.set(x, y, z, STEPS[this.step[i]]); this.stray = 0.3;
    }
  }
  /** what falls off a sprout that was struck while it grows is no new seed */
  private stray = 0;
  private set(x: number, y: number, z: number, id: number): void { this.busy = true; this.h.world.setBlock(x, y, z, id); this.busy = false; }
  /** All four lie in the ground: the lava does not wait for its tide. */
  private water(): void {
    this.act = 'rise'; this.t = 0; this.egg = 0;
    this.h.audio.play('goatHorn', 0.4);
    this.h.player.shakeT = this.h.player.shakeDur = 1.2; this.h.player.shakeMag = 0.05;
  }
  /** A seed that was lost hangs on its cord again. */
  private regrow(f: Hollow): void {
    if (this.act) return;
    const w = this.h.world, inv = this.h.player.inventory, pods = [0, 1, 2, 3].map((i) => pod(f, i));
    if (pods.some(([x, z], i) => cordAlive(this.g, i) && w.getBlock(x, STAND, z) === N.POD_DRY)) { const q = this.g.body; this.mending.start(f.x, f.z, HOLLOW, { ...q, ill: true, cold: true, deaf: true, slipped: true }); return; }
    const all = this.sown.size + inv.count(N.SEED) + pods.filter(([x, z]) => w.getBlock(x, STAND, z) === N.POD).length + this.h.entities.entities.filter((d) => d.kind === 'drop' && !d.dead && d.itemId === N.SEED).length;
    if (all >= CORDS.filter((_, i) => cordAlive(this.g, i)).length) return;
    const p = this.h.player.pos, i = pods.findIndex(([x, z], k) => cordAlive(this.g, k) && w.getBlock(x, STAND, z) === B.AIR && hypot(x - p.x, z - p.z) > 3);
    if (i >= 0) { this.set(pods[i][0], STAND, pods[i][1], N.POD); }
  }

  // --- while it grows ---------------------------------------------------------------------

  private crab(f: Hollow): void {
    const { entities, audio } = this.h, left = [0, 1, 2, 3].filter((i) => this.grown[i] < 3);
    // (what stands curled is too tough for them; and never two at one sprout while another has none)
    const at = (i: number): number => this.crabs.filter((c) => !c.gone && c.to === i).length, p = this.h.player.pos, far = (i: number): number => { const q = this.at(f, i); return hypot(q.x - p.x, q.z - p.z) + random() * 12; };
    // (and rather one you can get to)
    const to = left.map((i) => [i, at(i) * 100 + far(i)]).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (to === undefined) return;
    const q = this.at(f, to), a0 = atan2(q.z + 0.5 - f.z, q.x + 0.5 - f.x);
    // (up out of the ditch, on the side of the sprout it wants, and not where you stand)
    const a = a0 + (random() - 0.5) * 1.1, r = 16.4, x = f.x + cos(a) * r, z = f.z + sin(a) * r;
    if (hypot(this.h.player.pos.x - x, this.h.player.pos.z - z) < 2.5) { this.crabT = 1; return; }
    const e = entities.spawnMob('shellcrab' as MobKind, x, groundOf(r) + 1, z);
    e.mx.gx = q.x + 0.5; e.mx.gz = q.z + 0.5; e.mx.hasGoal = true; e.mx.bent = true;
    this.crabs.push({ e, to, gone: 0, fed: 0 });
    audio.play('lavaPop', 0.7);
    for (let i = 0; i < 14; i++) particles.ember(x + random() - 0.5, STAND - 3, z + random() - 0.5, 3 + random() * 2);
  }
  private guard(f: Hollow, dt: number): void {
    const { audio, player: p } = this.h;
    if (this.t > 1.5 && (this.crabT -= dt) <= 0 && this.crabs.filter((c) => !c.gone).length < min(2, this.grown.filter((v) => v < 3).length)) { this.crabT = CRAB * (0.8 + random() * 0.4); this.crab(f); }
    // (one that only happened to live here goes over as easily: they all look alike)
    for (const e of this.h.entities.entities) if (e.kind === 'shellcrab' && e.mx && !e.mx.bent && !e.tamed && hypot(e.pos.x - f.x, e.pos.z - f.z) < 21) e.mx.bent = true;
    const bitten = [false, false, false, false];
    for (const c of this.crabs) {
      const e = c.e, x = e.mx;
      if (c.gone) { if ((c.gone -= dt) <= 0 && !e.dead) { this.h.entities.spawnPoof(e.pos.x, e.pos.y, e.pos.z); e.dead = true; } continue; }
      if (e.dead) { c.gone = 0.01; continue; }
      if (e.hurtFlash > 0 || x.act === 'flip') { // one blow, and it lies on its back, on its way out again
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, l = hypot(dx, dz) || 1, ox = e.pos.x - f.x, oz = e.pos.z - f.z, o = hypot(ox, oz) || 1;
        x.act = 'flip'; x.actT = 6; x.hasGoal = false; c.gone = 1.9;
        e.vel.x = (dx / l + ox / o * 1.4) * 5; e.vel.z = (dz / l + oz / o * 1.4) * 5; e.vel.y = 6;
        audio.play('snap', 0.9); particles.chips(e.pos.x, e.pos.y + 0.4, e.pos.z, 8, 0xe0762c, 2);
        continue;
      }
      if (c.fed > 4.5 || this.grown[c.to] >= 3) { // (full, or nothing left it could bite: back into the ditch)
        const a = atan2(e.pos.z - f.z, e.pos.x - f.x); x.act = ''; x.gx = f.x + cos(a) * 19; x.gz = f.z + sin(a) * 19; x.hasGoal = true; x.retarget = 5; c.gone = 3.5; continue;
      }
      const q = this.at(f, c.to), d = hypot(e.pos.x - q.x - 0.5, e.pos.z - q.z - 0.5);
      if (d < 1.5) { c.fed += dt; bitten[c.to] = true; if (x.act !== 'graze') { x.act = 'graze'; } x.actT = 1; if (random() < dt * 5) particles.chips(q.x + 0.5, q.y + 0.4, q.z + 0.5, 2, 0x4fd8a8, 1.2); }
      else { x.gx = q.x + 0.5; x.gz = q.z + 0.5; x.hasGoal = true; x.retarget = 5; if (x.act === 'graze') x.act = ''; }
    }
    this.crabs = this.crabs.filter((c) => !c.e.dead);
    for (let i = 0; i < SEEDS; i++) this.grow(f, i, bitten[i] ? -NIBBLE * dt : dt / GROW);
    const sum = this.step.reduce((s, v) => s + v, 0), egg = min(4, floor(sum / 2.9));
    if (egg > this.egg) this.swell(f, egg);
    if (this.grown.every((v) => v >= 3)) this.birth(f);
  }
  private grow(f: Hollow, i: number, by: number): void {
    const v = this.grown[i] = max(this.step[i], min(3, this.grown[i] + by)), n = floor(v), q = this.at(f, i), w = this.h.world;
    if (n <= this.step[i]) { if (w.getBlock(q.x, q.y, q.z) !== STEPS[this.step[i]]) this.set(q.x, q.y, q.z, STEPS[this.step[i]]); return; }
    this.step[i] = n; // (what it has grown it keeps: a crab only holds it up)
    this.set(q.x, q.y, q.z, STEPS[n]);
    (this.h.audio as AudioEngine).noteBlock('chime', [0, 3, 7, 12][n], 0.5); for (let k = 0; k < 10; k++) particles.add({ kind: P.SPARK, x: q.x + random(), y: q.y + random(), z: q.z + random(), vx: 0, vy: 0.8, vz: 0, life: 0.9, size: 0.12, r: 0.45, g: 0.95, b: 0.8, a: 0.9, add: true, lit: LIT.SELF });
  }
  /** The egg fills out a little more. */
  private swell(f: Hollow, to: number, over = false): void {
    this.egg = to;
    const by = new Map<string, [number, number][]>();
    for (const [x, y, z, id] of eggCells(f, to, to > 1, over)) { const k = `${x >> 4},${z >> 4}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push([(x & 15) | ((z & 15) << 4) | (y << 8), id]); }
    for (const [k, l] of by) { const [cx, cz] = k.split(',').map(Number); this.h.world.redraw(cx, cz, (c) => { for (const [i, id] of l) c.data[i] = id; }); }
    // (nobody is left standing in it)
    const p = this.h.player.pos, d = hypot(p.x - f.x - 0.5, p.z - f.z - 0.5);
    if (d < 9.9 && p.y < STAND + 20 && this.h.world.getBlock(floor(p.x), floor(p.y + 1), floor(p.z)) !== B.AIR) { p.x = f.x + 0.5 + (p.x - f.x - 0.5) / (d || 1) * 10.2; p.z = f.z + 0.5 + (p.z - f.z - 0.5) / (d || 1) * 10.2; p.y = max(p.y, STAND); }
    this.thump(0.8);
  }
  private thump(vol: number): void {
    const p = this.h.player;
    (this.h.audio as AudioEngine).noteBlock('basedrum', 0, vol); p.shakeT = p.shakeDur = 0.25; p.shakeMag = 0.03 * vol;
  }
  private birth(f: Hollow): void {
    this.act = 'birth'; this.t = 0; this.beat = 0; this.over = -1;
    for (const c of this.crabs) if (!c.gone) { c.e.mx.act = 'flip'; c.e.mx.actT = 5; c.e.mx.bent = false; c.gone = 1 + random(); }
    this.swell(f, 4);
  }
  /** It beats, and calls you back to where you can see it. Then it turns over. */
  private born(f: Hollow, dt: number): void {
    const p = this.h.player.pos; this.t += dt;
    for (const c of this.crabs) if ((c.gone -= dt) <= 0 && !c.e.dead) { this.h.entities.spawnPoof(c.e.pos.x, c.e.pos.y, c.e.pos.z); c.e.dead = true; }
    // two beats and a rest
    const n = floor(this.t / 1.3) * 2 + (this.t % 1.3 > 0.28 ? 1 : 0);
    if (n > this.beat && this.over < 5) {
      this.beat = n; this.thump(n & 1 ? 0.7 : 1);
      for (let i = 0; i < 30; i++) { const a = random() * 6.28, r = 9.6; particles.add({ kind: random() < 0.3 ? P.SPARK : P.DOT, x: f.x + 0.5 + cos(a) * r, y: STAND + 2 + random() * 14, z: f.z + 0.5 + sin(a) * r, vx: cos(a) * 4, vy: 0, vz: sin(a) * 4, life: 1.4, size: 0.2, r: 1, g: 0.8, b: 0.5, a: 0.8, add: true, lit: LIT.SELF, inT: 0.1, outT: 0.8 }); }
    }
    if (this.over < 0) { // (seen from across the ditch, on a side it lies curled up on, or after a while anyhow)
      const dx = f.x + 0.5 - p.x, dz = f.z + 0.5 - p.z, l = hypot(dx, dz) || 1, v = this.h.player.lookDir();
      if ((l > 19 && (dx * v.x + dz * v.z) / l > 0.8 && this.t > 2) || this.t > 26) {
        this.over = 0;
        const before = this.g.body;
        this.swell(f, 4, true);
        this.h.world.setBody({ barren: false });
        this.mending.start(f.x, f.z, 208, before);
        this.h.audio.play('explode', 0.35); this.h.audio.play('level');
        this.h.player.shakeT = this.h.player.shakeDur = 0.8; this.h.player.shakeMag = 0.08;
        this.peace = 45;
        this.h.toast('Something in there has turned over.');
        for (let i = 0; i < 90; i++) { const a = random() * 6.28, r = 9 + random() * 3; particles.add({ kind: random() < 0.4 ? P.SPARK : P.DOT, x: f.x + 0.5 + cos(a) * r, y: STAND + random() * 18, z: f.z + 0.5 + sin(a) * r, vx: cos(a) * 7, vy: random() * 2, vz: sin(a) * 7, life: 2.2, size: 0.24, r: 0.55, g: 1, b: 0.85, a: 0.9, add: true, lit: LIT.SELF, inT: 0.1, outT: 1 }); }
      }
      return;
    }
    if ((this.over += dt) < 6.5) return;
    this.act = ''; this.over = -1; this.sown.clear(); this.crabs = [];
    this.tell(256, 'The ground moved. Only a little.');
    this.onWell?.(true);
  }
  /** seconds since it turned over; -1 before */
  private over = -1;

  update(dt: number): void {
    const p = this.h.player.pos, g = this.g;
    this.peace -= dt;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.5;
      const f = g.barren || this.act ? seat(g, p.x, p.z, GROUND)[0] ?? null : null;
      if (this.near && this.act && (!f || f.x !== this.near.x)) this.stop();
      this.near = f;
      if (f && this.h.world.getChunk(floor(f.x / CX), floor(f.z / CZ))?.ready && g.barren) {
        for (const i of this.sown) if (!this.act) { const q = this.at(f, i); if (!STEPS.includes(this.h.world.getBlock(q.x, q.y, q.z))) this.set(q.x, q.y, q.z, N.SEED); }
        if (hypot(f.x - p.x, f.z - p.z) < HOLLOW) { this.regrow(f); if (this.sown.size === SEEDS && !this.act && hypot(f.x - p.x, f.z - p.z) < ISLE + 6) this.water(); }
      }
      const h = seat(g, p.x, p.z, HOLLOW + 16)[0];
      this.inside = h ? min(1, max(0, (HOLLOW + 14 - hypot(h.x - p.x, h.z - p.z)) / 18)) : 0;
      this.moodTo = g.barren ? 0 : 1;
      if (this.mood < 0) this.mood = this.moodTo;
    }
    const f = this.near;
    if (f && this.act === 'rise') { this.t += dt; for (let i = 0; i < SEEDS; i++) if (this.t > 3 + i) this.grow(f, i, dt / GROW); if (this.h.world.tide?.phase === 'high') { this.act = 'guard'; this.t = 0; this.crabT = 0; } }
    else if (f && this.act === 'guard') { this.t += dt; this.guard(f, dt); }
    else if (f && this.act === 'birth') this.born(f, dt);
    if (this.stray > 0) { this.stray -= dt; if (f) for (const d of this.h.entities.entities) if (d.kind === 'drop' && d.itemId === N.SEED && hypot(d.pos.x - f.x, d.pos.z - f.z) < ISLE) d.dead = true; }
    this.mending.update(dt, p);
    this.mood += (this.moodTo - this.mood) * min(1, dt * 0.7); this.deep += (this.inside - this.deep) * min(1, dt * 1.5);
    this.breathe();
  }
  private deep = 0;
  private breathe(): void {
    const k = this.mood, q = this.deep, mix = (to: THREE.Color, a: THREE.Color, b: THREE.Color, c: THREE.Color, d: THREE.Color): void => { to.copy(a).lerp(b, k); this.c.copy(c).lerp(d, k); to.lerp(this.c, q); };
    mix(air.fog, DRY.fog, WELL.fog, COLD.fog, WARM.fog); mix(air.ambient, DRY.ambient, WELL.ambient, COLD.ambient, WARM.ambient); mix(air.glow, DRY.glow, WELL.glow, COLD.glow, WARM.glow);
    const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
    air.glowK = lerp(lerp(DRY.glowK, WELL.glowK, k), lerp(COLD.glowK, WARM.glowK, k), q);
    air.near = lerp(WELL.near, 30, q); air.far = lerp(WELL.far, 140, q);
  }
  private c = new THREE.Color();
  /** Left in the middle of it: they lie in the ground and wait. */
  private stop(): void {
    for (const c of this.crabs) c.e.dead = true;
    this.crabs = [];
    if (this.act === 'birth') { this.act = ''; this.over = -1; this.sown.clear(); if (this.g.barren) this.h.world.setBody({ barren: false }); return; }
    if (this.act && this.near) { const f = this.near; for (let i = 0; i < SEEDS; i++) { const q = this.at(f, i); if (this.h.world.getChunk(floor(q.x / CX), floor(q.z / CZ))?.ready) this.set(q.x, q.y, q.z, N.SEED); } }
    this.act = ''; this.grown.fill(0); this.step.fill(0); this.egg = 0;
  }
  clear(): void { this.stop(); this.near = null; this.mending.clear(); this.lookT = 0; this.mood = -1; this.deep = this.inside = this.peace = 0; }
  dispose(): void { this.clear(); air.fog.copy(WELL.fog); air.ambient.copy(WELL.ambient); air.glow.copy(WELL.glow); air.glowK = WELL.glowK; air.near = WELL.near; air.far = WELL.far; }
}
