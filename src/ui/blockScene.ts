// A handful of blocks as one mesh, for pictures: cubes, smaller boxes, plants and
// lanterns in the game's own tiles, gathered on one small sheet.

import * as THREE from 'three';
import type { Atlas } from '../engine/Textures';

interface Quad { tile: string; at: number[]; uv: number[]; n: [number, number, number]; glow: number }

export class Blocks {
  quads: Quad[] = [];
  /** A whole block with its corner at x, y, z. */
  cube(x: number, y: number, z: number, top: string, side: string, bottom = side, glow = 0): void { this.box(x, y, z, 1, 1, 1, top, side, glow, bottom); }
  /** A box, wearing the part of the tile it would cover in its cell. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, top: string, side: string, glow = 0, bottom = side): void {
    const X = x + w, Y = y + h, Z = z + d;
    const q = (tile: string, n: Quad['n'], at: number[], a: number, b: number): void => { this.quads.push({ tile, n, at, uv: [0, 0, a, 0, a, b, 0, b], glow }); };
    q(side, [0, 0, 1], [x, y, Z, X, y, Z, X, Y, Z, x, Y, Z], w, h);
    q(side, [1, 0, 0], [X, y, Z, X, y, z, X, Y, z, X, Y, Z], d, h);
    q(side, [-1, 0, 0], [x, y, z, x, y, Z, x, Y, Z, x, Y, z], d, h);
    q(top, [0, 1, 0], [x, Y, Z, X, Y, Z, X, Y, z, x, Y, z], w, d);
    q(bottom, [0, -1, 0], [x, y, z, X, y, z, X, y, Z, x, y, Z], w, d);
  }
  /** Two crossed sheets, as plants are, 0.8 wide, standing at x, z. */
  cross(x: number, y: number, z: number, tile: string, glow = 0): void {
    const r = 0.36;
    for (const s of [1, -1]) for (const f of [1, -1]) this.quads.push({ tile, n: [0, 1, 0], glow, uv: [0, 0, 1, 0, 1, 1, 0, 1],
      at: [x - r * f, y, z - r * s * f, x + r * f, y, z + r * s * f, x + r * f, y + 0.8, z + r * s * f, x - r * f, y + 0.8, z - r * s * f] });
  }
  /** A paper lantern half a block wide. */
  lamp(x: number, y: number, z: number, paper: string, cap: string): void {
    this.box(x, y + 0.06, z, 0.5, 0.42, 0.5, cap, paper, 1);
    for (const h of [y, y + 0.48]) this.box(x + 0.09, h, z + 0.09, 0.32, 0.06, 0.32, cap, cap);
  }
}

export interface SceneMesh { mesh: THREE.Mesh; dispose: () => void }

export function blockMesh(atlas: Atlas, g: Blocks, tinted: Set<string>): SceneMesh {
  const names = [...new Set(g.quads.map((q) => q.tile))], sheet = document.createElement('canvas');
  sheet.width = names.length * 16; sheet.height = 16;
  const c = sheet.getContext('2d')!;
  names.forEach((n, i) => {
    const t = atlas.tileCanvas(n);
    if (tinted.has(n)) { // leaves and grass wear the green of an ordinary meadow, as their icons do
      const x = t.getContext('2d')!;
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#f0ffbd'; x.fillRect(0, 0, 16, 16);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(atlas.tileCanvas(n), 0, 0);
    }
    c.drawImage(t, i * 16, 0);
  });
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const e = 0.02;
  for (const q of g.quads) {
    const s = pos.length / 3, i = names.indexOf(q.tile);
    pos.push(...q.at);
    for (let k = 0; k < 4; k++) {
      nor.push(...q.n); col.push(q.glow, q.glow, q.glow);
      const u = Math.min(1 - e / 16, Math.max(e / 16, q.uv[k * 2])), v = Math.min(1 - e / 16, Math.max(e / 16, q.uv[k * 2 + 1]));
      uv.push((i + u) / names.length, v);
    }
    idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('shine', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  // what shines goes on a second draw over the first
  const lit = g.quads.some((q) => q.glow > 0);
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace; map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false;
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4 });
  const mesh = new THREE.Mesh(geo, mat);
  let glowMat: THREE.MeshBasicMaterial | null = null, glowGeo: THREE.BufferGeometry | null = null;
  if (lit) {
    glowGeo = geo.clone();
    glowGeo.setAttribute('color', geo.getAttribute('shine'));
    glowMat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.4, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    mesh.add(new THREE.Mesh(glowGeo, glowMat));
  }
  return { mesh, dispose: () => { geo.dispose(); glowGeo?.dispose(); mat.dispose(); glowMat?.dispose(); map.dispose(); } };
}
