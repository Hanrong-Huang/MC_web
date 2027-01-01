// The one flag you can put on the map: in the world it shows as a small pennant
// over the place, with how far it still is, at the rim of the view while the place
// is out of sight. It is taken down when you get there.

import { Vector3, type Camera } from 'three';
import { put } from '../i18n';
import { el } from './dom';
import type { MapDim } from './mapData';

export interface Flag { x: number; z: number; dim: MapDim; /** how high, for a place known by more than the map */ y?: number }
/** this near you are there */
const THERE = 5;

/** The pennant, `px` screen pixels to a dot. */
export function flagPicture(px: number): HTMLCanvasElement {
  const rows = ['kkk......', 'kwkkkk...', 'kwkbbbkk.', 'kwkbbbbbk', 'kwkbbbkk.', 'kwkkkk...', 'kwk......', 'kwk......', 'kwk......', 'kwk......', 'kkk......'], pal: Record<string, string> = { k: '#1c1511', w: '#f4ead4', b: '#4fb3e8' };
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = 9 * px; c.height = rows.length * px;
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i * px, j * px, px, px); } }));
  return c;
}

export class MapFlag {
  at: Flag | null = null;
  private box: HTMLElement;
  private far: HTMLElement;
  private v = new Vector3();
  private said = -1;
  constructor(private root: HTMLElement, private h: { ground(x: number, z: number): number | null; there(): void }) {
    this.box = el('div', 'map-flag hidden', root);
    el('i', '', this.box); this.box.appendChild(flagPicture(2)); this.far = el('b', '', this.box);
  }
  set(f: Flag | null): void { this.at = f; }
  frame(cam: Camera, me: { x: number; y: number; z: number }, dim: string, show: boolean): void {
    const f = this.at, d = f ? Math.hypot(f.x - me.x, f.z - me.z) : 0;
    if (f && show && f.dim === dim && d < THERE && (f.y === undefined || Math.abs(f.y - me.y) < 6)) { this.at = null; this.h.there(); }
    const on = !!this.at && show && f!.dim === dim;
    this.box.classList.toggle('hidden', !on);
    if (!on) return;
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight, v = this.v.set(f!.x, (f!.y ?? this.h.ground(Math.floor(f!.x), Math.floor(f!.z)) ?? me.y) + 2.2, f!.z).applyMatrix4(cam.matrixWorldInverse), behind = v.z > -0.1;
    if (behind) v.z = -0.1;
    v.applyMatrix4(cam.projectionMatrix);
    let { x, y } = v;
    if (behind) { x = (x < 0 ? -1 : 1) * 9; y = Math.max(-0.4, Math.min(0.4, y)); }
    // (clear of the bars along the bottom and the maps in the corner)
    const mx = 1 - 56 / w, up = 1 - 150 / h, dn = 1 - 260 / h, out = Math.abs(x) > mx || y > up || y < -dn;
    if (out) { x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-Math.max(0.1, dn), Math.min(up, y)); }
    this.box.classList.toggle('left', out && x < -mx + 0.01); this.box.classList.toggle('right', out && x > mx - 0.01);
    this.box.style.transform = `translate(${((x + 1) / 2 * w).toFixed(1)}px, ${((1 - y) / 2 * h).toFixed(1)}px)`;
    const n = Math.round(d);
    if (n !== this.said) { this.said = n; put(this.far, '{n} m', { n }); }
  }
  dispose(): void { this.box.remove(); }
}
