// The abilities of the others in a shared world, as far as you have to do with
// them: a friend's stroke of ink is there for you too, to be seen and to be
// walked on, and going back in time or turning over shows. What they look like
// meanwhile (on a ceiling, tiny) comes with their pose (net/RemotePlayers.ts).
//
// Messages (NetFx 'able'), told by Abilities, `a` and its numbers:
//   ink     a stroke from (x, y, z): its number, yaw, slope, length, seconds; the same number again: it lasts that long now
//   inkoff  the strokes of this player are going
//   back    back in time from (x, y, z) to: x, y, z
//   turn    turned over here, up (1) or down (-1)

import type * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { LIT, P, particles } from '../engine/gfx/Particles';
import { overlapsAny, type Vec3 } from '../engine/Physics';
import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import type { NetFx } from '../net/protocol';
import { Bridge, LONG, carry } from './Bridge';

export type AbleFx = Extract<NetFx, { k: 'able' }>;
export type Tell = (a: string, x: number, y: number, z: number, ...v: number[]) => void;
const BOX = { w: 0.6, h: 1.8 }, MOST = 24;

export class Friends {
  /** their strokes, for walking on and for turning over to */
  readonly inks: Bridge[] = [];
  private whose = new Map<Bridge, { from: number; n: number }>();
  private was: Vec3 = { x: 0, y: 0, z: 0 };
  private wasGround = false;
  private dim = '';

  constructor(private h: { scene: THREE.Scene; world: World; player: Player; audio: AudioEngine }) {}

  hear(from: number, f: AbleFx): void {
    const { player: p, audio } = this.h, v = f.v, near = Math.max(0, 1 - Math.hypot(f.x - p.pos.x, f.y - p.pos.y, f.z - p.pos.z) / 32);
    const sound = (s: Parameters<AudioEngine['play']>[0], loud: number): void => { if (near > 0.02) audio.play(s, loud * near); };
    if (f.a === 'ink' && v.length >= 5) {
      const old = this.inks.find((b) => { const w = this.whose.get(b); return w?.from === from && w.n === v[0]; }), secs = Math.min(60, Math.max(0, v[4]));
      if (old) { old.t = secs; return; }
      if (this.inks.length >= MOST) this.drop(0);
      const b = new Bridge(this.h.scene, f.x, f.y, f.z, v[1], Math.max(-0.6, Math.min(0.6, v[2])), Math.max(0.5, Math.min(LONG, v[3])), secs);
      this.inks.push(b); this.whose.set(b, { from, n: v[0] });
      sound('whoosh', 0.5); sound('splash', 0.35);
    } else if (f.a === 'inkoff') { for (const b of this.inks) if (this.whose.get(b)?.from === from) b.t = Math.min(b.t, 0.6); } else if (f.a === 'back' && v.length >= 3) {
      sound('whoosh', 0.6); sound('anchorDeplete', 0.5);
      ring(f.x, f.y + 0.9, f.z, 1, 0.72, 0.3); ring(v[0], v[1] + 0.9, v[2], 1, 0.72, 0.3);
    } else if (f.a === 'turn') { sound('whoosh', 0.8); ring(f.x, f.y + 0.9, f.z, v[0] > 0 ? 0.62 : 0.45, 0.42, 1); }
  }

  /** Right before the player moves, and right after (`live`: nothing is being swapped behind a veil). */
  before(): void { const p = this.h.player; this.was.x = p.pos.x; this.was.y = p.pos.y; this.was.z = p.pos.z; this.wasGround = p.onGround; }
  update(dt: number, live: boolean): void {
    const { player: p, world } = this.h;
    if (world.dimension !== this.dim) { this.dim = world.dimension; this.clear(); }
    if (!this.inks.length) return;
    if (live && !p.dead && !p.flying && !p.isRiding()) carry(p, this.inks, this.was, this.wasGround, (y) => !overlapsAny(world, { x: p.pos.x, y: y + (p.up > 0 ? 0.002 : -0.002), z: p.pos.z }, BOX));
    for (let i = this.inks.length - 1; i >= 0; i--) if (!this.inks[i].update(dt)) this.drop(i);
  }
  private drop(i: number): void { const [b] = this.inks.splice(i, 1); this.whose.delete(b); b.dispose(); }
  clear(): void { while (this.inks.length) this.drop(0); }
}

/** A ring of light going out from a body. */
export function ring(x: number, y: number, z: number, r: number, g: number, b: number): void {
  for (let i = 0, n = particles.amount(22); i < n; i++) {
    const a = i / n * 6.283;
    particles.add({ kind: P.DOT, x: x + Math.cos(a) * 0.4, y, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * 3.4, vy: (Math.random() - 0.5) * 0.8, vz: Math.sin(a) * 3.4, life: 0.45, size: 0.18, grow: 0.02, r, g, b, a: 0.8, add: true, lit: LIT.SELF, drag: 3, outT: 0.3 });
  }
}
