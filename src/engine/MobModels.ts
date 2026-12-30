// Procedural mob models: hierarchical box-limb meshes with painted 8x8 skins,
// sized from the vanilla model boxes (1 model pixel = 1/16 block). Split out of
// EntityManager, which owns spawning, AI and the per-frame animation.
//
// Skins stay clean: a flat base colour, gentle top-lit vertical shading and
// sparse low-contrast speckle. Faces, spots and markings are painted on top;
// silhouette features (snouts, horns, wattles, wool) are extra boxes.

import * as THREE from 'three';
import type { MobKind } from './EntityManager';
import type { Joints } from './mobs/rig';
import { buildRigged } from './mobs/registry';
import { rollNewVariant } from './mobs/kinds';

/** Model pixel (vanilla mob models are authored on a 16 px/block grid). */
const P = 1 / 16;

/** Mob skins render a touch brighter than their paint so they hold up against
 *  the baked-light terrain (Lambert sides otherwise read muddy grey). */
export const MOB_EXPOSURE = 1.18;

export interface LimbSet {
  /** the joints of a rigged model (src/engine/mobs), posed by animateRig */
  rig?: Joints;
  /** the neck joint, where the model has one (horse barding hangs on it) */
  neck?: THREE.Object3D;
  legs: THREE.Group[];
  arms?: THREE.Group[];
  head?: THREE.Object3D;
  /** swaying tail (wolf, horse, cat) */
  tail?: THREE.Object3D;
  /** axis the tail swings around: 'y' for a tail held out back, 'z' for one that hangs */
  tailAxis?: 'y' | 'z';
  /** group bobbed gently while idle (body breathing) */
  body?: THREE.Object3D;
  /** ear groups (wolf, cat) for occasional twitches */
  ears?: THREE.Object3D[];
  /** chicken wings: flap when falling / startled */
  wings?: THREE.Group[];
  /** eyes that blink: each face material with its open/closed textures */
  faces?: { mat: THREE.MeshLambertMaterial; open: THREE.Texture; closed: THREE.Texture; angry?: THREE.Texture }[];
  /** the sheep's fleece layer (hidden once sheared) */
  wool?: THREE.Object3D[];
  /** collar shown while tamed (wolf, cat) */
  collar?: THREE.Object3D;
  /** leg length in blocks: short legs step faster for the same ground speed */
  legLen: number;
  /** skeleton bow (drawn while aiming) */
  bow?: THREE.Object3D;
  /** weapon gripped in the right hand (piglin sword / crossbow, wither sword) */
  weapon?: THREE.Object3D;
  /** a gold ingot in the left hand, shown while a piglin admires it */
  offhand?: THREE.Object3D;
  /** blaze rod rings, top to bottom (each spins its own way) */
  rods?: THREE.Object3D[];
  /** magma cube slices, bottom to top (spread apart mid-jump) */
  slices?: THREE.Object3D[];
  /** strider bristles (waggle as it walks, droop when cold) */
  hair?: THREE.Object3D[];
  /** strider warm/cold skin pairs: it turns purple and shivers off the lava */
  chill?: { mat: THREE.MeshLambertMaterial; warm: THREE.Texture; cold: THREE.Texture }[];
}

/** Magma cube size (model scale, hitbox multiple) per variant. */
export const MAGMA_SIZES = [1, 2, 4];

/** Horse coat palettes: [body, speckle, mane/tail]. */
export const HORSE_COATS: [string, string, string][] = [
  ['#6b4a2b', '#5a3d22', '#2a1a0e'], // brown
  ['#d8c8a8', '#c8b894', '#8a6a44'], // creamy
  ['#3a2c22', '#2c2018', '#161009'], // black
  ['#a06038', '#8a4f2c', '#e8d8b0'], // chestnut, flaxen mane
  ['#cfcfcf', '#bcbcbc', '#9a9a9a'], // white/grey
];

/** Cat coat palettes: [body, speckle, belly/paws]. */
export const CAT_COATS: [string, string, string][] = [
  ['#3a3530', '#2a2520', '#e8e4da'], // tuxedo
  ['#e0913e', '#c2762c', '#f4dcb0'], // ginger tabby
  ['#ede0c8', '#dccfb4', '#fbf6ea'], // siamese (dark points painted on)
  ['#2a2a2a', '#1c1c1c', '#3a3a3a'], // black
];

/** Sheep fleece colours [base, speckle] with vanilla-ish natural spawn weights. */
export const SHEEP_COATS: [string, string, number][] = [
  ['#f1f1ec', '#e2e2dc', 81.8], // white
  ['#a8a8a2', '#9a9a94', 5],    // light grey
  ['#55595c', '#4b4f52', 5],    // grey
  ['#26262b', '#1d1d22', 5],    // black
  ['#86582f', '#774d28', 3],    // brown
  ['#f2a3bc', '#e493ad', 0.2],  // pink (rare!)
];

/** Rabbit coats: [fur, speckle, belly/tail]. Brown, white (snow), gold
 *  (desert), black-and-white, salt-and-pepper. */
export const RABBIT_COATS: [string, string, string][] = [
  ['#8a6a4c', '#7a5c40', '#e8dccb'],
  ['#f0f0ec', '#e2e2dc', '#ffffff'],
  ['#d9b77a', '#c9a669', '#f3e6c6'],
  ['#2a2a2a', '#1f1f1f', '#f0f0ec'],
  ['#7a766e', '#66625a', '#d6d2c8'],
];

/** Villager outfits: [robe, robe speckle, trim]. */
export const VILLAGER_OUTFITS: [string, string, string][] = [
  ['#6e4c31', '#62432b', '#4a3222'], // plains (brown robe)
  ['#7d5b37', '#6f5030', '#d9c168'], // farmer (straw hat)
  ['#e6dfd0', '#d8d0bf', '#a8322e'], // librarian (white robe, red trim)
  ['#6f3a86', '#62327a', '#e0b84a'], // cleric (purple, gold trim)
  ['#6b4a31', '#5e412b', '#2b2b2e'], // smith (black apron)
];

/** Roll a coat/outfit variant for a freshly spawned mob. */
export function rollVariant(kind: MobKind): number {
  const fresh = rollNewVariant(kind);
  if (fresh !== null) return fresh;
  if (kind === 'horse') return (Math.random() * HORSE_COATS.length) | 0;
  if (kind === 'cat') return (Math.random() * CAT_COATS.length) | 0;
  if (kind === 'villager') return (Math.random() * VILLAGER_OUTFITS.length) | 0;
  if (kind === 'rabbit') return (Math.random() * RABBIT_COATS.length) | 0;
  // piglins: bit 0 = crossbow (else golden sword), bit 1 = golden helmet
  if (kind === 'piglin') return (Math.random() < 0.5 ? 1 : 0) | (Math.random() < 0.2 ? 2 : 0);
  if (kind === 'magma_cube') { const r = Math.random(); return r < 0.4 ? 0 : r < 0.75 ? 1 : 2; }
  if (kind === 'sheep') {
    const total = SHEEP_COATS.reduce((s, c) => s + c[2], 0);
    let r = Math.random() * total;
    for (let i = 0; i < SHEEP_COATS.length; i++) { r -= SHEEP_COATS[i][2]; if (r <= 0) return i; }
  }
  return 0;
}

/** "#rrggbb" -> [r,g,b]. */
function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

type Ctx = CanvasRenderingContext2D;
/** Paint a w×h pixel block. */
function px(ctx: Ctx, col: string, x: number, y: number, w = 1, h = 1): void {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
}

export class MobModels {
  private skinCache = new Map<string, THREE.Texture>();

  /** 8×8 skin: flat base + gentle top-lit shading + sparse speckle, then an
   *  optional paint pass for faces/markings. Cached by key. */
  skin(key: string, base: string, speckle: string, paint?: (ctx: Ctx) => void, speckRate = 0.12): THREE.Texture {
    const cached = this.skinCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const ctx = c.getContext('2d')!;
    const [br, bg, bb] = hexRgb(base);
    const [sr, sg, sb] = hexRgb(speckle);
    let s = 7;
    for (let i = 0; i < key.length; i++) s = (s * 31 + key.charCodeAt(i)) % 2147483647;
    s = s || 1;
    const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let y = 0; y < 8; y++) {
      const shade = 1 + (3.5 - y) / 3.5 * 0.1; // lighter up top, darker low
      for (let x = 0; x < 8; x++) {
        const speck = rng() < speckRate;
        const f = shade * (1 + (rng() - 0.5) * 0.05);
        const r = speck ? sr : br, gg = speck ? sg : bg, b = speck ? sb : bb;
        ctx.fillStyle = `rgb(${clamp255(r * f)},${clamp255(gg * f)},${clamp255(b * f)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (paint) paint(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; // painted in sRGB; linear read washed every mob out
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    this.skinCache.set(key, tex);
    return tex;
  }

  private mat(tex: THREE.Texture, mats: THREE.MeshLambertMaterial[]): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ map: tex });
    m.color.setScalar(MOB_EXPOSURE);
    mats.push(m);
    return m;
  }

  /** Face material with a blink frame: `paint(ctx, closed)` draws the face with
   *  the eyes open or shut. Registers the pair on `limbs.faces`. */
  private face(key: string, base: string, speckle: string, paint: (ctx: Ctx, closed: boolean) => void,
    mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>): THREE.MeshLambertMaterial {
    const open = this.skin(key, base, speckle, (ctx) => paint(ctx, false));
    const closed = this.skin(key + '_blink', base, speckle, (ctx) => paint(ctx, true));
    const m = this.mat(open, mats);
    (limbs.faces ??= []).push({ mat: m, open, closed });
    return m;
  }

  private box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[],
    x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  /** Six-face material list with a distinct front (-z) face. */
  private front(side: THREE.Material, face: THREE.Material): THREE.Material[] {
    return [side, side, side, side, side, face];
  }

  /** Leg pivot at the hip so sine swings look right. */
  private leg(w: number, len: number, mat: THREE.Material | THREE.Material[], x: number, hipY: number, z: number, d = w): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, hipY, z);
    g.add(this.box(w, len, d, mat, 0, -len / 2, 0));
    return g;
  }

  /** Transparent 8×8 overlay texture (eye glints, markings on a plane). */
  private overlay(key: string, paint: (ctx: Ctx) => void): THREE.Texture {
    const cached = this.skinCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const ctx = c.getContext('2d')!;
    paint(ctx);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    this.skinCache.set(key, tex);
    return tex;
  }

  build(kind: MobKind, variant = 0): { mesh: THREE.Group; limbs: LimbSet; mats: THREE.MeshLambertMaterial[] } {
    // overworld animals and monsters are rigged, one-draw-call models
    const r = buildRigged(kind, variant);
    if (r) {
      const J = r.joints;
      return {
        mesh: r.mesh, mats: r.mats,
        limbs: { legs: [], head: J.head, neck: J.neck, body: J.body, faces: r.faces, rig: J, legLen: r.meta.legLen },
      };
    }
    const g = new THREE.Group();
    const mats: THREE.MeshLambertMaterial[] = [];
    const limbs: Partial<LimbSet> = {};
    const done = (l: Omit<LimbSet, 'faces'>): { mesh: THREE.Group; limbs: LimbSet; mats: THREE.MeshLambertMaterial[] } =>
      ({ mesh: g, limbs: { ...limbs, ...l } as LimbSet, mats });

    switch (kind) {
      case 'cinderling': return this.cinderling(g, mats, done);
      case 'ashstalker': return this.ashstalker(g, mats, done);
      case 'emberghast': return this.emberghast(g, mats, done);
      case 'piglin': return this.piglin(g, mats, limbs, done, variant, false);
      case 'zombified_piglin': return this.piglin(g, mats, limbs, done, 0, true);
      case 'hoglin': return this.hoglin(g, mats, limbs, done);
      case 'strider': return this.strider(g, mats, limbs, done);
      case 'blaze': return this.blaze(g, mats, limbs, done);
      case 'wither_skeleton': return this.witherSkeleton(g, mats, done);
      case 'magma_cube': return this.magmaCube(g, mats, limbs, done, variant);
      default: return this.cinderling(g, mats, done); // (unknown kinds never get here)
    }
  }

  /** A player (multiplayer): Steve's proportions — 8x8x8 head, 8x12x4 body,
   *  4x12x4 arms and legs — with the shirt/trousers/hair colours picked per
   *  player so friends tell each other apart. Arms hang down (rotation 0). */
  player(shirt: string, pants: string, hair: string): Built {
    const g = new THREE.Group();
    const mats: THREE.MeshLambertMaterial[] = [];
    const key = `${shirt}${pants}${hair}`;
    const skinC = '#c69c7a', skinS = '#b88d6b';
    const shade = (hex: string, f: number): string => {
      const n = parseInt(hex.slice(1), 16);
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
      return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    };
    const skinM = this.mat(this.skin('pl_skin', skinC, skinS), mats);
    const hairM = this.mat(this.skin(`pl_hair_${key}`, skinC, skinS, (ctx) => px(ctx, hair, 0, 0, 8, 3)), mats);
    const topM = this.mat(this.skin(`pl_top_${key}`, hair, shade(hair, 0.85)), mats);
    const backM = this.mat(this.skin(`pl_back_${key}`, hair, shade(hair, 0.85), (ctx) => px(ctx, skinC, 0, 7, 8, 1)), mats);
    const faceM = this.mat(this.skin(`pl_face_${key}`, skinC, skinS, (ctx) => {
      px(ctx, hair, 0, 0, 8, 2); px(ctx, hair, 0, 2, 1, 1); px(ctx, hair, 7, 2, 1, 1); // hairline
      px(ctx, '#ffffff', 1, 4, 1, 1); px(ctx, '#3b4fa8', 2, 4, 1, 1);                   // eyes
      px(ctx, '#3b4fa8', 5, 4, 1, 1); px(ctx, '#ffffff', 6, 4, 1, 1);
      px(ctx, '#9a6b4f', 3, 5, 2, 1);                                                   // nose
      px(ctx, '#7a4a38', 2, 6, 4, 1);                                                   // mouth
    }), mats);
    const shirtM = this.mat(this.skin(`pl_shirt_${key}`, shirt, shade(shirt, 0.88)), mats);
    const pantsM = this.mat(this.skin(`pl_pants_${key}`, pants, shade(pants, 0.88), (ctx) => px(ctx, '#4a4a4f', 0, 6, 8, 2)), mats);

    g.add(this.box(8 * P, 12 * P, 4 * P, shirtM, 0, 18 * P, 0));
    const head = new THREE.Group();
    head.position.set(0, 24 * P, 0);
    head.add(this.box(8 * P, 8 * P, 8 * P, [hairM, hairM, topM, skinM, backM, faceM], 0, 4 * P, 0));
    g.add(head);
    const legs = [
      this.leg(4 * P, 12 * P, pantsM, -2 * P, 12 * P, 0),
      this.leg(4 * P, 12 * P, pantsM, 2 * P, 12 * P, 0),
    ];
    const arms: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(sx * 6 * P, 22 * P, 0);
      a.add(this.box(4 * P, 4 * P, 4 * P, shirtM, 0, 0, 0));              // sleeve
      a.add(this.box(3.9 * P, 8 * P, 3.9 * P, skinM, 0, -6 * P, 0));      // forearm + hand
      arms.push(a);
    }
    g.add(...legs, ...arms);
    return { mesh: g, limbs: { legs, arms, head, legLen: 12 * P }, mats };
  }

  // --- nether + flyers (kept from the original set) -----------------------------------

  private cinderling(g: THREE.Group, mats: THREE.MeshLambertMaterial[], done: Done): Built {
    // a small upright charcoal imp: blazing eyes, ember horns, glowing chest crack
    const charM = this.mat(this.skin('cinderling', '#2a2320', '#d65a16'), mats);
    const faceM = this.mat(this.skin('cinderling_face', '#2a2320', '#d65a16', (ctx) => {
      px(ctx, '#ffd24a', 1, 2, 2, 2); px(ctx, '#ffd24a', 5, 2, 2, 2); // blazing eyes
      px(ctx, '#ff8a1a', 2, 6, 4, 1);                               // grin
    }), mats);
    const emberM = this.mat(this.skin('cinder_ember', '#ff7a1a', '#ffd24a'), mats);
    emberM.userData.ember = true; // glows bright; the charcoal hide stays dark
    g.add(this.box(0.36, 0.36, 0.26, charM, 0, 0.5, 0));
    g.add(this.box(0.1, 0.24, 0.04, emberM, 0, 0.48, -0.14)); // ember crack down the chest
    const head = new THREE.Group();
    head.position.set(0, 0.74, 0);
    head.add(this.box(0.32, 0.3, 0.3, this.front(charM, faceM)));
    for (const sx of [-1, 1]) {
      const horn = new THREE.Group();
      horn.position.set(sx * 0.1, 0.15, 0);
      horn.add(this.box(0.06, 0.12, 0.06, emberM));
      horn.add(this.box(0.05, 0.08, 0.05, emberM, sx * 0.04, 0.09, 0.02));
      horn.rotation.z = sx * -0.32; horn.rotation.x = 0.2;
      head.add(horn);
    }
    const legs = [
      this.leg(0.11, 0.3, charM, -0.1, 0.34, 0),
      this.leg(0.11, 0.3, charM, 0.1, 0.34, 0),
    ];
    for (const sx of [-1, 1]) {
      const arm = this.box(0.09, 0.28, 0.09, emberM, sx * 0.23, 0.5, 0);
      arm.rotation.z = sx * -0.1;
      g.add(arm);
    }
    g.add(head, ...legs);
    return done({ legs, head, legLen: 0.3 });
  }

  private ashstalker(g: THREE.Group, mats: THREE.MeshLambertMaterial[], done: Done): Built {
    // a charred four-legged hell-beast: ember-lit spine, glowing maw + underbelly
    const hideM = this.mat(this.skin('ashstalker', '#241e1c', '#b8501a'), mats);
    const faceM = this.mat(this.skin('ashstalker_face', '#241e1c', '#b8501a', (ctx) => {
      px(ctx, '#ffd24a', 1, 2, 2, 2); px(ctx, '#ffd24a', 5, 2, 2, 2); // eyes
      px(ctx, '#ff7a1a', 1, 6, 6, 1);                               // glowing maw
    }), mats);
    const emberM = this.mat(this.skin('ash_ember', '#ff7a1a', '#ffd24a'), mats);
    emberM.userData.ember = true;
    g.add(this.box(0.52, 0.42, 0.92, hideM, 0, 0.58, 0.05));
    g.add(this.box(0.3, 0.12, 0.66, emberM, 0, 0.4, 0.04)); // molten underbelly seam
    for (let i = 0; i < 4; i++) {
      const sp = this.box(0.08, 0.2, 0.1, emberM, 0, 0.82, -0.26 + i * 0.26);
      sp.rotation.x = -0.12;
      g.add(sp);
    }
    const head = new THREE.Group();
    head.position.set(0, 0.62, -0.5);
    head.add(this.box(0.4, 0.36, 0.34, this.front(hideM, faceM)));
    head.add(this.box(0.24, 0.18, 0.2, this.front(hideM, faceM), 0, -0.08, -0.24));
    for (const sx of [-1, 1]) {
      const ear = this.box(0.09, 0.14, 0.07, hideM, sx * 0.13, 0.24, 0.06);
      ear.rotation.z = sx * -0.2;
      head.add(ear);
    }
    const legs = [
      this.leg(0.16, 0.36, hideM, -0.18, 0.38, -0.3),
      this.leg(0.16, 0.36, hideM, 0.18, 0.38, -0.3),
      this.leg(0.16, 0.36, hideM, 0.18, 0.38, 0.34),
      this.leg(0.16, 0.36, hideM, -0.18, 0.38, 0.34),
    ];
    g.add(head, ...legs);
    return done({ legs, head, legLen: 0.36 });
  }

  private emberghast(g: THREE.Group, mats: THREE.MeshLambertMaterial[], done: Done): Built {
    // a floating charcoal cube with a molten maw and nine ember-tipped tendrils
    const charM = this.mat(this.skin('emberghast', '#2a2320', '#3a2f28'), mats);
    const faceM = this.mat(this.skin('emberghast_face', '#2a2320', '#3a2f28', (ctx) => {
      px(ctx, '#ffd24a', 1, 2, 2, 2); px(ctx, '#ffd24a', 5, 2, 2, 2);
      px(ctx, '#ff5a10', 2, 5, 4, 2);
    }), mats);
    const emberM = this.mat(this.skin('ghast_ember', '#ff7a1a', '#ffd24a'), mats);
    emberM.userData.ember = true;
    g.add(this.box(0.8, 0.8, 0.8, this.front(charM, faceM), 0, 0.7, 0));
    g.add(this.box(0.5, 0.07, 0.06, emberM, 0, 0.36, -0.4));
    const legs: THREE.Group[] = [];
    for (const lx of [-0.26, 0, 0.26]) {
      for (const lz of [-0.26, 0, 0.26]) {
        const tendril = new THREE.Group();
        tendril.position.set(lx, 0.32, lz);
        tendril.add(this.box(0.09, 0.34, 0.09, charM, 0, -0.17, 0));
        tendril.add(this.box(0.07, 0.1, 0.07, emberM, 0, -0.36, 0));
        g.add(tendril);
        legs.push(tendril);
      }
    }
    return done({ legs, legLen: 0.34 });
  }

  // --- nether denizens (vanilla-proportioned) ----------------------------------------

  /** A golden (or stone) sword gripped in a fist: the blade juts forward and a
   *  little up from the hand, like a held item in vanilla. */
  private sword(key: string, blade: string, bladeS: string, mats: THREE.MeshLambertMaterial[], u = P): THREE.Group {
    const s = new THREE.Group();
    const bladeM = this.mat(this.skin(`${key}_blade`, blade, bladeS, (ctx) => px(ctx, '#ffffff', 0, 0, 8, 1), 0.2), mats);
    const edgeM = this.mat(this.skin(`${key}_edge`, bladeS, blade), mats);
    const gripM = this.mat(this.skin('sword_grip', '#5a3a1e', '#4a2e16'), mats);
    s.add(this.box(1.2 * u, 1.2 * u, 3 * u, gripM, 0, 0, 0));
    s.add(this.box(1 * u, 1.2 * u, 1 * u, edgeM, 0, 0, 2 * u));           // pommel
    s.add(this.box(4.4 * u, 1.4 * u, 1.2 * u, edgeM, 0, 0, -2 * u));       // crossguard
    s.add(this.box(0.8 * u, 1.8 * u, 9 * u, bladeM, 0, 0, -7 * u));        // blade
    s.add(this.box(0.7 * u, 1 * u, 1.4 * u, bladeM, 0, 0, -12 * u));       // tip
    s.position.set(0, -10 * u, -0.5 * u);
    s.rotation.x = 0.3;
    return s;
  }

  /** Piglin / zombified piglin: a wide 10×8×8 head with a snout, tusks and
   *  floppy ears on the standard biped body. Piglins wear a leather belt +
   *  loincloth and carry a golden sword or a crossbow (variant bit 0), some
   *  in a golden helmet (bit 1); zombified ones rot green with a bared skull
   *  and ribs. */
  private piglin(g: THREE.Group, mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>, done: Done,
    variant: number, zombie: boolean): Built {
    const Z = zombie ? 'z' : 'p';
    const skinC = zombie ? '#e0a494' : '#e8a690', skinS = zombie ? '#cf8f80' : '#d8937e';
    const rot = '#7ea45a', rotD = '#5f8442';
    const bone = '#e8e2d0', boneS = '#cbc4b0';
    const leather = '#6a4327', leatherS = '#58371f';
    const gold = '#f7cf45', goldS = '#d9a82a';
    const mottle = (ctx: Ctx): void => {
      px(ctx, skinS, 1, 1); px(ctx, skinS, 6, 2); px(ctx, skinS, 3, 5); px(ctx, skinS, 5, 6);
      if (zombie) { px(ctx, rot, 0, 3, 2, 2); px(ctx, rotD, 0, 4); px(ctx, rot, 5, 5, 2, 2); px(ctx, rot, 6, 0, 2, 1); }
    };
    const hideM = this.mat(this.skin(`piglin_hide_${Z}`, skinC, skinS, mottle), mats);
    const topM = this.mat(this.skin(`piglin_top_${Z}`, skinC, skinS, (ctx) => {
      px(ctx, '#a8604e', 2, 0, 1, 8); px(ctx, '#a8604e', 5, 0, 1, 8); // bristly ridges
      if (zombie) px(ctx, rot, 3, 2, 3, 3);
    }), mats);
    const skullSideM = zombie ? this.mat(this.skin('zpiglin_skullside', bone, boneS, (ctx) => {
      px(ctx, skinC, 0, 0, 3, 8); px(ctx, rot, 0, 5, 2, 2); // flesh clings at the back
      px(ctx, '#2a2420', 5, 3, 2, 2);                       // cheek hole
    }), mats) : hideM;
    const faceM = this.face(`piglin_face_${Z}`, skinC, skinS, (ctx, closed) => {
      px(ctx, '#7a4034', 1, 2, 2, 1); px(ctx, '#7a4034', 5, 2, 2, 1); // heavy brows
      if (zombie) {
        // the mob's right half is bare skull with an empty socket
        px(ctx, bone, 0, 0, 4, 8); px(ctx, boneS, 0, 7, 4, 1);
        px(ctx, '#1a1512', 1, 3, 2, 2);
        px(ctx, rot, 4, 0, 2, 1);
        if (closed) px(ctx, skinS, 5, 3, 2, 1);
        else { px(ctx, '#f2ece2', 6, 3); px(ctx, '#1c1414', 5, 3); }
        return;
      }
      if (closed) { px(ctx, skinS, 1, 3, 2, 1); px(ctx, skinS, 5, 3, 2, 1); return; }
      px(ctx, '#f4eee4', 1, 3); px(ctx, '#1c1414', 2, 3);
      px(ctx, '#1c1414', 5, 3); px(ctx, '#f4eee4', 6, 3);
    }, mats, limbs);
    const snoutC = zombie ? '#e8b0a0' : '#f2b8a4';
    const snoutM = this.mat(this.skin(`piglin_snout_${Z}`, snoutC, skinS), mats);
    const snoutF = this.mat(this.skin(`piglin_snout_f_${Z}`, snoutC, skinS, (ctx) => {
      px(ctx, '#7a3434', 1, 2, 2, 4); px(ctx, '#7a3434', 5, 2, 2, 4); // nostrils
      px(ctx, '#ffd2c2', 0, 0, 8, 1);
    }, 0), mats);
    const tuskM = this.mat(this.skin('piglin_tusk', '#f2ead0', '#ddd3b4'), mats);
    const earM = this.mat(this.skin(`piglin_ear_${Z}`, skinC, skinS, (ctx) => {
      px(ctx, '#c8786a', 2, 1, 4, 6);
      if (zombie) px(ctx, rot, 0, 5, 3, 3);
    }), mats);
    const torsoM = this.mat(this.skin(`piglin_torso_${Z}`, skinC, skinS, (ctx) => {
      mottle(ctx);
      if (zombie) {
        // torn flesh over the ribs on one side
        px(ctx, '#3a2a24', 0, 1, 3, 4);
        for (let y = 1; y < 5; y += 2) px(ctx, bone, 0, y, 3, 1);
      } else {
        for (let i = 0; i < 6; i++) px(ctx, leather, 1 + i, i); // shoulder strap
      }
      px(ctx, leather, 0, 6, 8, 2);             // belt
      px(ctx, gold, 3, 6, 2, 2); px(ctx, goldS, 4, 7); // buckle
    }), mats);
    const armM = this.mat(this.skin(`piglin_arm_${Z}`, skinC, skinS, (ctx) => {
      if (!zombie) { px(ctx, gold, 0, 5, 8, 1); px(ctx, goldS, 0, 6, 8, 1); } // bracer
      else { px(ctx, rot, 2, 2, 3, 2); px(ctx, bone, 0, 6, 2, 2); }
    }), mats);
    const legM = this.mat(this.skin(`piglin_leg_${Z}`, leather, leatherS, (ctx) => {
      px(ctx, '#3e2616', 0, 6, 8, 2); // boots
      if (zombie) { px(ctx, skinC, 1, 3, 2, 2); px(ctx, rot, 5, 1, 2, 2); } // torn trousers
    }), mats);
    const clothM = this.mat(this.skin(`piglin_cloth_${Z}`, leather, leatherS, (ctx) => px(ctx, '#8a5a34', 0, 0, 8, 1)), mats);

    // 8×12×4 torso, belt + loincloth flap
    g.add(this.box(8 * P, 12 * P, 4 * P, torsoM, 0, 18 * P, 0));
    g.add(this.box(5 * P, 5 * P, 0.6 * P, clothM, 0, 10.5 * P, -2.3 * P));
    g.add(this.box(5 * P, 5 * P, 0.6 * P, clothM, 0, 10.5 * P, 2.3 * P));
    const head = new THREE.Group();
    head.position.set(0, 24 * P, 0);
    head.add(this.box(10 * P, 8 * P, 8 * P, [skullSideM, hideM, topM, hideM, hideM, faceM], 0, 4 * P, 0));
    head.add(this.box(4 * P, 4 * P, 1 * P, this.front(snoutM, snoutF), 0, 2 * P, -4.5 * P));
    for (const sx of [-1, 1]) {
      head.add(this.box(1 * P, 2 * P, 1 * P, tuskM, sx * 2.5 * P, 1 * P, -4.5 * P));
      head.add(this.box(1 * P, 1 * P, 1 * P, tuskM, sx * 2.5 * P, 2.5 * P, -4.3 * P)); // tusk tip curls up
    }
    const ears: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sx * 5 * P, 6.5 * P, 0);
      ear.add(this.box(1 * P, 5 * P, 4 * P, earM, sx * 0.5 * P, -2.5 * P, 0));
      ear.rotation.z = sx * 0.55; // flop outward
      head.add(ear);
      ears.push(ear);
    }
    if (variant & 2 && !zombie) {
      const helmM = this.mat(this.skin('piglin_helm', gold, goldS, (ctx) => px(ctx, '#fff0a0', 0, 0, 8, 1)), mats);
      head.add(this.box(10.8 * P, 3.4 * P, 8.8 * P, helmM, 0, 7.6 * P, 0));
      head.add(this.box(10.8 * P, 2 * P, 1 * P, helmM, 0, 6.2 * P, -4.1 * P)); // brow guard
    }
    g.add(head);
    const legs = [
      this.leg(4 * P, 12 * P, legM, -2 * P, 12 * P, 0),
      this.leg(4 * P, 12 * P, legM, 2 * P, 12 * P, 0),
    ];
    const arms: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(sx * 6 * P, 22 * P, 0);
      a.add(this.box(4 * P, 12 * P, 4 * P, armM, 0, -4 * P, 0));
      arms.push(a);
    }
    // right hand: golden sword or a crossbow; left hand: the admired ingot
    let weapon: THREE.Object3D;
    if (variant & 1 && !zombie) {
      const wood = this.mat(this.skin('xbow_stock', '#6e4a2a', '#5e3e22'), mats);
      const iron = this.mat(this.skin('xbow_limb', '#6a6a70', '#58585e', (ctx) => px(ctx, '#9a9aa2', 0, 0, 8, 1)), mats);
      const str = this.mat(this.skin('xbow_string', '#e6e2d8', '#d0ccc0'), mats);
      const xb = new THREE.Group();
      xb.position.set(0, -10 * P, -0.5 * P);
      xb.add(this.box(1.6 * P, 11 * P, 1.6 * P, wood, 0, -3 * P, 0));
      for (const sx of [-1, 1]) {
        const limb = this.box(6 * P, 1.2 * P, 1.4 * P, iron, sx * 3 * P, 0, 0);
        const lg = new THREE.Group();
        lg.position.set(0, -7.5 * P, 0);
        lg.rotation.z = -sx * 0.28; // tips sweep back toward the shooter
        lg.add(limb);
        xb.add(lg);
      }
      const string = this.box(10 * P, 0.4 * P, 0.4 * P, str, 0, -5.2 * P, 0);
      string.name = 'string';
      xb.add(string);
      const bolt = this.box(0.6 * P, 8 * P, 0.6 * P, this.mat(this.skin('xbow_bolt', '#8a6a44', '#7a5c38', (ctx) => px(ctx, '#d8d8d8', 0, 7, 8, 1)), mats), 0, -7 * P, -0.9 * P);
      bolt.name = 'bolt';
      xb.add(bolt);
      weapon = xb;
    } else {
      weapon = this.sword('gold_sword', gold, goldS, mats);
    }
    arms[1].add(weapon);
    const ingot = this.box(2.4 * P, 1.6 * P, 4 * P, this.mat(this.skin('piglin_ingot', gold, goldS, (ctx) => px(ctx, '#fff4b0', 0, 0, 8, 2)), mats), 0, -10.5 * P, -1.5 * P);
    ingot.visible = false;
    arms[0].add(ingot);
    g.add(...legs, ...arms);
    return done({ legs, arms, head, ears, weapon, offhand: ingot, legLen: 12 * P });
  }

  /** Hoglin (vanilla HoglinModel): a 16×14×26 salmon-hided barrel with a
   *  ragged dark mane standing up along the front of the spine, a huge 14×6×19
   *  head carried pitched 50° down (so its top face is the brow you see from
   *  the front) ending in a pale nose plate with two nostrils, ivory tusks
   *  rising from the jaw corners, floppy side ears, and tall front legs. */
  private hoglin(g: THREE.Group, mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>, done: Done): Built {
    const hide = '#e2976c', hideS = '#d2895f', belly = '#f2c4a4';
    const hair = '#4a2e20', hairS = '#3a2318', tip = '#7c5438';
    const eye = '#1c1210', lid = '#b27458';
    // barrel: pale belly low on the flanks, the mane's dark roots down the
    // spine over the shoulders (row 0 of a top face is its front edge)
    const sideM = this.mat(this.skin('hoglin_side', hide, hideS, (ctx) => {
      px(ctx, belly, 0, 7, 8, 1);
    }, 0.1), mats);
    const topM = this.mat(this.skin('hoglin_top', hide, hideS, (ctx) => {
      px(ctx, hair, 2, 0, 4, 2); px(ctx, hair, 3, 2, 2, 3);
      px(ctx, hairS, 3, 1); px(ctx, tip, 5, 0); px(ctx, hairS, 4, 3); px(ctx, tip, 3, 4);
    }, 0.1), mats);
    const chestM = this.mat(this.skin('hoglin_chest', hide, hideS, (ctx) => {
      px(ctx, hair, 2, 0, 4, 1); px(ctx, hairS, 3, 1, 2, 1);
    }, 0.1), mats);
    const bellyM = this.mat(this.skin('hoglin_belly', belly, '#e4b499'), mats);
    const maneM = this.mat(this.skin('hoglin_mane', hair, hairS, (ctx) => {
      px(ctx, tip, 0, 0, 8, 1); px(ctx, '#5e3d29', 0, 1, 8, 1);
      px(ctx, tip, 2, 1); px(ctx, tip, 6, 2);
    }, 0.25), mats);
    // head: the brow (top face) runs snout end (row 0) to neck (row 7); small
    // dark eyes sit high on the outer corners, wrapping onto the cheeks
    const browM = this.face('hoglin_brow', hide, hideS, (ctx, closed) => {
      px(ctx, '#e8b296', 1, 0, 6, 1);                  // muzzle lightens toward the nose
      px(ctx, hair, 1, 7, 6, 1); px(ctx, hair, 2, 6, 4, 1); px(ctx, tip, 3, 6); // neck bristles
      px(ctx, closed ? lid : eye, 0, 5); px(ctx, closed ? lid : eye, 7, 5);
    }, mats, limbs);
    const cheek = (sx: number): THREE.MeshLambertMaterial => this.face(`hoglin_cheek_${sx}`, hide, hideS, (ctx, closed) => {
      // +x face: column 0 is the back of the head; -x face: column 7
      const c = sx > 0 ? 2 : 5;
      px(ctx, '#c4866a', 0, 7, 8, 1); // jaw line
      if (closed) { px(ctx, lid, c, 0); return; }
      px(ctx, eye, c, 0, 1, 2); px(ctx, '#e8dccc', sx > 0 ? c + 1 : c - 1, 0);
    }, mats, limbs);
    const jawM = this.mat(this.skin('hoglin_jaw', '#c88a6c', '#b87c60'), mats);
    const snoutM = this.mat(this.skin('hoglin_snout', '#e6ac92', '#dba086'), mats);
    const noseSide = this.mat(this.skin('hoglin_nose_s', '#eeb8a0', '#e4ac94'), mats);
    const noseF = this.mat(this.skin('hoglin_nose', '#f2c2aa', '#eab69e', (ctx) => {
      px(ctx, '#f8d6c2', 0, 0, 8, 1);
      px(ctx, '#5a2624', 1, 2, 2, 4); px(ctx, '#5a2624', 5, 2, 2, 4); // nostrils
      px(ctx, '#7e3a36', 1, 2, 2, 1); px(ctx, '#7e3a36', 5, 2, 2, 1);
    }, 0), mats);
    const tuskM = this.mat(this.skin('hoglin_tusk', '#f7e8bc', '#ecdcaa', (ctx) => {
      px(ctx, '#fffae6', 0, 0, 8, 2); px(ctx, '#d9c48e', 0, 7, 8, 1);
    }, 0.1), mats);
    const earM = this.mat(this.skin('hoglin_ear', '#c8876a', '#b87a5e', (ctx) => px(ctx, '#e89a98', 2, 2, 4, 4)), mats);
    const legM = this.mat(this.skin('hoglin_leg', hide, hideS, (ctx) => {
      px(ctx, '#4a342a', 0, 6, 8, 2); // hooves
    }), mats);

    const trunk = new THREE.Group();
    trunk.add(this.box(16 * P, 14 * P, 26 * P, [sideM, sideM, topM, bellyM, sideM, chestM], 0, 17 * P, 0));
    // mane: a crest of bristle tufts from the neck to mid-back, tallest over
    // the shoulders, with shorter tufts splayed either side of the ridge
    const crest: [number, number][] = [[-13, 7], [-11, 9], [-9, 10], [-7, 9.5], [-5, 8.5], [-3, 7.5], [-1, 6], [1, 4.5], [3, 3]];
    crest.forEach(([z, h], i) => {
      const t = new THREE.Group();
      t.position.set((i % 2 ? 0.25 : -0.25) * P, 23 * P, z * P);
      t.rotation.x = i % 2 ? 0.16 : 0.02; // lean back, raggedly
      t.add(this.box(1.4 * P, h * P, 2.4 * P, maneM, 0, h / 2 * P, 0));
      trunk.add(t);
      if (i < 7) {
        for (const sx of [-1, 1]) {
          const s = new THREE.Group();
          s.position.set(sx * 1.2 * P, 23 * P, (z + 1) * P);
          s.rotation.set(0.1, 0, -sx * 0.3);
          const sh = h * (i % 2 ? 0.5 : 0.62);
          s.add(this.box(1.2 * P, sh * P, 2 * P, maneM, 0, sh / 2 * P, 0));
          trunk.add(s);
        }
      }
    });
    g.add(trunk);

    const head = new THREE.Group();
    head.position.set(0, 22 * P, -12 * P);
    const skull = new THREE.Group();
    skull.rotation.x = -0.87;
    skull.add(this.box(14 * P, 6 * P, 19 * P, [cheek(1), cheek(-1), browM, jawM, jawM, snoutM], 0, 0, -9.5 * P));
    // the nose plate stands proud of the snout and tips up a little so its
    // nostrils face forward rather than at the ground
    const nose = new THREE.Group();
    nose.position.set(0, 0.5 * P, -19 * P);
    nose.rotation.x = 0.3;
    nose.add(this.box(10 * P, 5 * P, 1.4 * P, this.front(noseSide, noseF), 0, 0, -0.5 * P));
    skull.add(nose);
    const ears: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      // tusks grow up from the jaw corners, splayed outward
      const tusk = new THREE.Group();
      tusk.position.set(sx * 7.4 * P, -2 * P, -13.5 * P);
      tusk.rotation.set(0.35, 0, -sx * 0.1);
      tusk.add(this.box(2 * P, 11 * P, 2 * P, tuskM, 0, 4.5 * P, 0));
      skull.add(tusk);
      // 6×1×4 flaps sticking out sideways, drooping
      const ear = new THREE.Group();
      ear.position.set(sx * 6.5 * P, 2 * P, -3 * P);
      ear.rotation.z = -sx * 0.75;
      ear.add(this.box(6 * P, 1 * P, 4 * P, earM, sx * 3 * P, 0, 0));
      skull.add(ear);
      ears.push(ear);
    }
    head.add(skull);
    g.add(head);
    const legs = [
      this.leg(6 * P, 14 * P, legM, -4 * P, 14 * P, -8.5 * P),
      this.leg(6 * P, 14 * P, legM, 4 * P, 14 * P, -8.5 * P),
      this.leg(5 * P, 11 * P, legM, 5 * P, 11 * P, 10 * P),
      this.leg(5 * P, 11 * P, legM, -5 * P, 11 * P, 10 * P),
    ];
    g.add(...legs);
    return done({ legs, head, ears, body: trunk, legLen: 12.5 * P });
  }

  /** Strider: a boxy 16×14×16 body on two stilt legs, with three rows of
   *  bristles down each side. Red and warm on lava; purple and shivering off it. */
  private strider(g: THREE.Group, mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>, done: Done): Built {
    const chill: NonNullable<LimbSet['chill']> = [];
    const pair = (key: string, paint?: (ctx: Ctx) => void): THREE.MeshLambertMaterial => {
      const warm = this.skin(`strider_${key}`, '#9e3b34', '#8a302b', paint);
      const cold = this.skin(`strider_${key}_cold`, '#77608a', '#66517a', paint);
      const m = this.mat(warm, mats);
      chill.push({ mat: m, warm, cold });
      return m;
    };
    const bodyM = pair('body', (ctx) => {
      px(ctx, '#b8524a', 0, 0, 8, 1); // lighter crown
      px(ctx, '#6e2420', 1, 4); px(ctx, '#6e2420', 5, 2); px(ctx, '#6e2420', 3, 6);
    });
    const faceM = pair('face', (ctx) => {
      px(ctx, '#b8524a', 0, 0, 8, 1);
      px(ctx, '#f4efe4', 1, 2, 2, 2); px(ctx, '#f4efe4', 5, 2, 2, 2); // big round eyes
      px(ctx, '#1e1418', 2, 3); px(ctx, '#1e1418', 5, 3);
      px(ctx, '#3a1214', 1, 5, 6, 1);                                // wide mouth
      px(ctx, '#d88a80', 2, 6, 4, 1);                                // lower lip
    });
    const legM = pair('leg', (ctx) => px(ctx, '#5a1c1a', 0, 6, 8, 2));
    const hairM = pair('hair', (ctx) => {
      for (let x = 0; x < 8; x += 2) px(ctx, '#c86a58', x, 0, 1, 8); // strands
    });
    limbs.chill = chill;

    const body = new THREE.Group();
    body.add(this.box(16 * P, 14 * P, 16 * P, this.front(bodyM, faceM), 0, 23 * P, 0));
    const hair: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const h = new THREE.Group();
        h.position.set(sx * 8 * P, (29 - i * 4.5) * P, 0);
        h.add(this.box(11 * P, 0.8 * P, 15 * P, hairM, sx * 5.5 * P, 0, 0));
        h.rotation.z = sx * (0.75 - i * 0.45); // top row fans up, the bottom one hangs
        h.userData.baseZ = h.rotation.z;
        h.userData.side = sx;
        body.add(h);
        hair.push(h);
      }
    }
    // a short tuft on the crown
    for (const sz of [-1, 1]) {
      const h = new THREE.Group();
      h.position.set(0, 30 * P, sz * 4 * P);
      h.add(this.box(12 * P, 5 * P, 0.8 * P, hairM, 0, 2.5 * P, 0));
      h.rotation.x = sz * 0.35;
      h.userData.baseZ = 0;
      h.userData.side = sz;
      body.add(h);
    }
    g.add(body);
    const legs = [
      this.leg(4 * P, 16 * P, legM, -4 * P, 16 * P, 0),
      this.leg(4 * P, 16 * P, legM, 4 * P, 16 * P, 0),
    ];
    g.add(...legs);
    return done({ legs, body, hair, legLen: 16 * P });
  }

  /** Blaze: a glowing 8×8×8 head over three rings of four rods that spin
   *  around an empty, smoking core. */
  private blaze(g: THREE.Group, mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>, done: Done): Built {
    const yel = '#f4c434', yelS = '#e3a622';
    const headM = this.mat(this.skin('blaze_head', yel, yelS, (ctx) => px(ctx, '#c47a14', 0, 7, 8, 1)), mats);
    const faceM = this.face('blaze_face', yel, yelS, (ctx, closed) => {
      px(ctx, '#c47a14', 0, 7, 8, 1);
      px(ctx, '#b86a10', 1, 2, 2, 1); px(ctx, '#b86a10', 5, 2, 2, 1); // brow ridges
      if (closed) { px(ctx, '#b86a10', 1, 3, 2, 1); px(ctx, '#b86a10', 5, 3, 2, 1); }
      else { px(ctx, '#2a1204', 1, 3, 2, 2); px(ctx, '#2a1204', 5, 3, 2, 2); px(ctx, '#fff2b0', 1, 3); px(ctx, '#fff2b0', 6, 3); }
      px(ctx, '#6a3208', 2, 6, 4, 1); // grim mouth
    }, mats, limbs);
    for (const m of [headM, faceM]) m.userData.ember = true;
    const rodM = this.mat(this.skin('blaze_rod', '#f09a1c', '#ffcf48', (ctx) => {
      px(ctx, '#ffe890', 0, 0, 8, 1); px(ctx, '#c86a10', 0, 7, 8, 1);
    }, 0.2), mats);
    rodM.userData.ember = true;
    const head = new THREE.Group();
    head.position.set(0, 21 * P, 0);
    head.add(this.box(8 * P, 8 * P, 8 * P, this.front(headM, faceM), 0, 4 * P, 0));
    g.add(head);
    const rods: THREE.Object3D[] = [];
    const rings: [number, number, number][] = [[16, 9, 0], [9, 7, Math.PI / 4], [2, 5, 0]]; // y, radius, phase
    for (const [y, r, ph] of rings) {
      const ring = new THREE.Group();
      ring.position.y = y * P + 4 * P;
      for (let i = 0; i < 4; i++) {
        const a = ph + (i / 4) * Math.PI * 2;
        const rod = this.box(2 * P, 8 * P, 2 * P, rodM, Math.cos(a) * r * P, 0, Math.sin(a) * r * P);
        rod.userData.phase = i;
        ring.add(rod);
      }
      g.add(ring);
      rods.push(ring);
    }
    return done({ legs: [], head, rods, legLen: 8 * P });
  }

  /** Wither skeleton: the skeleton frame at 1.2× (2.4 blocks tall), soot-black
   *  bones and a stone sword. */
  private witherSkeleton(g: THREE.Group, mats: THREE.MeshLambertMaterial[], done: Done): Built {
    const Q = P * 1.2;
    const bone = '#343434', boneS = '#2a2a2a';
    const boneM = this.mat(this.skin('wskel', bone, boneS, (ctx) => px(ctx, '#474747', 0, 0, 8, 1)), mats);
    const darkM = this.mat(this.skin('wskel_dark', '#1c1c1c', '#161616'), mats);
    const faceM = this.mat(this.skin('wskel_face', bone, boneS, (ctx) => {
      px(ctx, '#0a0a0a', 1, 3, 2, 2); px(ctx, '#0a0a0a', 5, 3, 2, 2); // deep sockets
      px(ctx, '#5a5a5a', 1, 3); px(ctx, '#5a5a5a', 6, 3);           // a dull glint
      px(ctx, '#141414', 3, 5, 2, 1);
      px(ctx, '#101010', 1, 6, 6, 1);
      px(ctx, '#4a4a4a', 2, 6); px(ctx, '#4a4a4a', 4, 6); px(ctx, '#4a4a4a', 6, 6);
    }), mats);
    g.add(this.box(2 * Q, 12 * Q, 2 * Q, darkM, 0, 18 * Q, 1 * Q));
    g.add(this.box(8 * Q, 1.5 * Q, 3 * Q, boneM, 0, 23 * Q, 0));
    for (let i = 0; i < 3; i++) g.add(this.box(7 * Q, 1 * Q, 3.4 * Q, boneM, 0, (20.5 - i * 2.2) * Q, 0));
    g.add(this.box(6 * Q, 2 * Q, 3 * Q, boneM, 0, 12.5 * Q, 0));
    const head = new THREE.Group();
    head.position.set(0, 24 * Q, 0);
    head.add(this.box(8 * Q, 8 * Q, 8 * Q, this.front(boneM, faceM), 0, 4 * Q, 0));
    g.add(head);
    const legs = [
      this.leg(2 * Q, 12 * Q, boneM, -2 * Q, 12 * Q, 0),
      this.leg(2 * Q, 12 * Q, boneM, 2 * Q, 12 * Q, 0),
    ];
    const arms: THREE.Group[] = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group();
      a.position.set(sx * 5 * Q, 22 * Q, 0);
      a.add(this.box(2 * Q, 12 * Q, 2 * Q, boneM, 0, -5 * Q, 0));
      arms.push(a);
    }
    const weapon = this.sword('stone_sword', '#8c8c8c', '#707070', mats, Q);
    weapon.position.set(0, -10.5 * Q, -0.5 * Q);
    arms[1].add(weapon);
    g.add(...legs, ...arms);
    return done({ legs, arms, head, weapon, legLen: 12 * Q });
  }

  /** One 8×8 texture whose rows all repeat row `row` of `grid` — a magma cube
   *  slice is one pixel tall, so its side faces must be vertically uniform. */
  private rowSkin(key: string, grid: string[][], row: number): THREE.Texture {
    return this.overlay(key, (ctx) => {
      for (let x = 0; x < 8; x++) px(ctx, grid[row][x], x, 0, 1, 8);
    });
  }

  /** Magma cube: eight stacked 8×8×1 slices of cracked crust around a molten
   *  core. The slices spring apart as it leaps (vanilla's accordion hop), so
   *  the core shows between them. Size 1/2/4 by variant. */
  private magmaCube(g: THREE.Group, mats: THREE.MeshLambertMaterial[], limbs: Partial<LimbSet>, done: Done, variant: number): Built {
    const s = MAGMA_SIZES[variant] ?? 1;
    const u = s / 16;
    const crust = ['#34100a', '#46160c', '#280a06'];
    const crack = ['#ff6a14', '#ffc23a', '#e0400a'];
    // deterministic crack pattern: a few bright veins over the dark crust
    const vein = (x: number, y: number, k: number): string => {
      const h = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
      const r = h - Math.floor(h);
      if (r > 0.8) return crack[(r * 97 | 0) % 3];
      return crust[(r * 31 | 0) % 3];
    };
    const side: string[][] = [], front: string[][] = [], top: string[][] = [];
    for (let y = 0; y < 8; y++) {
      side.push([]); front.push([]); top.push([]);
      for (let x = 0; x < 8; x++) {
        side[y].push(vein(x, y, 1));
        front[y].push(vein(x, y, 2));
        top[y].push(vein(x, y, 3));
      }
    }
    // the face: burning eyes two rows below the crown
    for (const x0 of [1, 5]) {
      front[2][x0] = '#ff4a12'; front[2][x0 + 1] = '#ff4a12';
      front[3][x0] = '#ff4a12'; front[3][x0 + 1] = '#ff4a12';
    }
    front[3][2] = '#ffe066'; front[3][5] = '#ffe066';
    const topTex = this.overlay('magma_top', (ctx) => {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px(ctx, top[y][x], x, y);
    });
    const topM = this.mat(topTex, mats);
    const bottomM = this.mat(this.skin('magma_bottom', '#2a1008', '#3a1a10'), mats);
    topM.userData.ember = true;
    const body = new THREE.Group();
    const slices: THREE.Object3D[] = [];
    for (let i = 0; i < 8; i++) {
      const row = 7 - i; // slice 0 is the bottom row of the pattern
      const sideM = this.mat(this.rowSkin(`magma_side_${row}`, side, row), mats);
      const frontM = this.mat(this.rowSkin(`magma_front_${row}`, front, row), mats);
      sideM.userData.ember = true; frontM.userData.ember = true;
      const sl = this.box(8 * u, 1 * u, 8 * u, [sideM, sideM, topM, bottomM, sideM, frontM], 0, (i + 0.5) * u, 0);
      sl.userData.baseY = sl.position.y;
      body.add(sl);
      slices.push(sl);
    }
    const coreM = this.mat(this.skin('magma_core', '#ff9a24', '#ffd24a'), mats);
    coreM.userData.ember = true;
    coreM.userData.core = true;
    body.add(this.box(4 * u, 4 * u, 4 * u, coreM, 0, 4 * u, 0));
    g.add(body);
    return done({ legs: [], body, slices, legLen: 4 * u });
  }


}

type Built = { mesh: THREE.Group; limbs: LimbSet; mats: THREE.MeshLambertMaterial[] };
type Done = (l: Omit<LimbSet, 'faces'>) => Built;
