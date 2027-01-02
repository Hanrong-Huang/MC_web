// Inside the cat: pistons that stamp, a belt that runs against you, wheels
// turning behind, and at the end of each way the one wheel that has to go.

import * as THREE from 'three';
import { share } from '../../engine/ease';
import { P, particles } from '../../engine/gfx/Particles';
import type { Actor, Kind } from '../run/Actors';
import type { Model } from '../../engine/mobs/parts';
import type { Run } from '../run/Run';
import { cogs, tiny } from './foes';
import { tin } from './foeModels';
import { IN } from './mapCat';
import { M, T, type Shape } from './room';
import { thing } from './set';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, o: Shape['o']): Shape => ({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });

/** a wheel with teeth, seen from the side it turns on */
const wheel = (r: number, c: number, teeth: number): Shape[] => {
  const l: Shape[] = [{ form: 'rodz', x0: -r, y0: -r, z0: -0.4, x1: r, y1: r, z1: 0.4, t: T.TIN, o: { c }, n: 18, taper: 1 }, { form: 'rodz', x0: -r * 0.3, y0: -r * 0.3, z0: -0.5, x1: r * 0.3, y1: r * 0.3, z1: 0.6, t: T.TIN, o: { c: 0x3a3640, print: M.PRINT, sign: 11 }, n: 10, taper: 1 }];
  for (let i = 0; i < teeth; i++) { const u = i / teeth * Math.PI * 2, w = Math.PI * r / teeth * 0.52, x = Math.cos(u) * (r + 0.25), y = Math.sin(u) * (r + 0.25); l.push(box(x - 0.45, y - w, -0.35, x + 0.45, y + w, 0.35, T.TIN, { c, rz: u })); }
  return l;
};

const cogModel: Model = (k) => {
  const c = '#d8973a';
  k.bone('root', null, 0, 18, 0).bone('spin', 'root', 0, 18, 0);
  for (let i = 0; i < 3; i++) k.box('spin', 0, 5, 0, 26, 26, 5, tin(c), { f: (f) => { f.p('#8a5a24', 9, 9, 8, 8).glow('#ffd36a', 11, 11, 4, 4); f.p('#a87a2c', 2, 2, f.w - 4, 1).p('#a87a2c', 2, f.h - 3, f.w - 4, 1); }, b: (f) => { f.p('#8a5a24', 9, 9, 8, 8).glow('#ffd36a', 11, 11, 4, 4); } }, { rot: [0, 0, i * Math.PI / 6], key: 'disc', inflate: i * 0.05 });
  for (let i = 0; i < 6; i++) k.box('spin', 0, 1, 0, 6, 34, 4.4, tin('#c4862e'), undefined, { rot: [0, 0, i * Math.PI / 6 + 0.26], key: 'tooth' });
  return { legLen: 1 };
};
/** The wheel to knock out. A bean's blade does nothing to it. */
export const cog: Kind = {
  id: 'cog', hp: 45, box: { w: 1.7, h: 2.3 }, weight: 1, speed: 0, flies: true, model: cogModel, burst: 0xd8973a,
  think() { /* it turns */ },
  guard(_a, dmg, h) { return h.from === 'swing' && tiny() ? dmg * 0.15 : dmg; },
  beaten(a) { cogs(a.pos.x, a.my, a.pos.z, 40, 7); },
  pose(a, dt) { a.n.v = (a.n.v ?? 3) + ((3 + (1 - a.hp / a.maxHp) * 9) - (a.n.v ?? 3)) * share(4, dt); a.joints.spin.rotation.z -= dt * a.n.v; a.joints.root.rotation.x = a.flash * 0.35 * Math.sin(a.age * 60); },
};

interface Piston { mesh: THREE.Mesh; x: number; off: number; every: number; y: number; floor: number; hot: number }
export class Works {
  private wheels: { mesh: THREE.Mesh; v: number }[] = [];
  private pistons: Piston[][] = [];
  private belts: THREE.Mesh[] = [];
  private t = 0;
  /** the way being gone, or -1 */
  at = -1;
  wheel: Actor | null = null;
  hits = 0;

  constructor(private run: Run) {
    const r = run.host.renderer;
    // pistons: x from the beginning of the way, what they stand over, their beat
    const P0: [number, number, number][][] = [[[12, 0, 2.3], [16.5, 0, 2.3], [21, 0, 2.3]], [[11, 0, 1.9], [26, 0, 1.9], [30, 0, 1.9]], [[15, 4, 1.7], [18.4, 4, 1.7], [25, 4, 1.7], [30, 0, 1.6]]];
    P0.forEach((l, n) => {
      this.pistons.push(l.map(([x, f, every], i) => {
        const m = thing(r, [box(-1.1, 0, -3.4, 1.1, 1.6, 3.4, T.TIN, { c: 0xb8bcc2, print: M.PRINT, sign: 10 }), box(-0.5, 1.6, -0.5, 0.5, 12, 0.5, T.TIN, { c: 0x8a8e96 })]);
        run.scene.add(m);
        return { mesh: m, x: IN.x[n] + x, off: i * 0.42, every, y: 6, floor: IN.y + f, hot: 0 };
      }));
      for (let i = 0; i < 4; i++) { const m = thing(r, wheel([2.6, 1.7, 3.2, 2.1][i], [0x8a5a2e, 0x9c7434, 0x6e4a34, 0xa8803c][i], [14, 10, 16, 12][i])); m.position.set(IN.x[n] + 5 + i * 9.5, IN.y + [6, 3.4, 5, 7][i], 1.8); run.scene.add(m); this.wheels.push({ mesh: m, v: [0.7, -1.1, 0.5, -0.9][i] * (1 + n * 0.4) }); }
      const long = [7, 0, 4][n], bx = [24, 0, 27][n];
      if (long) { const m = thing(r, Array.from({ length: Math.ceil(long / 1.4) + 1 }, (_, i) => box(i * 1.4, 0.02, -3, i * 1.4 + 0.5, 0.09, 3, T.PLAIN, { c: 0x2e2a30 }))); m.position.set(IN.x[n] + bx, IN.y, IN.z); m.userData = { x0: IN.x[n] + bx, x1: IN.x[n] + bx + long }; run.scene.add(m); this.belts.push(m); }
    });
    this.show(-1);
  }
  private show(n: number): void {
    this.wheels.forEach((w, i) => { w.mesh.visible = (i >> 2) === n; });
    this.pistons.forEach((l, i) => { for (const p of l) p.mesh.visible = i === n; });
    for (const b of this.belts) b.visible = n >= 0 && b.userData.x0 > IN.x[n] && b.userData.x0 < IN.x[n] + IN.long;
  }
  enter(n: number): void {
    this.at = n; this.t = 0; this.show(n);
    const s = this.run.map.all('cog')[n], q = this.run.party;
    this.wheel = null;
    if (q && !q.leads) return; // (it is one for all of you: whoever leads puts it there)
    this.wheel = this.run.actors.add({ ...cog, hp: 40 + n * 8 }, s.x, s.y + 0.6, s.z, 1, 0);
    if (q) this.wheel.hp = Math.round(this.wheel.hp * (1 + 0.6 * (q.size - 1)));
    this.wheel.maxHp = this.wheel.hp;
  }
  leave(): void { this.at = -1; this.show(-1); this.wheel = null; }

  update(dt: number): void {
    if (this.at < 0 || dt <= 0) return;
    const run = this.run, p = run.player, n = this.at;
    if (run.party) { this.t = run.party.clock; if (!this.wheel) this.wheel = run.actors.list.find((a) => a.kind.id === 'cog' && !a.dead) ?? null; } else this.t += dt;
    if (this.wheel) { this.wheel.vel.x = this.wheel.vel.z = this.wheel.vel.y = 0; const s = run.map.all('cog')[n]; this.wheel.pos.x = s.x; this.wheel.pos.y = s.y + 0.6; }
    for (const w of this.wheels) if (w.mesh.visible) w.mesh.rotation.z += w.v * dt;
    for (const q of this.pistons[n]) {
      // up slowly, a breath, down hard
      const c = ((this.t + q.off) % q.every) / q.every, was = q.y;
      q.y = c < 0.12 ? 5.4 * (1 - (c / 0.12) ** 2) : c < 0.3 ? 0 : c < 0.72 ? 5.4 * ((c - 0.3) / 0.42) : 5.4;
      if (c > 0.86) q.y += Math.sin(this.t * 60) * 0.05;
      q.mesh.position.set(q.x, q.floor + q.y, IN.z);
      if (was > 0.1 && q.y <= 0.1) { run.sfx('slam', { x: q.x, y: q.floor, z: IN.z, vol: 0.45, pitch: 3 }); if (Math.abs(p.pos.x - q.x) < 9) run.shake(0.1, 0.05); for (let i = 0; i < 4; i++) particles.add({ kind: P.PUFF, x: q.x + (i & 1 ? 1.2 : -1.2), y: q.floor + 0.2, z: IN.z, vx: i & 1 ? 2.4 : -2.4, vy: 0.5, vz: 0, life: 0.35, size: 0.16, grow: 0.4, r: 0.7, g: 0.66, b: 0.62, a: 0.4, drag: 3, outT: 0.25 }); }
      const under = Math.abs(p.pos.x - q.x) < 0.95 + p.box.w / 2 - 0.05 && p.pos.y > q.floor - 0.3 && p.pos.y + p.box.h > q.floor + q.y && p.pos.y < q.floor + q.y + 1.6;
      if (!under || p.dead) continue;
      if (q.y < was && run.strike(3, q.x, IN.z, 0)) this.hits++;
      // out from under it, to the side you came from
      const s = p.pos.x < q.x ? -1 : 1;
      p.pos.x = q.x + s * (1.12 + p.box.w / 2); p.vel.x = s * 2;
    }
    for (const b of this.belts) {
      if (!b.visible) continue;
      b.position.x = b.userData.x0 - (this.t * 2.6) % 1.4;
      if (p.onGround && p.pos.y < IN.y + 0.3 && p.pos.x > b.userData.x0 && p.pos.x < b.userData.x1) p.vel.x -= 30 * dt;
    }
  }
  dispose(): void { for (const m of [...this.wheels.map((w) => w.mesh), ...this.pistons.flat().map((q) => q.mesh), ...this.belts]) { this.run.scene.remove(m); m.geometry.dispose(); } }
}
