// What you carry over the belt: a gourd for health, a clay jar of rice for food, a rattan shield that fills with copper
// plates, and under water a reed of air. Each has its figure beside it, always in the same place.

type Put = (x: number, y: number, c: string, w?: number, h?: number) => void;
const INK = '#150f0b', HIT = '#fff3dc', GLASS = '#33291f', SHINE = 'rgba(255,248,230,0.55)';

// --- the figures ----------------------------------------------------------------------------------
const BOLD = ['.####.|##..##|##..##|##..##|##..##|##..##|##..##|##..##|.####.', '..##..|.###..|####..|..##..|..##..|..##..|..##..|..##..|######', '.####.|##..##|....##|....##|...##.|..##..|.##...|##....|######',
  '.####.|##..##|....##|....##|..###.|....##|....##|##..##|.####.', '....##|...###|..####|.##.##|##..##|######|....##|....##|....##', '######|##....|##....|#####.|....##|....##|....##|##..##|.####.',
  '..###.|.##...|##....|##....|#####.|##..##|##..##|##..##|.####.', '######|....##|....##|...##.|...##.|..##..|..##..|..##..|..##..', '.####.|##..##|##..##|##..##|.####.|##..##|##..##|##..##|.####.', '.####.|##..##|##..##|##..##|.#####|....##|....##|...##.|.###..'];
const FINE = ['.###.|#...#|#...#|#...#|#...#|#...#|.###.', '..#..|.##..|..#..|..#..|..#..|..#..|.###.', '.###.|#...#|....#|..##.|.#...|#....|#####', '.###.|#...#|....#|..##.|....#|#...#|.###.', '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  '#####|#....|####.|....#|....#|#...#|.###.', '.###.|#....|#....|####.|#...#|#...#|.###.', '#####|....#|...#.|..#..|..#..|..#..|..#..', '.###.|#...#|#...#|.###.|#...#|#...#|.###.', '.###.|#...#|#...#|.####|....#|....#|.###.'];
/** a number with a dark edge all round; returns its width */
function figure(p: Put, x0: number, y0: number, text: string, face: string[], c: string): void {
  const dots: [number, number][] = [];
  let x = x0;
  for (const ch of text) {
    if (ch === '+') { for (const [a, b] of [[1, 1], [0, 2], [1, 2], [2, 2], [1, 3]]) dots.push([x + a, y0 + b + 1]); x += 4; continue; }
    const rows = face[+ch].split('|');
    rows.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') dots.push([x + i, y0 + y]); });
    x += rows[0].length + 1;
  }
  for (const [a, b] of dots) p(a - 1, b - 1, INK, 3, 3);
  for (const [a, b] of dots) p(a, b, c);
}

// --- the vessels: 26 high, one dark edge, light from the upper left ----------------------------------
const GOURD = (x: number, y: number): boolean => Math.hypot(x - 9, (y - 8) * 1.05) < 4.4 || Math.hypot((x - 9) * 0.94, y - 17) < 7.3;
/** a wide-mouthed clay jar: how far its wall stands from the middle, row by row (the mouth is drawn over it) */
const JAR = [0, 0, 0, 7, 7, 7, 7, 7, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 7, 6, 6, 5, 5];
type Shades = [string, string, string];
const BLOOD: Shades = ['#ffb09a', '#dd3a30', '#93202a'], ASH: Shades = ['#b6bca6', '#5f6658', '#40453d'], VENOM: Shades = ['#e2ec96', '#8fae3a', '#55722a'], GOLD: Shades = ['#fff0b0', '#f2bd45', '#b9802a'];
const RICE: Shades = ['#ffffff', '#f1ead6', '#c9bd9c'], MOULD: Shades = ['#e4e8b4', '#a9b25c', '#6c7838'];
/** the row a level stands at */
const row = (top: number, bot: number, v: number): number => (v <= 0 ? bot + 1 : Math.round(bot - (bot - top) * Math.min(20, v) / 20));

function gourd(p: Put, hp: number, lost: number, gold: number, C: Shades, hit: boolean): void {
  const k = hit ? HIT : INK, lvl = row(4, 24, hp), was = row(4, 24, lost), sweet = gold > 0 ? row(4, 24, hp + gold) : 99, cap = gold > 0 ? Math.min(lvl, Math.max(sweet, 4)) : 99, over = gold > 0 && lvl - cap < 2 ? cap + 3 : lvl;
  for (let y = 0; y < 26; y++) for (let x = 0; x < 19; x++) {
    if (!GOURD(x, y)) { if (GOURD(x + 1, y) || GOURD(x - 1, y) || GOURD(x, y + 1) || GOURD(x, y - 1)) p(x, y, k); continue; }
    if (!GOURD(x - 1, y) || !GOURD(x + 1, y) || !GOURD(x, y + 1) || !GOURD(x, y - 1)) { p(x, y, x < 9 ? '#c9a25e' : '#8a6634'); continue; }
    if (gold > 0 && y >= cap && y < Math.max(over, cap + 1)) { p(x, y, y === cap ? GOLD[0] : x > 12 ? GOLD[2] : GOLD[1]); continue; }
    if (y < lvl) { p(x, y, y >= was ? '#f3c7b4' : GLASS); continue; }
    p(x, y, y === lvl ? C[0] : x > 12 || y > 22 ? C[2] : C[1]);
  }
  p(7, 0, k, 5, 4); p(8, 1, '#a9793f', 3, 2); p(8, 1, '#d8a865', 1, 2); // the stopper, and a red cord round its waist
  p(4, 11, '#c83b2e', 11, 1); p(5, 12, '#7d2420', 9, 1); p(13, 12, '#c83b2e', 1, 4); p(15, 12, '#8e2622', 1, 3);
  p(4, 15, SHINE, 1, 4); p(5, 14, SHINE); p(6, 7, SHINE, 1, 2);
}
function jar(p: Put, v: number, lost: number, C: Shades): void {
  const CLAY: Shades = ['#d98f62', '#b2663f', '#7c4229'], DARK = '#2a1c15', lvl = row(11, 21, v), was = row(11, 21, lost);
  for (let y = 3; y < 26; y++) for (let x = 0; x < 19; x++) {
    const d = Math.abs(x - 9), w = JAR[y] ?? -1;
    if (d > w) { if (d <= w + 1 || d <= (JAR[y - 1] ?? -1) || (y > 7 && d <= (JAR[y + 1] ?? -1))) p(x, y, INK); continue; }
    p(x, y, x < 9 - w + 2 ? CLAY[0] : x > 9 + w - 3 || y > 22 ? CLAY[2] : CLAY[1]);
  }
  // what is in it shows through a window in its front: the rice sinks, and when it's gone there is the bottom
  for (let y = 11; y <= 21; y++) for (let x = 5; x <= 13; x++) {
    if ((y === 11 || y === 21) && (x === 5 || x === 13)) continue;
    const grain = (x * 3 + y * 5) % 7;
    p(x, y, y >= lvl ? (y === lvl ? C[0] : grain === 0 ? C[2] : grain === 3 ? C[0] : C[1]) : y >= was ? '#a58f74' : y === 21 ? '#5b3a28' : DARK);
  }
  p(5, 10, CLAY[2], 9, 1); p(4, 11, CLAY[2], 1, 10); p(14, 12, CLAY[0], 1, 9); p(5, 22, CLAY[0], 9, 1); // (the edge of the cut)
  // the mouth, wide open, seen a little from above
  p(3, 2, INK, 13, 1); p(1, 3, INK, 17, 4); p(2, 3, CLAY[0], 15, 1); p(2, 4, CLAY[1], 1, 2); p(16, 4, CLAY[2], 1, 2); p(3, 4, DARK, 13, 2); p(2, 6, CLAY[0], 15, 1); p(3, 7, CLAY[2], 13, 1);
  if (v >= 15) { p(4, 5, C[1], 11, 1); p(5, 4, C[0], 9, 1); p(7, 5, C[2]); p(12, 5, C[2]); }
  if (v >= 18) { p(3, 4, C[1], 13, 2); p(4, 3, C[0], 11, 2); p(6, 1, INK, 7, 1); p(4, 2, INK, 2, 1); p(13, 2, INK, 2, 1); p(6, 2, C[0], 7, 1); p(5, 5, C[2]); p(9, 4, C[2]); p(12, 5, C[2]); p(7, 3, C[2]); p(14, 4, C[2]); }
}
/** a round shield of woven rattan; what protects you is hammered over it in copper, from below */
function shield(p: Put, v: number): void {
  const lvl = row(6, 24, v);
  for (let y = 4; y < 26; y++) for (let x = 0; x < 21; x++) {
    const dx = x - 9.5, dy = y - 14.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + 4, lit = -(dx + dy) / 14; // (a shallow dome: bright above and to the left)
    if (d > 10.1) continue;
    if (d > 9.1) { p(x, y, INK); continue; }
    const metal = y >= lvl;
    if (d > 7.4) { p(x, y, Math.floor(a * 4.5) % 2 ? (lit > 0 ? '#efd092' : '#b98b50') : (lit > 0 ? '#c79a5b' : '#7d5630')); continue; } // its bound rim
    if (d < 2.9) { p(x, y, d > 1.9 ? INK : lit > 0.05 ? '#ffe6bc' : lit > -0.1 ? '#e09a5c' : '#a65a30'); continue; } // the boss
    if (y === lvl) { p(x, y, '#ffe2b6'); continue; }
    if (metal) { p(x, y, d > 5 && d < 5.9 ? '#8a4526' : Math.floor(a * 1.27) !== Math.floor((a + 0.16) * 1.27) ? '#8a4526' : lit > 0.28 ? '#f0a968' : lit > -0.3 ? '#d17e40' : '#a95a2e'); continue; }
    p(x, y, d > 5 && d < 5.9 ? '#4a321d' : (Math.floor(a * (d > 5.5 ? 5 : 3.2)) + (d > 5.5 ? 1 : 0)) % 2 ? '#9a6f3f' : '#6c4a2a');
  }
}
/** a hollow reed: what air is left in it stands over the water coming up */
function reed(p: Put, v: number): void {
  const lvl = row(4, 22, v);
  p(1, 1, INK, 9, 25);
  for (let y = 2; y < 25; y++) { p(2, y, '#c9b56c', 1, 1); p(3, y, '#a9944f', 5, 1); p(8, y, '#75642f', 1, 1); }
  for (let y = 4; y < 23; y++) p(4, y, y < lvl ? '#2c567c' : y === lvl ? '#ffffff' : (y * 3) % 7 === 0 ? '#eefafa' : '#b5dfe6', 3, 1);
  for (const y of [2, 12, 23]) { p(0, y - 1, INK, 11, 4); p(1, y, '#dccb86', 9, 1); p(1, y + 1, '#8c7a3c', 9, 1); }
  p(4, 1, INK, 3, 1);
}

export interface Carried { hp: number; food: number; armor: number; air: number; extra: number; ash: boolean; venom: boolean; mould: boolean }

function pane(into: HTMLElement, w: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas'); c.width = w; c.height = 26; c.className = 'bar-art'; c.style.width = `${w * 2}px`; into.appendChild(c);
  return c.getContext('2d')!;
}
/** Draws them, and lets what was lost run out and what was gained rise. Nothing is drawn that hasn't changed. */
export class Bars {
  private g: Record<'hearts' | 'hp' | 'shield' | 'def' | 'reed' | 'air' | 'food' | 'jar', CanvasRenderingContext2D>;
  private keys: Record<string, string> = {};
  private hp = -1; private lostHp = 0; private food = -1; private lostFood = 0; private hold = 0; private holdFood = 0; private last = 0;
  constructor(private hearts: HTMLElement, private armor: HTMLElement, private airEl: HTMLElement, private hunger: HTMLElement) {
    this.g = { hearts: pane(hearts, 19), hp: pane(hearts, 16), shield: pane(armor, 21), def: pane(armor, 14), air: pane(airEl, 14), reed: pane(airEl, 11), food: pane(hunger, 14), jar: pane(hunger, 19) };
  }
  private draw(name: keyof Bars['g'], key: string, f: (p: Put) => void): void {
    if (this.keys[name] === key) return;
    this.keys[name] = key;
    const g = this.g[name]; g.clearRect(0, 0, g.canvas.width, 26);
    f((x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); });
  }
  /** forget what was: the next values stand at once */
  reset(): void { this.hp = this.food = -1; }

  show(s: Carried, hit: boolean, now: number): void {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.hp < 0) { this.hp = this.lostHp = s.hp; this.food = this.lostFood = s.food; }
    // a loss stands pale for a moment and runs out; a gain rises
    if (s.hp < this.hp) { this.hp = s.hp; this.hold = now + 380; } else this.hp = Math.min(s.hp, this.hp + dt * 14);
    if (now > this.hold) this.lostHp = Math.max(this.hp, this.lostHp - dt * 16);
    if (s.food < this.food) { this.food = s.food; this.holdFood = now + 250; } else this.food = Math.min(s.food, this.food + dt * 14);
    if (now > this.holdFood) this.lostFood = Math.max(this.food, this.lostFood - dt * 10);
    const C = s.ash ? ASH : s.venom ? VENOM : BLOOD, low = s.hp > 0 && s.hp <= 6, n = Math.ceil(s.hp), aside = document.documentElement.classList.contains('touch-ui'), put = (p: Put, v: number, c: string): void => figure(p, v > 9 || aside ? 1 : 7, 12, String(v), FINE, c);
    this.draw('hearts', `${row(4, 24, this.hp)}|${row(4, 24, this.lostHp)}|${s.extra}|${C[1]}|${hit}`, (p) => gourd(p, this.hp, this.lostHp, s.extra, C, hit));
    this.draw('hp', `${n}|${low}|${s.extra}`, (p) => { figure(p, 2, 12, String(n), BOLD, low ? '#ff8a66' : '#fff6e2'); if (s.extra > 0) figure(p, 2, 1, `+${Math.ceil(s.extra)}`, FINE, '#ffd567'); });
    this.armor.classList.toggle('none', s.armor <= 0);
    if (s.armor > 0) { this.draw('shield', String(s.armor), (p) => shield(p, s.armor)); this.draw('def', String(s.armor), (p) => figure(p, 1, 12, String(s.armor), FINE, '#f4cfa4')); }
    this.airEl.classList.toggle('none', s.air >= 20);
    if (s.air < 20) { const a = Math.ceil(s.air); this.draw('reed', String(a), (p) => reed(p, a)); this.draw('air', `${a}|${aside}`, (p) => put(p, a, a <= 6 ? '#ff8a66' : '#d7f1f5')); }
    const f = Math.ceil(s.food);
    this.draw('jar', `${Math.ceil(this.food)}|${Math.ceil(this.lostFood)}|${s.mould}`, (p) => jar(p, this.food, this.lostFood, s.mould ? MOULD : RICE));
    this.draw('food', `${f}|${aside}`, (p) => put(p, f, f <= 6 ? '#ff8a66' : '#ffe9b8'));
    this.hearts.classList.toggle('low', low); this.hunger.classList.toggle('low', s.food <= 6);
  }
}

/** a small jar, for what a bite is worth */
export function millet(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 9; c.height = 10; const g = c.getContext('2d')!;
  const p: Put = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  p(1, 0, INK, 7, 3); p(0, 3, INK, 9, 5); p(1, 8, INK, 7, 2); p(2, 1, '#d09058', 5, 1); p(2, 3, '#a8693c', 5, 1); p(1, 4, '#a8693c', 7, 3); p(2, 7, '#70412a', 5, 2); p(2, 4, RICE[0], 5, 1); p(2, 5, RICE[1], 5, 2); p(3, 6, RICE[2]); p(5, 5, RICE[2]); p(3, 7, RICE[1], 3, 1);
  return c;
}
