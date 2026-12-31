// The ink dragon's picture: mountains, water and whatever the weather is
// outside just now, brushed anew a few times a second. A small canvas on a card.

import * as THREE from 'three';

const W = 52, H = 40;
export interface Outside { /** 0 sunrise, .25 noon, .5 sunset, .75 midnight */ time: number; kind: 'clear' | 'rain' | 'snow' | 'thunder' | 'heat'; k: number }

export class Picture {
  readonly mesh: THREE.Mesh;
  private cv = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private t = 0;
  private wait = 0;

  constructor() {
    this.cv.width = W; this.cv.height = H;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = THREE.NearestFilter; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(13 / 16, 10 / 16), new THREE.MeshLambertMaterial({ map: this.tex, emissive: 0x4a4438, emissiveMap: this.tex, emissiveIntensity: 0.6 }));
  }

  update(dt: number, o: Outside): void {
    this.t += dt;
    if ((this.wait -= dt) > 0) return;
    this.wait = o.k > 0.1 ? 0.12 : 0.3;
    this.paint(o);
    this.tex.needsUpdate = true;
  }

  private paint(o: Outside): void {
    const c = this.cv.getContext('2d')!, t = this.t, day = Math.sin(o.time * Math.PI * 2), dark = o.kind === 'heat' ? 0.4 : Math.max(0, Math.min(1, 0.45 - day * 1.6)), low = Math.max(0, 1 - Math.abs(day) * 3.2) * (o.kind === 'heat' ? 0 : 1 - 0.7 * o.k);
    const mix = (a: number[], b: number[], k: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
    const wet = o.kind === 'rain' || o.kind === 'thunder' ? o.k : 0, paper = [240, 233, 213], night = [52, 58, 78], ink = [38, 42, 54];
    for (let y = 0; y < H; y++) { // paper, warmer towards the hills when the sun is low
      const k = y / H;
      c.fillStyle = o.kind === 'heat' ? mix([120, 44, 34], [236, 122, 58], k) : mix([0, 1, 2].map((i) => paper[i] + (night[i] - paper[i]) * dark - wet * 40), [236, 140, 96], low * k * 0.8);
      c.fillRect(0, y, W, 1);
    }
    if (o.kind !== 'heat') {
      // the sun is a red seal, the moon a bare round of paper
      const a = (o.time % 0.5) * 2, x = Math.round(4 + a * (W - 10)), y = Math.round(16 - Math.sin(a * Math.PI) * 12), sun = o.time < 0.5;
      if (o.k < 0.6) { c.fillStyle = sun ? '#c8382c' : '#f2ecd8'; c.fillRect(x, y + 1, 6, 4); c.fillRect(x + 1, y, 4, 6); }
      if (dark > 0.6) { c.fillStyle = '#f2ecd8'; for (let i = 0; i < 9; i++) if (((t * 0.7 + i * 1.7) % 3) > 0.5) c.fillRect((i * 23 + 5) % W, (i * 11) % 15, 1, 1); }
      for (let i = 0; i < 2 + Math.round(wet * 4); i++) { // clouds go by
        const cx = ((t * (0.7 + i * 0.3) + i * 19) % (W + 20)) - 16, cy = 4 + (i * 5) % 11; c.fillStyle = mix([250, 247, 238], ink, wet * 0.55 + dark * 0.4); c.fillRect(Math.round(cx), cy, 13, 2); c.fillRect(Math.round(cx) + 3, cy - 1, 7, 1); c.fillRect(Math.round(cx) - 2, cy + 2, 11, 1);
      }
    }
    for (const [far, base, seed] of [[0.62, 22, 1.3], [0.34, 27, 4.1]] as const) for (let x = 0; x < W; x++) { // two ranges, each wash deepening to its crest
      const top = Math.round(base - 5 * Math.abs(Math.sin(x * 0.13 + seed)) - 3 * Math.abs(Math.sin(x * 0.31 + seed * 2))), snow = o.kind === 'snow' ? o.k : 0;
      for (let y = top; y < 31; y++) { const d = Math.min(1, (y - top) / 9); c.fillStyle = y - top < 2 && snow > 0.3 ? '#fbf9f2' : o.kind === 'heat' ? mix([58, 20, 26], [128, 48, 36], d * far + 0.1) : mix(ink, [paper[0] - dark * 150, paper[1] - dark * 140, paper[2] - dark * 110], far * 0.75 + d * 0.3); c.fillRect(x, y, 1, 1); }
    }
    for (let y = 31; y < H; y++) for (let x = 0; x < W; x++) { // the water, or the lava
      const w = Math.sin(x * 0.5 + y * 2.1 + t * 1.6) > 0.72;
      c.fillStyle = o.kind === 'heat' ? (w ? '#ffd86a' : (x + y) % 3 ? '#f08a34' : '#d85a28') : w ? mix([232, 240, 238], [120, 140, 170], dark) : mix([116, 158, 172], [34, 44, 72], dark + wet * 0.3); c.fillRect(x, y, 1, 1);
    }
    c.fillStyle = mix(ink, [20, 22, 30], dark); c.fillRect(8 + Math.round(Math.sin(t * 0.4) * 2), 34, 7, 1); c.fillRect(10 + Math.round(Math.sin(t * 0.4) * 2), 32, 2, 2); // a boat
    for (const [x, h] of [[44, 13], [47, 9]]) { c.fillRect(x, 33 - h, 1, h); for (let i = 0; i < 3; i++) c.fillRect(x - 3 + i, 33 - h + i * 3, 6 - i, 1); } // a pine
    if (wet > 0.05) { c.fillStyle = `rgba(30,34,48,${0.35 + 0.4 * wet})`; for (let i = 0; i < 34 * wet; i++) c.fillRect((i * 17 + Math.floor(t * 5)) % W, (i * 29 + Math.floor(t * 46)) % H, 1, 4); }
    if (o.kind === 'snow') { c.fillStyle = '#ffffff'; for (let i = 0; i < 30 * o.k; i++) c.fillRect((i * 19 + Math.round(Math.sin(t + i) * 2) + W) % W, (i * 23 + Math.floor(t * 7)) % H, 1, 1); }
    if (o.kind === 'heat') { c.fillStyle = '#ffd27a'; for (let i = 0; i < 9; i++) c.fillRect((i * 13 + 3) % W, H - ((i * 17 + Math.floor(t * 8)) % H), 1, 1); }
    if (o.kind === 'thunder' && (t * 0.37) % 1 < 0.06) { c.fillStyle = 'rgba(255,250,220,.75)'; c.fillRect(0, 0, W, H); }
  }

  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex.dispose(); }
}
