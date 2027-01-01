// The Courtyard: the quiet walk to it, the round court between the two cities,
// the fight with the ray, and what comes after. City asks it each frame.

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import type { Msg } from '../../i18n';
import { m } from '../../i18n';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import type { Air } from '../run/Level';
import type { Run } from '../run/Run';
import { CITY_AIR } from './air';
import { Curtain } from './foeLights';
import type { Pack } from './foePack';
import { HIGH, LOW } from './kit';
import { Lamps } from './lamps';
import { COURT } from './map2';
import { Ray } from './ray';
import { load, type Pull } from './pull';
import { B } from '../../engine/Blocks';
import { Signs } from './signs';

/** What the coordinating code may know of the boss (name, bar, music, the sealing throw). */
export interface CityBoss {
  readonly name: Msg;
  readonly hp: number; readonly maxHp: number;
  /** 0 before it begins, then 1, 2, 3 */
  readonly phase: number;
  /** nothing left: it lies there and breathes, waiting to be sealed */
  readonly spent: boolean;
  /** 0..1 on the walk to its door (for the music to thin out) */
  readonly omen: number;
  jar(share: number): void;
  readonly pos: { x: number; y: number; z: number };
  /** sealed: it is gone into the light, and the evening comes in */
  sealed(): void;
  readonly side: 1 | -1;
  readonly again: boolean;
  readonly size: number;
}

/** the air of each stage: fog, top, low, ambient, sky, key */
type Mood = [number, number, number][];
const MOODS: Record<'road' | 'walk' | 'court' | 'two' | 'three' | 'won', Mood> = {
  road: [[0.42, 0.17, 0.13], [0.075, 0.045, 0.15], [0.085, 0.045, 0.14], [0.13, 0.095, 0.14], [0.4, 0.27, 0.38], [1, 0.42, 0.18]],
  walk: [[0.27, 0.11, 0.12], [0.05, 0.032, 0.11], [0.055, 0.032, 0.105], [0.115, 0.09, 0.14], [0.3, 0.21, 0.32], [0.6, 0.26, 0.14]],
  court: [[0.2, 0.085, 0.11], [0.045, 0.03, 0.1], [0.045, 0.03, 0.1], [0.2, 0.15, 0.2], [0.3, 0.21, 0.32], [0.5, 0.22, 0.13]],
  two: [[0.13, 0.085, 0.22], [0.035, 0.03, 0.13], [0.035, 0.03, 0.13], [0.17, 0.15, 0.27], [0.27, 0.22, 0.4], [0.35, 0.2, 0.3]],
  three: [[0.32, 0.045, 0.035], [0.09, 0.02, 0.05], [0.09, 0.02, 0.05], [0.26, 0.12, 0.13], [0.36, 0.18, 0.22], [0.8, 0.2, 0.08]],
  won: [[0.95, 0.46, 0.18], [0.3, 0.18, 0.26], [0.3, 0.18, 0.24], [0.56, 0.38, 0.27], [0.75, 0.5, 0.4], [2.6, 1.3, 0.55]],
};

type State = 'wait' | 'intro' | 'fight' | 'spent' | 'won';

export class Court {
  /** the run's air; its colours move with the fight */
  readonly air: Air = { ...CITY_AIR, fog: CITY_AIR.fog.clone(), top: CITY_AIR.top.clone(), low: CITY_AIR.low.clone(), ambient: CITY_AIR.ambient.clone(), sky: CITY_AIR.sky.clone(), key: CITY_AIR.key.clone() };
  state: State = 'wait';
  ray: Ray | null = null;
  readonly lamps: Lamps;
  readonly signs: Signs;
  readonly boss: CityBoss;
  private walls: Curtain[];
  private t = 0;
  private omen = 0;
  private hall: { x: number; z: number; r: number; posts: { x: number; z: number }[] };
  private gone = 0;
  /** the stage that was paid for in hearts already: a blow may bring the next one between two frames */
  private paid = 1;

  constructor(private run: Run, private pack: Pack, private opened: () => void, private hearts: (hp: number) => void, private pull: Pull) {
    this.lamps = new Lamps(run);
    this.signs = new Signs(run.scene);
    const posts = this.lamps.all.filter((l) => l.post && l.up > 0).map((l) => ({ x: l.x, z: l.z }));
    this.hall = { x: COURT.x, z: COURT.z, r: COURT.r, posts };
    this.walls = [1, -1].map((s) => new Curtain(run.scene, COURT.x, (LOW + HIGH) / 2, COURT.z + s * (COURT.r + 1.4), 9, HIGH - LOW));
    const c = this;
    this.boss = {
      name: m('Roofback Ray'),
      get hp() { return c.ray?.hp ?? 0; }, get maxHp() { return c.ray?.maxHp ?? 1; },
      get phase() { return c.state === 'fight' || c.state === 'spent' ? c.ray!.phase : 0; },
      get spent() { return c.state === 'spent' && c.ray!.t > 1.6; },
      get omen() { return c.state === 'wait' ? c.omen : 0; },
      get pos() { return c.ray?.pos ?? c.hall as unknown as { x: number; y: number; z: number }; },
      get side() { return c.ray && c.ray.face < 0 ? -1 as const : 1 as const; },
      get again() { return !!c.bag().met; },
      size: 8,
      jar: (k) => c.ray?.jar(k),
      sealed: () => this.sealed(),
    };
  }

  /** what was there before the ray tore it out, and what is still to be torn */
  private torn: [number, number, number, number][] = [];
  private todo: [number, number, number][] = [];
  /** The next stage: the middle of the lower street goes, then of the upper one too; what is left of it lies about, loose. */
  private tear(stage: number): void {
    const h = this.hall, up = stage === 2 ? 1 : -1, R = 3.7;
    const at: [number, number, number, number][] = [];
    for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) { const d = Math.hypot(x, z) + ((x * 7 + z * 13) & 3) * 0.22; if (d < R) for (let k = 0; k < 9; k++) at.push([Math.floor(h.x) + x, up > 0 ? LOW - 1 - k : HIGH + k, Math.floor(h.z) + z, d]); }
    at.sort((a, b) => a[3] - b[3]);
    this.todo.push(...at.map(([x, y, z]): [number, number, number] => [x, y, z]));
    // (whoever stands there is thrown clear first)
    { const p = this.run.player, dx = p.pos.x - h.x, dz = p.pos.z - h.z, l = Math.hypot(dx, dz); if (p.up === up && l < R + 1.6) { const ux = l > 0.1 ? dx / l : 0, uz = l > 0.1 ? dz / l : 1; p.pos.x = h.x + ux * (R + 1.8); p.pos.z = h.z + uz * (R + 1.8); p.vel.x = ux * 4; p.vel.z = uz * 4; } }
    this.run.sfx('fall', { x: h.x, y: up > 0 ? LOW : HIGH, z: h.z, pitch: -4 });
    if (!this.run.party || this.run.party.leads) for (let i = 0; i < 3; i++) { const u = i * 2.09 + stage, s = i % 2 ? -1 : 1; this.run.actors.add(load, h.x + Math.cos(u) * 8, s > 0 ? LOW : HIGH, h.z + Math.sin(u) * 8, s as 1 | -1, u); }
  }
  private rip(all = false): void {
    const w = this.run.world;
    for (let n = 0; this.todo.length && (all || n < 26);) { const [x, y, z] = this.todo.shift()!, id = w.getBlock(x, y, z); if (id === B.AIR) continue; n++; this.torn.push([x, y, z, id]); w.setBlock(x, y, z, B.AIR); if (n % 4 === 0) for (let i = 0; i < 2; i++) particles.add({ kind: P.PIXEL, x: x + 0.5, y: y + 0.5, z: z + 0.5, vx: (Math.random() - 0.5) * 3, vy: (y < 57 ? -1 : 1) * 2, vz: (Math.random() - 0.5) * 3, life: 1, size: 0.4, grow: 0.2, r: 0.3, g: 0.27, b: 0.26, grav: y < 57 ? 14 : -14, outT: 0.3 }); }
  }
  /** Whoever comes down from the other street is carried past the edge of the hole: nobody can see it from up there. */
  private brink(dt: number): void {
    const p = this.run.player, h = this.hall, phase = this.ray?.phase ?? 0; if (p.dead || p.onGround || (p.up > 0 ? phase < 2 : phase < 3)) return;
    const high = p.up > 0 ? p.pos.y - LOW : HIGH - p.pos.y - p.box.h, dx = p.pos.x - h.x, dz = p.pos.z - h.z, l = Math.hypot(dx, dz), R = 5.6;
    if (high < 0.4 || this.run.flip.since > 1.6 || l >= R) return;
    const v = Math.min(9, (R - l) * 6 + 1) * dt, ux = l > 0.1 ? dx / l : 0, uz = l > 0.1 ? dz / l : 1; p.pos.x += ux * v; p.pos.z += uz * v;
  }
  /** Whole again. */
  private mend(): void {
    this.todo.length = 0;
    // (whoever is down the hole is lifted onto the street first)
    const p = this.run.player, h = this.hall, feet = p.pos.y, head = feet + p.box.h;
    if (this.torn.length && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 6) {
      if (feet < LOW && head > LOW - 12) { p.pos.y = LOW + 0.01; p.vel.y = Math.max(0, p.vel.y); p.clearFall(); } else if (head > HIGH && feet < HIGH + 12) { p.pos.y = HIGH - p.box.h - 0.01; p.vel.y = Math.min(0, p.vel.y); p.clearFall(); }
    }
    for (const [x, y, z, id] of this.torn) this.run.world.setBlock(x, y, z, id); this.torn.length = 0; for (const a of this.run.actors.list) if (a.kind === load && Math.hypot(a.pos.x - this.hall.x, a.pos.z - this.hall.z) < this.hall.r + 3) { a.dead = true; a.gone = 1; }
  }

  private bag(): Record<string, number> { return this.run.save.bag ??= {}; }

  /** The camp to start from: the last fire, or, once you have met it, its door. */
  get camp(): string { return this.bag().court ? 'door' : 'camp:court'; }

  /** Set up afresh (a new part, or another try). */
  begin(): void {
    this.ray?.leave(); this.ray = null;
    this.mend();
    this.signs.clear();
    this.t = this.gone = 0;
    for (const w of this.walls) w.shut = false;
    if (this.bag().court === 2) { this.state = 'won'; for (const l of this.lamps.all) l.want = 1; this.opened(); return; }
    this.state = 'wait';
    // (a second try finds the walk already dark)
    for (const l of this.lamps.all) l.want = this.bag().court ? (l.post ? 0.3 : 0) : 1;
  }

  /** The place is the player's own: the lamps burn, the evening stands in the street. */
  settle(): void {
    this.state = 'won';
    for (const l of this.lamps.all) l.want = l.on = 1.05;
    this.breathe(9);
  }
  rest(dt: number): void { this.lamps.update(dt, this.run.player.pos.z); this.breathe(dt); }

  update(dt: number, real: number): void {
    const p = this.run.player, z = p.pos.z, h = this.hall;
    this.lamps.update(real, z);
    this.breathe(real);
    if (z > -200 && this.state === 'wait') return;
    this.t += dt;
    if (this.todo.length) this.rip();
    if (this.torn.length) this.brink(dt);
    if (this.state === 'wait') this.approach(z);
    else if (this.state === 'intro' || this.state === 'fight') this.fight(dt);
    else if (this.state === 'spent') { this.ray!.update(dt); this.hold(); } else this.after(dt);
    this.signs.update(dt, real);
    for (const w of this.walls) w.update(real, p.pos.x, p.pos.y, z);
    if (this.state === 'wait' && !p.dead && Math.hypot(p.pos.x - h.x, z - h.z) < h.r - 2.5) this.meet();
  }

  /** One lamp after the other goes out ahead of you. */
  private approach(z: number): void {
    const first = !this.bag().court;
    this.omen = first ? Math.min(1, Math.max(0, (-241 - z) / 22)) : 1;
    if (!first) return;
    for (const l of this.lamps.all) {
      if (l.want === 0 || l.post ? !(l.post && z < -252 && l.want === 1) : z > l.z + 7.5) continue;
      l.want = l.post ? 0.12 : 0;
      if (!l.post && l.up > 0) this.run.sfx('flipDud', { x: l.x, y: l.y, z: l.z, vol: 0.6 });
    }
  }

  /** You are in; the way back is shut, and there it comes. */
  /** `told`: somebody else is in there already, and it has been through so many stages. */
  meet(told?: number): void {
    const party = this.run.party, again = !!this.bag().court;
    if (party && !party.leads && told === undefined) { if (this.run.t - this.asked > 0.4 || this.run.t < this.asked) { this.asked = this.run.t; party.level('meet'); } return; }
    if (this.state !== 'wait') return;
    this.bag().court = 1;
    this.state = 'intro'; this.t = 0;
    for (const w of this.walls) w.shut = true;
    this.run.sfx('bossGate');
    for (const l of this.lamps.all) l.want = l.post ? 0.12 : 0;
    this.pack.clear();
    this.ray = new Ray(this.run, this.pack, this.signs, this.hall, this.hearts, this.pull, (n) => this.tear(n));
    if (party) { this.ray.led = party.leads; this.ray.maxHp = Math.round(760 * (1 + 0.6 * (party.size - 1))); }
    { const stage = Math.min(2, told ?? this.bag().stage ?? 0); this.ray.begin(again, stage); this.paid = 1 + stage; this.from = stage; }
    this.in_ = this.within();
    if (!again) this.run.host.save();
  }

  /** Nobody leaves by the doors while it lasts. */
  private hold(): void {
    const p = this.run.player, a = this.hall.z + this.hall.r + 1, b = this.hall.z - this.hall.r - 1;
    if (this.run.party) { // (friends may come in later: the light lets them through, one way)
      if (this.within()) this.in_ = true; else if (Math.abs(p.pos.z - this.hall.z) > this.hall.r + 4) this.in_ = false;
      if (!this.in_) return;
    }
    if (Math.abs(p.pos.x - this.hall.x) > 4) return;
    if (p.pos.z > a) { p.pos.z = a; p.vel.z = Math.min(0, p.vel.z); } else if (p.pos.z < b) { p.pos.z = b; p.vel.z = Math.max(0, p.vel.z); }
  }

  private in_ = true; private asked = -9;
  /** the stage it began with */
  from = 0;
  private within(): boolean { const p = this.run.player.pos; return Math.hypot(p.x - this.hall.x, p.z - this.hall.z) < this.hall.r; }

  private fight(dt: number): void {
    const run = this.run, ray = this.ray!;
    this.hold();
    // the entrance: two seconds of nothing, then it is over you
    const quiet = this.state === 'intro' && !this.bag().met ? 1.6 : 0.2;
    if (this.state === 'intro' && this.t < quiet) return;
    ray.update(dt);
    if (this.state === 'intro') {
      const k = ray.t / ray.entrance;
      if (ray.phase > 0) { this.state = 'fight'; this.bag().met = 1; } else if (k > 0.42 && !this.gone) {
        this.gone = 1;
        run.sfx('roar', { x: ray.pos.x, y: ray.pos.y, z: ray.pos.z }); run.shake(1, 0.3);
        run.ui.title(m('Roofback Ray'), [m('Its back is all tiles. Its belly is soft.'), m('Anything loose on the ground falls with you'), m('It\'s going all out now. Listen for the bell')][Math.min(2, this.bag().stage ?? 0)]);
      }
    }
    if (ray.phase - 1 > (this.bag().stage ?? 0)) this.bag().stage = ray.phase - 1; // (another try begins there)
    if (ray.phase > this.paid) { this.paid = ray.phase; this.hearts(8); if (run.player.hunger < 14) run.player.hunger = 14; }
    // lamps gutter where it passes; they are bright when they are what counts
    const bell = ray.beat > 0;
    for (const l of this.lamps.all) if (l.post) l.want = this.state === 'intro' && ray.t < ray.entrance * 0.5 ? 0.12 : bell ? 1.5 : Math.hypot(l.x - ray.pos.x, l.z - ray.pos.z) < 8 ? 0.12 : 0.75;
    if (ray.spent) { this.state = 'spent'; this.t = 0; for (const l of this.lamps.all) if (l.post) l.want = 0.5; }
  }


  /** It shrinks into the light; the lamps of both cities come up, the sun comes in. */
  sealed(): void {
    if (this.state !== 'spent') return;
    const run = this.run, c = this.ray!.pos;
    this.ray!.leave(); this.ray = null;
    this.state = 'won'; this.t = 0; this.gone = 0;
    this.mend();
    this.bag().court = 2; delete this.bag().stage;
    this.pack.clear();
    for (const w of this.walls) w.shut = false;
    for (let i = 0, n = particles.amount(120); i < n; i++) {
      const u = Math.random() * 6.28, r = 2 + Math.random() * 7;
      particles.add({ kind: P.PIXEL, x: c.x + Math.cos(u) * r, y: c.y + (Math.random() - 0.5) * 3, z: c.z + Math.sin(u) * r, vx: -Math.cos(u) * r * 0.9, vy: (Math.random() - 0.3) * 2, vz: -Math.sin(u) * r * 0.9, life: 1.2 + Math.random(), size: 0.16, grow: 0.02, r: 0.9, g: 0.648, b: 0.256, a: 0.9, lit: LIT.SELF, inT: 0.1, outT: 0.6 });
    }
    this.hearts(20);
    this.opened();
    run.host.save();
  }
  private after(dt: number): void {
    // from the middle of the court outward, and back along the walk
    for (const l of this.lamps.all) if (l.want < 1.1 && this.t > 0.5 + (l.post ? 0 : (l.z - this.hall.z) * 0.06)) l.want = 1.15;
    this.gone += dt;
    if (this.gone < 9 && particles.room(0.6) && Math.random() < dt * 26) {
      const u = Math.random() * 6.28, r = Math.random() * 16, up = Math.random() < 0.5 ? 1 : -1;
      particles.ember(this.hall.x + Math.cos(u) * r, up > 0 ? LOW + 0.3 : HIGH - 0.3, this.hall.z + Math.sin(u) * r, 1.6 * up);
    }
  }

  /** The colours of the air go over slowly. */
  private breathe(dt: number): void {
    const z = this.run.player.pos.z, p = this.ray?.phase ?? 0;
    const w = this.state === 'won' ? MOODS.won : this.state === 'wait' ? (z < -241 ? MOODS.walk : MOODS.road) : p >= 3 && !this.ray?.spent ? MOODS.three : p === 2 && !this.ray?.spent ? MOODS.two : MOODS.court;
    const a = this.air, rate = this.state === 'won' ? 0.9 : 1.4;
    const mix = (c: THREE.Color, q: [number, number, number]): void => { c.r = damp(c.r, q[0], rate, dt); c.g = damp(c.g, q[1], rate, dt); c.b = damp(c.b, q[2], rate, dt); };
    mix(a.fog, w[0]); mix(a.top, w[1]); mix(a.low, w[2]); mix(a.ambient, w[3]); mix(a.sky, w[4]); mix(a.key, w[5]);
  }

  /** Somewhere in the court to stand after a fall off its roofs. */
  rescue(): (Spot & { up: 1 | -1 }) | null {
    if (this.state === 'wait' || this.state === 'won') return this.run.player.pos.z < -240 ? { ...this.run.map.at('door'), up: 1 } : null;
    const up = this.run.player.up;
    return { x: this.hall.x, y: up > 0 ? LOW : HIGH, z: this.hall.z + 9, up };
  }

  dispose(): void {
    this.ray?.leave();
    this.lamps.dispose(this.run); this.signs.dispose();
    for (const w of this.walls) w.dispose(this.run.scene);
  }
}
