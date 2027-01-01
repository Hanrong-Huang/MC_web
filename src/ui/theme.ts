// The small things of the interface, in the stuff skin.ts makes the big ones of.
// Frames are tiny pixel drawings painted here at start-up and laid by CSS as
// nine-slice border images: the edge stays, the middle is laid again and again.

import { installPixelFont } from './PixelFont';
import { hash, hex, Sheet } from './skin';

const Z = 4; // each art pixel is painted 4x so scaling the frame never blurs it
/** edge, and the piece between the edges, which is laid again and again (skin.css: border-image-repeat) */
const E = 4, MW = 24, MH = 16;

/** noise that meets itself at the ends of the piece in the middle; `px`, `py` = how many bumps fit in */
function wrap(x: number, y: number, px: number, py: number, s: number): number {
  const u = x / MW * px, v = y / MH * py, xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi, a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number => hash(((i % px) + px) % px, ((j % py) + py) % py, s);
  const p = at(xi, yi), q = at(xi + 1, yi), r = at(xi, yi + 1), t = at(xi + 1, yi + 1);
  return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
}

interface Piece {
  stuff: 'wood' | 'cloth' | 'paper'; base: string;
  /** flaking paint over the wood */ paint?: string;
  /** a dark lip under it: something to press */ lip?: number;
  /** pressed in: light from below */ sunk?: boolean;
  /** boards, one under the other */ boards?: boolean;
  /** the line round it, and a line of thread inside */ line?: string; thread?: string;
  /** how much of the world it hides, 0..1 */ a?: number;
}

/** A frame as a nine-slice: the same wood, cloth and paper the big sheets in skin.ts are made of. */
function frame(p: Piece): string {
  const W = MW + E * 2, H = MH + E * 2, s = new Sheet(W, H), base = hex(p.base), paint = p.paint ? hex(p.paint) : null, lip = p.lip ?? 0, al = Math.round((p.a ?? 1) * 255), line = hex(p.line ?? '#15100c'), seed = p.base.charCodeAt(2) + p.base.charCodeAt(5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x - E, v = y - E, mx = ((u % MW) + MW) % MW, my = ((v % MH) + MH) % MH;
    if (y >= H - lip) { s.set(x, y, base, 0.4, al); continue; }
    let k = 1, c = base;
    if (p.stuff === 'wood') {
      const f = hash(mx >> 2, my, seed);
      k = (0.8 + wrap(u, v, 2, 14, seed) * 0.36) * (f > 0.88 ? 0.86 : f < 0.07 ? 1.13 : 1);
      if (p.boards) { if (my === 7) k *= 0.5; else if (my === 8) k *= 1.2; else if (my === 6) k *= 0.84; }
      if (paint && wrap(u, v, 5, 6, seed + 1) * 0.7 + hash(mx >> 1, my, seed) * 0.3 < 0.7) { c = paint; k = 0.86 + wrap(u, v, 2, 8, seed) * 0.24; }
    } else if (p.stuff === 'cloth') k = (0.84 + wrap(u, v, 3, 2, seed) * 0.28) * ((x + y) & 1 ? 1.06 : 0.94);
    else k = 0.93 + wrap(u, v, 2, 2, seed) * 0.1 + (hash(mx, my, seed) - 0.5) * 0.05;
    const top = y === 1, low = y === H - lip - 2;
    if (p.stuff !== 'cloth') k *= (p.sunk ? low : top) ? 1.24 : (p.sunk ? top : low) ? 0.72 : 1;
    s.set(x, y, c, k, al);
  }
  const thread = p.thread ? hex(p.thread) : null;
  if (thread) for (let q = 0; q < W; q++) { if ((q + 2) % 4 < 2 && q > 2 && q < W - 3) { s.over(q, 2, thread, 0.5); s.over(q, H - 3, thread, 0.5); } if ((q + 2) % 4 < 2 && q > 2 && q < H - 3) { s.over(2, q, thread, 0.42); s.over(W - 3, q, thread, 0.42); } }
  for (const [x, y] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) s.cut(x, y);
  // (the line lies on the stuff, so it may let the world through as well)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s.on(x, y) && (x === 0 || y === 0 || x === W - 1 || y === H - 1 || (x === 1 || x === W - 2) && (y === 1 || y === H - 2))) s.set(x, y, line, 1, Math.min(255, al + 30));
  return s.url(Z);
}

/** Fine timber grain: long faint horizontal flecks. */
function grain(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  let s = 20261;
  const r = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 16) / 65536; };
  for (let i = 0; i < 70; i++) {
    const y = Math.floor(r() * 32) * 2, w = 6 + Math.floor(r() * 26), a = Math.floor(r() * 32) * 2;
    x.fillStyle = r() < 0.5 ? 'rgba(255,225,180,0.028)' : 'rgba(0,0,0,0.10)';
    x.fillRect(a, y, w, 2);
    if (a + w > 64) x.fillRect(a - 64, y, w, 2);
  }
  return `url(${c.toDataURL()})`;
}

let done = false;
/** Paint the frames and publish them as CSS variables (once). */
export function installTheme(): void {
  if (done) return;
  done = true;
  installPixelFont();
  const root = document.documentElement.style;
  const set = (k: string, v: string): void => root.setProperty(k, v);
  set('--grain', grain());
  set('--btn-noise', grain());
  const wood = (name: string, base: string, more: Partial<Piece> = {}): void => set(`--f-${name}`, frame({ stuff: 'wood', base, ...more }));
  wood('panel', '#4a3829', { boards: true });
  wood('card', '#3b2e23');
  set('--f-well', frame({ stuff: 'cloth', base: '#241f17', line: '#0f0b08' }));
  wood('key', '#6a5038', { lip: 2 }); wood('key-hi', '#7f6246', { lip: 2 }); wood('key-dn', '#57412d', { sunk: true });
  wood('go', '#6a5038', { lip: 2, paint: '#58622f' }); wood('go-hi', '#7f6246', { lip: 2, paint: '#68733a' }); wood('go-dn', '#57412d', { sunk: true, paint: '#4a5327' });
  wood('bad', '#7a3526', { lip: 2 });
  wood('off', '#3a3129');
  wood('on', '#7e4a2a', { line: '#d08a4c' });
  set('--f-tip', frame({ stuff: 'cloth', base: '#2a251b', thread: '#8d7d58', a: 0.97 }));
  set('--f-paper', frame({ stuff: 'paper', base: '#cdbb8f' }));
  // what lies over the world lets a little of it through
  set('--f-chip', frame({ stuff: 'cloth', base: '#2e271d', thread: '#8d7d58', a: 0.74 }));
  wood('touch', '#4d3b2a', { lip: 1, a: 0.84 }); wood('touch-dn', '#8a6a48', { sunk: true, a: 0.94 }); wood('touch-on', '#7e4a2a', { lip: 1, a: 0.92, line: '#d08a4c' });
}
