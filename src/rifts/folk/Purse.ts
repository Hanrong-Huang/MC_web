// Buttons: what passes for money in the rifts. Whoever is beaten drops some;
// they hop out, lie for a moment and fly to you. A small pool, one draw. How
// many you have is kept with the rifts (Rifts.purse), not in the bag.

import * as THREE from 'three';
import { el } from '../../ui/dom';
import type { Run } from '../run/Run';
import { button } from './sprites';

const N = 60, G = 22;
const HUES = [0xffffff, 0x8fd3ff, 0xffe08a, 0xa8f0a0, 0xf6b0ff].map((c) => new THREE.Color(c));
interface Coin { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; up: number; spin: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

export function buttonCanvas(size = 16): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  button(c.getContext('2d')!);
  c.style.width = c.style.height = `${size}px`;
  c.className = 'folk-button';
  return c;
}

export class Purse {
  private list: Coin[] = Array.from({ length: N }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, up: 1, spin: 0 }));
  private mesh: THREE.InstancedMesh;
  private tex: THREE.CanvasTexture;
  private box: HTMLElement;
  private num: HTMLElement;
  private shown = -1;
  private stay = 0;

  constructor(private run: Run) {
    this.tex = new THREE.CanvasTexture(buttonCanvas());
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), new THREE.MeshBasicMaterial({ map: this.tex, fog: false }), N);
    for (let i = 0; i < N; i++) { this.mesh.setColorAt(i, HUES[i % HUES.length]); this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); }
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    run.scene.add(this.mesh);
    this.box = el('div', 'folk-purse', run.host.root);
    this.box.append(buttonCanvas(18));
    this.num = el('b', '', this.box);
  }

  get n(): number { return this.run.rifts.purse; }
  add(n: number): void { this.run.rifts.purse = Math.max(0, Math.min(9999, this.run.rifts.purse + n)); this.stay = 3; }

  /** `n` buttons hop out of a place. With no room left they are simply yours. */
  spill(x: number, y: number, z: number, n: number, up = 1): void {
    const flat = this.run.view.away && this.run.view.shot?.kind === 'side';
    for (let i = 0; i < n; i++) {
      const c = this.list.find((o) => !o.on);
      if (!c) { this.add(n - i); return; }
      const u = Math.random() * 6.28, s = 1.5 + Math.random() * 2.5;
      Object.assign(c, { on: true, x, y, z, vx: Math.cos(u) * s, vy: (4.5 + Math.random() * 3) * up, vz: flat ? 0 : Math.sin(u) * s, t: -Math.random() * 0.12, up, spin: Math.random() * 6 });
    }
  }

  update(dt: number): void {
    const p = this.run.player, w = this.run.world, tx = p.pos.x, ty = p.pos.y + p.box.h * 0.55, tz = p.pos.z;
    let any = false;
    for (let i = 0; i < N; i++) {
      const c = this.list[i];
      if (!c.on) continue;
      any = true; c.t += dt;
      const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z, d = Math.hypot(dx, dy, dz) || 1;
      if (c.t > 0.55 && !p.dead) {
        const v = Math.min(26, 6 + (c.t - 0.55) * 26), k = 1 - Math.exp(-14 * dt);
        c.vx += (dx / d * v - c.vx) * k; c.vy += (dy / d * v - c.vy) * k; c.vz += (dz / d * v - c.vz) * k;
        if (d < 0.7 || c.t > 5) { c.on = false; this.add(1); this.run.host.audio.play('pop'); this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
      } else {
        c.vy -= G * c.up * dt;
        if (c.vy * c.up < 0 && w.isSolidAt(Math.floor(c.x), Math.floor(c.y - 0.2 * c.up), Math.floor(c.z))) { c.vy *= -0.4; c.vx *= 0.6; c.vz *= 0.6; }
      }
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.spin += dt * 7;
      this.mesh.setMatrixAt(i, M.compose(V.set(c.x, c.y, c.z), Q.setFromEuler(E.set(Math.PI / 2, 0, c.spin, 'ZYX')), S.setScalar(1)));
    }
    if (any || this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = any;
    this.stay -= dt;
    if (this.shown !== this.n) { this.shown = this.n; this.num.textContent = String(this.n); this.box.classList.remove('kick'); void this.box.offsetWidth; this.box.classList.add('kick'); }
    this.box.classList.toggle('show', this.stay > 0);
  }
  /** Keep the count in sight (at somebody's wares). */
  hold(seconds: number): void { this.stay = Math.max(this.stay, seconds); }
  clear(): void { for (const c of this.list) if (c.on) { c.on = false; this.add(1); } }

  dispose(): void { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.tex.dispose(); this.box.remove(); }
}
