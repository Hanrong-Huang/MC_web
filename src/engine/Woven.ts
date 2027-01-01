// What rattan armour looks like on somebody: a wide cap with a rolled brim, a
// round boss on the chest, plates over the thighs, sandals tied up the shin. The
// pieces hang on the bones of the traveller (mobs/modelsFolk.ts) and share one
// small picture; each is one mesh to a bone.

import * as THREE from 'three';
import { particles } from './gfx/Particles';
import { STRAW, ropeAt, weaveAt } from './Straw';
import { EXPOSURE, PX } from './mobs/rig';

/** the bones it hangs on, as MobModels.player() gives them */
export interface Bones { body?: THREE.Object3D; head?: THREE.Object3D | null; arms?: THREE.Object3D[]; legs: THREE.Object3D[] }
type At = 'head' | 'body' | 'arm' | 'leg';
/** weave, rope, the boss */
type Stuff = 0 | 1 | 2;
/** in texels, as in modelsFolk.ts: the middle of its foot, its size; arms and legs for the left one, mirrored for the right */
type Box = [at: At, stuff: Stuff, x: number, y: number, z: number, w: number, h: number, d: number];
const PIVOT: Record<At, [number, number, number]> = { head: [0, 22.4, 0], body: [0, 11, 0], arm: [5.6, 21.4, 0], leg: [2, 11, 0] };
const PIECES: Box[][] = [
  [ // the cap
    ['head', 1, 0, 28, 0.2, 12.6, 1.3, 12.2], ['head', 0, 0, 29.2, 0.2, 10.4, 2.4, 10.2], ['head', 0, 0, 31.5, 0.2, 7.4, 1.9, 7.2], ['head', 1, 0, 33.3, 0.2, 3, 1.1, 3],
    ['head', 0, 0, 23.6, 4.9, 8.6, 4.6, 1], ['head', 0, 4.25, 23.8, 1.4, 0.9, 4.4, 4],  ['head', 0, -4.25, 23.8, 1.4, 0.9, 4.4, 4],
  ],
  [ // the vest
    ['body', 0, 0, 16, 0, 9.2, 6.2, 6], ['body', 0, 0, 11.9, 0, 8.4, 4.3, 5.6], ['body', 1, 0, 22, 0.1, 7.4, 1.3, 6.4], ['body', 1, 0, 11.1, 0, 9, 1.3, 6.2],
    ['body', 2, 0, 16.7, -3.3, 5, 3.2, 0.9], ['body', 2, 0, 15.8, -3.25, 3.2, 5, 0.9],
    ['arm', 0, 5.9, 19.4, 0, 4.6, 2.9, 5], ['arm', 1, 6, 18.5, 0, 4.9, 1.1, 5.4],
  ],
  [ // the skirt
    ['body', 0, 0, 7.2, 0, 10, 4.1, 7], ['leg', 0, 2.15, 5.3, 0, 4.5, 4.4, 5], ['leg', 1, 2.2, 4.4, 0, 4.8, 1.1, 5.4],
  ],
  [ // the shoes
    ['leg', 1, 2, 0, -0.9, 4.7, 0.9, 7], ['leg', 0, 2, 0.6, -0.9, 4.4, 2, 6.6], ['leg', 1, 2, 2.6, 0, 4.3, 0.8, 4.5], ['leg', 1, 2, 4, 0, 4.2, 0.7, 4.4],
  ],
];

let mat: THREE.MeshLambertMaterial | null = null;
function material(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  const c = document.createElement('canvas'); c.width = 40; c.height = 16;
  const x = c.getContext('2d')!;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    x.fillStyle = weaveAt(i, j); x.fillRect(i, j, 1, 1);
    x.fillStyle = ropeAt(i, j); x.fillRect(16 + i, j, 1, 1);
  }
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { // the boss: cane coiled round and round
    const d = Math.hypot(i - 3.5, j - 3.5);
    x.fillStyle = STRAW[d < 1 ? 4 : d < 2 ? 0 : d < 3 ? 3 : 1]; x.fillRect(32 + i, j, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  mat = new THREE.MeshLambertMaterial({ map: t }); mat.color.setScalar(EXPOSURE);
  return mat;
}

const cache = new Map<string, THREE.BufferGeometry>();
/** All boxes of a piece on one bone; `side` -1 for the right arm or leg. */
function geometry(piece: number, at: At, side: number): THREE.BufferGeometry | null {
  const key = `${piece}${at}${side}`, had = cache.get(key);
  if (had) return had;
  const boxes = PIECES[piece].filter((b) => b[0] === at);
  if (!boxes.length) return null;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], [px, py, pz] = PIVOT[at];
  for (const [, stuff, x, y, z, w, h, d] of boxes) {
    const g = new THREE.BoxGeometry(w * PX, h * PX, d * PX), P = g.getAttribute('position'), N = g.getAttribute('normal'), U = g.getAttribute('uv'), base = pos.length / 3;
    // (bones of the right side hang at -x, and so do their boxes)
    const cx = (at === 'arm' || at === 'leg' ? (x - px) * side : x - px) * PX, cy = (y + h / 2 - py) * PX, cz = (z - pz) * PX;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i) + cx, P.getY(i) + cy, P.getZ(i) + cz); nor.push(N.getX(i), N.getY(i), N.getZ(i));
      const f = i >> 2, fw = f < 2 ? d : w, fh = f === 2 || f === 3 ? d : h;
      if (stuff === 2) uv.push((36 + (U.getX(i) - 0.5) * Math.min(8, fw * 1.6)) / 40, 1 - (4 - (U.getY(i) - 0.5) * Math.min(8, fh * 1.6)) / 16);
      else uv.push((stuff * 16 + U.getX(i) * Math.min(16, Math.max(1, Math.round(fw)))) / 40, 1 - (1 - U.getY(i)) * Math.min(16, Math.max(1, Math.round(fh))) / 16);
    }
    for (const q of g.getIndex()!.array) idx.push(base + q);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
  out.userData.shared = true; cache.set(key, out);
  return out;
}

/** Keeps somebody dressed in the pieces a number names (wornBits). */
export class Woven {
  private bits = 0;
  private on: THREE.Mesh[] = [];
  private t = 0;
  constructor(private bones: Bones) {}

  wear(bits: number): void {
    bits &= 15;
    if (bits === this.bits) return;
    this.bits = bits;
    for (const o of this.on) o.removeFromParent();
    this.on.length = 0;
    const b = this.bones, add = (bone: THREE.Object3D | null | undefined, i: number, at: At, side = 1): void => {
      const g = bone && geometry(i, at, side);
      if (!g) return;
      const o = new THREE.Mesh(g, material()); bone.add(o); this.on.push(o);
    };
    // (limbs come left first, and the left ones hang at -x)
    for (let i = 0; i < 4; i++) if (bits & (1 << i)) {
      add(b.head, i, 'head'); add(b.body, i, 'body');
      for (let k = 0; k < 2; k++) { const s = (b.legs[k]?.position.x ?? 0) < 0 ? -1 : 1; add(b.arms?.[k], i, 'arm', s); add(b.legs[k], i, 'leg', s); }
    }
  }
  /** Somebody else's, on fire: seen from outside. */
  burn(dt: number, bits: number, x: number, y: number, z: number): void {
    if (!(bits & 16) || (this.t -= dt) > 0) return;
    this.t = 0.2; smoulder(x, y + 0.3, z, 1.1);
  }
}

/** Smoke and sparks off burning cane, over `h` blocks from y up. */
export function smoulder(x: number, y: number, z: number, h: number): void {
  const at = y + Math.random() * h, a = Math.random() * 6.28;
  particles.smoke(x + Math.cos(a) * 0.2, at, z + Math.sin(a) * 0.2, 2);
  particles.flame(x + Math.cos(a) * 0.3, at, z + Math.sin(a) * 0.3, 0.13);
  if (Math.random() < 0.6) particles.ember(x + Math.sin(a) * 0.3, at, z + Math.cos(a) * 0.3, 0.9);
}
