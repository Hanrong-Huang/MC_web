// The way back to the old world: a faded photograph of it, pinned to the title screen. Touched, it says what it is;
// then it comes nearer until it is all there is, and the page of the old world opens (public/old/, saves of its own).

import { el, txt } from './dom';
import { m, putAttr, type Msg } from '../i18n';
import type { AudioEngine } from '../engine/Audio';

/** the page the kept build stands at, beside this one */
const PAGE = 'old/index.html';
// washed out by the years: paper, sky, far hills, grass, its edge, earth, wood, dark
const P = { sky: '#d9c9a0', haze: '#e6d8b2', sun: '#f3e9c8', far: '#b7a67c', grass: '#98935f', lit: '#aba670', earth: '#8d7049', dark: '#5d4a33', leaf: '#74784a', shade: '#5c5f3c', wall: '#a88a5a', door: '#4a3a29' };

/** What it shows: a low hill of square blocks, a square sun, a tree like a box on a post, and the first little house. */
export function oldPicture(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, p = (x: number, y: number, col: string, a = 1, b = 1): void => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), a, b); };
  const U = h < 24 ? 3 : 4, base = Math.round(h * (h < 24 ? 0.66 : 0.62)), k = h < 24 ? 0.7 : 1;
  p(0, 0, P.sky, w, h); for (let y = Math.round(h * 0.3); y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 2 === 0 || y > h * 0.45) p(x, y, P.haze);
  p(w * 0.12, h * 0.1, P.sun, U + 1, U + 1); p(w * 0.34, h * 0.12, P.haze, 9, 2); p(w * 0.34 + 3, h * 0.12 - 1, P.haze, 8, 1);
  for (let x = 0; x < w; x += U) { const t = base - 3 - Math.round(1.6 + 1.6 * Math.sin(x * 0.21 + 2)) * 2; p(x, t, P.far, U, h); }
  const top = (x: number): number => base + (x < w * 0.3 ? 0 : x < w * 0.62 ? U : x < w * 0.85 ? U * 2 - 2 : U);
  for (let x = 0; x < w; x += U) {
    const t = top(x);
    p(x, t, P.grass, U, 2); p(x, t, P.lit, U, 1); p(x, t + 2, P.earth, U, h); p(x + 1, t + 2, P.grass); p(x, t + 2, P.dark, 1, h);
    for (let y = t + 2 + U; y < h; y += U) p(x, y, P.dark, U, 1);
  }
  const tx = Math.round(w * 0.16), ty = base; 
  if (k < 1) { p(tx, ty - 4, P.dark, 1, 4); p(tx - 3, ty - 10, P.leaf, 7, 5); p(tx - 3, ty - 6, P.shade, 7, 1); p(tx - 1, ty - 9, P.shade); p(tx + 2, ty - 8, P.shade); } else { p(tx, ty - 7, P.dark, 2, 7); p(tx - 4, ty - 15, P.leaf, 10, 6); p(tx - 2, ty - 17, P.leaf, 6, 2); p(tx - 4, ty - 10, P.shade, 10, 1); }
  if (k === 1) for (const [a, b] of [[-3, -14], [1, -12], [3, -15], [-1, -16], [4, -11]]) p(tx + a, ty + b, P.shade);
  const hx = Math.round(w * 0.64), hy = top(w * 0.7);
  if (k < 1) { p(hx, hy - 5, P.wall, 9, 5); p(hx - 1, hy - 7, P.dark, 11, 2); p(hx + 1, hy - 3, P.door, 2, 3); p(hx + 5, hy - 4, P.sun, 2, 2); } else { p(hx, hy - 8, P.wall, 12, 8); p(hx - 1, hy - 10, P.dark, 14, 2); p(hx + 1, hy - 12, P.dark, 10, 2); p(hx + 2, hy - 5, P.door, 2, 5); p(hx + 7, hy - 6, P.sun, 3, 2); for (let y = hy - 7; y < hy; y += 2) p(hx + 11, y, P.dark); }
  // light got in at one corner, and it was folded once
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = (w - x) + y * 1.4; if (d < 13 * k && (d < 7 * k || (x + y) % 2 === 0)) p(x, y, P.sun); }
  for (let y = 0; y < h; y++) if (y % 5 !== 3) p(Math.round(w * 0.47 + (y > h / 2 ? 1 : 0)), y, P.haze);
  return c;
}

const WHAT = m('The Old World');

export interface OldHost { audio: AudioEngine; confirm: (message: string | Msg, yes: () => void, opts: { title: string | Msg; yes: string | Msg; detail: string | Msg; go?: boolean }) => void }

/** Pin it up. */
export function pinOldPhoto(parent: HTMLElement, h: OldHost): HTMLButtonElement {
  const b = el('button', 'old-photo', parent) as HTMLButtonElement; b.type = 'button';
  const pic = el('span', 'op-pic', b); pic.append(oldPicture(52, 30), oldPicture(36, 18)); // (the small one for a phone)
  txt('span', 'op-name', b, WHAT);
  putAttr(b, 'title', WHAT);
  b.addEventListener('mouseenter', () => h.audio.ui('hover'));
  b.onclick = () => {
    h.audio.ensure(); h.audio.play('click');
    h.confirm(m('An earlier Harocraft, closer to the block game it grew out of. Its worlds are kept apart from these.'), () => { void go(b, h); }, { title: WHAT, go: true, yes: m('Go There'), detail: m('Its title screen and its pause menu both have a way back.') });
  };
  return b;
}

async function go(b: HTMLElement, h: OldHost): Promise<void> {
  // (never opened before, and no net: there is nothing to go to yet)
  if (navigator.onLine === false && !(await globalThis.caches?.match(PAGE).catch(() => null))) {
    h.confirm(m('The first visit needs the internet.'), () => { /* read */ }, { title: WHAT, go: true, yes: m('OK'), detail: '' }); return;
  }
  const r = b.getBoundingClientRect(), o = el('div', 'old-way', document.body), c = oldPicture(Math.ceil(innerWidth / 8), Math.ceil(innerHeight / 8));
  o.append(c);
  o.style.setProperty('--fx', `${Math.round(r.left + r.width / 2 - innerWidth / 2)}px`); o.style.setProperty('--fy', `${Math.round(r.top + r.height / 2 - innerHeight / 2)}px`);
  o.style.setProperty('--fs', String(Math.max(0.08, r.width / innerWidth)));
  // (back with the browser's own button: the title is there again, not the picture)
  addEventListener('pageshow', () => o.remove(), { once: true });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => { location.href = PAGE; }, still ? 60 : 720);
}
