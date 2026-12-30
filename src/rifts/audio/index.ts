// What a rift sounds like: its own effects, its place and its music. The
// main world's music and ambience step back while one of these is on.

import type { AudioEngine } from '../../engine/Audio';
import type { RiftId } from '../ids';

export type RiftSfx =
  | 'swish' | 'sweep' | 'hit' | 'hitHeavy' | 'dive' | 'slam' | 'flip' | 'flipBack' | 'flipDud' | 'camp' | 'retry' | 'beaten'
  | 'warn' | 'block' | 'gate' | 'title';
export interface SfxAt { /** semitones up */ pitch?: number; vol?: number; /** where it happens: fades and pans with distance */ x?: number; y?: number; z?: number }

/** How the moment feels, for the music. */
export interface Mood { part: number; /** creatures after the player */ foes: number; /** 0 calm to 1 desperate */ heat: number; boss: number; camp: boolean }

export class RiftAudio {
  constructor(private engine: AudioEngine, readonly id: RiftId) {}
  enter(): void { /* music and ambience come in */ }
  leave(): void { /* and go */ }
  update(dt: number, m: Mood, ear: { x: number; y: number; z: number; yaw: number }): void { void dt; void m; this.ear = ear; }
  private ear = { x: 0, y: 0, z: 0, yaw: 0 };

  sfx(name: RiftSfx, at: SfxAt = {}): void {
    let v = at.vol ?? 1;
    if (at.x !== undefined) v *= Math.max(0, 1 - Math.hypot(at.x - this.ear.x, (at.y ?? 0) - this.ear.y, (at.z ?? 0) - this.ear.z) / 28);
    if (v <= 0.02) return;
    const e = this.engine;
    switch (name) {
      case 'hit': case 'hitHeavy': e.play('hit', v); break;
      case 'camp': case 'title': e.play('advancement', v); break;
      case 'slam': case 'beaten': e.play('explode', v * 0.4); break;
      case 'flipDud': case 'block': e.play('fail', v * 0.6); break;
      case 'warn': e.play('fuse', v * 0.4); break;
      default: e.play('whoosh', v);
    }
  }
}
