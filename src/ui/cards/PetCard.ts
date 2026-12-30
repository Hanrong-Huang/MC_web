// A pet card: its portrait on the front, the orb with the turning figure and
// what it can do on the back. The frame is a small pixel drawing (timber for an
// ordinary creature, gold leaf for a boss, bare slate for one nobody has met).

import './cards.css';
import { FIGHTS, MAX_LEVEL, petHealth, petHit, rankOf, SKILL_LEVEL, speciesOf, statsOf } from '../../engine/pets/data';
import type { Pet } from '../../engine/pets/Pets';
import { m, put, putRaw, type Msg } from '../../i18n';
import { el, txt } from '../dom';
import { icon } from '../icons';
import { TURN_COLS, TURNS } from './booth';
import type { Pictures } from './pictures';
import { CARDS } from './scenes';

/** What the card says about a species besides its numbers: its place, and where to look for it. */
export const ABOUT: Record<string, { place: string; clue: string }> = {
  spider: { place: 'Mossy cave', clue: 'It comes out in the dark. By day, look under the ground.' },
  ink_carp: { place: 'The Living Scroll', clue: 'Something long lives in the ink at the end of the scroll.' },
  fluffling: { place: "The Giant's Room", clue: 'A big clockwork cat walks the shelves. Make it stop, and see who was turning the key.' },
};
export const hasCard = (sp: string): boolean => (CARDS as readonly string[]).includes(sp);

/** The sets of the album. A card's number is its place in the list, so new ones go at the end. */
const SETS: readonly { name: string; has: readonly string[] }[] = [
  { name: 'Overworld', has: ['zombie', 'skeleton', 'spider', 'creeper', 'slime', 'phantom', 'cave_spider', 'gloomlure', 'husk', 'drowned', 'stray'] },
  { name: 'Nether', has: ['cinderling', 'ashstalker', 'emberghast', 'magma_cube', 'blaze', 'piglin', 'zombified_piglin', 'hoglin', 'wither_skeleton', 'lampwick', 'shellcrab', 'ash_fox', 'hornstove', 'forge_guard', 'whale_calf'] },
  { name: 'The Rifts', has: ['eaves_ray', 'ink_carp', 'cog_owl', 'fluffling'] },
];
/** 0 common, 1 uncommon, 2 rare, 3 a boss's young: as many little stones, and one more */
const RARITY = ['Common', 'Uncommon', 'Rare', 'Boss##pet'], STONES = [['#cdbfa6', '#8d7e68'], ['#a2d873', '#5f9e3c'], ['#8fd0ef', '#4d94c4'], ['#ffd873', '#e09a2b']];
function stones(n: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = 31; c.height = 7; c.className = 'pix pc-stones'; c.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) for (let b = 0; b < 7; b++) {
    const w = 3 - Math.abs(b - 3), lit = i <= n;
    x.fillStyle = lit ? STONES[n][0] : 'rgba(255,244,220,0.24)'; x.fillRect(i * 8 + 3 - w, b, w * 2 + 1, 1);
    if (lit) { x.fillStyle = STONES[n][1]; x.fillRect(i * 8 + 3, b, w + 1, 1); if (b === 2) { x.fillStyle = '#ffffff'; x.fillRect(i * 8 + 2, b, 1, 1); } }
  }
  return c;
}
let mark = '';
/** A round postmark, a little worn. */
function postmark(): string {
  if (mark) return mark;
  const N = 34, c = document.createElement('canvas'), x = c.getContext('2d')!, r = (N - 1) / 2;
  c.width = c.height = N; x.fillStyle = '#d0574a';
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const d = Math.hypot(a - r, b - r); if ((a * 13 + b * 7 + a * b) % 11 && ((d <= 16.6 && d > 14.4) || (d <= 13 && d > 12))) x.fillRect(a, b, 1, 1); }
  return (mark = `url(${c.toDataURL()})`);
}

type Tier = 'plain' | 'boss' | 'dark';
interface Look { out: string; lo: string; mid: string; hi: string; gem: [string, string, string]; well: string }
const LOOKS: Record<Tier, Look> = {
  plain: { out: '#1a110b', lo: '#4e3622', mid: '#8a623c', hi: '#cda06a', gem: ['#e6d2ff', '#a678e8', '#5c3a98'], well: '#241a14' },
  boss: { out: '#1c1006', lo: '#8a5a1c', mid: '#dca63c', hi: '#ffe9a6', gem: ['#ffc4a8', '#d8432f', '#7c1a18'], well: '#231711' },
  dark: { out: '#0c0d12', lo: '#2b2f3c', mid: '#4b5163', hi: '#7f879c', gem: ['#9aa2b6', '#5a6176', '#2c303e'], well: '#14161e' },
};
/** size of the frame in its own pixels; the window for the picture lies inside EDGE */
const W = 150, H = 210, EDGE = 6, Z = 4;
const frames = new Map<string, string>();
/** The frame, front (with a window) or back (filled), as an image address. */
function frame(tier: Tier, back: boolean): string {
  const key = `${tier}${back ? 1 : 0}`, had = frames.get(key);
  if (had) return had;
  const c = document.createElement('canvas'), x = c.getContext('2d')!, k = LOOKS[tier];
  c.width = W * Z; c.height = H * Z;
  const p = (col: string, a: number, b: number, w = 1, h = 1): void => { x.fillStyle = col; x.fillRect(a * Z, b * Z, w * Z, h * Z); };
  const ring = (col: string, i: number, w = 1): void => { p(col, i, i, W - 2 * i, w); p(col, i, H - i - w, W - 2 * i, w); p(col, i, i, w, H - 2 * i); p(col, W - i - w, i, w, H - 2 * i); };
  if (back) p(k.well, EDGE - 1, EDGE - 1, W - 2 * EDGE + 2, H - 2 * EDGE + 2);
  ring(k.out, 0); ring(k.mid, 1, 4); ring(k.out, 5);
  // light from above and the left
  p(k.hi, 1, 1, W - 2, 1); p(k.hi, 1, 1, 1, H - 2); p(k.lo, 2, H - 2, W - 3, 1); p(k.lo, W - 2, 2, 1, H - 3);
  p(k.lo, 4, 4, W - 8, 1); p(k.lo, 4, 4, 1, H - 8); p(k.hi, 5, H - 5, W - 10, 1); p(k.hi, W - 5, 5, 1, H - 10);
  // grain, or beaten gold
  let s = 91; const r = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 0xffffff; };
  for (let i = 0; i < 130; i++) { const along = r() < 0.42, a = Math.floor(r() * ((along ? W : H) - 14)) + 7, far = r() < 0.5, off = 2 + Math.floor(r() * 2), n = 1 + Math.floor(r() * 4), col = r() < 0.5 ? k.lo : k.hi; x.globalAlpha = 0.35; if (along) p(col, a, far ? H - 1 - off : off, n, 1); else p(col, far ? W - 1 - off : off, a, 1, n); }
  x.globalAlpha = 1;
  // corners: a square plate with a stone in it, the outermost pixel cut away
  for (const [a, b] of [[0, 0], [W - 11, 0], [0, H - 11], [W - 11, H - 11]]) {
    p(k.out, a, b, 11, 11); p(k.mid, a + 1, b + 1, 9, 9); p(k.hi, a + 1, b + 1, 9, 1); p(k.hi, a + 1, b + 1, 1, 9); p(k.lo, a + 1, b + 9, 9, 1); p(k.lo, a + 9, b + 1, 1, 9);
    p(k.out, a + 3, b + 3, 5, 5); p(k.gem[1], a + 4, b + 3, 3, 5); p(k.gem[1], a + 3, b + 4, 5, 3); p(k.gem[2], a + 4, b + 6, 3, 1); p(k.gem[2], a + 6, b + 4, 1, 3); p(k.gem[0], a + 4, b + 4, 2, 1); p('#ffffff', a + 4, b + 4);
    x.clearRect((a ? W - 1 : 0) * Z, (b ? H - 1 : 0) * Z, Z, Z);
  }
  if (tier === 'boss') { // a crest over the picture and one under it
    const m0 = W / 2;
    for (const [y, up] of [[0, 1], [H - 1, -1]] as const) for (let i = 0; i < 9; i++) { const w = 26 - i * 2 - (i > 5 ? 4 : 0), yy = y + up * i; if (w < 4) break; p(k.out, m0 - w / 2 - 1, yy, w + 2, 1); p(i ? k.mid : k.hi, m0 - w / 2, yy, w, 1); p(k.hi, m0 - w / 2, yy, 2, 1); }
    for (const y of [2, H - 7]) { p(k.out, m0 - 3, y, 6, 5); p(k.gem[1], m0 - 2, y, 4, 5); p(k.gem[2], m0, y + 3, 2, 2); p(k.gem[0], m0 - 2, y, 2, 1); }
  }
  const url = `url(${c.toDataURL()})`;
  frames.set(key, url);
  return url;
}

/** What a card shows: a species, in one form, and the pet it stands for (none = not caught). */
export interface Shown { sp: string; pet: Pet | null; /** the rare colour of its kind (a look only: no pet has one yet) */ rare?: boolean }

export class PetCard {
  readonly el: HTMLElement;
  private turner: HTMLElement;
  private orb: HTMLCanvasElement;
  private strip: HTMLCanvasElement | null = null;
  private at = -1;
  private t = 0;
  back = false;

  constructor(parent: HTMLElement, readonly c: Shown, private pics: Pictures, name: Msg | string) {
    const s = speciesOf(c.sp), pet = c.pet, form = pet?.form ?? 0, dark = !pet, tier: Tier = dark ? 'dark' : s.boss ? 'boss' : 'plain', about = ABOUT[c.sp];
    this.el = el('div', `pcard ${tier}${c.rare ? ' rare' : ''}`, parent);
    this.turner = el('div', 'pc-turn', this.el);
    // --- front
    const front = el('div', 'pc-face front', this.turner), art = el('div', 'pc-art', front);
    pics.ask('face', c.sp, form, dark, (p) => { const a = this.copy(p, 'pc-pic'); art.prepend(a); }, true, c.rare);
    el('div', 'pc-shade', art);
    const sheen = el('div', 'pc-sheen', art); sheen.setAttribute('aria-hidden', 'true');
    if (c.rare) { el('div', 'pc-foil', art); for (let i = 0; i < 6; i++) el('i', `pc-glint g${i}`, art); }
    const set = SETS.find((q) => q.has.includes(c.sp)), no = el('div', 'pc-no', front), rank = s.boss ? 3 : rankOf(c.sp);
    if (set) { txt('span', '', no, set.name); put(el('span', '', no), '{n} / {max}', { n: set.has.indexOf(c.sp) + 1, max: set.has.length }); }
    const label = el('div', 'pc-label', front), head = el('div', 'pc-head', label);
    if (dark) txt('span', 'pc-name', head, 'Unknown'); else if (typeof name === 'string') putRaw(el('span', 'pc-name', head), name); else put(el('span', 'pc-name', head), name);
    if (pet) put(el('span', 'pc-lvl', head), 'Level {n}', { n: pet.lvl }); else txt('span', 'pc-lvl', head, 'Not caught yet');
    const under = el('div', 'pc-under', label);
    under.appendChild(stones(rank));
    txt('span', 'pc-rarity', under, c.rare ? 'Rare colour' : RARITY[rank]);
    txt('span', 'pc-place', under, about.place);
    el('div', 'pc-frame', front).style.backgroundImage = frame(tier, false);
    // --- back
    const back = el('div', 'pc-face back', this.turner);
    el('div', 'pc-frame', back).style.backgroundImage = frame(tier, true);
    const body = el('div', 'pc-body', back), top = el('div', 'pc-top', body);
    this.orb = el('canvas', 'pc-orb', top); this.orb.width = this.orb.height = 176;
    const nums = el('div', 'pc-nums', top), st = statsOf(c.sp), lvl = pet?.lvl ?? 1;
    const num = (ico: string, title: string, now: number, end: number, of: number): void => {
      const r = el('div', `pc-num ${ico}`, nums), h = el('div', 'pc-num-top', r);
      h.appendChild(icon(ico)); txt('span', 'pc-num-name', h, title);
      if (dark) put(el('span', 'pc-num-val', h), '{n} to {max}', { n: now, max: end }); else el('span', 'pc-num-val', h, String(now));
      const b = el('div', 'pc-bar', r);
      el('i', 'end', b).style.width = `${end / of * 100}%`; el('i', '', b).style.width = `${now / of * 100}%`;
    };
    num('heart', 'Health', petHealth(c.sp, lvl), st.hp[1], TOP.hp); num('attack', 'Attack', petHit(c.sp, lvl), st.hit[1], TOP.hit);
    if (pet) put(el('div', 'pc-grown', nums), pet.lvl >= MAX_LEVEL ? 'Fully grown' : 'Level {n} of {max}', { n: pet.lvl, max: MAX_LEVEL });
    const list = el('div', 'pc-list', body);
    const line = (at: number, title: string | null, does: string, have: boolean, shards = 0): void => {
      const r = el('div', `pc-line${have ? ' have' : ''}`, list), h = el('div', 'pc-line-top', r);
      if (title) txt('span', 'pc-line-name', h, title);
      if (shards) put(el('span', 'pc-line-at', h), 'Level {n} and {k} Rift Shards', { n: at, k: shards }); else put(el('span', 'pc-line-at', h), 'Level {n}', { n: at });
      txt('div', 'pc-line-does', r, does);
    };
    if (s.forms.length > 1) s.forms.forEach((f, i) => line(f.level, dark ? null : f.name, f.does, !!pet && i <= pet.form, f.shards));
    else { line(1, null, FIGHTS, !!pet); if (s.skill) line(SKILL_LEVEL, null, s.skill, !!pet && pet.lvl >= SKILL_LEVEL); }
    const foot = el('div', 'pc-foot', body);
    if (dark) { foot.appendChild(icon('search')); txt('span', '', foot, about.clue); }
    else if (pet?.met?.p) { if (pet.met.d > 0) put(el('span', '', foot), 'Caught on day {n}, {place}', { n: pet.met.d, place: m(pet.met.p) }); else put(el('span', '', foot), 'Caught in {place}', { place: m(pet.met.p) }); }
    if (pet?.met) { const k = el('div', 'pc-mark', foot); k.style.backgroundImage = postmark(); txt('b', '', k, 'Kept##stamp'); }
    pics.ask('orb', c.sp, form, dark, (p) => { this.strip = p; this.at = -1; this.orb.classList.add('in'); }, false, c.rare);
  }

  /** (one picture may show on several cards at once: each has its own copy) */
  private copy(p: HTMLCanvasElement, cls: string): HTMLCanvasElement {
    const a = document.createElement('canvas'); a.className = cls; a.width = p.width; a.height = p.height;
    a.getContext('2d')!.drawImage(p, 0, 0);
    return a;
  }
  /** Once it is on the page: set the back smaller if its text would run out of it. */
  fit(): void { const l = this.el.querySelector('.pc-list')!; this.el.classList.remove('tight'); if (l.clientHeight && l.scrollHeight > l.clientHeight + 1) this.el.classList.add('tight'); }
  /** Turn it over. */
  turn(back = !this.back): void { this.back = back; this.turner.classList.toggle('over', back); }
  /** Every frame: the figure looks from side to side, once in eight seconds. */
  frame(dt: number): void {
    if (this.t < 0.3 && this.t + dt >= 0.3) this.fit(); // (the letters are in by now)
    this.t += dt;
    if (!this.strip) return;
    const i = Math.round((0.5 - 0.5 * Math.cos(this.t / 8 * Math.PI * 2 + 1.3)) * (TURNS - 1)); // (slowest at the ends, where it is seen from the front and the side at once)
    if (i === this.at) return;
    this.at = i;
    const S = this.orb.width, x = this.orb.getContext('2d')!;
    x.clearRect(0, 0, S, S); x.drawImage(this.strip, i % TURN_COLS * S, Math.floor(i / TURN_COLS) * S, S, S, 0, 0, S, S);
  }
}
/** the strongest there is, for the length of the bars */
const TOP = { hp: Math.max(...CARDS.map((s) => statsOf(s).hp[1])), hit: Math.max(...CARDS.map((s) => statsOf(s).hit[1])) };
