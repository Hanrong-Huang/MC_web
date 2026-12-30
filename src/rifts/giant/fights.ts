// The fights of the room: who comes, where, and what shuts the player in.

import { m, type Msg } from '../../i18n';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import { Curtain } from '../city/foeLights';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Band, Box } from './band';
import { KINDS, type FoeId } from './foes';

type Group = [FoeId, number];
export const BIG: Partial<Record<string, Msg>> = { major: m('The Drum Major') };

export interface FightDef {
  n: number; part: number;
  /** the ground of it, and how high it is */
  pen: Box; y: number;
  waves: Group[][];
  /** curtains of light: x, z, width, turned (across x), height */
  gates?: [number, number, number, boolean, number?][];
  /** begins when asked for, not on stepping in */
  asked?: boolean;
  /** at most this many up at a time */
  most?: number;
}
export interface Fight { d: FightDef; state: 'wait' | 'on' | 'over' | 'done'; wave: number; t: number; queue: FoeId[]; next: number; walls: Curtain[] }

export class Fights {
  readonly all: Fight[];
  constructor(private run: Run, private band: Band, defs: FightDef[], private won: (n: number) => void) {
    this.all = defs.map((d) => ({ d, state: 'wait', wave: -1, t: 0, queue: [], next: 0,
      walls: (d.gates ?? []).map(([x, z, w, turned, h]) => { const c = new Curtain(run.scene, x, d.y + (h ?? 7) / 2, z, w, h ?? 7); if (turned) c.mesh.rotation.y = Math.PI / 2; return c; }) }));
  }
  get(n: number): Fight { return this.all.find((f) => f.d.n === n)!; }
  /** the last few of a fight: whoever is nearest (for the mark) */
  get left(): Actor | null { const f = this.on, l = this.run.actors.list.filter((a) => !a.dead); if (!f || f.queue.length || l.length > 2) return null; const p = this.run.player.pos, d = (a: Actor): number => Math.hypot(a.pos.x - p.x, a.pos.z - p.z); return l.sort((a, b) => d(a) - d(b))[0] ?? null; }
  get on(): Fight | null { return this.all.find((f) => f.state === 'on') ?? null; }
  /** everything before `part` counts as fought */
  begin(part: number): void {
    this.band.open();
    for (const f of this.all) { f.state = f.d.part < part ? 'done' : 'wait'; f.wave = -1; f.t = 0; f.queue.length = 0; for (const w of f.walls) w.shut = false; }
  }
  ready(part: number): boolean { return this.all.every((f) => f.d.part >= part || f.state === 'done' || f.state === 'over'); }

  start(n: number): void {
    const f = this.get(n);
    if (f.state !== 'wait') return;
    f.state = 'on';
    for (const w of f.walls) w.shut = true;
    this.band.pen = f.d.pen; this.band.most = f.d.n > 3 ? 3 : 2;
    this.run.sfx('gate');
    this.wave(f, 0);
  }
  private wave(f: Fight, n: number): void {
    f.wave = n; f.t = 0; f.next = 0.2;
    if (n > 0) { this.run.ui.say(m('More are coming'), 1.8); f.next = 1.1; }
    if (f.d.waves[n].some(([id]) => BIG[id])) { this.hearts(8); f.next = 1.4; }
    for (const [id, c] of f.d.waves[n]) for (let i = 0; i < c; i++) f.queue.push(id);
  }

  /** The next one comes up at a free place, not on top of the player. */
  private raise(f: Fight): void {
    const id = f.queue.shift()!, p = this.run.player, big = !!BIG[id];
    let best: Spot | null = null, score = -1e9;
    for (const s of this.run.map.all(`foe:${f.d.n}`)) {
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
      let v = Math.random() * 3 - Math.abs(d - (big ? 11 : 8)) * 0.4 - (d < 4 ? 20 : 0);
      if (big) for (const [x, z] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) if (this.run.world.isSolidAt(Math.floor(s.x + x), Math.floor(s.y + 0.5), Math.floor(s.z + z))) v -= 50; // (room for all of him)
      for (const a of this.run.actors.list) if (!a.dead && Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < 1.5) v -= 12;
      if (v > score) { score = v; best = s; }
    }
    if (!best) return;
    const a = this.run.actors.add(KINDS[id], best.x, best.y, best.z, 1, Math.atan2(best.x - p.pos.x, best.z - p.pos.z));
    for (let i = 0, n = particles.amount(big ? 40 : 14); i < n; i++) {
      const u = i / n * 6.28, v = big ? 4 : 2;
      particles.add({ kind: P.PUFF, x: best.x, y: best.y + 0.2, z: best.z, vx: Math.cos(u) * v, vy: 0.8, vz: Math.sin(u) * v, life: 0.6, size: 0.3, grow: big ? 1.3 : 0.7, r: 0.6, g: 0.6, b: 0.68, a: 0.5, drag: 3, outT: 0.45 });
    }
    if (big) { this.run.shake(0.5, 0.25); this.run.sfx('slam', { x: best.x, y: best.y, z: best.z, pitch: -6 }); } else this.run.sfx('cog', { x: best.x, y: a.my, z: best.z, pitch: 3, vol: 0.6 });
  }

  hearts(hp: number): void {
    const p = this.run.player;
    p.hp = Math.min(20, p.hp + hp);
    for (let i = 0, n = particles.amount(12); i < n; i++) {
      const u = i / n * 6.28;
      particles.add({ kind: P.HEART, x: p.pos.x + Math.cos(u) * 1.1, y: p.pos.y + 0.6 + Math.random(), z: p.pos.z + Math.sin(u) * 1.1, vx: 0, vy: 0.7, vz: 0, life: 1.2, size: 0.22, r: 1, g: 0.16, b: 0.14, lit: LIT.SELF, outT: 0.5 });
    }
  }

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    for (const f of this.all) {
      const b = f.d.pen;
      if (f.state === 'wait' && !f.d.asked && !p.dead && !run.view.moving && p.pos.x > b.x0 + 1 && p.pos.x < b.x1 - 1 && p.pos.z > b.z0 + 1 && p.pos.z < b.z1 - 1 && Math.abs(p.pos.y - f.d.y) < 3) this.start(f.d.n);
      if (f.state === 'on') this.fight(f, dt);
      else if (f.state === 'over' && (f.t += dt) > 1) { f.state = 'done'; this.band.open(); run.sfx('gate'); for (const w of f.walls) w.shut = false; this.won(f.d.n); }
      for (const w of f.walls) w.update(real, p.pos.x, p.pos.y, p.pos.z);
    }
  }
  private fight(f: Fight, dt: number): void {
    const run = this.run, b = this.band;
    b.hold();
    // thrown up onto something: it doesn't stay there, or the fight would never end
    for (const a of run.actors.list) {
      if (a.dead || a.n.tok > 0 || a.pos.y < f.d.y + 1.4) a.n.high = 0;
      else if ((a.n.high = (a.n.high ?? 0) + dt) > 3) { const s = run.map.all(`foe:${f.d.n}`)[0]; a.blink(s.x, s.y, s.z); a.n.high = 0; }
    }
    f.t += dt;
    while (b.calls > 0) { b.calls--; f.queue.push('beetle'); }
    const up = run.actors.count();
    if (f.queue.length) { if ((f.next -= dt) <= 0 && up < (f.d.most ?? 12)) { this.raise(f); f.next = 0.22; } return; }
    const last = f.wave >= f.d.waves.length - 1;
    if (!last && f.t > 1.5 && up <= (f.d.n === 2 || f.d.n === 1 ? 0 : 1)) this.wave(f, f.wave + 1);
    else if (last && up === 0) { f.state = 'over'; f.t = 0; b.clear(); this.hearts(8); if (run.player.hunger < 14) run.player.hunger = 14; run.sfx('camp'); }
  }
  dispose(): void { for (const f of this.all) for (const w of f.walls) w.dispose(this.run.scene); }
}
