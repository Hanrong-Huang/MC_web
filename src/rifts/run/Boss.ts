// The end of a boss fight, the same in every rift: it lies there beaten but not
// dead, an orb of light is in your hand, one throw, three clicks, and it is
// yours. What a boss does before that is its rift's own business.

import * as THREE from 'three';
import type { Msg } from '../../i18n';
import { buildOrbRig, disposeOrb, setOrbOpen, type OrbRig } from '../../engine/CatcherOrb';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { clamp01, easeOut, smoother } from '../../engine/ease';
import type { Run } from './Run';

/** What a level tells of its boss (Level.boss). */
export interface RiftBoss {
  readonly name: Msg;
  readonly hp: number; readonly maxHp: number;
  /** 0 not met yet, then its stages */
  readonly phase: number;
  /** beaten, and lying still: the orb may be thrown */
  readonly spent: boolean;
  /** 0..1 on the way to its door */
  readonly omen: number;
  readonly pos: { x: number; y: number; z: number };
  /** which face or side is the soft one (for the music) */
  readonly side?: 1 | -1;
  /** seen its entrance before */
  readonly again?: boolean;
  /** how large the light it turns into is (blocks) */
  readonly size?: number;
  /** Something enormous struck it: costs it this much of a stage (0..1), and never the whole of what is left of it. */
  jar?(share: number): void;
  /** the orb has it: take it away, light the place up */
  sealed(): void;
}

type State = 'none' | 'ready' | 'fly' | 'draw' | 'shake' | 'done';
const FLY = 0.55, DRAW = 0.9, CLICK = 0.55;
/** nobody has thrown it after this long: it flies by itself */
const PATIENCE = 14;

export class Seal {
  state: State = 'none';
  private t = 0;
  private clicks = 0;
  private rig: OrbRig | null = null;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private v = new THREE.Vector3();

  constructor(private run: Run) {}

  /** The attack key while the boss lies there. True when it was the throw. */
  press(): boolean {
    if (this.state === 'none' || this.state === 'done') return false;
    if (this.state !== 'ready' || this.t < 0.5) return true; // (no blows at it now)
    const c = this.run.level.boss!.pos;
    this.hand(this.from);
    this.to.set(c.x, c.y + 0.6, c.z);
    this.go('fly');
    this.run.host.renderer.triggerSwing();
    this.run.sfx('swish', { pitch: 5 });
    return true;
  }
  private go(s: State): void { this.state = s; this.t = 0; }

  /** Beside you, a little ahead, for all to see. */
  private hand(v: THREE.Vector3): void {
    const p = this.run.player, y = p.yaw, s = this.run.view.away ? 0.5 : 0.42;
    v.set(p.pos.x - Math.sin(y) * 1.1 + Math.cos(y) * s, p.pos.y + p.eyeHeight() - 0.32 * p.up, p.pos.z - Math.cos(y) * 1.1 - Math.sin(y) * s);
  }

  update(dt: number): void {
    const b = this.run.level.boss, s = this.state;
    if (s === 'none') {
      if (!b?.spent) return;
      this.rig = buildOrbRig(0.17, 0xffe9b0);
      this.run.scene.add(this.rig.root);
      this.run.sfx('title', { vol: 0.5 });
      this.go('ready');
    }
    const r = this.rig;
    if (!r) return;
    this.t += dt;
    const g = r.root;
    if (s === 'ready') {
      this.hand(this.v);
      this.v.y += Math.sin(this.t * 2.4) * 0.03;
      g.position.copy(this.v);
      g.scale.setScalar(easeOut(clamp01(this.t / 0.5)));
      r.spin.rotation.y += dt * 1.6;
      if (Math.random() < dt * 14) this.dot(g.position, 0.35, -0.6);
      // it wants to go there: small lights run ahead of it, and in the end it goes by itself
      const c = b!.pos, D = Math.hypot(c.x - g.position.x, c.z - g.position.z);
      if (this.t > 1 && Math.random() < dt * 22) this.ahead(g.position, c);
      if (this.t > PATIENCE || (this.t > 3 && D > 18)) this.press();
    } else if (s === 'fly') {
      const k = clamp01(this.t / FLY);
      g.position.lerpVectors(this.from, this.to, k);
      g.position.y += Math.sin(k * Math.PI) * 1.4 * this.run.player.up;
      g.scale.setScalar(1 + k * 1.6);
      r.spin.rotation.x -= dt * 16;
      if (k >= 1) { this.go('draw'); b?.sealed(); this.run.sfx('flip', { pitch: -4 }); this.run.shake(0.3, 0.12); }
    } else if (s === 'draw') {
      const k = clamp01(this.t / DRAW), size = b?.size ?? 6;
      r.spin.rotation.set(0, r.spin.rotation.y, 0);
      setOrbOpen(r, k < 0.75 ? 1 : 1 - smoother((k - 0.75) * 4));
      if (k < 0.7) for (let i = 0; i < 3; i++) this.dot(g.position, size * (1 - k) * (0.5 + Math.random() * 0.6), 2.6);
      if (k >= 1) { this.clicks = 0; this.go('shake'); }
    } else if (s === 'shake') {
      const k = (this.t % CLICK) / CLICK;
      r.spin.rotation.z = Math.sin(k * Math.PI * 2) * 0.35 * (1 - k);
      if (this.t > (this.clicks + 1) * CLICK) {
        this.clicks++;
        this.run.sfx('hit', { pitch: this.clicks * 2, vol: 0.8 });
        for (let i = 0; i < 6; i++) this.dot(g.position, 0.4, -1.4);
        if (this.clicks >= 3) {
          this.go('done');
          this.run.sfx('seal');
          for (let i = 0, n = particles.amount(70); i < n; i++) this.dot(g.position, 0.3, -4 - Math.random() * 5);
          this.run.shake(0.4, 0.14);
          this.run.cleared();
        }
      }
    } else if (s === 'done') {
      // it comes to you
      this.hand(this.v);
      g.position.lerp(this.v, 1 - Math.exp(-3.5 * dt));
      g.scale.setScalar(Math.max(0.01, 1.6 - this.t));
      if (this.t > 1.55) { this.drop(); }
    }
  }

  /** A mote of light: `pull` > 0 flies to the middle, < 0 away from it. */
  private dot(c: THREE.Vector3, r: number, pull: number): void {
    const u = Math.random() * 6.28, w = Math.acos(Math.random() * 2 - 1), x = Math.sin(w) * Math.cos(u), y = Math.cos(w), z = Math.sin(w) * Math.sin(u), s = pull > 0 ? r * pull : -pull, paper = this.run.level.paper;
    particles.add({ kind: paper ? P.INK : P.PIXEL, x: c.x + x * r, y: c.y + y * r, z: c.z + z * r, vx: x * (pull > 0 ? -s : s), vy: y * (pull > 0 ? -s : s), vz: z * (pull > 0 ? -s : s),
      life: pull > 0 ? 1 / pull : 0.5 + Math.random() * 0.4, size: paper ? 0.13 : 0.075, grow: 0.03, r: paper ? 0.42 : 1, g: paper ? 0.045 : 0.66, b: paper ? 0.02 : 0.28, a: 0.9, lit: LIT.SELF, drag: pull > 0 ? 0 : 2.4, inT: 0.05, outT: 0.25 });
  }
  /** A mote on the path the throw would take. */
  private ahead(a: { x: number; y: number; z: number }, c: { x: number; y: number; z: number }): void {
    const k = (this.t * 0.9) % 1, u = this.run.player.up, paper = this.run.level.paper;
    particles.add({ kind: paper ? P.INK : P.PIXEL, x: a.x + (c.x - a.x) * k, y: a.y + (c.y + 0.6 - a.y) * k + Math.sin(k * Math.PI) * 1.4 * u, z: a.z + (c.z - a.z) * k, vx: 0, vy: 0, vz: 0, life: 0.55, size: paper ? 0.13 : 0.08, grow: 0.03, r: paper ? 0.42 : 1, g: paper ? 0.045 : 0.66, b: paper ? 0.02 : 0.28, a: 0.9, lit: LIT.SELF, inT: 0.05, outT: 0.4 });
  }
  private drop(): void { if (this.rig) { this.rig.root.removeFromParent(); disposeOrb(this.rig.root); this.rig = null; } }
  reset(): void { this.drop(); this.go('none'); }
}
