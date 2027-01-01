// A picked-up item doesn't just vanish: it hops up in a small arc, shrinks and
// lands in the player's hands with a glint.

import * as THREE from 'three';
import { particles } from './Particles';

const TIME = 0.24;
interface Flight { mesh: THREE.Object3D; from: THREE.Vector3; t: number; to: { x: number; y: number; z: number } }

class Pickups {
  private live: Flight[] = [];
  private scene: THREE.Scene | null = null;

  attach(scene: THREE.Scene): void { this.scene = scene; this.live.length = 0; }

  /** `mesh` is about to leave the scene; `to` is the (moving) player position. */
  take(mesh: THREE.Object3D, to: { x: number; y: number; z: number }): void {
    if (!this.scene || this.live.length > 24 || !mesh.visible) return;
    const m = mesh.clone(true);
    this.scene.add(m);
    this.live.push({ mesh: m, from: m.position.clone(), t: 0, to });
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const f = this.live[i];
      f.t += dt / TIME;
      const k = Math.min(1, f.t), e = k * k * (3 - 2 * k);
      const ty = f.to.y + 1.05;
      f.mesh.position.set(
        f.from.x + (f.to.x - f.from.x) * e,
        f.from.y + (ty - f.from.y) * e + Math.sin(k * Math.PI) * 0.32,
        f.from.z + (f.to.z - f.from.z) * e,
      );
      f.mesh.rotation.y += dt * 9;
      f.mesh.scale.setScalar(1 - 0.65 * e);
      if (k < 1) continue;
      particles.glint(f.mesh.position.x, f.mesh.position.y, f.mesh.position.z);
      this.scene!.remove(f.mesh);
      // (the entity already freed the geometry; drawing it here brought it back)
      f.mesh.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); });
      this.live.splice(i, 1);
    }
  }
}

export const pickups = new Pickups();
