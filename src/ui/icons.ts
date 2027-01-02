// Hand-drawn 16×16 interface icons (touch buttons, menu entries, HUD chip).
// One character per pixel, '.' is transparent; pictures are centred vertically.

const PAL: Record<string, string> = {
  w: '#f4ead4', W: '#ffffff', k: '#1c1511', g: '#6fb046', G: '#4a8030', b: '#8a5a33', B: '#5f3c20', s: '#c9d2da', S: '#8b97a3',
  y: '#ffd45e', Y: '#e09a2b', r: '#e2574a', R: '#9c2f27', c: '#8fd0ef', C: '#4d94c4', p: '#b98ae6', P: '#7a4db0', n: '#b8a88e', o: '#f08a3c',
};

const ART: Record<string, string[]> = {
  jump: ['..........wwww..........', '.........wwwwww.........', '..ww.....wwwwww.....ww..', '..www....wwwwww....www..', '...www....wwww....www...', '....wwww.wwwwww.wwww....', '.....wwwwwwwwwwwwww.....', '.......wwwwwwwwww.......', '........wwwwwwww........', '........wwwwwwww........', '........wwwwwwww........', '.......wwwwwwwwww.......', '......wwww....wwww......', '.....wwww......wwww.....', '.....www........wwww....', '.....wwww........www....', '......www.......www.....', '................ww......', '....y......y......y.....', '....y......y......y.....', '....y......y......y.....', '........................', '..nnnnnnnnnnnnnnnnnnnn..'],
  up: ['.......cc.......', '......cccc......', '.....cccccc.....', '....cccccccc....', '...cccccccccc...', '..cccccccccccc..', '..CCCCccccCCCC..', '......cccc......', '......cccc......', '......cccc......', '......CCCC......'],
  down: ['......cccc......', '......cccc......', '......cccc......', '......cccc......', '..cccccccccccc..', '..CccccccccccC..', '...CccccccccC...', '....CccccccC....', '.....CccccC.....', '......CccC......', '.......CC.......'],
  sneak: ['............wwwww.......', '...........wwwwwww......', '...........wwwwwww......', '...........wwwwwww......', '......wwwwwwwwwww.......', '.....wwwwwwwwwww........', '....wwwwwwwwwwwwww......', '....wwwwwwwwww.wwww.....', '....wwwwwwwww...www.....', '....wwwwwwww............', '...wwwwwwwwwwww.........', '...wwww...wwwwww........', '...wwww.....wwww........', '....wwww....www.........', '.....www....www.........', '....wwww....wwww........', '........................', '..nnnnnnnnnnnnnnnnnnnn..'],
  dismount: ['..........ww....', '..........www...', '..wwwwwwwwwwww..', '..wwwwwwwwwwwww.', '..wwwwwwwwwwww..', '..........www...', '..........ww....', '................', '..bbbbbbbbbb....', '.bbbbbbbbbbbb...', '.BB........BB...', '.BB........BB...'],
  pause: ['...www....www...', '...www....www...', '...www....www...', '...www....www...', '...www....www...', '...www....www...', '...www....www...', '...www....www...', '...www....www...', '...nnn....nnn...'],
  tip: ['.....yyyyyy.....', '....yyWWyyyy....', '...yyWyyyyyyy...', '...yWyyyyyyyy...', '...yyyyyyyyyy...', '...yyyyyyyyyy...', '....yyyyyyyy....', '.....yyyyyy.....', '......yyyy......', '......SSSS......', '......ssss......', '......SSSS......', '.......ss.......'],
  chat: ['..wwwwwwwwwwww..', '.wwwwwwwwwwwwww.', '.wwwwwwwwwwwwww.', '.wwkkwwkkwwkkww.', '.wwkkwwkkwwkkww.', '.wwwwwwwwwwwwww.', '.wwwwwwwwwwwwww.', '..nnnwwwnnnnnn..', '....www.........', '...ww...........'],
  fly: ['.ww..........ww.', 'wwww........wwww', 'wwwww.wwww.wwwww', 'wwwwwwwwwwwwwwww', '.wwwwwwwwwwwwww.', '..nwwwwwwwwwwn..', '...nnwwwwwwnn...', '......wwww......', '.......ww.......'],
  pick: ['..ssssssss......', '..sWssSsss......', '..ssssssss......', '..sSsssSss.ww...', '..sssSsss.wwww..', '..ssssss.wwwww..', '..SSSSS.nnww....', '.......wnn......', '......ww........', '.....ww.........', '....ww..........', '....w...........'],
  fs: ['wwwww......wwwww', 'wwwww......wwwww', 'ww............ww', 'ww............ww', 'ww............ww', '................', '................', 'ww............ww', 'ww............ww', 'ww............ww', 'wwwww......wwwww', 'nnnnn......nnnnn'],
  eye: ['.....wwwwww.....', '...wwwwwwwwww...', '..wwwwkkkkwwww..', '.wwwwkkcckkwwww.', '.wwwwkkcckkwwww.', '..wwwwkkkkwwww..', '...wwwwwwwwww...', '.....nnnnnn.....'],
  players: ['...ww......ww...', '..wwww....wwww..', '..wwww....wwww..', '...ww......ww...', '.wwwwww..wwwwww.', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'nnnnnnnnnnnnnnnn'],
  attack: ['........................', '.....................ss.', '....................sWS.', '...................sWS..', '..................sWS...', '.................sWS....', '................sWS.....', '...............sWS......', '..............sWS.......', '.............sWS........', '............sWS.........', '...........sWS..........', '..........sWS...........', '...o.....sWS............', '..YyY...sWS.............', '...YyY.sWS..............', '....YyYWS...............', '.....YyY................', '....BbYyY...............', '...BbB.Yyo..............', '..BbB...Yy..............', '.ybB....................', '.YY.....................', '........................'],
  use: ['.....ww.........', '.....ww.ww......', '.....ww.ww.ww...', '.....ww.ww.ww...', '.....ww.ww.ww...', '..ww.wwwwwwww...', '..wwwwwwwwwww...', '..wwwwwwwwwww...', '...wwwwwwwwww...', '....wwwwwwwn....', '.....wwwwwn.....', '.....nnnnn......'],
  swap: ['..........ww....', '..........www...', '..wwwwwwwwwwww..', '..wwwwwwwwwwwww.', '..nnnnnnnnwwww..', '..........wnn...', '................', '....ww..........', '...www..........', '..wwwwwwwwwwww..', '.wwwwwwwwwwwww..', '..wwwwnnnnnnnn..', '...nnw..........'],
  bag: ['......kkkk......', '.....kkkkkk.....', '.....kk..kk.....', '...bbbbbbbbbb...', '..bbbbbbbbbbbb..', '..bBBBBBBBBBBb..', '..bbbbyyyybbbb..', '..bbbbyYYybbbb..', '..bbbbbyybbbbb..', '..bbbbbbbbbbbb..', '..bbbbbbbbbbbb..', '..BBBBBBBBBBBB..', '...BBBBBBBBBB...'],
  lock: ['.....wwwwww.....', '....ww....ww....', '....ww....ww....', '....ww....ww....', '..yyyyyyyyyyyy..', '..yyyyykkyyyyy..', '..yyyyykkyyyyy..', '..yyyyyykyyyyy..', '..yyyyyyyyyyyy..', '..YYYYYYYYYYYY..'],
  run: ['.........www....', '.........www....', '....wwww.ww.....', '...ww.wwwww.....', '......wwww.ww...', '.....wwwwwww....', '.....www........', '....wwwww.......', '..www..www......', '.www....ww......', '.ww.....www.....'],
  heart: ['..rrrr..rrrr....', '.rWrrrrrrrrrr...', '.rrrrrrrrrrrr...', '.rrrrrrrrrrrr...', '..rrrrrrrrrr....', '...rrrrrrrr.....', '....RrrrrR......', '.....RrrR.......', '......RR........'],
  food: ['..yy............', '.yYyy...gg......', '..yy.y.gg.......', '..y..yygggyy....', '....yyygyyyyy...', '...yyyyyyyyyY...', '..yyyyyyyyyyY...', '..yyyyyyyyyYY...', '...yyyyyyyYY....', '....YYYYYYY.....'],
  paw: ['....ww..ww......', '...wwww.www.....', '.w.wwww.www.ww..', 'www.ww...w..www.', 'www..........ww.', '.w..wwwwww...w..', '...wwwwwwww.....', '..wwwwwwwwww....', '..wwwwwwwwww....', '..nwwwnnwwwn....', '...nnn..nnn.....'],
  coin: ['.....gggggg.....', '....gWWggggg....', '...gWggggggGg...', '..gWggggggggGg..', '..gggggggggGGg..', '..ggggggggGGGg..', '...gggggGGGGg...', '....ggGGGGGg....', '.....GGGGGG.....'],
  saddle: ['.....bbbbbb.....', '...bbbbbbbbbb...', '..bbBbbbbbbBbb..', '.bbbbbbbbbbbbbb.', '.bBBBBBBBBBBBBb.', '..bb..yy..bb....', '..bb..yy..bb....', '..BB..yy..BB....', '......yy........', '.....yyyy.......', '.....y..y.......', '.....yyyy.......'],
  bucket: ['....wwwwwwww....', '...w........w...', '..wssssssssssw..', '..sWWWWWWWWWWs..', '..sWWWWWWWWWWs..', '..SssssssssssS..', '...ssssssssss...', '...ssssssssSS...', '...ssssssssSS...', '....sssssSSS....', '....SSSSSSSS....'],
  shears: ['.ss.........ss..', '.sss.......sss..', '..sss.....sss...', '...sss...sss....', '....sss.sss.....', '.....sssss......', '......kSk.......', '.....rrkrr......', '...rrr...rrr....', '..rr.r...r.rr...', '..r..r...r..r...', '..rrrr...rrrr...'],
  sit: ['.....wwww.......', '.....wwww.......', '.....nwwn.......', '....wwwww.......', '....wwwww.......', '....wwwwwwwww...', '....wwwwwwwwww..', '...........www..', '..bbbbbbbbb.ww..', '..BBBBBBBBB.www.', '..BB.....BB.....', '..BB.....BB.....'],
  play: ['...ww...........', '...wwww.........', '...wwwwww.......', '...wwwwwwww.....', '...wwwwwwwwww...', '...wwwwwwwwwwww.', '...wwwwwwwwwwww.', '...wwwwwwwwww...', '...wwwwwwww.....', '...wwwwww.......', '...wwww.........', '...nn...........'],
  worlds: ['.www...www...ww.', '.wwwwwwwwwwwwwn.', '.wrwwnwwwnwwwwn.', '.wwrwnwwnwwrwrn.', '.wwwwrwnnwwwrwn.', '.wwnwnrwnwwrwrn.', '.wnnwnwrwrrwwwn.', '.wwwwnwwrwwwwwn.', '.wwwnnwwwwwnwwn.', '.wwwwnwwwwwwwwn.', '.nnn.nnnn.nnn.n.'],
  plus: ['......wwww......', '......wwww......', '......wwww......', '......wwww......', '..wwwwwwwwwwww..', '..wwwwwwwwwwww..', '..wwwwwwwwwwww..', '..nnnnwwwwnnnn..', '......wwww......', '......wwww......', '......nnnn......'],
  gear: ['......ssss......', '..ss..ssss..ss..', '..ssssssssssss..', '...ssssssssss...', '..ssss....ssss..', 'sssss......sssss', 'sssss......sssss', '..sss......sss..', '..ssss....ssss..', '...ssssssssss...', '..ssssssssssss..', '..SS..ssss..SS..', '......SSSS......'],
  keys: ['wwwwwwwwwwwwwwww', 'wkkwkkwkkwkkwkkw', 'wkkwkkwkkwkkwkkw', 'wwwwwwwwwwwwwwww', 'wkkkwkkwkkwkkkww', 'wkkkwkkwkkwkkkww', 'wwwwwwwwwwwwwwww', 'wwwkkkkkkkkkkwww', 'nnnkkkkkkkkkknnn', 'nnnnnnnnnnnnnnnn'],
  video: ['.wwwwwwwwwwwwww.', '.wkkkkkkkkkkkkw.', '.wkccccccccyykw.', '.wkccccccccyykw.', '.wkccgcccccccck.', '.wkcgggccgccckw.', '.wkgggggggggckw.', '.wkGGGGGGGGGGkw.', '.wwwwwwwwwwwwww.', '......nnnn......', '....wwwwwwww....'],
  sound: ['.......ww....w..', '......www.w...w.', '.....wwww..w..w.', '.wwwwwwww...w.ww', '.wwwwwwww.w.w.ww', '.wwwwwwww.w.w.ww', '.wwwwwwww...w.ww', '.....wwww..w..w.', '......nww.w...w.', '.......nn....w..'],
  hand: ['.....ww.........', '.....ww.........', '.....ww.........', '.....wwwwww.....', '.....wwwwwwww...', '..ww.wwwwwwww...', '..wwwwwwwwwww...', '...wwwwwwwwww...', '....wwwwwwwww...', '....nwwwwwwn....', '.....wwwwww.....', '.....nnnnnn.....'],
  screen: ['.wwwwwwwwwwwwww.', '.w............w.', '.w.rr......yy.w.', '.w.rr......yy.w.', '.w............w.', '.w............w.', '.w............w.', '.w.gggggggggg.w.', '.w............w.', '.wwwwwwwwwwwwww.'],
  book: ['..pppppppppppp..', '.pPppppppppppPw.', '.pPpppyyyyppppw.', '.pPppyppppyppPw.', '.pPppyppppyppPw.', '.pPpppyyyyppppw.', '.pPppppppppppPw.', '.pPppppppppppPw.', '.pPwwwwwwwwwwww.', '.pwwnnnnnnnnnnw.', '..PPPPPPPPPPPP..'],
  trophy: ['...yyyyyyyyyy...', '.yyyyWyyyyyyyyy.', '.y.yyWyyyyyYy.y.', '.y.yyWyyyyyYy.y.', '.yyyyyyyyyYYyyy.', '...yyyyyyyYYy...', '....yyyyyYYy....', '.....yyyYYy.....', '.......yY.......', '.......yY.......', '.....bbbbbb.....', '....BBBBBBBB....'],
  camera: ['.....wwwwww.....', '.wwwwwwwwwwwwww.', '.wwwwwkkkkwwyyw.', '.wwwwkkcckkwwww.', '.wwwkkcWcckkwww.', '.wwwkkccccCkwww.', '.wwwwkkCCkkwwww.', '.wwwwwkkkkwwwww.', '.nnnnnnnnnnnnnn.'],
  save: ['.wwwwwwwwwwwww..', '.wCCWWWWWWCCwww.', '.wCCWWkkWWCCCww.', '.wCCWWkkWWCCCCw.', '.wCCCCCCCCCCCCw.', '.wCwwwwwwwwwwCw.', '.wCwnnnnnnnnwCw.', '.wCwwwwwwwwwwCw.', '.wCwnnnnnnnnwCw.', '.wwwwwwwwwwwwww.'],
  export: ['.......ww.......', '......wwww......', '.....wwwwww.....', '....wwwwwwww....', '......wwww......', '......wwww......', '......wwww......', '..ww..wwww..ww..', '..ww........ww..', '..ww........ww..', '..wwwwwwwwwwww..', '..nnnnnnnnnnnn..'],
  undo: ['......ww........', '.....www........', '....wwww........', '...wwwwwwwww....', '..wwwwwwwwwww...', '...wwwwwwwwwww..', '....wwww...nww..', '.....www....ww..', '......ww....ww..', '............ww..', '...wwwwwwwwwww..', '...wwwwwwwwww...', '...nnnnnnnnn....'],
  trash: ['.....wwwwww.....', '..wwwwwwwwwwww..', '..nnnnnnnnnnnn..', '................', '...wwwwwwwwww...', '...wwkwwkwwkw...', '...wwkwwkwwkw...', '...wwkwwkwwkw...', '...wwkwwkwwkw...', '...wwkwwkwwkw...', '...wwwwwwwwww...', '....nnnnnnnn....'],
  door: ['...BBBBBBBBBB...', '...BbbbbbbbbB...', '...BbccbbccbB...', '...BbccbbccbB...', '...BbbbbbbbbB...', '...BbbbbbbbbB...', '...BbbbbbyybB...', '...BbbbbbyybB...', '...BbbbbbbbbB...', '...BbbbbbbbbB...', '...BbbbbbbbbB...', '...BBBBBBBBBB...'],
  mode: ['....pppppppp....', '...ppWppppppp...', '..ppWppppppppp..', '..pppppppppppP..', '..ppppppppppPP..', '...pppppppPPP...', '....PPpPPPPP....', '......yyyy......', '......YYYY......', '......yyyy......', '.......YY.......'],
  sun: ['.......yy.......', '..y....yy....y..', '...y........y...', '.....yyyyyy.....', '....yyWWyyyy....', '....yWWyyyyy....', 'yy..yWyyyyyY..yy', 'yy..yyyyyyyY..yy', '....yyyyyyYY....', '....yyyyyYYY....', '.....yYYYYY.....', '...y........y...', '..y....yy....y..', '.......yy.......'],
  moon: ['......wwwww.....', '....wwwww.......', '...wwwww........', '..wwwwww........', '..wwwwww........', '..wnwwwww.......', '..wwwwwwww......', '..wwwnwwwwww..w.', '...wwwwwwwwwwww.', '....nwwwwwwwwn..', '......nnnnnn....'],
  search: ['....wwwww.......', '..ww.....ww.....', '.ww.......ww....', '.w..cc.....w....', '.w..c......w....', '.w.........w....', '.ww.......ww....', '..ww.....ww.....', '....wwwwwwwb....', '.........bbbb...', '..........bbbb..', '...........bbb..'],
  sort: ['.ww......wwwwww.', '.ww......nnnnnn.', '.ww.............', '.ww......wwwww..', '.ww......nnnnn..', '.ww.............', 'wwwwww...wwww...', '.wwww....nnnn...', '..ww............', '.........ww.....', '.........nn.....'],
  hammer: ['..SssssssssS....', '..sWssssssss....', '..sssssssssSs...', '..SSSSSSSSSS....', '......bb........', '......bb........', '......bb........', '......bB........', '......bB........', '......bB........', '......BB........'],
  all: ['..wwww....wwww..', '..wwww....wwww..', '..wwww....wwww..', '..nnnn....nnnn..', '................', '..wwww....wwww..', '..wwww....wwww..', '..wwww....wwww..', '..nnnn....nnnn..'],
  refresh: ['.....wwwwww..w..', '...wwwwwwwwwww..', '..www.....wwww..', '..ww.....wwwww..', '.ww.............', '.ww..........ww.', '.ww..........ww.', '.............ww.', '..wwwww.....ww..', '..wwww.....www..', '..wwwwwwwwwww...', '..n..wwwwww.....'],
  more: ['.www..www..www..', '.www..www..www..', '.www..www..www..', '.nnn..nnn..nnn..'],
  drop: ['..wwwwwwwwwwww..', '...wwwwwwwwww...', '....wwwwwwww....', '.....wwwwww.....', '......nnnn......'],
  link: ['.........wwww...', '........ww..ww..', '.......ww....ww.', '......ww.....ww.', '.....wwwww..ww..', '....ww..ww.ww...', '...ww.ww..ww....', '..ww..wwwww.....', '.ww.....ww......', '.ww....ww.......', '..ww..ww........', '...wwww.........'],
  map: ['.ggg........bbb.', '.ggggg....bbbbb.', '.ggGggwwwwbbBbb.', '.gggggwwwwbbbbb.', '.gGgggwwrwbbbBb.', '.gggggwrrrbbbbb.', '.gggGgwwrwbBbbb.', '.gggggwwwwbbbbb.', '.ggggGnnwwbbbbb.', '.gggg...nnnbbbb.', '..g.........bb..'],
  globe: ['.....cccccc.....', '...ccggccgccc...', '..cgggggccgggc..', '..ggggggccgggg..', '.cggggggcccgggc.', '.ccggggcccccggc.', '.cccgggccccgccc.', '.cccggcccccggcc.', '.ccccgcccccgccC.', '..ccccgccccccC..', '..cccgggcccCCC..', '...cccgccCCCC...', '.....CCCCCC.....'],
  phone: ['..kkkkkkkkkkkk..', '.kwwwwwwwwwwwwk.', '.kwccccccccccwk.', '.kwccccccccccwk.', '.kwccccccccccwk.', '.kwggggggggggwk.', '.kwggggggggggwk.', '.kwwwwwwwwwwwwk.', '..kkkkkkkkkkkk..'],
  tilt: ['.....ww.........', '...wwwwww.......', '..www.www.......', '.www...ww.......', '................', '...cccccccccc...', '...cwwwwwwwwc...', '...cwwwwwwwwc...', '...cccccccccc...', '.......ww...www.', '.......www.www..', '.......wwwwww...', '.........ww.....'],
};
export type IconName = keyof typeof ART & string;

const cache = new Map<string, HTMLCanvasElement>();

/** Draw an icon; `size` in CSS pixels (left to the stylesheet when omitted). */
export function icon(name: string, size?: number, cls = ''): HTMLCanvasElement {
  let src = cache.get(name);
  if (!src) {
    const rows = ART[name] ?? ART.all, N = rows[0].length > 16 ? 24 : 16;
    src = document.createElement('canvas');
    src.width = src.height = N;
    const x = src.getContext('2d')!, dy = Math.floor((N - rows.length) / 2), at = (i: number, j: number): string | undefined => PAL[rows[j - dy]?.[i] ?? ''];
    // all of them stand in the same light, and have the same thin dark line round them
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = at(i, j);
      if (c) { x.fillStyle = c; x.fillRect(i, j, 1, 1); if (!at(i, j + 1)) { x.fillStyle = 'rgba(40,24,12,0.3)'; x.fillRect(i, j, 1, 1); } else if (!at(i, j - 1) || !at(i - 1, j)) { x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(i, j, 1, 1); } }
      else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) { x.fillStyle = 'rgba(21,16,12,0.9)'; x.fillRect(i, j, 1, 1); }
    }
    cache.set(name, src);
  }
  const c = document.createElement('canvas');
  c.width = c.height = src.width;
  c.className = `pix icon${src.width > 16 ? ' big' : ''}${cls ? ` ${cls}` : ''}`;
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d')!.drawImage(src, 0, 0);
  if (size) { c.style.width = `${size}px`; c.style.height = `${size}px`; }
  return c;
}

/** The icon for a mob-button label from EntityManager.interactLabel. */
export function contextIcon(label: string): string {
  if (/feed/i.test(label)) return 'food';
  if (/ride|saddle|equip/i.test(label)) return 'saddle';
  if (/trade|barter/i.test(label)) return 'coin';
  if (/milk/i.test(label)) return 'bucket';
  if (/shear/i.test(label)) return 'shears';
  if (/tame|follow/i.test(label)) return 'paw';
  if (/sit|stay|stand/i.test(label)) return 'sit';
  return 'use';
}
