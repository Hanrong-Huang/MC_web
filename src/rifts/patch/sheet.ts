// 4, a blank sheet. You are the size of a bean and stand on squared paper, seen
// from above. The brush draws a line from your feet: on the paper it is ink, and
// holds whoever it runs through; where it leaves the paper it goes on as a road,
// and as soon as you set foot on it the world has three dimensions. From the
// road you can draw on, up or down, the way you look. Roads last a while; the
// brush fills up again on paper only.
//
// The folk here are the city's (rifts/city), without their colours.

import { damp, turnTo } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import type { Mood } from '../audio';
import type { Spot } from '../build';
import { Pack } from '../city/foePack';
import { KINDS, setPack, type FoeId } from '../city/foes';
import { Curtain } from '../city/foeLights';
import { Heave } from '../city/heave';
import type { Goal } from '../run/Level';
import { Draw, T } from '../clock/draw';
import '../ink/ink.css';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { ARENAS, BX, BZ, LEAVES, RUBBER, torn, type Leaf } from './blank';
import { PB } from './ids';
import { hearts, treasure } from './kit';
import { air, Stage } from './stage';

const WAVES: [FoeId, number][][][] = [
  [[['imp', 5]], [['imp', 3], ['bearer', 2]], [['imp', 4], ['guard', 1], ['bearer', 1]]],
  [[['guard', 2], ['imp', 3]], [['imp', 5], ['bearer', 2]], [['guard', 2], ['imp', 4], ['bearer', 1]]],
  [[['imp', 6], ['bearer', 1]], [['guard', 3], ['bearer', 2]], [['guard', 2], ['imp', 5], ['bearer', 2]]],
];
const FULL = 4, LAST = 15, OFF = 13, ON = 22;
/** what ink does to those it runs through */
const HOLD = 2.2;
/** they are only drawn */
const GREY: [number, number, number] = [0.62, 0.64, 0.7];

interface Line { on: boolean; cells: number[]; n: number; t: number; k: number }
interface Fight { leaf: Leaf; i: number; state: 'wait' | 'on' | 'over' | 'done'; wave: number; t: number; queue: FoeId[]; next: number; walls: Curtain[] }

export class Sheet extends Stage {
  readonly air = air([0.86, 0.8, 0.68], [0.55, 0.68, 0.82], [0.9, 0.78, 0.62], [0.42, 0.41, 0.42], [0.92, 0.9, 0.84], [0.55, 0.5, 0.4], 46, 170, [0.5, 0.75, 0.3]);
  override tune = 3;
  private shot: Shot = { kind: 'top', yaw: 0, dist: 22, pitch: -1.08, fov: 42, wide: 17, tall: 52 };
  readonly pack: Pack;
  readonly draw: Draw;
  private heave: Heave;
  override get feat(): Heave { return this.heave; }
  readonly fights: Fight[];
  readonly lines: Line[] = Array.from({ length: 7 }, () => ({ on: false, cells: [], n: 0, t: 0, k: 0 }));
  ink = FULL;
  private drip = 0;
  private wait = 0;
  /** seconds on paper, or off it */
  private onT = 0; private offT = 0;
  private safe: Spot | null = null;
  private rub = 0;
  /** the way the last line runs */
  private way = 0;
  private pot: HTMLElement;
  private drops: HTMLElement[] = [];
  private shown = -1;
  readonly log = { lines: 0, held: 0, roads: 0 };
  private heard: Partial<Mood> = { colour: 0, small: 1 };

  constructor(run: Run) {
    super(run);
    this.pack = new Pack(run); setPack(run, this.pack);
    this.draw = new Draw(run.scene);
    this.heave = new Heave(run, this.pack, () => true, [60, 90]);
    this.fights = ARENAS.map((n, i) => { const leaf = LEAVES[n], mid = BX + (leaf.x0 + leaf.x1 + 1) / 2, w = leaf.x1 - leaf.x0 + 1; return { leaf, i, state: 'wait', wave: -1, t: 0, queue: [], next: 0, walls: [BZ + leaf.z0, BZ + leaf.z1 + 1].map((z) => new Curtain(run.scene, mid, leaf.y + 2, z, w, 4)) }; });
    this.pot = el('div', 'ink-pot patch-pot', run.host.root);
    for (let i = 0; i < FULL; i++) this.drops.push(el('i', '', this.pot));
    const p = run.player, key = { key: RiftUI.key() }, light = (x: Msg, touch: boolean): Msg => { if (touch) run.ui.glow(true); return x; }, z = (): number => p.pos.z - BZ;
    this.cues = [
      { id: 'b-line', when: () => run.t > 1.2 && z() < -10 && z() > -30, done: () => this.log.roads > 0, text: (t) => light(t ? m('Tap the brush to draw a line from your feet. Past the edge of the paper, it\'s a road') : m('Press {key} to draw a line from your feet. Past the edge of the paper, it\'s a road', key), t) },
      { id: 'b-hold', when: () => this.fights[0].state === 'on', done: () => this.log.held > 2, text: (t) => light(m('Draw a line through the enemies to pin them down'), t) },
      { id: 'b-on', when: () => !run.view.away && z() < -62 && z() > -84, done: () => p.pos.z - BZ < -86, text: (t) => light(m('Keep drawing from the end of the road. It goes where you look, even up'), t) },
      { id: 'b-ink', when: () => !run.view.away && this.ink <= 1, done: () => false, text: () => (this.ink ? m('One line left. The brush refills on paper') : m('The brush is dry. Stand still to get one more line, or go back to the paper')) },
    ];
  }

  // --- where you are -----------------------------------------------------------------------------------

  private leafAt(x: number, y: number, z: number): Leaf | null {
    for (const l of LEAVES) if (x > BX + l.x0 && x < BX + l.x1 + 1 && z > BZ + l.z0 && z < BZ + l.z1 + 1 && Math.abs(y - l.y) < 1.6) return l;
    return null;
  }
  /** The sheet over or under a place, no more than three blocks off. */
  private near(x: number, z: number, y: number): Leaf | null { for (const l of LEAVES) if (x > BX + l.x0 && x < BX + l.x1 + 1 && z > BZ + l.z0 && z < BZ + l.z1 + 1 && Math.abs(y - l.y) < 3.2) return l; return null; }

  begin(): void {
    const run = this.run;
    this.done = false;
    this.wipe();
    this.pack.clear(); this.pack.pen = { z0: -1e9, z1: 1e9 };
    for (const f of this.fights) { f.state = 'wait'; f.wave = -1; f.queue.length = 0; for (const w of f.walls) w.shut = false; }
    this.ink = FULL; this.drip = 0; this.onT = 1; this.offT = 0; this.safe = null; this.rub = 0;
    run.view.set(this.shot, 0); run.view.cut();
  }

  // --- the brush --------------------------------------------------------------------------------------------

  override ability(): boolean {
    const run = this.run, p = run.player;
    if (run.view.moving || this.wait > 0 || !p.onGround) return false;
    if (this.ink <= 0) { run.sfx('flipDud'); return false; }
    const top = run.view.away, y = p.pos.y, leaf = this.leafAt(p.pos.x, y, p.pos.z);
    let dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), rise = 0;
    if (top) { const a = run.view.pointing; if (a) { const l = Math.hypot(a.x, a.z) || 1; dx = a.x / l; dz = a.z / l; } } else rise = Math.max(-0.5, Math.min(0.5, Math.tan(Math.max(-1, Math.min(1, p.pitch + 0.1)))));
    // from the paper it goes for the next one that lies more or less that way, and lifts or dips toward it
    if (top) {
      let best = 1e9, sx = dx, sz = dz;
      // (without the mouse, and nobody to fight: the next sheet it is, unless your back is turned to it)
      const next = run.view.pointing || this.fights.some((f) => f.state === 'on') ? null : LEAVES[LEAVES.findIndex((q, n) => n < 6 && p.pos.z > BZ + q.z1 - 4)];
      for (const l of LEAVES) {
        if (l === leaf) continue;
        const cx = Math.max(BX + l.x0 + 1.5, Math.min(BX + l.x1 - 0.5, p.pos.x + dx * 20)), cz = Math.max(BZ + l.z0 + 1.5, Math.min(BZ + l.z1 - 0.5, p.pos.z + dz * 20)), ex = cx - p.pos.x, ez = cz - p.pos.z, d = Math.hypot(ex, ez) || 1;
        if ((ex * dx + ez * dz) / d < (l === next ? -0.1 : 0.88) || d > 46 || d > best) continue;
        best = l === next ? -1 : d; sx = ex / d; sz = ez / d; // (eight ways to press, any way to go: it leans toward the sheet)
        const edge = this.edge(p.pos.x, p.pos.z, dx, dz, leaf);
        rise = Math.max(-0.5, Math.min(0.5, (l.y - y) / Math.max(4, d - edge - 1.5)));
      }
      dx = sx; dz = sz;
    }
    this.ink--; this.wait = 0.45; this.log.lines++;
    run.host.renderer.triggerSwing();
    run.sfx('splash');
    this.lay(p.pos.x, Math.round(y * 2) / 2, p.pos.z, dx, dz, rise);
    return true;
  }
  override goal(): Goal | null {
    const p = this.run.player.pos, f = this.fights.find((q) => q.state === 'on' || q.state === 'over');
    if (f) return { id: 'fight', text: m('Wave {n} of {m}. Beat them all to open the way', { n: Math.max(1, f.wave + 1), m: WAVES[f.i].length }) };
    if (this.done) return null;
    const i = LEAVES.findIndex((l, n) => n < 6 && p.z > BZ + l.z1 - 4), l = LEAVES[i < 0 ? 5 : i];
    return { id: `leaf${i}`, text: m('Draw a road to the next sheet and walk across'), at: { x: BX + (l.x0 + l.x1 + 1) / 2, y: l.y, z: BZ + l.z1 - 4 }, straight: true };
  }
  override get charged(): boolean { return this.ink > 0; }
  override get glyph(): string { return 'ink'; }

  private edge(x: number, z: number, dx: number, dz: number, l: Leaf | null): number { let d = 0; if (l) while (d < ON && this.leafAt(x + dx * d, l.y, z + dz * d) === l) d += 0.5; return d; }

  /** Work out the cells of a line; they are put down a few at a time. */
  private lay(x: number, y: number, z: number, dx: number, dz: number, rise: number): void {
    const line = this.lines.find((l) => !l.on) ?? this.lines.reduce((a, b) => (a.t > b.t ? a : b));
    if (line.on) this.fade(line);
    line.on = true; line.t = 0; line.n = 0; line.k = 0; line.cells.length = 0;
    this.way = Math.atan2(-dx, -dz);
    const seen = new Set<string>(), w = this.run.world;
    let off = 0, at = y, held = 0, road = false;
    for (let d = 0; d < ON + OFF && off < OFF; d += 0.5) {
      const cx = x + dx * d, cz = z + dz * d, leaf = this.leafAt(cx, at, cz);
      if (leaf && road && d > 2) break; // (it has come to the next one)
      if (!leaf) {
        off += 0.5; road = true;
        // near a sheet it makes for its edge
        let up = rise;
        for (let k = 1; k <= 6; k++) { const l = this.near(cx + dx * k, cz + dz * k, at); if (l && l.y !== y) { up = Math.max(-0.5, Math.min(0.5, (l.y - at) / Math.max(0.5, k - 0.8))); break; } }
        at += up * 0.5; // (from its first step: some sheets are only just near enough for a road this steep)
      }
      const half = leaf && off === 0 && !this.brink(cx + dx * 1.5, cz + dz * 1.5, leaf) ? 0.2 : 1.6, h = Math.round(at * 2) / 2;
      for (let q = -half; q <= half + 0.01; q += 0.4) {
        const X = Math.floor(cx - dz * q), Z = Math.floor(cz + dx * q), key = `${X},${Z}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // (over a corner that is gone it is a road already)
        if (leaf) { const b = w.getBlock(X, leaf.y - 1, Z); if (b === PB.PAPER || !b) line.cells.push(X, leaf.y - 1, Z, PB.ROAD, d); continue; }
        const whole = Number.isInteger(h), Y = whole ? h - 1 : Math.floor(h), id = whole ? PB.ROAD : PB.ROAD_SLAB;
        if (!w.getBlock(X, Y, Z)) line.cells.push(X, Y, Z, id, d);
      }
      // whoever stands in the way
      if (leaf) for (const a of this.run.actors.list) if (!a.dead && Math.hypot(a.pos.x - cx, a.pos.z - cz) < 1.1 + a.kind.box.w / 2 && !(a.n.ink > a.age)) { a.n.ink = a.age + HOLD; held++; }
    }
    if (road) this.log.roads++;
    this.log.held += held;
  }
  /** the sheet ends here */
  private brink(x: number, z: number, l: Leaf): boolean { return this.leafAt(x, l.y, z) !== l || torn(LEAVES.indexOf(l), Math.floor(x) - BX, Math.floor(z) - BZ); }
  private fade(l: Line): void {
    const c = l.cells;
    for (let i = l.k * 5; i < l.n * 5; i += 5) this.off(c[i], c[i + 1], c[i + 2], c[i + 3]);
    l.on = false;
  }
  /** One cell of a line goes: paper is paper again. */
  private off(x: number, y: number, z: number, id: number): void {
    const w = this.run.world;
    if (w.getBlock(x, y, z) !== id) return;
    const l = this.leafAt(x + 0.5, y + 1, z + 0.5);
    w.setBlock(x, y, z, l && y === l.y - 1 && !torn(LEAVES.indexOf(l), x - BX, z - BZ) ? PB.PAPER : 0);
  }
  private wipe(): void { for (const l of this.lines) if (l.on) this.fade(l); }

  private flow(dt: number): void {
    const w = this.run.world, p = this.run.player;
    for (const l of this.lines) {
      if (!l.on) continue;
      l.t += dt;
      const c = l.cells, total = c.length / 5, front = l.t * 30;
      for (let k = 0; l.n < total && c[l.n * 5 + 4] < front && k < 14; k++, l.n++) {
        const i = l.n * 5;
        w.setBlock(c[i], c[i + 1], c[i + 2], c[i + 3]);
        if (k % 3 === 0 && particles.room(0.6)) particles.add({ kind: P.INK, x: c[i] + 0.5, y: c[i + 1] + 1, z: c[i + 2] + 0.5, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 0.4, size: 0.112, grow: 0.04, r: 0.03, g: 0.03, b: 0.045, a: 0.9, grav: 9, outT: 0.2 });
      }
      // it dries up from its beginning, but not under your feet
      if (l.t > LAST) {
        const back = (l.t - LAST) * 16;
        for (let k = 0; l.k < l.n && c[l.k * 5 + 4] < back && k < 14; k++) {
          const i = l.k * 5;
          if (Math.hypot(c[i] + 0.5 - p.pos.x, c[i + 2] + 0.5 - p.pos.z) < 2.2 && Math.abs(c[i + 1] + 1 - p.pos.y) < 1.5) { l.t -= dt; break; }
          this.off(c[i], c[i + 1], c[i + 2], c[i + 3]); l.k++;
        }
        if (l.k >= total) l.on = false;
      }
    }
  }

  // --- the great rubber -----------------------------------------------------------------------------------------

  private rubber(dt: number): void {
    const run = this.run, p = run.player, z0 = BZ + RUBBER.z;
    if (Math.abs(p.pos.z - z0) > 44) return;
    this.rub += dt * 0.55;
    const x = BX + 0.5 + Math.sin(this.rub) * RUBBER.reach, y = RUBBER.y, W = 3, H = 5, D = 2, v = Math.cos(this.rub) * RUBBER.reach * 0.55, w = run.world;
    const X = Math.floor(x + Math.sign(v) * W);
    for (let q = -1; q <= 0; q++) for (let Y = y - H; Y <= y + H; Y++) for (let Z = z0 - D; Z <= z0 + D; Z++) { const id = w.getBlock(X + q * Math.sign(v), Y, Z); if (id === PB.ROAD || id === PB.ROAD_SLAB) { w.setBlock(X + q * Math.sign(v), Y, Z, 0); if (particles.room(0.6)) particles.add({ kind: P.PUFF, x: X, y: Y + 0.5, z: Z + 0.5, vx: v * 0.5, vy: 1, vz: 0, life: 0.6, size: 0.3, grow: 0.4, r: 0.86, g: 0.6, b: 0.62, a: 0.7, outT: 0.4 }); } }
    if (!p.dead && Math.abs(p.pos.x - x) < W + 0.4 && Math.abs(p.pos.z - z0 - 0.5) < D + 0.9 && p.pos.y < y + H && p.pos.y + 1.8 > y - H) { p.pos.x = x + Math.sign(p.pos.x - x || v) * (W + 0.42); if ((p.pos.x - x) * v > 0) p.vel.x = v * 1.1; run.strike(2, x, p.pos.z, 2, 'Rubbed out'); }
    const d = this.draw; d.light = 0.95;
    d.tint(1.12, 0.62, 0.66); d.at(T.wax, x, y, z0 + 0.5, 1, 0, W * 2, H * 2, D * 2 + 1); d.tint(0.5, 0.62, 0.95); d.at(T.wax, x, y + 1.5, z0 + 0.5, 1, 0, W * 2 + 0.12, H * 1.1, D * 2 + 1.12); d.plain();
  }

  // --- fights --------------------------------------------------------------------------------------------------------

  private fighting(dt: number, real: number): void {
    const run = this.run, p = run.player;
    for (const f of this.fights) {
      const l = f.leaf;
      for (const w of f.walls) w.update(real, p.pos.x, p.pos.y, p.pos.z);
      if (f.state === 'done') continue;
      if (f.state === 'wait') {
        if (this.onT < 0.5 || p.dead || this.leafAt(p.pos.x, p.pos.y, p.pos.z) !== l || p.pos.z > BZ + l.z1 - 3) continue;
        f.state = 'on'; f.wave = -1; f.t = 0; for (const w of f.walls) w.shut = true;
        this.pack.pen = { z0: BZ + l.z0 + 0.6, z1: BZ + l.z1 + 0.4 }; run.sfx('gate');
      }
      if (f.state === 'over') { if ((f.t += dt) > 0.8) { f.state = 'done'; for (const w of f.walls) w.shut = false; this.pack.pen = { z0: -1e9, z1: 1e9 }; run.sfx('gate'); } continue; }
      // the paper's edge is a fall for them; you stay on it
      const x0 = BX + l.x0 + 0.5, x1 = BX + l.x1 + 0.5, z0 = BZ + l.z0 + 0.5, z1 = BZ + l.z1 + 0.5;
      if (p.pos.x < x0) { p.pos.x = x0; p.vel.x = Math.max(0, p.vel.x); } else if (p.pos.x > x1) { p.pos.x = x1; p.vel.x = Math.min(0, p.vel.x); }
      if (p.pos.z < z0) { p.pos.z = z0; p.vel.z = Math.max(0, p.vel.z); } else if (p.pos.z > z1) { p.pos.z = z1; p.vel.z = Math.min(0, p.vel.z); }
      f.t += dt;
      while (this.pack.calls > 0) { this.pack.calls--; f.queue.push('imp', 'imp'); }
      const up = run.actors.count();
      if (f.queue.length) { if ((f.next -= dt) <= 0 && up < 10) { this.raise(f); f.next = 0.2; } continue; }
      const waves = WAVES[f.i], last = f.wave >= waves.length - 1;
      if (!last && up <= (f.wave < 0 ? 0 : 1)) { f.wave++; f.next = 0.3; f.t = 0; for (const [id, n] of waves[f.wave]) for (let i = 0; i < n; i++) f.queue.push(id); } else if (last && up === 0) { f.state = 'over'; f.t = 0; this.pack.clear(); hearts(run, 8); this.ink = FULL; if (f.i === 2) this.done = true; }
    }
  }
  private raise(f: Fight): void {
    const run = this.run, id = f.queue.shift()!, p = run.player.pos, spots = run.map.all(`foe:s${f.i}`);
    let best = spots[0], score = -1e9;
    for (const s of spots) { const d = Math.hypot(s.x - p.x, s.z - p.z); let v = Math.random() * 3 - Math.abs(d - 8) * 0.4 - (d < 4 ? 20 : 0); for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < 1.5) v -= 12; if (v > score) { score = v; best = s; } }
    const a = run.actors.add(KINDS[id], best.x, best.y, best.z, 1, Math.atan2(best.x - p.x, best.z - p.z));
    a.dye = GREY.slice() as [number, number, number];
    for (let i = 0, n = particles.amount(12); i < n; i++) { const u = i / n * 6.28; particles.add({ kind: P.INK, x: best.x, y: best.y + 0.2, z: best.z, vx: Math.cos(u) * 2.5, vy: 1.6, vz: Math.sin(u) * 2.5, life: 0.5, size: 0.149, grow: 0.05, r: 0.03, g: 0.03, b: 0.045, a: 0.9, grav: 7, outT: 0.3 }); }
    run.sfx('swish', { x: best.x, y: a.my, z: best.z, pitch: 2, vol: 0.6 });
  }

  // --- each frame -------------------------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player;
    this.draw.begin(real);
    this.wait = Math.max(0, this.wait - real);
    this.flow(real);
    this.pack.update(dt);
    for (const a of run.actors.list) {
      const ink = a.n.ink > a.age && !a.dead;
      if (ink) { a.stun = Math.max(a.stun, 0.2); if (a.n.tok > 0) { this.pack.free(a, 0.6); a.enter('idle'); } }
      if (a.dye) { const k = ink ? 0.3 : 1; for (let i = 0; i < 3; i++) a.dye[i] = damp(a.dye[i], GREY[i] * k, 12, real); }
    }
    this.fighting(dt, real);
    // on paper, or off it
    const l = this.leafAt(p.pos.x, p.pos.y, p.pos.z), paper = !!l && p.onGround;
    if (paper) { this.onT += real; this.offT = 0; } else if (!l && p.onGround) { this.offT += real; this.onT = 0; }
    if (!run.view.moving && !p.dead) { if (run.view.away && this.offT > 0.05) { run.view.set(null, 0.9); if (Math.abs(turnTo(p.yaw, this.way)) < 0.9) p.yaw = this.way; } else if (!run.view.away && this.onT > 0.18) run.view.set(this.shot, 0.9); }
    // nobody walks off a road while the view is still turning
    if (run.view.moving && !l && p.onGround) { const x = p.pos.x + p.vel.x * 0.12, z = p.pos.z + p.vel.z * 0.12, Y = Math.floor(p.pos.y - 0.1); if (!run.world.getBlock(Math.floor(x), Y, Math.floor(z)) && !run.world.getBlock(Math.floor(x), Y - 1, Math.floor(z)) && !run.world.getBlock(Math.floor(x), Y + 1, Math.floor(z))) { p.vel.x *= 0.1; p.vel.z *= 0.1; } }
    if (paper && l) {
      const m0 = 1.6;
      if (p.pos.x > BX + l.x0 + m0 && p.pos.x < BX + l.x1 + 1 - m0 && p.pos.z > BZ + l.z0 + m0 && p.pos.z < BZ + l.z1 + 1 - m0) this.safe = { x: p.pos.x, y: l.y, z: p.pos.z, yaw: p.yaw };
      if (this.ink < FULL && (this.drip += real / (this.fights.some((f) => f.state === 'on') ? 2.3 : 1.1)) >= 1) { this.ink++; this.drip = 0; }
    }
    // (nobody is left standing on a road with a dry brush)
    else if (this.ink === 0 && !l && p.onGround && Math.hypot(p.vel.x, p.vel.z) < 0.6 && (this.drip += real / 3.5) >= 1) { this.ink = 1; this.drip = 0; }
    this.rubber(real);
    treasure(run, 't5', run.map.at('treasure:4'), real);
    // the drops: over your head, or below the middle of the view
    if (this.shown !== this.ink) { this.shown = this.ink; this.drops.forEach((d, i) => d.classList.toggle('full', i < this.ink)); }
    const h = run.host.root; this.pot.classList.toggle('show', run.host.playing() && !p.dead);
    this.pot.style.transform = `translate(${(h.clientWidth / 2 + 7).toFixed(0)}px, ${(h.clientHeight * (run.view.away ? 0.4 : 0.6)).toFixed(0)}px)`;
    if (run.view.away) this.draw.glow(p.pos.x, p.pos.y + 0.3, p.pos.z, 2, 0.06, 0.05, 0.04);
    this.draw.end();
  }

  // --- the rest --------------------------------------------------------------------------------------------------------------

  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [(this.safe?.y ?? 60) - 17, 150]; }
  override rescue(): Spot { this.ink = FULL; this.wipe(); return this.safe ?? this.run.map.at('camp:sheet'); }
  dispose(): void { this.heave.stop(); this.wipe(); this.pack.clear(); this.pack.dispose(); this.draw.dispose(); this.pot.remove(); for (const f of this.fights) for (const w of f.walls) w.dispose(this.run.scene); }
}
