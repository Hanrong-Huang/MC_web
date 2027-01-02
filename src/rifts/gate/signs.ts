// The five signs of the rifts and their colours, as small pixel pictures: cut
// into the stones at the start, floating over the gates, and on every map.

import type { RiftId } from '../ids';

export type SignId = RiftId | 'nether' | 'unknown';

const ART: Record<SignId, string[]> = {
  // two arrows, up and down
  city: ['.....#.....', '....###....', '...#####...', '.....#.....', '.....#.....', '...........', '.....#.....', '.....#.....', '...#####...', '....###....', '.....#.....'],
  // a brush and the stroke it leaves
  ink: ['.........##', '........###', '.......###.', '......###..', '....####...', '...###.....', '..####.....', '..###......', '.##........', '.....####..', '..#####.##.'],
  // a clock face
  clock: ['...#####...', '..#.....#..', '.#...#...#.', '#....#....#', '#....#....#', '#....####.#', '#.........#', '#.........#', '.#.......#.', '..#.....#..', '...#####...'],
  // a bare foot
  giant: ['.##.#......', '.##.##.#...', '.....#.##..', '.####...#..', '.######....', '.#######...', '..######...', '...#####...', '...#####...', '...#####...', '....###....'],
  // building blocks, one of them not there yet
  patch: ['#####.#####', '#...#.#...#', '#...#.#...#', '#...#.#...#', '#####.#####', '...........', '#####.#.#.#', '#...#......', '#...#.#...#', '#...#......', '#####.#.#.#'],
  // a flame
  nether: ['.....#.....', '.....##....', '....###....', '...####.#..', '..#####.#..', '..###.####.', '.###...###.', '.###.#.###.', '.###.#.###.', '..###.###..', '...#####...'],
  unknown: ['...#####...', '..##...##..', '..##...##..', '.......##..', '......##...', '.....##....', '....##.....', '....##.....', '...........', '....##.....', '....##.....'],
};
export const SIGN = 11;

/** the light of each gate */
export const LIGHT: Record<SignId, number> = {
  city: 0xa06bff, ink: 0xe9eef2, clock: 0xe2a23c, giant: 0x4b9bff, patch: 0xffd9a0, nether: 0xff6a3a, unknown: 0xa9adb8,
};
export const css = (c: number, k = 1): string => `rgb(${[c >> 16, (c >> 8) & 255, c & 255].map((v) => Math.min(255, Math.round(v * k))).join(',')})`;

/** Draw a sign with its top left corner at (x, y), `px` canvas pixels a dot. */
export function drawSign(c: CanvasRenderingContext2D, id: SignId, x: number, y: number, px: number, colour: string): void {
  c.fillStyle = colour;
  ART[id].forEach((row, j) => { for (let i = 0; i < SIGN; i++) if (row[i] === '#') c.fillRect(x + i * px, y + j * px, px, px); });
}

/** half the width of the light at each of its 23 rows: the shape every gate has on a map */
const LENS = [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 8, 8, 8, 7, 7, 6, 6, 5, 4, 3, 2, 1];
export const ICON_W = 19, ICON_H = 25;

/** A gate's map icon: the light with the sign in it. `done` puts a tick on it. */
export function gateIcon(id: SignId, state: 'unknown' | 'entered' | 'cleared', px = 1, tick = true): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = ICON_W * px; cv.height = ICON_H * px;
  const c = cv.getContext('2d')!, light = state === 'unknown' ? LIGHT.unknown : LIGHT[id];
  const lens = (grow: number, colour: string): void => {
    c.fillStyle = colour;
    LENS.forEach((w, j) => { const h = w + grow; if (h > 0) c.fillRect((9 - h) * px, (j + 1) * px, (h * 2 + 1) * px, px); });
    if (grow > 0) { c.fillRect(8 * px, 0, 3 * px, px); c.fillRect(8 * px, 24 * px, 3 * px, px); }
  };
  lens(1, '#120d1a');
  lens(0, css(light, state === 'entered' ? 0.8 : 1));
  lens(-1.5, state === 'cleared' ? css(light, 0.5) : state === 'entered' ? '#2a2338' : '#34343e');
  drawSign(c, state === 'unknown' ? 'unknown' : id, 4 * px, 7 * px, px, state === 'unknown' ? '#e4e4ea' : '#ffffff');
  if (state === 'cleared' && tick) {
    c.fillStyle = '#120d1a'; c.fillRect(11 * px, 17 * px, 8 * px, 8 * px);
    c.fillStyle = '#7ddc5a';
    for (const [x, y] of [[12, 21], [13, 22], [14, 23], [15, 22], [16, 21], [17, 20], [18, 19], [13, 21], [14, 22], [15, 21], [16, 20], [17, 19]]) c.fillRect(x * px, y * px, px, px);
  }
  return cv;
}

// --- on the little maps --------------------------------------------------------------

/** the same light, nine dots wide; one that was never entered is a question mark */
const SMALL = ['....k....', '...kck...', '..kcwck..', '..kcwck..', '.kcwwwck.', '.kcwwwck.', '.kcwwwck.', '..kcwck..', '..kcwck..', '...kck...', '....k....'];
const ASK = ['..kkkkk..', '.kcccccck', '.kcckkcck', '..kk.kcck', '...kkcckk', '...kcckk.', '...kkkk..', '...kcck..', '...kkkk..'];
const small = new Map<string, HTMLCanvasElement>();
function smallIcon(id: SignId, seen: boolean): HTMLCanvasElement {
  const key = seen ? id : 'unknown';
  let c = small.get(key);
  if (c) return c;
  const rows = seen ? SMALL : ASK;
  c = document.createElement('canvas');
  c.width = 9; c.height = rows.length;
  const x = c.getContext('2d')!, pal: Record<string, string> = { k: '#120d1a', c: css(seen ? LIGHT[id] : 0xe2e3ea), w: '#ffffff' };
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); } }));
  small.set(key, c);
  return c;
}

/** Put the gates on a square map of `size` dots around (px, pz), `k` dots a block.
 *  One that is further off waits at the rim, on the line to it; `letter` keeps
 *  the top middle free for the map's N. */
export function drawGates(c: CanvasRenderingContext2D, gates: readonly { id: SignId; x: number; z: number; state: string }[], size: number, px: number, pz: number, k: number, letter = 0): void {
  const mid = size / 2, reach = mid - 6;
  for (const g of gates) {
    let dx = (g.x - px) * k, dz = (g.z - pz) * k;
    const over = Math.max(Math.abs(dx), Math.abs(dz)) / reach, pic = smallIcon(g.id, g.state !== 'unknown');
    if (over > 1) { dx /= over; dz /= over; }
    if (letter && Math.abs(dx) < 10 && dz < letter - mid) dz = letter - mid; // (below the N)
    c.drawImage(pic, Math.round(mid + dx - 4.5), Math.round(mid + dz - pic.height / 2));
  }
}
