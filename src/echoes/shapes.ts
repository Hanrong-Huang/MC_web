// The shapes of these blocks, as boxes in sixteenths of a block with a picture
// for each side. Pure data: the mesh workers, the physics and the item models
// all read it. The front of a shape looks to +z; `turned` turns it.

import { E, isTrophy } from './ids';

type B6 = [number, number, number, number, number, number];
export interface EPart { b: B6; /** +x, -x, +y, -y, +z, -z */ t: string[]; vOff?: number; glow?: boolean }

const S = 1 / 16;
const p = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: string, top = side, bottom = top, front = side, more: Partial<EPart> = {}): EPart =>
  ({ b: [x0 * S, y0 * S, z0 * S, x1 * S, y1 * S, z1 * S], t: [side, side, top, bottom, front, side], ...more });

/** What the least bits of a block's own number say: 0-3 the way it faces, 4 hung
 *  from a ceiling, 8 and up the medal its base shows (0 none .. 3 gold). */
export const HUNG = 4;
export const metaOf = (facing: number, hung: boolean, medal: number): number => (facing & 3) | (hung ? HUNG : 0) | (medal << 3);
const METAL = ['bronze', 'bronze', 'silver', 'gold'];

const base = (m: number): EPart[] => { const t = `tr_${METAL[(m >> 3) & 3]}`; return [p(2, 0, 2, 14, 1, 14, t, `${t}_top`), p(3, 1, 3, 13, 2, 13, t, `${t}_top`)]; };

function parts(id: number, m: number): EPart[] {
  switch (id) {
    case E.TILE_LANTERN: {
      const hung = (m & HUNG) !== 0, d = hung ? 1 : 0, t = `tr_${METAL[(m >> 3) & 3]}`;
      return [
        // its roof hangs below it, the way its city does
        p(5, 6 + d, 5, 11, 11 + d, 11, 'tr_paper', 'tr_paper', 'tr_paper', 'tr_paper', { glow: true }),
        p(6, 11 + d, 6, 10, 12 + d, 10, 'tr_wood'),
        p(3, 5 + d, 3, 13, 6 + d, 13, 'roof_tiles'), p(4.5, 4 + d, 4.5, 11.5, 5 + d, 11.5, 'roof_tiles'), p(6, 3 + d, 6, 10, 4 + d, 10, 'roof_tiles'),
        ...(hung
          ? [p(7.5, 13, 7.5, 8.5, 15, 8.5, 'tr_wood'), p(4, 15, 4, 12, 16, 12, t, `${t}_top`)]
          : [...base(m).slice(0, 1), p(7, 1, 2, 9, 15, 4, 'tr_wood'), p(7, 14, 4, 9, 16, 9, 'tr_wood'), p(7.5, 12, 7.5, 8.5, 14, 8.5, 'tr_wood')]),
      ];
    }
    case E.LIVING_PICTURE: return [
      ...base(m).slice(0, 1), p(7, 1, 5, 9, 3, 7, 'tr_wood'),
      p(0, 3, 5.5, 16, 4, 7.5, 'tr_wood'), p(0, 15, 5.5, 16, 16, 7.5, 'tr_wood'),
      p(1, 4, 6, 15, 15, 7, 'tr_mount'), // (the picture itself is live: Trophies.ts)
    ];
    case E.HOUSE_CLOCK: return [
      ...base(m).slice(0, 1),
      p(3, 1, 4, 13, 4, 12, 'tr_case'), p(4, 4, 5, 12, 16, 11, 'tr_case', 'tr_case', 'tr_case', 'tr_case_glass'),
      p(3, 16, 4, 13, 25, 12, 'tr_case', 'tr_case', 'tr_case', 'tr_dial', { vOff: 1 - S }),
      p(2.5, 25, 3.5, 13.5, 26, 12.5, 'tr_case', 'tr_case', 'tr_case', 'tr_case', { vOff: 1 }), p(6, 26, 6, 10, 28, 10, 'tr_case', 'tr_case', 'tr_case', 'tr_case', { vOff: 1 }),
    ];
    case E.TIN_CAT: case E.BLANK_BLOCK: return base(m); // (what stands on it is live)
    case E.CUP_DOOR: return [
      p(0, 0, 0, 5, 16, 16, 'cup_china'), p(11, 0, 0, 16, 16, 16, 'cup_china'), p(5, 9, 0, 11, 16, 16, 'cup_china'),
      p(4, 0, 16, 5, 10, 16.5, 'cup_frame'), p(11, 0, 16, 12, 10, 16.5, 'cup_frame'), p(4, 9, 16, 12, 10, 16.5, 'cup_frame'),
      p(11, 0, 16.5, 11.5, 9, 22, 'cup_leaf'), // the door stands ajar
      p(2, 6, 16, 3, 8, 17, 'cup_lamp', 'cup_lamp', 'cup_lamp', 'cup_lamp', { glow: true }),
    ];
    case E.THIMBLE: return [
      p(3, 0, 3, 13, 2, 13, 'thimble_rim'), p(4, 2, 4, 12, 9, 12, 'thimble'), p(4.6, 9, 4.6, 11.4, 11, 11.4, 'thimble', 'thimble_top'),
    ];
    case E.BUTTON_RED: case E.BUTTON_BLUE: case E.BUTTON_GOLD: {
      const t = `button_${id === E.BUTTON_RED ? 'red' : id === E.BUTTON_BLUE ? 'blue' : 'gold'}`;
      return [p(4, 0, 1, 12, 2, 15, `${t}_side`, t), p(1, 0, 4, 4, 2, 12, `${t}_side`, t), p(12, 0, 4, 15, 2, 12, `${t}_side`, t), p(2, 0, 2, 4, 2, 4, `${t}_side`, t), p(12, 0, 2, 14, 2, 4, `${t}_side`, t), p(2, 0, 12, 4, 2, 14, `${t}_side`, t), p(12, 0, 12, 14, 2, 14, `${t}_side`, t)];
    }
    case E.TINY_TABLE: return [
      p(4, 3, 4, 12, 4, 12, 'planks', 'tiny_cloth'), p(7, 0, 7, 9, 3, 9, 'planks'),
      p(1, 0, 7, 3, 2, 9, 'spruce_log_side'), p(13, 0, 7, 15, 2, 9, 'spruce_log_side'), p(7, 0, 1, 9, 2, 3, 'spruce_log_side'),
      p(5.5, 4, 6, 7, 5, 7.5, 'cup_china'), p(9, 4, 8.5, 10.5, 5, 10, 'cup_china'),
    ];
    case E.TINY_BEDS: return [0, 5.4, 10.8].flatMap((x, i) => [
      p(x, 0, 2, x + 4.6, 1.6, 12, 'planks'), p(x + 0.3, 1.6, 2.3, x + 4.3, 2.6, 8.5, ['red_wool', 'yellow_wool', 'blue_wool'][i]), p(x + 0.6, 1.6, 9, x + 4, 2.8, 11.6, 'wool'),
    ]);
    case E.TINY_STOVE: return [
      p(3, 0, 1, 13, 7, 8, 'bricks', 'smooth_stone', 'bricks', 'tiny_stove'), p(6, 7, 2, 10, 16, 6, 'bricks'), p(4.5, 7, 4.5, 6, 8.6, 6.5, 'copper_block'),
      p(1, 0, 10, 4, 1.6, 13, 'spruce_log_side'),
    ];
  }
  return [];
}

/** A shape turned about its middle, a quarter at a time: +z goes to +x. */
function turned(l: EPart[], f: number): EPart[] {
  for (let i = 0; i < f; i++) l = l.map((q) => ({ ...q, b: [q.b[2], q.b[1], 1 - q.b[3], q.b[5], q.b[4], 1 - q.b[0]], t: [q.t[4], q.t[5], q.t[2], q.t[3], q.t[1], q.t[0]] }));
  return l;
}

const known = new Map<number, EPart[]>();
/** The boxes of one of these blocks, or null when it is none of them (or a plain cube). */
export function echoParts(id: number, meta: number): EPart[] | null {
  if (id < E.TILE_LANTERN || id > E.TINY_STOVE || (id >= E.CHINA && id <= E.TEA)) return null;
  const k = id * 64 + (meta & 63);
  let v = known.get(k);
  if (!v) known.set(k, v = turned(parts(id, meta), meta & 3));
  return v;
}

/** What it stops (`collide`), or what the outline is drawn round. */
export function echoBoxes(id: number, meta: number, collide: boolean): B6[] | null {
  const l = echoParts(id, meta);
  if (!l) return null;
  if (id === E.CUP_DOOR) return l.slice(0, 3).map((q) => q.b);
  if (id === E.TIN_CAT) return [[3 * S, 0, 3 * S, 13 * S, 12 * S, 13 * S]];
  if (id === E.BLANK_BLOCK) return [[3 * S, 0, 3 * S, 13 * S, 13 * S, 13 * S]];
  if (collide && !isTrophy(id)) return l.map((q) => q.b);
  const o: B6 = [1, 1, 1, 0, 0, 0];
  for (const q of l) for (let i = 0; i < 3; i++) { o[i] = Math.min(o[i], q.b[i]); o[i + 3] = Math.max(o[i + 3], q.b[i + 3]); }
  if (!collide) o[4] = Math.min(1, o[4]);
  return [o];
}
