// What the orb brought home. A species with a card of its own: the card spins out
// of the light, shows its face, and flies into its place in the album. Any
// other: a strip with its picture and name, whether it is a new one, and where it
// is now. It is seen with the HUD hidden too. The tip key (or a tap on the card)
// lets the creature out there and then.

import './petpage.css';
import type { Atlas } from '../engine/Textures';
import { bindingFor, keyMsg } from '../engine/Keybinds';
import { petHealth, petHit, SKILL_LEVEL } from '../engine/pets/data';
import type { Pet, Pets } from '../engine/pets/Pets';
import { m, put, type Msg } from '../i18n';
import { el } from './dom';
import { touchUI } from './TouchControls';
import { reducedMotion } from '../engine/ease';
import type { AudioEngine } from '../engine/Audio';
import { bestOf } from './cards/Album';
import { hasCard, PetCard } from './cards/PetCard';
import type { Pictures } from './cards/pictures';
import { SETS } from './cards/tales';

export interface Caught { pet: Pet; /** first of its kind */ fresh: boolean; boss: boolean }
const STAY = 12;
/** seconds: the card turns to face you, stays, flies, and the album stays open after it */
const TURN = 1.05, LOOK = 6, FLY = 0.62, AFTER = 1.5;

export class CatchCard {
  private box: HTMLElement | null = null;
  private left = 0;
  private now: Caught | null = null;
  private queue: Caught[] = [];
  /** the card on its way, and the album it goes to */
  private card: PetCard | null = null;
  private stage: '' | 'in' | 'look' | 'fly' | 'put' = '';
  private book: HTMLElement | null = null;
  constructor(private root: HTMLElement, private atlas: Atlas, private pets: Pets, private toast: (t: Msg) => void, private pics: Pictures, private audio: AudioEngine) {}

  get up(): boolean { return this.box !== null; }
  get waiting(): boolean { return this.soon !== null; }

  show(c: Caught): void {
    if (this.box || this.soon) { this.queue.push(c); return; }
    if (!hasCard(c.pet.sp)) { this.open(c); return; }
    this.wait(c);
  }
  /** Its picture has been in the making since the orb closed: the card comes with it, or without after a moment. */
  private soon: { c: Caught; t: number } | null = null;
  private wait(c: Caught): void {
    const w = this.soon = { c, t: 1.6 };
    this.pics.ask('face', c.pet.sp, c.pet.form, false, () => { w.t = 0; }, true);
  }

  private open(c: Caught): void {
    this.now = c; this.left = STAY;
    if (hasCard(c.pet.sp)) { this.deal(c); return; }
    const box = this.box = el('div', `catch-card mc-panel${c.boss ? ' boss' : ''}`, this.root);
    box.setAttribute('role', 'status');
    const pic = document.createElement('canvas'); pic.width = pic.height = 16; pic.className = 'pix catch-pic';
    const s = this.atlas.sprite(this.pets.icon(c.pet)), x = pic.getContext('2d');
    if (s && x) { x.imageSmoothingEnabled = false; x.drawImage(s, 0, 0, 16, 16, 0, 0, 16, 16); }
    el('div', 'catch-frame', box).appendChild(pic);
    const col = el('div', 'catch-col', box);
    const head = el('div', 'catch-head', col);
    put(el('span', '', head), m('Caught!'));
    if (c.fresh) put(el('span', 'catch-new', head), m('New'));
    put(el('div', 'catch-name', col), this.pets.nameOf(c.pet));
    // (the numbers it fights with, and what it can do now or first learns)
    const p = c.pet, sp = this.pets.species(p), many = sp.forms.length > 1;
    put(el('div', 'catch-nums', col), m('Health {hp}   Attack {hit}   Level {n}', { hp: petHealth(p.sp, p.lvl), hit: petHit(p.sp, p.lvl), n: p.lvl }));
    put(el('div', 'catch-does', col), many ? m(sp.forms[p.form].does) : m(sp.skill && p.lvl >= SKILL_LEVEL ? sp.skill : sp.forms[0].does));
    if (!many && sp.skill && p.lvl < SKILL_LEVEL) put(el('div', 'catch-does next', col), m('At level {n}: {does}', { n: SKILL_LEVEL, does: m(sp.skill) }));
    const touch = touchUI(), key = bindingFor('tip'), no = this.pets.refuse(c.pet);
    put(el('div', 'catch-where', col), m('It is on your pet page now (open the bag, press the paw).'));
    if (!no && (touch || key)) put(el('div', 'catch-do', col), touch ? m('Tap here to call it out') : m('{key}: call it out now', { key: keyMsg(key) }));
    else if (no) put(el('div', 'catch-do off', col), no);
    if (touch) box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.callOut(); });
  }

  // --- a card of its own ------------------------------------------------------------------

  private deal(c: Caught): void {
    const box = this.box = el('div', `card-deal${c.boss ? ' boss' : ''}`, this.root), touch = touchUI(), key = bindingFor('tip'), no = this.pets.refuse(c.pet);
    box.setAttribute('role', 'status');
    const head = el('div', 'deal-head', box);
    put(el('span', '', head), m('Caught!'));
    if (c.fresh) put(el('span', 'catch-new', head), m('New'));
    const hold = el('div', 'deal-hold', box);
    el('div', 'deal-light', hold);
    this.card = new PetCard(hold, { sp: c.pet.sp, pet: c.pet }, this.pics, this.pets.nameOf(c.pet));
    this.card.fit();
    for (let i = 0; i < 14; i++) { const s = el('i', 'deal-spark', hold), a = i / 14 * Math.PI * 2; s.style.setProperty('--x', `${Math.cos(a) * (70 + i * 37 % 50)}%`); s.style.setProperty('--y', `${Math.sin(a) * (58 + i * 23 % 34)}%`); s.style.animationDelay = `${0.62 + i % 4 * 0.04}s`; }
    if (!no && (touch || key)) put(el('div', 'deal-do', box), touch ? m('Tap here to call it out') : m('{key}: call it out now', { key: keyMsg(key) }));
    else if (no) put(el('div', 'deal-do off', box), no);
    if (touch) box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.callOut(); });
    this.stage = 'in'; this.left = reducedMotion() ? 0.1 : TURN;
  }

  /** The album slides in, open at the page with the card's place on it. */
  private bring(c: Caught): void {
    const book = this.book = el('div', 'deal-book', this.root), page = el('div', 'book-page', book);
    // (five places: its own and those beside it)
    const set = SETS.find((s) => s.has.includes(c.pet.sp))!.has, from = Math.max(0, Math.min(set.length - 5, set.indexOf(c.pet.sp) - 2));
    for (const sp of set.slice(from, from + 5)) {
      const mine = sp === c.pet.sp, have = !!bestOf(this.pets.list.filter((p) => p !== c.pet), sp), s = el('div', `book-slot${have ? ' have' : ''}${mine ? ' mine' : ''}`, page);
      if (have || mine) this.pics.ask('mini', sp, bestOf(this.pets.list, sp)?.form ?? 0, false, (p) => { const a = document.createElement('canvas'); a.width = 100; a.height = 140; a.getContext('2d')!.drawImage(p, 0, 0, 100, 140); s.appendChild(a); });
      if (mine) put(el('b', 'book-stamp', s), m(c.fresh ? 'New' : 'Caught##stamp'));
    }
  }

  private step(dt: number): void {
    const c = this.now!, box = this.box!;
    this.card?.frame(dt);
    if ((this.left -= dt) > 0) return;
    if (this.stage === 'in') { this.stage = 'look'; this.left = LOOK; box.classList.add('up'); }
    else if (this.stage === 'look') {
      this.stage = 'fly'; this.left = FLY + 0.3;
      this.bring(c);
      box.classList.add('leaving');
      // from where it is to its place in the album (which is still sliding in: measure where it will be)
      const hold = box.querySelector<HTMLElement>('.deal-hold')!, a = hold.getBoundingClientRect(), page = this.book!, b = page.querySelector<HTMLElement>('.mine')!.getBoundingClientRect(), off = parseFloat(getComputedStyle(page).getPropertyValue('--slide')) || 0;
      hold.style.setProperty('--fx', `${b.left + b.width / 2 - a.left - a.width / 2}px`); hold.style.setProperty('--fy', `${b.top + b.height / 2 - a.top - a.height / 2 - off}px`); hold.style.setProperty('--fs', String(a.width ? b.width / a.width : 0.2));
      hold.classList.add('fly');
      this.audio.ui('tab');
    } else if (this.stage === 'fly') {
      this.stage = 'put'; this.left = AFTER;
      box.style.visibility = 'hidden';
      this.book?.classList.add('lit');
      this.audio.play('pop', 0.8);
    } else this.close();
  }

  /** The key (or a tap) while the card is up. */
  callOut(): boolean {
    const c = this.now;
    if (!c || !this.box || this.stage === 'fly' || this.stage === 'put') return false;
    const no = this.pets.callOut(c.pet);
    if (no) this.toast(no);
    if (this.stage) { this.stage = 'look'; this.left = 0; } else this.close();
    return true;
  }

  /** (over a menu it steps aside, and waits) */
  frame(dt: number, playing = true): void {
    if (this.soon && playing && (this.soon.t -= dt) <= 0) { const { c } = this.soon; this.soon = null; this.open(c); }
    if (!this.box) return;
    this.box.style.display = playing ? '' : 'none';
    if (this.book) this.book.style.display = playing ? '' : 'none';
    if (!playing) return;
    if (this.stage) { this.step(dt); return; }
    if ((this.left -= dt) < 0.4) this.box.classList.add('going');
    if (this.left <= 0) this.close();
  }
  private close(): void {
    this.box?.remove(); this.box = null; this.now = null; this.card = null; this.stage = '';
    if (this.book) { const b = this.book; this.book = null; b.classList.add('gone'); setTimeout(() => b.remove(), 400); }
    const n = this.queue.shift();
    if (n) this.show(n);
  }
  dispose(): void { this.queue.length = 0; this.soon = null; this.close(); }
}
