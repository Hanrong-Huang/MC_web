// The creatures of one run together: who may strike next (never more than two
// at once), the ground marks that tell where something is about to land, and
// what is in the air.

import * as THREE from 'three';
import { bake, instantiate, Kit, type Template } from '../../engine/mobs/rig';
import type { Model } from '../../engine/mobs/parts';
import { clamp01, easeOut } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import { m } from '../../i18n';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import { lampModel, slabModel } from './foeModels';

/** where they may be: between the light curtains */
export interface Pen { z0: number; z1: number }

/** A warning on the ground: a ring that fills up until the blow lands. */
class Mark {
  readonly group = new THREE.Group();
  on = false;
  x = 0; y = 0; z = 0; up: 1 | -1 = 1; r = 1;
  t = 0; dur = 1;
  private mats: THREE.MeshBasicMaterial[] = [];
  private fill: THREE.Mesh;
  constructor() {
    const mat = (o: number, c: number): THREE.MeshBasicMaterial => {
      const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
      this.mats.push(m); return m;
    };
    this.group.add(new THREE.Mesh(RING, mat(1, 0xff5a1c)));
    this.group.add(this.fill = new THREE.Mesh(DISC, mat(0.4, 0xff4010)));
    this.group.add(new THREE.Mesh(WALL, mat(1, 0xff6a26)));
    (this.group.children[2] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.vertexColors = true;
    this.group.visible = false;
    this.group.renderOrder = 5;
    for (const c of this.group.children) c.renderOrder = 5;
  }
  /** `own`: the creature itself comes down there (red). Otherwise something it threw: blue, for that goes along when you turn over */
  show(x: number, y: number, z: number, up: 1 | -1, r: number, dur: number, own: boolean): this {
    (own ? [0xff3a14, 0xff2a08, 0xff4a1a] : [0x37b4ff, 0x1c86e8, 0x48bcff]).forEach((c, i) => this.mats[i].color.setHex(c));
    this.on = true; this.t = 0; this.dur = dur; this.up = up; this.r = r;
    this.move(x, y, z);
    return this;
  }
  move(x: number, y: number, z: number): void { this.x = x; this.y = y; this.z = z; }
  update(dt: number): void {
    if (!this.on) { if (this.group.visible) this.group.visible = false; return; }
    this.t += dt;
    const k = clamp01(this.t / this.dur), i = easeOut(this.t / 0.12), g = this.group;
    g.visible = true;
    g.position.set(this.x, this.y + 0.04 * this.up, this.z);
    g.scale.set(this.r * i, this.up, this.r * i);
    this.fill.scale.set(k, 1, k);
    const beat = 0.75 + 0.25 * Math.sin(this.t * (10 + 14 * k));
    this.mats[0].opacity = beat * i; this.mats[1].opacity = 0.2 + 0.3 * k; this.mats[2].opacity = (0.35 + 0.45 * k) * i;
  }
  dispose(): void { for (const m of this.mats) m.dispose(); }
}
const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.rotateX(-Math.PI / 2); g.userData.shared = true; return g; };
const RING = flat(new THREE.RingGeometry(0.93, 1, 40)), DISC = flat(new THREE.CircleGeometry(1, 32));
// a low wall of light round it, so it shows from the inside without looking down
const WALL = ((): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(1, 1, 0.85, 40, 1, true), n = g.attributes.position.count, c = new Float32Array(n * 3);
  g.translate(0, 0.425, 0);
  for (let i = 0; i < n; i++) c.fill(g.attributes.position.getY(i) > 0.4 ? 0 : 0.8, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.userData.shared = true;
  return g;
})();

/** Something thrown: it goes from one place to another in a set time. */
interface Shot { on: boolean; group: THREE.Group; mark: Mark; t: number; dur: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; from: number; up: 1 | -1; r: number; dmg: number; heavy: boolean; /** on its way back to whoever threw it */ by: Actor | null; home: boolean }
/** A ring running outward along the ground. */
interface Wave { on: boolean; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; x: number; y: number; z: number; up: 1 | -1; r: number; max: number; dmg: number; hit: boolean }

const baked = new Map<Model, Template>();
function thing(m: Model): { group: THREE.Group; mats: THREE.Material[] } {
  let t = baked.get(m);
  if (!t) { const k = new Kit(); m(k, 0); baked.set(m, t = bake(k)); }
  return instantiate(t);
}

export class Pack {
  pen: Pen = { z0: -1e9, z1: 1e9 };
  /** seconds until somebody may start the next attack */
  gap = 0;
  /** seconds until the next lantern may fly: one at a time is enough to watch */
  quiet = 0;
  /** the house called for help */
  calls = 0;
  /** blows announced, thrown and landed (for tests) */
  seen = { warned: 0, hits: 0 };
  private marks: Mark[] = [];
  private shots: Shot[] = [];
  private waves: Wave[] = [];
  private mats: THREE.Material[] = [];

  constructor(readonly run: Run) {
    for (let i = 0; i < 5; i++) { const m = new Mark(); this.marks.push(m); run.scene.add(m.group); }
    for (let i = 0; i < 4; i++) {
      const b = thing(i < 3 ? lampModel : slabModel);
      b.group.visible = false; this.mats.push(...b.mats); run.scene.add(b.group);
      this.shots.push({ on: false, group: b.group, mark: this.marks[0], t: 0, dur: 1, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, from: 1, up: 1, r: 1, dmg: 0, heavy: i === 3, by: null, home: false });
    }
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), mesh = new THREE.Mesh(WALL, mat);
      mat.vertexColors = true; mesh.visible = false; mesh.renderOrder = 5; this.mats.push(mat); run.scene.add(mesh);
      this.waves.push({ on: false, mesh, x: 0, y: 0, z: 0, up: 1, r: 0, max: 1, dmg: 0, hit: false });
    }
  }

  // --- turns ----------------------------------------------------------------------------

  /** How many are at it right now. */
  busy(): number { let n = 0; for (const a of this.run.actors.list) if (!a.dead && a.n.tok > 0) n++; return n; }

  /** May this one strike now? Those the player can see go first; from behind
   *  only after a wait, and never two in the same breath. */
  ask(a: Actor, dt: number): boolean {
    const run = this.run, p = run.player;
    if (a.rest > 0 || this.gap > 0 || p.dead || run.flip.since < 0.9 || run.t < 1.2) return false;
    const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
    if (-(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / l < 0.45 && (a.n.lurk = (a.n.lurk ?? 0) + dt) < 1.1) return false;
    if (this.busy() >= 2) return false;
    a.n.lurk = 0; a.n.tok = 1;
    this.gap = 0.42;
    return true;
  }
  /** It is done (or was stopped); it rests this long. */
  free(a: Actor, rest: number): void { a.n.tok = 0; a.rest = Math.max(a.rest, rest); this.run.blows.off('blow', a); }

  /** What goes before every blow, `secs` ahead: the sound, and the sign over whoever it is (at the edge of the picture while they are behind you). */
  warn(a: Actor, secs: number, pitch = 0, id = 'blow'): void { this.seen.warned++; this.run.blows.warn(id, { from: a, secs, hint: id === 'lamp' ? m('Press {key} just before the lantern hits you: it flies back at whoever threw it', { key: RiftUI.press(m('the arrows button')) }) : undefined }); this.run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch }); }

  // --- marks, shots, waves ------------------------------------------------------------------

  mark(x: number, y: number, z: number, up: 1 | -1, r: number, dur: number, own = false): Mark | null {
    const m = this.marks.find((o) => !o.on);
    return m ? m.show(x, y, z, up, r, dur, own) : null;
  }
  unmark(m: Mark | null): void { if (m) m.on = false; }

  /** Where the player stands (or will come down): the ground below the feet. */
  ground(out: THREE.Vector3): THREE.Vector3 {
    const p = this.run.player, up = p.up, w = this.run.world;
    let y = up > 0 ? p.pos.y : p.pos.y + 1.8;
    const cx = Math.floor(p.pos.x), cz = Math.floor(p.pos.z);
    for (let i = 0; i < 22; i++) {
      const c = up > 0 ? Math.floor(y - 0.05) - i : Math.ceil(y + 0.05) - 1 + i;
      if (w.isSolidAt(cx, c, cz)) { y = up > 0 ? c + 1 : c; break; }
    }
    return out.set(p.pos.x, y, p.pos.z);
  }

  /** Throw something at a marked place. */
  toss(a: Actor, x: number, y: number, z: number, mark: Mark, dur: number, dmg: number, heavy: boolean): void {
    const s = this.shots.find((o) => !o.on && o.heavy === heavy);
    if (!s) { this.unmark(mark); return; }
    s.on = true; s.t = 0; s.dur = dur; s.mark = mark; s.by = a; s.home = false; s.dmg = dmg; s.r = mark.r; s.up = mark.up; s.from = a.up;
    s.x = x; s.y = y; s.z = z; s.tx = mark.x; s.ty = mark.y; s.tz = mark.z;
    s.group.visible = true;
    this.run.sfx('swish', { x, y, z });
  }

  /** You turned over: what flies near you turns with you, home to whoever threw it. How many. */
  turned(x: number, y: number, z: number, r: number): number {
    let n = 0;
    for (const s of this.shots) {
      const g = s.group.position;
      if (!s.on || s.home || (Math.hypot(g.x - x, g.y - y, g.z - z) > r && !(s.t > s.dur * 0.45 && Math.hypot(s.tx - x, s.tz - z) < r))) continue;
      const b = s.by, on = b && !b.dead;
      s.home = true; s.x = g.x; s.y = g.y; s.z = g.z; s.tx = on ? b.pos.x : s.x; s.tz = on ? b.pos.z : s.z; s.ty = on ? b.soles : s.from > 0 ? 48 : 66;
      s.up = s.from as 1 | -1; s.t = 0; s.dur = 0.62; s.mark.show(s.tx, s.ty, s.tz, s.up, 2.6, 0.62, false); n++;
      this.run.sfx('swish', { x: s.x, y: s.y, z: s.z, pitch: 6 });
    }
    return n;
  }

  wave(x: number, y: number, z: number, up: 1 | -1, max: number, dmg: number): void {
    const w = this.waves.find((o) => !o.on) ?? this.waves[0];
    w.on = true; w.hit = !dmg; w.x = x; w.y = y; w.z = z; w.up = up; w.r = 1.5; w.max = max; w.dmg = dmg;
  }

  /** Is the player within `r` of a place on a face, no higher than `high` over it? */
  caught(x: number, y: number, z: number, up: number, r: number, high: number): boolean {
    const p = this.run.player, d = Math.hypot(p.pos.x - x, p.pos.z - z), feet = p.up > 0 ? p.pos.y : p.pos.y + 1.8, h = (feet - y) * up;
    return p.up === up ? d < r && h > -1.2 && h < high : d < r && h > -1 && h < high + 1.8;
  }
  strike(dmg: number, x: number, z: number, push: number, blow = ''): boolean {
    const hurt = this.run.strike(dmg, x, z, push, undefined, blow);
    if (hurt) this.seen.hits++;
    return hurt;
  }

  private burst(s: Shot): void {
    const { tx: x, ty: y, tz: z, up } = s;
    s.on = false; s.group.visible = false; this.unmark(s.mark);
    this.run.sfx('beaten', { x, y, z, vol: 0.7 });
    if (s.home) {
      for (const a of this.run.actors.list) if (!a.dead && a.up === up && a.kind.hp < 9000 && Math.hypot(a.pos.x - x, a.pos.z - z) < 2.7 + a.kind.box.w / 2) { if (a === s.by && s.heavy) a.n.crack = (a.n.crack ?? 0) + 1; this.run.actors.hit(a, { dmg: s.heavy ? 40 : 20, x, z, push: 6, lift: 7, heavy: true, breaks: true, stop: 0.08, from: 'world' }); }
    } else if (this.caught(x, y, z, up, s.r + 0.2, 1.5)) this.strike(s.dmg, x, z, s.heavy ? 9 : 6, s.heavy ? 'slab' : 'lamp');
    for (let i = 0, n = particles.amount(s.heavy ? 34 : 24); i < n; i++) {
      const u = i / n * 6.28, v = (0.4 + Math.random() * 0.8) * s.r * 2.2, h = 1 + Math.random() * 4;
      if (s.heavy && i % 2) particles.add({ kind: P.PIXEL, x, y: y + 0.3 * up, z, vx: Math.cos(u) * v, vy: h * up, vz: Math.sin(u) * v, life: 0.5 + Math.random() * 0.4, size: 0.2, grow: 0.06, r: 0.07, g: 0.09, b: 0.14, grav: 14 * up, drag: 0.8, outT: 0.2 });
      else particles.add({ kind: P.DOT, x, y: y + 0.2 * up, z, vx: Math.cos(u) * v, vy: h * 0.5 * up, vz: Math.sin(u) * v, life: 0.3 + Math.random() * 0.4, size: 0.55, grow: 0.1, r: 1, g: 0.42, b: 0.1, a: 0.8, add: true, lit: LIT.SELF, drag: 3, outT: 0.25 });
    }
    if (s.heavy) this.run.shake(0.25, 0.14);
  }

  update(dt: number): void {
    this.gap = Math.max(0, this.gap - dt); this.quiet = Math.max(0, this.quiet - dt);
    for (const m of this.marks) m.update(dt);
    for (const s of this.shots) {
      if (!s.on) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.dur), g = s.group.position;
      if (s.home) { const e = k * k * (3 - 2 * k); g.set(s.x + (s.tx - s.x) * k, s.y + (s.ty - s.y) * e, s.z + (s.tz - s.z) * k); } else if (s.from === s.up) {
        // over the same street: an ordinary throw
        g.set(s.x + (s.tx - s.x) * k, s.y + (s.ty - s.y) * k + 4 * k * (1 - k) * 3.6 * s.up, s.z + (s.tz - s.z) * k);
      } else {
        // across: slows toward the middle, where it changes its mind about which way is down
        const e = k < 0.4 ? 0.36 * easeOut(k / 0.4) : 0.36 + 0.64 * ((k - 0.4) / 0.6) ** 2;
        g.set(s.x + (s.tx - s.x) * k, s.y + (s.ty - s.y) * e, s.z + (s.tz - s.z) * k);
      }
      s.group.rotation.set(s.t * 5, s.t * 3, 0);
      if (particles.room(0.7) && Math.random() < dt * 40) particles.ember(g.x, g.y, g.z, 0.3);
      if (k >= 1) this.burst(s);
    }
    for (const w of this.waves) {
      if (w.mesh.visible !== w.on) w.mesh.visible = w.on;
      if (!w.on) continue;
      w.r += dt * 9;
      w.mesh.position.set(w.x, w.y + 0.03 * w.up, w.z);
      w.mesh.scale.set(w.r, 0.75 * w.up, w.r);
      w.mesh.material.opacity = clamp01((w.max - w.r) / 2);
      if (!w.hit) {
        const p = this.run.player, d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z);
        if (Math.abs(d - w.r) < 0.55 && this.caught(w.x, w.y, w.z, w.up, w.max, 0.55)) { w.hit = true; this.strike(w.dmg, w.x, w.z, 4); }
      }
      if (w.r >= w.max) w.on = false;
    }
  }

  /** Nothing in the air, nothing on the ground. */
  clear(): void {
    this.calls = 0; this.gap = this.quiet = 0;
    for (const m of this.marks) { m.on = false; m.group.visible = false; }
    for (const s of this.shots) { s.on = false; s.group.visible = false; }
    for (const w of this.waves) { w.on = false; w.mesh.visible = false; }
  }
  dispose(): void {
    for (const m of this.marks) { this.run.scene.remove(m.group); m.dispose(); }
    for (const s of this.shots) this.run.scene.remove(s.group);
    for (const w of this.waves) this.run.scene.remove(w.mesh);
    for (const m of this.mats) m.dispose();
  }
}
export type { Mark };
