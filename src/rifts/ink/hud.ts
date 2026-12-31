// Five drops of ink over your head: what is left in the brush. And the edge of
// the paper, which goes dark while the dragon is about.

import { Vector3 } from 'three';
import { el } from '../../ui/dom';
import type { Run } from '../run/Run';
import './ink.css';

export const FULL = 5;
export class Pot {
  private box: HTMLElement;
  private drops: HTMLElement[] = [];
  private edge: HTMLElement;
  private v = new Vector3();
  private shown = -1;
  private stay = 0;
  private dark = -1;
  /** how many there may be: a sixth from the pedlar */
  private full = 0;
  constructor(private run: Run) {
    this.box = el('div', 'ink-pot', run.host.root);
    for (let i = 0; i < FULL + 1; i++) this.drops.push(el('i', '', this.box));
    this.edge = el('div', 'ink-edge', run.host.root);
  }
  update(dt: number, n: number, part: number, on: boolean, full = FULL, rich = false): void {
    this.box.classList.toggle('rich', rich); if (rich) this.stay = Math.max(this.stay, 0.5);
    if (full !== this.full) { this.full = full; this.drops[FULL].hidden = full <= FULL; }
    if (n !== this.shown) {
      this.shown = n; this.stay = 2.6;
      this.drops.forEach((d, i) => d.classList.toggle('full', i < n));
      this.box.classList.toggle('none', n === 0);
    }
    this.drops[Math.min(full - 1, n)].style.setProperty('--k', n < full ? part.toFixed(1) : '1');
    this.stay -= dt;
    const see = on && (n < full || this.stay > 0);
    this.box.classList.toggle('show', see);
    if (!see) return;
    const p = this.run.player, r = this.run.host.root, v = this.v.set(p.pos.x, p.pos.y + 2.45, p.pos.z).project(this.run.host.renderer.camera);
    this.box.style.transform = `translate(${((v.x + 1) / 2 * r.clientWidth).toFixed(1)}px, ${((1 - v.y) / 2 * r.clientHeight).toFixed(1)}px)`;
  }
  /** 0 clean paper .. 1 black round the edge */
  gloom(k: number): void { const q = Math.round(k * 20) / 20; if (q !== this.dark) { this.dark = q; this.edge.style.opacity = String(q); } }
  dispose(): void { this.box.remove(); this.edge.remove(); }
}
