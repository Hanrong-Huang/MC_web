// Where are we, as far as the music is concerned? The probe's readings flicker
// (a step over a biome border, a head bobbing in the water, one block of sky in
// a cave mouth), so each part of the answer only changes once the new reading
// has held for a while, and going straight back takes longer still. Pure logic.

import type { DayPart } from '../AudioMusic';

export type Ground = 'surface' | 'cave' | 'nether' | 'underwater';
export type Sky = 'dry' | 'rain' | 'storm';
export interface Scene { ground: Ground; place: string; part: DayPart; sky: Sky }
export type SceneField = keyof Scene;

/** seconds a new reading has to hold before it counts */
const HOLD: Record<SceneField, number> = { ground: 3.5, place: 13, part: 4, sky: 6 };
/** how long after a change its opposite needs more patience, and how much more */
const BACK = 60, PATIENCE = 2.6;

interface Track { want: string; since: number; was: string; at: number }

export class SceneKeeper {
  scene: Scene;
  private tracks: Record<SceneField, Track>;

  constructor(first: Scene, now: number) {
    this.scene = { ...first };
    const t = (v: string): Track => ({ want: v, since: now, was: '', at: -1e9 });
    this.tracks = { ground: t(first.ground), place: t(first.place), part: t(first.part), sky: t(first.sky) };
  }

  private hold(k: SceneField, to: string, now: number): number {
    const tr = this.tracks[k];
    let h = HOLD[k];
    if (k === 'ground') h = to === 'nether' || this.scene.ground === 'nether' ? 0.4 : to === 'surface' && this.scene.ground === 'underwater' ? 2.5 : h;
    return tr.was === to && now - tr.at < BACK && h > 1 ? h * PATIENCE : h;
  }

  /** Feed a reading; returns what changed, if anything did. */
  update(now: number, read: Scene): SceneField[] | null {
    let out: SceneField[] | null = null;
    for (const k of ['ground', 'place', 'part', 'sky'] as SceneField[]) {
      const tr = this.tracks[k], v = read[k];
      if (v === this.scene[k]) { tr.want = v; tr.since = now; continue; }
      if (v !== tr.want) { tr.want = v; tr.since = now; }
      if (now - tr.since < this.hold(k, v, now)) continue;
      tr.was = this.scene[k];
      tr.at = now;
      (this.scene as unknown as Record<string, string>)[k] = v;
      (out ??= []).push(k);
      if (k !== 'ground') continue;
      // through a door into another kind of world: everything else about it counts at once
      for (const j of ['place', 'part', 'sky'] as SceneField[]) {
        (this.scene as unknown as Record<string, string>)[j] = read[j];
        this.tracks[j] = { want: read[j], since: now, was: '', at: -1e9 };
      }
      return out;
    }
    return out;
  }
}

const SCALE = [0, 2, 4, 5, 7, 9, 11];
/** An open chord (root, fifth, ninth) whose notes belong to both of two scales,
 *  leaning toward the key it leads to: what a neutral pad holds between two
 *  pieces. `a`, `b` name the scales by their major key; `home` is the new tonic. */
export function common(a: number, b: number, home: number): [number, number, number] {
  const m = (n: number): number => ((n % 12) + 12) % 12;
  const inA = new Set(SCALE.map((x) => m(x + a))), inB = new Set(SCALE.map((x) => m(x + b)));
  let best: [number, number, number] = [m(home), m(home + 7), m(home + 14)], score = -1;
  for (let q = 0; q < 12; q++) {
    const ch: [number, number, number] = [q, m(q + 7), m(q + 2)];
    let s = 0;
    for (const n of ch) s += (inA.has(n) ? 2 : 0) + (inB.has(n) ? 2 : 0);
    s += q === m(home) ? 1 : q === m(home + 7) || q === m(home + 5) ? 0.6 : 0;
    if (s > score) { score = s; best = ch; }
  }
  return best;
}
