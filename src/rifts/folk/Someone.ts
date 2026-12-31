// One of the people of a rift, standing there: model, where, how they turn.

import * as THREE from 'three';
import { bake, EXPOSURE, instantiate, Kit, type Built3, type Joints, type Template } from '../../engine/mobs/rig';
import { damp, turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Here, Person, Stand } from './cast';

/** how dark somebody is who is only lines */
const LINES = 0.62;

const templates = new Map<string, Template>();
function template(p: Person, v: number): Template {
  const id = `${p.id}:${v}`;
  let t = templates.get(id);
  if (!t) { const kit = new Kit(); p.model(kit, v); templates.set(id, t = bake(kit)); }
  return t;
}

export class Someone {
  readonly root = new THREE.Group();
  private body: Built3 | null = null;
  pos = { x: 0, y: 0, z: 0 };
  up: 1 | -1 = 1;
  yaw = 0;
  /** seconds, never the same for two */
  age = Math.random() * 20;
  awake = false;
  /** 0 .. 1: away from trouble (folded, ducked) */
  hidden = 0;
  /** 0 .. 1: talking */
  talk = 0;
  talking = false;
  /** blocks a second it is going at (the ones that come along) */
  going = 0;
  stand: Stand | null = null;
  private blink = 2;
  private bloom = 1;

  /** 0 .. 1: how much of them is there (they come into the picture) */
  shown = 1;
  enter(on: boolean): void { this.shown = on ? 0 : 1; }
  /** which of their looks it is */
  form = 0;
  /** A body to be drawn once behind the curtain. */
  likeness(awake: boolean, form = 0): THREE.Object3D {
    const b = instantiate(template(this.who, awake ? 1 + form : 0));
    for (const m of b.mats) this.tone(m, awake);
    b.group.traverse((o) => { if ((o as THREE.Mesh).material) o.userData.own = true; });
    return b.group;
  }
  // (cut paper has soft lights of its own: it is lit like the creatures)
  private tone(m: Built3['mats'][number], awake: boolean): void { m.color.setScalar(EXPOSURE * 1.2); if (!awake) { m.transparent = true; m.opacity = LINES; m.depthWrite = false; } }

  constructor(readonly who: Person, scene: THREE.Scene) { scene.add(this.root); this.root.visible = false; this.root.rotation.order = 'YXZ'; }

  get joints(): Joints { return this.body!.joints; }
  /** height of the head, over which things are shown */
  get top(): number { return this.up > 0 ? this.pos.y + this.who.tall * (1 - this.hidden * 0.6) : this.pos.y - this.who.tall; }

  /** On the way over to the other street: 0 .. 1, from this height. */
  private over = 1;
  private was = 0;
  /** The same place on the other street: they turn over in the air and come down there. */
  leap(s: Stand): void { this.stand = s; this.was = this.pos.y; this.pos.y = s.y; this.up = s.up ?? 1; this.over = 0; }
  get leaping(): boolean { return this.over < 1; }
  put(s: Stand): void {
    this.over = 1;
    this.stand = s;
    this.pos = { x: s.x, y: s.y, z: s.z }; this.up = s.up ?? 1; this.yaw = s.yaw ?? 0;
  }
  dress(awake: boolean, now = false): void {
    if (this.body && awake === this.awake) return;
    this.awake = awake;
    this.wear(now);
  }
  private wear(now: boolean): void {
    const awake = this.awake;
    if (this.body) { this.root.remove(this.body.group); for (const m of this.body.mats) m.dispose(); }
    this.body = instantiate(template(this.who, awake ? 1 + this.form : 0));
    for (const m of this.body.mats) this.tone(m, awake);
    this.root.add(this.body.group);
    this.bloom = now ? 1 : 0;
  }

  /** `look`: where the one it talks to stands. */
  update(dt: number, look: { x: number; z: number } | null, h: Here): void {
    this.age += dt;
    this.talk = damp(this.talk, this.talking ? 1 : 0, 8, dt);
    if (this.bloom < 1) this.bloom = Math.min(1, this.bloom + dt * 2.6);
    const r = this.root, w = this.who, form = this.awake ? w.form?.(h) ?? 0 : this.form;
    if (form !== this.form) { this.form = form; if (this.body) this.wear(false); }
    if (look) {
      const to = Math.atan2(-(look.x - this.pos.x), -(look.z - this.pos.z));
      // paper shows you its picture, whichever way it faces: across your view, the head to where it looks
      let want = to;
      if (w.flat) want = h.run.view.away ? (look.x < this.pos.x ? Math.PI / 2 : -Math.PI / 2) : to + Math.PI / 2;
      this.yaw += turnTo(this.yaw, want) * (1 - Math.exp(-7 * dt));
    }
    r.position.set(this.pos.x, this.pos.y, this.pos.z);
    r.rotation.set(0, this.yaw, this.up > 0 ? 0 : Math.PI);
    if (this.over < 1) {
      this.over = Math.min(1, this.over + dt / 1.05);
      const q = this.over, k = q * q * (3 - 2 * q), roll = this.up > 0 ? 1 - k : k; // (head over heels in the middle)
      r.position.y = this.was + (this.pos.y - this.was) * k; r.rotation.z = roll * Math.PI;
    }
    const pop = 1 + Math.sin(this.bloom * Math.PI) * 0.16;
    r.scale.setScalar((w.scale ?? 1) * pop);
    if (this.shown < 1) {
      this.shown = Math.min(1, this.shown + dt / 1.1);
      const k = this.shown * this.shown * (3 - 2 * this.shown);
      // a drawing is drawn: its lines grow darker behind the brush; who has a body gets up from the floor
      if (!w.asleep) r.scale.y *= 0.04 + 0.96 * k;
      else for (const m of this.body!.mats) { m.opacity = (this.awake ? 1 : LINES) * k; const thin = !this.awake || this.shown < 1; if (m.transparent !== thin) { m.transparent = thin; m.needsUpdate = true; } }
      if (w.asleep && Math.random() < dt * 90) { const h = w.tall * (1 - Math.abs(this.shown * 4 % 2 - 1)), x = ((this.shown * 4) % 1 - 0.5) * 1.2; particles.add({ kind: P.INK, x: this.pos.x + x, y: this.pos.y + h, z: this.pos.z + 0.25, vx: 0, vy: 0, vz: 0, life: 0.35, size: 0.13, grow: -0.04, r: 0.03, g: 0.033, b: 0.045, a: 0.7, lit: LIT.SELF, inT: 0.03, outT: 0.25 }); }
    }
    // eyes
    if ((this.blink -= dt) < -0.13) this.blink = 1.8 + Math.random() * 4;
    for (const f of this.body?.faces ?? []) { const t = this.blink < 0 ? f.closed : f.open; if (f.mat.map !== t) { f.mat.map = t; f.mat.needsUpdate = true; } }
    if (this.body && this.awake) w.pose(this, dt);
  }

  dispose(): void { this.root.removeFromParent(); if (this.body) for (const m of this.body.mats) m.dispose(); }
}
