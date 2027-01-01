// Your own figure, for the views that step back from your eyes.

import * as THREE from 'three';
import { MobModels, type LimbSet } from '../../engine/MobModels';
import { clamp01, damp, easeOut, reducedMotion, turnTo } from '../../engine/ease';
import { wornBits } from '../../engine/Rattan';
import { Woven, type Bones } from '../../engine/Woven';
import { heldMesh } from '../../net/RemotePlayers';
import type { Run } from './Run';

/** how long each of the three swings is seen */
const SWING = [0.27, 0.27, 0.4];

export class Body {
  private root: THREE.Group | null = null;
  private limbs!: LimbSet;
  private woven!: Woven;
  private held = -1;
  private item: THREE.Object3D | null = null;
  private walk = 0;
  private lean = 0;
  private yaw = 0;
  private air = 0;
  on = false;
  /** somebody else stands in for it (the giant) */
  hidden = false;
  /** size of the figure: it runs after that of the player's body */
  scale = 1;

  constructor(private run: Run) {}

  show(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on && !this.root) {
      const b = new MobModels().player('#a8482f', '#4a3f38', '#3b2616', 11);
      this.root = new THREE.Group();
      this.root.add(b.mesh); this.limbs = b.limbs; this.woven = new Woven(b.limbs as unknown as Bones);
      this.root.rotation.order = 'YXZ';
      this.yaw = this.run.player.yaw;
    }
    if (on) this.run.scene.add(this.root!); else this.root?.removeFromParent();
    this.run.host.renderer.setHeldVisible(!on);
  }

  update(dt: number): void {
    const g = this.root, p = this.run.player;
    if (!this.on || !g) return;
    g.visible = !p.dead && !this.hidden && this.run.view.k > 0.12;
    this.yaw += turnTo(this.yaw, p.yaw) * (1 - Math.exp(-16 * dt));
    g.position.set(p.pos.x, p.up > 0 ? p.pos.y : p.pos.y + p.box.h, p.pos.z);
    g.rotation.set(0, this.yaw, p.up > 0 ? 0 : Math.PI);
    this.scale = Math.abs(this.scale - p.size) < 0.002 ? p.size : damp(this.scale, p.size, 16, dt);
    g.scale.setScalar(this.scale);
    const v = Math.hypot(p.vel.x, p.vel.z), amp = p.onGround ? Math.min(0.72, v * 0.16) : 0;
    // (long steps rather than quick ones: legs that whir leave a ghost of themselves)
    this.walk += dt * Math.min(v, 9) * 1.45 / this.scale;
    this.air = damp(this.air, p.onGround ? 0 : 1, 12, dt);
    const [l0, l1] = this.limbs.legs, [a0, a1] = this.limbs.arms!, sw = Math.sin(this.walk) * amp;
    l0.rotation.x = sw + this.air * 0.55; l1.rotation.x = -sw - this.air * 0.35;
    a0.rotation.x = -sw * 0.8 - this.air * 0.7;
    // the three swings: down, up again, and all the way round
    const c = this.run.combat, t = Math.min(1, c.age / SWING[c.shown]), dive = c.slam ? 1 : 0, chop = t < 1 ? Math.sin(Math.min(1, t * 1.15) * Math.PI) : 0;
    const rest = sw * 0.8 + 0.25 + dive * 1.6, e = easeOut(Math.min(1, t * 2.4)), back = clamp01((t - 0.55) / 0.45);
    const at = c.shown === 0 ? 2.7 - 2.5 * e : c.shown === 1 ? 0.1 + 2.7 * e : 1.55;
    a1.rotation.x = t < 1 ? at + (rest - at) * back * back : rest;
    a1.rotation.z = t < 1 ? (c.shown === 2 ? 0.5 : 0.3) * (1 - back) : 0;
    if (t < 1 && c.shown === 2) g.rotation.y += e * Math.PI * 2;
    this.lean = damp(this.lean, (p.onGround ? Math.min(0.16, v * 0.025) : 0) + chop * 0.14 + dive * 0.5, 14, dt);
    const m = this.root!.children[0], dg = c.dodge;
    if (dg.age < 0.3 && !reducedMotion()) this.roll(m, dg.age / 0.3); else { m.rotation.x = -this.lean; m.position.y = m.position.z = 0; }
    // held back for a charged blow, trembling once it is full
    if (c.full >= 0) { const f = c.full; a1.rotation.x = 1.2 + 1.7 * easeOut(f * 1.6) + (f >= 1 ? Math.sin(c.age * 60) * 0.05 : 0); a1.rotation.z = 0.35; g.rotation.y -= 0.35 * f; }
    if (this.limbs.head) this.limbs.head.rotation.x = p.pitch * 0.6 + this.lean * 0.6;
    this.woven.wear(wornBits(p.inventory.armor, false));
    const id = p.heldId();
    if (id !== this.held) {
      this.held = id;
      this.item?.removeFromParent();
      this.item = id ? heldMesh(this.run.host.renderer.sheet, id) : null;
      if (this.item) a1.add(this.item);
    }
  }

  /** Head over heels the way the dodge goes, about the middle of the body. */
  private roll(m: THREE.Object3D, k: number): void {
    const u = k * k * (3 - 2 * k) * Math.PI * 2, h = 0.8;
    m.rotation.x = -u; m.position.y = h - h * Math.cos(u) - Math.sin(k * Math.PI) * 0.35; m.position.z = h * Math.sin(u);
  }

  dispose(): void { this.show(false); this.root = null; }
}
