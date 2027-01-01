// Ties the picture to the game: reads the place, the weather and the player each
// frame and steers haze, mist, wetness, aurora and rainbow, the light volume,
// contact shadows and shadow casters, ambient life, step dust and the feel of
// the camera. main.ts calls camera() before it places the camera and update()
// before it draws.

import * as THREE from 'three';
import type { Renderer } from '../Renderer';
import type { World } from '../World';
import type { EntityManager, Entity } from '../EntityManager';
import type { Weather } from '../Weather';
import type { Atlas } from '../Textures';
import { B, OPAQUE_LUT, WET_LUT } from '../Blocks';
import { warmMobs } from '../mobs/registry';
import { waterFX } from '../WaterFX';
import { ENV } from './Env';
import { LightVolume } from './LightVolume';
import { ContactShadows } from './ContactShadows';
import { Shafts } from './Shafts';
import { Ambience } from './Ambience';
import type { Scene } from './Ambience';
import { particles } from './Particles';
import { effects } from './Effects';
import { pickups } from './Pickups';
import { CameraFeel } from './Motion';

interface PlayerView {
  pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number };
  yaw: number; onGround: boolean; flying: boolean; dead: boolean; sprinting: boolean; xpLevel: number;
  underwaterEye(): boolean;
}
export interface GfxHost {
  renderer: Renderer; world: World; entities: EntityManager; weather: Weather; player: PlayerView; atlas: Atlas;
  settings(): { shadows: 0 | 1 | 2; post: boolean; materials: boolean; particles: 0 | 1 | 2; bob: boolean };
  /** the player's own figure is in the picture (seen from outside) */
  seen?(): boolean;
}

const ease = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** hazy or clear air by place (0.3 is ordinary) */
const HAZE: Record<string, number> = { desert: 0.4, badlands: 0.42, savanna: 0.38, jungle: 0.42, karst: 0.4, swamp: 0.45, lotus_marsh: 0.42, hot_springs: 0.4, bamboo_grove: 0.4, dark_forest: 0.36, mushroom_island: 0.38 };
/** ground mist by place: by day, at dawn */
const MIST: Record<string, [number, number]> = {
  karst: [0.26, 0.44], lotus_marsh: [0.2, 0.62], hot_springs: [0.3, 0.6], swamp: [0.25, 0.7], bamboo_grove: [0.12, 0.55], jungle: [0.08, 0.5], dark_forest: [0.1, 0.45], mushroom_island: [0.12, 0.4],
};

export class Director {
  private vol = new LightVolume();
  private blobs: ContactShadows;
  private shafts: Shafts;
  readonly ambience: Ambience;
  readonly feel = new CameraFeel();
  /** the shared effects, for the console and test tools */
  readonly fx = effects;
  private label = '';
  private cold = false;
  private placeT = 0;
  private first = true;
  private wetT = 0;        // how soaked the ground is
  private bow = 0;         // rainbow, after rain in sunshine
  private wasRain = 0;
  private stepD = 0;
  private gait = 0;
  private dim = '';
  private lastX = NaN; private lastZ = 0;
  private level = -1;
  private light = { sky: 1, block: 0 };
  private tagged = new WeakSet<object>();
  private scanT = 0;
  private roots: THREE.Object3D[] = [];
  private self: THREE.Group;
  private scene: Scene = { label: '', nether: false, night: 0, day: 1, rain: 0, cold: false, snowing: false, sun: 1, eyeSky: 1, underwater: false, surface: NaN };

  constructor(private h: GfxHost) {
    const s = h.renderer.scene;
    this.blobs = new ContactShadows(s);
    this.shafts = new Shafts(s);
    particles.attach(s, h.world, h.atlas);
    pickups.attach(s);
    effects.attach(s, h.world, (t) => h.renderer.three.initTexture(t));
    this.ambience = new Ambience(h.world);
    this.self = ownShadow();
    h.renderer.onRestored = () => { this.first = true; };
    // a block set down by the player's own hand kicks up a ring of dust
    const prev = h.world.onBlockChanged;
    h.world.onBlockChanged = (x, y, z, a, b) => { prev(x, y, z, a, b); this.placed(x, y, z, a, b); };
  }

  private placed(x: number, y: number, z: number, was: number, id: number): void {
    if (id === B.AIR || was !== B.AIR || !OPAQUE_LUT[id] || this.h.renderer.swingAge() > 0.2) return;
    const p = this.h.player.pos;
    if (Math.abs(x + 0.5 - p.x) > 7 || Math.abs(z + 0.5 - p.z) > 7 || Math.abs(y - p.y) > 7) return;
    particles.placePuff(x, y, z, id);
  }

  /** Landing dip and lean, before the camera is placed. */
  camera(dt: number): void {
    const p = this.h.player;
    const hit = this.feel.update(dt, p, this.h.settings().bob, this.h.renderer.hand);
    if (hit > 5.5) {
      const id = this.ground();
      if (id) particles.stepDust(p.pos.x, p.pos.y, p.pos.z, id, Math.min(26, 4 + hit * 1.5), 1 + hit * 0.09);
      if (id && hit > 8) effects.play('dust', p.pos.x, p.pos.y, p.pos.z, { size: Math.min(1.1, 0.3 + hit * 0.035), alpha: Math.min(0.9, hit * 0.05) });
    }
  }

  private ground(): number {
    const p = this.h.player.pos, id = this.h.world.getBlock(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z));
    return id === B.AIR || WET_LUT[id] ? 0 : id;
  }

  /** The dimension or the world around the player was swapped. */
  private reset(): void { particles.clear(); effects.clear(); this.ambience.clear(); this.placeT = 0; this.snap = true; }
  private snap = true;

  update(dt: number, elapsed: number, dayTime: number, paused: boolean): void {
    const { renderer: r, world, player, weather } = this.h, set = this.h.settings();
    r.setEffects(set.shadows, set.post, set.materials);
    particles.level = effects.level = set.particles;
    const eye = r.camera.position, air = r.air, nether = world.dimension !== 'overworld';

    if (world.dimension !== this.dim) { this.dim = world.dimension; if (!this.first) this.reset(); }
    // --- the place, twice a second -----------------------------------------------------
    this.placeT -= dt;
    if (this.placeT <= 0) {
      this.placeT = 0.5;
      const x = Math.floor(eye.x), z = Math.floor(eye.z);
      this.label = nether ? '' : world.generator.biomeLabel(x, z);
      const b = nether ? '' : world.generator.biomeAt(x, z);
      this.cold = b === 'snow' || b === 'taiga';
    }
    const k = this.snap ? 1 : Math.min(1, dt * 0.5), sun = Math.sin(dayTime * Math.PI * 2);
    const dawn = dayTime > 0.9 || dayTime < 0.14 ? 1 - Math.min(1, Math.abs(dayTime < 0.5 ? dayTime - 0.02 : dayTime - 1.02) / 0.12) : 0;
    const rain = nether ? 0 : weather.intensity * (weather.kind === 'clear' && weather.intensity < 0.02 ? 0 : 1);
    const m = MIST[this.label], night = smooth(0.05, -0.2, sun);
    const mist = m ? m[0] + (m[1] - m[0]) * Math.max(0, dawn) + night * 0.1 : 0.34 * Math.max(0, dawn) * (this.cold ? 0.6 : 1) * (this.label === 'desert' || this.label === 'badlands' ? 0 : 1);
    const high = smooth(95, 130, eye.y);
    air.haze = ease(air.haze, (HAZE[this.label] ?? 0.32) * 0.7 * (1 - 0.35 * high) + 0.08 * Math.max(0, dawn), k);
    air.mist = ease(air.mist, mist, k);
    air.mistY = ease(air.mistY, this.label === 'karst' ? 72 : 65, k);
    air.mistH = ease(air.mistH, this.label === 'karst' ? 15 : 7, k);
    air.storm = ease(air.storm, weather.kind === 'thunder' ? rain : 0, Math.min(1, dt * 0.8));
    // the ground soaks in half a minute and dries slowly; snow doesn't wet it
    this.wetT = this.cold ? Math.max(0, this.wetT - dt * 0.05) : Math.max(0, Math.min(1, this.wetT + dt * (rain > 0.3 ? 0.09 : -0.02)));
    if (this.snap && rain > 0.5 && !this.cold) this.wetT = 1;
    air.wet = this.wetT;
    if (this.wasRain > rain + 0.0001 && this.wasRain > 0.3 && rain <= 0.3 && !this.cold) this.bow = 1;
    this.wasRain = rain;
    this.bow = Math.max(0, this.bow - dt / 75);
    air.rainbow = Math.min(1, this.bow * 3) * smooth(0.5, 0.15, rain) * smooth(0, 0.12, sun);
    air.aurora = ease(air.aurora, this.cold && /snow|ice/.test(this.label) ? 1 : this.cold ? 0.35 : 0, this.snap ? 1 : Math.min(1, dt * 0.2));

    r.sky.hills.update(nether ? null : world.generator, eye, r.viewReach, dt);
    air.cave = ease(air.cave, nether ? 0 : smooth(0.3, 0.05, air.eyeSky) * smooth(66, 56, eye.y), this.snap ? 1 : Math.min(1, dt * 1.2));
    // --- light around the eye --------------------------------------------------------------
    this.vol.colours(!r.phone);
    this.vol.update(dt, world, eye);
    this.vol.sample(eye.x, eye.y, eye.z, this.light);
    const q = this.snap ? 1 : Math.min(1, dt * 6);
    air.eyeSky = ease(air.eyeSky, this.light.sky, q);
    air.eyeBlock = ease(air.eyeBlock, this.light.block, q);

    this.snap = false;

    // --- under water ---------------------------------------------------------------------------
    const under = player.underwaterEye();
    let top = NaN;
    if (under) {
      const s = waterFX.surfaceY(eye.x, eye.y, eye.z, 40);
      top = Number.isNaN(s) ? eye.y + 1 : s;
      air.depth = ease(air.depth, Math.max(0, top - eye.y), Math.min(1, dt * 3));
      air.murk = /swamp|lotus|karst|dark_forest/.test(this.label) ? (this.label === 'swamp' ? 0.8 : 0.35) : 0;
      air.warmWater = /reef|desert|savanna|jungle|badlands|mushroom/.test(this.label) ? 1 : 0;
    }
    const key = ENV.uKeyCol.value, bright = Math.min(1, Math.max(key.r, key.g) * 0.9);
    this.shafts.update(dt, elapsed, eye, top, set.particles > 0 && under ? bright * Math.exp(-air.depth * 0.05) : 0, set.post);

    // --- bodies: who throws shadows ------------------------------------------------------------
    this.bodies(eye, set.shadows, paused);

    // --- small things --------------------------------------------------------------------------------
    if (!paused) {
      const sc = this.scene;
      sc.label = this.label; sc.nether = nether; sc.night = nether ? 0 : night; sc.day = nether ? 0 : smooth(0, 0.3, sun); sc.rain = rain;
      sc.cold = this.cold; sc.snowing = this.cold; sc.sun = bright; sc.eyeSky = air.eyeSky; sc.underwater = under; sc.surface = top;
      this.steps(dt);
      this.ambience.update(dt, eye, sc);
      pickups.update(dt);
      particles.update(dt);
      effects.update(dt, r.camera);
      if (this.level >= 0 && player.xpLevel > this.level) particles.levelUp(player.pos.x, player.pos.y, player.pos.z);
      this.level = player.xpLevel;
    }
    if (this.first) {
      this.first = false;
      r.warm([...warmMobs(), ...warmMaterials(this.h.atlas)]);
    }
  }

  /** Scuffs while walking, more at a run. */
  private steps(dt: number): void {
    const p = this.h.player, d = Number.isNaN(this.lastX) ? 0 : Math.hypot(p.pos.x - this.lastX, p.pos.z - this.lastZ);
    this.lastX = p.pos.x; this.lastZ = p.pos.z;
    if (!p.onGround || p.flying || d > 2 || dt <= 0) return;
    this.stepD += d; this.gait += d;
    if (this.stepD < (p.sprinting ? 1.1 : 2)) return;
    this.stepD = 0;
    const id = this.ground();
    if (id && !this.h.seen?.()) particles.stepDust(p.pos.x, p.pos.y, p.pos.z, id, p.sprinting ? 4 : 2, p.sprinting ? 0.8 : 0.4);
  }

  private bodies(eye: THREE.Vector3, shadows: number, paused: boolean): void {
    const { renderer: r, entities, world, player } = this.h;
    // everything that moves hangs in the scene as a group of its own
    this.scanT--;
    if (this.scanT <= 0) {
      this.scanT = 6;
      this.roots.length = 0;
      for (const o of r.scene.children) {
        if (!(o as THREE.Group).isGroup || o === r.sky.objs[0]) continue;
        this.roots.push(o);
        if (this.tagged.has(o)) continue;
        this.tagged.add(o);
        // only lit, solid meshes throw shadows (no labels, glows or flames)
        o.traverse((m) => {
          const mat = (m as THREE.Mesh).material as THREE.MeshLambertMaterial | THREE.MeshLambertMaterial[] | undefined;
          const x = Array.isArray(mat) ? mat[0] : mat;
          if ((m as THREE.Mesh).isMesh && x?.isMeshLambertMaterial && !x.transparent) m.layers.enable(1);
        });
      }
    }
    const list = r.creatures;
    list.length = 0;
    const R = ENV.uShP.value.z + 2;
    if (shadows > 0) {
      for (const o of this.roots) if (o.parent && o.visible && Math.abs(o.position.x - eye.x) < R && Math.abs(o.position.z - eye.z) < R && Math.abs(o.position.y - eye.y) < R) list.push(o);
      if (!player.dead && !player.underwaterEye() && !this.h.seen?.()) { // (a body that is seen throws its own)
        const s = this.self, sw = Math.sin(this.gait * 2.4) * Math.min(1, Math.hypot(player.vel.x, player.vel.z) / 4) * 0.7;
        s.position.set(player.pos.x, player.pos.y, player.pos.z);
        s.rotation.y = player.yaw;
        s.children[1].rotation.x = sw; s.children[2].rotation.x = -sw; s.children[3].rotation.x = -sw; s.children[4].rotation.x = sw;
        list.push(s);
      }
    }
    void paused;
    // contact shade: the main shadow without sun shadows, a hint with them
    const b = this.blobs, k = (shadows ? 0.42 : 0.62) * (0.45 + 0.55 * Math.min(1, ENV.uLightP.value.x + ENV.uKeyCol.value.b * 0.8));
    b.begin();
    for (const e of entities.entities as Entity[]) {
      if (e.dead || !e.mesh.visible || e.kind === 'arrow' || e.kind === 'bobber' || e.kind === 'orbfx') continue;
      const dx = e.pos.x - eye.x, dz = e.pos.z - eye.z;
      if (dx * dx + dz * dz > 40 * 40) {
        if (e.kind === 'drop') e.mesh.visible = false; // a speck from here, but a draw call each (shown again next frame when near)
        continue;
      }
      b.put(world, e.pos.x, e.pos.y, e.pos.z, e.kind === 'drop' ? 0.3 : e.box.w * e.mesh.scale.x, e.kind === 'drop' ? k * 0.8 : k);
    }
    b.end();
  }

  dispose(): void { this.vol.dispose(); particles.extras = null; particles.clear(); effects.clear(); }
}

/** A plain figure that is only ever seen as the player's own shadow. */
function ownShadow(): THREE.Group {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, drop: number): void => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, -drop, 0);
    const b = new THREE.Mesh(geo, m);
    b.position.set(x, y + drop, z);
    b.layers.enable(1);
    g.add(b);
  };
  box(0.5, 1.15, 0.27, 0, 1.24, 0, 0);          // body and head in one
  box(0.22, 0.72, 0.24, -0.13, 0.36, 0, 0.34);  // legs
  box(0.22, 0.72, 0.24, 0.13, 0.36, 0, 0.34);
  box(0.2, 0.68, 0.22, -0.36, 1.05, 0, 0.3);    // arms
  box(0.2, 0.68, 0.22, 0.36, 1.05, 0, 0.3);
  return g;
}

/** One mesh per material recipe that can turn up mid-game, for the warm-up. */
function warmMaterials(atlas: Atlas): THREE.Object3D[] {
  const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  const map = atlas.texture;
  const mats: THREE.Material[] = [
    new THREE.MeshLambertMaterial(), new THREE.MeshLambertMaterial({ vertexColors: true }),
    new THREE.MeshLambertMaterial({ map }), new THREE.MeshLambertMaterial({ map, alphaTest: 0.35 }),
    new THREE.MeshLambertMaterial({ map, alphaTest: 0.35, vertexColors: true }), new THREE.MeshLambertMaterial({ map, transparent: true }),
    new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ transparent: true }),
  ];
  const out: THREE.Object3D[] = mats.map((m) => { const o = new THREE.Mesh(geo, m); o.visible = false; return o; });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sp.visible = false;
  out.push(sp);
  return out;
}
