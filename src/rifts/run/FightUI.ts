// What a fight puts on the screen: the run of hits, how full a held blow is,
// the signs before somebody strikes, a line of advice, the cold light of the
// slow moment, and on a phone the button to dodge.

import { Vector3 } from 'three';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { touchUI } from '../../ui/TouchControls';
import type { Run } from './Run';

const TELLS = 4;

export class FightUI {
  private count: HTMLElement; private num: HTMLElement; private bar: HTMLElement;
  private ring: HTMLElement;
  private cold: HTMLElement;
  private line: HTMLElement; private lineT = 0;
  private tells: HTMLElement[] = [];
  readonly btn: HTMLButtonElement;
  private duck = 0;
  private shown = 0;
  private v = new Vector3();

  constructor(private run: Run, box: HTMLElement) {
    this.cold = el('div', 'rift-cold', box);
    this.count = el('div', 'rift-combo', box);
    this.num = el('b', '', this.count); put(el('span', '', this.count), m('hits')); this.bar = el('i', '', this.count);
    this.ring = el('div', 'rift-charge', box);
    this.line = el('div', 'rift-say', box);
    for (let i = 0; i < TELLS; i++) { const t = el('div', 'rift-tell', box); el('i', '', t); this.tells.push(t); }
    const b = this.btn = el('button', 'tb tb-round rift-dodge', box);
    b.type = 'button';
    el('span', 'rift-ring', b); el('span', 'rift-glyph dodge', b);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); run.combat.dodge.go(); clearTimeout(this.duck); this.duck = window.setTimeout(() => run.host.input.keys.add('@sneak'), 260); });
    // (held down it sneaks, as the key does)
    const up = (): void => { b.classList.remove('down'); clearTimeout(this.duck); run.host.input.keys.delete('@sneak'); };
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, up);
  }

  /** A short line in the middle, for as long as it matters. */
  say(text: Msg, secs: number): void { put(this.line, text); this.line.classList.add('show'); this.lineT = secs; }
  /** Slipped away at the last moment. */
  flash(): void { this.cold.classList.remove('flash'); void this.cold.offsetWidth; this.cold.classList.add('flash'); }

  update(dt: number, playing: boolean): void {
    const run = this.run, c = run.combat, touch = touchUI(), on = playing && !run.home;
    this.btn.classList.toggle('shown', touch && on);
    this.btn.classList.toggle('spent', c.dodge.ready < 1);
    if (this.lineT > 0 && (this.lineT -= dt) <= 0) this.line.classList.remove('show');
    // the run of hits
    const n = c.combo;
    this.count.classList.toggle('show', on && n >= 3);
    if (n !== this.shown) {
      this.shown = n;
      if (n >= 3) {
        this.num.textContent = String(n);
        this.count.dataset.rank = n >= 40 ? '3' : n >= 20 ? '2' : n >= 10 ? '1' : '0';
        this.num.style.animation = 'none'; void this.num.offsetWidth; this.num.style.animation = '';
      }
    }
    if (n >= 3) this.bar.style.transform = `scaleX(${c.left.toFixed(3)})`;
    // the held blow
    const k = on ? c.full : -1, away = run.view.away;
    this.ring.classList.toggle('show', k >= 0);
    this.ring.classList.toggle('full', k >= 1);
    if (k >= 0) {
      this.ring.style.setProperty('--k', `${(k * 360).toFixed(0)}deg`);
      const p = run.player;
      if (away) this.at(p.pos.x, p.pos.y + p.box.h + (p.up > 0 ? 0.9 : -p.box.h - 0.9), p.pos.z, this.ring, 40, false); else this.ring.style.transform = `translate(${run.host.root.clientWidth / 2}px, ${run.host.root.clientHeight / 2}px)`;
    }
    const s = c.dodge.slow;
    this.cold.style.opacity = on && s > 0 ? Math.min(1, s * 2.4).toFixed(2) : '0';
    // whoever is about to strike
    const l = run.blows.now;
    for (let i = 0; i < TELLS; i++) {
      const t = l[i], e = this.tells[i], show = on && !!t && t.t < t.secs + 0.15;
      e.classList.toggle('show', show);
      if (!show) continue;
      const f = t.from, x = 'pos' in f ? f.pos.x : f.x, y = 'pos' in f ? f.my + 1.2 : f.y + 1.2, z = 'pos' in f ? f.pos.z : f.z;
      e.classList.toggle('trick', !!t.trick);
      e.style.setProperty('--k', Math.min(1, t.t / Math.max(0.05, t.secs)).toFixed(3));
      e.classList.toggle('out', this.at(x, y, z, e, 58, true));
    }
  }

  /** Put it over a place in the world; kept inside the picture. Says whether that was needed. */
  private at(x: number, y: number, z: number, e: HTMLElement, pad: number, keep: boolean): boolean {
    const root = this.run.host.root, w = root.clientWidth, h = root.clientHeight, cam = this.run.host.renderer.camera, v = this.v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse), back = v.z > -0.1;
    if (back) v.z = -0.1;
    v.applyMatrix4(cam.projectionMatrix);
    let X = v.x, Y = v.y, out = false;
    if (keep) {
      if (back) { X = X < 0 ? -9 : 9; Y = Math.max(-2, Math.min(2, Y)); }
      const mx = 1 - 2 * (pad + (touchUI() ? Math.min(110, w * 0.14) : 0)) / w, my = 1 - 2 * (pad + 40) / h, k = Math.max(Math.abs(X) / mx, Math.abs(Y) / Math.max(0.3, my));
      if (k > 1) { X /= k; Y /= k; out = true; }
    }
    e.style.transform = `translate(${((X + 1) / 2 * w).toFixed(1)}px, ${((1 - Y) / 2 * h).toFixed(1)}px)`;
    return out;
  }
}
