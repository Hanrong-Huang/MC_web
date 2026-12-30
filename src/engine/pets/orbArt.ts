// The rift orb as a 16 by 16 picture: a cut crystal in a setting of cracked
// stone, and the light of a rift that runs down through both. A full one shows
// the face of whoever is in it, and keeps its light to the crack in the stone.

type RGB = [number, number, number];
export interface OrbArt {
  /** crystal: its lit, middle and shaded face, and its top */
  gem: [string, string, string, string];
  /** stone: lit, middle, shaded */
  stone: [string, string, string];
  glow: string; out: string;
}
export const PLAIN_ORB: OrbArt = { gem: ['#c9b2f6', '#a184dd', '#7657b4', '#e9defd'], stone: ['#8d8798', '#6a6476', '#494453'], glow: '#e4d6ff', out: '#1a1226' };
export const GOLD_ORB: OrbArt = { gem: ['#ffeaa6', '#efc254', '#bb822a', '#fff8dc'], stone: ['#8a7aa6', '#64557f', '#433857'], glow: '#fff3bc', out: '#2a1a0c' };
export const HEART_ART: OrbArt = { gem: ['#ffb4d4', '#ea6aa2', '#a83a72', '#ffe4f0'], stone: ['#e2b04a', '#a87428', '#6e4818'], glow: '#a8fbff', out: '#2a0a22' };

const SHAPE = [
  '......oooo......',
  '....ootttToo....',
  '...ottttTTTTo...',
  '..ollmmmmmmddo..',
  '..ollmmmmmmddo..',
  '..ollmmmmmmddo..',
  '..ollmmmmmmddo..',
  '.ooollmmmmddooo.',
  '.oAollmmmmddoCo.',
  '.oABollmmddoBCo.',
  '.oABBoooooobBCo.',
  '..oABBBBBBBBCo..',
  '..oAABBBBBBCCo..',
  '...oABBBBBCCo...',
  '....oooooooo....',
  '................',
];
/** the crack of light, from the tip of the crystal down through the stone */
const RIFT: [number, number][] = [[8, 1], [8, 2], [7, 3], [7, 4], [8, 5], [8, 6], [7, 7], [8, 8], [8, 9], [7, 10], [7, 11], [8, 12], [8, 13]];

const hex = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;

export function paintOrb(put: (x: number, y: number, c: RGB) => void, k: OrbArt, occ?: { rows: string[]; pal: Record<string, string>; haze: string }): void {
  const col: Record<string, RGB> = { o: hex(k.out), l: hex(k.gem[0]), m: hex(k.gem[1]), d: hex(k.gem[2]), t: hex(k.gem[3]), T: mix(hex(k.gem[3]), hex(k.gem[0]), 0.7), A: hex(k.stone[0]), B: hex(k.stone[1]), b: hex(k.stone[1]), C: hex(k.stone[2]) };
  const haze = occ ? hex(occ.haze) : null, glow = haze ?? hex(k.glow), white: RGB = [255, 255, 255];
  SHAPE.forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      let c = col[row[x]];
      if (!c) continue;
      if (haze && 'lmdtT'.includes(row[x])) c = mix(mix(c, [0, 0, 0], 0.3), haze, 0.3); // (smokier, so that a face stands out)
      put(x, y, c);
    }
  });
  // chips in the stone
  put(4, 12, col.C); put(10, 11, col.A); put(3, 9, col.B);
  if (occ) {
    occ.rows.forEach((row, r) => {
      const x0 = Math.round(8 - row.length / 2);
      for (let i = 0; i < row.length; i++) { const c = occ.pal[row[i]], x = x0 + i, y = 2 + r; if (c && 'lmdtT'.includes(SHAPE[y]?.[x] ?? '.')) put(x, y, hex(c)); }
    });
  }
  for (const [x, y] of RIFT) {
    if (occ && y < 10) continue;
    put(x, y, mix(glow, white, 0.7));
    const s = x === 7 ? 8 : 6, under = col[SHAPE[y][s]];
    if (under && SHAPE[y][s] !== 'o') put(s, y, mix(under, glow, 0.5));
  }
  // light on the edge of the cut
  put(4, 3, white); put(4, 4, mix(col.l, white, 0.6)); put(5, 2, white);
}
