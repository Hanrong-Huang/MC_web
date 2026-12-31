// The sign of the ability in hand: beside the hotbar, or on a phone a round
// button beside jump. A ring runs down while it lasts and fills up while it
// rests; a small sign at its edge is the one that follows. Held, the key opens
// the wheel: one place, one move, always in the same spot. Only the direction
// counts, and the nearest place wins, however roughly the hand goes there.

import { bindingFor, keyMsg } from '../engine/Keybinds';
import { getControls, onControlsChange } from '../engine/ControlsSettings';
import { m, put, type Msg } from '../i18n';
import { el } from '../ui/dom';
import { touchUI } from '../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeControl, readScreen, type ControlId, type Spot } from '../ui/touchMath';
import { LIGHT, SIGN, css, drawSign, type SignId } from '../rifts/gate/signs';
import type { Abilities } from './Abilities';
import { ABILITIES, PLACES, placeAt, type AbilityId, type Move } from './ids';
import './abilities.css';

const SIGN_OF: Record<AbilityId, SignId> = { flip: 'city', brush: 'ink', rewind: 'clock', shrink: 'giant' };
/** this far from the middle a direction is one */
const DEAD = 14;
const light = (a: AbilityId, k = 1): string => css(LIGHT[SIGN_OF[a]], k);

/** the moves have signs of their own, in the lights of both abilities: a bell that comes
 *  down, a stroke of ink that runs back, a stroke with everything on it going up, somebody small on one, a gecko on a wall, one who stays and one who goes */
const JOINED: Record<string, string[]> = {
  'flip+rewind': ['.....b.....', '....bbb....', '...bbbbb...', '...bbbbb...', '...bbbbb...', '..bbbbbbb..', '..bbbbbbb..', '.bbbbbbbbb.', '.....b.....', 'a..a...a..a', '.a..aaa..a.'],
  'brush+rewind': ['....aaaa...', '..aaaa.....', '.aaa.......', '.aa....b...', 'aaa...bb...', 'aaa..bbb...', 'aaa...bb...', '.aa....b...', '.aaa.....a.', '..aaaaaaa..', '....aaa....'],
  'brush+shrink': ['bbb.....bbb', 'bb.......bb', 'b.b.....b.b', '...b...b...', '.....a.....', '....aaa....', '.....a.....', '....a.a....', '...........', '.aaaaaaaaa.', 'aaaaaaaaaaa'],
  'shrink+flip': ['bbbbbbbbbbb', '......b.b.b', '..aa..b....', '.aaaa.b....', 'a.aa.a.....', '..aa.......', '.aaaa......', 'a.aa.a.....', '...a.......', '...aa......', '....aa.....'],
  'rewind+shrink': ['...aaa.....', '...aaa.....', '....a......', '.aaaaaa....', 'a..aaa.a...', '...aaa.....', '...a.a...b.', '...a.a..bbb', '..aa.aa..b.', '........b.b', '...........'],
  'brush+flip': ['.....b.....', '....bbb....', '...bb.bb...', '..bb.b.bb..', '....bbb....', '...bb.bb...', '..bb...bb..', '...........', '.aaaaaaa...', 'aaaaaaaaaa.', '..aaaaaaaaa'],
};
function picture(ids: readonly AbilityId[], px: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, art = JOINED[ids.join('+')];
  c.width = c.height = SIGN * px;
  if (!art) drawSign(x, SIGN_OF[ids[0]], 0, 0, px, light(ids[0], 1.15));
  else art.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = light(ids[ch === 'a' ? 0 : 1], 1.15); x.fillRect(i * px, j * px, px, px); } }));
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
  private places: { box: HTMLElement; pic: HTMLElement; num: HTMLElement; name: HTMLElement; ids: string; secs: number }[] = [];
  private all: (Move | null)[] = [];
  private name: HTMLElement;
  private line: HTMLElement;
  private foot: HTMLElement;
  private mark: number | null = null;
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
    for (let i = 0; i < PLACES; i++) {
      const s = el('div', 'abi-place', this.disc), pic = el('span', 'abi-sign', s);
      s.style.setProperty('--at', `${i * 360 / PLACES}deg`);
      this.places.push({ box: s, pic, num: el('span', 'abi-wait', s), name: el('span', 'abi-what', s), ids: '', secs: -1 });
    }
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
  /** With two of them: use them together once, then pick another once. Each line stays until it is done. */
  private teach(dt: number, show: boolean): void {
    const { a } = this, n = a.learnt().length, step = n < 2 || a.taught > 1 ? -1 : a.taught;
    if (step < 0 || a.own() || (step === 1 && a.places().filter((q) => !!q).length < 2)) { if (this.lesson >= 0) { this.lesson = -1; this.cardT = 0; } return; }
    if (this.cardT > 0 && this.lesson < 0) return; // (first what was learnt)
    if (this.lesson !== step) {
      this.lesson = step; this.cardT = 26;
      const p = a.move()!, key = keyMsg(bindingFor('ability')), t = touchUI();
      if (step === 0) {
        if (p.ids.length < 2) { put(this.card, t ? m('You have two abilities now. Hold the button, slide to the one you want and let go') : m('You have two abilities now. Hold {key}, flick to the one you want and let go', { key })); return; }
        put(this.card, t ? m('Two abilities go together. Tap the button, and tap it again while the first one runs: {pair}. {line}', { pair: p.name, line: p.line }) : m('Two abilities go together. Press {key}, and {key} again while the first one runs: {pair}. {line}', { key, pair: p.name, line: p.line }));
      } else put(this.card, t ? m('To change, hold the button, slide towards another one and let go') : m('To change, hold {key}, flick the mouse towards another one and let go', { key }));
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
    const { a } = this, now = a.move();
    this.mark = null; this.all = a.places();
    this.places.forEach((q, i) => {
      const w = this.all[i], ids = w?.ids.join('+') ?? '';
      q.box.classList.toggle('none', !w);
      q.box.classList.toggle('alone', w?.ids.length === 1);
      q.box.classList.toggle('now', !!w && w === now || w?.ids.length === 1 && now?.ids.length === 1 && w.ids[0] === now.ids[0]);
      q.box.classList.remove('on');
      if (w && ids !== q.ids) { q.pic.replaceChildren(picture(w.ids, w.ids.length > 1 ? 3 : 2)); q.box.style.setProperty('--abi', light(w.ids[0])); }
      if (w) put(q.name, w.name);
      q.ids = ids; q.secs = -1;
    });
    this.waits();
    put(this.foot, a.on ? (touchUI() ? m('Slide to one. Let go here to end what runs') : m('Flick to one. Let go without moving to end what runs')) : touchUI() ? m('Slide to one and let go') : m('Flick to one and let go'));
    this.tell();
  }
  /** Which of them rest, and for how long. */
  private waits(): void {
    this.places.forEach((q, i) => {
      const w = this.all[i], n = w ? Math.ceil(Math.max(...w.ids.map((id) => this.a.rest[id]))) : 0;
      if (n === q.secs) return;
      q.secs = n; q.num.textContent = n > 0 ? String(n) : ''; q.box.classList.toggle('rests', n > 0);
    });
  }
  /** Which way the hand points, in pixels from the middle. */
  aim(x: number, y: number): void {
    const was = this.mark, now = Math.hypot(x, y) <= DEAD ? null : placeAt(Math.atan2(x, -y) * 180 / Math.PI, was, this.all);
    if (now === was) return;
    this.mark = now;
    this.places.forEach((q, i) => q.box.classList.toggle('on', now === i));
    if (now !== null) this.a.touched();
    this.tell();
  }
  pointed(): Move | null { return this.mark === null ? null : this.all[this.mark]; }
  private tell(): void {
    const c = this.pointed() ?? this.a.move();
    if (c) { put(this.name, c.name); put(this.line, c.line); }
  }

  // --- each frame ------------------------------------------------------------------------

  update(dt: number, show: boolean): void {
    const { a } = this, c = a.first;
    if (!c) return;
    if (a.open) this.waits();
    const on = a.on, own = a.own() === c, touch = touchUI(), face: readonly AbilityId[] = a.then && !own ? [c, a.then] : [c], key = face.join('+'), rest = on || own ? 0 : a.rest[c], b = on ? a.partner() : null;
    const small = a.unseen.hidden ? 'hid' : a.unseen.found > 0 ? 'found' : '';
    const ready = b && on!.age > 0.2 && !a.slam ? b : null;
    const state = `${show ? 1 : 0}${touch ? 1 : 0}${key}${on ? 1 : 0}${a.over ?? ''}${rest > 0 ? 'r' : ''}${ready ?? ''}${own ? 'o' : ''}${a.then ?? ''}${a.then && a.rest[a.then] > 0 ? 'q' : ''}${a.here ? '' : 'x'}${small}`;
    if (state !== this.drawn) {
      this.drawn = state;
      this.box.classList.toggle('shown', show); document.documentElement.classList.toggle('abi-up', show && touch);
      const l = this.btn.classList;
      l.toggle('tb', touch); l.toggle('tb-round', touch);
      l.toggle('on', !!on); l.toggle('spent', !on && rest > 0); l.toggle('cant', !on && rest <= 0 && !a.here && !own); l.toggle('chain', !!ready);
      this.btn.style.setProperty('--abi', light(on ? on.id : c));
      if (this.pic.dataset.a !== key) { this.pic.dataset.a = key; this.pic.replaceChildren(picture(face, 2)); }
      // the one that follows, once it may, or while it still rests
      const f = on ? (a.over ?? b) : a.then && rest <= 0 && a.rest[a.then] > 0 ? a.then : null;
      this.mini.classList.toggle('shown', !!f && !own); this.mini.classList.toggle('spent', !!f && !a.over && a.rest[f] > 0);
      if (f) { this.mini.style.setProperty('--abi', light(f)); if (this.mini.dataset.a !== f) { this.mini.dataset.a = f; this.mini.replaceChildren(picture([f], 1)); } }
      this.next.classList.toggle('shown', !!ready && show);
      if (ready) {
        const name: Msg = a.move()!.name;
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
