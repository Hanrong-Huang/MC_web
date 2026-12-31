// The pet page: everyone you have caught, who is out, how far they have grown
// and what comes next. Opened from the bag and the pause menu, it lies over
// whichever it came from. Also the small bar for how long a ridden pet can fly.

import './petpage.css';
import type { AudioEngine } from '../engine/Audio';
import type { Atlas } from '../engine/Textures';
import type { Pet, Pets, Spot } from '../engine/pets/Pets';
import { MAX_HOME, MAX_LEVEL, MAX_OUT, SKILL_LEVEL, petHealth, petHit, xpFor } from '../engine/pets/data';
import { m, put, putAttr, type Msg } from '../i18n';
import { bindingFor } from '../engine/Keybinds';
import { closeKey, el, key, txt } from './dom';
import { icon } from './icons';
import { hasCard } from './cards/PetCard';

export interface PetPageHost {
  root: HTMLElement; audio: AudioEngine; atlas: Atlas; pets: Pets;
  /** may it stay up? (not once the menu under it is gone) */
  may: () => boolean;
  toast: (text: string | Msg) => void;
  /** the card album, at this species' card */
  album: (sp?: string) => void;
  confirm: (text: Msg, yes: () => void, opts: { title: string; yes: string; no: string; detail: Msg }) => void;
}

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class PetPage {
  private el: HTMLElement | null = null;
  private listEl!: HTMLElement;
  private infoEl!: HTMLElement;
  private countEl!: HTMLElement;
  private sel: Pet | null = null;
  private naming = false;
  private t = 0;
  /** things that move while the page is open */
  private ticks: (() => void)[] = [];
  /** opened at this pet bed */
  private bed: Spot | null = null;
  private closed: (() => void) | null = null;
  private airEl: HTMLElement;
  private airFill: HTMLElement;
  private airOn = false;

  constructor(private h: PetPageHost) {
    this.airEl = el('div', 'hidden', h.root);
    this.airEl.id = 'ride-air';
    this.airEl.appendChild(icon('fly'));
    this.airFill = el('div', 'fill', el('div', 'ride-air-bar', this.airEl));
    h.pets.onChange = () => { if (this.el && !this.naming) this.draw(); };
  }

  get open(): boolean { return this.el !== null; }
  /** The one to show when it opens next. */
  pick(p: Pet): void { this.sel = p; }

  show(bed: Spot | null = null, closed: (() => void) | null = null): void {
    if (this.el) return;
    this.h.pets.unseen = 0;
    this.bed = bed;
    this.closed = closed;
    const h = this.h;
    this.el = el('div', 'overlay', h.root);
    this.el.id = 'pet-page';
    const panel = el('div', 'mc-panel', this.el);
    panel.setAttribute('role', 'dialog');
    putAttr(panel, 'aria-label', 'Pets');
    const head = el('div', 'ctr-header', panel);
    txt('h2', 'panel-title', head, bed ? 'Pet Bed' : 'Pets');
    this.countEl = el('span', 'adv-count', head);
    if (!bed) key(head, 'Card album', () => h.album(), h.audio, 'pp-album', 'all');
    closeKey(head, () => { h.audio.play('click'); this.close(); });
    const body = el('div', 'pp-body', panel);
    this.listEl = el('div', 'pp-list', body);
    this.infoEl = el('div', 'pp-info', body);
    if (!this.sel || !h.pets.list.includes(this.sel)) this.sel = h.pets.list.find((p) => p.out) ?? h.pets.list[0] ?? null;
    this.naming = false;
    h.audio.ui('open');
    this.draw();
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    if (!this.el) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.el.remove();
    this.el = null;
    this.ticks = [];
    this.h.audio.ui('close');
    const f = this.closed;
    this.closed = null;
    f?.();
  }

  dispose(): void { this.close(); this.airEl.remove(); this.h.pets.onChange = () => {}; }

  /** Before the game's own keys: Esc and the bag key only close this page. */
  private onKey = (e: KeyboardEvent): void => {
    if (document.querySelector('#confirm-overlay:not(.hidden), #pet-album')) return;
    const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
    if (e.code === 'Escape' || (e.code === bindingFor('inventory') && !typing)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (this.naming) { this.naming = false; this.draw(); } else this.close();
    } else if (typing) e.stopPropagation();
  };

  /** Every frame. */
  frame(dt: number): void {
    const air = this.h.pets.air();
    if ((air !== null) !== this.airOn) { this.airOn = air !== null; this.airEl.classList.toggle('hidden', !this.airOn); }
    if (air !== null) { this.airFill.style.transform = `scaleX(${air.toFixed(3)})`; this.airEl.classList.toggle('low', air < 0.25); }
    if (!this.el) return;
    if (!this.h.may()) { this.close(); return; }
    if ((this.t += dt) < 0.25) return;
    this.t = 0;
    for (const f of this.ticks) f();
  }

  // --- drawing -----------------------------------------------------------------------------

  private face(p: Pet, size: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    c.className = 'pix pp-face';
    c.style.width = c.style.height = `${size}px`;
    const s = this.h.atlas.sprite(this.h.pets.icon(p));
    if (s) { const x = c.getContext('2d')!; x.imageSmoothingEnabled = false; x.drawImage(s, 0, 0, 16, 16, 0, 0, 16, 16); }
    return c;
  }

  private bar(parent: HTMLElement, cls: string, part: () => number): void {
    const f = el('div', 'fill', el('div', `pp-bar ${cls}`, parent));
    const set = (): void => {
      const k = Math.max(0, Math.min(1, part()));
      f.style.width = `${Math.round(k * 100)}%`;
      if (cls === 'hp') f.style.background = k > 0.5 ? 'var(--grass)' : k > 0.25 ? 'var(--amber)' : 'var(--berry)';
    };
    set();
    this.ticks.push(set);
  }

  private where(p: Pet): Msg {
    if (p.rest) return m('Resting {time}', { time: clock(p.rest) });
    if (this.h.pets.atHome(p)) return m('At its bed');
    if (!p.out) return m('In its orb');
    const e = this.h.pets.entity(p);
    return p.stay || e?.sitting ? m('Out, staying put') : m('Out with you');
  }

  private draw(): void {
    const { pets } = this.h, keep = [this.listEl.scrollTop, this.listEl.scrollLeft, this.infoEl.scrollTop];
    this.ticks = [];
    this.listEl.innerHTML = '';
    this.infoEl.innerHTML = '';
    this.el!.classList.toggle('none', !pets.list.length);
    if (this.bed) put(this.countEl, '{n} of {max} at home', { n: pets.list.filter((p) => p.home).length, max: MAX_HOME });
    else put(this.countEl, '{n} of {max} out', { n: pets.list.filter((p) => p.out).length, max: MAX_OUT });
    if (this.sel && !pets.list.includes(this.sel)) this.sel = pets.list[0] ?? null;
    if (!pets.list.length) {
      txt('div', 'pp-empty-title', this.infoEl, 'No pets yet');
      txt('p', 'pp-empty', this.infoEl, 'Make a Rift Orb from eight amethyst. Weaken a monster first, then throw the orb at it.');
      return;
    }
    // those that are out first, then the furthest grown
    const here = new Set(this.bed ? pets.home.at(this.bed) : []);
    const list = [...pets.list].sort((a, b) => Number(here.has(b)) - Number(here.has(a)) || Number(!!b.out) - Number(!!a.out) || b.lvl - a.lvl || a.id - b.id);
    for (const p of list) {
      const b = el('button', `pp-cell${p === this.sel ? ' on' : ''}${p.out ? ' out' : ''}${p.rest ? ' rest' : ''}`, this.listEl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(p === this.sel));
      b.appendChild(this.face(p, 40));
      const t = el('span', 'pp-cell-text', b);
      const top = el('span', 'pp-cell-top', t);
      put(el('span', 'pp-cell-name', top), m('{mob}', { mob: pets.nameOf(p) }));
      put(el('span', 'pp-cell-lvl', top), '{n}', { n: p.lvl });
      this.bar(t, 'hp', () => pets.health(p) / petHealth(p.sp, p.lvl));
      const w = el('span', 'pp-cell-where', t);
      const say = (): void => { put(w, this.where(p)); };
      say();
      this.ticks.push(say);
      b.onclick = () => { this.h.audio.play('click'); this.sel = p; this.naming = false; this.draw(); };
    }
    if (this.sel) this.info(this.sel);
    [this.listEl.scrollTop, this.listEl.scrollLeft, this.infoEl.scrollTop] = keep;
  }

  private info(p: Pet): void {
    const { pets, audio } = this.h, box = el('div', 'pp-scroll', this.infoEl), s = pets.species(p);
    const head = el('div', 'pp-head', box);
    head.appendChild(this.face(p, 64));
    const who = el('div', 'pp-who', head);
    if (this.naming) this.nameField(who, p);
    else put(el('div', 'pp-name', who), m('{mob}', { mob: pets.nameOf(p) }));
    put(el('div', 'pp-kind', who), s.boss ? 'Level {n} {form}, a boss\'s young' : 'Level {n} {form}', { n: p.lvl, form: m(pets.form(p).name) });

    this.orders(p, el('div', 'pp-do', box));

    const nums = el('div', 'pp-nums', box);
    const row = (name: string, cls: string, part: () => number, value: () => Msg): void => {
      const r = el('div', 'pp-num', nums);
      txt('span', 'pp-num-name', r, name);
      this.bar(r, cls, part);
      const v = el('span', 'pp-num-val', r), set = (): void => { put(v, value()); };
      set();
      this.ticks.push(set);
    };
    row('Health', 'hp', () => pets.health(p) / petHealth(p.sp, p.lvl), () => m('{n} / {max}', { n: Math.ceil(pets.health(p)), max: petHealth(p.sp, p.lvl) }));
    row('Experience', 'xp', () => (p.lvl >= MAX_LEVEL ? 1 : p.xp / xpFor(p.lvl)), () => (p.lvl >= MAX_LEVEL ? m('full') : m('{n} / {max}', { n: Math.floor(p.xp), max: xpFor(p.lvl) })));
    put(el('div', 'pp-hit', nums), 'Hits for {n}', { n: petHit(p.sp, p.lvl) });

    // what it can do now, and what is still to come
    const steps = el('div', 'pp-steps', box);
    const step = (name: string | Msg | null, does: string, have: boolean, when: Msg | null): void => {
      const r = el('div', `pp-step${have ? ' have' : ''}`, steps);
      const mark = el('span', 'pp-mark', r);
      if (have) mark.textContent = '✓'; else mark.appendChild(icon('lock'));
      const t = el('div', 'pp-step-text', r);
      if (name || when) {
        const top = el('div', 'pp-step-top', t);
        if (name) txt('span', 'pp-step-name', top, name);
        if (when && !have) txt('span', 'pp-step-when', top, when);
      }
      txt('div', 'pp-step-does', t, does);
    };
    if (s.forms.length > 1) {
      s.forms.forEach((f, i) => step(f.name, f.does, i <= p.form, f.shards ? m('Level {n} and {k} Rift Shards', { n: f.level, k: f.shards }) : m('Level {n}', { n: f.level })));
    } else {
      step(null, s.forms[0].does, true, null);
      if (s.skill) step(null, s.skill, p.lvl >= SKILL_LEVEL, m('Level {n}', { n: SKILL_LEVEL }));
    }
    const next = pets.next(p);
    if (next?.shards) put(el('div', 'pp-need', box), next.level ? 'Its last form takes {k} Rift Shards. You have {n}.' : 'You have {n} of the {k} Rift Shards its last form takes.', { k: next.shards, n: next.have });

    const foot = el('div', 'pp-foot', this.infoEl);
    if (next?.level) {
      foot.classList.add('four');
      key(foot, 'Grow', () => { if (!pets.evolve(p)) this.h.toast('Not enough Rift Shards'); }, audio, 'go', 'up').disabled = !next.ready;
    }
    const why = p.out ? null : pets.refuse(p);
    const go = p.out ? key(foot, 'Call Back', () => pets.callBack(p), audio, '', 'down')
      : key(foot, 'Call Out', () => { const no = pets.callOut(p); if (no) this.h.toast(no); }, audio, next?.ready && next.shards ? '' : 'go', 'paw');
    if (why) { go.disabled = true; put(el('div', 'pp-why', box), why); }
    key(foot, 'Rename', () => { this.naming = true; this.draw(); }, audio, '');
    key(foot, 'Set Free', () => this.free(p), audio, 'danger');
  }

  /** What it can be told to do right now. */
  private orders(p: Pet, row: HTMLElement): void {
    const { pets, audio } = this.h, e = pets.entity(p), redraw = (): void => this.draw();
    if (this.bed) {
      const at = this.bed, here = pets.home.at(at).includes(p);
      if (here) key(row, 'Move Out', () => { pets.settleAt(p, null); redraw(); }, audio);
      else key(row, 'Live Here', () => { const no = pets.settleAt(p, at); if (no) this.h.toast(no); redraw(); }, audio, 'go', 'heart');
    } else if (p.home) key(row, 'Move Out', () => { pets.settleAt(p, null); redraw(); }, audio);
    if (p.out && e && !e.ridden) key(row, e.sitting ? 'Follow' : 'Stay', () => { pets.hold(p); redraw(); }, audio, '', e.sitting ? 'run' : 'sit');
    if (hasCard(p.sp)) key(row, 'Card', () => this.h.album(p.sp), audio, '', 'all');
    if (pets.fluff.bag(p)) key(row, 'Open Bag', () => pets.openBag(p), audio, '', 'bag');
  }

  private nameField(parent: HTMLElement, p: Pet): void {
    const form = el('form', 'pp-form', parent), input = el('input', 'menu-input', form);
    input.maxLength = 16;
    input.value = p.name ?? '';
    input.autocapitalize = 'words'; input.spellcheck = false; input.autocomplete = 'off';
    putAttr(putAttr(input, 'placeholder', this.h.pets.form(p).name), 'aria-label', 'A name for it');
    input.enterKeyHint = 'done';
    const ok = key(form, 'OK', () => { this.naming = false; this.h.pets.rename(p, input.value); }, this.h.audio, 'go');
    ok.type = 'button';
    form.onsubmit = (e) => { e.preventDefault(); ok.click(); };
    input.focus();
    input.select();
  }

  private free(p: Pet): void {
    const name = this.h.pets.nameOf(p);
    this.h.confirm(m('Set {mob} free?', { mob: name }), () => this.h.pets.release(p), {
      title: 'Set Free', yes: 'Set Free', no: 'Keep It', detail: m('It goes for good, and its {n} levels with it.', { n: p.lvl }),
    });
  }
}
