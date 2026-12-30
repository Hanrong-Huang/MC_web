// Your own figure, for the views that step back from your eyes.

import * as THREE from 'three';
import { MobModels, type LimbSet } from '../../engine/MobModels';
import { damp, turnTo } from '../../engine/ease';
import { heldMesh } from '../../net/RemotePlayers';
import type { Run } from './Run';

export class Body {
  private root: THREE.Group | null = null;
  private limbs!: LimbSet;
  private held = -1;
  private item: THREE.Object3D | null = null;
  private walk = 0;
  private lean = 0;
  private yaw = 0;
  private air = 0;
  on = false;
  /** size of the figure: it runs after that of the player's body */
  scale = 1;

  constructor(private run: Run) {}

  show(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on && !this.root) {
      const b = new MobModels().player('#a8482f', '#4a3f38', '#3b2616', 11);
      this.root = new THREE.Group();
      this.root.add(b.mesh); this.limbs = b.limbs;
      this.root.rotation.order = 'YXZ';
      this.yaw = this.run.player.yaw;
    }
    if (on) this.run.scene.add(this.root!); else this.root?.removeFromParent();
    this.run.host.renderer.setHeldVisible(!on);
  }

  update(dt: number): void {
    const g = this.root, p = this.run.player;
    if (!this.on || !g) return;
    g.visible = !p.dead && this.run.view.k > 0.12;
    this.yaw += turnTo(this.yaw, p.yaw) * (1 - Math.exp(-16 * dt));
    g.position.set(p.pos.x, p.up > 0 ? p.pos.y : p.pos.y + p.box.h, p.pos.z);
    g.rotation.set(0, this.yaw, p.up > 0 ? 0 : Math.PI);
    this.scale = Math.abs(this.scale - p.size) < 0.002 ? p.size : damp(this.scale, p.size, 16, dt);
    g.scale.setScalar(this.scale);
    const v = Math.hypot(p.vel.x, p.vel.z), amp = p.onGround ? Math.min(0.95, v * 0.2) : 0;
    this.walk += dt * Math.min(v, 9) * 2.2 / this.scale;
    this.air = damp(this.air, p.onGround ? 0 : 1, 12, dt);
    const [l0, l1] = this.limbs.legs, [a0, a1] = this.limbs.arms!, sw = Math.sin(this.walk) * amp;
    l0.rotation.x = sw + this.air * 0.55; l1.rotation.x = -sw - this.air * 0.35;
    a0.rotation.x = -sw * 0.8 - this.air * 0.7;
    // a swing: up and through
    const t = Math.min(1, this.run.host.renderer.swingAge() / 0.26), chop = t < 1 ? Math.sin(Math.sqrt(t) * Math.PI) : 0, dive = this.run.combat.slam ? 1 : 0;
    a1.rotation.x = sw * 0.8 + 0.25 + chop * 1.9 + dive * 1.6;
    a1.rotation.z = chop * 0.35;
    this.lean = damp(this.lean, (p.onGround ? Math.min(0.16, v * 0.025) : 0) + chop * 0.14 + dive * 0.5, 14, dt);
    this.root!.children[0].rotation.x = -this.lean;
    if (this.limbs.head) this.limbs.head.rotation.x = p.pitch * 0.6 + this.lean * 0.6;
    const id = p.heldId();
    if (id !== this.held) {
      this.held = id;
      this.item?.removeFromParent();
      this.item = id ? heldMesh(this.run.host.renderer.sheet, id) : null;
      if (this.item) a1.add(this.item);
    }
  }

  dispose(): void { this.show(false); this.root = null; }
}
