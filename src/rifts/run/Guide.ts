// Where to go now. One short line that is always there, a mark on the place
// itself (at the edge of the picture while it is out of sight), and a run of
// small lights over the ground for whoever has not come any nearer for a while
// or asks for it with the key for tips. What to say comes from the level
// (Level.goal); without one it is the next camp.

import { Vector3 } from 'three';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { hudStack } from '../../ui/hudStack';
import type { Goal } from './Level';
import type { Run } from './Run';

/** no nearer for this long: the lights come by themselves */
const STUCK = 20;
/** the lights run this far ahead, at this speed, for this long */
const AHEAD = 24, SPEED = 15, SHOW = 7;
/** a goal is large when it is new, for this long */
const FRESH = 5;
/** steps the search for a way may take */
const STEPS = 5200;

type V3 = { x: number; y: number; z: number };

export class Guide {
  private line: HTMLElement;
  private words: HTMLElement;
  private mark: HTMLElement;
  private far: HTMLElement;
  private goal: Goal | null = null;
  private look = 0;
  private fresh = 0;
  /** nearest the player has come to this goal, and how long ago that was */
  private best = Infinity; private still = 0;
  private way: V3[] | null = null;
  private lead = 0; private head = 0; private cost: number[] = [];
  private v = new Vector3();
  private fight = false;

  constructor(private run: Run, box: HTMLElement) {
    this.line = el('div', 'rift-goal hidden', hudStack(run.host.root, 'side'));
    this.line.setAttribute('role', 'status');
    el('i', '', this.line);
    this.words = el('span', '', this.line);
    this.mark = el('div', 'rift-way', box);
    el('i', '', this.mark);
    this.far = el('b', '', this.mark);
  }

  /** After a fall, a camp, or coming back in: say it again. */
  again(): void { this.fresh = FRESH; this.best = Infinity; this.still = 0; this.kick(); }
  private kick(): void { this.line.classList.remove('fresh'); void this.line.offsetWidth; this.line.classList.add('fresh'); }

  /** Lights over the ground to where it goes on. */
  show(): boolean {
    const g = this.goal;
    if (!g?.at) return false;
    this.way = g.straight ? null : this.path(g.at);
    if (!this.way) { const p = this.run.player.pos; this.way = [{ x: p.x, y: p.y, z: p.z }, g.at]; }
    this.cost = [0];
    for (let i = 1; i < this.way.length; i++) { const a = this.way[i - 1], b = this.way[i]; this.cost.push(this.cost[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); }
    this.lead = SHOW; this.head = 0; this.fresh = Math.max(this.fresh, 3);
    return true;
  }

  update(dt: number, playing: boolean): void {
    const run = this.run, p = run.player;
    this.line.style.visibility = playing ? '' : 'hidden';
    if (!playing) { this.mark.classList.remove('show'); return; }
    if ((this.look -= dt) <= 0) { this.look = 0.2; this.ask(); }
    if (this.fresh > 0 && (this.fresh -= dt) <= 0) this.line.classList.remove('fresh');
    const g = this.goal, at = g?.at;
    if (!at || p.dead) { this.mark.classList.remove('show'); this.lead = 0; return; }
    const d = g.left ?? Math.hypot(at.x - p.pos.x, at.y - p.pos.y, at.z - p.pos.z);
    if (this.fight || d < this.best - 2) { this.best = Math.min(this.best, d); this.still = 0; } else this.still += dt;
    if (this.still > STUCK) { this.still = STUCK - SHOW - 2; this.show(); }
    if (this.lead > 0) { this.lead -= dt; this.lights(dt); }
    this.point(at, d);
  }

  private ask(): void {
    const run = this.run, g = run.home ? null : run.level.goal(), was = this.goal;
    this.fight = false;
    const q = run.player.pos;
    for (const a of run.actors.list) if (a.awake && !a.dead && Math.abs(a.pos.x - q.x) + Math.abs(a.pos.z - q.z) < 26) { this.fight = true; break; }
    this.goal = g;
    this.line.classList.toggle('hidden', !g);
    if (g && g.id !== was?.id) { put(this.words, g.text); this.fresh = FRESH; this.best = Infinity; this.still = 0; this.lead = 0; this.kick(); }
  }

  /** The mark on the place, or at the edge on the side it lies. */
  private point(at: V3, d: number): void {
    const run = this.run, root = run.host.root, on = (!this.fight || !!this.goal!.foe) && d > 3.5 && !run.view.moving;
    this.mark.classList.toggle('show', on);
    if (!on) return;
    const w = root.clientWidth, h = root.clientHeight, cam = run.host.renderer.camera, v = this.v.set(at.x, at.y + 1.3 * run.player.up, at.z);
    v.applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > -0.1;
    if (behind) v.z = -0.1;
    v.applyMatrix4(cam.projectionMatrix);
    let x = v.x, y = v.y;
    if (behind) { const l = Math.max(Math.abs(x), 1e-3); x = x / l * 9; y = Math.max(-3, Math.min(3, y)); }
    // (clear of what stands along the top and bottom)
    const mx = 1 - 72 / w, my = 1 - 190 / h, k = Math.max(Math.abs(x) / mx, Math.abs(y) / Math.max(0.3, my)), out = k > 1;
    if (out) { x /= k; y /= k; }
    this.mark.classList.toggle('out', out);
    this.mark.style.transform = `translate(${((x + 1) / 2 * w).toFixed(1)}px, ${((1 - y) / 2 * h).toFixed(1)}px)`;
    this.mark.style.setProperty('--turn', `${out ? (Math.atan2(x * w, y * h) * 57.3).toFixed(0) : 0}deg`);
    const t = String(Math.round(this.goal!.left ?? d));
    if (this.far.textContent !== t) this.far.textContent = t;
  }

  private lights(dt: number): void {
    const run = this.run, way = this.way!, len = Math.min(AHEAD, this.cost[this.cost.length - 1]), p = this.run.player;
    const n0 = this.head;
    this.head += SPEED * dt;
    for (let s = Math.ceil(n0 / 0.4) * 0.4; s < Math.min(this.head, len); s += 0.4) {
      let i = 1;
      while (i < way.length - 1 && this.cost[i] < s) i++;
      const a = way[i - 1], b = way[i], k = (s - this.cost[i - 1]) / Math.max(1e-3, this.cost[i] - this.cost[i - 1]);
      if (s < 1.2) continue;
      const paper = run.level.paper;
      particles.add({ kind: paper ? P.INK : Math.random() < 0.3 ? P.SPARK : P.DOT, x: a.x + (b.x - a.x) * k + (Math.random() - 0.5) * 0.16, y: a.y + (b.y - a.y) * k + p.up * (0.42 + Math.random() * 0.14), z: a.z + (b.z - a.z) * k + (Math.random() - 0.5) * 0.16, vx: 0, vy: 0.1 * p.up, vz: 0, life: 1.5, size: (paper ? 0.13 : p.size < 1 ? 0.11 : 0.2) * (1 + run.view.k * (run.view.dist ?? 0) * 0.055), grow: 0.02, ...(paper ? { r: 0.45, g: 0.05, b: 0.02 } : { r: 1, g: 0.78, b: 0.32, add: true }), a: 0.95, lit: LIT.SELF, inT: 0.08, outT: 0.7 });
    }
    if (this.head > len + 12) { this.head = 0; if (this.lead > 1) { const l = this.lead; this.show(); this.lead = l; } }
  }

  /** The way on foot over the blocks; as near as it gets when the rest is a leap or a ride. */
  private path(to: V3): V3[] | null {
    const p = this.run.player, w = this.run.world;
    if (p.up < 0) return null;
    const tall = this.run.level.tight ? 1 : 2;
    const free = (x: number, y: number, z: number, h = tall): boolean => { for (let i = 0; i < h; i++) if (w.isSolidAt(x, y + i, z)) return false; return true; };
    const x0 = Math.floor(p.pos.x), z0 = Math.floor(p.pos.z);
    let y0 = Math.floor(p.pos.y + 0.55);
    for (let i = 0; i < 6 && !w.isSolidAt(x0, y0 - 1, z0); i++) y0--;
    interface N { x: number; y: number; z: number; g: number; f: number; from: N | null }
    const heap: N[] = [], seen = new Map<number, number>(), key = (x: number, y: number, z: number): number => ((x + 2048) * 4096 + (z + 2048)) * 256 + y;
    const push = (n: N): void => { let i = heap.push(n) - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j].f <= n.f) break; heap[i] = heap[j]; i = j; } heap[i] = n; };
    const pop = (): N => { const top = heap[0], n = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= n.f) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    const h = (x: number, y: number, z: number): number => Math.hypot(x + 0.5 - to.x, (y - to.y) * 0.7, z + 0.5 - to.z);
    let near: N = { x: x0, y: y0, z: z0, g: 0, f: h(x0, y0, z0), from: null }, dn = near.f;
    push(near); seen.set(key(x0, y0, z0), 0);
    for (let n = 0; n < STEPS && heap.length; n++) {
      const c = pop(), d = h(c.x, c.y, c.z);
      if (d < dn) { dn = d; near = c; }
      if (d < 1.3) break;
      for (let q = 0; q < 8; q++) {
        const dx = q < 4 ? [1, -1, 0, 0][q] : [1, 1, -1, -1][q - 4], dz = q < 4 ? [0, 0, 1, -1][q] : [1, -1, 1, -1][q - 4], x = c.x + dx, z = c.z + dz;
        let y = c.y;
        if (q > 3 && !(free(c.x + dx, y, c.z) && free(c.x, y, c.z + dz))) continue;
        if (!free(x, y, z)) { if (q > 3 || !free(x, y + 1, z) || !free(c.x, y + 1, c.z)) continue; y++; } else { let i = 0; while (i < 5 && !w.isSolidAt(x, y - 1, z)) { y--; i++; } if (i === 5 || (i && q > 3)) continue; }
        const g = c.g + (q > 3 ? 1.41 : 1) + (y !== c.y ? 0.8 : 0), k = key(x, y, z), old = seen.get(k);
        if (old !== undefined && old <= g) continue;
        seen.set(k, g);
        push({ x, y, z, g, f: g + h(x, y, z), from: c });
      }
    }
    if (!near.from) return null;
    const out: V3[] = [];
    for (let c: N | null = near; c; c = c.from) out.push({ x: c.x + 0.5, y: c.y, z: c.z + 0.5 });
    out.reverse(); out[0] = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    // (corners rounded, and the last leap in one go)
    for (let r = 0; r < 2; r++) for (let i = 1; i < out.length - 1; i++) { const a = out[i - 1], b = out[i + 1]; if (Math.abs(a.y - b.y) < 0.5) { out[i].x = (a.x + b.x + 2 * out[i].x) / 4; out[i].z = (a.z + b.z + 2 * out[i].z) / 4; } }
    if (dn > 1.3) out.push({ ...to });
    return out;
  }

  /** What the line says now (tests). */
  get now(): Goal | null { return this.goal; }
  get leading(): boolean { return this.lead > 0; }

  dispose(): void { this.line.remove(); this.mark.remove(); }
}

/** Where to when the run is won. */
export const OUT: Msg = m('It\'s over. Walk into the light to go home');
