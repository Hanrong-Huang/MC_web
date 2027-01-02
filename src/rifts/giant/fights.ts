// The fights of the room: who comes, where, and what shuts the player in.

import { m, type Msg } from '../../i18n';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import { Curtain } from '../city/foeLights';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Band, Box } from './band';
import { KINDS, type FoeId } from './foes';
import type { Prey } from '../together/Party';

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
export interface Fight { d: FightDef; state: 'wait' | 'on' | 'over' | 'done'; wave: number; t: number; queue: FoeId[]; next: number; walls: Curtain[]; /** you are on its ground (with friends you may come later) */ in?: boolean; /** how many are still to come, as whoever leads has it */ more?: number; /** seconds since anybody of it was hurt, and what they all had left then */ idle: number; sum: number }

export class Fights {
  readonly all: Fight[];
  constructor(private run: Run, private band: Band, defs: FightDef[], private won: (n: number) => void) {
    this.all = defs.map((d) => ({ d, state: 'wait', wave: -1, t: 0, queue: [], next: 0, idle: 0, sum: 0,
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
  /** (a camp reached on foot) */
  pass(part: number): void {
    this.band.open();
    for (const f of this.all) if (f.d.part < part) { f.state = 'done'; f.wave = -1; f.t = 0; f.queue.length = 0; for (const w of f.walls) w.shut = false; }
  }
  ready(part: number): boolean { return this.all.every((f) => f.d.part >= part || f.state === 'done' || f.state === 'over'); }

  /** everybody who is on its ground */
  private there(f: Fight): { id: number; p: Prey }[] { const b = f.d.pen; return this.run.party!.standing().filter(({ p }) => p.pos.x > b.x0 && p.pos.x < b.x1 && p.pos.z > b.z0 && p.pos.z < b.z1 && Math.abs(p.pos.y - f.d.y) < 6); }
  /** `told`: whoever leads says so. */
  start(n: number, told = false): void {
    const f = this.get(n), party = this.run.party;
    if (f.state !== 'wait' || (party && this.on)) return; // (one at a time: whoever is ahead waits for it)
    if (party && !party.leads && !told) { party.level('near', n); return; }
    f.state = 'on'; f.in = false; f.idle = 0;
    for (const w of f.walls) w.shut = true;
    this.band.pen = f.d.pen; this.band.most = f.d.n > 3 ? 3 : 2;
    this.run.sfx('gate');
    if (told) { f.wave = 0; f.t = 0; } else this.wave(f, 0);
  }
  private wave(f: Fight, n: number): void {
    f.wave = n; f.t = 0; f.next = 0.2; f.idle = 0;
    if (n > 0) { this.run.ui.say(m('More are coming'), 1.8); f.next = 1.1; }
    if (f.d.waves[n].some(([id]) => BIG[id])) { this.hearts(8); f.next = 1.4; }
    for (const [id, c] of f.d.waves[n]) for (let i = 0, k = this.run.party && !BIG[id] ? Math.round(c * (1 + 0.5 * (this.run.party.size - 1))) : c; i < k; i++) f.queue.push(id);
  }

  /** (with friends) whoever leads says how it goes on: another wave, or won. */
  told(f: Fight, state: Fight['state'], wave: number): void {
    if (state === 'on' && f.state === 'wait') this.start(f.d.n, true);
    if (state === 'on' && f.state === 'on' && wave > f.wave) { f.wave = wave; f.t = 0; f.idle = 0; if (f.in) this.run.ui.say(m('More are coming'), 1.8); if (f.d.waves[wave]?.some(([id]) => BIG[id])) this.hearts(8); }
    if (state === 'over' && f.state === 'on') this.over(f);
    else if (state === 'done' && f.state !== 'done') { f.state = 'over'; f.t = 1; }
  }
  private over(f: Fight): void { const run = this.run; f.state = 'over'; f.t = 0; this.band.clear(); this.hearts(8); if (run.player.hunger < 14) run.player.hunger = 14; run.sfx('camp'); }

  /** You lead now: whoever was still to come. */
  led(): void { const f = this.on; if (!f) return; f.next = 0.4; const l = (f.d.waves[f.wave] ?? []).filter(([id]) => !BIG[id]).flatMap(([id, c]) => Array<FoeId>(c).fill(id)); while (l.length && f.queue.length < (f.more ?? 0)) f.queue.push(l[f.queue.length % l.length]); }

  private turn = 0;
  /** The next one comes up at a free place, not on top of the player. */
  private raise(f: Fight): void {
    const who = this.run.party ? this.there(f) : [], one = who.length ? who[this.turn++ % who.length] : null;
    const id = f.queue.shift()!, p = one?.p ?? this.run.player, big = !!BIG[id];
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
    if (this.run.party) { if (big) a.hp = a.maxHp = Math.round(a.maxHp * (1 + 0.6 * (this.run.party.size - 1))); this.run.party.add(a, one?.id ?? this.run.party.me); }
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

  private asked = 0;
  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    this.asked -= real;
    for (const f of this.all) {
      const b = f.d.pen;
      if (f.state === 'wait' && !f.d.asked && !p.dead && !run.view.moving && p.pos.x > b.x0 + 1 && p.pos.x < b.x1 - 1 && p.pos.z > b.z0 + 1 && p.pos.z < b.z1 - 1 && Math.abs(p.pos.y - f.d.y) < 3) { if (!run.party || run.party.leads || this.asked <= 0) { this.asked = 0.4; this.start(f.d.n); } }
      if (f.state === 'on') this.fight(f, dt);
      else if (f.state === 'over' && (f.t += dt) > 1) { f.state = 'done'; this.band.open(); run.sfx('gate'); for (const w of f.walls) w.shut = false; this.won(f.d.n); }
      for (const w of f.walls) w.update(real, p.pos.x, p.pos.y, p.pos.z);
    }
  }
  /** The last of them, with something between you and them, come over by themselves. A fight nobody can finish ends all the same. */
  private stray(f: Fight, dt: number): void {
    const run = this.run, p = run.player, l = run.actors.list.filter((a) => !a.dead && (!run.party || run.party.owns(a)));
    const sum = l.reduce((n, a) => n + a.hp, 0) + l.length;
    if (sum !== f.sum) { f.sum = sum; f.idle = 0; } else f.idle += dt;
    if (!l.length || l.length > 4 || f.idle < 5) { for (const a of l) a.n.cut = 0; return; }
    for (const a of l) {
      a.n.cut = Math.max(0, (a.n.cut ?? 0) + (this.open(a.pos.x, a.pos.z, a.pos.y) ? -2 : 1) * dt);
      const wait = 5 + 5 * (a.n.came ?? 0); // (longer each time: it isn't to hop about)
      if ((a.n.cut < wait && f.idle < 8 * wait) || a.state !== 'idle' || a.n.tok > 0 || p.untouchable) continue;
      const s = this.beside(f, a);
      if (s) { a.blink(s.x, s.y, s.z); this.band.free(a, 0.9); a.n.cut = 0; a.n.came = (a.n.came ?? 0) + 1; }
    }
    if (f.idle > 75) { run.actors.lost(l[0]); f.idle = 0; }
  }
  /** Is there nothing in the straight way from the player to there, down at the feet? */
  private open(x: number, z: number, y: number): boolean {
    const w = this.run.world, p = this.run.player.pos, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 0.25);
    if (Math.abs(y - p.y) > 1.3) return false;
    const Y = Math.floor(Math.max(y, p.y) + 0.05);
    for (let i = 1; i < n; i++) if (w.isSolidAt(Math.floor(p.x + dx * i / n), Y, Math.floor(p.z + dz * i / n))) return false;
    return true;
  }
  /** A free place on the player's side of things, a few steps off, before their eyes if there is one. */
  private beside(f: Fight, a: Actor): Spot | null {
    const w = this.run.world, p = this.run.player, b = f.d.pen, r = a.kind.box.w / 2 + 0.1, h = Math.ceil(a.kind.box.h + 0.1), y = Math.floor(p.pos.y + 0.05);
    let best: Spot | null = null, score = -1e9;
    for (let i = 0; i < 48; i++) {
      const u = i / 16 * 6.2832, d = 3 + Math.floor(i / 16) * 1.1, x = p.pos.x - Math.sin(u) * d, z = p.pos.z - Math.cos(u) * d;
      if (x < b.x0 + r + 0.2 || x > b.x1 - r - 0.2 || z < b.z0 + r + 0.2 || z > b.z1 - r - 0.2 || !this.open(x, z, y)) continue;
      let ok = true;
      for (const [qx, qz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const X = Math.floor(x + qx), Z = Math.floor(z + qz); if (!w.isSolidAt(X, y - 1, Z)) ok = false; for (let k = 0; k < h; k++) if (w.isSolidAt(X, y + k, Z)) ok = false; }
      if (!ok) continue;
      let v = Math.cos(u - p.yaw) * 3 - Math.abs(d - 4.1);
      for (const o of this.run.actors.list) if (o !== a && !o.dead && Math.hypot(o.pos.x - x, o.pos.z - z) < 1.2) v -= 6;
      if (v > score) { score = v; best = { x, y, z }; }
    }
    return best;
  }
  private fight(f: Fight, dt: number): void {
    const run = this.run, b = this.band, party = run.party;
    if (party) { const p = run.player, q = f.d.pen, e = f.in ? -0.5 : 0.45; f.in = !p.dead && p.pos.x > q.x0 + e && p.pos.x < q.x1 - e && p.pos.z > q.z0 + e && p.pos.z < q.z1 - e && Math.abs(p.pos.y - f.d.y) < 8; }
    b.hold(!party || f.in);
    // thrown up onto something: it doesn't stay there, or the fight would never end
    for (const a of run.actors.list) {
      if (party && !party.owns(a)) continue;
      if (a.dead || a.n.tok > 0 || a.pos.y < f.d.y + 1.4) a.n.high = 0;
      else if ((a.n.high = (a.n.high ?? 0) + dt) > 3) { const s = run.map.all(`foe:${f.d.n}`)[0]; a.blink(s.x, s.y, s.z); a.n.high = 0; }
    }
    if (!f.queue.length && !run.player.dead && !run.view.moving && (!party || (f.in && f.t > 2 && (party.leads || !f.more)))) this.stray(f, dt);
    f.t += dt;
    if (party && !party.leads) { if (b.calls > 0) { b.calls = 0; party.level('calls', f.d.n); } return; }
    while (b.calls > 0) { b.calls--; f.queue.push('beetle'); }
    const up = run.actors.count();
    if (f.queue.length) { if ((f.next -= dt) <= 0 && up < (f.d.most ?? 12) + (party ? (party.size - 1) * 2 : 0)) { this.raise(f); f.next = 0.22; } return; }
    const last = f.wave >= f.d.waves.length - 1;
    if (!last && f.t > 1.5 && up <= (f.d.n === 2 || f.d.n === 1 ? 0 : 1)) this.wave(f, f.wave + 1);
    else if (last && up === 0) this.over(f);
  }
  dispose(): void { for (const f of this.all) for (const w of f.walls) w.dispose(this.run.scene); }
}
