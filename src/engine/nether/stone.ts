// The name on the stone by the fire pit. Of the two signs only the second can still be
// read, in English only the last letter. When the fire is home the rest comes alight, in
// the order in which you may read it: first who it is, then where you are.

import * as THREE from 'three';
import { getLang } from '../../i18n';
import { PIT_Y, type Pit } from './pit';
import { field, LETTERS, RANG, XI } from './sign';

const W = 112, H = 40;
/** height of a sign on it, and the room between two */
const HIGH = 33;
interface Cut { w: number; h: number; d: Float32Array; /** pixels to a unit of its drawing */ k: number }
/** Each sign as it is cut, in pixels: how deep inside a stroke each of them lies. */
const made = new Map<string, Cut>();
function cutOf(s: string): Cut {
  let m = made.get(s);
  if (!m) { const q = s === '息' ? XI : s === '壤' ? RANG : LETTERS[s], k = (LETTERS[s] ? 21 : HIGH) / q.h; made.set(s, m = { ...field(q, k, 2 / k), k }); }
  return m;
}

export class NameStone {
  private mesh: THREE.Mesh | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private tex: THREE.CanvasTexture | null = null;
  private drawn = '';

  constructor(private scene: THREE.Object3D, private pit: Pit) {}

  /** `lit` 0: worn away but for the last; 1: all of it alight. */
  update(near: boolean, lit: number): void {
    if (!near) { if (this.mesh) this.mesh.visible = false; return; }
    if (!this.mesh) this.make();
    this.mesh!.visible = true;
    const key = `${getLang()}${Math.round(lit * 40)}`;
    if (key !== this.drawn) { this.drawn = key; this.draw(lit); }
  }

  private make(): void {
    const c = this.canvas = document.createElement('canvas');
    c.width = W; c.height = H;
    const t = this.tex = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    const p = this.pit, m = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(W / 16, H / 16), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // on the side that looks at the pit
    const u = p.az !== 0;
    m.position.set(p.sx + (u ? 0 : p.ax > 0 ? -0.012 : 1.012), PIT_Y + 2.55, p.sz + (u ? (p.az > 0 ? -0.012 : 1.012) : 0));
    m.rotation.y = Math.atan2(-p.ax, -p.az);
    this.scene.add(m);
  }

  private draw(lit: number): void {
    const g = this.canvas!.getContext('2d')!, zh = getLang() === 'zh';
    g.clearRect(0, 0, W, H);
    const signs = zh ? ['息', '壤'] : [...'HEARTH'], n = signs.length, gap = zh ? 3 : -2, all = signs.map((c) => cutOf(c)), y = Math.round((H - all[0].h) / 2);
    let x = Math.round((W - all.reduce((q, c) => q + c.w, gap * (n - 1))) / 2);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      // the first comes alight before the last does; until then it is a dent somebody's hands have worn away
      const k = Math.max(0, Math.min(1, last ? lit * 3 - 2 : zh ? lit * 1.7 : lit * 2.6 - i * 0.22));
      const cold = last ? 0.82 : 0.12;
      for (const [dx, dy, col, a] of [[1, 1, '120,96,88', 0.5 * cold], [0, 0, '14,8,8', cold]] as [number, number, string, number][]) if (k < 1) this.sign(g, signs[i], x + dx, y + dy, `rgba(${col},${(a * (1 - k)).toFixed(2)})`);
      // (the fire lies in the deep of the cut: dull at its edges, bright where it is widest)
      if (k > 0) { this.sign(g, signs[i], x, y, `rgba(214,${Math.round(74 + 30 * k)},24,${k.toFixed(2)})`); this.sign(g, signs[i], x, y, `rgba(255,${Math.round(140 + 60 * k)},${Math.round(56 + 50 * k)},${k.toFixed(2)})`, 0.62); }
      x += all[i].w + gap;
    }
    this.tex!.needsUpdate = true;
  }
  /** One sign, in whole pixels, as if cut with a square chisel. */
  private sign(g: CanvasRenderingContext2D, s: string, x: number, y: number, style: string, deep = 0.05): void {
    const c = cutOf(s);
    g.fillStyle = style;
    for (let v = 0; v < c.h; v++) for (let u = 0; u < c.w; u++) if (c.d[u + v * c.w] > deep / c.k) g.fillRect(x + u, y + v, 1, 1);
  }

  dispose(): void {
    if (!this.mesh) return;
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex?.dispose();
    this.mesh = null; this.drawn = '';
  }
}
