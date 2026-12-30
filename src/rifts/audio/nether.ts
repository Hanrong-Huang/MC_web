// The Nether's sound, for whoever builds it: one piece of music that is handed
// from place to place, and a tide that brings its players in.
//
//   const sound = new NetherAudio(engine);   (NetherAudio.preload(engine, 'nether') ahead of it)
//   sound.enter() / sound.leave()            as with a rift
//   sound.update(dt, mood, ear)              every frame; Mood as in index.ts (foes, heat, hp ...)
//   sound.place('glass' | 'hearth' | 'moss' | 'bone' | 'upflow')   as often as you like
//   sound.tide(0..1)                         how high the lava stands
//   sound.call()                             thirty seconds before it rises
//   sound.pillar(n, at)                      glass pillar n (0..7, low to high) is trodden on
//   sound.melody([n, n, ...])                the wind hums those pillars; answers how long it takes (s)

import type { AudioEngine } from '../../engine/Audio';
import { RiftAudio } from './index';
import type { Mood, SfxAt } from './index';
import type { Spot, Theme } from './theme';

const ROOMS: Record<Spot, Theme['space']> = { glass: 'glass', hearth: 'woods', moss: 'cave', bone: 'cavern', upflow: 'nether' };
/** walking to and fro over a border changes nothing: the music follows only once you have stayed */
const STAY = 3;

export class NetherAudio extends RiftAudio {
  private stayed = 0;
  private roomOf: Spot | null = null;

  constructor(engine: AudioEngine) { super(engine, 'nether'); }

  place(spot: Spot): void { if (spot !== this.now.spot) { this.now.spot = spot; this.stayed = 0; } }

  tide(v: number): void { this.now.tide = Math.max(0, Math.min(1, v)); }

  override update(dt: number, m: Mood, ear: { x: number; y: number; z: number; yaw: number }): void {
    this.stayed += dt;
    if (this.stayed > STAY) this.now.lead = this.now.spot;
    if (this.stayed > 1 && this.roomOf !== this.now.spot) { this.roomOf = this.now.spot; this.room(ROOMS[this.now.spot], 4); }
    super.update(dt, m, ear);
  }

  call(at: SfxAt = {}): void { this.sfx('tideCall', at); }

  pillar(n: number, at: SfxAt = {}): void { this.sfx('pillar', { ...at, pitch: n }); }

  melody(steps: readonly number[], gap = 0.62): number {
    steps.forEach((n, i) => this.sfx('hum', { pitch: n, in: 0.05 + i * gap }));
    return steps.length * gap;
  }
}
