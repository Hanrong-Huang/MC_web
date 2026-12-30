// Buttons from the Slingshot: each flies at somebody, strikes, and jumps on to
// the next one near. A small pool, one draw.

import * as THREE from 'three';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { buttonCanvas } from './Purse';

const N = 16, SPEED = 27, FAR = 8.5;
interface Shot { on: boolean; x: number; y: number; z: number; dx: number; dy: number; dz: number; t: number; left: number; dmg: number; big: number; to: Actor | null; hit: Set<Actor>; spin: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

export class Shots {
  private list: Shot[] = Array.from({ length: N }, () => ({ on: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, t: 0, left: 0, dmg: 0, big: 1, to: null, hit: new Set<Actor>(), spin: 0 }));
  private mesh: THREE.InstancedMesh | null = null;
  private tex: THREE.CanvasTexture | null = null;
  /** for the tests: struck, and the longest way through them */
  readonly log = { shots: 0, hits: 0, best: 0 };
  constructor(private run: Run) {}

  private make(): THREE.InstancedMesh {
    const t = this.tex = new THREE.CanvasTexture(buttonCanvas());
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), new THREE.MeshBasicMaterial({ map: t, fog: false }), N);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, M.makeScale(0, 0, 0));
    m.frustumCulled = false; this.run.scene.add(m);
    return m;
  }

  /** One flies from here along `d` and strikes up to `jumps` + 1 of them. */
  shoot(x: number, y: number, z: number, d: { x: number; y: number; z: number }, jumps: number, dmg: number, big = 1): void {
    const s = this.list.find((q) => !q.on);
    if (!s) return;
    this.mesh ??= this.make();
    Object.assign(s, { on: true, x, y, z, dx: d.x, dy: d.y, dz: d.z, t: 0, left: jumps, dmg, big, spin: 0 }); s.hit.clear();
    s.to = this.next(s, 17, 0.8);
    this.log.shots++;
  }
  /** Who is next: near, not struck yet, more or less ahead, nothing in between. */
  private next(s: Shot, far: number, ahead: number): Actor | null {
    let best: Actor | null = null, score = 1e9;
    for (const a of this.run.actors.list) {
      if (a.dead || s.hit.has(a)) continue;
      const x = a.pos.x - s.x, y = a.my - s.y, z = a.pos.z - s.z, l = Math.hypot(x, y, z) || 1, on = (x * s.dx + y * s.dy + z * s.dz) / l, v = l * (2 - on);
      if (l > far || on < ahead || v > score) continue;
      const w = this.run.world.raycast(s.x, s.y, s.z, x / l, y / l, z / l, l);
      if (w && w.dist < l - a.kind.box.w / 2 - 0.2 && this.run.world.isSolidAt(w.x, w.y, w.z)) continue;
      best = a; score = v;
    }
    return best;
  }

  update(dt: number): void {
    const m = this.mesh, run = this.run;
    if (!m) return;
    let any = false;
    for (let i = 0; i < N; i++) {
      const s = this.list[i];
      if (!s.on) continue;
      any = true; s.t += dt; s.spin += dt * 22;
      if (s.to?.dead) s.to = this.next(s, FAR, -1);
      if (s.to) { const x = s.to.pos.x - s.x, y = s.to.my - s.y, z = s.to.pos.z - s.z, l = Math.hypot(x, y, z) || 1; s.dx = x / l; s.dy = y / l; s.dz = z / l; } else s.dy -= dt * 0.9;
      const step = SPEED * dt;
      s.x += s.dx * step; s.y += s.dy * step; s.z += s.dz * step;
      if (Math.random() < 0.7) particles.add({ kind: P.DOT, x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, life: 0.16, size: 0.16 * s.big, grow: -0.1, r: 1, g: 0.55, b: 0.35, a: 0.6, add: !run.level.paper, lit: LIT.SELF, outT: 0.12 });
      if (s.to && Math.hypot(s.to.pos.x - s.x, s.to.my - s.y, s.to.pos.z - s.z) < 0.35 + s.to.kind.box.w / 2 + step) this.strike(s);
      else if (!s.to && run.world.isSolidAt(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) || s.t > 1.6) s.on = false;
      if (!s.on) { m.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
      m.setMatrixAt(i, M.compose(V.set(s.x, s.y, s.z), Q.setFromEuler(E.set(Math.PI / 2, 0, s.spin, 'ZYX')), S.setScalar(s.big)));
    }
    m.visible = any;
    if (any) m.instanceMatrix.needsUpdate = true;
  }
  private strike(s: Shot): void {
    const run = this.run, a = s.to!, n = s.hit.size, big = s.big > 1;
    s.hit.add(a);
    if (run.actors.hit(a, { dmg: s.dmg, x: a.pos.x - s.dx, z: a.pos.z - s.dz, push: big ? 6 : 3, lift: big ? 5 : 2.5, heavy: big, stop: 0.03, from: 'world' })) { this.log.hits++; this.log.best = Math.max(this.log.best, n + 1); run.combat.chain(); }
    run.sfx('hit', { x: s.x, y: s.y, z: s.z, pitch: Math.min(12, 4 + n * 2), vol: 0.7 });
    for (let i = 0; i < 6; i++) particles.add({ kind: P.SPARK, x: s.x, y: s.y, z: s.z, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 7, life: 0.22, size: 0.09, grow: 0, r: 1, g: 0.7, b: 0.4, add: true, lit: LIT.SELF, drag: 3, outT: 0.1 });
    s.t = 0;
    s.to = s.left-- > 0 ? this.next(s, FAR, -1) : null;
    if (!s.to) s.on = false;
  }
  clear(): void { for (let i = 0; i < N; i++) if (this.list[i].on) { this.list[i].on = false; this.mesh?.setMatrixAt(i, M.makeScale(0, 0, 0)); } }
  dispose(): void { const m = this.mesh; if (!m) return; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); this.tex?.dispose(); }
}
