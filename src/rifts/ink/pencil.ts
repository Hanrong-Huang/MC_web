// The drawing at the left end: a room in pencil, by somebody small. The lines
// tremble a little (three takes, one after the other), and it rains at the window.

import * as THREE from 'three';
import { mulberry32 } from '../../engine/Noise';

const W = 832, H = 512, TAKES = 3;
type Pen = { line(...p: number[]): void; box(x: number, y: number, w: number, h: number): void; oval(x: number, y: number, rx: number, ry: number, a0?: number, a1?: number): void; shade(x: number, y: number, w: number, h: number, step?: number): void };

function take(n: number): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, r = mulberry32(40 + n);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const j = (k = 2.2): number => (r() - 0.5) * k;
  const pen: Pen = {
    line(...p) { for (const [w, a] of [[3.4, 0.62], [1.6, 0.5]]) { c.strokeStyle = `rgba(62,60,70,${a})`; c.lineWidth = w; c.beginPath(); c.moveTo(p[0] + j(), p[1] + j()); for (let i = 2; i < p.length; i += 2) { const x0 = p[i - 2], y0 = p[i - 1], x = p[i], y = p[i + 1]; c.quadraticCurveTo((x0 + x) / 2 + j(5), (y0 + y) / 2 + j(5), x + j(), y + j()); } c.stroke(); } },
    box(x, y, w, h) { pen.line(x, y, x + w, y); pen.line(x + w, y, x + w, y + h); pen.line(x + w, y + h, x, y + h); pen.line(x, y + h, x, y); },
    oval(x, y, rx, ry, a0 = 0, a1 = 6.4) { const p: number[] = []; for (let a = a0; a <= a1; a += 0.4) p.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry); pen.line(...p); },
    shade(x, y, w, h, step = 9) { c.strokeStyle = 'rgba(62,60,70,0.24)'; c.lineWidth = 2.4; for (let i = -h; i < w; i += step) { const a = Math.max(0, i), b = Math.min(w, i + h); c.beginPath(); c.moveTo(x + a + j(), y + h - (a - i) + j()); c.lineTo(x + b + j(), y + h - (b - i) + j()); c.stroke(); } },
  };
  // the corner of the room
  pen.line(20, 400, 812, 400); pen.line(180, 400, 60, 500); pen.line(180, 400, 180, 14);
  // the bed, and a quilt of patches
  pen.box(196, 316, 250, 74); pen.line(196, 390, 196, 268, 214, 268, 214, 316); pen.line(446, 390, 446, 286, 460, 286, 460, 390);
  pen.oval(246, 306, 34, 13); for (let i = 0; i < 4; i++) { pen.box(284 + i * 40, 318, 38, 34); if (i % 2) pen.shade(286 + i * 40, 320, 34, 30); } for (let i = 0; i < 4; i++) { pen.box(284 + i * 40, 354, 38, 34); if (!(i % 2)) pen.shade(286 + i * 40, 356, 34, 30); }
  // the window: open, and the rain comes in
  pen.box(252, 70, 150, 150); pen.line(327, 70, 327, 220); pen.line(252, 145, 402, 145);
  pen.line(402, 70, 446, 54, 446, 206, 402, 220); pen.line(236, 222, 418, 222, 418, 234, 236, 234, 236, 222);
  c.strokeStyle = 'rgba(66,104,150,0.62)'; c.lineWidth = 2.6;
  for (let i = 0; i < 34; i++) { const x = 256 + r() * 150, y = 74 + r() * 128; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 14 + r() * 8); c.stroke(); }
  for (let i = 0; i < 7; i++) { const x = 246 + r() * 160, y = 236 + r() * 26; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y + 9); c.stroke(); }
  // a long picture beside it: hills, a river, and something with whiskers. Its top corner is wet
  pen.box(474, 78, 236, 74); pen.line(468, 74, 468, 156); pen.line(716, 74, 716, 156);
  pen.line(478, 136, 508, 106, 530, 130, 560, 98, 590, 134, 620, 112, 650, 136, 704, 128);
  c.strokeStyle = 'rgba(200,62,40,0.75)'; c.lineWidth = 4; c.beginPath(); c.moveTo(560, 122); for (let i = 0; i < 10; i++) c.lineTo(560 - i * 7, 122 + Math.sin(i * 1.1 + n) * 6); c.stroke();
  c.fillStyle = 'rgba(66,104,150,0.28)'; c.beginPath(); c.ellipse(490, 90, 24, 15, 0.3, 0, 7); c.fill();
  // the clock: ten past four
  pen.oval(612, 206, 30, 30); pen.line(612, 206, 612 + 15, 206 + 10); pen.line(612, 206, 612 + 20, 206 - 12); for (let i = 0; i < 12; i++) pen.line(612 + Math.cos(i * 0.5236) * 25, 206 + Math.sin(i * 0.5236) * 25, 612 + Math.cos(i * 0.5236) * 28, 206 + Math.sin(i * 0.5236) * 28);
  // the desk: a glass ball with a town in it, a jar of buttons, a dry brush, a cat
  pen.line(494, 290, 786, 290); pen.line(494, 300, 786, 300); pen.line(510, 300, 510, 398); pen.line(770, 300, 770, 398); pen.box(690, 304, 72, 36); pen.oval(726, 322, 4, 4);
  pen.oval(544, 262, 24, 24); pen.box(526, 282, 36, 8); pen.line(532, 268, 532, 256, 538, 250, 544, 256, 544, 246, 550, 240, 556, 246, 556, 268);
  pen.box(584, 252, 34, 38); pen.line(588, 246, 614, 246, 614, 252, 588, 252, 588, 246);
  for (const [x, y, q] of [[592, 282, '200,62,40'], [602, 283, '66,104,150'], [611, 281, '226,160,50'], [597, 273, '90,140,90'], [608, 272, '200,62,40']] as const) { c.strokeStyle = `rgba(${q},0.8)`; c.lineWidth = 2.6; c.beginPath(); c.arc(x + j(1), y + j(1), 4.6, 0, 7); c.stroke(); }
  pen.line(632, 288, 668, 276); pen.line(668, 276, 680, 270, 676, 280, 668, 279);
  // the cat, asleep, except for its tail
  pen.oval(730, 274, 40, 16, 3.1, 6.5); pen.oval(697, 274, 15, 13); pen.line(686, 266, 684, 252, 695, 261); pen.line(701, 261, 709, 252, 710, 266); pen.line(690, 275, 695, 277); pen.line(700, 277, 705, 275);
  pen.line(768, 282, 786, 280 + j(5), 792, 296 + j(9), 784 + j(12), 318);
  // a door, not quite shut, and light under it
  pen.box(40, 176, 86, 262); pen.oval(112, 314, 5, 5); pen.line(126, 176, 142, 168, 142, 452, 126, 438);
  c.fillStyle = 'rgba(240,196,90,0.5)'; c.beginPath(); c.moveTo(126, 182); c.lineTo(141, 172); c.lineTo(141, 446); c.lineTo(126, 434); c.fill();
  c.beginPath(); c.moveTo(126, 438); c.lineTo(142, 450); c.lineTo(190, 486); c.lineTo(120, 480); c.fill();
  // shoes by it, small ones
  pen.oval(172, 470, 15, 7); pen.oval(198, 478, 15, 7);
  return cv;
}

export class Pencil {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private takes: THREE.CanvasTexture[] = [];
  private t = 0;
  constructor(private scene: THREE.Scene, x: number, y: number, z: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24 * H / W), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    this.mesh.position.set(x, y + 0.7 + 12 * H / W, z); this.mesh.rotation.y = Math.PI / 2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** `d`: how far off you are. */
  update(dt: number, d: number): void {
    const on = d < 90;
    if (on && !this.takes.length) { for (let i = 0; i < TAKES; i++) { const t = new THREE.CanvasTexture(take(i)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.takes.push(t); } this.mesh.material.map = this.takes[0]; this.mesh.material.needsUpdate = true; }
    this.mesh.visible = on;
    if (on) this.mesh.material.map = this.takes[Math.floor((this.t += dt) * 5) % TAKES];
  }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); for (const t of this.takes) t.dispose(); }
}
