// The two pictures on a pet's card, drawn by the game's own renderer: the pet's
// body in front of a few blocks of its home, and the same pet as a figurine in
// its orb. Each is drawn once, off screen, and handed over as a canvas.

import * as THREE from 'three';
import { buildOrbRig, disposeOrb, fitFigurine, orbSkin, ORB_GLOW, ORB_IDLE_GLOW } from '../engine/CatcherOrb';
import type { MobKind } from '../engine/EntityManager';
import { MobModels } from '../engine/MobModels';
import { preview } from '../engine/mobs/anim';
import { RIFT_ORB } from '../engine/pets/items';
import { speciesOf } from '../engine/pets/data';
import type { Atlas } from '../engine/Textures';
import { HOMES, SKY_H, SKY_W, homeBlocks, placeOf } from './petPlaces';

/** What a picture shows. */
export interface Look { sp: string; form: number; /** coat or size of a monster */ v?: number; /** a rare colour */ rare?: boolean; orb?: number }

/** Those that hang in the air rather than stand, and how high. */
const HANG: Record<string, number> = { eaves_ray: 0.42, ink_carp: 0.4, cog_owl: 0.16, whale_calf: 0.45, phantom: 0.5, emberghast: 0.4, blaze: 0.25, lampwick: 0.25 };
/** The way each is best seen (turned to its left), where it isn't the usual. */
const TURN: Record<string, number> = { eaves_ray: 0.62, phantom: 0.3, spider: 0.5, cave_spider: 0.5 };
/** Flat ones tip their back toward you. */
const TIP: Record<string, number> = { eaves_ray: 0.32, phantom: 0.45, whale_calf: 0.15 };

/** pixels drawn for one pixel kept: edges come out smooth without the GPU's help */
const OVER = 1.5;
/** The coat of every rare colour: moonlight, dark to light. */
const MOON = [[22, 20, 48], [50, 58, 128], [92, 128, 206], [156, 214, 240], [255, 255, 255]];

/** The same skin by moonlight. What shines by itself (eyes, lamps) keeps its own colour. */
function moonlit(map: THREE.Texture, glow: THREE.Texture | null): THREE.Texture {
  const src = map.image as HTMLCanvasElement, c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  const g = glow ? (glow.image as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, c.width, c.height).data : null;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3] || (g && g[i] + g[i + 1] + g[i + 2] > 24)) continue;
    const l = Math.min(0.999, Math.pow((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, 0.85) * 1.08) * 4, k = Math.floor(l), f = l - k;
    for (let j = 0; j < 3; j++) d[i + j] = MOON[k][j] + (MOON[k + 1][j] - MOON[k][j]) * f;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

export class PetPortraits {
  private models = new MobModels();
  constructor(private three: THREE.WebGLRenderer, private atlas: Atlas) {}

  /** Draw the front (the pet at home) or the back (the pet in its orb) onto `to`. */
  async draw(to: HTMLCanvasElement, look: Look, side: 'home' | 'orb'): Promise<void> {
    const sp = speciesOf(look.sp), form = sp.forms[look.form] ?? sp.forms[0], place = placeOf(look.sp), home = HOMES[place.home];
    const scene = new THREE.Scene(), own: { dispose(): void }[] = [];
    try {
      const body = this.body(form.kind ?? look.sp, form.coat ?? look.v ?? 0, !!look.rare, own);
      const cam = new THREE.PerspectiveCamera(28, to.width / to.height, 0.1, 60);
      this.sky(scene, cam, home.sky, side === 'orb', own);
      const blocks = homeBlocks(this.atlas, place.home, side === 'orb');
      own.push(blocks);
      scene.add(blocks.mesh);
      if (side === 'home') this.stand(scene, body, look.sp, own); else this.inOrb(scene, body, look, own);
      cam.position.set(0, side === 'home' ? 1.62 : 1.3, side === 'home' ? 6.1 : 6);
      cam.lookAt(0, side === 'home' ? 1 : 0.62, 0);
      scene.add(cam);
      scene.add(new THREE.AmbientLight(home.ambient[0], home.ambient[1]));
      const sun = new THREE.DirectionalLight(home.sun[0], home.sun[1]);
      sun.position.set(...home.from);
      scene.add(sun);
      await this.shoot(scene, cam, to);
    } finally { for (const o of own) o.dispose(); }
  }

  private body(kind: string, coat: number, rare: boolean, own: { dispose(): void }[]): THREE.Group {
    const b = this.models.build(kind as MobKind, coat), J = b.limbs.rig;
    if (J) preview(kind, { joints: J, faces: b.limbs.faces ?? [], meta: { legLen: b.limbs.legLen ?? 0.6 } }, coat, 0.9, kind in HANG ? 'air' : 'idle');
    const done = new Map<THREE.Texture, THREE.Texture>();
    for (const m of b.mats) {
      if (rare && m.map) {
        let t = done.get(m.map);
        if (!t) { done.set(m.map, t = moonlit(m.map, m.emissiveMap)); own.push(t); }
        m.map = t;
      }
      own.push(m);
    }
    b.mesh.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; if (s) own.push(s); });
    return b.mesh;
  }

  /** The painted sky, filling the view behind everything. */
  private sky(scene: THREE.Scene, cam: THREE.PerspectiveCamera, paint: (x: CanvasRenderingContext2D) => void, dim: boolean, own: { dispose(): void }[]): void {
    const c = document.createElement('canvas');
    c.width = SKY_W; c.height = SKY_H;
    const x = c.getContext('2d')!;
    paint(x);
    if (dim) { x.fillStyle = 'rgba(20,14,16,0.5)'; x.fillRect(0, 0, SKY_W, SKY_H); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    const m = new THREE.MeshBasicMaterial({ map: t, depthWrite: false }), far = 40, h = 2 * far * Math.tan(cam.fov * Math.PI / 360);
    const g = new THREE.PlaneGeometry(h * cam.aspect, h), sky = new THREE.Mesh(g, m);
    sky.position.z = -far; sky.renderOrder = -1;
    cam.add(sky);
    own.push(t, m, g);
  }

  /** On its feet (or in the air) in the middle of the scene, all about as large as each other. */
  private stand(scene: THREE.Scene, body: THREE.Group, sp: string, own: { dispose(): void }[]): void {
    const holder = new THREE.Group(), up = HANG[sp] ?? 0;
    holder.add(body);
    body.rotation.set(TIP[sp] ?? 0, Math.PI - (TURN[sp] ?? 0.52), 0, 'XYZ'); // (models look along -z)
    holder.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(body, true), s = b.getSize(new THREE.Vector3());
    const k = Math.min(1.72 / Math.max(0.1, s.y), 2.85 / Math.max(0.1, s.x), 2.8 / Math.max(0.1, s.z));
    body.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    holder.scale.setScalar(k);
    holder.position.y = up + (up ? Math.max(0, (1.3 - s.y * k) * 0.4) : 0);
    scene.add(holder);
    if (placeOf(sp).home === 'city') return; // (nothing under it but air)
    // its shadow on the ground: two square patches, like the game's own round ones seen as blocks
    for (const f of [1, 0.72]) {
      const g = new THREE.PlaneGeometry(Math.min(2, s.x * k * 0.86) * f, Math.min(1.3, s.z * k * 0.8) * f), m = new THREE.MeshBasicMaterial({ color: 0x0a0810, transparent: true, opacity: up ? 0.13 : 0.2, depthWrite: false });
      const q = new THREE.Mesh(g, m);
      q.rotation.x = -Math.PI / 2; q.position.y = 0.012;
      scene.add(q);
      own.push(g, m);
    }
  }

  private inOrb(scene: THREE.Scene, body: THREE.Group, look: Look, own: { dispose(): void }[]): void {
    const kind = speciesOf(look.sp).forms[look.form]?.kind ?? look.sp, glow = look.rare ? 0xa8d8ff : ORB_GLOW[kind] ?? ORB_IDLE_GLOW;
    const doll = new THREE.Group();
    body.rotation.x = -(TIP[look.sp] ?? 0) * 1.2;
    doll.add(body);
    doll.updateMatrixWorld(true);
    const R = 0.92, fig = fitFigurine(doll, R), orb = buildOrbRig(R, glow, fig, orbSkin(look.orb ?? RIFT_ORB));
    orb.floor.color.set(glow).multiplyScalar(0.3);
    orb.root.position.y = R * 0.97; orb.root.rotation.x = 0.1; orb.spin.rotation.y = 2.2; // (its button to the side: this is about who is inside)
    fig.scale.multiplyScalar(1.12); fig.rotation.y = -2.2 - 0.45;
    scene.add(orb.root);
    own.push({ dispose: () => { fig.removeFromParent(); disposeOrb(orb.root); } });
  }

  /** Draw it off screen and copy it out, leaving the renderer as it was. */
  private async shoot(scene: THREE.Scene, cam: THREE.PerspectiveCamera, to: HTMLCanvasElement): Promise<void> {
    const r = this.three, w = Math.round(to.width * OVER), h = Math.round(to.height * OVER);
    const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    const inTarget = <T>(f: () => T): T => {
      const was = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.enabled;
      r.setRenderTarget(rt); r.autoClear = true; r.shadowMap.enabled = false;
      try { return f(); } finally { r.setRenderTarget(was); r.autoClear = auto; r.shadowMap.enabled = shadows; }
    };
    try {
      // (new shaders are made ready beside the game, so that no frame waits for them)
      await inTarget(() => r.compileAsync(scene, cam));
      inTarget(() => r.render(scene, cam));
      const px = new Uint8Array(w * h * 4);
      await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h, px);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d')!, im = x.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
      x.putImageData(im, 0, 0);
      const o = to.getContext('2d')!;
      o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
      o.drawImage(c, 0, 0, w, h, 0, 0, to.width, to.height);
    } finally { rt.dispose(); }
  }
}
