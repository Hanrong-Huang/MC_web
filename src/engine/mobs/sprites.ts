// Item sprites for the creatures module: the boat, and the faces that show
// through a filled catcher orb.
import { PET_OCCUPANTS } from '../pets/sprites';

type Ctx = CanvasRenderingContext2D;

const BOAT = [
  '................', '................', '................', '.........SS.....',
  'R........SS...RR', 'RR......SS...RRo', 'oRRR....SS.RRRPo', 'oPPRRRRSSRRRPPpo',
  'odPPPPPSPPPPPpdo', '.odPPPSSPPPppdo.', '.oddpSSppppdddo.', '..oddSdddddddo..',
  '...oSSooooooo...', '..SSo...........', '.SSS............', '..S.............',
];
const BOAT_PAL: Record<string, string> = { R: '#d8b478', P: '#b08a52', p: '#96723f', d: '#7d5c33', o: '#3f2a14', S: '#8a6a3c' };

export function paintBoat(c: Ctx): void {
  BOAT.forEach((r, y) => { for (let x = 0; x < 16; x++) { const col = BOAT_PAL[r[x]]; if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } } });
}

/** 6x6 portraits in the shape Textures.ts paints inside a filled orb. */
export const MOB_OCCUPANTS: Record<string, { rows: string[]; pal: Record<string, string>; haze: string }> = {
  drowned: { rows: ['hhGGhw', 'GGGGGw', 'eeGGee', 'GGnnGw', 'gtktkg', 'GGGGGG'], pal: { G: '#5f9c93', g: '#457a77', h: '#29463f', w: '#3d6b36', e: '#8ff6ff', n: '#38605e', k: '#1b1512', t: '#d9d3b8' }, haze: '#7ff0f0' },
  husk: { rows: ['wwwwww', 'wWWWWw', 'eeGGee', 'GGnnGG', 'gtktkG', 'GGGGgG'], pal: { G: '#a8885a', g: '#86683f', w: '#d9c597', W: '#b99f6c', e: '#ffe9a0', n: '#6a5030', k: '#1b1512', t: '#d9d3b8' }, haze: '#f0d890' },
  stray: { rows: ['cccccc', 'cSSSSc', 'eeSSee', 'SSnnSS', 'tStStS', '.ssss.'], pal: { S: '#c9d3d6', s: '#9aa8ae', c: '#5f7480', e: '#4fb8e8', n: '#2e2b2c', t: '#55504a' }, haze: '#a8e4ff' },
  slime: { rows: ['LGGGGG', 'GGGGGG', 'GeGGeG', 'GeGGeG', 'GGGmGG', 'gggggg'], pal: { G: '#63c04e', g: '#3f9238', L: '#d8ffc8', e: '#14220f', m: '#1f4a1c' }, haze: '#8af06a' },
  cave_spider: { rows: ['.BBBB.', 'BeBBeB', 'rrBBrr', 'BrbbrB', '.fBBf.', '.f..f.'], pal: { B: '#1f4a52', b: '#12303a', e: '#ff8a90', r: '#ff4a5c', f: '#d9cfc0' }, haze: '#4fd8d0' },
  gloomlure: { rows: ['..yy..', '.byyb.', 'BBBBBB', 'eeBBee', 'BBBBBB', 'tktktk'], pal: { B: '#2b2536', b: '#6e6488', y: '#ffd070', e: '#ffe9b0', k: '#0e0b14', t: '#e9e2cf' }, haze: '#ffd070' },
  ...PET_OCCUPANTS,
  ash_fox: { rows: ['o....o', 'oO..Oo', 'OGGGGO', 'eeGGee', 'GwwwwG', '.wnnw.'], pal: { G: '#6f625e', O: '#4a3f3e', o: '#ff8a3a', e: '#ffd070', w: '#d8cabc', n: '#1b1512' }, haze: '#ffa050' },
};
