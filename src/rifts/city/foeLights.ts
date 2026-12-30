// Walls of light: the curtains that close an arena, the gate at the end of the
// way, and the small lamp that waits in the treasure room.

import * as THREE from 'three';
import { approach, smooth } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';

let tex: THREE.CanvasTexture | null = null;
/** warm threads hanging down, brighter at the hem */
function threads(): THREE.CanvasTexture {
  if (tex) return tex;
  const W = 64, H = 64, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, img = g.createImageData(W, H);
  for (let x = 0; x < W; x++) {
    const a = 0.25 + 0.75 * Math.abs(Math.sin(x * 12.9898) * 43758.5453 % 1) ** 2;
    for (let y = 0; y < H; y++) {
      const v = a * (0.55 + 0.45 * Math.sin((y / H) * Math.PI * 4 + x * 1.7)), i = (y * W + x) * 4;
      img.data[i] = 255 * v; img.data[i + 1] = 168 * v; img.data[i + 2] = 78 * v; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return tex;
}

/** A sheet of light across the way (or, turned and small, a gate). */
export class Curtain {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** 0 gone, 1 closed */
  k = 0;
  shut = false;
  private map: THREE.Texture;
  constructor(scene: THREE.Scene, x: number, y: number, readonly z: number, readonly w: number, readonly h: number) {
    this.map = threads().clone();
    this.map.repeat.set(w / 5, h / 9);
    this.map.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ map: this.map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    this.mesh.position.set(x, y, z);
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(dt: number, px: number, py: number, pz: number): void {
    this.k = approach(this.k, this.shut ? 1 : 0, 2, dt);
    const m = this.mesh;
    m.visible = this.k > 0.001;
    if (!m.visible) return;
    this.map.offset.y = (this.map.offset.y + dt * 0.12) % 1;
    // it comes in from both streets and meets in the middle; brighter where you are close to it
    const near = 1 - Math.min(1, Math.abs(pz - this.z) / 9);
    m.scale.y = smooth(this.k);
    m.material.opacity = this.k * (0.3 + 0.35 * near);
    if (near > 0.7 && particles.room(0.6) && Math.random() < dt * 14) particles.ember(px + (Math.random() - 0.5) * 4, py + Math.random() * 2, this.z, 0.4);
  }
  dispose(scene: THREE.Scene): void { scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose(); }
}

/** Sparks rising where something good is. */
export function shimmer(x: number, y: number, z: number, r: number, dt: number, rate: number, up = 1): void {
  if (!particles.room(0.6) || Math.random() > dt * rate) return;
  const u = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
  particles.add({ kind: P.DOT, x: x + Math.cos(u) * d, y: y + Math.random() * 1.5 * up, z: z + Math.sin(u) * d, vx: 0, vy: (0.4 + Math.random() * 0.8) * up, vz: 0, life: 1.1, size: 0.14, grow: 0.03, r: 1, g: 0.75, b: 0.35, a: 0.8, add: true, lit: LIT.SELF, swirl: 0.5, inT: 0.2, outT: 0.5 });
}
