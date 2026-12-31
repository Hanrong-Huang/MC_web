// The abilities of the others in a shared world, as far as you have to do with
// them: a friend's stroke of ink is there for you too, to be seen and to be
// walked on (and to slow down whoever you look after), and their blows show. What
// a friend looks like meanwhile (on a ceiling, tiny) comes with their pose (net/RemotePlayers.ts).
//
// Messages (NetFx 'able'), told by Abilities, `a` and its numbers:
//   ink     a stroke from (x, y, z): its number, yaw, slope, length, seconds
//   inkoff  the strokes of this player are going
//   back    back in time from (x, y, z) to: x, y, z
//   turn    turned over here, up (1) or down (-1)
//   slam    the falling bell's blow number n
//   blade   the way from here on stands up as a blade: a list of steps (along)
//   lift    a stroke turned over: its yaw, slope, length, seconds
//   tiny    whoever stands here is a finger high, for so many seconds
//   double  the one they were stays here and fights: which way he looks
//   size    small (1), or as ever again (0)

import type * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import type { Entity, EntityManager } from '../engine/EntityManager';
import { effects } from '../engine/gfx/Effects';
import { M } from '../engine/gfx/Marks';
import { particles } from '../engine/gfx/Particles';
import { overlapsAny, type Vec3 } from '../engine/Physics';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import type { NetFx } from '../net/protocol';
import { Ribbon, type Step } from './Blade';
import { Bridge, LONG, carry } from './Bridge';
import { Double } from './Double';
import { Rise } from './Lift';
import { BLOWS } from './Slam';
import { sound, type AbilitySound } from './sounds';

export type AbleFx = Extract<NetFx, { k: 'able' }>;
export type Tell = (a: string, x: number, y: number, z: number, ...v: number[]) => void;
const BOX = { w: 0.6, h: 1.8 }, MOST = 24, BRASS = 0xc8953f;

export class Friends {
  /** their strokes, for walking on and for turning over to */
  readonly inks: Bridge[] = [];
  private whose = new Map<Bridge, number>();
  private blades: Ribbon[] = [];
  private rises: Rise[] = [];
  private doubles: Double[] = [];
  private wee = new Map<Entity, { t: number; base: number }>();
  private stainT = 0;
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  private wasGround = false;
  private dim = '';

  constructor(private h: { scene: THREE.Scene; world: World; player: Player; audio: AudioEngine; entities: EntityManager }) {}

  hear(from: number, f: AbleFx): void {
    const { player: p, audio, scene } = this.h, v = f.v, { x, y, z } = f, near = Math.max(0, 1 - Math.hypot(x - p.pos.x, y - p.pos.y, z - p.pos.z) / 32);
    const hear = (s: AbilitySound, step = 0): void => { if (near > 0.02) sound(audio, s, step, near); };
    switch (f.a) {
      case 'ink': {
        if (v.length < 5) return;
        if (this.inks.length >= MOST) this.drop(0);
        const b = new Bridge(scene, x, y, z, v[1], Math.max(-0.6, Math.min(0.6, v[2])), Math.max(0.5, Math.min(LONG, v[3])), Math.min(60, Math.max(0, v[4])));
        this.inks.push(b); this.whose.set(b, from);
        hear('paint');
        return;
      }
      case 'inkoff': for (const b of this.inks) if (this.whose.get(b) === from) b.t = Math.min(b.t, 0.6); return;
      case 'back':
        hear('back');
        particles.chips(x, y + 0.9, z, 12, BRASS, 2.4);
        if (v.length >= 3) particles.chips(v[0], v[1] + 0.5, v[2], 8, BRASS, 2);
        return;
      case 'turn': hear(v[0] > 0 ? 'over' : 'down'); particles.chips(x, y + (v[0] > 0 ? 0.1 : 1.7), z, 12, 0x8a86a8, 2.6); return;
      case 'size': hear(v[0] ? 'small' : 'big'); particles.chips(x, y + 0.4, z, 12, 0xd8cfc0, v[0] ? 1.4 : 3.6); return;
      case 'lift': {
        if (v.length < 4 || this.rises.length >= MOST) return;
        hear('lift');
        this.rises.push(new Rise(scene, { x, y, z, yaw: v[0], slope: Math.max(-0.6, Math.min(0.6, v[1])), long: Math.max(2, Math.min(LONG, v[2])) }, Math.max(0, Math.min(8, v[3]))));
        return;
      }
      case 'double': {
        if (this.doubles.length >= 4) return;
        const n = this.h.entities;
        // (seen here only: his blows are told by whoever left him)
        this.doubles.push(new Double({ scene, world: this.h.world, entities: n, foe: (e) => !e.dead && n.hostile(e) && !n.isPet(e), strike: () => undefined, dust: (a, b, c, k) => particles.chips(a, b, c, k, BRASS, 2.2), over: () => undefined }, x, y, z, v[0] || 0));
        return;
      }
      case 'tiny': {
        const e = this.h.entities.entities.filter((q) => q.remote && !q.dead && this.h.entities.hostile(q) && !this.wee.has(q)).map((q) => ({ q, d: Math.hypot(q.pos.x - x, q.pos.y - y, q.pos.z - z) })).sort((a, b) => a.d - b.d)[0];
        hear('small');
        if (e && e.d < 2.5) this.wee.set(e.q, { t: Math.max(0, Math.min(12, v[0] || 0)), base: e.q.mesh.scale.y });
        return;
      }
      case 'slam': {
        const n = Math.max(0, Math.min(BLOWS.length - 1, Math.floor(v[0]) || 0)), r = BLOWS[n].r;
        hear('slam', n);
        effects.marks?.add({ kind: M.RING, x, y: y + 0.05, z, w: r * 2.1, h: r * 2.1, life: 0.34 + n * 0.05, grow: 1.25, color: 0xd9cdb2, a: 0.6, grid: 16, flat: true });
        particles.chips(x, y + 0.2, z, 8 + n * 6, BRASS, 3);
        return;
      }
      case 'blade': {
        const way = wayOf(x, y, z, v);
        if (way.length < 2) return;
        hear('blade');
        let b = this.blades.find((q) => !q.busy);
        if (!b) { if (this.blades.length >= 3) return; this.blades.push(b = new Ribbon(scene)); }
        b.cut(way);
      }
    }
  }

  /** Right before the player moves, and right after (`live`: nothing is being swapped behind a veil). */
  before(): void { const p = this.h.player; this.was.x = p.pos.x; this.was.y = p.pos.y; this.was.z = p.pos.z; this.wasGround = p.onGround; }
  update(dt: number, live: boolean): void {
    const { player: p, world } = this.h;
    if (world.dimension !== this.dim) { this.dim = world.dimension; this.clear(); }
    for (const b of this.blades) b.update(dt);
    for (let i = this.rises.length - 1; i >= 0; i--) if (!this.rises[i].update(dt)) this.rises.splice(i, 1)[0].dispose();
    for (let i = this.doubles.length - 1; i >= 0; i--) if (!this.doubles[i].update(dt)) this.doubles.splice(i, 1)[0].stop();
    for (const [e, o] of this.wee) { o.t -= dt; const on = !e.dead && e.remote && o.t > 0, k = on ? 0.32 : 1; e.tiny = k; e.mesh.scale.setScalar(o.base * k); if (!on) this.wee.delete(e); }
    if (!this.inks.length) return;
    if (live && !p.dead && !p.flying && !p.isRiding()) carry(p, this.inks, this.was, this.wasGround, (y) => !overlapsAny(world, { x: p.pos.x, y: y + (p.up > 0 ? 0.002 : -0.002), z: p.pos.z }, BOX));
    for (let i = this.inks.length - 1; i >= 0; i--) if (!this.inks[i].update(dt)) this.drop(i);
    if ((this.stainT -= dt) <= 0) { this.stainT = 0.12; this.stain(); }
  }
  /** Those you look after go slowly for a while when they touch it, as on your own. */
  private stain(): void {
    const n = this.h.entities;
    for (const e of n.entities) {
      if (e.remote || e.dead || !n.hostile(e) || n.isPet(e)) continue;
      for (const b of this.inks) { const h = b.at(e.pos.x, e.pos.z, 0.15 + e.box.w / 2); if (h !== null && e.pos.y <= h + 1.2 && e.pos.y + e.box.h >= h - 0.4) { e.slow = Math.max(e.slow, 3); break; } }
    }
  }
  private drop(i: number): void { const [b] = this.inks.splice(i, 1); this.whose.delete(b); b.dispose(); }
  clear(): void { while (this.inks.length) this.drop(0); for (const r of this.rises.splice(0)) r.dispose(); for (const d of this.doubles.splice(0)) d.stop(); for (const o of this.wee.values()) o.t = 0; for (const b of this.blades) b.hide(); }
  dispose(): void { this.clear(); for (const b of this.blades.splice(0)) b.dispose(); }
}

/** A way as it travels: at most 18 of its places, each from the one before it. */
export function along(way: readonly Step[]): number[] {
  const out: number[] = [], n = Math.min(18, way.length);
  let l = way[0];
  for (let i = 1; i < n; i++) { const p = way[Math.round(i * (way.length - 1) / (n - 1))]; out.push(p.x - l.x, p.y - l.y, p.z - l.z); l = p; }
  return out;
}
export function wayOf(x: number, y: number, z: number, v: readonly number[]): Step[] {
  const way = [{ x, y, z }];
  for (let i = 0; i + 2 < v.length; i += 3) { const l = way[way.length - 1]; way.push({ x: l.x + v[i], y: l.y + v[i + 1], z: l.z + v[i + 2] }); }
  return way;
}
