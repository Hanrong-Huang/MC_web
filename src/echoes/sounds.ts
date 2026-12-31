// The echoes' own sounds, made with the engine's instruments: a bell far off at
// midnight, the tread of somebody huge, a crane's call, and a few bars of a
// rift's own tune when its first change appears.

import type { AudioEngine } from '../engine/Audio';
import type { RiftId } from '../rifts/ids';

/** One stroke of the far bell. `near` 0 (far away) .. 1 (you stand under it). */
export function farBell(audio: AudioEngine, near: number, pan: number, at = 0): void {
  const k = audio.kit();
  if (!k || !k.soundOn()) return;
  const e = k.open('amb', 0.22 + 0.5 * near, { pan, lp: 700 + 6000 * near * near, at: k.ctx.currentTime + 0.01 + at });
  if (!e) return;
  const f = 146.8; // (D, the note every rift's tune comes home to)
  for (const [m, v, d] of [[0.5, 0.2, 6.5], [1, 0.36, 6], [1.004, 0.2, 5], [1.19, 0.15, 4], [1.5, 0.1, 3], [2, 0.24, 3.4], [2.52, 0.1, 2], [3.01, 0.1, 1.6], [4.18, 0.06, 1]]) k.tn(e, { dur: d, f: f * m, vol: v, attack: 0.004 + 0.02 * (1 - near) });
  k.nz(e, { dur: 0.14, vol: 0.7 * near, color: 'pink', type: 'bandpass', f: 620, f1: 380, q: 0.8 });
  k.seal(e);
}

/** A foot the size of a cart comes down somewhere in the mist. */
export function tread(audio: AudioEngine, vol: number, pan: number): void {
  const k = audio.kit();
  if (!k || !k.soundOn() || vol < 0.02) return;
  const e = k.open('amb', vol, { pan });
  if (!e) return;
  k.tn(e, { dur: 0.7, f: 62, f1: 27, vol: 0.9, attack: 0.012 });
  k.tn(e, { dur: 0.28, f: 118, f1: 55, vol: 0.4, attack: 0.006, type: 'triangle' });
  k.nz(e, { dur: 0.5, vol: 0.8, color: 'pink', type: 'lowpass', f: 420, f1: 120, q: 0.6, attack: 0.02 });
  k.nz(e, { at: 0.08, dur: 0.6, vol: 0.12, color: 'pink', type: 'bandpass', f: 2400, f1: 900, q: 0.7, attack: 0.1 });
  k.seal(e);
}

/** Two notes through the nose. */
export function craneCall(audio: AudioEngine, vol: number, pan: number): void {
  const k = audio.kit();
  if (!k || !k.soundOn() || vol < 0.02) return;
  const e = k.open('mob', vol, { pan });
  if (!e) return;
  for (const [at, p] of [[0, 392], [0.2, 523]]) k.vox(e, { at, dur: 0.2, vol: 0.6, pitch: [p, p * 1.12, p * 1.04], attack: 0.03, release: 0.09, rough: [34, 40], formants: [[[900], 5, 1], [[2100], 7, 0.7]], breath: 0.12 });
  k.seal(e);
}

/** Where a sound sits between the ears. */
export const panOf = (p: { x: number; z: number }, yaw: number, x: number, z: number): number => {
  const dx = x - p.x, dz = z - p.z;
  return Math.max(-0.8, Math.min(0.8, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, Math.hypot(dx, dz))));
};

/** A few bars of a rift's tune over the main world, then its own music again. */
export class Phrase {
  private on: { update(dt: number, m: { part: number; foes: number; heat: number; boss: null; camp: boolean }, ear: { x: number; y: number; z: number; yaw: number }): void; leave(): void } | null = null;
  private t = 0;
  private gone = false;
  constructor(private audio: AudioEngine) {}
  async play(id: RiftId, secs = 9): Promise<void> {
    try {
      const { RiftAudio } = await import('../rifts/audio');
      if (this.gone || this.on) return;
      const a = new RiftAudio(this.audio, id);
      a.enter();
      this.on = a; this.t = secs;
    } catch { /* (without it, then) */ }
  }
  get playing(): boolean { return !!this.on; }
  update(dt: number, ear: { x: number; y: number; z: number; yaw: number }): void {
    if (!this.on) return;
    this.on.update(dt, { part: 1, foes: 0, heat: 0, boss: null, camp: false }, ear);
    if ((this.t -= dt) <= 0) this.stop();
  }
  /** (also at once, when a rift is entered: its own sound takes the place) */
  stop(): void { this.on?.leave(); this.on = null; }
  dispose(): void { this.gone = true; this.stop(); }
}
