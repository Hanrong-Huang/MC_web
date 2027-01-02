// What a place's air is made of: beds that are always there, and small scenes
// far off, one at a time, somewhere around you, never at a fixed interval. And
// the hum a boss is never without.

import type { Bed } from '../../engine/audio/Beds';
import type { Kit } from '../../engine/audio/Guest';
import type { Ev } from '../../engine/audio/Synth';
import type { Now, Place, Voice } from './theme';

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** One small scene. `lp`: how far away it sounds (the highs that are left); `alone`:
 *  false for one so small that it may happen under another; `if`: only in such a moment. */
export interface Far { id: string; every: [number, number]; vol: number; lp: [number, number]; alone?: boolean; when?(now: Now): boolean; play(k: Kit, e: Ev): void }

export interface Air {
  far: readonly Far[];
  /** set the beds: `on` 0..1, `tc` how quickly to follow */
  beds(k: Kit, on: number, now: Now, tc: number): void;
  names: readonly string[];
  /** what the boss does behind its door, from a quarter of the way there */
  stir?(k: Kit, e: Ev, near: number): void;
}

/** A place from its beds and its scenes. In a fight the scenes grow rare. */
export const placeOf = (a: Air) => (k: Kit, air: AudioNode): Place => {
  const next = a.far.map((f) => rand(0.5, 1) * f.every[1] * 0.45);
  let bedT = 0, tidyT = 5, crowd = 0, stirT = 4, was = 0;
  return {
    tick(dt, now, still) {
      const live = k.soundOn();
      if (still === 1 && was !== 1) bedT = 0;
      was = still;
      if ((bedT -= dt) <= 0) { bedT = 0.25; a.beds(k, live ? 1 - still : 0, now, still === 1 ? 0.1 : 0.8); }
      if ((tidyT -= dt) <= 0) { tidyT = 2; k.tidy(); }
      if (a.stir && live && still < 1 && now.omen > 0.25 && (stirT -= dt) <= 0) {
        stirT = rand(6, 10) - 2.5 * now.omen;
        const e = k.open('amb', 0.2 + 0.5 * now.omen, { to: air, pan: rand(-0.7, 0.7), lp: 700 + 2200 * now.omen });
        if (e) { a.stir(k, e, now.omen); k.seal(e); }
      }
      if (!live || still > 0.75) return;
      const rate = dt * (now.danger > 0.2 ? 0.3 : 1) * (1 - still);
      crowd = Math.max(0, crowd - dt);
      for (let i = 0; i < a.far.length; i++) {
        const f = a.far[i];
        if ((next[i] -= rate) > 0) continue;
        if (f.when && !f.when(now)) { next[i] = rand(1, 3); continue; }
        if (crowd > 0 && f.alone !== false) { next[i] = rand(0.5, 2.5); continue; }
        next[i] = rand(...f.every);
        const e = k.open('amb', f.vol * 1.35, { to: air, pan: rand(-0.95, 0.95), lp: rand(...f.lp) * (Math.random() < 0.4 ? 0.7 : 1) });
        if (!e) continue;
        f.play(k, e);
        k.seal(e);
        if (f.alone !== false) crowd = 1.6;
      }
    },
    leave(fade) { for (const n of a.names) k.bedStop(n, fade); },
  };
};

/** A slow swing on a parameter, for beds. */
export function swing(k: Kit, b: Bed, rate: number, depth: number, to: AudioParam, type: OscillatorType = 'sine'): void {
  const o = k.ctx.createOscillator(), g = k.ctx.createGain();
  o.type = type;
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g).connect(to);
  o.start();
  b.srcs.push(o);
  b.nodes.push(g);
}

/** A boss's hum. `tones`: Hz, level, wave (keep something between 300 and 900: a
 *  phone plays nothing lower). `rub`: noise around Hz, its level, how often a
 *  second it catches. `beat`: how fast the whole of it swells. */
export const hum = (level: number, tones: readonly [number, number, OscillatorType][], rub: [number, number, number], beat: number, depth = 0.3): Voice => ({
  level, build: (k, into, b) => {
    const { ctx } = k, mix = ctx.createGain();
    mix.gain.value = 1 - depth;
    mix.connect(into);
    b.nodes.push(mix);
    swing(k, b, beat, depth, mix.gain);
    for (const [f, v, type] of tones) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.value = v;
      o.connect(g).connect(mix);
      o.start();
      swing(k, b, 0.19 + f * 0.0007, f * 0.012, o.frequency);
      b.srcs.push(o);
      b.nodes.push(g);
    }
    const src = k.loopSrc('pink', 0.7), bp = k.filt('bandpass', rub[0], 1.6), g = ctx.createGain();
    g.gain.value = rub[1];
    src.connect(bp).connect(g).connect(mix);
    swing(k, b, rub[2], rub[1] * 0.55, g.gain);
    b.srcs.push(src);
    b.nodes.push(bp, g);
  },
});
