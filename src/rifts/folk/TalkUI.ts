// What talking looks like: a line over somebody's head, the box they speak in
// while you talk, and the panel with what you may ask or buy.

import { Vector3 } from 'three';
import { reducedMotion } from '../../engine/ease';
import { m, msg, onLang, put, putAttr, type Msg } from '../../i18n';
import { def } from '../../engine/Blocks';
import { el, key, txt } from '../../ui/dom';
import { touchUI } from '../../ui/TouchControls';
import type { Run } from '../run/Run';
import type { Good } from './cast';
import { buttonCanvas } from './Purse';
import type { Someone } from './Someone';
import './folk.css';

/** letters a second */
const PACE = 52;
export interface Choice { label: Msg; pick(): void; back?: boolean; wares?: boolean }

const HOW = [m('Tap to talk'), m('Tap to talk'), m('Tap the right-hand button to talk'), m('Right-click to talk'), m('Look at them, then right-click to talk')];

export class TalkUI {
  private bark: HTMLElement;
  private barkText: HTMLElement;
  private chip: HTMLElement;
  private box: HTMLElement;
  private name: HTMLElement;
  private text: HTMLElement;
  private more: HTMLElement;
  private full = '';
  private line: Msg | null = null;
  private at = 0;
  private v = new Vector3();
  private over: HTMLElement | null = null;
  private onKey: ((e: KeyboardEvent) => void) | null = null;
  private off: () => void;

  constructor(private run: Run, onTap: () => void) {
    const root = run.host.root;
    this.bark = el('div', 'folk-bark', root);
    this.barkText = el('div', 'folk-bark-text', this.bark);
    this.chip = el('div', 'folk-chip', this.bark);
    this.box = el('div', 'folk-box mc-panel', root);
    this.box.setAttribute('role', 'status');
    this.name = el('div', 'folk-name', this.box);
    this.text = el('div', 'folk-text', this.box);
    this.more = el('div', 'folk-more', this.box);
    this.box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onTap(); });
    this.off = onLang(() => { if (this.line) this.say(this.line, true); });
  }

  // --- over their head --------------------------------------------------------------------------

  /** `line` null: only what to press. `chip`: which of HOW, 0 none. */
  over_(s: Someone | null, line: Msg | null, chip = 0): void {
    const b = this.bark;
    if (!s) { b.classList.remove('show'); return; }
    const p = this.v.set(s.pos.x, s.top + 0.35 * s.up, s.pos.z).project(this.run.host.renderer.camera), r = this.run.host.root;
    let on = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.2 && (!!line || chip > 0);
    // (a voice from the other street is heard without looking up)
    if (!on && s.who.across === 'over' && (line || chip)) { on = true; p.x = p.z < 1 ? Math.max(-1, Math.min(1, p.x)) * 0.5 : 0; p.y = 1; }
    b.classList.toggle('show', on);
    if (!on) return;
    if (line) put(this.barkText, line);
    this.barkText.hidden = !line;
    this.chip.hidden = !chip;
    if (chip) put(this.chip, HOW[chip]);
    // (inside the screen, whatever the width of the line)
    const w = b.offsetWidth / 2 + 8, W = r.clientWidth, x = (p.x + 1) / 2 * W;
    b.style.transform = `translate(${Math.max(w, Math.min(W - w, x)).toFixed(1)}px, ${Math.max(b.offsetHeight + 40, (1 - p.y) / 2 * r.clientHeight).toFixed(1)}px)`;
  }

  // --- a conversation ------------------------------------------------------------------------------

  open(name: Msg): void { put(this.name, name); this.box.classList.add('show'); }
  say(line: Msg, whole = false): void {
    this.line = line; this.full = msg(line); this.at = whole || reducedMotion() ? this.full.length : 0;
    this.text.textContent = this.full.slice(0, this.at);
    this.more.classList.toggle('on', this.at >= this.full.length);
  }
  /** Is the line all there? If not, it is now. */
  finish(): boolean {
    if (this.at >= this.full.length) return true;
    this.at = this.full.length; this.text.textContent = this.full; this.more.classList.add('on');
    return false;
  }
  update(dt: number): void {
    if (!this.line || this.at >= this.full.length) return;
    this.at = Math.min(this.full.length, this.at + dt * PACE * (this.full.charCodeAt(0) > 0x2e80 ? 0.6 : 1));
    this.text.textContent = this.full.slice(0, Math.floor(this.at));
    if (this.at >= this.full.length) this.more.classList.add('on');
  }
  shut(): void { this.box.classList.remove('show'); this.line = null; this.close(); }

  // --- what to ask, what to buy ------------------------------------------------------------------------

  get asking(): boolean { return !!this.over; }
  private panel(name: Msg, cancel: () => void): HTMLElement {
    this.close();
    this.box.classList.remove('show');
    const ov = this.over = el('div', 'overlay folk-over', this.run.host.root), p = el('div', 'mc-panel folk-panel', ov);
    p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
    putAttr(p, 'aria-label', name);
    txt('div', 'folk-name', p, name);
    this.onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
      const n = +e.key;
      if (n >= 1 && n <= 9) { const b = p.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[n - 1]; if (b) { e.preventDefault(); b.click(); } }
    };
    document.addEventListener('keydown', this.onKey, true);
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov) cancel(); });
    return p;
  }
  ask(name: Msg, last: Msg | null, list: Choice[]): void {
    const back = list.find((c) => c.back) ?? list[list.length - 1], p = this.panel(name, () => back.pick());
    if (last) txt('p', 'folk-last', p, last);
    const l = el('div', 'folk-asks', p);
    for (const c of list) key(l, c.label, c.pick, this.run.host.audio, c.wares ? 'go' : '');
    l.querySelector('button')?.focus({ preventScroll: true });
  }
  shop(name: Msg, goods: Good[], have: number, sold: (g: Good) => boolean, buy: (g: Good) => void, back: () => void): void {
    const p = this.panel(name, back), head = p.querySelector('.folk-name') as HTMLElement, atlas = this.run.host.renderer.sheet;
    const purse = el('span', 'folk-have', head);
    purse.append(buttonCanvas(16)); el('b', '', purse, String(have));
    const l = el('div', 'folk-goods', p);
    for (const g of goods) {
      const gone = sold(g), poor = have < g.price, b = el('button', `folk-good${gone ? ' gone' : poor ? ' poor' : ''}`, l);
      b.type = 'button'; b.disabled = gone;
      const pic = document.createElement('canvas');
      pic.width = pic.height = 32; pic.className = 'folk-pic';
      const c = pic.getContext('2d')!;
      if (g.item) c.drawImage(atlas.icon(g.item), 0, 0, 32, 32); else { c.scale(2, 2); g.draw?.(c); }
      b.append(pic);
      const w = el('span', 'folk-what', b);
      const n = txt('b', '', w, g.name ?? m(def(g.item!).label));
      if ((g.count ?? 1) > 1) n.dataset.n = `x${g.count}`;
      txt('small', '', w, g.line);
      const cost = el('span', 'folk-cost', b);
      if (gone) txt('i', '', cost, 'Sold'); else { cost.append(buttonCanvas(14)); el('b', '', cost, String(g.price)); }
      b.onclick = () => buy(g);
    }
    key(el('div', 'menu-row', p), 'Back', back, this.run.host.audio);
    (l.querySelector('button:not(:disabled)') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }
  close(): void {
    this.over?.remove(); this.over = null;
    if (this.onKey) { document.removeEventListener('keydown', this.onKey, true); this.onKey = null; }
  }

  dispose(): void { this.close(); this.off(); this.bark.remove(); this.box.remove(); }
}
