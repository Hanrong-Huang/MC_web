// The sign of the ability in hand: beside the hotbar, or on a phone a round
// button beside jump. A ring runs down while it lasts and fills up while it
// rests; a small sign at its edge is the one that follows. Held, the key opens
// the wheel: six places, one for each pair, always the same. Only the direction
// counts, and the half of the place you lean to is the one that goes first.

import { bindingFor, keyMsg } from '../engine/Keybinds';
import { getControls, onControlsChange } from '../engine/ControlsSettings';
import { m, put, type Msg } from '../i18n';
import { el } from '../ui/dom';
import { touchUI } from '../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeControl, readScreen, type ControlId, type Spot } from '../ui/touchMath';
import { LIGHT, SIGN, css, drawSign, type SignId } from '../rifts/gate/signs';
import type { Abilities } from './Abilities';
import { ABILITIES, PAIRS, pairOf, placeAt, type AbilityId } from './ids';
import './abilities.css';

const SIGN_OF: Record<AbilityId, SignId> = { flip: 'city', brush: 'ink', rewind: 'clock', shrink: 'giant' };
/** this far from the middle a direction is one */
const DEAD = 14;
const light = (a: AbilityId, k = 1): string => css(LIGHT[SIGN_OF[a]], k);

function picture(a: AbilityId, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIGN * px;
  drawSign(c.getContext('2d')!, SIGN_OF[a], 0, 0, px, light(a, 1.15));
  c.className = 'abi-pic';
  return c;
}

export class Badge {
  private box: HTMLElement;
  private btn: HTMLButtonElement;
  private ring: HTMLElement;
  private pic: HTMLElement;
  private mini: HTMLElement;
  private num: HTMLElement;
  private key: HTMLElement;
  private eye: HTMLElement;
  /** "R again: …", beside the badge while the second may follow */
  private next: HTMLElement;
  private disc: HTMLElement;
  private places: { box: HTMLElement; half: [HTMLElement, HTMLElement]; may: boolean }[] = [];
  private name: HTMLElement;
  private line: HTMLElement;
  private foot: HTMLElement;
  private mark: { i: number; half: number } | null = null;
  private off: (() => void)[] = [];
  private card: HTMLElement;
  private cardT = 0;
  private lesson = -1;
  private from = { x: 0, y: 0, id: -1 };
  /** what is drawn now, so that a frame without news writes nothing */
  private drawn = '';
  private deg = -1;
  private secs = -1;
  private carded = false;

  constructor(root: HTMLElement, private a: Abilities) {
    const box = this.box = el('div', 'abi hidden', root);
    const b = this.btn = el('button', 'abi-badge', box);
    b.type = 'button'; b.tabIndex = -1;
    this.ring = el('span', 'abi-ring', b);
    this.pic = el('span', 'abi-face', b);
    this.num = el('span', 'abi-num', b);
    this.mini = el('span', 'abi-mini', b);
    this.key = el('span', 'abi-key', b);
    this.eye = el('span', 'abi-eye', b);
    this.next = el('div', 'abi-next', box);
    this.disc = el('div', 'abi-wheel', box);
    const mid = el('div', 'abi-mid', this.disc);
    this.name = el('div', 'abi-name', mid); this.line = el('div', 'abi-line', mid);
    PAIRS.forEach((p, i) => {
      const s = el('div', 'abi-place', this.disc);
      s.style.setProperty('--at', `${i * 60}deg`);
      const half = p.ids.map((id, k) => { const h = el('span', `abi-half h${k}`, s); h.style.setProperty('--abi', light(id)); h.append(picture(id, 2)); return h; }) as [HTMLElement, HTMLElement];
      this.places.push({ box: s, half, may: false });
    });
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
    const place = (): void => this.place();
    this.off.push(onControlsChange(place), onTouchLayout(place), () => window.removeEventListener('resize', place));
    window.addEventListener('resize', place);
    place();
  }

  /** On a phone: over jump (over Use, if that is up). The mob button moves up for it. */
  private place(): void {
    const s = getControls(), scr = readScreen(), lay = getTouchLayout(), at = (id: ControlId): Spot => placeControl(id, scr, s, lay);
    const j = at('jump'), use = at('use'), ctx = at('ctx'), w = Math.max(56, j.w * 0.86), x = j.cx;
    const under = s.actionButtons && Math.abs(use.cx - x) < (use.w + w) / 2 ? use : j, y = under.cy - under.h / 2 - w / 2 - 12;
    const st = this.box.style;
    st.setProperty('--x', `${Math.round(x - w / 2)}px`); st.setProperty('--y', `${Math.round(y - w / 2)}px`); st.setProperty('--w', `${Math.round(w)}px`);
    // the words beside the button go to the side with more room
    this.box.classList.toggle('left', x < scr.w / 2);
    // the seconds stand over the button: leave them room too
    const top = y - w / 2 - 24, meet = Math.abs(ctx.cx - x) < (ctx.w + w) / 2 && ctx.cy - ctx.h / 2 < y + w / 2;
    document.documentElement.style.setProperty('--abi-lift', `${meet ? Math.round(Math.min(0, top - ctx.cy - ctx.h / 2)) : 0}px`);
  }

  /** Something else is in hand (`turned`: the badge goes round to show it). */
  draw(turned = false): void {
    this.box.classList.toggle('hidden', !this.a.first);
    put(this.key, keyMsg(bindingFor('ability')));
    this.drawn = '';
    if (turned) this.again('turn');
  }

  /** One was learnt: what it does and how to use it. The second one brings the short lesson. */
  hint(c: AbilityId): void {
    const what = ABILITIES[c];
    this.lesson = -1;
    put(this.card, touchUI() ? m('You learnt {ability}. Tap the button over jump. {line}', { ability: what.name, line: what.line }) : m('You learnt {ability}. Press {key}. {line}', { ability: what.name, key: keyMsg(bindingFor('ability')), line: what.line }));
    this.cardT = 9;
  }
  /** With two of them: use them together once, then pick a pair once. Each line stays until it is done. */
  private teach(dt: number, show: boolean): void {
    const { a } = this, n = a.learnt().length, step = n < 2 || a.taught > 1 || !a.chosen || !a.second || a.chosen === a.second ? -1 : a.taught;
    if (step < 0 || a.own() || (step === 1 && n < 3)) { if (this.lesson >= 0) { this.lesson = -1; this.cardT = 0; } return; }
    if (this.cardT > 0 && this.lesson < 0) return; // (first what was learnt)
    if (this.lesson !== step) {
      this.lesson = step; this.cardT = 26;
      const c = a.chosen!, d = a.second!, p = pairOf(c, d), key = keyMsg(bindingFor('ability')), t = touchUI();
      if (step === 0) {
        if (p.kind === 'not') { put(this.card, t ? m('You have two abilities now. Hold the button and slide to a pair to pick what comes first') : m('You have two abilities now. Hold {key} and flick to a pair to pick what comes first', { key })); return; }
        put(this.card, t ? m('Two abilities go together. Tap the button, and tap it again while the first one runs: {pair}. {line}', { pair: p.name, line: p.line }) : m('Two abilities go together. Press {key}, and {key} again while the first one runs: {pair}. {line}', { key, pair: p.name, line: p.line }));
      } else put(this.card, t ? m('Hold the button and slide towards another pair, then let go. The half you slide to goes first') : m('Hold {key}, flick the mouse towards another pair and let go. The half you flick to goes first', { key }));
    }
    // (put away for now: it comes back in another world, or once more is learnt)
    if (show && this.cardT <= dt && this.cardT > 0) a.taught = Math.max(a.taught, step);
  }

  private again(c: string): void { this.btn.classList.remove(c); void this.btn.offsetWidth; this.btn.classList.add(c); }
  kick(): void { this.btn.classList.remove('turn'); this.again('kick'); }
  dud(): void { this.again('dud'); }

  // --- the wheel ---------------------------------------------------------------------

  wheel(open: boolean): void {
    this.disc.classList.toggle('show', open); document.documentElement.classList.toggle('abi-open', open);
    if (!open) return;
    const { a } = this, l = a.learnt();
    this.mark = null;
    PAIRS.forEach((p, i) => {
      const q = this.places[i];
      q.may = p.ids.every((id) => l.includes(id));
      q.box.classList.toggle('dark', !q.may);
      q.box.classList.toggle('now', q.may && p.ids.includes(a.chosen!) && p.ids.includes(a.second!));
      q.box.classList.remove('on');
      p.ids.forEach((id, k) => { q.half[k].classList.toggle('gone', !l.includes(id)); q.half[k].classList.toggle('one', q.may && a.chosen === id && p.ids.includes(a.second!)); });
    });
    put(this.foot, a.on ? (touchUI() ? m('Slide to a pair. Let go here to end what runs') : m('Flick to a pair. Let go without moving to end what runs')) : touchUI() ? m('Slide to a pair and let go') : m('Flick to a pair and let go'));
    this.tell();
  }
  /** Which way the hand points, in pixels from the middle. */
  aim(x: number, y: number): void {
    const was = this.mark, now = Math.hypot(x, y) <= DEAD ? null : placeAt(Math.atan2(x, -y) * 180 / Math.PI, was, (i) => this.places[i].may);
    if (now?.i === was?.i && now?.half === was?.half) return;
    this.mark = now;
    this.places.forEach((q, i) => {
      const on = now?.i === i;
      q.box.classList.toggle('on', on);
      q.half.forEach((h, k) => h.classList.toggle('one', on ? now!.half === k : !now && q.box.classList.contains('now') && PAIRS[i].ids[k] === this.a.chosen));
    });
    this.tell();
  }
  pointed(): { first: AbilityId; second: AbilityId } | null {
    const k = this.mark;
    return k ? { first: PAIRS[k.i].ids[k.half], second: PAIRS[k.i].ids[1 - k.half] } : null;
  }
  private tell(): void {
    const c = this.pointed() ?? (this.a.chosen && this.a.second ? { first: this.a.chosen, second: this.a.second } : null);
    if (!c || c.first === c.second) return;
    const p = pairOf(c.first, c.second);
    put(this.name, p.kind === 'own' ? p.name : m('{a}, then {b}', { a: ABILITIES[c.first].name, b: ABILITIES[c.second].name }));
    put(this.line, p.line);
  }

  // --- each frame ------------------------------------------------------------------------

  update(dt: number, show: boolean): void {
    const { a } = this, c = a.first;
    if (!c) return;
    const on = a.on, own = a.own() === c, touch = touchUI(), face = on ? on.id : c, rest = on || own ? 0 : a.rest[c], b = on ? a.partner() : null;
    const small = a.unseen.hidden ? 'hid' : a.unseen.found > 0 ? 'found' : '';
    const ready = b && on!.age > 0.2 && !a.slam ? b : null;
    const state = `${show ? 1 : 0}${touch ? 1 : 0}${face}${on ? 1 : 0}${a.over ?? ''}${rest > 0 ? 'r' : ''}${ready ?? ''}${own ? 'o' : ''}${a.then ?? ''}${a.then && a.rest[a.then] > 0 ? 'q' : ''}${a.here ? '' : 'x'}${small}`;
    if (state !== this.drawn) {
      this.drawn = state;
      this.box.classList.toggle('shown', show); document.documentElement.classList.toggle('abi-up', show && touch);
      const l = this.btn.classList;
      l.toggle('tb', touch); l.toggle('tb-round', touch);
      l.toggle('on', !!on); l.toggle('spent', !on && rest > 0); l.toggle('cant', !on && rest <= 0 && !a.here && !own); l.toggle('chain', !!ready);
      this.btn.style.setProperty('--abi', light(face));
      if (this.pic.dataset.a !== face) { this.pic.dataset.a = face; this.pic.replaceChildren(picture(face, 2)); }
      // the one that follows
      const f = on ? (a.over ?? b) : a.then;
      this.mini.classList.toggle('shown', !!f && !own); this.mini.classList.toggle('spent', !!f && !a.over && a.rest[f] > 0);
      if (f) { this.mini.style.setProperty('--abi', light(f)); if (this.mini.dataset.a !== f) { this.mini.dataset.a = f; this.mini.replaceChildren(picture(f, 1)); } }
      this.next.classList.toggle('shown', !!ready && show);
      if (ready) {
        const p = pairOf(on!.id, ready), name: Msg = p.kind === 'own' ? p.name : ABILITIES[ready].name;
        put(this.next, touch ? m('Tap again: {name}', { name }) : m('{key} again: {name}', { key: keyMsg(bindingFor('ability')), name }));
      }
      this.eye.className = `abi-eye ${small}`;
      this.deg = this.secs = -1;
    }
    const k = on ? on.t / on.total : rest > 0 ? 1 - rest / a.restOf[c] : 1, deg = Math.round(k * 90) * 4, secs = on ? (on.id === 'rewind' || a.slam ? 0 : Math.ceil(on.t)) : Math.ceil(rest);
    if (deg !== this.deg) { this.deg = deg; this.ring.style.setProperty('--p', `${deg}deg`); }
    if (secs !== this.secs) { this.secs = secs; this.num.textContent = secs > 0 ? String(secs) : ''; }
    this.teach(dt, show);
    if (this.cardT > 0 && show) this.cardT -= dt;
    const card = show && this.cardT > 0;
    if (card !== this.carded) { this.carded = card; this.card.classList.toggle('hidden', !card); document.documentElement.classList.toggle('abi-card', card); }
  }

  dispose(): void { for (const f of this.off) f(); this.box.remove(); document.documentElement.classList.remove('abi-up', 'abi-card', 'abi-open'); }
}
