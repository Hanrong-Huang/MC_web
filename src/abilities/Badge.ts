// The sign of the ability in hand: beside the hotbar, or on a phone a round
// button over jump. A ring runs down while it lasts and fills up while it
// rests; a small sign at its edge is the one that follows. Held, the key opens
// the wheel: one place, one move, always in the same spot. Only the direction
// counts, and the nearest place wins, however roughly the hand goes there.

import { bindingFor, keyMsg } from '../engine/Keybinds';
import { getControls, onControlsChange } from '../engine/ControlsSettings';
import { m, put, type Msg } from '../i18n';
import { el } from '../ui/dom';
import { touchUI } from '../ui/TouchControls';
import { controlShown, getTouchLayout, onTouchLayout, placeControl, placeExtras, readScreen } from '../ui/touchMath';
import { LIGHT, SIGN, css, drawSign, type SignId } from '../rifts/gate/signs';
import type { Abilities } from './Abilities';
import { ABILITIES, PLACES, idOf, placeAt, type AbilityId, type Move } from './ids';
import { Scene } from './Scenes';
import { reducedMotion } from '../engine/ease';
import './abilities.css';

const SIGN_OF: Record<AbilityId, SignId> = { flip: 'city', brush: 'ink', rewind: 'clock', shrink: 'giant' };
/** this far from the middle a direction is one */
const DEAD = 22;
/** whether the pictures of the moves are open at the wheel (as it was left) */
const HELP = 'harocraft.moves.shown';
const helped = (): boolean => { try { return localStorage.getItem(HELP) === '1'; } catch { return false; } };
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
export function picture(ids: readonly AbilityId[], px: number): HTMLCanvasElement {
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
  private presses: HTMLElement;
  private scene = new Scene();
  /** the wheel is up only to show a sign on its way to its place: how long still */
  private showing = 0;
  /** the place a lesson asks for */
  want: Move | null = null;
  private foot: HTMLElement;
  private mark: number | null = null;
  private off: (() => void)[] = [];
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
    this.mini = el('span', 'abi-mini', b);
    this.key = el('span', 'abi-key', b);
    this.eye = el('span', 'abi-eye', b);
    this.next = el('div', 'abi-next', box);
    this.disc = el('div', 'abi-wheel', box);
    const ask = el('button', 'abi-ask', this.disc); ask.type = 'button'; ask.tabIndex = -1; ask.textContent = '?'; ask.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.help(); });
    const mid = el('div', 'abi-mid mc-panel', this.disc);
    this.name = el('div', 'abi-name', mid); mid.append(this.scene.canvas); this.presses = el('div', 'abi-keys', mid); this.line = el('div', 'abi-line', mid);
    for (let i = 0; i < PLACES; i++) {
      const s = el('div', 'abi-place', this.disc), pic = el('span', 'abi-sign', s);
      s.style.setProperty('--at', `${i * 360 / PLACES}deg`);
      this.places.push({ box: s, pic, num: el('span', 'abi-wait', s), name: el('span', 'abi-what', s), ids: '', secs: -1 });
    }
    this.foot = el('div', 'abi-foot', this.disc);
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

  /** On a phone: over Sneak, or over Jump where there is no Attack button. The mob button moves up for it. */
  private place(): void {
    const s = getControls(), scr = readScreen(), lay = getTouchLayout(), ctx = placeControl('ctx', scr, s, lay), p = placeExtras(['power'], scr, s, lay).power!, w = p.w, x = p.cx, y = p.cy;
    const st = this.box.style;
    st.setProperty('--x', `${Math.round(x - w / 2)}px`); st.setProperty('--y', `${Math.round(y - w / 2)}px`); st.setProperty('--w', `${Math.round(w)}px`);
    // the words beside the button go to the side with more room
    this.box.classList.toggle('left', x < scr.w / 2);
    // (and past whatever stands between)
    const l = x < scr.w / 2, by = (['sneak', 'swap', 'attack', 'use', 'ctx'] as const).filter((id) => controlShown(id, s)).map((id) => placeControl(id, scr, s, lay)).filter((q) => Math.abs(q.cy - y) < q.h / 2 + 16 && Math.abs(q.cx - x) < 130 && q.cx > x === l);
    st.setProperty('--say', `${Math.round(l ? Math.max(x + w / 2 + 14, ...by.map((q) => q.cx + q.w / 2 + 12)) : Math.min(x - w / 2 - 8, ...by.map((q) => q.cx - q.w / 2 - 12)))}px`);
    // the seconds stand over the button: leave them room too
    const top = y - w / 2 - 38, meet = Math.abs(ctx.cx - x) < (ctx.w + w) / 2 && ctx.cy - ctx.h / 2 < y + w / 2;
    document.documentElement.style.setProperty('--abi-lift', `${meet ? Math.round(Math.min(0, top - ctx.cy - ctx.h / 2)) : 0}px`);
  }

  /** Something else is in hand (`turned`: the badge goes round to show it). */
  draw(turned = false): void {
    this.box.classList.toggle('hidden', !this.a.first);
    put(this.key, keyMsg(bindingFor('ability')));
    this.drawn = '';
    if (turned) this.again('turn');
  }

  private again(c: string): void { this.btn.classList.remove(c); void this.btn.offsetWidth; this.btn.classList.add(c); }
  kick(): void { this.btn.classList.remove('turn'); this.again('kick'); }
  dud(): void { this.again('dud'); }

  // --- the wheel ---------------------------------------------------------------------

  /** `quick`: only the place that is pointed at shows, until the hand waits (draw_). */
  wheel(open: boolean, quick = false): void {
    this.showing = 0;
    this.disc.classList.toggle('show', open); this.disc.classList.toggle('quick', open && quick); this.disc.classList.toggle('help', this.shows); document.documentElement.classList.toggle('abi-open', open && !quick);
    if (!open) return;
    const { a } = this, now = a.move();
    this.mark = null; this.all = a.places(); this.at_.x = this.at_.y = this.at_.turn = 0;
    this.places.forEach((q, i) => {
      const w = this.all[i], ids = w?.ids.join('+') ?? '';
      q.box.classList.toggle('none', !w);
      q.box.classList.toggle('alone', w?.ids.length === 1);
      q.box.classList.toggle('now', !!w && w === now || w?.ids.length === 1 && now?.ids.length === 1 && w.ids[0] === now.ids[0]);
      q.box.classList.remove('on', 'coming');
      q.box.classList.toggle('want', !!w && !!this.want && idOf(w) === idOf(this.want));
      if (w && ids !== q.ids) { q.pic.replaceChildren(picture(w.ids, w.ids.length > 1 ? 4 : 3)); q.box.style.setProperty('--abi', light(w.ids[0])); }
      if (w) put(q.name, w.name);
      q.ids = ids; q.secs = -1;
    });
    this.waits();
    if (touchUI()) this.foot.textContent = ''; else put(this.foot, m('{key}: what they do', { key: keyMsg(bindingFor('tip')) }));
    this.tell();
  }
  /** What was picked last needs no saying any more. */
  hush(): void { if (this.said > 0) { this.said = 0; this.next.classList.remove('shown', 'picked'); this.drawn = ''; } }
  /** (picked before the wheel was there at all) */
  ready_(): void { this.all = this.a.places(); this.mark = null; this.at_.x = this.at_.y = this.at_.turn = 0; }
  draw_(): void { if (!this.disc.classList.contains('quick')) return; this.disc.classList.remove('quick'); document.documentElement.classList.add('abi-open'); }
  private shows = helped();
  /** What the moves do: opened and shut by hand, and it stays as it was left. */
  help(): void {
    this.shows = !this.shows; this.disc.classList.toggle('help', this.shows); this.draw_(); this.tell();
    try { localStorage.setItem(HELP, this.shows ? '1' : '0'); } catch { /* not kept */ }
  }
  /** What was picked, beside the badge for a moment. */
  say(q: Move): void { this.said = 1.3; put(this.next, q.name); this.next.classList.add('shown', 'picked'); }
  private said = 0;
  /** One is learnt: its sign flies from the middle to the place where it will always be. */
  enter(q: Move): void {
    const from = this.want; this.want = null; this.wheel(true); this.want = from;
    this.showing = 1.6; this.disc.classList.remove('help');
    const i = q.at, box = this.places[i].box;
    this.foot.textContent = '';
    if (reducedMotion()) { box.classList.add('on'); return; }
    box.classList.add('coming');
    const u = i * Math.PI * 2 / PLACES, fly = el('span', 'abi-fly', this.disc); fly.append(picture(q.ids, 5));
    fly.style.setProperty('--dx', String(Math.sin(u))); fly.style.setProperty('--dy', String(-Math.cos(u)));
    let there = false; const land = (): void => { if (there) return; there = true; fly.remove(); box.classList.remove('coming'); if (this.showing > 0) { box.classList.add('on'); this.a.landedSign(); } };
    fly.addEventListener('animationend', land); this.land = land; this.landT = 1.05; // (an animation that never ran leaves nothing behind)
  }
  private land: (() => void) | null = null; private landT = 0;
  get busy(): boolean { return this.showing > 0; }
  /** Which of them rest, and for how long. */
  private waits(): void {
    this.places.forEach((q, i) => {
      const w = this.all[i], n = w ? Math.ceil(Math.max(...w.ids.map((id) => this.a.rest[id]))) : 0;
      if (n === q.secs) return;
      q.secs = n; q.num.textContent = n > 0 ? String(n) : ''; q.box.classList.toggle('rests', n > 0);
    });
  }
  /** Which way the hand points, in pixels from the middle. */
  private at_ = { x: 0, y: 0, turn: 0, t: 0 };
  aim(x: number, y: number, dead = DEAD): void {
    // (which way round the hand is going, by what it did in the last moments; a tremble is none)
    const l = this.at_, far = Math.hypot(x, y), gone = far > 1 ? (x * (y - l.y) - y * (x - l.x)) / far : 0;
    if (far <= dead) l.turn = 0; else if (Math.abs(gone) > 0.2) l.turn = l.turn * 0.75 + gone;
    l.x = x; l.y = y;
    const was = this.mark, now = far <= dead ? null : placeAt(Math.atan2(x, -y) * 180 / Math.PI, was, this.all, Math.max(-8, Math.min(8, l.turn * 2.5)), (i) => this.all[i]!.ids.some((id) => this.a.rest[id] > 0), performance.now() - l.t > 120 ? undefined : 2); // (in a flick nothing sticks yet)
    if (now === was) return;
    this.mark = now; l.t = performance.now();
    this.places.forEach((q, i) => q.box.classList.toggle('on', now === i));
    if (now !== null) this.a.touched();
    this.tell();
  }
  pointed(): Move | null { return this.mark === null ? null : this.all[this.mark]; }
  private tell(): void { const c = this.pointed() ?? this.a.move(); if (c && this.shows) this.fill(c); }
  /** The middle: what it is called, what it looks like, what to press, what comes of it. */
  private fill(c: Move): void {
    const t = touchUI(), cap = (n: number): void => { if (t) return; for (let i = 0; i < n; i++) put(el('kbd', '', this.presses), keyMsg(bindingFor('ability'))); }, two = c.ids.length > 1;
    put(this.name, c.name); put(this.line, c.line); this.scene.show(c.ids);
    this.presses.replaceChildren();
    cap(1); put(el('span', '', this.presses), t && two ? m('Tap once: {name}', { name: ABILITIES[c.ids[0]].name }) : t ? m('Tap once') : two ? ABILITIES[c.ids[0]].name : m('once'));
    if (two) { cap(2); put(el('span', 'both', this.presses), t ? m('Twice: {name}', { name: c.name }) : c.name); }
  }

  // --- each frame ------------------------------------------------------------------------

  update(dt: number, show: boolean): void {
    const { a } = this, c = a.first;
    if (!c) return;
    if (a.open || this.showing > 0) this.waits();
    if (this.shows && a.open) this.scene.play(dt / Math.max(0.2, a.pace), reducedMotion());
    if (this.said > 0 && (this.said -= dt) <= 0) { this.next.classList.remove('shown', 'picked'); this.drawn = ''; }
    if (this.land && (this.landT -= dt) <= 0) { this.land(); this.land = null; }
    if (this.showing > 0 && !a.open && (this.showing -= dt) <= 0) this.wheel(false);
    const on = a.on, own = a.own() === c, touch = touchUI(), face: readonly AbilityId[] = a.then && !own ? [c, a.then] : [c], key = face.join('+'), rest = on || own ? 0 : a.rest[c], b = on ? a.partner() : null;
    const small = a.unseen.hidden ? 'hid' : a.unseen.found > 0 ? 'found' : '';
    const ready = b && on!.age > 0.2 && !a.slam ? b : null;
    const state = `${show ? 1 : 0}${touch ? 1 : 0}${key}${on ? 1 : 0}<${a.over ?? ''}>${rest > 0 ? 'r' : ''}${ready ?? ''}${own ? 'o' : ''}${a.then ?? ''}${a.then && a.rest[a.then] > 0 ? 'q' : ''}${a.here ? '' : 'x'}${small}`;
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
      if (ready) { this.said = 0; this.next.classList.remove('picked'); }
      if (this.said <= 0) this.next.classList.toggle('shown', !!ready && show);
      if (ready) {
        const name: Msg = a.move()!.name;
        put(this.next, touch ? m('Tap again: {name}', { name }) : m('{key} again: {name}', { key: keyMsg(bindingFor('ability')), name }));
      }
      this.eye.className = `abi-eye ${small}`;
      this.deg = this.secs = -1;
    }
    const k = on ? on.t / on.total : rest > 0 ? 1 - rest / a.restOf[c] : 1, deg = Math.round(k * 90) * 4, secs = on ? ((on.id === 'rewind' && !a.over) || a.slam ? 0 : Math.ceil(on.t)) : Math.ceil(rest);
    if (deg !== this.deg) { this.deg = deg; this.ring.style.setProperty('--p', `${(deg / 3.6).toFixed(0)}%`); }
    if (secs !== this.secs) { this.secs = secs; this.num.textContent = secs > 0 ? String(secs) : ''; }
  }

  dispose(): void { for (const f of this.off) f(); this.box.remove(); document.documentElement.classList.remove('abi-up', 'abi-open'); }
}
