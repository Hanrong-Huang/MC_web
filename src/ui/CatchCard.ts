// What the orb brought home: a card with the creature's picture and name, whether
// it is a new one, and where it is now. It is seen with the HUD hidden too. The
// tip key (or a tap on the card) lets the creature out there and then.

import './petpage.css';
import type { Atlas } from '../engine/Textures';
import { bindingFor, keyMsg } from '../engine/Keybinds';
import { FIGHTS, petHealth, petHit, SKILL_LEVEL } from '../engine/pets/data';
import type { Pet, Pets } from '../engine/pets/Pets';
import { m, put, type Msg } from '../i18n';
import { el } from './dom';
import { touchUI } from './TouchControls';

export interface Caught { pet: Pet; /** first of its kind */ fresh: boolean; boss: boolean }
const STAY = 12;

export class CatchCard {
  private box: HTMLElement | null = null;
  private left = 0;
  private now: Caught | null = null;
  private queue: Caught[] = [];
  constructor(private root: HTMLElement, private atlas: Atlas, private pets: Pets, private toast: (t: Msg) => void) {}

  get up(): boolean { return this.box !== null; }

  show(c: Caught): void { if (this.box) this.queue.push(c); else this.open(c); }

  private open(c: Caught): void {
    this.now = c; this.left = STAY;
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
    put(el('div', 'catch-nums', col), m('Health {hp}   Attack {hit}   Level {n}', { hp: petHealth(p.lvl), hit: petHit(p.lvl), n: p.lvl }));
    put(el('div', 'catch-does', col), many ? m(sp.forms[p.form].does) : m(sp.skill && p.lvl >= SKILL_LEVEL ? sp.skill : FIGHTS));
    if (!many && sp.skill && p.lvl < SKILL_LEVEL) put(el('div', 'catch-does next', col), m('At level {n}: {does}', { n: SKILL_LEVEL, does: m(sp.skill) }));
    const touch = touchUI(), key = bindingFor('tip'), no = this.pets.refuse(c.pet);
    put(el('div', 'catch-where', col), m('It is on your pet page now (open the bag, press the paw).'));
    if (!no && (touch || key)) put(el('div', 'catch-do', col), touch ? m('Tap here to call it out') : m('{key}: call it out now', { key: keyMsg(key) }));
    else if (no) put(el('div', 'catch-do off', col), no);
    if (touch) box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.callOut(); });
  }

  /** The key (or a tap) while the card is up. */
  callOut(): boolean {
    const c = this.now;
    if (!c || !this.box) return false;
    const no = this.pets.callOut(c.pet);
    if (no) this.toast(no);
    this.close();
    return true;
  }

  /** (over a menu it steps aside, and waits) */
  frame(dt: number, playing = true): void {
    if (!this.box) return;
    this.box.style.display = playing ? '' : 'none';
    if (!playing) return;
    if ((this.left -= dt) < 0.4) this.box.classList.add('going');
    if (this.left <= 0) this.close();
  }
  private close(): void {
    this.box?.remove(); this.box = null; this.now = null;
    const n = this.queue.shift();
    if (n) this.open(n);
  }
  dispose(): void { this.queue.length = 0; this.close(); }
}
