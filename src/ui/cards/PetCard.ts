// A pet card. Front: the portrait, and on a plate under it the name, what it can
// do, its health and its attack. Back: a sheet of paper with the turning figure,
// what it says, its story, what it learns and when you met it. The frame is a
// small pixel drawing (timber for an ordinary creature, gold leaf for a boss,
// bare slate for one nobody has met). The bottom corner is turned up: there is
// something on the other side.

import './cards.css';
import { MAX_LEVEL, petHealth, petHit, rankOf, SKILL_LEVEL, speciesOf, statsOf } from '../../engine/pets/data';
import type { Pet } from '../../engine/pets/Pets';
import { locale, m, put, putAttr, putRaw, type Msg } from '../../i18n';
import { el, txt } from '../dom';
import { icon } from '../icons';
import { TURN_COLS, TURNS } from './booth';
import type { Pictures } from './pictures';
import { CARDS } from './scenes';
import { GIDDY, SETS, TALES } from './tales';

export const hasCard = (sp: string): boolean => (CARDS as readonly string[]).includes(sp);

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
  plain: { out: '#1a110b', lo: '#4e3622', mid: '#8a623c', hi: '#cda06a', gem: ['#e6d2ff', '#a678e8', '#5c3a98'], well: '#ecdcb8' },
  boss: { out: '#1c1006', lo: '#8a5a1c', mid: '#dca63c', hi: '#ffe9a6', gem: ['#ffc4a8', '#d8432f', '#7c1a18'], well: '#f2e2ba' },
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
  if (back) {
    p(k.well, EDGE - 1, EDGE - 1, W - 2 * EDGE + 2, H - 2 * EDGE + 2);
    if (tier !== 'dark') { // paper: fibres, and a little browner toward the edge
      let q = 7; const r = (): number => { q = (Math.imul(q, 1103515245) + 12345) >>> 0; return (q >>> 8) / 0xffffff; };
      for (let i = 0; i < 520; i++) { x.globalAlpha = 0.1 + r() * 0.14; p(r() < 0.5 ? '#fff9e6' : '#c3a878', EDGE + Math.floor(r() * (W - 2 * EDGE - 4)), EDGE + Math.floor(r() * (H - 2 * EDGE)), 1 + Math.floor(r() * 4), 1); }
      for (let i = 0; i < 5; i++) { x.globalAlpha = 0.16 - i * 0.03; ring('#a67c42', EDGE + i); }
      x.globalAlpha = 1;
    }
  }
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

/** The heart or the crossed blades a number stands on, in a setting of the card's own metal. */
function gem(what: 'hp' | 'hit', tier: Tier): string {
  const key = `${what}${tier}`, had = frames.get(key);
  if (had) return had;
  const N = 27, M = 25, c = document.createElement('canvas'), x = c.getContext('2d')!, k = LOOKS[tier], hp = what === 'hp';
  c.width = N; c.height = M;
  const dot = (col: string, a: number, b: number, w = 1, h = 1): void => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  if (!hp) for (const s of [1, -1]) for (let i = 0; i < 24; i++) { // two swords behind it
    const a = s > 0 ? 1 + i : N - 2 - i, grip = i > 19;
    dot(k.out, a - 1, i, 3, 3); dot(grip ? '#7a4e2c' : tier === 'dark' ? '#6d758b' : '#dfe7ee', a, i + 1, 2, 1); if (!grip) dot(tier === 'dark' ? '#454b5d' : '#8b97a3', a, i + 2);
  }
  const inside = (a: number, b: number): boolean => {
    const u = a - 13;
    if (!hp) return Math.hypot(u, b - 13) < 10.4;
    return Math.hypot(Math.abs(u) - 6, b - 8) < 7 || (b >= 8 && Math.abs(u) <= 12.8 * (1 - ((b - 8) / 16) ** 1.35));
  };
  const deep = (a: number, b: number): number => { for (let d = 1; d < 9; d++) for (const [i, j] of [[d, 0], [-d, 0], [0, d], [0, -d], [d - 1, d - 1], [1 - d, d - 1], [d - 1, 1 - d], [1 - d, 1 - d]]) if (!inside(a + i, b + j)) return d; return 9; };
  const F = tier === 'dark' ? ['#5b6275', '#3b4152', '#2a2f3d'] : hp ? ['#f2786a', '#d2382f', '#8f1f22'] : ['#7fb4dc', '#3d78ac', '#234c78'];
  for (let b = 0; b < M; b++) for (let a = 0; a < N; a++) {
    if (!inside(a, b)) continue;
    const d = deep(a, b), up = a + b < 24;
    dot(d === 1 || d === 3 ? k.out : d === 2 ? (up ? k.hi : a + b < 32 ? k.mid : k.lo) : b < 8 && a < 13 && d < 6 ? F[0] : a + b > 31 ? F[2] : F[1], a, b);
  }
  const url = `url(${c.toDataURL()})`;
  frames.set(key, url);
  return url;
}
/** The corner that is turned up, with a little of the other side showing. */
function curl(tier: Tier): string {
  const key = `curl${tier}`, had = frames.get(key);
  if (had) return had;
  const N = 24, c = document.createElement('canvas'), x = c.getContext('2d')!, k = LOOKS[tier], P = tier === 'dark' ? ['#525a70', '#394052', '#2b303e'] : ['#fff8e2', '#e9d6aa', '#b99a62'];
  c.width = c.height = N;
  for (let b = 0; b < N; b++) for (let a = 0; a < N - b; a++) { // (the fold runs from the bottom left to the top right)
    const f = N - 1 - a - b; // steps from the fold
    x.fillStyle = f === 0 ? k.out : a === 0 || b === 0 ? k.out : f < 3 ? P[2] : f < 6 ? P[0] : a === 1 || b === 1 ? P[2] : tier === 'dark' ? P[0] : P[1];
    x.fillRect(a, b, 1, 1);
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
  private art: HTMLElement;
  private orb!: HTMLCanvasElement;
  private said!: HTMLElement;
  private mark: HTMLElement | null = null;
  private strip: HTMLCanvasElement | null = null;
  private at = -1;
  private t = 0;
  back = false;
  /** how often its back was looked at, and when it was last turned */
  private seen = 0;
  private when: number[] = [];

  /** `mini`: a small one in the album: only its front, and the picture when load() is called. */
  constructor(parent: HTMLElement, readonly c: Shown, private pics: Pictures, name: Msg | string, private mini = false) {
    const s = speciesOf(c.sp), pet = c.pet, form = pet?.form ?? 0, dark = !pet, tier: Tier = dark ? 'dark' : s.boss ? 'boss' : 'plain', tale = TALES[c.sp], lvl = pet?.lvl ?? 1, st = statsOf(c.sp);
    this.el = el('div', `pcard ${tier}${c.rare ? ' rare' : ''}${mini ? ' mini' : ''}`, parent);
    this.turner = el('div', 'pc-turn', this.el);
    // --- front
    const front = el('div', 'pc-face front', this.turner), art = this.art = el('div', 'pc-art', front);
    if (!mini) this.load();
    el('div', 'pc-shade', art);
    const sheen = el('div', 'pc-sheen', art); sheen.setAttribute('aria-hidden', 'true');
    if (c.rare) { el('div', 'pc-foil', art); for (let i = 0; i < 6; i++) el('i', `pc-glint g${i}`, art); }
    const set = SETS.find((q) => q.has.includes(c.sp)), no = el('div', 'pc-no', front), rank = s.boss ? 3 : rankOf(c.sp);
    if (set) { txt('span', '', no, set.name); put(el('span', '', no), '{n} / {max}', { n: set.has.indexOf(c.sp) + 1, max: set.has.length }); }
    const plate = el('div', 'pc-plate', front), under = el('div', 'pc-under', plate);
    under.appendChild(stones(rank));
    txt('span', 'pc-rarity', under, c.rare ? 'Rare colour' : RARITY[rank]);
    const head = el('div', 'pc-head', plate);
    if (dark) txt('span', 'pc-name', head, 'Unknown'); else if (typeof name === 'string') putRaw(el('span', 'pc-name', head), name); else put(el('span', 'pc-name', head), name);
    if (pet) put(el('span', 'pc-lvl', head), 'Lv {n}', { n: pet.lvl }); else txt('span', 'pc-lvl', head, 'Not caught yet');
    // (what it can do now: its form's gift, or what it learnt, or how it fights)
    txt('div', 'pc-can', plate, dark ? 'Turn the card over: there is a hint on the back.' : s.forms.length > 1 ? s.forms[form].does : s.skill && lvl >= SKILL_LEVEL ? s.skill : s.forms[0].does);
    el('div', 'pc-frame', front).style.backgroundImage = frame(tier, false);
    const gems = el('div', 'pc-gems', front);
    const stone = (what: 'hp' | 'hit', title: string, n: number): void => { const g = el('div', `pc-gem ${what}`, gems); g.style.backgroundImage = gem(what, tier); putAttr(g, 'title', title); el('b', '', g, dark ? '?' : String(n)); };
    stone('hp', 'Health', petHealth(c.sp, lvl)); stone('hit', 'Attack', petHit(c.sp, lvl));
    el('div', 'pc-curl', front).style.backgroundImage = curl(tier);
    if (mini) return;
    // --- back
    const back = el('div', 'pc-face back', this.turner);
    el('div', 'pc-frame', back).style.backgroundImage = frame(tier, true);
    const body = el('div', 'pc-body', back), top = el('div', 'pc-top', body);
    this.orb = el('canvas', 'pc-orb', top); this.orb.width = this.orb.height = 176;
    const side = el('div', 'pc-side', top);
    this.said = el('div', 'pc-say', side);
    pics.ask('orb', c.sp, form, dark, (p) => { this.strip = p; this.at = -1; this.orb.classList.add('in'); }, false, c.rare);
    if (dark) { // only a hint
      put(this.said, '...');
      const hint = el('div', 'pc-hint', body); hint.appendChild(icon('search')); txt('span', '', hint, tale.clue);
      return;
    }
    this.speak();
    const nums = el('div', 'pc-nums', side);
    const num = (ico: string, title: string, now: number, end: number): void => { const r = el('div', 'pc-num', nums); r.appendChild(icon(ico)); putAttr(r, 'title', title); el('b', '', r, String(now)); if (now < end) put(el('span', '', r), 'up to {n}', { n: end }); };
    num('heart', 'Health', petHealth(c.sp, lvl), st.hp[1]); num('attack', 'Attack', petHit(c.sp, lvl), st.hit[1]);
    txt('div', 'pc-tale', body, tale.tale);
    const list = el('div', 'pc-list', body);
    const line = (at: number, does: string, shards = 0): void => {
      const r = el('div', `pc-line${lvl >= at && !(shards && form < s.forms.length - 1) ? ' have' : ''}`, list);
      put(el('span', 'pc-line-at', r), 'Level {n}', { n: at }); txt('span', 'pc-line-does', r, does);
    };
    if (s.forms.length > 1) s.forms.forEach((f) => line(f.level, f.does, f.shards));
    else { line(1, s.forms[0].does); if (s.skill) line(SKILL_LEVEL, s.skill); }
    const foot = el('div', 'pc-foot', body), met = pet.met;
    if (met?.p !== tale.place) put(el('span', '', foot), 'Home: {place}', { place: m(tale.place) });
    if (!met?.p) { /* (from before that was written down) */ } else if (met.d > 0) put(el('span', '', foot), 'Caught on day {n}, {place}', { n: met.d, place: m(met.p) }); else put(el('span', '', foot), 'Caught in {place}', { place: m(met.p) });
    this.mark = el('div', 'pc-mark', foot); this.mark.style.backgroundImage = postmark(); txt('b', '', this.mark, 'Kept##stamp');
  }

  private asked = false;
  /** Ask for its portrait. */
  load(): void {
    if (this.asked) return;
    this.asked = true;
    if (this.mini) this.fit();
    const { sp, pet, rare } = this.c;
    this.pics.ask(this.mini ? 'mini' : 'face', sp, pet?.form ?? 0, !pet, (p) => { const old = this.art.querySelector('.pc-pic'), a = this.copy(p, 'pc-pic'); if (old) a.style.animation = 'none'; this.art.prepend(a); old?.remove(); }, true, rare);
  }

  /** What it says this time. (A few of them have more than one thing to say.) */
  private speak(): void {
    const { sp, pet } = this.c, x = TALES[sp], n = this.seen, giddy = this.when.length > 5;
    if (!pet) return;
    this.said.classList.toggle('giddy', giddy);
    if (this.mark) this.mark.style.visibility = ''; // (the fox had it)
    if (sp === 'cog_owl' && n % 3 === 2) put(this.said, x.spin!, { time: new Date().toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) });
    else if (sp === 'ash_fox' && n % 3 === 2) { put(this.said, x.spin!); if (this.mark) this.mark.style.visibility = 'hidden'; }
    else if (sp === 'gloomlure' && n > 1) { put(this.said, x.spin!); this.orb.style.transform = `scale(${Math.min(1.55, 1 + n * 0.07)})`; }
    else if (giddy) put(this.said, sp === 'cog_owl' || sp === 'ash_fox' ? GIDDY : x.spin ?? GIDDY);
    else put(this.said, pet.lvl >= MAX_LEVEL && n % 2 ? x.grown : x.say);
  }

  /** (one picture may show on several cards at once: each has its own copy) */
  private copy(p: HTMLCanvasElement, cls: string): HTMLCanvasElement {
    const a = document.createElement('canvas'); a.className = cls; a.width = p.width; a.height = p.height;
    a.getContext('2d')!.drawImage(p, 0, 0);
    return a;
  }
  /** Once it is on the page: the text on the back as large as there is room for. */
  fit(): void {
    const l = this.el.querySelector('.pc-list'), k = this.el.classList, name = this.el.querySelector<HTMLElement>('.pc-name')!, can = this.el.querySelector('.pc-can')!;
    k.remove('roomy', 'tight', 'tighter', 'long');
    name.style.fontSize = '';
    if (name.clientWidth && name.scrollWidth > name.clientWidth) name.style.fontSize = `${(this.mini ? 2.35 : 1.85) * Math.max(0.5, name.clientWidth / name.scrollWidth * 0.98)}em`;
    if (can.clientHeight && can.scrollHeight > can.clientHeight + 1) k.add('long');
    if (!l) return;
    const over = (): boolean => l.scrollHeight > l.clientHeight + 1;
    if (!l.clientHeight && !l.scrollHeight) return;
    k.add('roomy'); if (!over()) return;
    k.remove('roomy');
    for (const c of ['tight', 'tighter']) if (over()) k.add(c);
  }
  /** Turn it over. */
  turn(back = !this.back): void {
    if (back === this.back) return;
    this.back = back;
    const now = performance.now();
    this.when = [...this.when.filter((t) => now - t < 5000), now];
    if (back) { this.seen++; this.speak(); this.fit(); }
    this.turner.classList.toggle('over', back);
  }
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
