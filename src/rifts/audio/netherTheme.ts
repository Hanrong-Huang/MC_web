// The Nether: horn, kettledrums, and bells like glass. Five places, one piece:
// all of them at 76 over the same eight chords in D minor, so that one place's
// tune can be handed to the next at the end of a line and nobody hears the join.
// The tide is in the music too: at the ebb a few notes are left standing; as the
// lava comes up the players come in, one bank after another.

import type { Bar, LayeredScore } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';
import { mod12, parseChords, voice } from '../../engine/audio/theory';
import { HOME, sing, tune } from './harmony';
import type { Tune } from './harmony';
import { NETHER_FX, netherPlace } from './netherPlace';
import type { Now, Spot, Theme } from './theme';

export const NETHER_CHORDS = parseChords('Dm | Bb | Gm | Asus4 | Dm | F | Gm | A7sus4', 4);
export const LEADS: Record<Spot, Tune> = {
  glass: tune("2' 6 3' 2' | b7-- 0 | 5 b7 2'- | 3'-- 0 | 2' 6 4' 3' | 1'-- 6 | b7 5 2' b7 | 6---"),
  hearth: tune("2- 4 5 | 4--- | 5. 4_ 2- | 3- 2- | 6- 4 2 | 1'- 6- | b7. 6_ 5- | 6---"),
  moss: tune("6_ 5_ 4_ 5_ 6- | 2'--- | b7_ 6_ 5_ 6_ b7- | 6--- | 2'_ 1'_ 6- 5 | 6--- | 5_ 6_ b7_ 1'_ 2'- | 2'- 6-"),
  bone: tune("2- 1_ 2_ 4 | 2--- | b7,- 2 4 | 3--- | 2 6, 2 4 | 5- 4- | 5 4 2 b7, | 6,---"),
  upflow: tune("2. 2_ 6- | b7. 6_ 4- | 5. 5_ 2'- | 3'- 2'- | 2'. 1'_ 6- | 1'. 6_ 4- | b7 6 5 4 | 3- 2-"),
};
const moved = (b: Bar): number => b.tonic - HOME;
const at8 = (n: number): number => ((n % 8) + 8) % 8;
const chord = (b: Bar): typeof NETHER_CHORDS[number] => NETHER_CHORDS[at8(b.n)];
const over = (b: Bar, low: number): number => low + mod12(chord(b).root - low) + moved(b);
const notes = (b: Bar, low: number, high: number): number[] => {
  const o: number[] = [], pcs = chord(b).pcs;
  for (let m = low; m <= high; m++) if (pcs.includes(mod12(m))) o.push(m + moved(b));
  return o;
};
const BED = ((): number[][] => { const o: number[][] = []; for (const c of NETHER_CHORDS) o.push(voice(c, 3, 58, o[o.length - 1] ?? null)); return o; })();
export const ramp = (v: number, a: number, b: number): number => Math.max(0, Math.min(1, (v - a) / (b - a)));

/** who leads where: instrument, level, octave, and a second one under it */
const VOICES: Record<Spot, [Inst, number, number, Inst?, number?, number?]> = {
  glass: ['bell', 0.5, 1, 'glass', 0.5, 0],
  hearth: ['horn', 0.62, 0],
  moss: ['flute', 0.4, 0],
  bone: ['cello', 0.9, -1],
  upflow: ['brass', 0.52, -1, 'horn', 0.5, -1],
};

function road(now: Now): LayeredScore {
  let lead = now.lead;
  return {
    id: 'nether', bpm: 76, meter: 4, phrase: 4, needs: [...CALM, ...FIGHT],
    layers: [
      { id: 'bed', from: 0, until: now.lean ? 0.4 : 0.7, level: 1.5, fader: 1, play: (b) => {
        BED[at8(b.n)].forEach((m, i) => { if (i < 1 || !now.lean || (i < 2 && b.n % 2 === 0)) b.put(i * 0.1, 'pad', m + moved(b), 0.28 - i * 0.03, 3.7, [-0.35, 0.35, 0][i]); });
        b.put(0, 'bass', over(b, 36), 0.18, 3.7, 0);
      } },
      { id: 'lead', from: 0, level: 0.85, fader: 1, play: (b) => {
        // the next one takes it up where a line begins
        if (b.n % 4 === 0) lead = now.lead;
        // at the ebb it leaves every other line to the wind
        if (now.tide < 0.3 && b.n % 16 > 7) return;
        const k = at8(b.n), [i, v, oct, i2, v2, oct2] = VOICES[lead];
        sing(b, LEADS[lead], k, i, v, { oct, pan: -0.1 });
        if (i2 && !(now.lean && (i2 === 'glass' || now.danger > 0.4))) sing(b, LEADS[lead], k, i2, v2!, { oct: oct2, pan: 0.15 });
        if (lead === 'upflow') { b.put(0, 'timp', over(b, 43), 0.5, 1); b.put(1.5, 'timp', over(b, 43), 0.3, 0.6); }
      } },
      // glass, a long way off
      { id: 'glint', from: 0, until: now.lean ? 0.35 : 0.6, level: 0.9, fader: 1, play: (b) => {
        const row = notes(b, 76, 93);
        const at = [[0.5, 2.5], [1.5], [0, 3], [2]][b.n & 3];
        at.forEach((t, i) => (now.lean && i ? undefined : b.put(t, 'bell', row[(b.n * 5 + i * 2) % row.length], 0.2, 1.5, i ? 0.55 : -0.55)));
      } },
      // --- the tide ---------------------------------------------------------------
      { id: 'rise', from: 0, until: now.lean ? 0.5 : 1, level: 1.1, fader: 0, play: (b) => {
        b.put(0, 'celli', over(b, 38), 0.38, 3.8, -0.25);
        if (!now.lean) b.put(0, 'celli', over(b, 38) + 7 - (chord(b).pcs.includes(mod12(chord(b).root + 7)) ? 0 : 7), 0.26, 3.8, -0.1);
        b.put(0, 'basses', over(b, 33), 0.34, 3.8, 0.1);
      } },
      { id: 'swell', from: 0, level: 0.9, fader: 0, play: (b) => {
        // a wave to every two bars
        const m = over(b, 43);
        if (b.n % 2 === 0) { b.put(0, 'bdrum', 36, 0.62, 2); b.put(0, 'timp', m, 0.6, 1.5); }
        else { b.put(2, 'roll', m, 0.34, 1.9); b.put(3.5, 'bdrum', 36, 0.34, 1); }
      } },
      { id: 'horns', from: 0, level: 0.95, fader: 0, play: (b) => {
        const row = notes(b, 50, 64);
        b.put(0, 'horn', row[0], 0.5, 3.7, 0.25);
        if (!now.lean) b.put(0.05, 'horn', row[Math.min(2, row.length - 1)], 0.42, 3.6, -0.25);
        if (b.n % 4 === 3) b.put(2, 'brass', over(b, 45), 0.5, 0.6, 0.1);
      } },
      { id: 'flood', from: 0, until: now.lean ? 0.8 : 1, level: 0.85, fader: 0, play: (b) => {
        const row = notes(b, 62, 79);
        b.put(0, 'trem', row[0], 0.34, 3.8, 0.3);
        if (!now.lean) b.put(0, 'trem', row[1], 0.3, 3.8, -0.3);
        for (const [t, m, v] of [[0, 36, 0.7], [1, 41, 0.34], [1.5, 38, 0.44], [2, 36, 0.56], [3, 41, 0.36], [3.5, 43, 0.44]]) b.put(t, 'tom', m, v, 0.5, (m - 39) * 0.09);
        if (b.n % 8 === 0) b.put(0, 'gong', 40, 0.26, 6);
      } },

      // --- trouble ------------------------------------------------------------------
      { id: 'skins', from: 0.2, full: 0.55, level: 0.76, play: (b) => {
        for (const [s, m, v] of [[0, 36, 0.78], [3, 41, 0.36], [6, 38, 0.52], [8, 36, 0.58], [10, 43, 0.32], [12, 38, 0.46], [14, 41, 0.44], ...(b.n % 4 === 3 ? [[13, 41, 0.4], [15, 36, 0.6]] : [])]) b.put(s / 4, 'tom', m, v, 0.4, (m - 39) * 0.09);
        for (const s of now.lean ? [4, 12] : [2, 4, 10, 12]) b.put(s / 4, 'anvil', 60, s % 8 === 4 ? 0.2 : 0.1, 0.4, 0.35);
      } },
      { id: 'low', from: 0.42, full: 0.65, level: 0.8, play: (b) => {
        const r = over(b, 38);
        [0, 0, 12, 0, 0, 12, 0, 12].forEach((o, i) => { if (!now.lean || i % 2 === 0) b.put(i * 0.5, 'celli', r + o, i % 3 === 0 ? 0.56 : 0.38, 0.42, -0.25); });
        b.put(0, 'basses', r > 43 ? r - 12 : r, 0.42, 3.6, 0.15);
      } },
      { id: 'run', from: 0.5, full: 0.78, level: 0.72, play: (b) => {
        const row = notes(b, 50, 70);
        for (let s = 0; s < 16; s++) if (!now.lean || s % 2 === 0) b.put(s / 4, 'spic', row[[0, 2, 1, 3, 2, 1, 3, 2][s % 8] % row.length], s % 4 === 0 ? 0.56 : 0.32, 0.2, s % 2 ? 0.35 : -0.35);
      } },
      { id: 'wall', from: 0.7, full: 0.9, level: 0.7, play: (b) => {
        sing(b, LEADS.hearth, at8(b.n), 'brass', 0.62, { oct: -1, legato: 0.6, pan: 0.2 });
        b.put(0, 'trem', notes(b, 64, 78)[0], 0.3, 3.8, -0.3);
        b.put(0, 'timp', over(b, 43), 0.64, 1);
      } },
    ],
    cues: { start: (b) => {
      b.put(0, 'tom', 36, 0.8, 1);
      b.put(0, 'anvil', 60, 0.24, 1, 0.2);
      b.put(0, 'basses', 38 + moved(b), 0.44, 2.4, 0.1);
      b.put(0.5, 'tom', 41, 0.46, 1, -0.3);
    } },
  };
}

const CALM = ['pad', 'bass', 'bell', 'glass', 'horn', 'flute', 'cello', 'timp', 'brass'] as const;
const FIGHT = ['tom', 'bdrum', 'anvil', 'celli', 'basses', 'spic', 'trem', 'roll', 'gong'] as const;

export const NETHER: Theme = {
  road, gain: 1.6, space: 'nether',
  calm: CALM, fight: FIGHT, fx: NETHER_FX,
  faders(now, set) {
    const t = now.tide, secs = 4, room = 1 - 0.4 * now.danger; // (in a fight the tide leaves the drums their place)
    set('bed', 0.55 + 0.45 * ramp(t, 0.05, 0.4), secs);
    set('lead', 1, 2);
    set('glint', 1 - 0.5 * ramp(t, 0.6, 1), secs);
    set('rise', ramp(t, 0.12, 0.4) * room, secs);
    set('swell', ramp(t, 0.35, 0.6) * room, secs);
    set('horns', ramp(t, 0.55, 0.8) * room, secs);
    set('flood', ramp(t, 0.78, 1) * room, secs);
  },
  place: netherPlace,
};
