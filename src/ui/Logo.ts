// The title logo, drawn in code: the game's name as heavy stone letters with
// grass growing on top, standing on their own thickness, and a torch burning in
// the first O. Works for any name made of A to Z, so a rename needs no drawing.
//
// Painted at 1 art pixel = 1 canvas pixel (a letter cell is 2 x 2) and scaled
// up in CSS, so it is razor sharp at every size.

// 2-cell strokes, 9 rows
const FONT: Record<string, string> = {
  A: '.####. ###### ##..## ##..## ###### ###### ##..## ##..## ##..##',
  B: '#####. ###### ##..## #####. #####. ##..## ##..## ###### #####.',
  C: '.##### ###### ##.... ##.... ##.... ##.... ##.... ###### .#####',
  D: '#####. ###### ##..## ##..## ##..## ##..## ##..## ###### #####.',
  E: '###### ###### ##.... #####. #####. ##.... ##.... ###### ######',
  F: '###### ###### ##.... ##.... #####. #####. ##.... ##.... ##....',
  G: '.##### ###### ##.... ##.... ##.### ##.### ##..## ###### .####.',
  H: '##..## ##..## ##..## ###### ###### ##..## ##..## ##..## ##..##',
  I: '#### #### .##. .##. .##. .##. .##. #### ####',
  J: '....## ....## ....## ....## ....## ##..## ##..## ###### .####.',
  K: '##..## ##..## ##.### #####. ####.. #####. ##.### ##..## ##..##',
  L: '##.... ##.... ##.... ##.... ##.... ##.... ##.... ###### ######',
  M: '##...## ###.### ####### ####### ##.#.## ##...## ##...## ##...## ##...##',
  N: '##...## ###..## ####.## ####### ##.#### ##..### ##...## ##...## ##...##',
  O: '.#####. ####### ##...## ##...## ##...## ##...## ##...## ####### .#####.',
  P: '#####. ###### ##..## ##..## ###### #####. ##.... ##.... ##....',
  Q: '.#####. ####### ##...## ##...## ##...## ##.#.## ##.#### ####### .####.#',
  R: '#####. ###### ##..## ##..## #####. #####. ##..## ##..## ##..##',
  S: '.##### ###### ##.... #####. .##### ....## ....## ###### #####.',
  T: '###### ###### ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##..',
  U: '##..## ##..## ##..## ##..## ##..## ##..## ##..## ###### .####.',
  V: '##..## ##..## ##..## ##..## ##..## ##..## ###### .####. ..##..',
  W: '##...## ##...## ##...## ##...## ##.#.## ####### ####### ###.### ##...##',
  X: '##..## ##..## ###### .####. ..##.. .####. ###### ##..## ##..##',
  Y: '##..## ##..## ##..## ###### .####. ..##.. ..##.. ..##.. ..##..',
  Z: '###### ###### ....## ...### ..###. .###.. ###... ###### ######',
};
const ROWS = 9;
const DEPTH = 5;      // art pixels of thickness under the letters
const PAD = 2;

type RGB = [number, number, number];
const INK = '#17110d';
const rgb = (c: RGB): string => `rgb(${c[0]},${c[1]},${c[2]})`;
const lift = (c: RGB, k: number, add = 0): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k + add)))) as RGB;
/** steady noise per pixel */
const hash = (x: number, y: number): number => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** `stone`: the 16 x 16 tile the letters are cut from (a texture pack's own,
 *  when one is loaded); `scale`: CSS pixels per art pixel. */
export function drawLogo(text: string, stone: HTMLCanvasElement | null, scale = 3): HTMLCanvasElement {
  // --- which pixels are letter -------------------------------------------------
  const letters: { x: number; w: number; rows: string[]; ch: string }[] = [];
  let cells = 0;
  for (const ch of text.toUpperCase()) {
    const rows = FONT[ch]?.split(' ');
    if (!rows) { cells += 3; continue; }
    letters.push({ x: cells, w: rows[0].length, rows, ch });
    cells += rows[0].length + 1;
  }
  const W = Math.max(1, cells - 1) * 2 + PAD * 2, H = ROWS * 2 + DEPTH + PAD * 2;
  const on = new Uint8Array(W * H);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 0 : on[y * W + x]);
  for (const l of letters) {
    const cell = (x: number, y: number): boolean => l.rows[y]?.[x] === '#';
    for (let y = 0; y < ROWS * 2; y++) for (let x = 0; x < l.w * 2; x++) {
      const cx = x >> 1, cy = y >> 1;
      if (!cell(cx, cy)) continue;
      // knock the one pixel off every outer corner, so the letters look worn
      const sx = x & 1 ? 1 : -1, sy = y & 1 ? 1 : -1;
      if (!cell(cx + sx, cy) && !cell(cx, cy + sy)) continue;
      on[(y + PAD) * W + x + PAD + l.x * 2] = 1;
    }
  }
  const body = (x: number, y: number): boolean => { // letter or its thickness
    for (let k = 0; k <= DEPTH; k++) if (at(x, y - k)) return true;
    return false;
  };

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.className = 'menu-logo';
  const g = c.getContext('2d')!;
  const dot = (x: number, y: number, col: string): void => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };

  let tile: Uint8ClampedArray | null = null;
  try { tile = stone ? stone.getContext('2d')!.getImageData(0, 0, 16, 16).data : null; } catch { /* a tainted pack picture */ }
  const rock = (x: number, y: number): RGB => {
    if (!tile) { const v = 128 + Math.round((hash(x, y) - 0.5) * 26); return [v, v, v]; }
    const i = ((y & 15) * 16 + (x & 15)) * 4;
    return [tile[i], tile[i + 1], tile[i + 2]];
  };

  // --- ink outline, thickness, face ------------------------------------------------
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!body(x, y)) {
      if (body(x - 1, y) || body(x + 1, y) || body(x, y - 1) || body(x, y + 1)) dot(x, y, INK);
      continue;
    }
    if (!at(x, y)) {
      let k = 1;
      while (!at(x, y - k)) k++; // how far under the face
      const edge = !body(x - 1, y) ? 1.12 : !body(x + 1, y) ? 0.82 : 1;
      dot(x, y, rgb(lift(rock(x, y + 7), (0.56 - k * 0.055) * edge, k === 1 ? -14 : 0)));
      continue;
    }
    const up = at(x, y - 1), dn = at(x, y + 1), lf = at(x - 1, y), rt = at(x + 1, y);
    const row = (y - PAD) / (ROWS * 2 - 1);
    let k = 1.62 - row * 0.3, add = 14;
    if (!lf || !up) add += 34;            // lit edges
    if (!rt) { k *= 0.78; add -= 4; }     // and shaded ones
    if (!dn) { k *= 0.72; add -= 6; }
    const s = lift(rock(x, y), k, add);
    dot(x, y, rgb([s[0], Math.round(s[1] * 0.985), Math.round(s[2] * 0.95)])); // a little sun
  }

  // --- grass on every letter's top ---------------------------------------------------
  const GREEN: RGB[] = [[166, 222, 104], [122, 190, 72], [94, 158, 56], [70, 122, 44]];
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H && !at(x, y)) y++;
    if (y > PAD + 3) continue; // only the tops, not the arms further down
    const hang = 3 + (hash(x, 3) > 0.45 ? 1 : 0) + (hash(x >> 1, 9) > 0.62 ? 1 : 0);
    for (let k = 0; k < hang && at(x, y + k); k++) {
      let i = k === 0 ? 0 : k === 1 ? (hash(x, 5) > 0.7 ? 0 : 1) : k < hang - 1 ? 2 : 3;
      if (!at(x + 1, y + k) && i < 3) i++;
      dot(x, y + k, rgb(GREEN[i]));
    }
    // a blade here and there
    if (hash(x, 21) > 0.86 && at(x - 1, y) && at(x + 1, y)) { dot(x, y - 1, rgb(GREEN[1])); if (y > 1) dot(x, y - 2, INK); }
  }

  // --- the torch in the first O ------------------------------------------------------
  const o = letters.find((l) => l.ch === 'O');
  if (o) {
    const cx = PAD + (o.x * 2) + o.w - 1, floor = PAD + 14; // hole: 6 wide, rows 4..13
    const hole = (x: number, y: number): boolean => x >= cx - 2 && x <= cx + 3 && y >= PAD + 4 && y < floor;
    // it is dark in there, and the flame lights the stone around it
    for (let y = PAD + 4; y < floor; y++) for (let x = cx - 2; x <= cx + 3; x++) {
      const d = Math.hypot(x - cx - 0.5, (y - PAD - 7) * 0.8);
      dot(x, y, d < 2.6 ? '#7a4316' : d < 4 ? '#4f2b12' : '#2c1a10');
    }
    for (let y = PAD; y < PAD + 18; y++) for (let x = cx - 6; x <= cx + 7; x++) {
      if (hole(x, y) || !at(x, y) || y < PAD + 3) continue;
      const d = Math.hypot(x - cx - 0.5, y - PAD - 7);
      if (d > 7) continue;
      g.fillStyle = `rgba(255,176,64,${(0.5 * (1 - d / 7.5)).toFixed(3)})`;
      g.fillRect(x, y, 1, 1);
    }
    const T: [number, number, string][] = [
      [0, 5, '#ffb42e'], [1, 6, '#ffb42e'], [0, 6, '#fff0a0'], [0, 7, '#fffbe0'], [1, 7, '#fff0a0'], [-1, 7, '#ff9a24'], [0, 8, '#ffd75e'], [1, 8, '#ffb42e'],
      [0, 9, '#8f6236'], [1, 9, '#6b4726'], [0, 10, '#a87845'], [1, 10, '#79522d'], [0, 11, '#a87845'], [1, 11, '#79522d'], [0, 12, '#8f6236'], [1, 12, '#6b4726'], [0, 13, '#8f6236'], [1, 13, '#5c3c20'],
    ];
    for (const [x, y, col] of T) dot(cx + x, PAD + y, col);
  }

  c.style.width = `${W * scale}px`;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  return c;
}
