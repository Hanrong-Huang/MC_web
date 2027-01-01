// The things in a traveller's bag, as somebody here would have made them:
// lamellar plates laced with cord, boat-shaped ingots, a spoon compass, glazed
// medicine jars, meat on a straw rope and on a skewer. They go over the plainer
// sprites of Textures.ts by name.

import { Px, outlinePx, spritePx, type Ctx } from './TexturesKit';

type Cols = Record<string, string>;
const made = (rows: string[], cols: Cols, dark = 0.34) => (c: Ctx): void => outlinePx(spritePx(rows, cols), dark).put(c, 0, 0);
const HAFT = { H: '#9c7440', h: '#664722' }, CORD = { T: '#d2bd8e', t: '#8c7450' };

// --- metals and stones ---------------------------------------------------------

/** An ingot cast in a boat-shaped mould: two horns and a swell between them. */
const INGOT = [
  '................', '................', '................', '................', '..hL........Lm..', '.hwLL......LLMm.', '.hLLLm.hhL.LLMm.', '.hLLLLhwLLMLMMm.',
  '..hLLLLLLMMMMm..', '..LLLLLMMMMMmd..', '...LLMMMMMMmd...', '...MMMMMMmmdd...', '....mmmmmddd....', '................', '................', '................',
];
/** A raw gem still standing in its piece of rock. */
const GEM = [
  '................', '.......w........', '......hwb.......', '......hwbb......', '..h...hwbb......', '..hb.hhwbbd.hb..', '..hb.hhwbbd.hbd.', '..hbbhhwbbdhhbd.',
  '..hbbhhwbbdhbbd.', '.rRbbhhwbddhbdr.', '.RRRbbhwbdRbbRr.', '.RRrRRbbdRRRRrr.', '..rRRRRRrRRRrr..', '...rrRRrrrrr....', '................', '................',
];
const ROCK = { R: '#7c7466', r: '#565044' };
const TWIG = [
  '................', '............Hh..', '...........HHh..', '...........Hh...', '..........Hh....', '......Hh.HHh....', '.......HhHh.....', '........HHh.....',
  '.......HHh......', '.......Hh.......', '......Hh........', '.....HHh........', '....HHh.........', '....Hh..........', '...Hh...........', '................',
];
const LUMPS = [
  '................', '................', '......hhh.......', '.....hwKKk......', '....hwKKKkk.....', '....KKKKkkk.....', '....hhKkkkk.hh..', '..hhwKKkkkkhwKk.',
  '.hwwKKKhkkkKKKk.', '.hKKKKwKKkKKKkk.', '.KKKKKKKkkKKkkk.', '.kKKKkkKKKkkkk..', '..kkkk..kkkk....', '................', '................', '................',
];

/** A disc of green stone with a hole in it, on a red cord: what the villagers count in. */
function token(c: Ctx): void {
  const p = new Px();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 6.5, r = Math.hypot(dx, dy); if (r > 5.6 || r < 1.7) continue;
    const lit = -(dx + dy) / r + (r > 4.4 ? 0.5 : r < 2.6 ? -0.9 : 0);
    p.set(x, y, lit > 1.1 ? '#d2f5d4' : lit > 0.3 ? '#8fdc9c' : lit > -0.7 ? '#4cb06c' : '#2d8150');
  }
  for (const [x, y, k] of [[7, 5, '#c8452a'], [8, 4, '#c8452a'], [8, 3, '#e0623c'], [7, 2, '#c8452a'], [8, 12, '#c8452a'], [7, 13, '#e0623c'], [8, 13, '#c8452a'], [7, 14, '#98311c'], [8, 14, '#c8452a'], [9, 14, '#98311c']] as const) p.set(x, y, k);
  outlinePx(p, 0.32).put(c, 0, 0);
}

// --- pails, jars, little goods ---------------------------------------------------

/** A hammered pail with a band of copper and a handle wound with cord. */
const PAIL = [
  '................', '.....TtTtTt.....', '....L......m....', '...L........m...', '..MLLLLLLLLLLm..', '..LkgkkkkkkkMm..', '..LMkkkkkkkMmm..', '..LMLLLLLLMMmd..',
  '...LMMMMMMMmd...', '...RrRRRRRRrR...', '...LMMMMMMmmd...', '....LMMMMMmd....', '....RrRRRRrR....', '....LMMMMmmd....', '.....mmmmdd.....', '................',
];
const pail = (k: string, g: string): ((c: Ctx) => void) => made(PAIL, { ...CORD, L: '#dcdcd2', M: '#aaa99f', m: '#7d7b73', d: '#57554f', R: '#b87246', r: '#8a5030', k, g });
/** A small high-shouldered jar: glazed in the colour of what is in it, a knotted rag for a stopper, a paper label. */
const JAR = [
  '................', '......rRRr......', '......RRrR......', '.......TT.......', '......wCCc......', '....wwCCCCCc....', '...wWCCCCCCcc...', '...wWCCCCCCcc...',
  '...CwCCCCCCcd...', '....CCCCCCcc....', '....PPPPPPPp....', '....PkPPkPPp....', '....CCCCCCcd....', '.....CCCCcd.....', '.....CCCCcd.....', '................',
];
/** The same in clear glass, corked. */
const FLASK = [
  '................', '......oOOo......', '......oOoo......', '.......TT.......', '......wGGg......', '....wwGGGGGg....', '...wWGGGGGGGg...', '...wWCCCCCCCg...',
  '...wCCCCCCCcg...', '....wCCCCCcg....', '....wCCCCCcg....', '....wCCCCCcg....', '....GCCCCCcg....', '.....GCCCcg.....', '.....ggggg......', '................',
];
const mix = (a: string, b: string, t: number): string => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const jar = (C: string): ((c: Ctx) => void) => made(JAR, { ...CORD, C, c: mix(C, '#1c1420', 0.34), d: mix(C, '#140e18', 0.56), w: mix(C, '#fff6e0', 0.45), W: mix(C, '#fff6e0', 0.78), R: '#b84a30', r: '#8a3220', P: '#e6d3a6', p: '#b39a6a', k: '#6a3a26' });
const flask = (C: string | null): ((c: Ctx) => void) => made(FLASK, { ...CORD, o: '#8a6238', O: '#b48a54', G: '#a9bfba', g: '#708a88', w: '#e4efe8', W: '#ffffff', C: C ?? '#8fa6a2', c: C ? mix(C, '#1c1420', 0.3) : '#7c9490' });
/** Colour for the brush, in a shallow china dish. */
const DISH = [
  '................', '................', '................', '................', '......LDDd......', '....DDLLDDDD....', '..wDDLDDDDDDDs..', '.wWWDDDDDDDdWWs.',
  '.wWWWDDDDddWWWs.', '..wWWWWWWWWWWs..', '...wbWWbWWbWs...', '....wWWWWWWs....', '......ssss......', '................', '................', '................',
];
const dish = (D: string): ((c: Ctx) => void) => made(DISH, { D, d: mix(D, '#141018', 0.35), L: mix(D, '#fff4dc', 0.5), w: '#fbf4e2', W: '#e2d8c2', s: '#a99e88', b: '#4b6fa0' }, 0.3);
/** Powder in a twist of paper, some of it out already. */
const TWIST = [
  '................', '................', '...........PP...', '.........PPPp...', '.......PPPPPp...', '.....PPPPPPpp...', '....PrRPPPPp....', '...rRLRRPPpp....',
  '..rRRRRRRPp.....', '..RRLRRRRRp.....', '.rRRRRRRRRr.....', '.RRRRLRRRRRr....', '..rRRRRRRRr..r..', '....rrrrr..r....', '................', '................',
];
const twist = (R: string, L: string, r: string): ((c: Ctx) => void) => made(TWIST, { R, L, r, P: '#dcc795', p: '#a98f5c' });

/** The old compass: a spoon that swings round on a bronze plate. */
const SPOON = [
  '................', '.BBBBBBBBBBBBBb.', '.BkBBBkBBBkBBkb.', '.BBwwwwBBBBBBBb.', '.BwwWWWsBBBBBBb.', '.BwWWWWsBBBBBkb.', '.BwWWWssBBBBBBb.', '.kBsWssrBBBBBBb.',
  '.BBBssrRrBBBBBb.', '.BBBBBBrRrBBBkb.', '.BkBBBBBrRrBBBb.', '.BBBBBBBBrRrBBb.', '.BBBkBBBkBrrBkb.', '.bbbbbbbbbbbbbb.', '.dddddddddddddd.', '................',
];
const spoon = (B: string, r = '#c8452a'): ((c: Ctx) => void) => made(SPOON, { B, b: mix(B, '#1a1210', 0.22), k: mix(B, '#1a1210', 0.5), d: mix(B, '#1a1210', 0.35), D: mix(B, '#1a1210', 0.6), w: '#f4efdf', W: '#c9c1ab', s: '#8d8570', R: r, r: mix(r, '#1a1210', 0.25) });
/** A sundial, its shadow on the third mark. */
const DIAL = [
  '................', '...........Y....', '..........Yy....', '....LLLLLLYLL...', '..LLWWWWWYWWWLs.', '..LWkWWWYyWWkWs.', '.LWWWWWWYWWWWWWs', '.LWWWWWYkkkWWWWs',
  '.LWkWWWYWWWkkWks', '.LWWWWWWWWWWWWWs', '..LWWkWWWWWkWWs.', '..ssLLWWkWLLsss.', '....ssssssssss..', '.....SSssssS....', '....SSSSSSSSS...', '................',
];

// --- cloth, hide, line --------------------------------------------------------------

const ROLL = [
  '................', '................', '..........LLL...', '........LLLlLL..', '......LLLLllDL..', '.....LTLLLlDdL..', '....LLLTLLlDDL..', '...LLLLtLLlTD...',
  '..LLLLLLLlDtd...', '..LlDlLLlDDd....', '..lDdDlLDDd.....', '..lDLDlDDd......', '..LlDllDd.......', '...LLLDd........', '................', '................',
];
const SPOOL = [
  '................', '................', '....HHHHHHHH....', '....hhhhhhhh....', '.....WWwWWs.....', '.....wWWwWs.....', '.....WWwWWs.....', '.....wWWwWs.....',
  '.....WWwWWsWw...', '.....wWWwWs.W...', '....HHHHHHHH.w..', '....hhhhhhhh.W..', '...........Ww...', '.........Ww.....', '................', '................',
];
const PLUME = [
  '................', '...........wW...', '..........wWWb..', '.........wWbWb..', '........wWHbW...', '.......wWbHWb...', '.......WWHWb....', '......wWHbWb....',
  '......WbHWb.....', '.....wWHWWb.....', '.....WHbWb......', '.....WHWb.......', '....bHbb........', '....H...........', '...H............', '................',
];
const SADDLE = [
  '................', '..........BB....', '..BB......BbB...', '..BbB....BbbB...', '..BbbBBBBbbbB...', '...BbbbbbbbbBB..', '.rRRBBBBBBBRRRr.', '.rYRYRYRYRYRYRr.',
  '.rRRRRRRRRRRRRr.', '..rYRYRYRYRYRr..', '..rRRRRRRRRRRr..', '...T.T.T.T.T....', '...t.t.t.t.t....', '................', '................', '................',
];
const SCROLL = [
  '................', '.HhPPPPPPPPPPHh.', '.Hhppppppppppsh.', '...PPPPPPPPPP...', '...PgggPPbbPP...', '...PgGggPPbbP...', '...PPggPPPPbb...', '...PPPPrPPPPb...',
  '...PPPrPPggPP...', '...PPrPPgGGgP...', '...PXPPPPggPP...', '...PPPPPPPPPP...', '.HhPPPPPPPPPPHh.', '.Hhppppppppppsh.', '................', '................',
];
/** A striker with a steel lip: the spark is struck against the pouch itself. */
const STRIKER = [
  '................', '..FFf...........', '.FfFFg....y.....', '.FFFfgg....r....', '..FFggg..y......', '...gg...r..y....', '................', '...BBBBBBBBBB...',
  '..BbbYbbbbYbbB..', '..BbbbbYYbbbbB..', '..BbbYbbbbYbbB..', '..BBBBBBBBBBBB..', '.SSSSSSSSSSSSSS.', '.Ss..........sS.', '..sSSSSSSSSSSs..', '................',
];
const HOE = [
  '................', '..........LLL...', '.......LLLMMMm..', '.....LLMMMMmTt..', '....LMMMmm.tTh..', '....Mmm...THt...', '....m....Hh.....', '........HHh.....',
  '.......Hh.......', '......Hh........', '.....Hh.........', '....THt.........', '....Hh..........', '...Hh...........', '..Hh............', '................',
];

/** A round shield plaited from cane. */
function cane(c: Ctx): void {
  const p = new Px();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy); if (r > 7.1) continue;
    const lit = -(dx + dy) / 10, ring = Math.floor(r * 0.95), turn = Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * (2 + ring * 2));
    if (r < 1.9) { p.set(x, y, lit > 0.03 ? '#e0623c' : '#98311c'); continue; }
    if (r > 6) { p.set(x, y, lit > 0.2 ? '#c99a56' : lit > -0.5 ? '#9a6c34' : '#6c4822'); continue; }
    const on = (ring + turn) & 1;
    p.set(x, y, on ? (lit > 0 ? '#ecd08c' : '#c9a35c') : (lit > 0 ? '#bd9350' : '#8f6a34'));
  }
  outlinePx(p, 0.32).put(c, 0, 0);
}

// --- food ---------------------------------------------------------------------------

const ON_STRAW = [
  '......TtT.......', '.....T...t......', '.....t...T......', '......TtT.......', '.......T........', '....FFFTFFFF....', '...FRRRtRRRRF...', '...FFFTtTFFFF...',
  '...RRRRRRRRRRr..', '...RRWRRRRWRRr..', '...FFFWFFFFFFf..', '...RRRRRRRRRr...', '....RRRWRRRRr...', '....FFFFFFFf....', '.....rrrrrr.....', '................',
];
const SKEWER = [
  '................', '............HH..', '..........CCh...', '.........CLCCc..', '.........CCCcc..', '.......CCcccc...', '......CLCCc.....', '......CCCcc.....',
  '....CCcccc......', '...CLCCc........', '...CCCcc........', '....ccc.........', '..Hh............', '.Hh.............', '................', '................',
];
const raw = (R: string, F: string): ((c: Ctx) => void) => made(ON_STRAW, { R, r: mix(R, '#1c0a0c', 0.3), W: mix(R, '#fff0e0', 0.55), F, f: mix(F, '#5a3020', 0.3), ...CORD });
const cooked = (C: string): ((c: Ctx) => void) => made(SKEWER, { C, c: mix(C, '#1c0e08', 0.38), L: mix(C, '#ffe4b0', 0.5), H: '#c8a468', h: '#8a6a3c' });

// --- armour: plates laced in rows with cord, a mirror over the heart -------------------

const HELM = [
  '.......rR.......', '.......Lr.......', '......LMm.......', '.....LLMMm......', '....LLMMMMm.....', '...LLMMMMMMm....', '...LMMMMMMMm....', '..TTTTTTTTTTTt..',
  '..LmLmLmLmLmLd..', '..MLMLMLMLMLMd..', '..LmLm....LmLd..', '..MLM......MLd..', '..LmL......Lmd..', '..ddd......ddd..', '................', '................',
];
const PLATES = [
  '................', '...TTT....TTT...', '..LMMT....TMMd..', '..LMMMT..TMMMd..', '..LMLMLMMLMLMd..', '...LMLWWWmLMd...', '...MLWWWMmMLd...', '...LMWWMmmLMd...',
  '...MLMmmmMLMd...', '..TTTTTTTTTTTt..', '..LmLmLmLmLmLd..', '..MLMLMLMLMLMd..', '..LmLmLmLmLmLd..', '.MLMLM.dd.LMLMd.', '.dddd......dddd.', '................',
];
const TASSETS = [
  '................', '..TTTTTYYTTTTt..', '..LLMMMttMMMmd..', '..LmLmLt.LmLmd..', '..MLMLMt.MLMLd..', '..LmLmLt.LmLmd..', '..MLMLMt.MLMLd..', '..LmLmLt.LmLmd..',
  '..TTTTTt.TTTTt..', '...cCCc...cCCc..', '...LLMm...LLMm..', '...cCCc...cCCc..', '...cCCc...cCCc..', '....cc.....cc...', '................', '................',
];
const TALL_BOOTS = [
  '................', '................', '.......LMMMm....', '.......LMMMm....', '..LMMMmTTTTt....', '..LMMMmLMMMm....', '..TTTTtLMMMm....', '..LMMMmLMMMm..L.',
  '..LMMMmLMMMMmLM.', '..LMMMm.CCCCCCC.', '..LMMMMm..L.....', '..LMMMMMmLM.....', '..CCCCCCCCC.....', '..ccccccccc.....', '................', '................',
];
// the soft ones: a fur cap with flaps, a wrapped jacket, trousers bound at the shin
const CAP = [
  '................', '................', '......LLLm......', '....LLMMMMm.....', '...LMMtMMMMm....', '...LMMtMMMMm....', '..FFfFFfFFfFF...', '..fFFfFFfFFfF...',
  '..FfFFfFFfFFf...', '..LMm......LMm..', '..LMm......LMm..', '..FfF......FfF..', '...T........T...', '...t........t...', '................', '................',
];
const JACKET = [
  '................', '....FFFFFFFF....', '..LLfFFffFFfMm..', '.LMMMfF..FfMMMm.', '.LMMMMtffTMMMMm.', '.LMMMMMTMMMMMMm.', '..mLMMMMTMMMMm..', '...LMMMMMTMMm...',
  '...LMMMMMTMMm...', '..TTTTTTTTTTTt..', '...LMMMMMTMMm...', '..LMMMMMMTMMMm..', '..LMMMMMMTMMMm..', '..FfFfFfFfFfFf..', '................', '................',
];
const TROUSERS = [
  '................', '...TTTTYYTTTt...', '...LMMMMMMMMm...', '...LMMMMMMMMm...', '...LMMMmMMMMm...', '...LMMm..LMMm...', '...LMMm..LMMm...', '..LMMMm..LMMMm..',
  '..TtTt....TtTt..', '..tTtT....tTtT..', '..TtTt....TtTt..', '..tTtT....tTtT..', '...LMm....LMm...', '................', '................', '................',
];
/** A wide hat cut from a turtle's shell. */
const SHELL_HAT = [
  '................', '................', '.......LL.......', '......LMMm......', '....LLMdMMmm....', '...LMMdMMdMMm...', '..LMdMMMdMMdMm..', '.LMMMdMMMMdMMMm.',
  '.mmmmmmmmmmmmmm.', '...T........T...', '...t........t...', '....T......T....', '.....TttttT.....', '................', '................', '................',
];
interface Metal { L: string; M: string; m: string; d: string; W: string; T?: string; t?: string; C?: string; c?: string }
const METALS: Record<string, Metal> = {
  iron: { L: '#d2d4cf', M: '#a3a7a4', m: '#767b7a', d: '#4c5152', W: '#f4f4ee' },
  gold: { L: '#f8dc78', M: '#dcae3c', m: '#a87a22', d: '#6e4c14', W: '#fff4c0', T: '#c8452a', t: '#8a2c1a' },
  diamond: { L: '#a6efe2', M: '#55c4b8', m: '#2f8f8a', d: '#1c5a5c', W: '#e6fff8', T: '#e0cf9a', t: '#9a8450' },
  netherite: { L: '#82757a', M: '#574d55', m: '#3c343c', d: '#221c22', W: '#a8989a', T: '#d8743a', t: '#8c4420' },
  copper: { L: '#f0a87c', M: '#c8764a', m: '#965030', d: '#5c2e1c', W: '#ffdcc0', T: '#6fb09a', t: '#41766a' },
};

export const MADE: Record<string, (c: Ctx) => void> = {
  iron_ingot: made(INGOT, { w: '#ffffff', h: '#eceae2', L: '#cfcfc9', M: '#a6a8a6', m: '#7f8382', d: '#5c6061' }),
  gold_ingot: made(INGOT, { w: '#fffbe0', h: '#ffeaa0', L: '#f8cf58', M: '#e0a832', m: '#b87f20', d: '#8a5a14' }),
  copper_ingot: made(INGOT, { w: '#fff0e4', h: '#ffcaa4', L: '#e8946a', M: '#c86c44', m: '#9c4c30', d: '#6e3222' }),
  netherite_ingot: made(INGOT, { w: '#b8a8a0', h: '#8a7e84', L: '#665c66', M: '#4c444e', m: '#383239', d: '#262128' }, 0.5),
  diamond: made(GEM, { ...ROCK, w: '#f0fffb', h: '#9af0e4', b: '#48c8bc', d: '#23868a' }),
  emerald: token,
  stick: made(TWIG, { H: '#a57e48', h: '#6a4a26' }),
  coal: made(LUMPS, { w: '#8a93a2', h: '#4e5663', K: '#2c2f37', k: '#17181d' }, 0.5),
  flint_and_steel: made(STRIKER, { F: '#6a6e78', f: '#9298a4', g: '#3a3d46', y: '#ffe08a', r: '#f0822e', B: '#6e4224', b: '#9a6236', Y: '#d8ac4e', S: '#c9cbc6', s: '#83878a' }),
  redstone: twist('#dc2a1c', '#ff9478', '#9c160c'), gunpowder: twist('#565049', '#8c857a', '#36322d'),
  bucket: pail('#3a3632', '#2a2724'), water_bucket: pail('#3566c8', '#a8c8ff'), lava_bucket: pail('#e8641c', '#ffdc6a'), milk_bucket: pail('#efe9da', '#ffffff'),
  glass_bottle: flask(null), water_bottle: flask('#4a78d0'), experience_bottle: flask('#a8dc3c'), honey_bottle: flask('#f0a42c'), maple_syrup: flask('#b8601c'), flower_tea: flask('#dc8ac8'),
  potion_healing: jar('#cc3228'), potion_swiftness: jar('#7cb4d0'), potion_night_vision: jar('#3a3c9c'), potion_water_breathing: jar('#3a78a8'),
  potion_fire_resistance: jar('#e0903a'), potion_strength: jar('#8a2c34'), potion_leaping: jar('#54b848'), potion_regeneration: jar('#d078b0'),
  red_dye: dish('#c02c24'), orange_dye: dish('#e8801e'), yellow_dye: dish('#f0c832'), lime_dye: dish('#8cc82c'), cyan_dye: dish('#1c969c'), blue_dye: dish('#3a48b0'), purple_dye: dish('#8a34b8'), black_dye: dish('#26242a'),
  compass: spoon('#8a6a3a'), recovery_compass: spoon('#2f6a74', '#6ae0e8'), portal_compass: spoon('#563086', '#ff8a3a'),
  clock: made(DIAL, { Y: '#e8b04a', y: '#a87428', L: '#f2e9d0', W: '#cfc4a6', s: '#857a62', k: '#3e362b', S: '#6a604e' }),
  leather: made(ROLL, { ...CORD, L: '#b87a46', l: '#d69c66', D: '#8a5630', d: '#64391e' }),
  string: made(SPOOL, { ...HAFT, W: '#efe7d2', w: '#cbbf9f', s: '#9a8d6c' }),
  feather: made(PLUME, { w: '#fbf3dd', W: '#dfcfa8', b: '#8a5c34', H: '#5e3c20' }, 0.4),
  saddle: made(SADDLE, { ...CORD, B: '#7a4c28', b: '#b07c48', R: '#b0402a', r: '#7a2818', Y: '#e4b85a' }),
  map: made(SCROLL, { H: '#a8763c', h: '#6c4620', P: '#e8d6a8', p: '#bfa672', s: '#a08858', g: '#8aa65a', G: '#56803a', b: '#5f95b8', r: '#b0402a', X: '#b0402a' }),
  hoe: made(HOE, { ...HAFT, ...CORD, L: '#caa870', M: '#a8864e', m: '#846638' }),
  shield: cane,
  beef: raw('#c43a38', '#f0d4c0'), porkchop: raw('#e48488', '#f8e2d4'), mutton: raw('#b84a50', '#f2dcc8'), chicken: raw('#ecc4a8', '#f8e6d2'), venison: raw('#8c2a34', '#d8a894'), raw_duck: raw('#cc8a70', '#f0d0b4'),
  cooked_beef: cooked('#8a4a28'), cooked_porkchop: cooked('#c0804a'), cooked_mutton: cooked('#9c5a34'), cooked_chicken: cooked('#d89c4e'), cooked_venison: cooked('#6c3822'), cooked_duck: cooked('#b8602c'),
  turtle_helmet: made(SHELL_HAT, { ...CORD, L: '#a8cc74', M: '#6c9c4c', m: '#456e36', d: '#35562c' }),
};
for (const [name, x] of Object.entries(METALS)) {
  const cols: Cols = { T: '#b0462c', t: '#74291a', Y: '#e4b85a', R: '#d8603c', r: '#a83c24', C: '#5a4a40', c: '#3c302a', ...x };
  MADE[`${name}_helmet`] = made(HELM, cols); MADE[`${name}_chest`] = made(PLATES, cols); MADE[`${name}_legs`] = made(TASSETS, cols); MADE[`${name}_boots`] = made(TALL_BOOTS, cols);
}
{
  const cols: Cols = { ...CORD, L: '#b87e4c', M: '#8e5a34', m: '#653c22', F: '#e0cba0', f: '#b09a70', Y: '#e4b85a', C: '#4c3222', c: '#33201a' };
  MADE.leather_helmet = made(CAP, cols); MADE.leather_chest = made(JACKET, cols); MADE.leather_legs = made(TROUSERS, cols); MADE.leather_boots = made(TALL_BOOTS, cols);
}
