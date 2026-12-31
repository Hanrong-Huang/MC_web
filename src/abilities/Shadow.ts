// The shadow that shows a move once: somebody made of thin ink, who does what
// you are about to do, on the practice figures, with the key lit at the moment it counts.

import * as THREE from 'three';
import { MobModels, type LimbSet } from '../engine/MobModels';
import { reducedMotion } from '../engine/ease';
import { effects } from '../engine/gfx/Effects';
import { M } from '../engine/gfx/Marks';
import type { World } from '../engine/World';
import { Ribbon, type Step } from './Blade';
import { Bridge } from './Bridge';
import type { AbilitySound } from './sounds';
import type { Straw } from './Straw';

let models: MobModels | null = null;
const INK = new THREE.Color(0.2, 0.21, 0.32), GOLD = new THREE.Color(0.95, 0.74, 0.42), PALE = new THREE.Color(0.3, 0.36, 0.52);
const k01 = (t: number, a: number, b: number): number => Math.max(0, Math.min(1, (t - a) / (b - a)));
const ease = (k: number): number => k * k * (3 - 2 * k);

class Body {
  private root = new THREE.Group();
  private limbs: LimbSet;
  private mats: THREE.MeshLambertMaterial[];
  x = 0; y = 0; z = 0; yaw = 0; up = 1; size = 1; walk = 0; swing = 1; a = 0; lean = 0;
  /** 0..1: paler, so that somebody small still shows before a dark wall */
  lit = 0;
  constructor(private scene: THREE.Scene, private col = INK) {
    const b = (models ??= new MobModels()).player('#8f8fa8', '#6d6d88', '#4a4a66');
    this.limbs = b.limbs; this.mats = b.mats;
    for (const m of b.mats) { m.color.multiply(col); m.emissive.copy(col).multiplyScalar(0.12); m.transparent = true; m.opacity = 0; }
    this.root.rotation.order = 'YXZ'; this.root.add(b.mesh); scene.add(this.root);
  }
  draw(): void {
    const r = this.root, { legs, arms = [] } = this.limbs, s = Math.sin(this.walk) * 0.8, chop = Math.sin(Math.sqrt(Math.min(1, this.swing)) * Math.PI);
    r.position.set(this.x, this.y + (this.up < 0 ? 1.8 * this.size : 0), this.z); r.rotation.set(this.lean, this.yaw, this.up < 0 ? Math.PI : 0); r.scale.setScalar(this.size);
    if (legs[0]) legs[0].rotation.x = s; if (legs[1]) legs[1].rotation.x = -s;
    if (arms[0]) arms[0].rotation.x = -s * 0.8; if (arms[1]) arms[1].rotation.x = s * 0.8 + chop * 1.8;
    for (const m of this.mats) { m.opacity = this.a * (0.86 + 0.14 * this.lit); m.emissive.copy(this.col).multiplyScalar(0.12).lerp(PALE, this.lit); }
    r.visible = this.a > 0.02;
  }
  gone(): void { this.root.removeFromParent(); this.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); }); for (const m of this.mats) m.dispose(); void this.scene; }
}

/** a wall to climb: a spot on the ground right before it, which way it faces, how high it goes */
export interface Wall { x: number; y: number; z: number; nx: number; nz: number; h: number }
export interface Stage { scene: THREE.Scene; world: World; straws: readonly Straw[]; /** the middle of them, on the ground, and the way there from where you stood */ x: number; y: number; z: number; fx: number; fz: number; wall: Wall | null; say(s: AbilitySound, step?: number): void; dust(x: number, y: number, z: number, n: number): void }

/** seconds the whole takes, when the key is pressed, and what happens in between */
const SHOWS: Record<string, { secs: number; keys: [number, number] }> = {
  'flip+rewind': { secs: 4.3, keys: [0.5, 1.45] }, 'brush+rewind': { secs: 4.2, keys: [0.4, 2.85] }, 'brush+flip': { secs: 4.4, keys: [0.5, 1.4] },
  'brush+shrink': { secs: 4.4, keys: [0.5, 1.4] }, 'shrink+flip': { secs: 4.2, keys: [0.4, 1.0] }, 'rewind+shrink': { secs: 5.2, keys: [1.2, 2.1] },
};

export class Show {
  t = 0;
  private me: Body;
  private other: Body | null = null;
  private ink: Bridge | null = null;
  private ribbon: Ribbon | null = null;
  private way: Step[] = [];
  private did = new Set<string>();
  readonly secs: number;
  constructor(private s: Stage, readonly id: string) { this.me = new Body(s.scene); this.secs = SHOWS[id].secs; }

  /** which press is due: 0 none yet, 1, 2; and whether it is being pressed right now */
  get key(): number { const [a, b] = SHOWS[this.id].keys; return this.t < a ? 0 : this.t < b ? 1 : 2; }
  get down(): boolean { return SHOWS[this.id].keys.some((k) => this.t >= k && this.t < k + 0.3); }

  /** a place: along the way to the figures, to the right of it, above the ground */
  private at(a: number, b: number, h = 0): [number, number, number] { const s = this.s; return [s.x + s.fx * a - s.fz * b, s.y + h, s.z + s.fz * a + s.fx * b]; }
  private put(b: Body, a: number, c: number, h = 0): void { [b.x, b.y, b.z] = this.at(a, c, h); }
  private once(name: string, at: number, f: () => void): void { if (this.t >= at && !this.did.has(name)) { this.did.add(name); f(); } }
  private ring(x: number, y: number, z: number, w: number): void { effects.marks?.add({ kind: M.RING, x, y: y + 0.05, z, w, h: w, life: 0.36, grow: 1.25, color: 0xd9cdb2, a: 0.6, grid: 16, flat: true }); }
  private paint(secs: number): void {
    const s = this.s, [x, y, z] = this.at(-4.2, 0, 0.015);
    this.ink = new Bridge(s.scene, x, y, z, Math.atan2(-s.fx, -s.fz), 0, 8, secs); s.say('paint'); this.me.swing = 0;
  }

  /** False once it is over. */
  update(dt: number): boolean {
    this.t += dt * (reducedMotion() ? 0.8 : 1);
    const { t, me, s } = this, fwd = Math.atan2(-s.fx, -s.fz), all = s.straws;
    me.a = Math.min(k01(t, 0, 0.3), 1 - k01(t, this.secs - 0.35, this.secs)); me.yaw = fwd; me.swing = Math.min(1, me.swing + dt / 0.3);
    switch (this.id) {
      case 'flip+rewind': {
        const hits = [1.75, 2.35, 3.0], up = ease(k01(t, 0.55, 1.2)); let h = 5 * up;
        me.up = t > 0.55 && t < 1.45 ? -1 : 1;
        this.once('over', 0.55, () => s.say('over')); this.once('back', 1.5, () => s.say('back'));
        if (t > 1.5) { h = 5; for (let i = 0; i < 3; i++) { const from = i ? hits[i - 1] : 1.57; if (t >= hits[i]) h = 0; else if (t >= from) { const mid = i ? from + 0.34 : from; h = t < mid ? 5 * ease(k01(t, from, mid)) : 5 * (1 - k01(t, mid, hits[i]) ** 2); break; } } }
        this.put(me, -2, 0, h);
        hits.forEach((q, i) => this.once('hit' + i, q, () => { const [x, y, z] = this.at(-2, 0); s.say('slam', i); this.ring(x, y, z, 4 + i * 1.6); for (const d of all) { const dx = d.e.pos.x - x, dz = d.e.pos.z - z, l = Math.hypot(dx, dz) || 1; d.toss(dx / l * 1.4, 4.4 + i, dz / l * 1.4); } }));
        break;
      }
      case 'brush+rewind': {
        const go = k01(t, 0.55, 2.7), u = Math.PI + go * 6.1, R = 3; me.walk = go * 26;
        this.put(me, Math.cos(u) * R, Math.sin(u) * R); const [x, , z] = this.at(Math.cos(u + 0.1) * R, Math.sin(u + 0.1) * R); if (go < 1) me.yaw = Math.atan2(-(x - me.x), -(z - me.z));
        this.ribbon ??= new Ribbon(s.scene); this.once('dip', 0.45, () => { s.say('paint'); me.swing = 0; });
        const last = this.way[this.way.length - 1];
        if (go > 0 && go < 1 && (!last || Math.hypot(last.x - me.x, last.z - me.z) > 0.25)) this.way.unshift({ x: me.x, y: me.y + 0.02, z: me.z });
        if (t < 2.9) this.ribbon.trace(dt, this.way, go > 0);
        this.once('cut', 2.9, () => { s.say('blade'); this.ribbon!.cut(this.way); });
        this.ribbon.update(dt);
        this.once('hit', 3.2, () => { s.say('loop'); const [x0, y0, z0] = this.at(0, 0); effects.marks?.add({ kind: M.WASH, x: x0, y: y0 + 0.06, z: z0, w: R * 1.9, h: R * 1.9, life: 0.7, color: 0x0a0c12, a: 0.6, grid: 16, dry: 0.45, flat: true }); for (const d of all) d.hit(8, x0 - d.e.pos.x || 0.1, z0 - d.e.pos.z); });
        break;
      }
      case 'brush+flip': {
        this.put(me, -4.2, 0); this.once('ink', 0.6, () => this.paint(3.4));
        this.once('lift', 1.5, () => { s.say('lift'); me.swing = 0; for (const d of all) d.float = 4.6 + (d.home.x * 7 % 1); });
        this.once('fall', 2.9, () => { for (const d of all) { d.float = 0; d.e.vel.y = -13; } });
        this.once('hit', 3.2, () => { s.say('slam', 1); for (const d of all) { const p = d.e.pos; effects.marks?.add({ kind: M.WASH, x: p.x, y: s.y + 0.05, z: p.z, w: 1.9, h: 1.9, life: 0.5, color: 0x0a0c12, a: 0.6, grid: 16, dry: 0.4, flat: true }); d.hit(6, 0.1, 0.1); } });
        break;
      }
      case 'brush+shrink': {
        const w = ease(k01(t, 2.1, 2.9)); this.put(me, -4.2 + w * 2.4, 0); me.walk = w * 9; this.once('ink', 0.6, () => this.paint(3.4));
        this.once('small', 1.5, () => { s.say('dwarf'); me.swing = 0; for (const d of all) { d.tiny = true; s.dust(d.e.pos.x, d.e.pos.y + 0.9, d.e.pos.z, 5); } });
        this.once('kick', 2.9, () => { s.say('raise'); all[0]?.toss(s.fx * 6 - s.fz * 2, 6, s.fz * 6 + s.fx * 2); });
        this.once('grow', 3.9, () => { s.say('big'); for (const d of all) d.tiny = false; });
        break;
      }
      case 'shrink+flip': {
        const q = s.wall; if (!q) return false;
        const H = Math.min(3.2, q.h - 0.4), up = k01(t, 1.2, 2.2), fall = k01(t, 2.6, 2.95), to = all[0]?.e.pos ?? { x: q.x + q.nx * 2, y: q.y, z: q.z + q.nz * 2 };
        me.lit = ease(k01(t, 0.45, 0.65)); me.size = 1 - 0.5 * me.lit; this.once('small', 0.45, () => s.say('small')); this.once('grip', 1.05, () => s.say('grip', 1));
        const gap = 0.12, foot = 1 - k01(t, 0.6, 1.0) * 1; me.yaw = Math.atan2(q.nx, q.nz); me.walk = up * 22 + k01(t, 0.6, 1) * 6;
        // (beside the figure, not behind it)
        const b = 1.5 * (1 - fall); me.x = q.x + q.nx * (gap + foot * 1.2) - q.nz * b; me.z = q.z + q.nz * (gap + foot * 1.2) + q.nx * b; me.y = q.y + up * H; me.lean = up > 0 && fall <= 0 ? -1.35 : 0;
        if (fall > 0) { me.x += (to.x - me.x) * fall; me.z += (to.z - me.z) * fall; me.y = q.y + H + Math.sin(fall * Math.PI) * 0.5 + (1.9 - H) * fall; }
        this.once('hit', 2.95, () => { s.say('slam', 1); all[0]?.hit(9, -q.nx || 0.1, -q.nz); this.ring(to.x, to.y + 1.8, to.z, 1.6); });
        break;
      }
      default: { // rewind+shrink
        const go = k01(t, 0.25, 1.1), back = ease(k01(t, 1.3, 1.8)), A = -4.6, B = -1.9; me.walk = go * 12 * (1 - back); this.put(me, A + (B - A) * go * (1 - back), 0.9);
        me.lit = ease(k01(t, 2.15, 2.35)); me.size = 1 - 0.6 * me.lit; this.once('small', 2.15, () => s.say('small'));
        this.once('back', 1.3, () => { s.say('back'); this.other = new Body(s.scene, GOLD); this.put(this.other, B, 0.9); s.dust(this.other.x, this.other.y + 0.9, this.other.z, 10); });
        const o = this.other, d = all[0];
        if (o) { o.a = Math.min(k01(t, 1.3, 1.6), 1 - k01(t, this.secs - 0.4, this.secs)); if (d) o.yaw = Math.atan2(-(d.home.x - o.x), -(d.home.z - o.z)); o.swing = Math.min(1, o.swing + dt / 0.3); for (const [i, q] of [2.7, 3.4, 4.1].entries()) this.once('hit' + i, q, () => { o.swing = 0; s.say('raise'); d?.hit(5, d.e.pos.x - o.x, d.e.pos.z - o.z); }); o.draw(); }
      }
    }
    if (this.ink && !this.ink.update(dt)) { this.ink.dispose(); this.ink = null; }
    me.draw();
    return t < this.secs;
  }
  stop(): void { this.me.gone(); this.other?.gone(); this.ink?.dispose(); this.ribbon?.dispose(); for (const d of this.s.straws) { d.float = 0; d.tiny = false; } }
}
export const shows = (id: string): boolean => id in SHOWS;
