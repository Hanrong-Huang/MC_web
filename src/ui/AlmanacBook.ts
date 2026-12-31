// The book of the world: what has been done, who has been met, how the pets
// grow, which places are found, and the story in thirty pieces. One panel with
// five pages; opened with its key or from the pause menu. It is loaded when it
// is first wanted. Its pictures are drawn a few at a time while it is open
// (almanac/pictures.ts).

import './almanac.css';
import type { AudioEngine } from '../engine/Audio';
import type { Atlas } from '../engine/Textures';
import type { AdvancementTracker } from '../engine/Advancements';
import type { Pet, Pets } from '../engine/pets/Pets';
import type { RiftSave } from '../rifts/Rifts';
import { mobLabel, CAPTURABLE } from '../engine/Blocks';
import { MOB_STATS } from '../engine/EntityManager';
import type { MobKind } from '../engine/EntityManager';
import { LINES, speciesOf } from '../engine/pets/data';
import { bindingFor, normalizeCode } from '../engine/Keybinds';
import { m, put, putAttr, type Msg } from '../i18n';
import { RIFT_NAMES, type RiftId } from '../rifts/ids';
import { PAGES, type Notebook, type PageId } from '../almanac/Notebook';
import { CREATURES, PIECES, PLACES_ALL, type Chapter, type Creature, type Group } from '../almanac/data';
import { FACTS, PLACES, PLACE_GROUPS, RIFT_CREATURES } from '../almanac/facts';
import { COLS, ROWS, pieceOf } from '../almanac/story';
import { creature, drawing, place, ready, room } from '../almanac/pictures';
import { closeKey, el, key, tip, txt } from './dom';
import { icon } from './icons';

export interface BookHost {
  root: HTMLElement; audio: AudioEngine; atlas: Atlas;
  book: Notebook; adv: AdvancementTracker; pets: Pets;
  rift(id: RiftId): RiftSave | undefined;
  /** can this rift, this pair of abilities be found in this version? */
  there(place: string): boolean;
  /** the lesson for these two abilities, if you have them both */
  lesson(pair: string): (() => void) | null;
  /** alone: rifts, places and story; on a server only what a server has */
  alone: boolean;
  /** the Nether of this world is the one with the tide */
  tide: boolean;
  /** may it stay up? */
  may(): boolean;
  showPet(p: Pet, closed: () => void): void;
  /** the pet page lies over it: the keys are that page's */
  covered(): boolean;
  onToggle(open: boolean): void;
}

const NAMES: Record<PageId, [Msg, string]> = {
  progress: [m('Progress'), 'trophy'], creatures: [m('Creatures'), 'paw'], pets: [m('Pets'), 'heart'], places: [m('Places'), 'map'], story: [m('Story'), 'book'],
};
const GROUPS: [Group, Msg][] = [['over', m('Main World')], ['nether', m('The Nether')], ['city', m(RIFT_NAMES.city)], ['ink', m(RIFT_NAMES.ink)], ['clock', m(RIFT_NAMES.clock)], ['giant', m(RIFT_NAMES.giant)], ['patch', m(RIFT_NAMES.patch)]];
const MEDALS: Record<number, Msg> = { 1: m('Bronze medal'), 2: m('Silver medal'), 3: m('Gold medal') };
const WHERE: Record<Chapter, Msg> = { city: m(RIFT_NAMES.city), ink: m(RIFT_NAMES.ink), clock: m(RIFT_NAMES.clock), giant: m(RIFT_NAMES.giant), nether: m('The Nether'), patch: m(RIFT_NAMES.patch) };
const NETHER_OF = ['nether:glass', 'nether:hearth', 'nether:glowmoss', 'nether:bone', 'nether:upflow'];
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const nameOf = (id: string): Msg => RIFT_CREATURES[id] ?? m(mobLabel(id));

/** what a page has to be able to do */
interface Shown { count(): [number, number]; draw(list: HTMLElement, info: HTMLElement): void }

export class AlmanacBook {
  private box: HTMLElement | null = null;
  private panel!: HTMLElement;
  private body!: HTMLElement;
  private listEl!: HTMLElement;
  private infoEl!: HTMLElement;
  private countEl!: HTMLElement;
  private tabs = new Map<PageId, HTMLButtonElement>();
  page: PageId = 'progress';
  /** what is chosen on each page */
  private sel: Partial<Record<PageId, string>> = {};
  /** pictures still to be drawn: false = not yet possible, ask again */
  private jobs: (() => void)[] = [];
  private drawn = -1;
  private back: HTMLElement | null = null;

  constructor(private h: BookHost) {}

  get open(): boolean { return this.box !== null; }
  toggle(): void { if (this.open) this.close(); else this.show(); }

  show(page: PageId = this.page): void {
    const h = this.h;
    if (this.open) { this.turn(page); return; }
    this.back = document.activeElement as HTMLElement | null;
    this.box = el('div', 'overlay', h.root);
    this.box.id = 'almanac';
    const panel = this.panel = el('div', 'mc-panel', this.box);
    panel.setAttribute('role', 'dialog');
    putAttr(panel, 'aria-label', 'Almanac');
    const head = el('div', 'ctr-header cx-head', panel);
    txt('h2', 'panel-title', head, 'Almanac');
    const nav = el('div', 'mc-seg cx-tabs', head);
    this.tabs.clear();
    for (const p of this.pages()) {
      const b = el('button', 'seg-btn cx-tab', nav);
      b.type = 'button';
      b.appendChild(icon(NAMES[p][1]));
      put(el('span', '', b), NAMES[p][0]);
      tip(b, NAMES[p][0]);
      b.onclick = () => { if (this.page !== p) { h.audio.ui('tab'); this.turn(p); } };
      this.tabs.set(p, b);
    }
    this.countEl = el('span', 'adv-count', head);
    closeKey(head, () => this.close());
    this.body = el('div', 'cx-body', panel);
    this.listEl = el('div', 'cx-list', this.body);
    this.infoEl = el('div', 'cx-info', this.body);
    // nothing here reaches the game under it
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'wheel'] as const) this.box.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    h.audio.ui('open');
    this.page = this.pages().includes(page) ? page : 'progress';
    this.draw(false);
    window.addEventListener('keydown', this.onKey, true);
    h.onToggle(true);
  }

  close(): void {
    if (!this.box) return;
    this.h.book.looked(this.page);
    window.removeEventListener('keydown', this.onKey, true);
    this.box.remove();
    this.box = null;
    this.jobs = [];
    this.h.audio.ui('close');
    this.h.onToggle(false);
    if (this.back?.isConnected) this.back.focus({ preventScroll: true });
    this.back = null;
  }
  dispose(): void { this.close(); }

  private pages(): PageId[] { return PAGES.filter((p) => (p === 'story' ? this.h.alone : p !== 'places' || this.places().length > 0)); }

  private turn(page: PageId): void {
    if (page === this.page) return;
    this.h.book.looked(this.page);
    this.page = page;
    this.draw(false);
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.h.covered() || document.querySelector('#confirm-overlay:not(.hidden)')) return;
    const c = normalizeCode(e.code), l = this.pages(), step = (d: number): void => { this.h.audio.ui('tab'); this.turn(l[(l.indexOf(this.page) + d + l.length) % l.length]); };
    if (/^F\d+$/.test(c) || c === 'Tab' || c === 'Enter' || c === 'Space') { if (c === 'Tab' || c === 'Enter' || c === 'Space') e.stopPropagation(); return; } // (moving about in it)
    e.stopImmediatePropagation();
    if (c === 'Escape' || (c && c === bindingFor('advancements'))) { if (!e.repeat) this.close(); } else if (c === 'ArrowLeft') { if (this.page === 'story') this.leaf(-1); else step(-1); } else if (c === 'ArrowRight') { if (this.page === 'story') this.leaf(1); else step(1); } else if (c === 'ArrowUp' || c === 'ArrowDown') this.listEl.scrollBy({ top: c === 'ArrowUp' ? -90 : 90 });
    else if (/^Digit[1-5]$/.test(c) && l[Number(c[5]) - 1]) { if (l[Number(c[5]) - 1] !== this.page) { this.h.audio.ui('tab'); this.turn(l[Number(c[5]) - 1]); } } else return;
    e.preventDefault();
  };

  /** Every frame: a little drawing, for a few milliseconds. */
  frame(): void {
    if (!this.box) return;
    if (!this.h.may()) { this.close(); return; }
    if (this.drawn !== this.h.book.rev) this.draw(true);
    for (const t = performance.now(); this.jobs.length && performance.now() - t < 6;) this.jobs.shift()!();
  }
  /** Is every picture in place? */
  get finished(): boolean { return this.jobs.length === 0; }

  // --- drawing ---------------------------------------------------------------------------------

  private draw(again: boolean): void {
    const keep = again ? [this.listEl.scrollTop, this.infoEl.firstElementChild?.scrollTop ?? 0] : [0, 0];
    this.drawn = this.h.book.rev;
    this.jobs = [];
    this.listEl.innerHTML = this.infoEl.innerHTML = '';
    this.panel.className = `mc-panel cx-${this.page}`;
    for (const [p, b] of this.tabs) {
      b.classList.toggle('on', p === this.page);
      b.setAttribute('aria-pressed', String(p === this.page));
      b.classList.toggle('new', p !== this.page && this.h.book.fresh(p));
    }
    const s = this.shown[this.page], [n, total] = s.count();
    put(this.countEl, '{n} of {total}', { n, total });
    s.draw(this.listEl, this.infoEl);
    this.listEl.scrollTop = keep[0];
    if (!again && this.sel[this.page]) this.listEl.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
    if (this.infoEl.firstElementChild) this.infoEl.firstElementChild.scrollTop = keep[1];
  }

  /** A canvas that gets its picture in a moment. */
  private picture(parent: HTMLElement, cls: string, w: number, h: number, what: () => HTMLCanvasElement | null, id = ''): HTMLCanvasElement {
    const c = el('canvas', `pix ${cls}`, parent);
    c.width = w; c.height = h;
    c.setAttribute('aria-hidden', 'true');
    const go = (): void => { const p = what(); if (p) c.getContext('2d')!.drawImage(p, 0, 0); };
    const queue = (): void => { this.jobs.push(go); };
    if (!id || ready(id, () => { if (c.isConnected) queue(); })) queue();
    return c;
  }

  private cell(parent: HTMLElement, id: string, label: Msg, fresh: string | null, cls = ''): HTMLButtonElement {
    const b = el('button', `cx-cell ${cls}${this.sel[this.page] === id ? ' on' : ''}${fresh && this.h.book.isNew(fresh) ? ' new' : ''}`, parent);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(this.sel[this.page] === id));
    putAttr(b, 'aria-label', label);
    b.onclick = () => { this.h.audio.play('click'); this.pick(id, b); };
    return b;
  }
  /** Choose a cell: only the right-hand side is written anew. */
  private pick(id: string, b: HTMLElement): void {
    this.sel[this.page] = id;
    for (const o of this.listEl.querySelectorAll('.on')) { o.classList.remove('on'); o.setAttribute('aria-pressed', 'false'); }
    b.classList.add('on');
    b.setAttribute('aria-pressed', 'true');
    this.infoEl.innerHTML = '';
    this.about(id, this.infoEl);
  }
  private about(id: string, info: HTMLElement): void {
    const box = el('div', 'cx-scroll', info);
    if (this.page === 'creatures') this.aboutCreature(id, box); else if (this.page === 'pets') this.aboutPet(id, box); else if (this.page === 'places') this.aboutPlace(id, box); else this.aboutPiece(id, box);
  }
  private head(parent: HTMLElement, name: Msg, n: number, total: number): void {
    const h = el('div', 'cx-sect', parent);
    put(el('span', '', h), name);
    if (total) put(el('span', 'cx-sect-n', h), '{n} of {total}', { n, total });
  }

  private readonly shown: Record<PageId, Shown> = {
    progress: { count: () => { const c = this.h.adv.count(); return [c.done, c.total]; }, draw: (l) => this.progress(l) },
    creatures: { count: () => { const l = this.creatures().map((c) => c.id); return [this.h.book.known(l), l.length]; }, draw: (l, i) => this.drawCreatures(l, i) },
    pets: { count: () => { const l = this.petForms(); return [l.filter(([s, f]) => this.h.book.form(s) >= f).length, l.length]; }, draw: (l, i) => this.drawPets(l, i) },
    places: { count: () => { const l = this.places(); return [l.filter((p) => this.h.book.been(p)).length, l.length]; }, draw: (l, i) => this.drawPlaces(l, i) },
    story: { count: () => [this.h.book.read, PIECES.length], draw: (l, i) => this.drawStory(l, i) },
  };

  // --- what was done ------------------------------------------------------------------------------

  private progress(list: HTMLElement): void {
    const { adv, book } = this.h, l = adv.list(), done = l.filter((a) => a.done).length;
    el('div', 'fill', el('div', 'adv-progress', list)).style.width = `${Math.round(done / l.length * 100)}%`;
    const grid = el('div', 'cx-adv', list);
    for (const a of l) {
      const row = el('div', `adv-row${a.done ? ' done' : ''}${book.isNew(`a:${a.id}`) ? ' new' : ''}`, grid), ic = el('span', 'adv-row-icon', row);
      if (a.done) ic.textContent = a.icon; else ic.appendChild(icon('lock'));
      const t = el('div', 'adv-row-text', row);
      put(el('div', 'adv-row-name', t), a.label);
      put(el('div', 'adv-row-desc', t), a.desc);
    }
  }

  // --- creatures --------------------------------------------------------------------------------------

  /** Those that can be met in this world; one that was met anyway is never hidden. */
  private creatures(): Creature[] {
    const { alone, tide, book } = this.h;
    return CREATURES.filter((c) => book.stage(c.id) > 0 || (c.group === 'over' || (c.group === 'nether' ? !!c.old !== tide : alone && this.h.there(`rift:${c.group}`))));
  }

  private drawCreatures(list: HTMLElement, info: HTMLElement): void {
    const { book } = this.h, all = this.creatures();
    if (!this.sel.creatures || !all.some((c) => c.id === this.sel.creatures)) this.sel.creatures = (all.find((c) => book.isNew(`c:${c.id}`)) ?? all.find((c) => book.stage(c.id) > 0) ?? all[0]).id;
    for (const [g, name] of GROUPS) {
      const l = all.filter((c) => c.group === g);
      if (!l.length) continue;
      this.head(list, name, book.known(l.map((c) => c.id)), l.length);
      const grid = el('div', 'cx-grid', list);
      for (const c of l) {
        const s = book.stage(c.id), b = this.cell(grid, c.id, s ? nameOf(c.id) : m('Not met yet'), `c:${c.id}`, s ? `s${s}` : 'none');
        if (s) this.picture(b, 'cx-face', 64, 64, () => creature(c.id, s), c.id); else el('span', 'cx-what', b, '?');
      }
    }
    this.about(this.sel.creatures, info);
  }

  private aboutCreature(id: string, box: HTMLElement): void {
    const { book } = this.h, c = CREATURES.find((x) => x.id === id)!, s = book.stage(id), n = book.times(id);
    const top = el('div', 'cx-top', box), pic = el('div', `cx-pic s${s}`, top);
    if (s) this.picture(pic, 'cx-face', 64, 64, () => creature(id, s), id); else el('span', 'cx-what', pic, '?');
    const who = el('div', 'cx-who', top);
    txt('div', 'cx-name', who, s ? nameOf(id) : m('Not met yet'));
    txt('div', 'cx-line dim', who, GROUPS.find((g) => g[0] === c.group)![1]);
    if (!s) { txt('p', 'cx-text dim', box, 'You\'ll know it when you see it.'); return; }
    if (c.boss) txt('div', 'cx-line amber', who, 'Boss');
    const st = MOB_STATS[id as MobKind];
    if (s > 1 && st) txt('div', 'cx-line', who, m('Health {n}', { n: st.hp }));
    if (n > 0) txt('div', 'cx-line', who, n === 1 ? m('Beaten once') : m('Beaten {n} times', { n }));
    if (s === 3 && c.how === 'friend') txt('div', 'cx-line green', who, 'A friend');
    if (s === 3 && c.how === 'catch') txt('div', 'cx-line green', who, 'Yours');
    if (s === 1) txt('p', 'cx-text dim', box, c.how === 'friend' ? 'Seen it. Feed it, ride it or trade with it to get to know it.' : 'Seen it, but not beaten it yet.');
    else {
      txt('p', 'cx-text', box, FACTS[id]);
      if (s === 2) txt('p', 'cx-text amber', box, c.how === 'friend' ? 'Make friends with it to fill in its colours.' : 'Catch one to fill in its colours.');
    }
  }

  // --- pets -------------------------------------------------------------------------------------------------

  /** [species, form] of every pet there can be here */
  private petForms(): [string, number][] {
    const { alone, tide, book } = this.h;
    const lines = LINES.filter((s) => (s.boss ? alone : tide) || book.form(s.id) >= 0).flatMap((s) => s.forms.map((_, i): [string, number] => [s.id, i]));
    return [...lines, ...this.singles().map((k): [string, number] => [k, 0])];
  }
  private singles(): string[] {
    const { book } = this.h, l = this.creatures().filter((c) => c.how === 'catch' && CAPTURABLE.has(c.id) && !LINES.some((s) => s.id === c.id)).map((c) => c.id);
    return [...l, ...book.singles().filter((k) => !l.includes(k) && CAPTURABLE.has(k))];
  }
  private owned(sp: string, form: number): Pet | undefined { return this.h.pets.list.filter((p) => p.sp === sp && p.form === form).sort((a, b) => b.lvl - a.lvl)[0]; }

  private drawPets(list: HTMLElement, info: HTMLElement): void {
    const { book } = this.h, all = this.petForms();
    if (!this.sel.pets || !all.some(([s, f]) => `${s}/${f}` === this.sel.pets)) { const f = all.find(([s, i]) => book.isNew(`p:${s}:${i}`)) ?? all[0]; this.sel.pets = `${f[0]}/${f[1]}`; }
    const face = (grid: HTMLElement, sp: string, f: number): void => {
      const form = speciesOf(sp).forms[f], has = book.form(sp) >= f, pet = this.owned(sp, f);
      const b = this.cell(grid, `${sp}/${f}`, m(form.name), `p:${sp}:${f}`, has ? 's3' : 's1');
      this.picture(b, 'cx-face', 64, 64, () => creature(form.kind ?? sp, has ? 3 : 1, form.coat), form.kind);
      if (pet) { // one of yours: straight to its own page
        el('i', 'cx-own', b).appendChild(icon('paw'));
        b.onclick = () => { this.h.audio.play('click'); this.pick(`${sp}/${f}`, b); this.h.showPet(pet, () => { if (this.open) this.draw(true); }); };
      }
    };
    const lines = LINES.filter((s) => all.some((x) => x[0] === s.id)), rows = el('div', 'cx-lines', list);
    for (const s of lines) { const g = el('div', 'cx-grow', rows); s.forms.forEach((_, i) => { if (i) el('span', 'cx-arrow', g, '›'); face(g, s.id, i); }); }
    const one = this.singles();
    if (one.length) {
      this.head(list, m('Others you can catch'), one.filter((k) => book.form(k) >= 0).length, one.length);
      const grid = el('div', 'cx-grid', list);
      for (const k of one) face(grid, k, 0);
    }
    this.about(this.sel.pets, info);
  }

  private aboutPet(id: string, box: HTMLElement): void {
    const [sp, n] = id.split('/'), f = Number(n), s = speciesOf(sp), form = s.forms[f], has = this.h.book.form(sp) >= f, pet = this.owned(sp, f);
    const top = el('div', 'cx-top', box), pic = el('div', `cx-pic ${has ? 's3' : 's1'}`, top);
    this.picture(pic, 'cx-face', 64, 64, () => creature(form.kind ?? sp, has ? 3 : 1, form.coat), form.kind);
    const who = el('div', 'cx-who', top);
    txt('div', 'cx-name', who, m(form.name));
    if (!has) txt('div', 'cx-line dim', who, f ? 'Not grown into yet' : 'Not caught yet');
    if (f) { const v = { form: m(s.forms[f - 1].name), n: form.level, k: form.shards ?? 0 }; txt('div', 'cx-line dim', who, form.shards ? m('Grows out of {form} at level {n}, with {k} Rift Shards', v) : m('Grows out of {form} at level {n}', { form: v.form, n: v.n })); }
    txt('p', 'cx-text', box, form.does);
    if (s.skill) txt('p', 'cx-text dim', box, m('Level {n}', { n: 15 })), txt('p', 'cx-text', box, s.skill);
    if (pet) key(el('div', 'cx-foot', box), 'See It on the Pet Page', () => this.h.showPet(pet, () => { if (this.open) this.draw(true); }), this.h.audio, 'go', 'paw');
  }

  // --- places --------------------------------------------------------------------------------------------------

  private places(): string[] {
    return PLACES_ALL.filter((p) => this.h.book.been(p) || (p.startsWith('nether:') ? this.h.tide : this.h.alone && this.h.there(p)));
  }
  private drawPlaces(list: HTMLElement, info: HTMLElement): void {
    const { book, atlas } = this.h, all = this.places();
    if (!this.sel.places || !all.includes(this.sel.places)) this.sel.places = all.find((p) => book.isNew(`l:${p}`)) ?? all[0];
    for (const [name, k] of PLACE_GROUPS) {
      const l = all.filter((p) => p.startsWith(`${k}:`));
      if (!l.length) continue;
      this.head(list, name, l.filter((p) => book.been(p)).length, l.length);
      const grid = el('div', 'cx-views', list);
      for (const p of l) {
        const has = book.been(p), b = this.cell(grid, p, has ? PLACES[p].name : m('Not found yet'), `l:${p}`, has ? 's3' : 's1');
        this.picture(b, 'cx-view', 112, 72, () => place(p, has, atlas));
        if (!has) el('span', 'cx-what', b, '?');
      }
    }
    this.about(this.sel.places, info);
  }
  private aboutPlace(id: string, box: HTMLElement): void {
    const has = this.h.book.been(id), p = PLACES[id], [kind, name] = id.split(':');
    const pic = el('div', `cx-wide ${has ? 's3' : 's1'}`, box);
    this.picture(pic, 'cx-view', 112, 72, () => place(id, has, this.h.atlas));
    if (!has) el('span', 'cx-what', pic, '?');
    txt('div', 'cx-name', box, has ? p.name : m('Not found yet'));
    if (kind === 'rift' && has) {
      const c = this.h.rift(name as RiftId)?.cleared;
      if (c) { const r = el('div', 'cx-won', box); txt('span', '', r, m('Best time {time}', { time: clock(c.time) })); txt('span', `medal${c.medal ?? 1}`, r, MEDALS[c.medal ?? 1] ?? MEDALS[1]); } else txt('div', 'cx-line amber', box, 'Entered, not beaten yet');
    }
    txt('p', has ? 'cx-text' : 'cx-text amber', box, has ? p.text : p.clue);
    const go = kind === 'pair' ? this.h.lesson(name) : null;
    if (go) { const b = el('button', 'mc-btn', box); b.type = 'button'; put(b, has ? m('Learn it again') : m('Learn it')); b.addEventListener('click', () => { this.close(); go(); }); }
  }

  // --- the story ----------------------------------------------------------------------------------------------------

  private drawStory(list: HTMLElement, info: HTMLElement): void {
    const { book } = this.h, wrap = el('div', 'cx-room', list), cv = el('canvas', 'pix', wrap);
    cv.setAttribute('aria-hidden', 'true');
    room((p) => book.has(p), cv);
    if (!this.sel.story) this.sel.story = PIECES.find((p) => book.isNew(`s:${p}`)) ?? PIECES.find((p) => book.has(p)) ?? 'city:1';
    const order = [...PIECES].sort((a, b) => { const [ax, ay] = pieceOf(a).at, [bx, by] = pieceOf(b).at; return ay - by || ax - bx; });
    for (const p of order) {
      const [x, y] = pieceOf(p).at, has = book.has(p), b = this.cell(wrap, p, has ? pieceOf(p).title : m('Not found yet'), `s:${p}`, has ? 'cx-piece has' : 'cx-piece');
      b.style.left = `${x / COLS * 100}%`; b.style.top = `${y / ROWS * 100}%`;
      b.dataset.p = p;
    }
    this.about(this.sel.story, info);
  }

  private aboutPiece(id: string, box: HTMLElement): void {
    const { book } = this.h, has = book.has(id), p = pieceOf(id), [ch, n] = id.split(':') as [Chapter, string];
    if (has) {
      this.picture(el('div', 'cx-draw', box), 'cx-drawing', 56, 40, () => drawing(id));
      txt('div', 'cx-name', box, p.title);
      txt('p', 'cx-text tale', box, p.text);
      if (book.read === PIECES.length) txt('p', 'cx-text green', box, 'The picture\'s complete.');
    } else {
      txt('div', 'cx-name', box, 'Not found yet');
      txt('p', 'cx-text dim', box, 'A picture in thirty pieces. This one is still missing.');
      const known = ch === 'nether' || book.been(`rift:${ch}`);
      if (ch === 'nether') { const at = NETHER_OF[Number(n) - 1]; txt('p', 'cx-text amber', box, book.been(at) ? m('It\'s somewhere in {place}. Look for a thin line of light.', { place: PLACES[at].name }) : PLACES[at].clue); }
      else if (!known) txt('p', 'cx-text amber', box, PLACES[`rift:${ch}`].clue);
      else txt('p', 'cx-text amber', box, Number(n) < 3 ? m('It\'s on the way through {place}. You can\'t miss it.', { place: WHERE[ch] }) : this.h.rift(ch as RiftId)?.cleared ? m('It\'s hidden somewhere in {place}.', { place: WHERE[ch] }) : m('It\'s hidden in {place}. You may only get to it once the place is yours.', { place: WHERE[ch] }));
    }
    const foot = el('div', 'cx-leaf', this.infoEl);
    const prev = key(foot, '‹', () => this.leaf(-1), this.h.audio), next = key(foot, '›', () => this.leaf(1), this.h.audio);
    tip(prev, 'Previous Piece'); tip(next, 'Next Piece');
    prev.disabled = next.disabled = book.read < 2 && has;
  }
  /** On to the next piece that was found, in the order of the story. */
  private leaf(d: number): void {
    const { book } = this.h, l = PIECES.filter((p) => book.has(p));
    if (!l.length) return;
    let i = PIECES.indexOf(this.sel.story ?? PIECES[0]);
    do i = (i + d + PIECES.length) % PIECES.length; while (!book.has(PIECES[i]));
    const b = this.listEl.querySelector<HTMLElement>(`[data-p="${PIECES[i]}"]`);
    if (b) this.pick(PIECES[i], b);
  }
}
