// What a rift puts on the screen: its name on entering, the names of its parts,
// one hint at a time (at the place it is about), and on a phone the ability
// button beside jump.

import { Vector3 } from 'three';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { getControls, onControlsChange } from '../../engine/ControlsSettings';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { touchUI } from '../../ui/TouchControls';
import { getTouchLayout, onTouchLayout, placeControl, readScreen } from '../../ui/touchMath';
import type { Cue } from './Level';
import type { Run } from './Run';
import './rifts.css';

/** a hint that wasn't needed yet goes out after this and comes back later */
const SHOW = 9, AGAIN = 8;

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
  private left = 0;
  private rest = 1.5;
  private titleT = 0;
  private last = '';
  private bar: HTMLElement | null = null;
  private barName!: HTMLElement;
  private barFill!: HTMLElement;
  private off: (() => void)[] = [];

  constructor(private run: Run) {
    const box = this.box = el('div', 'rift-ui', run.host.root);
    this.big = el('div', 'rift-title', box);
    this.name = el('div', 'rift-name', this.big);
    this.sub = el('div', 'rift-part', this.big);
    this.hint = el('div', 'hint-card mc-panel hidden', box);
    this.hint.setAttribute('role', 'status');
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
    this.hint.style.visibility = playing ? '' : 'hidden';
    if (!playing) return;
    if (this.cue) {
      this.left -= dt;
      const ok = this.cue.done();
      if (!ok && this.left > 0 && this.cue.when()) return;
      if (ok) this.done.add(this.cue.id);
      this.rest = ok ? 0.8 : AGAIN;
      this.cue = null;
      this.hint.classList.add('hidden');
      this.btn.classList.remove('glow');
      return;
    }
    this.rest -= dt;
    if (this.titleT > 1.5) return;
    // (the wait is for the hint that went out; another one may come at once)
    const c = this.run.level.cues.find((x) => (this.rest <= 0 || x.id !== this.last) && !this.done.has(x.id) && x.when() && !x.done());
    if (!c) return;
    this.last = c.id;
    this.cue = c; this.left = SHOW;
    put(this.hint, c.text(touch));
    this.hint.classList.remove('hidden');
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

  dispose(): void { for (const f of this.off) f(); this.run.host.root.classList.remove('rift-away'); this.box.remove(); }
}
