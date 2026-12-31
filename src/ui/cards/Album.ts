// The album: the cards you have, and the dark ones still to find. Opened from
// the pet page. One page for each part of the world. Touch a card to take it out,
// once more to turn it over; the arrows go on to the next.

import './cards.css';
import type { AudioEngine } from '../../engine/Audio';
import type { Pet, Pets } from '../../engine/pets/Pets';
import { put, putAttr } from '../../i18n';
import { closeKey, el, txt } from '../dom';
import { PetCard, type Shown } from './PetCard';
import type { Pictures } from './pictures';
import { CARDS } from './scenes';
import { SETS } from './tales';

/** The one a species' card stands for: the furthest grown. */
export const bestOf = (list: Pet[], sp: string): Pet | null => list.filter((p) => p.sp === sp).sort((a, b) => b.form - a.form || b.lvl - a.lvl)[0] ?? null;

export class Album {
  private el: HTMLElement | null = null;
  private row!: HTMLElement;
  private tabs: HTMLButtonElement[] = [];
  private page = 0;
  private eye: IntersectionObserver | null = null;
  private big: PetCard | null = null;
  private bigEl: HTMLElement | null = null;
  private at = '';
  constructor(private h: { root: HTMLElement; audio: AudioEngine; pets: Pets; pics: Pictures }) {}

  get open(): boolean { return this.el !== null; }

  show(at?: string): void {
    if (this.el) return;
    const { root, audio, pets } = this.h, has = (s: string): boolean => !!bestOf(pets.list, s);
    this.el = el('div', 'overlay', root); this.el.id = 'pet-album';
    const panel = el('div', 'mc-panel', this.el); panel.setAttribute('role', 'dialog'); putAttr(panel, 'aria-label', 'Card album');
    const head = el('div', 'ctr-header', panel);
    txt('h2', 'panel-title', head, 'Card album');
    put(el('span', 'adv-count', head), '{n} / {max}', { n: CARDS.filter(has).length, max: CARDS.length });
    closeKey(head, () => { audio.play('click'); this.close(); });
    const bar = el('div', 'album-tabs', panel); bar.setAttribute('role', 'tablist');
    this.tabs = SETS.map((s, i) => {
      const n = s.has.filter(has).length, b = el('button', `album-tab${n === s.has.length ? ' full' : ''}`, bar); b.type = 'button'; b.setAttribute('role', 'tab');
      txt('span', '', b, s.name); put(el('small', '', b), '{n} / {max}', { n, max: s.has.length });
      b.onclick = () => { if (i !== this.page) { audio.ui('tab'); this.turnTo(i); } };
      return b;
    });
    this.row = el('div', 'album-row', panel);
    const mine = SETS.findIndex((s) => at ? s.has.includes(at) : s.has.some(has));
    this.turnTo(Math.max(0, mine));
    if (at) this.take(at);
    audio.ui('open');
    window.addEventListener('keydown', this.onKey, true);
  }

  private shown(sp: string): Shown { return { sp, pet: bestOf(this.h.pets.list, sp) }; }
  private card(parent: HTMLElement, sp: string, mini: boolean): PetCard { const c = this.shown(sp); return new PetCard(parent, c, this.h.pics, c.pet ? this.h.pets.nameOf(c.pet) : '', mini); }

  /** Another page of the album. Pictures are only made for the cards in view. */
  private turnTo(page: number): void {
    this.page = page;
    this.tabs.forEach((b, i) => { b.classList.toggle('on', i === page); b.setAttribute('aria-selected', String(i === page)); });
    this.eye?.disconnect(); this.h.pics.drop('mini');
    this.row.textContent = ''; this.row.scrollTop = 0;
    const of = new Map<Element, PetCard>();
    this.eye = new IntersectionObserver((list) => { for (const x of list.filter((q) => q.isIntersecting).reverse()) { of.get(x.target)?.load(); this.eye?.unobserve(x.target); } }, { root: this.row, rootMargin: '120px 0px' });
    for (const sp of SETS[page].has) {
      const b = el('button', 'album-slot', this.row); b.type = 'button'; b.dataset.sp = sp;
      of.set(b, this.card(b, sp, true));
      b.onclick = () => this.take(sp);
      this.eye.observe(b);
    }
  }

  /** Hold one up to look at it. */
  private take(sp: string): void {
    if (this.bigEl || !this.el) return;
    const { audio } = this.h;
    audio.ui('tab');
    const over = this.bigEl = el('div', 'album-big', this.el);
    const step = (by: number, cls: string, label: 'Previous card' | 'Next card'): void => { const b = el('button', `album-step ${cls}`, over); b.type = 'button'; putAttr(b, 'aria-label', label); b.onclick = (e) => { e.stopPropagation(); this.go(by); }; };
    step(-1, 'prev', 'Previous card');
    const b = el('button', 'album-hold', over); b.type = 'button';
    putAttr(b, 'aria-label', 'Turn the card over');
    step(1, 'next', 'Next card');
    const hint = txt('div', 'album-hint', over, 'Press the card to turn it over');
    b.onclick = (e) => { e.stopPropagation(); audio.play('click'); hint.classList.add('gone'); b.classList.add('known'); this.big?.turn(); };
    over.onclick = () => this.putBack();
    this.hold(sp);
    b.focus({ preventScroll: true });
  }
  private hold(sp: string): void {
    const b = this.bigEl!.querySelector<HTMLElement>('.album-hold')!;
    b.textContent = ''; this.at = sp;
    this.h.pics.drop('orb');
    this.big = this.card(b, sp, false);
    this.big.fit();
  }
  /** On to the next card, over the end of a page to the next page. */
  private go(by: number): void {
    const sp = CARDS[(CARDS.indexOf(this.at) + by + CARDS.length) % CARDS.length], page = SETS.findIndex((s) => s.has.includes(sp));
    this.h.audio.ui('tab');
    if (page !== this.page) this.turnTo(page);
    this.hold(sp);
    this.row.querySelector(`[data-sp="${sp}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  private putBack(): void {
    this.bigEl?.remove(); this.bigEl = null; this.big = null; this.h.audio.ui('close');
    this.row.querySelector<HTMLElement>(`[data-sp="${this.at}"]`)?.focus({ preventScroll: true });
  }

  private onKey = (e: KeyboardEvent): void => {
    const by = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
    if (e.code !== 'Escape' && !(by && this.bigEl)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (by) this.go(by); else if (this.bigEl) this.putBack(); else this.close();
  };
  close(): void {
    if (!this.el) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.eye?.disconnect(); this.eye = null; this.h.pics.drop('mini'); this.h.pics.drop('orb');
    this.el.remove(); this.el = null; this.tabs = []; this.big = null; this.bigEl = null;
    this.h.audio.ui('close');
  }
  frame(dt: number): void { this.big?.frame(dt); }
}
