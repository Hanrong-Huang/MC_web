// What the abilities sound like outside their rifts: air and roof tiles for
// turning over, a wet brush, an escapement running backwards, wool and wood for
// growing and shrinking. Made with the engine's own instruments, short and dry.

import type { AudioEngine } from '../engine/Audio';

export type AbilitySound = 'raise' | 'over' | 'down' | 'slam' | 'back' | 'paint' | 'blade' | 'loop' | 'grip' | 'lift' | 'dwarf' | 'squeak' | 'small' | 'big' | 'found' | 'ready' | 'aim' | 'pick';

export function sound(audio: AudioEngine, name: AbilitySound, step = 0, vol = 1): void {
  const k = audio.kit();
  if (!k || !k.soundOn()) return;
  const e = k.open(name === 'pick' || name === 'aim' || name === 'ready' ? 'ui' : 'sfx', vol);
  if (!e) return;
  const v = 0.96 + Math.random() * 0.08;
  const tiles = (at: number, n: number, spread: number, loud: number): void => {
    for (let i = 0; i < n; i++) { const f = 900 + Math.random() * 1500; k.tn(e, { at: at + spread * (i + Math.random()) / n, dur: 0.05, f, f1: f * 0.93, vol: loud * (1 - i / (n * 1.5)), attack: 0.001 }); }
  };
  const tick = (at: number, f: number, loud: number): void => {
    k.nz(e, { at, dur: 0.012, vol: loud, type: 'bandpass', f: f * 1.6, q: 2 });
    k.tn(e, { at, dur: 0.035, f, f1: f * 0.9, vol: loud * 0.7, attack: 0.001, type: 'triangle' });
  };
  switch (name) {
    case 'raise': k.nz(e, { dur: 0.07, vol: 0.12, color: 'pink', type: 'bandpass', f: 900, f1: 1500, q: 1, attack: 0.02 }); break;
    case 'over': case 'down': {
      const up = name === 'over';
      k.nz(e, { dur: 0.34, vol: 0.42, color: 'pink', type: 'bandpass', f: (up ? 420 : 1500) * v, f1: (up ? 1700 : 380) * v, q: 1.1, attack: 0.09 });
      k.tn(e, { dur: 0.3, f: up ? 130 : 220, f1: up ? 230 : 120, vol: 0.12, attack: 0.06 });
      tiles(0.05, 5, 0.22, 0.05);
      break;
    }
    case 'slam': {
      const h = 1 + step * 0.32;
      k.nz(e, { dur: 0.05, vol: 0.5, type: 'bandpass', f: 1500, q: 0.8 });
      k.nz(e, { dur: 0.22 + step * 0.06, vol: 0.95 * h, color: 'pink', type: 'lowpass', f: 900 - step * 130, f1: 240, q: 0.7, attack: 0.003 });
      k.tn(e, { dur: 0.3 + step * 0.1, f: 118 - step * 16, f1: 42, vol: 0.55 * h, attack: 0.003 });
      k.tn(e, { dur: 0.14, f: 430 - step * 45, f1: 230, vol: 0.28 * h, attack: 0.002, type: 'triangle' });
      // (the bell in it: it speaks up with the third)
      for (const [q, l] of [[1, 0.1], [2.76, 0.045], [5.4, 0.02]]) k.tn(e, { at: 0.01, dur: 0.5 + step * 0.45, f: 196 * q, vol: l * (0.5 + step * 0.55), attack: 0.002 });
      tiles(0.04, 6 + step * 3, 0.3, 0.06);
      break;
    }
    case 'back':
      k.nz(e, { dur: 0.42, vol: 0.22, color: 'pink', type: 'bandpass', f: 500, f1: 1900, q: 1.4, attack: 0.3 });
      for (let i = 0; i < 7; i++) tick(0.4 * (1 - (1 - i / 7) ** 1.7), 1250 + i * 110, 0.2 + i * 0.02);
      break;
    case 'paint':
      k.nz(e, { dur: 0.36, vol: 0.34, color: 'pink', type: 'bandpass', f: 1500 * v, f1: 620 * v, q: 0.9, attack: 0.05 });
      k.nz(e, { at: 0.05, dur: 0.24, vol: 0.12, type: 'bandpass', f: 3400, f1: 2300, q: 1.6, attack: 0.05 });
      for (const at of [0.2, 0.29, 0.33]) k.tn(e, { at, dur: 0.05, f: 520 + Math.random() * 500, f1: 900, vol: 0.09, attack: 0.004 });
      break;
    case 'lift':
      // a brush's stroke the wrong way round, and drops that run up
      k.nz(e, { dur: 0.55, vol: 0.4, color: 'pink', type: 'bandpass', f: 380 * v, f1: 1900 * v, q: 1, attack: 0.3 });
      k.tn(e, { dur: 0.5, f: 92, f1: 176, vol: 0.2, attack: 0.12 });
      for (let i = 0; i < 6; i++) k.tn(e, { at: 0.12 + i * 0.075, dur: 0.06, f: 380 + i * 95, f1: 520 + i * 130, vol: 0.07, attack: 0.005 });
      break;
    case 'grip':
      // four small pads on stone; over to the ceiling, a little tuck of air with it
      for (const at of step ? [0, 0.04, 0.09, 0.13] : [0, 0.05]) k.nz(e, { at, dur: 0.03, vol: 0.09, color: 'pink', type: 'bandpass', f: 1500 * v + Math.random() * 500, q: 1.6, attack: 0.002 });
      if (step) k.nz(e, { dur: 0.22, vol: 0.12, color: 'pink', type: 'bandpass', f: 500, f1: 1200, q: 1, attack: 0.08 });
      break;
    case 'dwarf':
      k.nz(e, { dur: 0.32, vol: 0.32, color: 'pink', type: 'bandpass', f: 1300, f1: 2600, q: 1.2, attack: 0.05 });
      for (let i = 0; i < 4; i++) k.tn(e, { at: i * 0.07, dur: 0.09, f: 420 * 1.28 ** i, f1: 470 * 1.28 ** i, vol: 0.1, attack: 0.006, type: 'triangle' });
      break;
    case 'squeak': {
      const f = 1250 + Math.random() * 500;
      k.tn(e, { dur: 0.07, f, f1: f * 1.5, vol: 0.13, attack: 0.006, type: 'triangle' });
      k.tn(e, { at: 0.07, dur: 0.08, f: f * 1.45, f1: f * 0.9, vol: 0.09, attack: 0.004, type: 'triangle' });
      k.nz(e, { dur: 0.06, vol: 0.18, color: 'pink', type: 'lowpass', f: 700, q: 0.8 });
      break;
    }
    case 'blade':
      k.nz(e, { dur: 0.32, vol: 0.55, color: 'pink', type: 'bandpass', f: 700 * v, f1: 3300 * v, q: 1.2, attack: 0.2 });
      k.nz(e, { at: 0.24, dur: 0.16, vol: 0.4, color: 'pink', type: 'bandpass', f: 2600 * v, f1: 700, q: 1, attack: 0.008 });
      for (let i = 0; i < 4; i++) tick(0.05 + i * 0.06, 1500 - i * 120, 0.12);
      break;
    case 'loop':
      k.nz(e, { dur: 0.22, vol: 0.7, color: 'pink', type: 'bandpass', f: 1400, f1: 420, q: 0.8, attack: 0.004 });
      k.tn(e, { dur: 0.2, f: 190, f1: 80, vol: 0.3, attack: 0.003 });
      break;
    case 'small': case 'big': {
      const s = name === 'small';
      k.tn(e, { dur: 0.32, f: s ? 420 : 170, f1: s ? 900 : 90, vol: 0.2, attack: 0.02, type: 'triangle' });
      k.nz(e, { dur: s ? 0.26 : 0.34, vol: s ? 0.26 : 0.6, color: 'pink', type: 'bandpass', f: s ? 700 : 900, f1: s ? 2200 : 260, q: 0.9, attack: s ? 0.06 : 0.02 });
      if (!s) k.tn(e, { at: 0.05, dur: 0.26, f: 96, f1: 48, vol: 0.34, attack: 0.02 });
      break;
    }
    case 'found': k.tn(e, { dur: 0.11, f: 520, f1: 640, vol: 0.14, attack: 0.004, type: 'triangle' }); k.tn(e, { at: 0.1, dur: 0.16, f: 390, f1: 370, vol: 0.13, attack: 0.004, type: 'triangle' }); break;
    case 'ready': k.tn(e, { dur: 0.16, f: 784, vol: 0.05, attack: 0.004 }); k.tn(e, { at: 0.06, dur: 0.2, f: 1175, vol: 0.04, attack: 0.004 }); break;
    case 'aim': tick(0, 1250, 0.05); break;
    case 'pick': tick(0, 1700, 0.13); k.tn(e, { at: 0.03, dur: 0.12, f: 590, f1: 580, vol: 0.05, attack: 0.004 }); break;
  }
  k.seal(e);
}
