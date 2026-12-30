// The sign of the chosen ability on the screen: beside the hotbar, or on a phone
// a round button beside jump. A ring runs down while it lasts and fills up while
// it rests. Held, a small wheel opens to choose another.

import { bindingFor, keyMsg } from '../engine/Keybinds';
import { getControls, onControlsChange } from '../engine/ControlsSettings';
import { m, put } from '../i18n';
import { el } from '../ui/dom';
import { touchUI } from '../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeControl, readScreen, type ControlId, type Spot } from '../ui/touchMath';
import { LIGHT, SIGN, css, drawSign, type SignId } from '../rifts/gate/signs';
import type { Abilities } from './Abilities';
import { ABILITIES, type AbilityId } from './ids';
import './abilities.css';

const SIGN_OF: Record<AbilityId, SignId> = { flip: 'city', brush: 'ink', rewind: 'clock', shrink: 'giant' };
/** places on the wheel: up, right, down, left */
const AT: Record<AbilityId, [number, number]> = { flip: [0, -1], brush: [1, 0], rewind: [0, 1], shrink: [-1, 0] };
const DEAD = 16;

function picture(a: AbilityId, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIGN * px;
  drawSign(c.getContext('2d')!, SIGN_OF[a], 0, 0, px, css(LIGHT[SIGN_OF[a]], 1.15));
  c.className = 'abi-pic';
  return c;
}

export class Badge {
  private box: HTMLElement;
  private btn: HTMLButtonElement;
  private ring: HTMLElement;
  private pic: HTMLElement;
  private num: HTMLElement;
  private key: HTMLElement;
  private two: HTMLButtonElement;
  private twoPic: HTMLElement;
  private disc: HTMLElement;
  private spots = new Map<AbilityId, HTMLElement>();
  private name: HTMLElement;
  private line: HTMLElement;
  private foot: HTMLElement;
  private mark: AbilityId | null = null;
  private off: (() => void)[] = [];
  private card: HTMLElement;
  private cardT = 0;
  private from = { x: 0, y: 0, id: -1 };
  /** what is drawn now, so that a frame without news writes nothing */
  private drawn = '';
  private deg = -1;
  private secs = -1;

  constructor(root: HTMLElement, private a: Abilities) {
    const box = this.box = el('div', 'abi hidden', root);
    const b = this.btn = el('button', 'abi-badge', box);
    b.type = 'button'; b.tabIndex = -1;
    this.ring = el('span', 'abi-ring', b);
    this.pic = el('span', 'abi-face', b);
    this.num = el('span', 'abi-num', b);
    this.key = el('span', 'abi-key', b);
    const t = this.two = el('button', 'abi-two', box);
    t.type = 'button'; t.tabIndex = -1;
    this.twoPic = el('span', 'abi-face', t);
    this.disc = el('div', 'abi-wheel', box);
    const mid = el('div', 'abi-mid', this.disc);
    this.name = el('div', 'abi-name', mid); this.line = el('div', 'abi-line', mid);
    this.foot = el('div', 'abi-foot', this.disc);
    this.card = el('div', 'hint-card mc-panel abi-hint hidden', box);
    this.card.setAttribute('role', 'status');
    b.addEventListener('pointerdown', (e) => {
      if (!touchUI()) return;
      e.preventDefault(); e.stopPropagation();
      this.from = { x: e.clientX, y: e.clientY, id: e.pointerId };
      try { b.setPointerCapture?.(e.pointerId); } catch { /* a made-up finger */ }
      b.classList.add('down');
      a.press(true);
    });
    b.addEventListener('pointermove', (e) => { if (e.pointerId === this.from.id) a.slide(e.clientX - this.from.x, e.clientY - this.from.y); });
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { if (this.from.id < 0) return; this.from.id = -1; b.classList.remove('down'); a.release(); });
    t.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); a.pair(); });
    const place = (): void => this.place();
    this.off.push(onControlsChange(place), onTouchLayout(place), () => window.removeEventListener('resize', place));
    window.addEventListener('resize', place);
    place();
  }

  /** On a phone: over jump (over Use, if that is up), the second one over the last-item button. The mob button moves up for it. */
  private place(): void {
    const s = getControls(), scr = readScreen(), lay = getTouchLayout(), at = (id: ControlId): Spot => placeControl(id, scr, s, lay);
    const j = at('jump'), use = at('use'), sw = at('swap'), ctx = at('ctx'), w = Math.max(56, j.w * 0.86), x = j.cx;
    const under = s.actionButtons && Math.abs(use.cx - x) < (use.w + w) / 2 ? use : j, y = under.cy - under.h / 2 - w / 2 - 12;
    const put_ = (e: HTMLElement, cx: number, cy: number, size: number): void => { e.style.setProperty('--x', `${Math.round(cx - size / 2)}px`); e.style.setProperty('--y', `${Math.round(cy - size / 2)}px`); e.style.setProperty('--w', `${Math.round(size)}px`); };
    put_(this.btn, x, y, w);
    if (s.actionButtons) put_(this.two, x + (x > scr.w / 2 ? -1 : 1) * (w / 2 + 34), y - 44, 48); else put_(this.two, sw.cx, sw.cy - sw.h / 2 - 34, 48);
    // the seconds stand over the button: leave them room too
    const top = y - w / 2 - 24, meet = Math.abs(ctx.cx - x) < (ctx.w + w) / 2 && ctx.cy - ctx.h / 2 < y + w / 2;
    document.documentElement.style.setProperty('--abi-lift', `${meet ? Math.round(Math.min(0, top - ctx.cy - ctx.h / 2)) : 0}px`);
  }

  /** Another one is chosen, or learnt. */
  draw(): void {
    const { a } = this, c = a.chosen;
    this.box.classList.toggle('hidden', !c);
    if (!c) return;
    this.pic.replaceChildren(picture(c, 2));
    this.btn.style.setProperty('--abi', css(LIGHT[SIGN_OF[c]]));
    put(this.key, keyMsg(bindingFor('ability')));
    this.drawn = '';
  }

  /** One was learnt: what it does and how to use it. */
  hint(c: AbilityId): void {
    const what = ABILITIES[c];
    put(this.card, touchUI() ? m('You learnt {ability}. Tap the button over jump. {line}', { ability: what.name, line: what.line }) : m('You learnt {ability}. Press {key}. {line}', { ability: what.name, key: keyMsg(bindingFor('ability')), line: what.line }));
    this.cardT = 9;
  }

  kick(): void { this.btn.classList.remove('kick'); void this.btn.offsetWidth; this.btn.classList.add('kick'); this.drawn = ''; }
  dud(): void { this.btn.classList.remove('dud'); void this.btn.offsetWidth; this.btn.classList.add('dud'); }

  // --- the wheel ---------------------------------------------------------------------

  wheel(open: boolean): void {
    this.disc.classList.toggle('show', open);
    if (!open) return;
    const { a } = this;
    for (const s of this.spots.values()) s.remove();
    this.spots.clear();
    for (const id of a.learnt()) {
      const s = el('div', 'abi-spot', this.disc), [x, y] = AT[id];
      s.style.setProperty('--dx', String(x)); s.style.setProperty('--dy', String(y)); s.style.setProperty('--abi', css(LIGHT[SIGN_OF[id]]));
      s.append(picture(id, 3));
      if (id === a.chosen) el('span', 'abi-no', s, '1'); else if (id === a.second) el('span', 'abi-no', s, '2');
      this.spots.set(id, s);
    }
    put(this.foot, touchUI() ? m('Slide to one and let go') : m('Move the mouse and let go. With sneak held you pick the second one'));
    this.mark = null;
    this.tell(a.chosen);
  }
  /** Which way the hand points, in pixels from the middle. */
  aim(x: number, y: number): void {
    let best: AbilityId | null = null;
    if (Math.hypot(x, y) > DEAD) { let d = 0.3; for (const id of this.spots.keys()) { const v = (AT[id][0] * x + AT[id][1] * y) / Math.hypot(x, y); if (v > d) { d = v; best = id; } } }
    if (best === this.mark) return;
    this.mark = best;
    for (const [id, s] of this.spots) s.classList.toggle('on', id === best);
    this.tell(best ?? this.a.chosen);
  }
  pointed(): AbilityId | null { return this.mark; }
  private tell(id: AbilityId | null): void { if (id) { put(this.name, ABILITIES[id].name); put(this.line, ABILITIES[id].line); } }

  // --- each frame ------------------------------------------------------------------------

  update(dt: number, show: boolean): void {
    const { a } = this, c = a.chosen;
    if (!c) return;
    const on = a.on, own = a.own() === c, touch = touchUI(), rest = own ? 0 : a.rest[c], two = touch && show ? a.partner() : null;
    const state = `${show ? 1 : 0}${touch ? 1 : 0}${on ? on.id : ''}${a.over ?? ''}${rest > 0 ? 'r' : ''}${two ?? ''}${own ? 'o' : ''}`;
    if (state !== this.drawn) {
      this.drawn = state;
      this.box.classList.toggle('shown', show); document.documentElement.classList.toggle('abi-up', show && touch);
      this.btn.classList.toggle('tb', touch); this.btn.classList.toggle('tb-round', touch);
      this.btn.classList.toggle('on', !!on);
      this.btn.classList.toggle('spent', !on && rest > 0);
      this.two.classList.toggle('shown', !!two);
      if (two) { this.twoPic.replaceChildren(picture(two, 2)); this.two.classList.toggle('spent', a.rest[two] > 0); }
      this.deg = this.secs = -1;
    }
    const k = on ? on.t / on.total : rest > 0 ? 1 - rest / a.restOf[c] : 1, deg = Math.round(k * 90) * 4, secs = on ? Math.ceil(on.t) : Math.ceil(rest);
    if (deg !== this.deg) { this.deg = deg; this.ring.style.setProperty('--p', `${deg}deg`); }
    if (secs !== this.secs) { this.secs = secs; this.num.textContent = secs > 0 ? String(secs) : ''; }
    if (this.cardT > 0) { if (show) this.cardT -= dt; this.card.classList.toggle('hidden', !show || this.cardT <= 0); }
  }

  dispose(): void { for (const f of this.off) f(); this.box.remove(); document.documentElement.classList.remove('abi-up'); }
}

