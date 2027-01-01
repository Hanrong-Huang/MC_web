// Health, food and armour over the belt: three ways of drawing them.
type Kind = 'health' | 'ash' | 'food' | 'armor';
const memo = new Map<string, HTMLCanvasElement>();
type Put = (x: number, y: number, c: string, w?: number, h?: number) => void;
function art(key: string, w: number, h: number, draw: (p: Put) => void, back = false): HTMLCanvasElement {
  let s = memo.get(key);
  if (!s) {
    s = document.createElement('canvas'); s.width = w; s.height = h;
    const g = s.getContext('2d')!;
    draw((x, y, c, pw = 1, ph = 1) => { g.fillStyle = c; g.fillRect(back ? w - x - pw : x, y, pw, ph); });
    memo.set(key, s);
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'stat-icon bar-art'; c.style.width = `${w * 2}px`; c.style.height = `${h * 2}px`;
  c.getContext('2d')!.drawImage(s, 0, 0);
  return c;
}
/** rows of letters, '.' left clear */
function grid(rows: string[], pal: Record<string, string>): (p: Put) => void {
  return (p) => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (pal[r[x]]) p(x, y, pal[r[x]]); });
}

// --- 1: things to count: lamps and rice dumplings --------------------------------------
const LAMP: Record<string, string[]> = {
  full: ['...k.....', '...kk....', '..kokk...', '..koook..', '.koyyok..', '.kyyyok..', '.kyYYyk..', '.kyYYyk..', 'kkkyykkkk', 'kcCCCCcLk', 'kddcccddk', '.kkkkkkk.'],
  half: ['.........', '.........', '.........', '.........', '....k....', '...kok...', '...kyk...', '..koyk...', 'kkkkkkkkk', 'kcCCCCcLk', 'kddcccddk', '.kkkkkkk.'],
  empty: ['.........', '.........', '.........', '.........', '.........', '.........', '....s....', '....k....', 'kkkkkkkkk', 'keeeeeeek', 'kffffffFk', '.kkkkkkk.'],
};
const ZONG: Record<string, string[]> = {
  full: ['....k....', '...kwk...', '...kWwk..', '..kWWwk..', '..kWwwwk.', '.kWWwwwk.', '.kgggggk.', 'kgGGtGGgk', 'kGGGtGGGk', 'kgGgtgGgk', '.kkkkkkk.', '.........'],
  half: ['.........', '.........', '.........', '.........', '..k.k....', '.kwkwkk..', '.kgggggk.', 'kgGGtGGgk', 'kGGGtGGGk', 'kgGgtgGgk', '.kkkkkkk.', '.........'],
  empty: ['.........', '.........', '.........', '.........', '.........', '.........', '.........', '.kk...kk.', 'keekkkeek', 'kfeeeeefk', '.kkkkkkk.', '.........'],
};
const PLATE: Record<string, string[]> = {
  full: ['kkkkkkk', 'kLssssk', 'kLsksdk', 'kssssdk', 'ksssddk', '.kdddk.', '..kkk..'],
  half: ['kkkkkkk', 'kLsfffk', 'kLsfffk', 'kssfffk', 'kssfffk', '.kdffk.', '..kkk..'],
  empty: ['kkkkkkk', 'kfffffk', 'kfffffk', 'kfffffk', 'kfffffk', '.kfffk.', '..kkk..'],
};
function count(into: HTMLElement, kind: Kind, v: number, flash: boolean): void {
  const k = flash ? '#fff3dc' : '#150f0b', fire = kind === 'ash';
  for (let i = 0; i < 10; i++) {
    const f = v >= i * 2 + 2 ? 'full' : v === i * 2 + 1 ? 'half' : 'empty';
    if (kind === 'armor') { into.appendChild(art(`p${f}${flash}`, 7, 7, grid(PLATE[f], { k, L: '#dfe5e6', s: '#a9b2b6', d: '#727c84', f: '#2c2521' }))).style.marginRight = '4px'; continue; }
    const c = kind === 'food' ? art(`z${f}${flash}`, 9, 12, grid(ZONG[f], { k, w: '#e9dcc0', W: '#fffaf0', g: '#5d8a3a', G: '#7fac4c', t: '#e8c98a', e: '#3b3a22', f: '#2a2818' }))
      : art(`l${f}${flash}${kind}`, 9, 12, grid(LAMP[f], { k, o: fire ? '#4d5a4e' : '#e2412a', y: fire ? '#7d8c78' : '#ff8a3c', Y: fire ? '#aab59f' : '#ffe08a', c: '#b0613a', C: '#d8895a', L: '#eeb184', d: '#7c3f26', e: '#4a2f22', f: '#35221a', F: '#4a2f22', s: '#8d8478' }));
    into.appendChild(c);
  }
}

// --- 2: one fine line each, and the figure ----------------------------------------------------
function line(into: HTMLElement, kind: Kind, v: number, flash: boolean): void {
  const C = { health: ['#ff8f78', '#dc3b32', '#a3232a'], ash: ['#9aa08c', '#5f6658', '#40453d'], food: ['#ffdc8c', '#e5a03a', '#b06d22'], armor: ['#f0f4f4', '#b4bec2', '#7d888f'] }[kind];
  const W = 76, n = Math.round(v / 20 * (W - 4)), thin = kind === 'armor', H = thin ? 4 : 7;
  const c = art(`b${kind}${n}${flash}`, W, H, (p) => {
    const k = flash ? '#fff3dc' : '#150f0b';
    p(1, 0, k, W - 2, H); p(0, 1, k, 1, H - 2); p(W - 1, 1, k, 1, H - 2);
    p(2, 1, '#2b211b', W - 4, H - 2);
    if (thin) { if (n) p(2, 1, C[0], n, 1), p(2, 2, C[2], n, 1); return; }
    if (n) { p(2, 1, C[0], n, 1); p(2, 2, C[1], n, 3); p(2, 5, C[2], n, 1); p(1 + n, 1, C[0], 1, 4); }
    for (let i = 1; i < 4; i++) { const x = 2 + Math.round(i * (W - 4) / 4); p(x, 4, 'rgba(21,15,11,0.55)', 1, 2); }
  }, kind === 'food');
  into.appendChild(c);
  if (thin) return;
  const t = document.createElement('span'); t.className = 'bar-n'; t.textContent = String(v); into.appendChild(t);
}

// --- 3: what you carry: a gourd of blood, a jar of millet -----------------------------------
const GOURD = (x: number, y: number): boolean => (Math.hypot(x - 9, (y - 8) * 1.05) < 4.4) || (Math.hypot((x - 9) * 0.94, y - 17) < 7.3);
const JAR = (x: number, y: number): boolean => y >= 5 && y <= 23 && (y < 8 ? Math.abs(x - 9) <= 5.4 : Math.abs(x - 9) <= 8.2 - Math.max(0, y - 18) * 0.55 - Math.max(0, 10 - y) * 0.9);
function vessel(into: HTMLElement, kind: Kind, v: number, flash: boolean): void {
  if (kind === 'armor') { count(into, kind, v, flash); into.style.cssText = 'height:0;transform:translate(42px,38px)'; return; }
  const food = kind === 'food', IN = food ? JAR : GOURD, top = food ? 5 : 4, bot = food ? 23 : 24, lvl = v <= 0 ? bot + 1 : Math.round(bot - (bot - top) * (v / 20));
  const C = food ? ['#ffe6a0', '#edb445', '#c07f28'] : kind === 'ash' ? ['#9aa08c', '#5f6658', '#40453d'] : ['#ff9a80', '#dd3a30', '#93202a'];
  into.appendChild(art(`v${kind}${v}${flash}`, 19, 26, (p) => {
    const k = flash ? '#fff3dc' : '#150f0b', glass = '#3a2f27', rim = food ? '#a8693c' : '#c9a25e', dim = food ? '#70412a' : '#8a6634';
    for (let y = 0; y < 26; y++) for (let x = 0; x < 19; x++) {
      if (!IN(x, y)) { if (IN(x + 1, y) || IN(x - 1, y) || IN(x, y + 1) || IN(x, y - 1)) p(x, y, k); continue; }
      const wall = !IN(x - 1, y) || !IN(x + 1, y) || !IN(x, y + 1) || !IN(x, y - 1);
      if (wall) { p(x, y, x < 9 ? rim : dim); continue; }
      if (y < lvl) { p(x, y, glass); continue; }
      if (y === lvl) { p(x, y, C[0]); continue; }
      if (food) p(x, y, (x * 3 + y * 5) % 7 === 0 ? C[2] : (x * 5 + y * 3) % 6 === 0 ? C[0] : C[1]);
      else p(x, y, x > 12 || y > bot - 2 ? C[2] : C[1]);
    }
    const S = 'rgba(255,248,230,0.6)';
    if (food) { p(2, 3, k, 15, 1); p(1, 4, k, 17, 2); p(2, 4, '#d09058', 15, 1); p(2, 5, '#8a5232', 15, 1); p(4, 11, S, 1, 6); p(5, 10, S); }
    else { p(7, 0, k, 5, 4); p(8, 1, '#a9793f', 3, 2); p(8, 1, '#d8a865', 1, 2); p(5, 12, k, 9, 1); p(4, 11, '#c83b2e', 11, 1); p(13, 12, '#c83b2e', 1, 4); p(15, 12, '#8e2622', 1, 3); p(4, 15, S, 1, 4); p(5, 14, S); p(6, 7, S, 1, 2); }
  }));
  const t = document.createElement('span'); t.className = 'bar-n'; t.textContent = String(v); into.appendChild(t);
}

export const BARS = [count, line, vessel];
