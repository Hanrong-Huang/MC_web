// A pet's card, made to be collected like stamps. The front is a stamp of the pet
// at home over its name, how rare it is, its numbers and what it can do; the back
// is its orb with the pet inside like a figurine, and when and where it was
// caught, postmarked. A click, a tap or Enter turns it over.

import './petcard.css';
import type { AudioEngine } from '../engine/Audio';
import { def } from '../engine/Blocks';
import { FIGHTS, SKILL_LEVEL, petHealth, petHit, rankOf, speciesOf } from '../engine/pets/data';
import { RIFT_ORB } from '../engine/pets/items';
import { m, put, putAttr, type Msg } from '../i18n';
import { el, txt } from './dom';
import { icon } from './icons';
import { placeOf } from './petPlaces';
import type { PetPortraits } from './petPortrait';
import { frame } from './theme';

export interface CardPet {
  /** species, form and level, as the pet page has them */
  sp: string; form: number; lvl: number; v?: number;
  name?: string;
  /** shown in a rare colour (only a look so far: no pet has one) */
  rare?: boolean;
  /** where and when it was caught, as far as anyone wrote it down */
  day?: number; place?: string | Msg; orb?: number;
}

/** 0 common, 1 uncommon, 2 rare, 3 a boss's young */
export type Rarity = 0 | 1 | 2 | 3;
const RARITY = [m('Common'), m('Uncommon'), m('Rare'), m('Boss##pet')];
export const rarityOf = (sp: string): Rarity => (speciesOf(sp).boss ? 3 : rankOf(sp));

/** What it can do, two lines at most: what it does now, then what it learns next. */
export function abilities(p: CardPet): { does: string; at: number }[] {
  const s = speciesOf(p.sp);
  if (s.forms.length > 1) {
    const now = s.forms[p.form], next = s.forms[p.form + 1], before = s.forms[p.form - 1];
    return next ? [{ does: now.does, at: 0 }, { does: next.does, at: next.level }] : [{ does: now.does, at: 0 }, { does: before.does, at: 0 }];
  }
  if (s.skill && p.lvl >= SKILL_LEVEL) return [{ does: s.skill, at: 0 }, { does: FIGHTS, at: 0 }];
  return [{ does: FIGHTS, at: 0 }, ...(s.skill ? [{ does: s.skill, at: SKILL_LEVEL }] : [])];
}

/** pixels of a picture: twice what the largest card shows */
export const PIC_W = 480, PIC_H = 372;

const Z = 4;
type Ctx = CanvasRenderingContext2D;
const canvas = (w: number, h: number): [HTMLCanvasElement, Ctx] => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
};

/** Stamp paper: a perforated edge, a 12 x 12 nine-slice whose sides repeat. */
function perforated(paper: string, shade: string): string {
  const N = 12, [c, x] = canvas(N * Z, N * Z);
  const px = (col: string, a: number, b: number, w: number, h: number): void => { x.fillStyle = col; x.fillRect(a * Z, b * Z, w * Z, h * Z); };
  px(paper, 0, 0, N, N);
  px(shade, 1, N - 2, N - 2, 1); px(shade, N - 2, 1, 1, N - 2);
  for (let i = 1; i < N; i += 4) for (const [a, b, w, h] of [[i, 0, 2, 1], [i, N - 1, 2, 1], [0, i, 1, 2], [N - 1, i, 1, 2]]) x.clearRect(a * Z, b * Z, w * Z, h * Z);
  return `url(${c.toDataURL()})`;
}

/** Stairs of pale colour, laid over a rare one's picture and drawn across it. */
function foil(): string {
  const N = 40, [c, x] = canvas(N, N);
  const cols: [number, string][] = [[0, '#8ff0ff'], [2, '#ffffff'], [5, '#ffb0ec'], [7, '#ffe9a0'], [20, '#a8c8ff'], [22, '#ffffff'], [23, '#b8ffd8']];
  for (let y = 0; y < N; y += 2) for (const [o, col] of cols) { x.fillStyle = col; for (const a of [0, N]) x.fillRect((o + y) % N - a, y, o === 2 ? 3 : 2, 2); }
  return `url(${c.toDataURL()})`;
}

/** A four-pointed glint. */
function glint(): string {
  const [c, x] = canvas(7, 7);
  x.fillStyle = '#ffffff';
  for (const [a, b, w, h] of [[3, 0, 1, 7], [0, 3, 7, 1], [2, 2, 3, 3]]) x.fillRect(a, b, w, h);
  return `url(${c.toDataURL()})`;
}

/** A round postmark: a broken double ring with room for two short lines. */
function postmark(): string {
  const N = 34, [c, x] = canvas(N, N), r = (N - 1) / 2;
  x.fillStyle = '#a83a30';
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
    const d = Math.hypot(a - r, b - r), worn = (a * 13 + b * 7 + a * b) % 11 === 0;
    if (!worn && ((d <= 16.6 && d > 14.4) || (d <= 13 && d > 12))) x.fillRect(a, b, 1, 1);
  }
  return `url(${c.toDataURL()})`;
}

let done = false;
function installCardArt(): void {
  if (done) return;
  done = true;
  const set = (k: string, v: string): void => document.documentElement.style.setProperty(k, v);
  const ink = '#140f0c';
  set('--pc-frame', frame({ o: ink, f: '#33281f', l: '#8b745d', d: '#1f1712', inner: '#46382b' }));
  set('--pc-frame-boss', frame({ o: ink, f: '#3b2716', l: '#ffd873', d: '#a8681e', inner: '#d1952a' }));
  set('--pc-frame-rare', frame({ o: ink, f: '#262c4a', l: '#dff6ff', d: '#5a6fc0', inner: '#8fb4f0' }));
  set('--pc-stamp', perforated('#f4ead4', '#d9c8a4'));
  set('--pc-stamp-boss', perforated('#ffdf8c', '#d9a540'));
  set('--pc-stamp-rare', perforated('#e6f3ff', '#a9bfe6'));
  set('--pc-paper', frame({ o: ink, f: '#f4ead4', l: '#fffaf0', d: '#cdb98f' }));
  set('--pc-foil', foil()); set('--pc-glint', glint()); set('--pc-mark', postmark());
}

/** One to four little stones, by how rare it is. */
function stones(n: Rarity): HTMLCanvasElement {
  const [c, x] = canvas(4 * 8 - 1, 7), on = [['#cdbfa6', '#8d7e68'], ['#a2d873', '#5f9e3c'], ['#8fd0ef', '#4d94c4'], ['#ffd873', '#e09a2b']][n];
  for (let i = 0; i < 4; i++) for (let b = 0; b < 7; b++) {
    const w = 3 - Math.abs(b - 3), lit = i <= n;
    x.fillStyle = lit ? on[0] : '#1c1511'; x.fillRect(i * 8 + 3 - w, b, w * 2 + 1, 1);
    if (lit) { x.fillStyle = on[1]; x.fillRect(i * 8 + 3, b, w + 1, 1); }
    if (lit && b === 2) { x.fillStyle = '#ffffff'; x.fillRect(i * 8 + 2, b, 1, 1); }
  }
  c.className = 'pix pc-stones';
  c.setAttribute('aria-hidden', 'true');
  return c;
}

export class PetCard {
  readonly el: HTMLElement;
  /** the back is up */
  turned = false;
  /** both pictures are on it */
  readonly drawn: Promise<void>;

  constructor(parent: HTMLElement, readonly pet: CardPet, art: PetPortraits, private audio?: AudioEngine) {
    installCardArt();
    const p = pet, rank = rarityOf(p.sp);
    this.el = el('div', `pet-card${rank === 3 ? ' boss' : ''}${p.rare ? ' rare' : ''}`, parent);
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'button');
    const turn = el('div', 'pc-turn', this.el);
    const home = this.front(el('div', 'pc-face pc-front', turn), rank), orb = this.back(el('div', 'pc-face pc-back', turn));
    this.say();
    this.el.addEventListener('click', () => this.turn());
    this.el.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return;
      e.preventDefault(); e.stopPropagation(); // (Enter opens the chat otherwise)
      if (!e.repeat) this.turn();
    });
    this.drawn = art.draw(home, p, 'home').then(() => art.draw(orb, p, 'orb')).then(() => { this.el.classList.add('drawn'); })
      .catch((err) => { console.warn('pet card', err); }); // (the card can be read without its pictures)
  }

  turn(over = !this.turned): void {
    if (over === this.turned) return;
    this.turned = over;
    this.el.classList.toggle('over', over);
    this.audio?.play('click');
    this.say();
  }

  private say(): void {
    const name = this.pet.name ?? m(speciesOf(this.pet.sp).forms[this.pet.form].name);
    putAttr(this.el, 'aria-label', this.turned ? '{mob}, back of the card' : '{mob}, front of the card', { mob: name });
    const faces = this.el.querySelectorAll('.pc-face');
    faces[0].setAttribute('aria-hidden', String(this.turned)); faces[1].setAttribute('aria-hidden', String(!this.turned));
  }

  private name(parent: HTMLElement): void {
    const p = this.pet, head = el('div', 'pc-head', parent);
    const n = put(el('span', 'pc-name', head), m('{mob}', { mob: p.name ?? m(speciesOf(p.sp).forms[p.form].name) }));
    // (a letter is half as wide as a Chinese character)
    if ([...n.textContent!].reduce((w, c) => w + (c > '\u2e80' ? 2 : 1.25), 0) > 15) n.classList.add('long');
    put(el('span', 'pc-lvl', head), 'Level {n}', { n: p.lvl });
  }

  /** A stamp: the picture, and under it its set and its number there. */
  private stamp(parent: HTMLElement): HTMLCanvasElement {
    const at = placeOf(this.pet.sp), s = el('div', 'pc-stamp', parent), pic = el('div', 'pc-pic', s), c = el('canvas', '', pic);
    c.width = PIC_W; c.height = PIC_H;
    if (this.pet.rare) { el('div', 'pc-foil', pic); for (let i = 0; i < 5; i++) el('i', `pc-glint g${i}`, pic); }
    const foot = el('div', 'pc-foot', s);
    put(el('span', '', foot), at.set.name);
    put(el('span', 'pc-no', foot), '{n} / {max}', { n: at.n, max: at.set.has.length });
    return c;
  }

  private front(f: HTMLElement, rank: Rarity): HTMLCanvasElement {
    const p = this.pet, at = placeOf(p.sp);
    const pic = this.stamp(f);
    const col = el('div', 'pc-col', f);
    this.name(col);
    const row = el('div', 'pc-rank', col);
    row.appendChild(stones(rank));
    txt('span', 'pc-rarity', row, p.rare ? 'Rare colour' : RARITY[rank]);
    if (at.name.t !== at.set.name.t) txt('span', 'pc-place', row, at.name);
    const nums = el('div', 'pc-nums', col);
    const num = (sign: string, name: Msg, n: number): void => {
      const b = el('div', 'pc-num', nums);
      b.appendChild(icon(sign));
      txt('span', 'pc-num-name', b, name);
      put(el('span', 'pc-num-val', b), '{n}', { n });
    };
    num('heart', m('Health'), petHealth(p.lvl));
    num('attack', m('Attack'), petHit(p.lvl));
    const does = el('div', 'pc-does', col);
    for (const a of abilities(p)) {
      const r = el('div', `pc-do${a.at ? ' later' : ''}`, does);
      r.appendChild(icon(a.at ? 'lock' : 'paw'));
      put(el('span', '', r), a.at ? m('At level {n}: {does}', { n: a.at, does: m(a.does) }) : m(a.does));
    }
    return pic;
  }

  private back(f: HTMLElement): HTMLCanvasElement {
    const p = this.pet, pic = this.stamp(f), col = el('div', 'pc-col', f);
    this.name(col);
    const paper = el('div', 'pc-paper', col);
    txt('div', 'pc-rec-title', paper, 'Catch record');
    const list = el('div', 'pc-record', paper);
    const line = (name: Msg, value: string | Msg): void => { txt('span', 'pc-rec-name', list, name); put(el('span', 'pc-rec-val', list), value); };
    line(m('Caught on'), p.day !== undefined ? m('Day {n}', { n: p.day }) : m('Not written down'));
    line(m('Caught in'), p.place ?? placeOf(p.sp).name);
    line(m('Held by'), def(p.orb ?? RIFT_ORB).label);
    const mark = el('div', 'pc-mark', paper);
    mark.setAttribute('aria-hidden', 'true');
    txt('b', '', mark, 'Kept##stamp');
    if (p.day !== undefined) put(el('span', '', mark), '{n}', { n: p.day });
    return pic;
  }
}
