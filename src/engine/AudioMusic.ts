// The score's front door: what to play for a place, an hour and the weather.
// Audio.ts asks for a piece and gets back a list of timed notes (pure data,
// scheduled just ahead of the clock).
//
//   audio/theory.ts    notation, chords, voice leading
//   audio/score.ts     the arranger and the performance (tempo, touch)
//   audio/pieces.ts    the written pieces
//   audio/wild.ts      the grown ones: caves and the Nether
//   audio/stingers.ts  short cues and the scraps between pieces

import { PIECES } from './audio/pieces';
import { perform } from './audio/score';
import type { Composition, Inst, Layer, MNote } from './audio/score';
import { fragment as scrap, stinger } from './audio/stingers';
import type { StingerKind } from './audio/stingers';
import { mtof, rng } from './audio/theory';
import { caveMusic, netherMusic } from './audio/wild';

export { mtof, stinger };
export type { Composition, Inst, Layer, MNote, StingerKind };

export type MusicEnv = 'day' | 'night' | 'cave' | 'nether' | 'menu' | 'underwater' | 'creative';
/** A biome family, a finer biome label (generator.biomeLabel), a place
 *  ('village', 'peak', 'beach') or, in the Nether, a region. */
export type MusicBiomeKey = string;
export type DayPart = 'dawn' | 'day' | 'dusk' | 'night';

export interface ComposeOpts {
  rain?: boolean;
  /** thunder: the rain pieces give way to darker ones */
  storm?: boolean;
  /** the scale of the piece this one follows (Composition.coll): it is put in the nearest key */
  near?: number;
  part?: DayPart;
  /** underground: 0 just below the surface .. 1 bedrock */
  depth?: number;
  /** crystals close by (a geode, an amethyst cave) */
  crystal?: boolean;
  /** just come into this country: the pieces that are its own go first */
  arriving?: boolean;
  /** pieces heard lately, newest first: none of them is picked again */
  recent?: readonly string[];
  /** play this piece whatever the mood (harnesses) */
  force?: string;
}

export const TITLE_SEED = 0x5eed;

type Pool = Record<string, number>;
const OPEN: Pool = { grass: 3, wander: 2, tinker: 1.5, clouds: 1, grove: 1 };
const WOODS: Pool = { grove: 3, wander: 2, grass: 1, clouds: 1 };
const COLD: Pool = { snow: 3, clouds: 1.2, amber: 0.6 };
const DRY: Pool = { mirage: 3, clouds: 0.8, grass: 0.5 };
const WET: Pool = { marsh: 3, blue: 0.6, grove: 0.8 };
const SEA: Pool = { tide: 3, clouds: 1, wander: 1 };
const HIGH: Pool = { above: 3, clouds: 1.6, grass: 0.5 };
const NIGHT: Pool = { stars: 3, moth: 2, embers: 2 };
const RAIN: Pool = { rain: 3, gutters: 2.5 };
const STORM: Pool = { storm: 4, rain: 0.6 };

/** Each place's own pieces. `own` marks the ones that give it its character:
 *  they still turn up at night and in the rain. */
const PLACES: Record<string, { pool: Pool; own: string[] }> = {
  plains: { pool: OPEN, own: [] },
  meadow: { pool: { ...OPEN, wander: 3 }, own: [] },
  lavender_fields: { pool: { wander: 3, grass: 1.5, petals: 1, clouds: 1 }, own: [] },
  savanna: { pool: { grass: 2, mirage: 1.5, wander: 1, canopy: 0.8 }, own: [] },
  forest: { pool: WOODS, own: [] },
  birch_forest: { pool: WOODS, own: [] },
  flower_forest: { pool: { ...WOODS, petals: 1 }, own: [] },
  dark_forest: { pool: { roots: 3.5, marsh: 1, amber: 1 }, own: ['roots'] },
  autumn_forest: { pool: { amber: 4, grove: 1, clouds: 0.8 }, own: ['amber'] },
  cherry_grove: { pool: { petals: 4, karst: 1, bamboo: 0.8, wander: 0.5 }, own: ['petals', 'bamboo'] },
  bamboo_grove: { pool: { bamboo: 4, karst: 1.4, petals: 0.5 }, own: ['bamboo'] },
  karst: { pool: { karst: 4, bamboo: 1.8, above: 0.5 }, own: ['karst', 'bamboo'] },
  lotus_marsh: { pool: { marsh: 2, karst: 1.2, petals: 1, bamboo: 0.8 }, own: ['bamboo', 'marsh'] },
  swamp: { pool: WET, own: ['marsh'] },
  snow: { pool: COLD, own: ['snow'] },
  snowy_taiga: { pool: COLD, own: ['snow'] },
  ice_spikes: { pool: COLD, own: ['snow'] },
  taiga: { pool: { snow: 1.5, amber: 1.5, grove: 1.5, clouds: 1 }, own: [] },
  old_growth_taiga: { pool: { roots: 2.5, amber: 1.5, grove: 1, snow: 0.6 }, own: ['roots'] },
  desert: { pool: DRY, own: ['mirage'] },
  badlands: { pool: { mirage: 2, clouds: 1, above: 0.8 }, own: ['mirage'] },
  volcano: { pool: { mirage: 1, above: 1.5, clouds: 1 }, own: [] },
  jungle: { pool: { canopy: 4, grove: 1, wander: 0.6 }, own: ['canopy'] },
  ocean: { pool: SEA, own: ['tide'] },
  deep_ocean: { pool: { ...SEA, whale: 1 }, own: ['tide', 'whale'] },
  coral_reef: { pool: { ...SEA, blue: 0.8 }, own: ['tide'] },
  kelp_forest: { pool: { ...SEA, whale: 0.8 }, own: ['tide'] },
  beach: { pool: { tide: 3, wander: 1.2, grass: 1 }, own: ['tide'] },
  river: { pool: { ...OPEN, tide: 1 }, own: [] },
  mountains: { pool: HIGH, own: ['above'] },
  peak: { pool: HIGH, own: ['above'] },
  impact_crater: { pool: HIGH, own: [] },
  sinkhole: { pool: OPEN, own: [] },
  hot_springs: { pool: { lamps: 2, clouds: 1.5, blue: 1, snow: 0.6 }, own: ['blue'] },
  mushroom_island: { pool: { spore: 4, tinker: 1.5, tide: 0.5 }, own: ['spore'] },
  village: { pool: { village: 4, tinker: 1, wander: 1 }, own: ['village'] },
};

/** The pieces that suit a mood, with weights. */
export function poolFor(env: MusicEnv, biome: MusicBiomeKey | undefined, o: ComposeOpts = {}): Pool {
  if (env === 'menu') return { home: 2.5, lamps: 1, grass: 1, moth: 1, amber: 0.8 };
  if (env === 'nether') return { nether: 1 };
  if (env === 'underwater') return { blue: 1, whale: 1 };
  if (env === 'cave') {
    if (o.crystal) return { geode: 4, hollow: 0.5 };
    const d = o.depth ?? 0.3;
    return { hollow: 2 * (1 - d) + 0.2, lightless: 2 * d, geode: 0.12, embers: 0.25 };
  }
  const place = PLACES[biome ?? 'plains'] ?? PLACES.plains;
  const mix = (base: Pool, local: number, all = false): Pool => {
    const out: Pool = { ...base };
    for (const [id, w] of Object.entries(place.pool)) if (all || place.own.includes(id)) out[id] = (out[id] ?? 0) + w * local;
    return out;
  };
  const part = o.part ?? (env === 'night' ? 'night' : 'day');
  if (o.storm) return mix(STORM, 0.1);
  if (o.rain) return mix(RAIN, 0.35);
  if (part === 'night') return mix(NIGHT, 0.6);
  if (part === 'dawn') return mix({ dawn: 5 }, 0.3);
  if (part === 'dusk') return mix({ lamps: 4 }, 0.4);
  if (env === 'creative') return { ...place.pool, tinker: (place.pool.tinker ?? 0) + 1, wander: (place.pool.wander ?? 0) + 0.8 };
  return place.pool;
}

/** Would this piece be at home in this mood? (A clear no makes it bow out.) Being
 *  a rare guest there isn't enough: it needs a fair share of the favourite's chance. */
export function suits(id: string, env: MusicEnv, biome: MusicBiomeKey | undefined, o: ComposeOpts = {}): boolean {
  if (id.startsWith('nether')) return env === 'nether' && id === `nether:${biome === 'soul_valley' ? 'soul' : biome ?? 'wastes'}`;
  const pool = poolFor(env, biome, o);
  return (pool[id] ?? 0) >= 0.28 * Math.max(...Object.values(pool)) && !!pool[id];
}

/** Level trims in dB, from offline loudness measurements: written pieces land
 *  at about -28 LUFS at the default volume, the dark ones a little under. */
const LEVEL: Record<string, number> = {
  above: 4.1, amber: 3.9, bamboo: 7.6, blue: 5.2, canopy: 3.5, clouds: 5.3, dawn: 4.3, embers: 5.4, geode: 4.5, grass: 1.8, grove: 4.4,
  gutters: 4.7, hollow: 7.2, home: 1.5, karst: 6.0, lamps: 4.1, lightless: 6.4, marsh: 6.4, mirage: 5.9, moth: 3.6, 'nether:basalt': 6.9,
  'nether:crimson': 7.1, 'nether:soul': 7.3, 'nether:warped': 8.1, 'nether:wastes': 4.5, petals: 3.7, rain: 3.7, roots: 4.3, snow: 5.0,
  spore: 4.2, stars: 4.3, storm: 4.2, tide: 1.0, tinker: 4.8, village: 3.1, wander: 2.7, whale: 5.6,
};

/** Choose and perform a piece for the mood. Deterministic for a given seed. */
export function compose(env: MusicEnv, biome: MusicBiomeKey | undefined, seed: number, opts: ComposeOpts = {}): Composition {
  const r = rng(seed ^ 0x9e37);
  let id = opts.force;
  if (!id && env === 'menu' && seed === TITLE_SEED) id = 'home';
  if (!id) {
    const own = opts.arriving && !opts.rain ? PLACES[biome ?? '']?.own ?? [] : [];
    const all = Object.entries(poolFor(env, biome, opts)).map(([k, w]) => [k, own.includes(k) ? w * 4 : w] as [string, number]);
    // skip what was heard lately; if that leaves nothing, only the last one is barred
    const recent = opts.recent ?? [];
    let fresh = all.filter(([k]) => !recent.includes(k));
    if (!fresh.length) fresh = all.filter(([k]) => k !== recent[0]);
    if (!fresh.length) fresh = all;
    let x = r() * fresh.reduce((a, [, w]) => a + w, 0);
    id = fresh[fresh.length - 1][0];
    for (const [k, w] of fresh) { x -= w; if (x <= 0) { id = k; break; } }
  }
  const c = id === 'hollow' || id === 'lightless' ? caveMusic(seed, id === 'hollow' ? 0.2 : 0.9, opts.near)
    : id.startsWith('nether') ? netherMusic(seed, biome, opts.near)
      : perform(PIECES[id], seed, { slow: env === 'cave' && id === 'embers' ? 0.9 : 1, near: opts.near });
  c.gain = Math.pow(10, (LEVEL[c.id] ?? 3) / 20);
  return c;
}

/** A few-note gesture for the long silences between pieces. */
export function fragment(env: MusicEnv, seed: number, biome?: MusicBiomeKey): Composition {
  const dark = env === 'night' || env === 'cave' || env === 'nether';
  const eastern = biome === 'cherry_grove' || biome === 'bamboo_grove' || biome === 'karst' || biome === 'lotus_marsh';
  const voices: Inst[] = env === 'cave' ? ['bell', 'bowl', 'felt'] : env === 'underwater' ? ['celesta', 'epiano'] : env === 'nether' ? ['felt', 'bell']
    : eastern ? ['guzheng', 'harp'] : biome === 'snow' || biome === 'ice_spikes' ? ['musicbox', 'celesta']
      : biome === 'mushroom_island' || biome === 'jungle' ? ['kalimba', 'harp'] : env === 'night' ? ['piano', 'felt', 'celesta'] : ['piano', 'harp', 'felt', 'musicbox'];
  return scrap(dark, seed, voices);
}

/** Every written piece plus the grown ones (for the score test and harnesses). */
export const PIECE_IDS: readonly string[] = [...Object.keys(PIECES), 'hollow', 'lightless'];
