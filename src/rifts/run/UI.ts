// What a rift puts on the screen: its name on entering, the names of its parts,
// one hint at a time (at the place it is about), and on a phone the ability
// button beside jump.

import { Vector3 } from 'three';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { getControls, onControlsChange } from '../../engine/ControlsSettings';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { hudStack } from '../../ui/hudStack';
import { icon } from '../../ui/icons';
import { touchUI } from '../../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeControl, readScreen } from '../../ui/touchMath';
import { Guide } from './Guide';
import type { Cue } from './Level';
import type { Run } from './Run';
import './rifts.css';

/** a hint is large for this long, then a small line until it is done; no headway
 *  for this long (or falling again) and it is large once more */
const LARGE = 14, STUCK = 28;
/** one that no longer fits the moment stays this much longer, to be read */
const LINGER = 2.5;

export class RiftUI {
  private box: HTMLElement;
  private big: HTMLElement;
  private name: HTMLElement;
  private sub: HTMLElement;
  private hint: HTMLElement;
  private btn: HTMLButtonElement;
  private glyph: HTMLElement;
  private dot: HTMLElement;
  private spot = new Vector3();
  private cue: Cue | null = null;
  private done = new Set<string>();
  /** seconds the hint has been up, and since the player last got anywhere */
  private up = 0; private still = 0;
  private lost = 0;
  private falls = 0;
  private from = { x: 0, y: 0, z: 0 };
  private text!: HTMLElement; private foot!: HTMLElement;
  /** put away by the player: until this hint is done or asked for again */
  private hushed = '';
  private said: Cue | null = null;
  private rest = 1.5;
  private titleT = 0;
  private bar: HTMLElement | null = null;
  private barName!: HTMLElement;
  private barFill!: HTMLElement;
  private off: (() => void)[] = [];
  readonly guide: Guide;

  constructor(private run: Run) {
    const box = this.box = el('div', 'rift-ui', run.host.root);
    this.big = el('div', 'rift-title', box);
    this.name = el('div', 'rift-name', this.big);
    this.sub = el('div', 'rift-part', this.big);
    // (among what the main HUD says, so that nothing lies on anything else)
    this.hint = el('div', 'hint-card rift-tip mc-panel hidden', hudStack(run.host.root, 'mid'));
    this.hint.setAttribute('role', 'status');
    this.hint.appendChild(icon('tip', 0, 'hint-ico'));
    const col = el('div', 'hint-col', this.hint);
    this.text = el('div', 'hint-text', col); this.foot = el('div', 'hint-foot', col);
    this.guide = new Guide(run, box);
    const b = this.btn = el('button', 'tb tb-round rift-ability', box);
    b.type = 'button';
    b.setAttribute('aria-label', 'R');
    el('span', 'rift-ring', b); this.glyph = el('span', 'rift-glyph', b);
    this.dot = el('div', 'rift-aim', box);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); run.ability(); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('down'));
    const place = (): void => this.place();
    this.off.push(onControlsChange(place), onTouchLayout(place), () => window.removeEventListener('resize', place));
    window.addEventListener('resize', place);
    place();
  }

  /** Beside jump, on the side the thumb comes from. */
  private place(): void {
    const s = getControls(), scr = readScreen(), j = placeControl('jump', scr, s, getTouchLayout()), w = Math.max(56, j.w * 0.86);
    const x = j.cx, y = j.cy - j.h / 2 - w / 2 - 12;
    Object.assign(this.btn.style, { left: `${Math.round(x - w / 2)}px`, top: `${Math.round(y - w / 2)}px`, width: `${Math.round(w)}px`, height: `${Math.round(w)}px` });
  }

  title(name: Msg, part: Msg): void {
    put(this.name, name); put(this.sub, part);
    this.big.className = 'rift-title show'; this.titleT = 4.2;
  }
  part(name: Msg): void {
    put(this.name, name); put(this.sub, m('Camp reached. You start again from here.'));
    this.big.className = 'rift-title small show'; this.titleT = 3;
  }
  /** Something worth a name was found. */
  found(name: Msg, note: Msg | null): void {
    put(this.name, name); if (note) put(this.sub, note); else this.sub.textContent = '';
    this.big.className = 'rift-title small show'; this.titleT = 4;
  }
  /** The strength of a big one: its name over a bar, or null to take it away. */
  foe(name: Msg | null, k = 0): void {
    if (!name) { this.bar?.classList.remove('show'); return; }
    if (!this.bar) {
      this.bar = el('div', 'rift-foe', this.box);
      this.barName = el('div', 'rift-foe-name', this.bar);
      this.barFill = el('i', '', el('div', 'rift-foe-bar', this.bar));
    }
    if (!this.bar.classList.contains('show')) { put(this.barName, name); this.bar.classList.add('show'); }
    this.barFill.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
  }
  /** The ability was used: the button answers. */
  used(): void { this.btn.classList.remove('kick'); void this.btn.offsetWidth; this.btn.classList.add('kick'); }

  static key(): Msg { return keyMsg(bindingFor('ability')); }

  update(dt: number, playing: boolean): void {
    if (this.titleT > 0 && (this.titleT -= dt) <= 0) this.big.classList.remove('show');
    const touch = touchUI();
    this.btn.classList.toggle('shown', touch && playing && !this.run.home); // (at home: abilities/Badge.ts)
    this.btn.classList.toggle('spent', !this.run.level.charged);
    const g = `rift-glyph ${this.run.level.glyph}`;
    if (this.glyph.className !== g) this.glyph.className = g;
    this.aim(playing);
    this.guide.update(dt, playing);
    this.hint.style.visibility = playing ? '' : 'hidden';
    if (!playing) return;
    this.headway(dt);
    const c = this.cue;
    if (c) {
      this.up += dt;
      const done = c.done(), fits = !done && c.when();
      this.lost = fits ? 0 : this.lost + dt;
      if (done) this.done.add(c.id);
      if (done ? this.up > 1.5 : this.lost > LINGER || (this.lost > 0 && this.next())) { this.rest = done ? 0.6 : 0.3; this.put(null); return; }
      const large = this.up < LARGE || this.still > STUCK;
      if (large && this.up > LARGE && this.hint.classList.contains('small')) { this.up = 0; this.still = 0; this.show(); }
      this.hint.classList.toggle('small', !large);
      return;
    }
    if ((this.rest -= dt) > 0 || this.titleT > 1.5) return;
    const n = this.next();
    if (n && n.id !== this.hushed) this.put(n);
  }
  /** what there is to say here, and not done yet */
  private next(): Cue | undefined { return this.run.level.cues.find((x) => x !== this.cue && !this.done.has(x.id) && x.when() && !x.done()); }
  private put(c: Cue | null): void {
    this.cue = c; this.up = this.lost = this.still = 0;
    if (c) { this.said = c; this.show(); } else { this.hint.classList.add('hidden'); this.btn.classList.remove('glow'); }
  }
  private show(): void {
    const touch = touchUI(), key = bindingFor('tip');
    put(this.text, this.cue!.text(touch));
    this.foot.classList.toggle('hidden', touch || !key);
    if (key) put(this.foot, '{key} hides this and brings it back', { key: keyMsg(key) });
    this.hint.classList.remove('hidden', 'small');
    this.hint.style.animation = 'none'; void this.hint.offsetWidth; this.hint.style.animation = '';
  }
  /** Is the player getting anywhere? Two falls at one place count as no. */
  private headway(dt: number): void {
    const p = this.run.player.pos, f = this.from, falls = this.run.save.falls;
    if (Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z) > 9) { f.x = p.x; f.y = p.y; f.z = p.z; this.still = 0; this.falls = falls; } else this.still += dt;
    if (falls >= this.falls + 2) { this.falls = falls; this.still = STUCK + 1; if (this.cue) this.up = Math.max(this.up, LARGE + 0.01); }
  }
  /** The key or button for tips: away with this one, or whatever helps here. */
  toggle(): void {
    if (this.cue && !this.hint.classList.contains('small')) { this.hushed = this.cue.id; this.put(null); this.rest = 0.5; return; }
    this.hushed = '';
    const c = this.cue ?? this.run.level.cues.find((x) => x.when() && !x.done()) ?? this.said;
    if (c) { this.said = c; this.done.delete(c.id); this.put(c); }
    this.guide.show();
  }
  /** Where the mouse points, while the camera stands back. */
  private aim(playing: boolean): void {
    const run = this.run, d = playing ? run.view.pointing : null, root = run.host.root;
    root.classList.toggle('rift-away', run.view.away);
    this.dot.classList.toggle('show', !!d);
    if (!d) return;
    const p = run.player, v = this.spot.set(p.pos.x + d.x * 2.6, p.pos.y + p.eyeHeight() + d.y * 2.6, p.pos.z + d.z * 2.6).project(run.host.renderer.camera);
    this.dot.style.transform = `translate(${((v.x + 1) / 2 * root.clientWidth).toFixed(1)}px, ${((1 - v.y) / 2 * root.clientHeight).toFixed(1)}px)`;
  }
  glow(on: boolean): void { this.btn.classList.toggle('glow', on); }

  dispose(): void { for (const f of this.off) f(); this.run.host.root.classList.remove('rift-away'); this.guide.dispose(); this.box.remove(); this.hint.remove(); }
}
