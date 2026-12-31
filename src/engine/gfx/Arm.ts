// The bare right arm in first person: the traveller of ui/Pixel.ts and
// mobs/modelsFolk.ts (a rust-coloured coat with a pale trim) seen from their own
// eyes. A closed hand with a thumb, the cuff, the sleeve; one mesh with a small
// picture of its own and the very material of a held block, so it is lit like one
// and costs one draw as before.

import * as THREE from 'three';

/** one texel */
const T = 0.025;
const SKIN = ['#a8744f', '#bd8a65', '#d3a07a', '#e0b390'], COAT = ['#7d3a20', '#9a4726', '#b5562f', '#c4683e'], TRIM = ['#c9b183', '#dcc795', '#ecd9ac', '#f6e8c4'];

/** Colour of texel (x, y) of a face, w x h: a step 0..3 of the part's ramp.
 *  faces: 0 outer side, 1 inner side, 2 back of the hand, 3 palm, 4 elbow, 5 knuckles;
 *  y runs from the elbow to the fingers on the four long ones, from the top down on the rest. */
type Paint = (face: number, x: number, y: number, w: number, h: number) => number;
interface Part { at: [number, number, number]; size: [number, number, number]; ramp: string[]; paint: Paint }

/** a few texels a step darker or lighter, always the same ones */
const fleck = (face: number, x: number, y: number): number => {
  const n = (Math.imul(x * 7 + face * 31 + 3, 73856093) ^ Math.imul(y * 5 + 11, 19349663)) >>> 0;
  return n % 11 === 0 ? 1 : n % 7 === 0 ? -1 : 0;
};
// texels, with the middle of the arm at 0 0 and the fingers towards -z
const PARTS: Part[] = [
  // the hand: four fingers folded over its end, a dark line between them
  { at: [0, 0, -9], size: [5, 5, 7], ramp: SKIN, paint: (f, x, y, w, h) => {
    if (f === 5) return y === h - 1 ? 0 : x === 1 || x === 3 ? 1 : y === 0 ? 3 : 2;
    if (f === 2) return y === h - 1 ? (x === 1 || x === 3 ? 1 : 3) : y === h - 2 && (x === 1 || x === 3) ? 1 : 2 + Math.min(0, fleck(f, x, y));
    if (f === 3) return 1;
    return x === (f ? w - 1 : 0) ? 1 : y === h - 2 ? 1 : 2 + Math.min(0, fleck(f, x, y));
  } },
  { at: [-3.2, -0.5, -9.4], size: [2, 2, 4], ramp: SKIN, paint: (f, _x, y, _w, h) => (f === 3 ? 0 : f === 5 || y === h - 1 ? 3 : 2) }, // thumb
  { at: [0, 0, -4.5], size: [7, 7, 2], ramp: TRIM, paint: (f, x, y) => (f === 3 || f === 5 ? 1 : y === 0 ? 1 : (x + f) % 3 === 0 ? 3 : 2) },   // cuff
  { at: [0, 0, 5], size: [6, 6, 17], ramp: COAT, paint: (f, x, y, w, h) => {
    if (f === 3) return 0;
    // a seam along the outer side and two folds across
    if (f === 0 && x === 3) return 1;
    return y === h - 1 ? 1 : (y === h - 6 && x > 1) || (y === h - 11 && x < w - 2) ? 1 : 2 + fleck(f, x, y);
  } },
];

export function armMesh(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d')!;
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [];
  let u0 = 0, v0 = 0, row = 0;
  // corners from the lower left of the picture round to its upper left, x y z as -1 or 1
  const FACES: [number, number, number][][] = [
    [[1, 1, 1], [1, -1, 1], [1, -1, -1], [1, 1, -1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], LIT = [0.7, 0.86, 1, 0.55, 0.6, 0.9];
  for (const { at, size, ramp, paint } of PARTS) {
    for (let f = 0; f < 6; f++) {
      const w = f < 2 ? size[1] : size[0], h = f < 4 ? size[2] : size[1], long = f < 4;
      if (u0 + w > 64) { u0 = 0; v0 += row; row = 0; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        // (in the picture the fingers are up)
        ctx.fillStyle = ramp[Math.max(0, Math.min(3, paint(f, x, y, w, h)))];
        ctx.fillRect(u0 + x, v0 + (long ? h - 1 - y : y), 1, 1);
      }
      const base = pos.length / 3;
      FACES[f].forEach((k, i) => {
        for (let a = 0; a < 3; a++) pos.push((at[a] + k[a] * size[a] / 2) * T);
        normal.push(...N[f]); col.push(LIT[f], LIT[f], LIT[f]);
        uv.push((u0 + (i === 1 || i === 2 ? w : 0)) / 64, 1 - (v0 + (i < 2 ? h : 0)) / 64);
      });
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      u0 += w; row = Math.max(row, h);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  const map = new THREE.CanvasTexture(c);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, vertexColors: true }));
}
