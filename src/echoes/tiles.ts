// The pictures of these blocks and things: tiles for the ones that stand in the
// world, and a drawing of its own in the bag for each trophy and each piece of
// gear. Everything here is data and small painters, so better art can replace it.

import type { Px, RGB } from '../engine/TexturesKit';
import type { TexKit } from '../engine/Textures';
import { mulberry32 } from '../engine/Noise';

type Ctx = CanvasRenderingContext2D;

const METALS = {
  bronze: ['#5a3018', '#8a4f28', '#b87440', '#d99a62', '#f2c493'],
  silver: ['#4a5260', '#78828f', '#a3adb8', '#cbd3da', '#f2f6f8'],
  gold: ['#8a5a12', '#c08a1e', '#ecb93a', '#ffdc72', '#fff3bc'],
} as const;
const BUTTON = { red: ['#6e1c22', '#a8323a', '#cf5250', '#ec8a7c'], blue: ['#1e3a68', '#2f5f9e', '#4d86c4', '#8db8e4'], gold: ['#7a5010', '#b8831f', '#e2b244', '#f8dd8c'] } as const;

export function registerEchoTextures(k: TexKit, tiles: Record<string, (c: Ctx, x: number, y: number) => void>, items: Record<string, (c: Ctx) => void>): void {
  const { Px: Pix, pal, spritePx, outlinePx } = k;
  const tile = (name: string, make: () => Px): void => { tiles[name] = (c, x, y) => { c.clearRect(x, y, 16, 16); make().put(c, x, y); }; };

  // --- the bases, in the metal of the best medal ---
  for (const [name, cols] of Object.entries(METALS)) {
    const M = pal([...cols]);
    tile(`tr_${name}`, () => { // seen from the side only its lowest rows show
      const p = new Pix().fill((x, y) => M[y >= 15 ? 1 : y === 14 ? 3 : 2]), r = mulberry32(9001);
      for (let i = 0; i < 26; i++) p.mul((r() * 16) | 0, (r() * 16) | 0, 0.88 + r() * 0.2);
      for (let x = 1; x < 16; x += 3) p.set(x, 15, M[4]);
      return p;
    });
    tile(`tr_${name}_top`, () => new Pix().fill((x, y) => {
      const e = Math.min(x, y, 15 - x, 15 - y), ring = Math.abs(Math.hypot(x - 7.5, y - 7.5) - 4.6) < 0.6;
      return e === 2 ? M[4] : e === 3 ? M[1] : ring ? M[3] : (x + y) % 7 === 0 ? M[3] : M[2];
    }));
  }
  const W = pal(['#3a2417', '#573723', '#74492d', '#935f3b']);
  const grain = (seed: number) => { const n = k.tileNoise(seed, 3, 8); return (x: number, y: number): RGB => W[k.clampI(n(x, y) * 3.4 + (x % 5 === 0 ? -0.6 : 0.3), 4)]; };
  tile('tr_wood', () => new Pix().fill(grain(31)));
  tile('tr_paper', () => { // lit from inside, its ribs showing
    const C = pal(['#d8713a', '#f39a4d', '#ffc173', '#ffe2a4']);
    return new Pix().fill((x, y) => { const d = Math.hypot(x - 7.5, (y - 7) * 1.1) / 5; return y % 3 === 0 ? C[1] : d < 0.35 ? C[3] : d < 0.8 ? C[2] : C[1]; });
  });
  tile('tr_mount', () => { const C = pal(['#cfc2a4', '#ddd2b6', '#8c3b34']); return new Pix().fill((x, y) => (x === 1 || x === 14 ? C[2] : (x * 3 + y * 5) % 11 === 0 ? C[0] : C[1])); });
  tile('tr_case', () => {
    const p = new Pix().fill(grain(57));
    for (let y = 0; y < 16; y++) { p.mul(4, y, 0.72); p.mul(11, y, 0.72); p.mul(5, y, 1.18); }
    for (let x = 0; x < 16; x++) p.mul(x, 0, 1.25);
    return p;
  });
  tile('tr_case_glass', () => { // the pendulum's window; what swings in it is live
    const p = new Pix().fill(grain(57));
    for (let y = 2; y < 11; y++) for (let x = 6; x < 10; x++) p.set(x, y, y === 2 || x === 6 ? '#2a1a14' : '#181216');
    for (let y = 1; y < 12; y++) { p.set(5, y, '#d2a24a'); p.set(10, y, '#a87a2c'); }
    for (let x = 5; x < 11; x++) { p.set(x, 1, '#ecc673'); p.set(x, 11, '#a87a2c'); }
    return p;
  });
  tile('tr_dial', () => {
    const p = new Pix().fill(grain(57));
    for (let y = 6; y < 16; y++) for (let x = 3; x < 13; x++) {
      const d = Math.hypot(x - 7.5, y - 11);
      if (d < 4.6) p.set(x, y, d > 3.7 ? '#c9963e' : d > 3.2 ? '#fff6dd' : '#f3e6c4');
    }
    for (const [x, y] of [[7, 8], [8, 8], [7, 14], [8, 14], [4, 11], [11, 11]]) p.set(x, y, '#3a2a1c');
    return p;
  });

  // --- china, tea, a door for whoever is small ---
  const china = (seed: number): Px => {
    const C = pal(['#cfd6de', '#e2e7ec', '#f0f3f5', '#ffffff']), n = k.fbm(seed, [[2, 1], [4, 0.5]], 1.4), r = mulberry32(seed);
    const p = new Pix().fill((x, y) => C[k.clampI(n(x, y) * 3.2 + 0.7, 4)]);
    let x = 3 + r() * 9, y = 0; // one hair crack in the glaze
    for (; y < 9; y++) { p.mul(Math.round(x), y, 0.86); x += r() * 2 - 1; }
    return p;
  };
  tile('cup_china', () => china(41));
  tile('cup_china_blue', () => {
    const p = china(43), b = '#2f55a4', l = '#7f9fd8';
    for (let x = 0; x < 16; x++) { p.set(x, 0, b); p.set(x, 15, b); p.set(x, 2, l); p.set(x, 13, l); }
    // a sprig, brushed on
    for (const [x, y] of [[7, 5], [8, 5], [6, 6], [9, 6], [7, 7], [8, 7], [7, 6], [8, 6]]) p.set(x, y, (x + y) % 2 ? b : l);
    for (const [x, y] of [[7, 8], [8, 9], [8, 10], [7, 11], [4, 9], [5, 8], [3, 8], [11, 9], [12, 8], [10, 10], [5, 10], [13, 9], [2, 9]]) p.set(x, y, b);
    return p;
  });
  tile('cup_tea', () => { const C = pal(['#5e2f14', '#7c421c', '#965526', '#b87438']), n = k.fbm(47, [[2, 1], [3, 0.6]], 1.6); return new Pix().fill((x, y) => C[k.clampI(n(x, y) * 4, 4)]); });
  tile('cup_frame', () => new Pix().fill((x, y) => W[(x + y * 2) % 5 === 0 ? 1 : 2]));
  tile('cup_leaf', () => { const p = new Pix().fill((x, y) => (y % 5 === 0 ? '#7c2f2a' : x % 4 === 0 ? '#96403a' : '#b2534a')); for (const [x, y] of [[4, 11], [3, 11]]) p.set(x, y, '#f0cf7a'); return p; });
  tile('cup_lamp', () => new Pix().fill((x, y) => ((x + y) % 5 === 0 ? '#ffd27a' : '#ffe9b0')));
  tile('tiny_cloth', () => new Pix().fill((x, y) => (((x >> 1) + (y >> 1)) % 2 ? '#f2ece0' : '#d86a5c')));
  tile('tiny_stove', () => {
    const p = new Pix().fill((x, y) => (y % 4 === 0 || (x + ((y >> 2) % 2) * 4) % 8 === 0 ? '#8a5a4a' : '#a8604c'));
    for (let y = 10; y < 15; y++) for (let x = 6; x < 10; x++) p.set(x, y, y > 12 ? '#ffd45a' : y > 11 ? '#ff9a34' : '#3a1c14');
    return p;
  });

  // --- sewing things, seen by someone much smaller ---
  const T = pal(['#6a7480', '#929ca8', '#b8c1ca', '#dfe5ea', '#ffffff']);
  tile('thimble', () => new Pix().fill((x, y) => (x % 3 === 1 && y % 3 === (x % 2 ? 1 : 2) ? T[0] : x < 6 ? T[3] : x > 11 ? T[1] : T[2])));
  tile('thimble_top', () => new Pix().fill((x, y) => ((x + y * 2) % 4 === 0 ? T[1] : T[3])));
  tile('thimble_rim', () => new Pix().fill((x, y) => (y >= 15 ? T[1] : y === 14 ? T[4] : T[2])));
  for (const [name, cols] of Object.entries(BUTTON)) {
    const C = pal([...cols]);
    tile(`button_${name}`, () => new Pix().fill((x, y) => {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (Math.abs(Math.abs(x - 7.5) - 1.5) < 1 && Math.abs(Math.abs(y - 7.5) - 1.5) < 1 && (x === 5 || x === 6 || x === 9 || x === 10) && (y === 5 || y === 6 || y === 9 || y === 10)) return C[0];
      return d > 6.4 ? C[2] : d > 5.4 ? C[3] : d > 4.6 ? C[1] : x + y < 13 ? C[3] : C[2];
    }));
    tile(`button_${name}_side`, () => new Pix().fill((_, y) => (y >= 15 ? C[0] : C[2])));
  }

  // --- in the bag ---
  const item = (name: string, rows: string[], cols: Record<string, string>, edge = 0.3): void => { items[name] = (c) => outlinePx(spritePx(rows, cols), edge).put(c, 0, 0); };
  item('upturned_lantern', [
    '................', '.....bBBBb......', '.......w........', '......www.......',
    '.....yOOOy......', '....yOYYYOy.....', '....OYFFFYO.....', '....OYFFFYO.....',
    '....yOYYYOy.....', '...tttttttttt...', '..TtTtTtTtTt....', '....TtTtTt......',
    '......tTt.......', '.......F........', '......YOY.......', '.......O........',
  ], { b: '#8a4f28', B: '#d99a62', w: '#74492d', y: '#c25f2c', O: '#f0934a', Y: '#ffc173', F: '#fff0c0', t: '#46596e', T: '#6f8ea6' });
  item('living_picture', [
    '................', '.wwwwwwwwwwwwww.', '..rppppppppppr..', '..rpWWWWWWWWpr..',
    '..rpWWkWWWoWpr..', '..rpWkkkWWWWpr..', '..rpkkGkkWkWpr..', '..rpGGGGGkkkpr..',
    '..rpBBBGGGGGpr..', '..rpBBWBBBGGpr..', '..rppppppppppr..', '.wwwwwwwwwwwwww.',
    '.......ww.......', '....bBBBBBBb....', '................', '................',
  ], { w: '#74492d', r: '#8c3b34', p: '#ddd2b6', W: '#f4f0e2', k: '#2a2c34', o: '#d8483a', G: '#4f8f78', B: '#4a7fae', b: '#8a4f28' });
  item('longcase_clock', [
    '.......ww.......', '.....wwWWww.....', '.....wggggw.....', '....wgFFkFgw....',
    '....wgFkFFgw....', '....wgFFkFgw....', '.....wggggw.....', '.....wWwwWw.....',
    '......wkkw......', '......wkkw......', '......wkkw......', '......wGGw......',
    '......wkkw......', '.....wwWWww.....', '....bBBBBBBb....', '................',
  ], { w: '#573723', W: '#935f3b', g: '#d2a24a', F: '#f3e6c4', k: '#241a18', G: '#ffdc72', b: '#8a4f28', B: '#d99a62' });
  item('purring_cat', [
    '................', '..T..T..........', '..TTTT.......t..', '.TeTTeT......T..',
    '.TTnnTT.....tT..', '.cTccTTTTTTTT...', '..cccTsTsTTT....', '...TTTTTTTTTG...',
    '...cTTsTsTTTGG..', '...ccTTTTTTTG...', '...cc.TT.cTT....', '...TT.TT.TTT....',
    '..bBBBBBBBBBb...', '..bbbbbbbbbbb...', '................', '................',
  ], { T: '#c9785a', t: '#8a7a92', e: '#a8f0c8', n: '#f4b0a4', c: '#ead9c0', s: '#8f4a34', G: '#ecc673', b: '#8a4f28', B: '#d99a62' });
  item('unpainted_block', [
    '................', '................', '......WWWW......', '....WWwwwwWW....',
    '...WwwwwwwwwW...', '...lWWwwwwWWd...', '...llkWWWWddd...', '...lkllllkddd...',
    '...lklkklldkd...', '...llkllkldkd...', '...llkkkkldkd...', '....lllllddd....',
    '......lldd......', '....bBBBBBBb....', '...bbbbbbbbbb...', '................',
  ], { W: '#fffaf0', w: '#f4ead6', l: '#e2d5bc', d: '#c2b294', k: '#8f8472', b: '#8a4f28', B: '#d99a62' });
  item('tile_boots', [
    '................', '................', '...LLl..LLl.....', '...LMl..LMl.....',
    '...MMl..MMl.....', '...LMl..LMl.....', '...MMl..MMl.....', '...bbb..bbb.....',
    '..LMMMl.LMMMl...', '.LMMMMl.LMMMMl..', '.MMMMMl.MMMMMl..', '.TtTtTtTTtTtTt..',
    '.tTtTtT.tTtTtT..', '..o.o.o..o.o.o..', '................', '................',
  ], { L: '#8f7bb8', M: '#6c5a94', l: '#4c3f70', b: '#e0a860', T: '#7f9fb8', t: '#46596e', o: '#ffc76a' });
  item('straw_cloak', [
    '................', '.....SSssSS.....', '....SsrrrrsS....', '...SsSsssSsSs...',
    '..SsSsSssSsSsS..', '..sSsSsSSsSsSs..', '.SsSsKsSsKsSsSs.', '.sSsSsSsSsSsSss.',
    '.SsKsSsKKsSsKsS.', '.sSsSsSsSsSsSss.', '..SsSsSsSsSsSs..', '..S.sSsKsSs.S...',
    '....S.s.S.s.....', '....K...K..K....', '................', '................',
  ], { S: '#dcbc74', s: '#ab8544', r: '#9c3c34', K: '#22252e' }, 0.34);
  item('pocket_watch', [
    '......GG........', '.....G..G.......', '......GG........', '.......g........',
    '.....GGGGg......', '....GFFFFFg.....', '...GFFFkFFFg....', '...GFFFkFFFg....',
    '...GFFFkFFFg....', '...GFFFFkkFg....', '...GFFFFFFFg....', '....GFFFFFg.....',
    '.....gGGgg......', '................', '................', '................',
  ], { G: '#f3c859', g: '#b07f24', F: '#fbf2d6', k: '#3a2a1c' });
  item('pin_lance', [
    '.............WS.', '............WSs.', '...........WSs..', '..........WSs...',
    '.........WSs....', '........WSs.....', '.......WSs......', '......WSs.......',
    '..RR.WSs........', '.RrRRSs.........', '.RrrRRd.........', '..RrrRR.........',
    '..RRrrRd........', '..RRRRdd........', '..Rddd..........', '................',
  ], { W: '#ffffff', S: '#c6d0da', s: '#8a96a4', R: '#d8423c', r: '#f58a78', d: '#8e2226' });
}
/** Those drawn in the bag as pictures rather than as little models. */
export const ECHO_SPRITES = ['upturned_lantern', 'living_picture', 'longcase_clock', 'purring_cat', 'unpainted_block'];
/** The others' little models in the bag: [x0, x1, z0, z1, y0, y1], as in Textures.ts. */
export const ECHO_ICONS: Record<string, number[][]> = {
  thimble: [[0.12, 0.88, 0.12, 0.88, 0, 0.16], [0.2, 0.8, 0.2, 0.8, 0.16, 0.8], [0.27, 0.73, 0.27, 0.73, 0.8, 0.95]],
  red_button: [[0.06, 0.94, 0.06, 0.94, 0, 0.16]], blue_button: [[0.06, 0.94, 0.06, 0.94, 0, 0.16]], gold_button: [[0.06, 0.94, 0.06, 0.94, 0, 0.16]],
  tiny_table: [[0.42, 0.58, 0.42, 0.58, 0, 0.3], [0.15, 0.85, 0.15, 0.85, 0.3, 0.42]],
  tiny_beds: [[0, 0.28, 0.1, 0.8, 0, 0.18], [0.34, 0.62, 0.1, 0.8, 0, 0.18], [0.68, 0.96, 0.1, 0.8, 0, 0.18]],
  tiny_stove: [[0.12, 0.88, 0.1, 0.6, 0, 0.5], [0.36, 0.64, 0.14, 0.42, 0.5, 1]],
};
