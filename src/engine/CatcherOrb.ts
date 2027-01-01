// The rift orb as a small 3D model, shared by the held item (Renderer), the
// thrown orb with its capture and release (EntityManager), the boss's sealing
// throw and the pet cards: a cut crystal standing in a setting of cracked
// stone, with the light of a rift in it. The crystal parts along the rift.

import * as THREE from 'three';
import { GOLDEN_ORB, HEART_ORB } from './pets/items';

/** Signature glow per capturable mob: filled-orb button, inner light, beams. */
export const ORB_GLOW: Record<string, number> = {
  zombie: 0xffc97a, skeleton: 0xe8e4ff, creeper: 0xffa04a, spider: 0xff6a50,
  phantom: 0xa6f28e, cinderling: 0xffa050, ashstalker: 0xff8a3a, emberghast: 0xff7a30,
};
/** The light of an empty one. */
export const ORB_IDLE_GLOW = 0xd8c4ff;

/** What each orb is made of: its crystal, its stone, the light in it. */
export interface OrbSkin { gem: number; deep: number; rim: number; stone: number; glow: number }
const AMETHYST: OrbSkin = { gem: 0xa88ae8, deep: 0x2a1a50, rim: 0xe4d8ff, stone: 0x5d5866, glow: ORB_IDLE_GLOW };
const SKINS: Record<number, OrbSkin> = {
  [GOLDEN_ORB]: { gem: 0xf0c050, deep: 0x4a2e08, rim: 0xfff2c4, stone: 0x5f5080, glow: 0xfff0b0 },
  [HEART_ORB]: { gem: 0xec609e, deep: 0x4a0f30, rim: 0xffdcec, stone: 0xb8842e, glow: 0xa8fbff },
};
export const orbSkin = (id: number): OrbSkin => SKINS[id] ?? AMETHYST;

export interface OrbRig {
  root: THREE.Group;
  /** everything that turns with it */
  spin: THREE.Group;
  /** the crystal; its two halves part along the rift */
  lid: THREE.Group;
  halves: [THREE.Group, THREE.Group];
  /** the light of the rift, in the crystal and in the cracks of the stone */
  button: THREE.MeshBasicMaterial;
  /** additive halo around it */
  halo: THREE.Sprite;
  /** light on the stone the creature stands on */
  floor: THREE.MeshBasicMaterial;
  /** the rift standing in the crystal */
  rift: THREE.Mesh;
  /** whoever is in it, standing on the stone */
  inner: THREE.Group;
  R: number;
}

let glowTex: THREE.Texture | null = null;

/** Soft round additive glow (shared by halos, beams' ends and the release flash). */
export function orbGlowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

let starTex: THREE.Texture | null = null;

/** A four-point twinkle star (capture click burst, flight trail glints). */
export function orbStarTexture(): THREE.Texture {
  if (starTex) return starTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 7);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  x.fillStyle = 'rgba(255,255,255,0.95)';
  x.beginPath();
  // slim diamond rays along both axes
  x.moveTo(16, 0); x.lineTo(18, 14); x.lineTo(32, 16); x.lineTo(18, 18);
  x.lineTo(16, 32); x.lineTo(14, 18); x.lineTo(0, 16); x.lineTo(14, 14);
  x.closePath();
  x.fill();
  starTex = new THREE.CanvasTexture(c);
  return starTex;
}

/** A face with corners in order, as two triangles, each with its own flat normal. */
function solid(faces: [number, number, number][][]): THREE.BufferGeometry {
  const v: number[] = [];
  for (const f of faces) for (let i = 2; i < f.length; i++) v.push(...f[0], ...f[i - 1], ...f[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** rings of the cut, from the foot up: height, and how far out */
const CUT: [number, number][] = [[-0.52, 0.52], [-0.18, 0.9], [0.32, 0.86], [0.88, 0.2]];
/** Eight sides, a flat one to the front; the cut between the halves runs down the middle of it. */
function corner(R: number, s: 1 | -1, r: number, i: number): THREE.Vector3 {
  const [y, d] = CUT[r], a = i === 0 ? 0 : i === 5 ? Math.PI : (i - 0.5) / 4 * Math.PI, l = (i % 5 ? 1 : Math.cos(Math.PI / 8)) * d * R;
  return new THREE.Vector3(s * Math.sin(a) * l, y * R, Math.cos(a) * l);
}
/** One half of the crystal (`s`: which side), open toward the other. */
function half(R: number, s: 1 | -1): THREE.BufferGeometry {
  const at = (r: number, i: number): [number, number, number] => { const p = corner(R, s, r, i); return [p.x, p.y, p.z]; }, faces: [number, number, number][][] = [];
  for (let i = 0; i < 5; i++) for (let r = 0; r < 3; r++) faces.push(s > 0 ? [at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)] : [at(r, i), at(r + 1, i), at(r + 1, i + 1), at(r, i + 1)]);
  const top = [0, 1, 2, 3, 4, 5].map((i) => at(3, i));
  faces.push(s > 0 ? top : top.reverse());
  return solid(faces);
}

/** blocks of light, point to point like a gate: height, width, how far off the middle (in sixteenths) */
const SEAM: [number, number, number][] = [[-6.6, 0.7, 0], [-5.4, 1.1, 0.4], [-4, 1.6, 0.2], [-2.4, 2.3, -0.3], [-0.6, 2.9, 0], [1.4, 3, 0.3], [3.4, 2.4, 0], [5.2, 1.8, -0.4], [6.8, 1.2, 0.1], [8.2, 0.8, 0.4], [9.4, 0.5, 0.1]];
function boxes(list: [number, number, number, number, number, number, number?][], u: number): THREE.BufferGeometry {
  const v: number[] = [], n: number[] = [], m = new THREE.Matrix4();
  for (const [x, y, z, w, h, d, turn] of list) {
    const b = new THREE.BoxGeometry(w * u, h * u, d * u).toNonIndexed();
    b.applyMatrix4(m.makeRotationY(turn ?? 0).setPosition(x * u, y * u, z * u));
    v.push(...b.attributes.position.array); n.push(...b.attributes.normal.array); b.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}

/** Build the orb. `glow` colours its light (a creature's ORB_GLOW when full);
 *  `figurine` stands in it, with the rift behind. */
export function buildOrbRig(R: number, glow = ORB_IDLE_GLOW, figurine?: THREE.Object3D, skin: OrbSkin = AMETHYST): OrbRig {
  const root = new THREE.Group(), spin = new THREE.Group(), u = R / 10;
  root.add(spin);

  // the setting: a foot, a wider block on it, and four broken claws that hold the crystal
  const dark = new THREE.Color(skin.stone).multiplyScalar(0.62), stone = new THREE.MeshPhongMaterial({ color: skin.stone, specular: 0x2a2634, shininess: 12, flatShading: true }), shade = new THREE.MeshPhongMaterial({ color: dark, specular: 0x1c1826, shininess: 10, flatShading: true });
  spin.add(new THREE.Mesh(boxes([[0, -9.2, 0, 10.4, 1.6, 10.4], [0, -7.3, 0, 13, 2.4, 13]], u), shade));
  spin.add(new THREE.Mesh(boxes([
    [6, -5.4, 6, 3, 3.6, 3], [-6, -5.8, 6, 3, 2.8, 3], [6, -5.8, -6, 3, 2.8, 3], [-6, -5.2, -6, 3, 4, 3],
    [6.6, -2.7, 6.6, 1.9, 2.4, 1.9], [-6.6, -3.6, 6.6, 1.9, 1.9, 1.9],
    [0, -6.5, 0, 11.4, 1.5, 11.4], [3.4, -8.6, 5.3, 2.6, 1.6, 1.4], [-4.2, -9, 5.2, 2, 1.5, 1.2], [5.3, -8.8, -2, 1.3, 1.6, 2.6], [-5.3, -8.7, 1.6, 1.2, 1.7, 2.2],
  ], u), stone));
  const button = new THREE.MeshBasicMaterial({ color: glow });
  // cracks in the stone, lit from within
  const cracks: [number, number, number, number, number, number][] = [];
  for (const [z, s] of [[6.62, 1], [-6.62, -1]]) cracks.push([0, -6.5, z * 0.93, 0.7, 1.5, 0.7], [0.6 * s, -7.4, z, 0.7, 0.9, 0.3], [-0.2 * s, -8.2, z, 0.8, 0.9, 0.3], [-1 * s, -7.8, z, 1, 0.45, 0.3], [1.5 * s, -7, z, 1.2, 0.45, 0.3]);
  for (const [x, s] of [[6.62, 1], [-6.62, -1]]) cracks.push([x, -7, 0.8 * s, 0.3, 1.6, 0.6], [x, -7.9, 0.1 * s, 0.3, 0.6, 1.2]);
  spin.add(new THREE.Mesh(boxes(cracks, u), button));
  // where it stands: the top of the stone, that takes on the light
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x2a1c44 }), floor = new THREE.Mesh(new THREE.CircleGeometry(R * 0.6, 8, Math.PI / 8), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.565 * R;
  spin.add(floor);

  // the rift itself, in the middle, or behind whoever is in there
  const rift = new THREE.Mesh(boxes(SEAM.map(([y, w, x], i) => [x, y, 0, w, i < SEAM.length - 1 ? SEAM[i + 1][0] - y + 0.3 : 0.8, w * 0.8]), u * 0.8), button);
  if (figurine) { rift.position.z = -R * 0.55; rift.scale.set(0.8, 1, 0.4); }
  spin.add(rift);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbGlowTexture(), color: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  halo.scale.setScalar(R * 1.1);
  if (figurine) halo.position.z = -R * 0.5;
  spin.add(halo);

  const inner = new THREE.Group();
  inner.position.y = -0.56 * R;
  spin.add(inner);
  if (figurine) inner.add(figurine);

  // the crystal, in two halves, each on a hinge at its foot
  const lid = new THREE.Group(), full = !!figurine;
  spin.add(lid);
  const back = new THREE.MeshPhongMaterial({ color: skin.gem, emissive: skin.deep, specular: 0xffffff, shininess: 30, flatShading: true, transparent: true, opacity: full ? 0.24 : 0.55, depthWrite: false, side: THREE.BackSide });
  const front = new THREE.MeshPhongMaterial({ color: skin.gem, emissive: full ? 0x000000 : skin.deep, specular: 0xffffff, shininess: 70, flatShading: true, transparent: true, opacity: full ? 0.05 : 0.36, depthWrite: false });
  const edge = new THREE.MeshBasicMaterial({ color: skin.rim, transparent: true, opacity: full ? 0.15 : 0.34, depthWrite: false, blending: THREE.AdditiveBlending });
  const halves = ([1, -1] as const).map((s) => {
    const h = new THREE.Group(), g = half(R, s), hinge = new THREE.Vector3(s * R * 0.3, -0.52 * R, 0);
    h.position.copy(hinge);
    const put = (m: THREE.Mesh, order: number): void => { m.position.copy(hinge).negate(); m.renderOrder = order; h.add(m); };
    put(new THREE.Mesh(g, back), 1); put(new THREE.Mesh(g, front), 2); put(new THREE.Mesh(edges(R, s), edge), 3);
    lid.add(h);
    return h;
  }) as [THREE.Group, THREE.Group];
  return { root, spin, lid, halves, button, halo, floor: floorMat, rift, inner, R };
}

/** The cut's edges as thin bars of light. */
function edges(R: number, s: 1 | -1): THREE.BufferGeometry {
  const at = (r: number, i: number): THREE.Vector3 => corner(R, s, r, i), v: number[] = [], n: number[] = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number): void => {
    const d = b.clone().sub(a), g = new THREE.BoxGeometry(w, w, d.length()).toNonIndexed(), m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0.01, 1, 0.02)).setPosition(a.clone().addScaledVector(d, 0.5));
    g.applyMatrix4(m); v.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); g.dispose();
  };
  for (let i = 1; i < 5; i++) { bar(at(1, i), at(2, i), R * 0.022); bar(at(2, i), at(3, i), R * 0.026); bar(at(0, i), at(1, i), R * 0.016); }
  for (let i = 0; i < 5; i++) { bar(at(2, i), at(2, i + 1), R * 0.026); bar(at(3, i), at(3, i + 1), R * 0.03); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}

/** Part the crystal along the rift: 0 = shut, 1 = wide open. The rift opens with it. */
export function setOrbOpen(rig: OrbRig, a: number): void {
  const k = Math.max(0, Math.min(1, a)), R = rig.R;
  rig.halves.forEach((h, i) => { const s = i ? -1 : 1; h.rotation.z = -s * k * 0.95; h.position.x = s * R * (0.3 + k * 0.16); });
  rig.rift.scale.x = rig.rift.scale.z = 1 + k * 2.4;
}

/** Scale a mob mesh to stand inside an orb of radius R (facing out the front). */
export function fitFigurine(mesh: THREE.Object3D, R: number): THREE.Group {
  const holder = new THREE.Group();
  holder.add(mesh);
  mesh.rotation.y = Math.PI; // mob models face -z; the orb's front is +z
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  const s = Math.min((R * 1.22) / Math.max(1e-3, size.y), (R * 1.52) / Math.max(1e-3, size.x, size.z, Math.hypot(size.x, size.z) * 0.86));
  holder.scale.setScalar(s);
  // stand it on the stone, centred
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  mesh.position.set(-cx, -box.min.y + 0.01, -cz);
  return holder;
}

/** Free the orb's geometries + materials (shared textures stay cached). */
export function disposeOrb(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    // sprites share one static quad geometry: never dispose that
    if (m.geometry && !(o as THREE.Sprite).isSprite) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) mat.dispose();
  });
}
