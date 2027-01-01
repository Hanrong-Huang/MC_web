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
  drowned: { rows: ['.WWWW.', 'WWWWWW', 'WeBBeW', 'WBBBBW', 'WBkkBW', '.WwwW.'], pal: { W: '#dfe0d8', w: '#b4bdb8', B: '#6d5148', e: '#ffc83a', k: '#2b1a16' }, haze: '#7ff0f0' },
  husk: { rows: ['..dd..', 'bBBBBb', 'EbBBbE', 'BBnnBB', 'bkkkkb', '.bBBb.'], pal: { B: '#b08a4c', b: '#7d5f34', d: '#3a2c20', E: '#ffe9a0', n: '#8f6c3a', k: '#3a2a18' }, haze: '#f0d890' },
  stray: { rows: ['i.ii.i', 'iIWWIi', '.WWWW.', '.eWWe.', '.wWWw.', '..nn..'], pal: { i: '#8fd4f2', I: '#c4ecff', W: '#eef0ec', w: '#c2c9cb', e: '#2a3a48', n: '#5a6470' }, haze: '#a8e4ff' },
  slime: { rows: ['LGGGGG', 'GGGGGG', 'GeGGeG', 'GeGGeG', 'GGGmGG', 'gggggg'], pal: { G: '#63c04e', g: '#3f9238', L: '#d8ffc8', e: '#14220f', m: '#1f4a1c' }, haze: '#8af06a' },
  cave_spider: { rows: ['.cCCc.', 'cCCCCc', 'CCkkCC', 'CCkkCC', 'cCCCCc', 'f.ff.f'], pal: { C: '#c08a45', c: '#7f5426', k: '#1a120c', f: '#4a3220' }, haze: '#4fd8d0' },
  gloomlure: { rows: ['..yy..', '.byyb.', 'BBBBBB', 'eeBBee', 'BBBBBB', 'tktktk'], pal: { B: '#2b2536', b: '#6e6488', y: '#ffd070', e: '#ffe9b0', k: '#0e0b14', t: '#e9e2cf' }, haze: '#ffd070' },
  ...PET_OCCUPANTS,
  ash_fox: { rows: ['o....o', 'oO..Oo', 'OGGGGO', 'eeGGee', 'GwwwwG', '.wnnw.'], pal: { G: '#6f625e', O: '#4a3f3e', o: '#ff8a3a', e: '#ffd070', w: '#d8cabc', n: '#1b1512' }, haze: '#ffa050' },
};
