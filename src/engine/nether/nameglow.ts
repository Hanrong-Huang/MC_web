// The fire in the name on the cliff (nameface.ts). When you come in it rises once out of the
// deep of the strokes, holds for a breath and sinks back; after that it is dark there, but for
// a glimmer while the tide is in. Once the fire is home it never goes out again. All the light
// is the land's own (breath.ts says to the shader how much of it shows), so nothing is rebuilt.

import type { AudioEngine } from '../Audio';
import { CX, CZ } from '../Chunk';
import { smoothstep } from '../Noise';
import { LIT, P, particles } from '../gfx/Particles';
import { SIGN_AT, SIGN_ON } from './breath';
import type { LandGen } from './LandGen';
import { FOOT, HALF, type NameFace, TOP } from './nameface';
import type { Tide } from './tide';
import type { LandHost } from './TideLand';

const { abs, atan2, cos, hypot, max, min, random, sin } = Math;
/** seconds: up, held, down again */
const UP = 3.4, HELD = 6, DOWN = 10, LOW = FOOT - 3, HIGH = TOP + 8;
/** how long it waits for the land to be there, and how far off it can still be seen */
const WAIT = 14, FAR = 92;

export class NameGlow {
  private t = -1;
  private wait = 0;
  private turn = false;
  private yaw = 0; private pitch = 0; private turning = false;
  private level = 0;
  private spark = 0;
  /** (nothing to be seen yet: the earth is still closed over you) */
  hidden = false;
  named: () => void = () => {};

  constructor(private h: LandHost, private g: LandGen) {}

  private get face(): NameFace | null { return this.g.face; }
  /** Does one stand where it can be seen? */
  get near(): boolean { const f = this.face, p = this.h.player.pos; return !!f && hypot(f.x - p.x, f.z - p.z) < FAR && (p.x - f.x) * f.nx + (p.z - f.z) * f.nz > 4; }
  /** Is it about to, or on its way up? */
  get rising(): boolean { return this.wait > 0 || (this.t >= 0 && this.t < HELD); }

  /** With that breath the haze draws back a little: 0..1. */
  get clear(): number { return this.t < 0 ? 0 : smoothstep(0, UP, this.t) * (1 - smoothstep(HELD, DOWN, this.t)); }

  /** You have come in. `first`: for the first time ever, and your eyes are led to it. */
  enter(first: boolean): void { this.t = -1; this.level = 0; this.wait = this.near ? WAIT : 0; this.turn = first; }
  leave(): void { SIGN_ON.value.w = 0; this.t = -1; this.wait = 0; this.turning = false; }

  /** Is the rock drawn yet, all along it? */
  private built(f: NameFace): boolean {
    for (const u of [-HALF, 0, HALF]) if (!this.h.world.getChunk(Math.floor((f.x + f.nz * u) / CX), Math.floor((f.z - f.nx * u) / CZ))?.meshed) return false;
    return true;
  }

  update(dt: number, tide: Tide, home: number): void {
    const f = this.face;
    if (!f) return;
    SIGN_AT.value.set(f.x + 0.5, f.z + 0.5, f.nx, f.nz);
    if (this.wait > 0 && !this.hidden) {
      this.wait -= dt;
      if (this.wait < WAIT - 0.25 && this.h.renderer.sight > 72 && this.built(f)) { this.wait = 0; this.t = 0; this.begin(); } else if (this.wait <= 0) this.wait = 0;
    }
    const was = this.t;
    // a glimmer while the sea is in, and while it comes; at home for good once its fire is
    const calm = max(home * 0.62, tide.phase === 'rising' || tide.phase === 'high' ? 0.3 * (0.55 + 0.45 * sin(tide.t * 0.9)) * smoothstep(0.02, 0.5, tide.height) : 0);
    this.level += (calm - this.level) * min(1, dt * 0.8);
    let top = HIGH, k = this.level;
    if (this.t >= 0) {
      this.t += dt;
      if (was < 1.5 && this.t >= 1.5) this.named();
      const t = this.t, up = smoothstep(0, UP, t);
      top = LOW + (HIGH - LOW) * up;
      // (brightest as it gets there; then it goes back into the rock)
      const show = (0.75 + 0.5 * smoothstep(UP * 0.55, UP, t) * (1 - smoothstep(UP, HELD, t))) * (1 - smoothstep(HELD - 1, DOWN, t));
      k = max(show, t > UP ? this.level : 0);
      if (t < HELD) this.sparks(dt, f, top, t < UP ? 1 : 1 - (t - UP) / (HELD - UP));
      if (t >= DOWN) this.t = -1;
      this.look(dt, f, t);
    }
    SIGN_ON.value.set(top, 7, k, HALF + 15);
  }

  private begin(): void {
    const p = this.h.player;
    (this.h.audio as AudioEngine).landBreath(0.55);
    this.turning = this.turn; this.yaw = p.yaw; this.pitch = p.pitch;
  }

  /** Your head comes round and up with the fire, and is your own again the moment you move it. */
  private look(dt: number, f: NameFace, t: number): void {
    if (!this.turning) return;
    const p = this.h.player;
    if (t > UP + 0.4 || p.dead || abs(p.yaw - this.yaw) + abs(p.pitch - this.pitch) > 0.004) { this.turning = false; return; }
    const dx = f.x + 0.5 - p.pos.x, dz = f.z + 0.5 - p.pos.z, to = atan2(-dx, -dz), off = atan2(sin(to - p.yaw), cos(to - p.yaw)), k = min(1, dt * 1.5) * smoothstep(0, 0.9, t);
    const y = FOOT + (TOP - FOOT) * (0.15 + 0.4 * smoothstep(0, UP, t));
    p.yaw += off * k; p.pitch += (atan2(y - p.pos.y - 1.6, hypot(dx, dz)) - p.pitch) * k;
    this.yaw = p.yaw; this.pitch = p.pitch;
  }

  /** Embers out of the cut, where the fire has just come. */
  private sparks(dt: number, f: NameFace, top: number, much: number): void {
    for (this.spark += dt * 46 * much; this.spark >= 1 && particles.room(0.75); this.spark--) {
      const u = (random() * 2 - 1) * (HALF - 3), y = min(TOP, top - 3 - random() * 9), q = 2.5 + random() * 1.5;
      if (y < FOOT) continue;
      particles.add({ kind: random() < 0.5 ? P.SPARK : P.DOT, x: f.x + 0.5 + f.nx * q + f.nz * u, y, z: f.z + 0.5 + f.nz * q - f.nx * u, vx: f.nx * 0.4 + random() - 0.5, vy: 1.2 + random() * 2.2, vz: f.nz * 0.4 + random() - 0.5,
        life: 2 + random() * 2.5, size: 0.22 + random() * 0.16, r: 1, g: 0.42 + random() * 0.3, b: 0.12, a: 0.9, add: true, lit: LIT.SELF, swirl: 1.2, drag: 0.2, outT: 1 });
    }
    this.spark = min(this.spark, 1);
  }
}
