// The Unfinished World has no theme of its own: every part plays the one of the
// rift it recalls, the boss a different one in each of its four stages, and in
// the last stretch all four together, as they were written to be (together.ts).
// What each of them does is theirs (city, ink, clock, giant); this only chooses.

import type { Kit } from '../../engine/audio/Guest';
import type { Layer, LayeredScore } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';
import { CITY } from './city';
import { cityBoss } from './cityBoss';
import { CLOCK } from './clock';
import { hum } from './far';
import { FX, type Fx, type FxTable } from './fx';
import { GIANT } from './giant';
import { INK } from './ink';
import type { Now, Place, Theme } from './theme';
import { fourTogether } from './together';

/** `Now.tune`: 0 ink, 1 clocktower, 2 city, 3 giant, 4 the empty yard, 5 the world finished */
const PARTS: readonly Theme[] = [INK, CLOCK, CITY, GIANT];
/** the boss's stages, and which of its own three each theme plays there */
const STAGES: readonly [Theme, number][] = [[CITY, 0], [INK, 1], [CLOCK, 2], [GIANT, 2]];
const FOUR_NEEDS: readonly Inst[] = fourTogether().needs as Inst[];

// phases 0 to 2 are the calm afterwards, 3 the last stretch, 4 the block it holds out
const BPM = [92, 92, 92, 126, 92] as const;
let made: LayeredScore | null = null;
/** the four, with the drums only where there is still a fight */
function four(now: Now): LayeredScore {
  if (made) return made;
  const s = fourTogether(), floor = s.layers.find((l) => l.id === 'floor')!;
  const only = (id: string, phases: readonly number[] | undefined, keep: (i: Inst) => boolean): Layer =>
    ({ ...floor, id, phases, play: (b) => floor.play({ ...b, put: (at, i, m, v, d, p, x) => { if (keep(i)) b.put(at, i, m, v, d, p, x); } }) });
  const drum = (i: Inst): boolean => i === 'tom' || i === 'bdrum';
  return made = { ...s, bpm: BPM, layers: [...s.layers.filter((l) => l !== floor), only('floor', undefined, (i) => !drum(i)), only('drums', [3], drum)], ends: cityBoss(now).ends };
}

const isFour = (n: Now): boolean => (n.act ? n.act > 3 : n.tune > 4);
const of = (n: Now): Theme => (n.act ? STAGES[Math.max(0, Math.min(3, n.stage - 1))][0] : PARTS[n.tune] ?? (n.tune > 4 ? CITY : INK));
/** where it is now, and what comes next: only those are kept in memory */
let here: Theme = INK, next: Theme = CITY;
let all = false;

/** a wooden block on a wooden block */
const block = ({ k, e }: Fx, at: number, f: number, v: number): void => { k.knock(e, at, f, v, 0.05); k.knock(e, at, f * 2.7, v * 0.35, 0.02); k.nz(e, { at, dur: 0.012, vol: v * 0.5, type: 'bandpass', f: f * 4, q: 1.3 }); };
/** chalk on a board */
const scrawl = ({ k, e }: Fx, at: number, dur: number, v: number): void => { k.nz(e, { at, dur, vol: v, type: 'bandpass', f: 3100, f1: 4300, q: 2.4, attack: dur * 0.3 }); k.nz(e, { at, dur, vol: v * 0.7, color: 'pink', type: 'bandpass', f: 1300, f1: 1900, q: 1.2, attack: dur * 0.3 }); };
/** blows here are built: a row of blocks goes up, and comes down again */
const BUILT: FxTable = {
  swish: { gain: 1.1, gap: 0.05, build: (x) => { const p = 0.94 + x.turn(3) * 0.06; scrawl(x, 0, 0.11, 0.22); for (let i = 0; i < 3; i++) block(x, 0.025 + i * 0.032, (430 + i * 70) * p, 0.34 + i * 0.06); } },
  sweep: { gain: 1.1, gap: 0.05, build: (x) => {
    scrawl(x, 0, 0.2, 0.26); for (let i = 0; i < 6; i++) block(x, 0.02 + i * 0.033, 360 + i * 52, 0.3 + i * 0.03);
    x.k.nz(x.e, { dur: 0.28, vol: 0.5, color: 'pink', type: 'bandpass', f: 380, f1: 1300, q: 1, attack: 0.12 });
  } },
  hit: { gain: 0.45, gap: 0.03, build: (x) => { FX.hit!.build(x); block(x, 0.012, 380, 0.6); block(x, 0.1, 520, 0.34); block(x, 0.17, 610, 0.2); } },
  hitHeavy: { gain: 0.5, gap: 0.05, build: (x) => { FX.hitHeavy!.build(x); block(x, 0.01, 260, 0.9); let at = 0.11; for (let i = 0; i < 6; i++) { block(x, at, 340 + ((i * 5) % 4) * 70, 0.5 * Math.pow(0.78, i)); at += 0.085 * Math.pow(0.84, i); } } },
  heave: { gain: 1.05, gap: 0.05, build: (x) => {
    for (let i = 0; i < 7; i++) block(x, i * 0.026, 300 + i * 46, 0.36 + i * 0.03);
    x.k.nz(x.e, { dur: 0.3, vol: 0.85, color: 'pink', type: 'bandpass', f: 460, f1: 1400, q: 0.9, attack: 0.1 }); x.k.tn(x.e, { dur: 0.26, f: 165, f1: 80, vol: 0.3, attack: 0.02 });
  } },
  dodge: { gain: 1, gap: 0.05, build: (x) => { scrawl(x, 0, 0.16, 0.24); x.k.nz(x.e, { dur: 0.2, vol: 0.7, color: 'pink', type: 'bandpass', f: 800, f1: 1500, q: 0.8, attack: 0.04 }); } },
};

export const PATCH: Theme = {
  gain: 1.9, after: true,
  get space() { return here.space; },
  get spaceSmall() { return here.spaceSmall; },
  get calm() { return all ? FOUR_NEEDS : here.calm; },
  get fight() { return all ? [] : here.fight; },
  get foe() { return all ? [...FOUR_NEEDS, ...CITY.foe!] : [...here.foe ?? [], ...next.foe ?? [], ...FOUR_NEEDS]; },
  swap(now) {
    here = of(now); all = isFour(now);
    next = now.act ? STAGES[Math.min(3, now.stage)][0] : now.tune === 4 ? CITY : here;
    return isFour(now) ? 'four' : now.act ? `boss${now.stage}` : `road${now.tune}`;
  },
  road: (now) => (isFour(now) ? four(now) : of(now).road(now)),
  boss: (now) => (!now.act || isFour(now) ? four(now) : of(now).boss!(now)),
  phase: (now) => (isFour(now) ? now.act - 1 : STAGES[Math.max(0, Math.min(3, now.stage - 1))][1]),
  faders(now, set) {
    if (!isFour(now)) { of(now).faders(now, set); return; }
    // the last stretch: all of them. Afterwards the music box alone, and the others with the colours
    const back = now.act === 4 || now.act === 0 ? 1 : now.colour, quiet = now.act === 4 ? 1 : 0.75;
    set('giant', quiet, 0.6);
    set('city', back * quiet, 2.4);
    set('ink', back * quiet, 3.2);
    set('clock', back * quiet, 4);
  },
  /** the air of the part; the old one goes before the new one comes (they share beds) */
  place(k: Kit, air: AudioNode): Place {
    let now: Place | null = null, of_: Theme | null = null, wait = 0;
    return {
      tick(dt, n, still, water) {
        const want = here;
        if (want !== of_) {
          now?.leave(1.2);
          wait = of_ ? 1.5 : 0;
          of_ = want; now = null;
          k.room(want.space, 1);
        }
        if ((wait -= dt) > 0) return;
        (now ??= want.place(k, air)).tick(dt, n, still, water);
      },
      leave(fade) { now?.leave(fade); },
    };
  },
  // wood on wood, and paper
  voice: hum(0.6, [[44, 0.4, 'sine'], [88, 0.24, 'triangle'], [220, 0.2, 'triangle'], [440, 0.12, 'square']], [900, 1.3, 2.4], 0.8, 0.4),
  fx: { ...INK.fx, ...CLOCK.fx, ...GIANT.fx, ...BUILT },
};
