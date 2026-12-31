// Item pictures of the orbs and the rift shard, and the faces of the rays as
// they show through an orb's glass (the pet page and the strip use those).

import { GOLD_ORB, HEART_ART, paintOrb, type OrbArt } from './orbArt';

type Ctx = CanvasRenderingContext2D;
const orb = (c: Ctx, k: OrbArt): void => paintOrb((x, y, [r, g, b]) => { c.fillStyle = `rgb(${r},${g},${b})`; c.fillRect(x, y, 1, 1); }, k);

function paint(c: Ctx, rows: string[], pal: Record<string, string>): void {
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } } });
}

export const PET_ITEM_PAINTERS: Record<string, (c: Ctx) => void> = {
  golden_rift_orb: (c) => orb(c, GOLD_ORB),
  riftheart_orb: (c) => orb(c, HEART_ART),
  // a splinter of the light a rift lets through, split down the middle
  rift_shard: (c) => paint(c, [
    '................', '..........oo....', '.........oWco...', '........oWcCo...',
    '.......oWccCo...', '......oWcwCPo...', '.....oWccwCPo...', '.....oWcwCPPo...',
    '....oWccwCPpo...', '....oWcwCPPpo...', '...oWccwCPpo....', '...oWcwCPPpo....',
    '...occwCPpo.....', '....oCCPpo......', '.....oooo.......', '................',
  ], { o: '#1b1740', W: '#ffffff', c: '#a8f4ff', w: '#fff3c4', C: '#62b8f2', P: '#7f6ce0', p: '#5140a4' }),
};

/** 6-10 wide faces in the shape Textures.ts paints inside a filled orb. */
export const PET_OCCUPANTS: Record<string, { rows: string[]; pal: Record<string, string>; haze: string }> = {
  // tile-blue wings with turned-up tips, round eyes, a cream smile
  eaves_ray: {
    rows: ['b........b', 'BB.bBBb.BB', '.BBeBBeBB.', '.bBBBBBBb.', '..yCmmCy..', '....CC....'],
    pal: { B: '#6f8ea6', b: '#4a657c', e: '#14181f', C: '#f3dfc0', m: '#a8705a', y: '#ffd070' }, haze: '#ffc76a',
  },
  soaring_ray: {
    rows: ['b...tt...b', 'BBbtBBtbBB', 'bBBeBBeBBb', '.bBBBBBBb.', '.y.CmmC.y.', '....CC....'],
    pal: { B: '#5d8398', b: '#3d596d', t: '#8fb0bf', e: '#14181f', C: '#f3dfc0', m: '#a8705a', y: '#ffd070' }, haze: '#ffc76a',
  },
  roofback_ray: {
    rows: ['b..rRRr..b', 'BrRrRRrRrB', 'BBrRrrRrBB', 'yBBeBBeBBy', '.bBBBBBBb.', '..yCmmCy..'],
    pal: { B: '#4f7286', b: '#33495a', r: '#2f4552', R: '#86a4ae', e: '#ffe6a0', C: '#efd6b0', m: '#a8705a', y: '#ffc040' }, haze: '#ffb84a',
  },
  // ink fins and gold eyes; whiskers, then horns and a mane
  ink_carp: { rows: ['...kk...', '.kKKKKk.', 'kKeKKeKk', 'kKKWWKKk', '.kWnnWk.', '..kkkk..'], pal: { K: '#2a2d38', k: '#161821', W: '#e9e6da', e: '#ffd45e', n: '#0d0e13' }, haze: '#9fb4c8' },
  leaping_carp: { rows: ['...rr...', '.krKKrk.', 'kKeKKeKk', 'gKKWWKKg', 'gkWnnWkg', 'g.kkkk.g'], pal: { K: '#2a2d38', k: '#161821', g: '#59606f', W: '#e9e6da', r: '#c8402f', e: '#ffd45e', n: '#0d0e13' }, haze: '#a9c8dc' },
  ink_dragon: { rows: ['y..gg..y', 'ygKrrKgy', 'gKeKKeKg', 'rKKKKKKr', 'gKWnnWKg', 'g.WkkW.g'], pal: { K: '#2a2d38', k: '#161821', g: '#59606f', W: '#e9e6da', r: '#c8402f', e: '#ffd45e', n: '#0d0e13', y: '#e8c36a' }, haze: '#c6d8e8' },
  // brass, round lamps for eyes; a bell; a dial
  cog_owl: { rows: ['b....b', 'BBbbBB', 'yyBByy', 'ynooyn', 'BBooBB', '.bBBb.'], pal: { B: '#8d6a3c', b: '#5f4526', y: '#ffe08a', n: '#1c140c', o: '#e6a23a' }, haze: '#ffd884' },
  chiming_owl: { rows: ['bb....bb', 'bBBCCBBb', 'ByyBByyB', 'BynooynB', 'CBBooBBC', '.CByyBC.'], pal: { B: '#8d6a3c', b: '#5f4526', y: '#ffe08a', n: '#1c140c', o: '#e6a23a', C: '#d9b06a' }, haze: '#ffd884' },
  timekeeper_owl: { rows: ['CC.CC.CC', 'CBBCCBBC', 'ByyBByyB', 'BynooynB', 'CWWWWWWC', '.CWnnWC.'], pal: { B: '#8d6a3c', y: '#ffe08a', n: '#1c140c', o: '#e6a23a', C: '#d9b06a', W: '#f6ecd2' }, haze: '#ffc85a' },
  // dust with eyes, then ears, then a key and brass
  fluffling: { rows: ['.LPLPL.', 'LPPPPPP', 'PewPewP', 'PeePeep', 'pPPPPPp', '.p.p.p.'], pal: { P: '#b9a2c8', p: '#8d78a2', L: '#dccbe6', e: '#1a1420', w: '#ffffff' }, haze: '#d9c4e6' },
  fluffcat: { rows: ['p....p', 'PL..LP', 'PPLLPP', 'ewPPew', 'PPkkPP', '.pLLp.'], pal: { P: '#b9a2c8', p: '#8d78a2', L: '#dccbe6', e: '#1a1420', w: '#ffffff', k: '#d8798a' }, haze: '#d9c4e6' },
  clockwork_cat: { rows: ['b..CC..b', 'BP.CC.PB', 'BPPLLPPB', 'PyyPPyyP', 'BPPkkPPB', '.BLLLLB.'], pal: { P: '#a58fb8', L: '#dccbe6', B: '#b98a4a', b: '#7d5a2c', C: '#f0cc74', y: '#ffe08a', k: '#d8798a' }, haze: '#f0d0a0' },
  // a cube with a face; three of them; button and lamp
  blocklet: { rows: ['LYYYYYs', 'YeYYYes', 'YeYYYes', 'pYrrYps', 'YYYYYYs', 'ssssssd'], pal: { Y: '#e0a93c', L: '#f7d683', s: '#b27f28', d: '#8a5f1c', e: '#20222b', p: '#eda08a', r: '#b5503c' }, haze: '#ffe0a0' },
  block_trio: { rows: ['..YYYY..', '..eYYe..', '..YrrY..', 'RRRRBBBB', 'RRRrBBBb', 'Rrrrbbbb'], pal: { Y: '#e0a93c', e: '#20222b', r: '#8c2f20', R: '#c0442f', B: '#3a7ab4', b: '#28577f' }, haze: '#ffe0a0' },
  little_patchwork: { rows: ['GGYYGGPP', 'WWWWWWWW', 'WkkWWooW', 'WkkWWoyW', 'WWrWWrWW', 'BWWrrWWR'], pal: { G: '#5a9b52', Y: '#d9a236', P: '#86558a', W: '#d9c9ab', k: '#33363f', o: '#ffcf7a', y: '#fff0c0', r: '#7d2f26', B: '#3a7ab4', R: '#c0442f' }, haze: '#ffd890' },
  // smoke for a tail, then fire
  smoketail_fox: { rows: ['o....o.s', 'oO..OoSs', 'OGGGGOS.', 'eeGGee.s', 'GwwwwGS.', '.wnnw...'], pal: { G: '#6f625e', O: '#4a3f3e', o: '#ff8a3a', e: '#ffd070', w: '#d8cabc', n: '#1b1512', S: '#a59c9c', s: '#7a7272' }, haze: '#d8b8a0' },
  blazetail_fox: { rows: ['o....o.y', 'oO..Oofy', 'OGGGGOff', 'eeGGeefo', 'GwwwwGfo', '.wnnw.o.'], pal: { G: '#4e4341', O: '#2f2726', o: '#ff8a3a', e: '#ffd070', w: '#d8cabc', n: '#1b1512', f: '#ffb84a', y: '#fff0a0' }, haze: '#ff8a3a' },
  // bone over glowing seams
  whale_calf: { rows: ['..wWWw..', '.WWWWWW.', 'WeWWWWeW', 'WWoWWoWW', '.wwwwww.', '..dddd..'], pal: { W: '#e6dcc6', w: '#b8a98e', d: '#54423c', e: '#ffb04a', o: '#ff7a2a' }, haze: '#ffb870' },
  bone_whale_calf: { rows: ['..wWWw..', '.WWWWWW.', 'WeWWWWeW', 'WWoWWoWW', '.wwwwww.', '..dddd..'], pal: { W: '#e6dcc6', w: '#b8a98e', d: '#54423c', e: '#ffb04a', o: '#ff7a2a' }, haze: '#ffb870' },
  bone_whale: { rows: ['...wwww...', '.WWWWWWWW.', 'WWeWWWWeWW', 'woWWooWWow', 'WwwwwwwwwW', '.dWdWWdWd.'], pal: { W: '#e6dcc6', w: '#b8a98e', d: '#54423c', e: '#ffb04a', o: '#ff7a2a' }, haze: '#ffb060' },
  ancient_bone_whale: { rows: ['w..wWWw..w', 'WwWWooWWwW', 'WeWWWWWWeW', 'WooWWWWooW', 'wdwdwwdwdw', '.WdWddWdW.'], pal: { W: '#cfc0a4', w: '#97866c', d: '#54423c', e: '#ffb04a', o: '#ff7a2a' }, haze: '#ff8a3a' },
  // monsters of the tide
  lampwick: { rows: ['..yy..', '.yWWy.', '.oWWo.', '.CCCC.', 'CeCCeC', '.CnnC.'], pal: { y: '#ffc24a', W: '#fff6cc', o: '#ff8a2a', C: '#efe3c8', e: '#3a2418', n: '#a5744a' }, haze: '#ffd070' },
  shellcrab: { rows: ['..SSSS..', '.SsSSsS.', 'SSSssSSS', '.eCCCCe.', 'cCCCCCCc', 'c.c..c.c'], pal: { S: '#8c7a6e', s: '#5c4e48', C: '#c4583c', c: '#8f3a28', e: '#fff0c0' }, haze: '#ff9a60' },
  hornstove: { rows: ['h......h', 'hH.dd.Hh', '.HIIIIH.', '.eIIIIe.', '.IoyyoI.', '.dIIIId.'], pal: { h: '#e8d8b8', H: '#a8947a', I: '#5a5054', d: '#383034', e: '#ffb04a', o: '#ff6a2a', y: '#ffe08a' }, haze: '#ff8a3a' },
  forge_guard: { rows: ['.IIIIII.', 'IIHHHHII', 'IdeeeedI', 'IHHyyHHI', 'dIoyyoId', '.dIIIId.'], pal: { I: '#6a6468', H: '#8d868a', d: '#383438', e: '#ffb04a', y: '#ffe08a', o: '#ff6a2a' }, haze: '#ffa040' },
};
