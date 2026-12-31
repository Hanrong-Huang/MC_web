// Small pictures of the game's own models and blocks, drawn on the processor
// into a canvas of a few dozen dots: no second renderer, no reading back from
// the graphics card, and they come out as the pixel drawings the rest of the
// menus are made of. Each is drawn once and kept.

import * as THREE from 'three';
import { B, TINTED_TILES, def } from '../engine/Blocks';
import type { Atlas } from '../engine/Textures';

/** What is drawn: corners in blocks, their place on the texture, and the picture. */
export interface Tris {
  pos: number[]; uv: number[];
  /** one entry for each triangle */
  tex: ImageData[]; tint: number[]; glow: (ImageData | null)[];
  /** 1 = lit the same from everywhere, 2 = jelly: every other dot is left out */
  flat: number[];
}
export const tris = (): Tris => ({ pos: [], uv: [], tex: [], tint: [], glow: [], flat: [] });

const pixels = new WeakMap<object, ImageData>();
function read(src: HTMLCanvasElement): ImageData {
  let d = pixels.get(src);
  if (!d) pixels.set(src, d = src.getContext('2d')!.getImageData(0, 0, src.width, src.height));
  return d;
}

const V = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector4();
/** The triangles of a model as it stands. */
export function fromModel(root: THREE.Object3D, out = tris()): Tris {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshLambertMaterial, g = mesh.geometry, p = g.getAttribute('position'), t = g.getAttribute('uv'), img = mat.map?.image as HTMLCanvasElement | undefined;
    if (!p || !t || !img?.getContext) return;
    const tex = read(img), glowC = mat.emissiveMap?.image as HTMLCanvasElement | undefined, glow = glowC?.getContext ? read(glowC) : null;
    const skin = (o as THREE.SkinnedMesh).isSkinnedMesh ? o as THREE.SkinnedMesh : null, si = skin && g.getAttribute('skinIndex');
    const n = g.index ? g.index.count : p.count, c = mat.color;
    const tint = (Math.min(255, Math.round(255 * Math.min(1, c.r))) << 16) | (Math.min(255, Math.round(255 * Math.min(1, c.g))) << 8) | Math.min(255, Math.round(255 * Math.min(1, c.b)));
    const at = (i: number): void => {
      V.fromBufferAttribute(p, i);
      if (skin && si) { // (every corner hangs on one bone)
        const b = si.getX(i);
        M.multiplyMatrices(skin.skeleton.bones[b].matrixWorld, skin.skeleton.boneInverses[b]);
        S.set(V.x, V.y, V.z, 1).applyMatrix4(M); V.set(S.x, S.y, S.z);
      } else V.applyMatrix4(mesh.matrixWorld);
      out.pos.push(V.x, V.y, V.z);
      out.uv.push(t.getX(i) * tex.width, (mat.map!.flipY ? 1 - t.getY(i) : t.getY(i)) * tex.height);
    };
    for (let i = 0; i < n; i += 3) {
      for (let j = 0; j < 3; j++) at(g.index ? g.index.getX(i + j) : i + j);
      out.tex.push(tex); out.tint.push(tint); out.glow.push(glow); out.flat.push(mat.transparent ? 2 : 0);
    }
  });
  return out;
}

// --- blocks ---------------------------------------------------------------------------------

/** [x, y, z, block id, height 0..1 or 'x' for a plant] */
export type Cube = readonly [number, number, number, number, (number | 'x')?];
const GRASS = 0xb4e070;
/** A little piece of land out of the game's own blocks; hidden faces are left out. */
export function fromBlocks(cubes: readonly Cube[], atlas: Atlas, out = tris()): Tris {
  const sheet = read(atlas.canvas), full = new Set(cubes.filter((c) => c[4] === undefined).map((c) => `${c[0]},${c[1]},${c[2]}`));
  const quad = (a: number[], b: number[], c: number[], d: number[], name: string, flat: number): void => {
    const r = atlas.rect(name), W = sheet.width, H = sheet.height, u0 = r.u0 * W, v0 = r.v0 * H, u1 = r.u1 * W, v1 = r.v1 * H, tint = TINTED_TILES.has(name) ? GRASS : 0xffffff;
    out.pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    out.uv.push(u0, v0, u1, v0, u0, v1, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 2; i++) { out.tex.push(sheet); out.tint.push(tint); out.glow.push(null); out.flat.push(flat); }
  };
  for (const [x, y, z, id, how] of cubes) {
    const f = def(id).faces;
    if (!f || id === B.AIR) continue;
    if (how === 'x') {
      quad([x, y + 1, z], [x + 1, y + 1, z + 1], [x, y, z], [x + 1, y, z + 1], f.sides, 1);
      quad([x + 1, y + 1, z], [x, y + 1, z + 1], [x + 1, y, z], [x, y, z + 1], f.sides, 1);
      continue;
    }
    const h = y + (how ?? 1), hid = (dx: number, dy: number, dz: number): boolean => full.has(`${x + dx},${y + dy},${z + dz}`);
    if (how !== undefined || !hid(0, 1, 0)) quad([x, h, z], [x + 1, h, z], [x, h, z + 1], [x + 1, h, z + 1], f.top, 0);
    if (!hid(0, -1, 0)) quad([x, y, z + 1], [x + 1, y, z + 1], [x, y, z], [x + 1, y, z], f.bottom ?? f.sides, 0);
    if (!hid(0, 0, -1)) quad([x + 1, h, z], [x, h, z], [x + 1, y, z], [x, y, z], f.sides, 0);
    if (!hid(0, 0, 1)) quad([x, h, z + 1], [x + 1, h, z + 1], [x, y, z + 1], [x + 1, y, z + 1], f.front ?? f.sides, 0);
    if (!hid(-1, 0, 0)) quad([x, h, z], [x, h, z + 1], [x, y, z], [x, y, z + 1], f.sides, 0);
    if (!hid(1, 0, 0)) quad([x + 1, h, z + 1], [x + 1, h, z], [x + 1, y, z + 1], [x + 1, y, z], f.sides, 0);
  }
  return out;
}

// --- drawing ------------------------------------------------------------------------------------

export interface Look {
  w: number; h: number;
  /** the camera goes round by `yaw` and looks down by `pitch` */
  yaw: number; pitch: number;
  /** dots kept free at the rim */
  rim?: number;
  /** dots per block, instead of what fits */
  scale?: number;
  /** a dark line round the whole */
  line?: boolean;
  /** light is this strong at the least */
  dim?: number;
}
const LINE: [number, number, number] = [20, 15, 12];

/** Draw it: parallel lines stay parallel, the nearest dot wins, light from the upper left. */
export function draw(t: Tris, look: Look): HTMLCanvasElement {
  const { w, h } = look, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d')!, img = cx.createImageData(w, h), px = img.data, deep = new Float32Array(w * h).fill(-1e9);
  const n = t.pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  const cy = Math.cos(look.yaw), sy = Math.sin(look.yaw), cp = Math.cos(look.pitch), sp = Math.sin(look.pitch);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) {
    const x = t.pos[i * 3], y = t.pos[i * 3 + 1], z = t.pos[i * 3 + 2], a = x * cy - z * sy, b = x * sy + z * cy;
    X[i] = a; Y[i] = -(y * cp - b * sp); Z[i] = y * sp + b * cp;
    if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i];
    if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i];
  }
  if (!n) return cv;
  const rim = look.rim ?? 3, k = look.scale ?? Math.min((w - rim * 2) / (x1 - x0), (h - rim * 2) / (y1 - y0));
  const ox = w / 2 - (x0 + x1) / 2 * k, oy = h / 2 - (y0 + y1) / 2 * k;
  for (let i = 0; i < n; i++) { X[i] = X[i] * k + ox; Y[i] = Y[i] * k + oy; }
  for (let q = 0; q < n / 3; q++) {
    const a = q * 3, b = a + 1, c = a + 2, area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]);
    if (Math.abs(area) < 1e-4) continue;
    // which way it faces, turned toward the viewer
    const ux = X[b] - X[a], uy = Y[b] - Y[a], uz = (Z[b] - Z[a]) * k, vx = X[c] - X[a], vy = Y[c] - Y[a], vz = (Z[c] - Z[a]) * k;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) * (nz < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l;
    const lit = t.flat[q] === 1 ? 1 : Math.min(1.12, Math.max(look.dim ?? 0.5, 0.62 - 0.42 * ny - 0.2 * nx + 0.16 * nz));
    const tex = t.tex[q], tw = tex.width, th = tex.height, td = tex.data, glow = t.glow[q]?.data, tn = t.tint[q], tr = (tn >> 16) / 255 * lit, tg = ((tn >> 8) & 255) / 255 * lit, tb = (tn & 255) / 255 * lit;
    const lx = Math.max(0, Math.floor(Math.min(X[a], X[b], X[c]))), hx = Math.min(w - 1, Math.ceil(Math.max(X[a], X[b], X[c]))), ly = Math.max(0, Math.floor(Math.min(Y[a], Y[b], Y[c]))), hy = Math.min(h - 1, Math.ceil(Math.max(Y[a], Y[b], Y[c])));
    for (let y = ly; y <= hy; y++) for (let x = lx; x <= hx; x++) {
      const sx = x + 0.5, sy_ = y + 0.5;
      const wb = ((sx - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (sy_ - Y[a])) / area, wc = ((X[b] - X[a]) * (sy_ - Y[a]) - (sx - X[a]) * (Y[b] - Y[a])) / area, wa = 1 - wb - wc;
      if ((t.flat[q] === 2 && (x + y) & 1) || wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
      const z = wa * Z[a] + wb * Z[b] + wc * Z[c], i = y * w + x;
      if (z <= deep[i]) continue;
      const u = Math.max(0, Math.min(tw - 1, Math.floor(wa * t.uv[a * 2] + wb * t.uv[b * 2] + wc * t.uv[c * 2]))), v = Math.max(0, Math.min(th - 1, Math.floor(wa * t.uv[a * 2 + 1] + wb * t.uv[b * 2 + 1] + wc * t.uv[c * 2 + 1]))), s = (v * tw + u) * 4;
      if (td[s + 3] < 110) continue;
      deep[i] = z;
      const o = i * 4, gr = glow ? glow[s] : 0, gg = glow ? glow[s + 1] : 0, gb = glow ? glow[s + 2] : 0;
      px[o] = Math.max(gr, td[s] * tr); px[o + 1] = Math.max(gg, td[s + 1] * tg); px[o + 2] = Math.max(gb, td[s + 2] * tb); px[o + 3] = 255;
    }
  }
  if (look.line !== false) outline(img);
  cx.putImageData(img, 0, 0);
  return cv;
}

function outline(img: ImageData): void {
  const { width: w, height: h, data: d } = img, on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (on[i] || !((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < h - 1 && on[i + w]))) continue;
    d[i * 4] = LINE[0]; d[i * 4 + 1] = LINE[1]; d[i * 4 + 2] = LINE[2]; d[i * 4 + 3] = 255;
  }
}

/** The same picture as a shadow, or as a drawing in one colour. */
export function toned(src: HTMLCanvasElement, how: 'shadow' | 'sketch'): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = src.width; cv.height = src.height;
  const c = cv.getContext('2d')!;
  c.drawImage(src, 0, 0);
  const img = c.getImageData(0, 0, cv.width, cv.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (how === 'shadow') { d[i] = 20; d[i + 1] = 15; d[i + 2] = 12; continue; }
    const v = Math.round((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255 * 7) / 7;
    d[i] = 44 + v * 168; d[i + 1] = 35 + v * 153; d[i + 2] = 27 + v * 124;
  }
  c.putImageData(img, 0, 0);
  return cv;
}
