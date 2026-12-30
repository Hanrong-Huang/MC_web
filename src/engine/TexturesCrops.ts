// The crops of the field, painted as plants rather than bars: a shaded row of
// stems behind and a lit one in front, ears with their kernels, feathery carrot
// tops, potato bushes in flower, beet leaves with red ribs. Each tile runs on into
// the next one at its sides (the mesher sets them edge to edge along a field), and
// its lowest row stands in the soil.

import { Px, pal, type RGB } from './TexturesKit';

type Stage = 0 | 1 | 2;

/** dark to light */
const GREEN = pal(['#2c4d1d', '#3d6a26', '#528a30', '#6da83c', '#93c755', '#b9dc78']);
const UNRIPE = pal(['#3c5a22', '#567a2c', '#769a38', '#98b548', '#b9ca62', '#d5dc86']);
const RIPE = pal(['#6d5420', '#8f7029', '#b38d33', '#d2aa42', '#e9c75c', '#f8e291']);
const LEAF = pal(['#254a24', '#33632c', '#478037', '#619c45', '#85ba5c', '#aed382']);
const BEET = pal(['#28481f', '#3a662a', '#4f8636', '#6aa244', '#90c05c', '#b4d67f']);
const RIB = pal(['#6a1736', '#93224a', '#bd3560', '#dc5f82']);

/** Set a pixel; the sides wrap, the top and the bottom don't. */
const dot = (p: Px, x: number, y: number, c: RGB): void => { if (y >= 0 && y < 16) p.set(x, y, c); };

/** A picture in ramp steps ('0'..'5'), its middle column at x. */
function stamp(p: Px, x: number, y: number, rows: readonly string[], ramp: RGB[], down = 0, flip = false): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[flip ? row.length - 1 - i : i];
      if (ch === '.') continue;
      const red = ch >= 'a'; // a..d: the ribs of the beet
      dot(p, x - (row.length >> 1) + i, y + j, red ? RIB[Math.max(0, ch.charCodeAt(0) - 97 - down)] : ramp[Math.max(0, +ch - down)]);
    }
  });
}

// --- wheat --------------------------------------------------------------------------

const EAR = ['.5.', '54.', '543', '.43', '543', '.43', '.32'];
const YOUNG_EAR = ['.4.', '43.', '432', '.32', '.21'];
/** where the stems stand and how high: the row behind, then the row in front */
const STEMS: readonly (readonly (readonly [number, number])[])[] = [[[0, 11], [4, 10], [8, 12], [12, 10]], [[2, 15], [6, 13], [10, 14], [14, 12]]];

function wheat(stage: Stage): Px {
  const p = new Px(), ramp = stage === 2 ? RIPE : stage === 1 ? UNRIPE : GREEN;
  STEMS.forEach((row, front) => row.forEach(([x, tall], i) => {
    const h = stage === 2 ? tall : stage === 1 ? tall - 4 : 3 + (tall % 3), lean = (i + front) & 1 ? 1 : -1, down = front ? 0 : 2;
    const c = (k: number): RGB => ramp[Math.max(0, k - down)];
    if (stage === 0) {
      // young shoots: two blades opening from one foot
      for (let j = 0; j < h; j++) { dot(p, x + (j > 2 ? lean : 0), 15 - j, c(j + 1)); if (j && j < h - 1) dot(p, x - lean * (j > 1 ? 2 : 1), 15 - j, c(j + 1)); }
      return;
    }
    for (let j = 0; j < h; j++) dot(p, x, 15 - j, c(j < 2 ? 1 : j < 6 ? 2 : 3));
    // two blades bending off the stem
    for (const [at, to] of [[2, lean], [5, -lean]]) { dot(p, x + to, 15 - at, c(2)); dot(p, x + to, 14 - at, c(3)); if (front) dot(p, x + to * 2, 13 - at, c(4)); }
    stamp(p, x, 16 - h, stage === 2 ? EAR : YOUNG_EAR, ramp, down, !!front && lean > 0 && stage === 1);
  }));
  return p;
}

// --- roots --------------------------------------------------------------------------

/** A feathery leaf: a stem with short side leaves, bending to one side. */
function frond(p: Px, x: number, h: number, bend: number, down: number): void {
  for (let j = 0; j < h; j++) {
    const t = j / h, sx = Math.round(x + bend * t * t), y = 15 - j;
    dot(p, sx, y, GREEN[Math.max(0, (j < 3 ? 1 : 2) - down)]);
    if (j < 3) continue;
    const w = j === h - 1 ? 0 : j > h - 3 ? 1 : (j & 1) + 1;
    for (let i = 1; i <= w; i++) {
      dot(p, sx - i, y - (i > 1 ? 1 : 0), GREEN[Math.max(0, 4 - down - (i > 1 ? 0 : 1))]);
      dot(p, sx + i, y - (i > 1 ? 1 : 0), GREEN[Math.max(0, 3 - down - (i > 1 ? 0 : 1))]);
    }
    if (j === h - 1) dot(p, sx, y, GREEN[Math.max(0, 5 - down)]);
  }
}
const CARROT = pal(['#a8480f', '#d5681a', '#f08a2c', '#ffb35c']);
function carrot(stage: Stage): Px {
  const p = new Px(), h = [5, 8, 12][stage];
  for (const [x, dh, b] of [[3, -1, -2], [8, 0, 2], [13, -1, 1]]) frond(p, x, h + dh - 1, b, 2);
  for (const [x, dh, b] of stage === 0 ? [[1, 0, 1], [6, 0, -1], [11, 0, 1]] : [[1, -1, 2], [5, 0, -2], [10, 0, 2], [15, -2, -2]]) frond(p, x, h + dh, b, 0);
  // the roots' shoulders push out of the soil
  if (stage === 2) for (const x of [1, 6, 11]) stamp(p, x, 13, ['.32.', '2211', '2110'], CARROT);
  return p;
}

const LEAVES: readonly (readonly string[])[] = [['.44.', '4433', '3321', '.21.'], ['.4.', '433', '321', '.1.'], ['.443.', '44332', '.3321', '..1..']];
/** x, y, which leaf, how far back (2 = the shade behind) */
const BUSH: readonly (readonly [number, number, number, number])[][] = [
  [[3, 12, 0, 2], [11, 12, 1, 2], [1, 11, 1, 0], [5, 11, 0, 1], [9, 10, 1, 0], [13, 11, 0, 0]],
  [[4, 8, 2, 2], [12, 8, 2, 2], [0, 10, 0, 2], [8, 10, 0, 2], [2, 9, 0, 1], [6, 8, 1, 0], [10, 9, 0, 1], [14, 8, 1, 0], [4, 11, 2, 0], [12, 11, 2, 0], [8, 12, 1, 1], [0, 12, 1, 1]],
  [[3, 5, 2, 2], [11, 4, 2, 2], [7, 6, 2, 2], [15, 6, 2, 2], [1, 8, 2, 2], [9, 8, 2, 2], [5, 9, 2, 2], [13, 9, 2, 2],
    [2, 6, 0, 1], [6, 5, 1, 1], [10, 6, 0, 1], [14, 5, 1, 1], [4, 8, 2, 0], [12, 7, 2, 0], [8, 9, 0, 1], [0, 10, 0, 1], [3, 11, 2, 1], [6, 10, 1, 0], [11, 11, 2, 1], [14, 10, 1, 0], [9, 12, 0, 0], [1, 12, 0, 0]],
];
function potato(stage: Stage): Px {
  const p = new Px();
  for (const x of stage === 0 ? [3, 11] : [3, 7, 11, 15]) for (let y = 15; y > [12, 10, 7][stage]; y--) dot(p, x, y, LEAF[1]);
  for (const [i, [x, y, kind, back]] of BUSH[stage].entries()) stamp(p, x, y, LEAVES[kind], LEAF, back, (i & 1) === 1);
  if (stage === 2) {
    // in flower, and a potato showing at the foot
    for (const [x, y] of [[4, 3], [11, 2], [15, 5]]) stamp(p, x, y, ['.5.', '545', '.5.'], [...LEAF.slice(0, 4), ...pal(['#f3cf52', '#f4eefc'])]);
    stamp(p, 6, 13, ['.32.', '3221', '2110'], pal(['#7d5a2c', '#a17a3e', '#c49a58', '#dfbd80']));
  }
  return p;
}

const BEET_LEAF = ['.44.', '44b3', '4cb3', '3cb2', '3b32', '.b2.', '.b..', '.b..', '.a..', '.a..'];
const BEET_SMALL = ['.4.', '4b3', '3b2', '.b.', '.a.'];
function beet(stage: Stage): Px {
  const p = new Px();
  if (stage === 0) {
    for (const x of [4, 9, 14]) stamp(p, x, 12, BEET_SMALL, BEET, 1);
    for (const x of [1, 6, 11]) stamp(p, x, 11, BEET_SMALL, BEET, 0, x === 6);
    return p;
  }
  const leaf = stage === 1 ? BEET_LEAF.filter((_, j) => j !== 2 && j !== 7 && j !== 9) : BEET_LEAF, y = 16 - leaf.length;
  for (const [i, x] of [3, 7, 11, 15].entries()) stamp(p, x, y - (stage === 2 ? 2 : 1) + (i & 1), leaf, BEET, 2, !!(i & 1));
  for (const [i, x] of [1, 5, 9, 13].entries()) stamp(p, x, y + (i * 3) % 3 + (i & 1), leaf, BEET, 0, !(i & 1));
  if (stage === 2) for (const x of [3, 11]) stamp(p, x, 13, ['.32.', '3221', '2110'], pal(['#4e1029', '#7d1c41', '#a92c57', '#d2557c']));
  return p;
}

/** Tile name -> its picture. */
export const CROP_TILES: Record<string, () => Px> = {
  wheat_0: () => wheat(0), wheat_1: () => wheat(1), wheat_2: () => wheat(2),
  carrot_0: () => carrot(0), carrot_1: () => carrot(1), carrot_2: () => carrot(2),
  potato_0: () => potato(0), potato_1: () => potato(1), potato_2: () => potato(2),
  beetroot_0: () => beet(0), beetroot_1: () => beet(1), beetroot_2: () => beet(2),
};
