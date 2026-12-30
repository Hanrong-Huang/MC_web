// The album: the cards you have, and the dark ones still to find. Opened from
// the pet page. Touch a card to take it out, once more to turn it over.

import './cards.css';
import type { AudioEngine } from '../../engine/Audio';
import type { Pet, Pets } from '../../engine/pets/Pets';
import { put, putAttr } from '../../i18n';
import { closeKey, el, txt } from '../dom';
import { PetCard, type Shown } from './PetCard';
import type { Pictures } from './pictures';
import { CARDS } from './scenes';

/** The one a species' card stands for: the furthest grown. */
export const bestOf = (list: Pet[], sp: string): Pet | null => list.filter((p) => p.sp === sp).sort((a, b) => b.form - a.form || b.lvl - a.lvl)[0] ?? null;

export class Album {
  private el: HTMLElement | null = null;
  private cards: PetCard[] = [];
  private big: PetCard | null = null;
  private bigEl: HTMLElement | null = null;
  constructor(private h: { root: HTMLElement; audio: AudioEngine; pets: Pets; pics: Pictures }) {}

  get open(): boolean { return this.el !== null; }

  show(at?: string): void {
    if (this.el) return;
    const { root, audio, pets, pics } = this.h;
    this.el = el('div', 'overlay', root); this.el.id = 'pet-album';
    const panel = el('div', 'mc-panel', this.el); panel.setAttribute('role', 'dialog'); putAttr(panel, 'aria-label', 'Card album');
    const head = el('div', 'ctr-header', panel);
    txt('h2', 'panel-title', head, 'Card album');
    put(el('span', 'adv-count', head), '{n} of {max} collected', { n: CARDS.filter((s) => bestOf(pets.list, s)).length, max: CARDS.length });
    closeKey(head, () => { audio.play('click'); this.close(); });
    const row = el('div', 'album-row', panel);
    for (const sp of CARDS) {
      const c: Shown = { sp, pet: bestOf(pets.list, sp) }, b = el('button', 'album-slot', row); b.type = 'button';
      const card = new PetCard(b, c, pics, c.pet ? pets.nameOf(c.pet) : '');
      this.cards.push(card);
      b.onclick = () => this.take(c);
      if (at === sp) this.take(c);
    }
    audio.ui('open');
    window.addEventListener('keydown', this.onKey, true);
  }

  /** Hold one up to look at it. */
  private take(c: Shown): void {
    if (this.bigEl || !this.el) return;
    const { audio, pets, pics } = this.h;
    audio.ui('tab');
    const over = this.bigEl = el('div', 'album-big', this.el);
    const b = el('button', 'album-hold', over); b.type = 'button';
    putAttr(b, 'aria-label', 'Turn the card over');
    this.big = new PetCard(b, c, pics, c.pet ? pets.nameOf(c.pet) : '');
    this.big.fit();
    const hint = txt('div', 'album-hint', over, 'Press the card to turn it over');
    b.onclick = (e) => { e.stopPropagation(); audio.play('click'); hint.classList.add('gone'); this.big?.turn(); };
    over.onclick = () => this.putBack();
    b.focus({ preventScroll: true });
  }
  private putBack(): void { this.bigEl?.remove(); this.bigEl = null; this.big = null; this.h.audio.ui('close'); }

  private onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (this.bigEl) this.putBack(); else this.close();
  };
  close(): void {
    if (!this.el) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.el.remove(); this.el = null; this.cards = []; this.big = null; this.bigEl = null;
    this.h.audio.ui('close');
  }
  frame(dt: number): void { this.big?.frame(dt); }
}
