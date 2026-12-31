// The giant's room's power let off all at once: for a moment it is you who is
// the giant. Up you go, as far as there is room, one foot comes up, and down it
// comes on whoever stands there.

import * as THREE from 'three';
import { clamp01, easeOut, smoother, reducedMotion } from '../../engine/ease';
import { MobModels, type LimbSet } from '../../engine/MobModels';
import { P, particles } from '../../engine/gfx/Particles';
import { m, type Msg } from '../../i18n';
import { bake, instantiate, Kit, type Coat, type Joints } from '../../engine/mobs/rig';
import type { Feat } from '../run/Great';
import type { Run } from '../run/Run';
import type { Size } from './size';

/** how many times your own size, at the most and at the least */
const MOST = 5, LEAST = 2.2;
/** up; the foot is down; it stays there; and you are yourself again */
const UP = 0.5, DOWN = 0.86, STAYS = 1.12, OVER = 1.55;
/** how far from the foot it is felt, and what it does there and at the edge */
const REACH = 9.5, DMG = 36, EDGE = 18;

/** What you see of yourself from up there: your legs, and your boots with their soles. */
function legs(): { group: THREE.Group; joints: Joints } {
  const k = new Kit(), cloth: Coat = { base: '#4a3f38', alt: '#3f3630', rate: 0.2, noise: 0.08 }, boot: Coat = { base: '#5d4129', alt: '#523822', rate: 0.25, noise: 0.08 };
  k.bone('root', null, 0, 0, 0);
  for (const [s, n] of [[-1, 'L'], [1, 'R']] as const) {
    k.bone(`leg${n}`, 'root', s * 2.1, 11, 0);
    k.box(`leg${n}`, s * 2.1, 4.4, 0, 3.5, 6.8, 3.7, cloth, undefined, { key: 'th' }).box(`leg${n}`, s * 2.1, 1, 0, 3.9, 3.8, 4.1, boot, { a: (f) => { f.p('#8a6a44', 0, 0, f.w, 1); } }, { key: 'bt' });
    k.box(`leg${n}`, s * 2.1, 1, -2.5, 3.6, 1.9, 1.6, boot, undefined, { key: 'toe' }).box(`leg${n}`, s * 2.1, 0, -0.7, 4.1, 1, 5.6, '#2e221a', undefined, { key: 'sole' });
  }
  const b = instantiate(bake(k));
  return { group: b.group, joints: b.joints };
}

export class Stamp implements Feat {
  readonly what = m('for a moment you are the giant, and stamp your foot');
  readonly glyph = 'great-giant';
  private t = 0;
  private big = MOST;
  private down = false;
  private fig: THREE.Group;
  private limbs: LimbSet;
  private own: ReturnType<typeof legs>;
  constructor(private run: Run, private size: Size) {
    const b = new MobModels().player('#a8482f', '#4a3f38', '#3b2616', 11);
    this.fig = new THREE.Group(); this.fig.add(b.mesh); this.limbs = b.limbs; this.fig.visible = false; this.fig.rotation.order = 'YXZ';
    this.own = legs(); this.own.group.visible = false; this.own.group.rotation.order = 'YXZ';
    for (const g of [this.fig, this.own.group]) { g.traverse((o) => { o.frustumCulled = false; }); run.scene.add(g); }
  }
  get pace(): number { return this.t < DOWN ? 0.22 : 1; }
  /** (for friends: how large you stand there) */
  get looms(): number | null { return this.size.held && this.fig.visible !== this.own.group.visible ? this.now : null; }
  get left(): number { return clamp01(1 - this.t / OVER); }

  /** how large there is room for */
  private room(): number {
    const p = this.run.player, w = this.run.world, x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
    let h = 0;
    for (let y = Math.floor(p.pos.y + 0.1); h < 10 && !w.isSolidAt(x, y + h, z); h++);
    return Math.min(MOST, (h - 0.3) / 1.85);
  }
  may(): Msg | null { return (this.size.small && !this.size.room()) || this.room() < LEAST ? m('No room to be a giant here') : null; }

  start(): void {
    const run = this.run, p = run.player;
    this.t = 0; this.down = false;
    if (this.size.small) { const to = this.size.room(); if (to) { p.pos.x = to.x; p.pos.y = to.y; p.pos.z = to.z; this.size.set(1); } }
    this.size.held = true; this.big = this.room();
    p.vel.x = p.vel.z = 0;
    run.sfx('grow', { pitch: -9 }); run.sfx('grow', { pitch: -4, vol: 0.7 }); run.sfx('heave', { pitch: -6 });
    run.shake(0.5, 0.07);
    if (run.view.away) this.fig.visible = true; else this.own.group.visible = true;
    if (!run.view.away) run.host.renderer.setHeldVisible(false);
  }

  /** how large just now, against your own size */
  private get now(): number { const t = this.t; return 1 + (this.big - 1) * (t < UP ? easeOut(t / UP) : t < STAYS ? 1 : 1 - smoother(clamp01((t - STAYS) / (OVER - STAYS)))); }

  update(dt: number): boolean {
    const run = this.run, p = run.player, was = this.t;
    this.t += dt;
    p.vel.x *= 0.5; p.vel.z *= 0.5;
    const t = this.t, s = this.now, away = run.view.away, yaw = away ? run.view.heading : p.yaw, g = away ? this.fig : this.own.group, j = this.own.joints, [l, r] = away ? this.limbs.legs : [j.legL, j.legR], arms = this.limbs.arms!;
    // the figure: standing where you stand, one knee up, then straight down with all its weight
    const lift = t < UP * 0.4 ? 0 : t < DOWN - 0.13 ? easeOut(clamp01((t - UP * 0.4) / 0.36)) : 1 - clamp01((t - DOWN + 0.13) / 0.13), dip = t > DOWN ? Math.max(0, 1 - (t - DOWN) / 0.3) : 0;
    g.position.set(p.pos.x, p.pos.y - dip * 0.05 * s, p.pos.z); g.rotation.y = yaw; g.scale.setScalar(s);
    r.rotation.x = 1.45 * lift + (t > DOWN - 0.13 && t < STAYS ? 0.42 : 0.42 * lift); l.rotation.x = -0.12 * lift;
    arms[0].rotation.x = -0.7 * lift; arms[1].rotation.x = 0.9 * lift; arms[0].rotation.z = -0.5 * lift; arms[1].rotation.z = 0.5 * lift;
    if (away) run.body.hidden = true;
    // your eyes go up with your head, and look down at them
    if (!away && !reducedMotion()) {
      const k = (s - 1) / Math.max(0.1, this.big - 1), fx = -Math.sin(yaw), fz = -Math.cos(yaw), o = 0.62 * (s - 1);
      run.eyes = { x: p.pos.x + fx * o * 0.5, y: p.pos.y + p.eyeHeight() * s, z: p.pos.z + fz * o * 0.5, yaw, pitch: p.pitch + (-0.92 - p.pitch) * k };
    }
    if (was < DOWN && t >= DOWN && !this.down) this.lands(yaw, s);
    return t < OVER;
  }

  private lands(yaw: number, s: number): void {
    this.down = true;
    const run = this.run, p = run.player, x = p.pos.x - Math.sin(yaw) * 0.32 * s, z = p.pos.z - Math.cos(yaw) * 0.32 * s, y = p.pos.y;
    run.sfx('slam', { pitch: -11 }); run.sfx('impact', { pitch: -8 }); run.sfx('topple', { pitch: -9, vol: 0.8 });
    run.shake(0.9, 0.42); run.punch(0, 9);
    if (!reducedMotion()) run.combat.stop = Math.max(run.combat.stop, 0.08);
    // the floor jumps: a ring of dust runs out, and what lies on it hops
    const mn = run.level.manner; mn.slam(x, y, z, 1, 1);
    for (let i = 0, n = particles.amount(44); i < n; i++) {
      const u = i / n * 6.283, v = 9 + Math.random() * 5;
      particles.add({ kind: P.PUFF, x: x + Math.cos(u) * 1.2, y: y + 0.2, z: z + Math.sin(u) * 1.2, vx: Math.cos(u) * v, vy: 0.5 + Math.random(), vz: Math.sin(u) * v, life: 0.6 + Math.random() * 0.4, size: 0.5, grow: 1.6, r: 0.42, g: 0.34, b: 0.25, a: 0.5, drag: 1.9 });
    }
    for (let i = 0, n = particles.amount(46); i < n; i++) {
      const u = Math.random() * 6.283, r = 1 + Math.random() * REACH * 0.8;
      particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * r, y: y + 0.1, z: z + Math.sin(u) * r, vx: Math.cos(u) * 1.5, vy: 6 - r * 0.45 + Math.random() * 2, vz: Math.sin(u) * 1.5, life: 0.8, size: 0.1 + Math.random() * 0.06, grow: 0.02, r: 0.45, g: 0.32, b: 0.2, grav: 16, spin: Math.random() * 8 - 4, hit: 3, outT: 0.2 });
    }
    let n = 0;
    for (const a of [...run.actors.list]) {
      const d = Math.hypot(a.pos.x - x, a.pos.z - z) - a.kind.box.w / 2;
      if (a.dead || d > REACH || a.pos.y - y > 4.5 || y - a.pos.y > 3) continue;
      const k = 1 - clamp01((d - 2) / (REACH - 2));
      if (run.actors.hit(a, { dmg: EDGE + (DMG - EDGE) * k, x, z, push: 6 + 7 * k, lift: 7 + 4 * k, heavy: true, breaks: true, stop: 0.09, from: 'world' })) { n++; run.combat.chain(); }
    }
    if (n) run.sfx('charged');
    const b = run.level.boss;
    if (b && b.phase > 0 && !b.spent) b.jar?.(0.22);
  }

  stop(): void {
    const run = this.run;
    this.size.held = false; this.fig.visible = this.own.group.visible = false; run.eyes = null; run.body.hidden = false;
    if (!run.view.away) run.host.renderer.setHeldVisible(true);
  }
  show(on: boolean): void { const p = this.run.player.pos; for (const g of [this.fig, this.own.group]) { g.visible = on; g.position.set(p.x, p.y, p.z); g.scale.setScalar(0.5); } }
  dispose(): void { this.fig.removeFromParent(); this.own.group.removeFromParent(); }
}
