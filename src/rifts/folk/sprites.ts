// Pictures of the weapons of the rifts, and the button that passes for money there.

type Ctx = CanvasRenderingContext2D;
const N = 16;
type Pix = (string | null)[];
const at = (x: number, y: number): number => x + y * N;

/** Put it down with a dark rim of its own colours round it. */
function put(c: Ctx, p: Pix, dark = 0.3): void {
  const rgb = (h: string): number[] => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let col = p[at(x, y)];
    if (!col) {
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (x + a < 0 || x + a >= N || y + b < 0 || y + b >= N ? null : p[at(x + a, y + b)])).filter((v): v is string => !!v).map(rgb);
      if (!near.length) continue;
      const m = [0, 1, 2].map((i) => Math.round(near.reduce((s, v) => s + v[i], 0) / near.length * dark));
      col = `rgb(${m.join(',')})`;
    }
    c.fillStyle = col; c.fillRect(x, y, 1, 1);
  }
}
/** along the diagonal: a from the lower left corner to the upper right, w to either side */
function along(p: Pix, a0: number, a1: number, w: number, col: (a: number, side: number) => string | null): void {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x - y + 15, s = x + y - 15;
    if (a < a0 || a > a1 || Math.abs(s) > w) continue;
    const k = col(a, s);
    if (k) p[at(x, y)] = k;
  }
}

/** A writing brush as long as an arm: lacquered handle, brass ring, a wet tip. */
function brush(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  along(p, 3, 17, 1, (_a, s) => (s < 0 ? '#e0563a' : s === 0 ? '#b8331f' : '#7c1d14'));
  along(p, 3, 5, 1, () => '#d9a441');
  along(p, 15, 18, 2, (a, s) => (s > 0 ? '#a06a20' : a % 2 ? '#ffe08a' : '#e0ac3c'));
  along(p, 19, 27, 3, (a, s) => { const w = a < 21 ? 2 : a < 24 ? 3 : a < 26 ? 2 : 1; if (Math.abs(s) > w) return null; return a < 22 ? (s < 0 ? '#fff8e6' : '#d9ccb0') : a < 24 ? (s < 0 ? '#8c8a92' : '#5a5962') : s < 0 ? '#3c3d49' : '#1b1a22'; });
  put(c, p);
}

/** A folding fan of iron leaves, open; a mountain is painted across it. */
function fan(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null), X = 2.5, Y = 13.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - X, dy = Y - (y + 0.5), r = Math.hypot(dx, dy), u = Math.atan2(dy, dx) / (Math.PI / 2);
    if (u < -0.03 || u > 1.03 || r > 13.2) continue;
    const leaf = Math.floor(u * 7), odd = leaf % 2 === 0;
    if (r < 5) { if (r < 1.6 || Math.abs(u * 7 - leaf - 0.5) < 0.34) p[at(x, y)] = r < 1.6 ? '#e0ac3c' : odd ? '#8f97a3' : '#646c78'; continue; }
    const hill = 8.6 + 1.7 * Math.sin(u * 9 + 0.6);
    p[at(x, y)] = r > 12.2 ? (odd ? '#f4f7fb' : '#c3cad4') : r < hill ? (odd ? '#4f93a8' : '#376f86') : r < hill + 1 ? '#23303c' : odd ? '#dfe5ec' : '#b4bcc8';
  }
  put(c, p);
}

/** Straight, thin and very sharp; the grip is wrapped in paper with a red cord. */
function knife(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  along(p, 9, 28, 1, (a, s) => (a > 26 && s > 0 ? null : s < 0 ? '#f7fbff' : s === 0 ? '#aebbc8' : '#4b5866'));
  along(p, 2, 8, 1, (a, s) => (a % 3 === 0 ? '#c0331f' : s > 0 ? '#cfc4a8' : '#f4ecd8'));
  along(p, 9, 9, 2, () => '#2b2f3a');
  put(c, p);
}

/** A match as long as a spear: bare wood, a band of cloth to hold it by, a red head that glows. */
function match(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  along(p, 2, 22, 1, (a, s) => (s < 0 ? '#f0d8a4' : s === 0 ? '#d8b478' : a % 5 ? '#a87c48' : '#8e6638'));
  along(p, 5, 9, 1, (a, s) => (a % 2 ? '#416f9a' : s > 0 ? '#2c4f72' : '#6c9cc4'));
  along(p, 19, 21, 1, (_a, s) => (s < 0 ? '#8a5a3a' : '#5a3420'));
  along(p, 22, 28, 2, (a, s) => (Math.abs(s) > (a > 26 || a < 23 ? 1 : 2) ? null : s < 0 ? (a > 24 ? '#ffb060' : '#f0683c') : s === 0 ? '#d8402c' : '#96241c'));
  put(c, p);
}
/** A forked twig, a band of rubber, a button in the leather. */
function sling(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null), rows = ['..o...........o.', '.oO..........oO.', '.oOr........roO.', '..oO.r....r.oO..', '..oO..rggr..oO..', '...oO.gGGg.oO...', '...oO.gggg.oO...', '....oOo..oOO....', '.....oOooOO.....', '......oOOO......', '......oOO.......', '......bBB.......', '......bbB.......', '......bBB.......', '......oOO.......', '................'];
  const pal: Record<string, string> = { o: '#b98a5a', O: '#7c5230', r: '#c8472f', g: '#d8553a', G: '#7e2a1b', b: '#5f9272', B: '#3f6b4a' };
  rows.forEach((r, y) => { for (let x = 0; x < N; x++) if (pal[r[x]]) p[at(x, y)] = pal[r[x]]; });
  put(c, p);
}

/** The second hand off a great clock: a long thin blade, a ring for its counterweight. */
function second(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  along(p, 9, 28, 1, (a, s) => (a > 26 && s !== 0 ? null : s < 0 ? '#ffe9a8' : s === 0 ? '#e0b048' : '#97691f'));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 3.5, y - 11.5); if (r < 3.4 && r > 1.5) p[at(x, y)] = x - 3.5 + (y - 11.5) < 0 ? '#ffe08a' : '#b07f2c'; else if (r <= 1.5) p[at(x, y)] = '#3f6f93'; }
  along(p, 0, 2, 1, (_a, s) => (s < 0 ? '#d9a441' : '#8a5f1c'));
  put(c, p);
}
/** A bow made of two mainsprings; the arrow on it has feathers at both ends. */
function returning(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 1.5, y - 14); if (r > 10.4 && r < 12.8 && x > 0 && y < 15) p[at(x, y)] = r > 12 ? '#dfe8ee' : r > 11.2 ? '#97a5b0' : '#5d6a75'; }
  for (let i = 0; i < 12; i++) p[at(2 + i, 2 + i)] ??= '#e9dfc4';
  for (const [x, y] of [[1, 2], [2, 1], [13, 14], [14, 13]]) p[at(x, y)] = '#d8a53c';
  along(p, 3, 24, 0, (a) => (a > 21 ? '#f4f8fb' : a % 2 ? '#c98d4a' : '#9c6630'));
  for (const [x, y, k] of [[2, 11, '#c8472f'], [4, 13, '#c8472f'], [1, 12, '#e8745a'], [3, 14, '#96301f'], [12, 5, '#4a8fae'], [10, 3, '#4a8fae']] as [number, number, string][]) p[at(x, y)] = k;
  put(c, p);
}
/** A pendulum: a flat brass bob on an iron rod, held by the wrong end. */
function pendulum(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  along(p, 2, 22, 1, (a, s) => (s > 0 ? null : s < 0 ? '#8d99a4' : a < 8 ? (a % 2 ? '#8c3a2c' : '#c8553a') : '#5d6670'));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - 10.5, dy = y - 4.5, r = Math.hypot(dx, dy); if (r > 4.9) continue; p[at(x, y)] = r > 4 ? (dx + dy < 0 ? '#ffe08a' : '#8a5f1c') : r > 2.6 ? (dx + dy < 0 ? '#e6b94e' : '#c08f34') : r > 1.6 ? '#8a5f1c' : dx + dy < 0 ? '#ffeeb0' : '#d9a441'; }
  put(c, p);
}

/** Rows of letters, one a pixel. */
const rows = (c: Ctx, pal: Record<string, string>, r: string[]): void => { const p: Pix = new Array(N * N).fill(null); r.forEach((l, y) => { for (let x = 0; x < N; x++) if (pal[l[x]]) p[at(x, y)] = pal[l[x]]; }); put(c, p); };
/** The iron hook off the corner of a roof, on a red cord. */
const hook = (c: Ctx): void => rows(c, { i: '#9fb0bd', I: '#5f707e', w: '#e6eef3', r: '#d0452f', R: '#8f2a1c', g: '#e0ac3c', t: '#4f8f86' }, ['................', '........wii.....', '......wiiIIii...', '.....wiI...IiI..', '.....iI.....iI..', '.....iI.....iI..', '.....I......iI..', '...........wiI..', '..........wiI...', '.........wiI....', '........tiI.....', '.......ttt......', '......gRr.......', '..r..rR.........', '.rRrrR..........', '..R.............']);
/** Two short blades, one light and one dark, each the other's shadow. */
function blades(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const m of [0, 1]) {
    const X = m ? N - 1 - x : x, a = X - y + 15, s = X + y - 15;
    if (a < 4 || a > 27 || Math.abs(s) > (a === 10 ? 2 : 1) || (a > 25 && s !== 0)) continue;
    const k = a < 10 ? (a % 2 ? (m ? '#3a4a78' : '#a8432f') : (m ? '#5a6ca0' : '#d0674a')) : a === 10 ? '#e0ac3c' : m ? (s < 0 ? '#7f93c8' : s === 0 ? '#4f60a0' : '#2f3a6c') : s < 0 ? '#ffffff' : s === 0 ? '#c9d6e2' : '#7f90a2';
    if (!m || !p[at(x, y)]) p[at(x, y)] = k;
  }
  put(c, p);
}
/** A bell made like a little roof, snow on it, a snowball for a clapper. */
const bell = (c: Ctx): void => rows(c, { s: '#ffffff', S: '#cfe0ee', t: '#5f7f98', T: '#41586e', l: '#86a8c0', g: '#e0ac3c', G: '#a06a20', r: '#c8452f' }, ['.......gg.......', '......g..g......', '......g..g......', '.......gg.......', '......sssS......', '.....ssssSS.....', '....sslttTSS....', '....slltttTS....', '....lltttTTT....', '...llttttTTTT...', '...lltggggTTT...', '..lltttttTTTTT..', '.lltttttttTTTTT.', '.gGgGgGgGgGgGgG.', '......sssS......', '.......sS.......']);
/** A key for a spring: two brass wings on a square shaft. */
const winder = (c: Ctx): void => rows(c, { g: '#ffe08a', G: '#d9a441', b: '#9a6a22', i: '#9fb0bd', I: '#5f707e' }, ['................', '.ggG......gGG...', 'gGGGG....gGGGb..', 'gG..Gb..gG..Gb..', 'gG..GGggGG..Gb..', '.GGGGGGGGGGGb...', '..bbbGGGGbbb....', '......GGb.......', '......GGb.......', '......iiI.......', '......iiI.......', '......iiI.......', '......iiI.......', '.....iiiII......', '......iiI.......', '................']);

/** A brush cut down to a blade: white hair to a point, a gold ferrule, blue silk round the grip. */
function finishing(c: Ctx): void {
  const p: Pix = new Array(N * N).fill(null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x - y + 15, s = x + y - 15;
    if (a < 3 || a > 28) continue;
    const w = a < 13 ? 1 : a < 16 ? 2 : a < 24 ? 2 : a < 27 ? 1 : 0;
    if (Math.abs(s) > w) continue;
    p[at(x, y)] = a < 13 ? (a % 3 === 0 ? '#c8a24a' : s < 0 ? '#6f92c4' : s === 0 ? '#4f6f9f' : '#304a72') : a < 16 ? (s < 0 ? '#ffe49a' : s < 2 ? '#dba83e' : '#946420') : a > 25 ? '#1b1c22' : s < 0 ? '#ffffff' : s === 0 ? '#ece8dc' : '#b7b2a4';
  }
  put(c, p);
}

/** A clapper on a staff of dark wood, its head a piece of a dial with one mark too many. */
const clapper = (c: Ctx): void => rows(c, { g: '#ffe08a', G: '#d9a441', b: '#8a5f1e', w: '#f2ecd8', W: '#cfc6a8', k: '#2b2a33', B: '#8fb4ff', c: '#6d4128', C: '#432616' }, ['..........gg....', '........ggGGgg..', '.......gGwkwWGg.', '......gGwwwwwWGb', '......gGkwwBwkGb', '......gGwwwBBWGb', '......bGWwwwwWGb', '.......bGWkWWGb.', '......ccbGGGGb..', '.....cCC.bbbb...', '....cCC.........', '...cCC..........', '..cCC...........', '.gCC............', 'gGb.............', '.b..............']);

/** A maul: the head is a doll of red lacquer with a gold belt, as round below as above. */
const maul = (c: Ctx): void => rows(c, { r: '#d8604a', R: '#a8392b', D: '#7a261f', g: '#ffe08a', G: '#d9a441', c: '#6d4128', C: '#432616' }, ['..........rr....', '.........rRRr...', '........ggRRRr..', '.......gGGgRRRr.', '......rGggGGRRRr', '.....rRRgGGGgRRR', '.....rRRRGgggGRr', '......rRRRGGGgg.', '.......DRRRGGG..', '......cD.RRRR...', '.....cC...RR....', '....cC..........', '...cC...........', '..cC............', '.gC.............', 'gG..............']);

/** A tin paw on a stick: cream toes, brass claws, a ring of rivets. */
const tinPaw = (c: Ctx): void => rows(c, { o: '#d9803f', O: '#a8552a', c: '#f2e4c2', C: '#cdb98e', g: '#ffe08a', G: '#c98f34', p: '#c86a58', w: '#6d4128', W: '#432616' }, ['........g..g....', '.......gcg.cg...', '......ccCcCccg..', '......cpcCpccC..', '.....gcccccccCg.', '......cpppccpC..', '......ccppCccC..', '.......OcccCoC..', '......GgOooooO..', '.....GgGOOooO...', '....wWGgGOOO....', '...wW..GG.......', '..wW............', '.wW.............', 'wW..............', 'W...............']);

export const FOLK_PAINTERS: Record<string, (c: Ctx) => void> = { cats_paw: tinPaw, topsy: maul, thirteenth: clapper, finishing_stroke: finishing, great_brush: brush, iron_fan: fan, paper_knife: knife, match_staff: match, slingshot: sling, second_hand: second, returning_bow: returning, pendulum, eave_hook: hook, mirror_blades: blades, snow_bell: bell, winding_key: winder };

/** A coat button with four holes, 16x16. */
export function button(c: Ctx, col = '#d8553a', light = '#f58d68', dark = '#96301f'): void {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy);
    if (r > 7.6) continue;
    const hole = (Math.abs(Math.abs(dx) - 2) < 1) && (Math.abs(Math.abs(dy) - 2) < 1);
    c.fillStyle = r > 6.7 ? '#3a1610' : hole ? '#3a1610' : r > 5.4 ? (dx + dy < 0 ? light : dark) : r > 4.6 ? (dx + dy < 0 ? dark : light) : col;
    c.fillRect(x, y, 1, 1);
  }
}
