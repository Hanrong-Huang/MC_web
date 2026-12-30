// Mob model kit: a mob is a small bone tree with boxes hung on it, all merged
// into one rigid-weighted SkinnedMesh over one painted atlas, so an animal
// costs one draw call (plus a second for see-through jelly) instead of one per
// box. Boxes are painted at one texel per model pixel (16 px = 1 block) by
// small painter functions; geometry and textures are built once per kind and
// coat and shared by every individual.
//
// Model space: feet at y = 0, the animal looks down -z, +x is its left-hand
// side of the screen when it faces you. All coordinates are in model pixels
// and absolute (bind pose); bones only add a pivot and an optional rest turn.

import * as THREE from 'three';

export const PX = 1 / 16;
/** Mob skins render a touch brighter than their paint so they hold up against
 *  the baked-light terrain. */
export const EXPOSURE = 1.18;

export type EyeState = 'open' | 'closed' | 'angry';
/** A hide: base colour plus how it is broken up and shaded. */
export interface Coat {
  base: string;
  /** speckle colour and how often it shows (0..1) */
  alt?: string;
  rate?: number;
  /** underside colour; creeps up the lowest part of the flanks */
  belly?: string;
  /** how far up the flank the belly reaches (0..1 of the face height) */
  bellyUp?: number;
  /** back colour, fading down the flanks */
  top?: string;
  /** strength of the mottling (default 0.13) */
  noise?: number;
}
export type Fur = string | Coat;

type RGB = [number, number, number];
const rgbCache = new Map<string, RGB>();
export function rgb(h: string): RGB {
  let c = rgbCache.get(h);
  if (!c) {
    const n = parseInt(h.slice(1, 7), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(h, c);
  }
  return c;
}
const hex2 = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
/** Blend two hex colours. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return `#${hex2(x[0] + (y[0] - x[0]) * t)}${hex2(x[1] + (y[1] - x[1]) * t)}${hex2(x[2] + (y[2] - x[2]) * t)}`;
}
/** Lighten (f > 1) or darken (f < 1) a hex colour. */
export function shade(a: string, f: number): string {
  const x = rgb(a);
  return `#${hex2(x[0] * f)}${hex2(x[1] * f)}${hex2(x[2] * f)}`;
}

/** One box face being painted, w x h texels. Side faces are always stored with
 *  x = 0 at the animal's front, so left and right mirror each other. */
export class Face {
  constructor(private ctx: CanvasRenderingContext2D, private glowCtx: CanvasRenderingContext2D,
    private ox: number, private oy: number, readonly w: number, readonly h: number,
    readonly eye: EyeState, readonly used: { eye: boolean; glow: boolean }, private rng: () => number) {}
  /** a w x h block of colour */
  p(col: string, x: number, y: number, w = 1, h = 1): this {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return this;
    this.ctx.fillStyle = col;
    this.ctx.fillRect(this.ox + x0, this.oy + y0, x1 - x0, y1 - y0);
    return this;
  }
  /** cut texels out (needs the box's `cut` option) */
  clear(x: number, y: number, w = 1, h = 1): this {
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    if (x1 > x0 && y1 > y0) this.ctx.clearRect(this.ox + x0, this.oy + y0, x1 - x0, y1 - y0);
    return this;
  }
  /** paint that also shines on its own in the dark */
  glow(col: string, x: number, y: number, w = 1, h = 1, strength = 1): this {
    this.p(col, x, y, w, h);
    this.used.glow = true;
    this.glowCtx.fillStyle = strength === 1 ? col : shade(col, strength);
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    this.glowCtx.fillRect(this.ox + x0, this.oy + y0, Math.min(this.w, x + w) - x0, Math.min(this.h, y + h) - y0);
    return this;
  }
  /** rows of single-character texels; '.' and ' ' leave the coat showing */
  map(rows: string[], pal: Record<string, string>, x = 0, y = 0): this {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.p(c, x + i, y + j); } });
    return this;
  }
  /** scatter n single texels of a colour */
  dots(col: string, n: number, x = 0, y = 0, w = this.w, h = this.h): this {
    for (let i = 0; i < n; i++) this.p(col, x + Math.floor(this.rng() * w), y + Math.floor(this.rng() * h));
    return this;
  }
  /** paint an eye that blinks: `open` runs with it open, else a lid line */
  eyes(lid: string, open: (f: Face, st: EyeState) => void, closed?: (f: Face) => void): this {
    this.used.eye = true;
    if (this.eye === 'closed') { if (closed) closed(this); else void lid; } else open(this, this.eye);
    return this;
  }
  /** the usual pair of eyes on a face: `lx` = left eye's outer texel, one
   *  white + one pupil texel each, `h` tall, mirrored about the middle */
  pair(lx: number, y: number, o: { white?: string | null; pupil: string; lid: string; h?: number; w?: number; shine?: boolean; glow?: boolean; brow?: string }): this {
    this.used.eye = true;
    const h = o.h ?? 1, w = o.w ?? 2;
    for (const m of [0, 1]) {
      const x = m ? this.w - lx - w : lx;
      if (this.eye === 'closed') { this.p(o.lid, x, y, w, h); this.p(shade(o.lid, 0.6), x, y + h - 1, w, 1); continue; }
      if (o.glow) this.glow(o.pupil, x, y, w, h); else this.p(o.pupil, x, y, w, h);
      if (o.white) this.p(o.white, m ? x + w - 1 : x, y, 1, h);
      if (o.shine) this.p('#ffffff', m ? x + w - 1 : x, y);
      if (this.eye === 'angry' || o.brow) this.p(o.brow ?? shade(o.lid, 0.45), x, y - 1, w, 1);
    }
    return this;
  }
}
type Painter = (f: Face) => void;
/** Painters per face: f front, b back, s both sides, l/r one side, t top, u underside, a all six (first). */
export interface Paint { a?: Painter; f?: Painter; b?: Painter; s?: Painter; l?: Painter; r?: Painter; t?: Painter; u?: Painter }
export interface BoxOpts {
  /** boxes with the same key share one painted patch (legs, ears) */
  key?: string;
  /** grow the box by this many px without changing its paint */
  inflate?: number;
  /** 'jelly' = drawn see-through in a second pass */
  layer?: 'jelly';
  /** transparent texels (fins, whiskers): turns on alpha testing */
  cut?: boolean;
  /** baked turn [rx, ry, rz] about [px, py, pz] (default: the box centre) */
  rot?: [number, number, number];
  at?: [number, number, number];
}

interface BoneSpec { name: string; parent: string | null; x: number; y: number; z: number; rx: number; ry: number; rz: number }
interface BoxSpec { bone: number; x: number; y: number; z: number; w: number; h: number; d: number; fur: Fur; paint?: Paint; o: BoxOpts; tw: number; th: number; td: number; u: number; v: number; own: boolean }

export class Kit {
  bones: BoneSpec[] = [];
  boxes: BoxSpec[] = [];
  private byName = new Map<string, number>();
  /** Add a joint at an absolute pivot, with a rest turn. */
  bone(name: string, parent: string | null, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    this.byName.set(name, this.bones.length);
    this.bones.push({ name, parent, x, y, z, rx, ry, rz });
    return this;
  }
  /** Hang a box on a bone: x and z are its centre, y its underside. */
  box(bone: string, x: number, y: number, z: number, w: number, h: number, d: number, fur: Fur, paint?: Paint, o: BoxOpts = {}): this {
    const b = this.byName.get(bone);
    if (b === undefined) throw new Error(`no bone ${bone}`);
    const t = (v: number): number => Math.max(v === 0 ? 0 : 1, Math.round(v));
    this.boxes.push({ bone: b, x, y: y + h / 2, z, w, h, d, fur, paint, o, tw: t(w), th: t(h), td: t(d), u: 0, v: 0, own: true });
    return this;
  }
}

interface Layer { geo: THREE.BufferGeometry; cut: boolean }
/** Everything individuals of one kind + coat share. */
export interface Template {
  bones: BoneSpec[];
  parents: number[];
  inverses: THREE.Matrix4[];
  solid: Layer | null;
  jelly: Layer | null;
  open: THREE.Texture;
  closed: THREE.Texture | null;
  angry: THREE.Texture | null;
  glow: THREE.Texture | null;
}

function hash(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The hide of one face: soft clumps of a few tones, lit from above, with a
 *  paler belly and a darker spine where the coat asks for them. */
function paintFur(img: ImageData, W: number, ox: number, oy: number, w: number, h: number, fur: Fur, side: 'side' | 'top' | 'bottom', seed: number): void {
  const c: Coat = typeof fur === 'string' ? { base: fur } : fur;
  const base = rgb(side === 'top' && c.top ? c.top : side === 'bottom' && c.belly ? c.belly : c.base);
  const alt = c.alt ? rgb(c.alt) : null, belly = c.belly ? rgb(c.belly) : null, top = c.top ? rgb(c.top) : null;
  const n = c.noise ?? 0.13, rate = c.rate ?? 0.14, up = c.bellyUp ?? 0.25;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const clump = hash(x >> 1, y >> 1, seed), grain = hash(x, y, seed + 7);
      // quantised to a handful of tones, like hand-placed pixels
      const tone = Math.round((clump * 0.65 + grain * 0.35 - 0.5) * 5) / 5;
      let r = base[0], g = base[1], b = base[2];
      if (side === 'side') {
        const t = h > 1 ? y / (h - 1) : 0.5;
        if (belly && h > 2 && t > 1 - up - grain * 0.12) { r = belly[0]; g = belly[1]; b = belly[2]; }
        else if (top && t < 0.22 + grain * 0.16) { r = top[0]; g = top[1]; b = top[2]; }
        else if (alt && hash(x, y, seed + 31) < rate) { r = alt[0]; g = alt[1]; b = alt[2]; }
      } else if (alt && side === 'top' && hash(x, y, seed + 31) < rate) { r = alt[0]; g = alt[1]; b = alt[2]; }
      const lit = side === 'top' ? 1.05 : side === 'bottom' ? 0.84 : 1.05 - 0.15 * (h > 1 ? y / (h - 1) : 0.4);
      const f = lit * (1 + tone * n * 2);
      const i = ((oy + y) * W + ox + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r * f));
      img.data[i + 1] = Math.max(0, Math.min(255, g * f));
      img.data[i + 2] = Math.max(0, Math.min(255, b * f));
      img.data[i + 3] = 255;
    }
  }
}

function makeTex(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/** Lay out, paint and mesh a kit. */
export function bake(k: Kit, wantAngry = false): Template {
  // --- atlas layout: classic box unwraps on shelves
  const keyed = new Map<string, BoxSpec>();
  const own: BoxSpec[] = [];
  for (const b of k.boxes) {
    const key = b.o.key ? `${b.o.key}:${b.tw}x${b.th}x${b.td}` : '';
    const first = key ? keyed.get(key) : undefined;
    if (first) { b.own = false; continue; }
    if (key) keyed.set(key, b);
    own.push(b);
  }
  const need = (b: BoxSpec): [number, number] => [2 * (b.td + b.tw) + 1, b.td + b.th + 1];
  own.sort((a, b) => need(b)[1] - need(a)[1]);
  let W = 64;
  for (const b of own) while (need(b)[0] > W) W *= 2;
  let H = 0;
  for (;;) {
    let x = 0, y = 0, row = 0;
    for (const b of own) {
      const [w, h] = need(b);
      if (x + w > W) { x = 0; y += row; row = 0; }
      b.u = x; b.v = y;
      x += w; row = Math.max(row, h);
    }
    const used = y + row;
    if (used > W * 1.5) { W *= 2; continue; }
    H = 16;
    while (H < used) H *= 2;
    break;
  }
  for (const b of k.boxes) if (!b.own) { const f = keyed.get(`${b.o.key}:${b.tw}x${b.th}x${b.td}`)!; b.u = f.u; b.v = f.v; }

  // --- paint: once per eye state that turns out to matter
  const used = { eye: false, glow: false };
  let glowC: HTMLCanvasElement | null = null;
  const render = (eye: EyeState): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    const gc = document.createElement('canvas');
    gc.width = W; gc.height = H;
    const gx = gc.getContext('2d')!;
    gx.fillStyle = '#000000';
    gx.fillRect(0, 0, W, H);
    const img = ctx.createImageData(W, H);
    own.forEach((b, i) => {
      const { tw: w, th: h, td: d, u, v } = b, s = i * 17 + 3;
      if (b.fur === '') return;
      if (d > 0 && w > 0) { paintFur(img, W, u + d, v, w, d, b.fur, 'top', s); paintFur(img, W, u + d + w, v, w, d, b.fur, 'bottom', s + 1); }
      if (d > 0 && h > 0) { paintFur(img, W, u, v + d, d, h, b.fur, 'side', s + 2); paintFur(img, W, u + d + w, v + d, d, h, b.fur, 'side', s + 2); }
      if (w > 0 && h > 0) { paintFur(img, W, u + d, v + d, w, h, b.fur, 'side', s + 3); paintFur(img, W, u + 2 * d + w, v + d, w, h, b.fur, 'side', s + 4); }
    });
    ctx.putImageData(img, 0, 0);
    own.forEach((b, i) => {
      const P = b.paint;
      if (!P) return;
      const { tw: w, th: h, td: d, u, v } = b;
      let s = i * 7919 + 13;
      const rng = (): number => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; };
      const F = (x: number, y: number, fw: number, fh: number, ...ps: (Painter | undefined)[]): void => {
        if (fw <= 0 || fh <= 0) return;
        const f = new Face(ctx, gx, x, y, fw, fh, eye, used, rng);
        for (const p of ps) p?.(f);
      };
      F(u + d, v + d, w, h, P.a, P.f);
      F(u + 2 * d + w, v + d, w, h, P.a, P.b);
      F(u, v + d, d, h, P.a, P.s, P.r);
      F(u + d + w, v + d, d, h, P.a, P.s, P.l);
      F(u + d, v, w, d, P.a, P.t);
      F(u + d + w, v, w, d, P.a, P.u);
    });
    if (used.glow) glowC = gc;
    return c;
  };
  const open = makeTex(render('open'));
  const closed = used.eye ? makeTex(render('closed')) : null;
  const angry = used.eye && wantAngry ? makeTex(render('angry')) : null;
  const glow = used.glow && glowC ? makeTex(glowC) : null;

  // --- mesh
  const layer = (name: 'solid' | 'jelly'): Layer | null => {
    const list = k.boxes.filter((b) => (b.o.layer ?? 'solid') === name);
    if (!list.length) return null;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
    let cut = false;
    const e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), nv = new THREE.Vector3();
    for (const b of list) {
      cut ||= !!b.o.cut;
      const g = b.o.inflate ?? 0;
      const hw = b.w / 2 + g, hh = b.h / 2 + g, hd = b.d / 2 + g;
      const { tw: w, th: h, td: d, u, v } = b;
      if (b.o.rot) q.setFromEuler(e.set(b.o.rot[0], b.o.rot[1], b.o.rot[2]));
      const at = b.o.at;
      // corner order per face: top-left, top-right, bottom-left, bottom-right
      // as the paint reads; uv rect [x, y, w, h]
      const face = (n: [number, number, number], c: [number, number, number][], r: [number, number, number, number]): void => {
        if (r[2] <= 0 || r[3] <= 0) return;
        const s = pos.length / 3;
        for (let i = 0; i < 4; i++) {
          p.set(c[i][0], c[i][1], c[i][2]); nv.set(n[0], n[1], n[2]);
          if (b.o.rot) {
            if (at) p.set(p.x + b.x - at[0], p.y + b.y - at[1], p.z + b.z - at[2]).applyQuaternion(q).add(nvTmp.set(at[0] - b.x, at[1] - b.y, at[2] - b.z));
            else p.applyQuaternion(q);
            nv.applyQuaternion(q);
          }
          pos.push((p.x + b.x) * PX, (p.y + b.y) * PX, (p.z + b.z) * PX);
          nor.push(nv.x, nv.y, nv.z);
          si.push(b.bone, 0, 0, 0); sw.push(1, 0, 0, 0);
        }
        const x0 = r[0] / W, x1 = (r[0] + r[2]) / W, y0 = 1 - r[1] / H, y1 = 1 - (r[1] + r[3]) / H;
        uv.push(x0, y0, x1, y0, x0, y1, x1, y1);
        // wind each quad to face along its normal
        const A = c[0], B = c[2], C = c[1];
        const cx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
        const cy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
        const cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (cx * n[0] + cy * n[1] + cz * n[2] > 0) idx.push(s, s + 2, s + 1, s + 2, s + 3, s + 1);
        else idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3);
      };
      face([0, 0, -1], [[hw, hh, -hd], [-hw, hh, -hd], [hw, -hh, -hd], [-hw, -hh, -hd]], [u + d, v + d, w, h]);
      face([0, 0, 1], [[-hw, hh, hd], [hw, hh, hd], [-hw, -hh, hd], [hw, -hh, hd]], [u + 2 * d + w, v + d, w, h]);
      face([1, 0, 0], [[hw, hh, -hd], [hw, hh, hd], [hw, -hh, -hd], [hw, -hh, hd]], [u, v + d, d, h]);
      face([-1, 0, 0], [[-hw, hh, -hd], [-hw, hh, hd], [-hw, -hh, -hd], [-hw, -hh, hd]], [u + d + w, v + d, d, h]);
      face([0, 1, 0], [[hw, hh, -hd], [-hw, hh, -hd], [hw, hh, hd], [-hw, hh, hd]], [u + d, v, w, d]);
      face([0, -1, 0], [[hw, -hh, -hd], [-hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], [u + d + w, v, w, d]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(sw, 4, false));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    geo.boundingSphere!.radius *= 1.7; // limbs swing out of the bind pose
    geo.userData.shared = true;
    return { geo, cut };
  };
  const names = k.bones.map((b) => b.name);
  return {
    bones: k.bones,
    parents: k.bones.map((b) => (b.parent === null ? -1 : names.indexOf(b.parent))),
    inverses: k.bones.map((b) => new THREE.Matrix4().makeTranslation(-b.x * PX, -b.y * PX, -b.z * PX)),
    solid: layer('solid'), jelly: layer('jelly'),
    open, closed, angry, glow,
  };
}
const nvTmp = new THREE.Vector3();

/** A posable joint: rest pose kept beside the live one. */
export interface Joint extends THREE.Bone { r0: THREE.Euler; p0: THREE.Vector3 }
export type Joints = Record<string, Joint>;

export interface Built3 {
  group: THREE.Group;
  joints: Joints;
  mats: THREE.MeshLambertMaterial[];
  faces: { mat: THREE.MeshLambertMaterial; open: THREE.Texture; closed: THREE.Texture; angry?: THREE.Texture }[];
}

const WHITE = new THREE.Color(1, 1, 1);

/** Stand an individual up from its shared template. */
export function instantiate(t: Template, jellyOpacity = 0.62): Built3 {
  const group = new THREE.Group();
  const joints: Joints = {};
  const bones: THREE.Bone[] = [];
  t.bones.forEach((s, i) => {
    const b = new THREE.Bone() as Joint;
    const par = t.parents[i];
    const o = par >= 0 ? t.bones[par] : null;
    b.position.set((s.x - (o ? o.x : 0)) * PX, (s.y - (o ? o.y : 0)) * PX, (s.z - (o ? o.z : 0)) * PX);
    b.rotation.order = 'YXZ'; // turn, then tip: how necks and radial arms move
    b.rotation.set(s.rx, s.ry, s.rz);
    b.r0 = b.rotation.clone();
    b.p0 = b.position.clone();
    b.name = s.name;
    joints[s.name] = b;
    bones.push(b);
    (par >= 0 ? bones[par] : group).add(b);
  });
  const skel = new THREE.Skeleton(bones, t.inverses);
  const mats: THREE.MeshLambertMaterial[] = [];
  const faces: Built3['faces'] = [];
  const add = (l: Layer | null, jelly: boolean): void => {
    if (!l) return;
    const m = new THREE.MeshLambertMaterial({ map: t.open });
    m.color.setScalar(EXPOSURE);
    if (l.cut) { m.alphaTest = 0.4; m.side = THREE.DoubleSide; }
    if (jelly) { m.transparent = true; m.opacity = jellyOpacity; }
    if (t.glow) { m.emissiveMap = t.glow; m.emissive.copy(WHITE); m.userData.glows = true; }
    mats.push(m);
    if (t.closed) faces.push({ mat: m, open: t.open, closed: t.closed, angry: t.angry ?? undefined });
    const mesh = new THREE.SkinnedMesh(l.geo, m);
    mesh.bind(skel, IDENT);
    mesh.boundingSphere = l.geo.boundingSphere!;
    mesh.name = jelly ? 'jelly' : 'skin';
    group.add(mesh);
  };
  add(t.solid, false);
  add(t.jelly, true);
  return { group, joints, mats, faces };
}
const IDENT = new THREE.Matrix4();
