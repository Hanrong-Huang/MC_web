// The name on the stone by the fire pit. Of the two signs only the second can still be
// read, in English only the last letter. When the fire is home the rest comes alight, in
// the order in which you may read it: first who it is, then where you are.

import * as THREE from 'three';
import { getLang } from '../../i18n';
import { PIT_Y, type Pit } from './pit';

const W = 112, H = 40;
type Line = number[];
/** strokes on a field of 32 by 32 */
const SIGN: Record<string, { wide: number; lines: Line[] }> = {
  息: { wide: 2.6, lines: [
    [16, 0, 13, 4], [8, 5, 24, 5, 24, 18, 8, 18, 8, 5], [8, 9.4, 24, 9.4], [8, 13.7, 24, 13.7],
    [5, 22, 2, 28], [10, 21, 10.6, 27, 13, 30, 21, 30, 23, 26.5], [15, 20.5, 17.5, 24.5], [26, 21, 29.5, 26],
  ] },
  壤: { wide: 1.9, lines: [
    [1, 10, 10, 10], [5.5, 3, 5.5, 24], [0, 25.5, 11, 22.5],
    [21, 0, 22, 3], [12, 4.5, 31, 4.5], [14, 7.5, 20, 7.5, 20, 11.5, 14, 11.5, 14, 7.5], [23.5, 7.5, 29.5, 7.5, 29.5, 11.5, 23.5, 11.5, 23.5, 7.5],
    [13, 14.6, 30, 14.6], [13, 18, 30, 18], [18, 13, 18, 21.4], [25, 13, 25, 21.4], [11, 21.4, 31.5, 21.4],
    [20, 21.4, 11, 29], [17, 25, 17, 31, 21, 28.6], [21, 22.5, 31, 31], [29, 23.6, 24.6, 26.8],
  ] },
};
const LETTER: Record<string, string[]> = {
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  A: ['..#..', '.#.#.', '#...#', '#...#', '#####', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
};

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
    const signs = zh ? ['息', '壤'] : [...'HEARTH'], n = signs.length;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, step = zh ? 46 : 17.6, x = Math.round((W - step * n) / 2 + step * i + (zh ? 7 : 1.8)), y = zh ? 4 : 9;
      // the first comes alight before the last does; until then it is a dent somebody's hands have worn away
      const k = Math.max(0, Math.min(1, last ? lit * 3 - 2 : zh ? lit * 1.7 : lit * 2.6 - i * 0.22));
      const cold = last ? 0.82 : 0.12;
      for (const [dx, dy, col, a] of [[1, 1, '120,96,88', 0.5 * cold], [0, 0, '14,8,8', cold]] as [number, number, string, number][]) if (k < 1) this.sign(g, signs[i], x + dx, y + dy, `rgba(${col},${(a * (1 - k)).toFixed(2)})`);
      if (k > 0) { this.sign(g, signs[i], x, y, `rgba(196,64,18,${(k * 0.6).toFixed(2)})`, 1.2); this.sign(g, signs[i], x, y, `rgba(255,${Math.round(150 + 60 * k)},${Math.round(60 + 60 * k)},${k.toFixed(2)})`); }
    }
    this.tex!.needsUpdate = true;
  }
  /** One sign, in whole pixels, as if cut with a square chisel. */
  private sign(g: CanvasRenderingContext2D, s: string, x: number, y: number, style: string, more = 0): void {
    g.fillStyle = style;
    const cells = new Set<number>(), dot = (px: number, py: number, r: number): void => {
      for (let v = Math.round(py - r); v < Math.round(py + r); v++) for (let u = Math.round(px - r); u < Math.round(px + r); u++) if (u >= 0 && v >= 0 && u < W && v < H) cells.add(u + v * W);
    };
    if (SIGN[s]) {
      const { wide, lines } = SIGN[s];
      for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) {
        const [ax, ay, bx, by] = [l[i], l[i + 1], l[i + 2], l[i + 3]], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
        for (let q = 0; q <= n; q++) dot(x + ax + (bx - ax) * q / n, y + ay + (by - ay) * q / n, wide / 2 + more);
      }
    } else LETTER[s].forEach((row, v) => [...row].forEach((ch, u) => { if (ch === '#') dot(x + u * 3 + 1.5, y + v * 3 + 1.5, 1.5 + more); }));
    for (const c of cells) g.fillRect(c % W, Math.floor(c / W), 1, 1);
  }

  dispose(): void {
    if (!this.mesh) return;
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex?.dispose();
    this.mesh = null; this.drawn = '';
  }
}
