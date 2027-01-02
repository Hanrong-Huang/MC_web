// Rendering: chunk meshes, block outline + crack overlay, the first-person held
// item, and the frame itself (render scale, liquids, shadows, effects). The
// shaders and the light of the hour live in gfx/: Env (shared uniforms), Sky,
// TerrainShader, WaterShader, SunShadow, LitPatch (creatures), Post.

import * as THREE from 'three';
import { Governor } from './Governor';
import { flowLava, LAVA_UNIFORMS } from './gfx/Lava';
import { materialMap } from './gfx/Materials';
import { ALPHA_TEST, Atlas, extrudeSpriteGeometry, shapedItemGeometry, hasShapedItemModel, BLOCK_SPRITE_ICONS } from './Textures';
import type { ChunkMeshData, GeoArrays } from './Mesher';
import { ChunkCuller, type SectionRange } from './ChunkCuller';
import { B, def, hasDef, spriteNameFor, I, CROSS_BLOCKS, TRAPDOOR_IDS } from './Blocks';
import { buildOrbRig, disposeOrb, fitFigurine, orbSkin, ORB_GLOW, ORB_IDLE_GLOW, OrbRig } from './CatcherOrb';
import { isOrb } from './pets/items';
import { MobModels } from './MobModels';
import type { MobKind } from './EntityManager';
import { ENV } from './gfx/Env';
import { CHUNK_VERT, CHUNK_FRAG } from './gfx/TerrainShader';
import { WATER_VERT, WATER_FRAG } from './gfx/WaterShader';
import { Sky } from './gfx/Sky';
import { SunShadow } from './gfx/SunShadow';
import { Post } from './gfx/Post';
import { patchLambert, setLitDefines } from './gfx/LitPatch';
import { armMesh } from './gfx/Arm';
import { HandMotion } from './gfx/Motion';

/** Held-orb throw timeline (fractions of ORB_THROW_TIME): the wind-up ends and
 *  the orb leaves the hand at ORB_RELEASE (EntityManager.CATCHER_WINDUP s). */
const ORB_THROW_TIME = 0.55;
const ORB_WIND = 0.2;
const ORB_RELEASE = 0.22;

export interface ChunkGeometry {
  solid: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
  /** how sight passes through its sections (ChunkCuller) */
  graph?: Uint8Array | null;
}

/** A buffer whose copy in memory is let go once the GPU has it: a view full of
 *  chunks is some 80 MB, and phones close tabs that hold it twice. (After a lost
 *  graphics context the chunks are meshed anew, see dropChunks.) */
function gpuOnly(array: Float32Array | Uint16Array | Uint32Array, size: number): THREE.BufferAttribute {
  const at = new THREE.BufferAttribute(array, size);
  at.onUpload(function (this: THREE.BufferAttribute) { (this as { array: unknown }).array = NO_DATA; });
  return at;
}
const NO_DATA = new Uint16Array(0);

/** Build a THREE.BufferGeometry from raw mesher arrays (main thread only). */
export function geometryFromArrays(a: GeoArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', gpuOnly(a.positions, 3));
  g.setAttribute('alight', gpuOnly(a.lights, 2));
  g.setAttribute('atint', gpuOnly(a.tints, 3));
  g.setAttribute('uv', gpuOnly(a.uvs, 2));
  g.setIndex(gpuOnly(a.indices, 1));
  g.userData.starts = a.starts ?? null;
  g.userData.cutStarts = a.cutStarts ?? null;
  // the mesher reports the vertical extent, so the culling volume is tight
  // without a per-vertex computeBoundingSphere pass on the main thread
  const y0 = a.minY ?? -1, y1 = a.maxY ?? 161;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.5, y0 - 0.5, -0.5), new THREE.Vector3(16.5, y1 + 0.5, 16.5));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

export function chunkGeometryFromArrays(d: ChunkMeshData): ChunkGeometry {
  return {
    solid: d.solid ? geometryFromArrays(d.solid) : null,
    water: d.water ? geometryFromArrays(d.water) : null,
    graph: d.graph ?? null,
  };
}

const LAVA_FOG = new THREE.Color(0xd2410a);
const WARM_SEA = new THREE.Color(0.05, 0.4, 0.45);
const MURKY_SEA = new THREE.Color(0.075, 0.12, 0.06);
const CAVE_FOG = new THREE.Color(0.012, 0.015, 0.024);
const NETHER_FOG = new THREE.Color(0x4a1a12);

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type U<T> = { value: T };

const DEG = Math.PI / 180;
// First-person hand rig, modelled on vanilla's ItemInHandRenderer: the right
// hand sits at ARM_POS in view space and swings/eats with vanilla's pose
// sequence; the held mesh then gets a fixed display transform. Flat items
// keep their painted diagonal (handle low-left, head high-right — no per-
// sprite axis fitting, which turned pickaxes sideways): turned past edge-on
// so the head leans away toward the crosshair and the face shows at ~50
// degrees, tipped 20 degrees upright. Blocks get a 45 degree turn with a
// little forward tip so the top and two sides show.
/** the hand's own key light, from the upper left of the view */
const HAND_KEY = new THREE.Vector3(-0.45, 0.8, 0.65);
const TORCH_LIGHT = new THREE.Color(1.12, 0.8, 0.47);
const SOUL_LIGHT = new THREE.Color(0.42, 0.86, 1.0);
const SWING_TIME = 0.28;
const ARM_POS = new THREE.Vector3(0.44, -0.45, -0.82);
const ITEM_POS = new THREE.Vector3(1.13 / 16, 3.2 / 16, 1.13 / 16);
const ITEM_ROT = new THREE.Euler(0, 105 * DEG, 20 * DEG);
const ITEM_SCALE = 0.5;
const BLOCK_ROT = new THREE.Euler(10 * DEG, 45 * DEG, 0);
const BLOCK_SCALE = 0.22;

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly three: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private overlayScene = new THREE.Scene();
  private overlayCamera: THREE.PerspectiveCamera;

  /** blocks without holes: never discards a pixel (much cheaper on phones) */
  private opaqueMat: THREE.ShaderMaterial;
  /** blocks with holes (leaves, plants, glass), and any chunk still easing in */
  solidMat: THREE.ShaderMaterial;
  waterMat: THREE.ShaderMaterial;

  private chunkMeshes = new Map<string, THREE.Mesh[]>();
  /** picks the chunks and the band of each that this camera can see */
  readonly culler = new ChunkCuller();
  /** The water's far sides, drawn just before its near ones. (One two-sided
   *  transparent material makes three.js switch it back and forth and look up
   *  its shader program again, twice per chunk and frame.) */
  private waterBackMat: THREE.ShaderMaterial;
  // Newly-streamed chunks fade in with an ordered dither (so terrain eases into
  // view instead of popping). The fade value lives on each mesh and is pushed
  // into the shared material's uFade from onBeforeRender, so there are no
  // per-chunk material clones — cloning used to spawn a second (transparent)
  // shader program that got destroyed and recompiled on every streaming burst.
  private fading = new Set<THREE.Mesh>();
  private static readonly FADE_TIME = 0.8;
  private crackMesh: THREE.Mesh;
  private crackMat: THREE.MeshBasicMaterial;
  private outline: THREE.LineSegments;
  /** optional block lookup (wired by main) so the outline can hug partial blocks */
  blockAt: ((x: number, y: number, z: number) => number) | null = null;
  /** outline bounds [x0,y0,z0,x1,y1,z1] for shaped blocks (slabs, stairs, fences ...), else null */
  outlineShape: ((x: number, y: number, z: number) => number[] | null) | null = null;
  /** floor on the ambient light (Night Vision potion), 0 = off */
  minAmbient = 0;

  // the shared light and air (gfx/Env) plus what only chunks and water use
  readonly env = {
    ...ENV,
    uTime: { value: 0 } as U<number>,
    uUnder: { value: 0 } as U<number>, // 1 while the eye is under water
    uHeat: { value: new THREE.Vector4(0, 32, 0, 0) } as U<THREE.Vector4>,
    // atlas rects (u0, v0, u1, v1) of the lava still / flowing tiles
    uLavaStill: { value: new THREE.Vector4() } as U<THREE.Vector4>,
    uLavaFlow: { value: new THREE.Vector4() } as U<THREE.Vector4>,
    uFancy: { value: 1 } as U<number>, // Graphics: Fancy (1) / Fast (0)
  };
  /** The air of the place, eased along by gfx/Director. */
  readonly air = {
    haze: 0.34, mist: 0, mistY: 64, mistH: 9,
    wet: 0, storm: 0, aurora: 0, rainbow: 0,
    /** light where the eye is: sky and block light 0..1 */
    eyeSky: 1, eyeBlock: 0,
    /** 0 under the sky .. 1 deep in a cave */
    cave: 0,
    /** water above the eye (blocks), and how warm / murky the water is here */
    depth: 3, warmWater: 0, murk: 0,
  };
  /** the graphics context came back empty: whoever warms the shaders does it again */
  onRestored: (() => void) | null = null;
  readonly sky: Sky;
  readonly shadows: SunShadow;
  /** roots of the moving things that throw shadows this frame (gfx/Director fills it) */
  readonly creatures: THREE.Object3D[] = [];
  private post: Post | null = null;
  private postOn = false;
  private shadowLevel: 0 | 1 | 2 = 0;
  /** inertia, sway and landing dip of the hand */
  readonly hand = new HandMotion();
  /** Nether air, steered per biome by NetherAtmosphere (main copies it in each frame). */
  readonly netherAir = {
    fog: NETHER_FOG.clone(),
    ambient: new THREE.Color(0.2, 0.12, 0.09),
    glow: new THREE.Color(1.0, 0.36, 0.1),
    glowK: 0.8,
    heat: 1,
    near: 14,
    far: 80,
    lavaY: 32,
  };
  private viewNear = 66;
  private viewFar = 120;

  private fog: THREE.Fog;

  private hemi: THREE.HemisphereLight;
  private dir: THREE.DirectionalLight;

  // held item
  private heldGroup = new THREE.Group();
  private heldMesh: THREE.Object3D | null = null;
  /** held bow geometries: idle + the three pulling frames, swapped by draw */
  private bowGeos: THREE.BufferGeometry[] = [];
  private bowStage = -1;
  /** resting rotation for the current held sprite (tools differ from the bow) */
  private heldIdleRot = new THREE.Euler(0, 0, 0);
  /** resting offset of the held mesh inside the hand group */
  private heldRestPos = new THREE.Vector3();
  /** resting scale of the held mesh */
  private heldScale = 1;
  /** the held item follows the vanilla hand rig (flat items + blocks) */
  private heldVanilla = false;
  /** right-hand position in view space (a field so harnesses can tune it) */
  private armPos = ARM_POS.clone();
  private rigM = new THREE.Matrix4();
  private rigOp = new THREE.Matrix4();
  private heldId = -1;
  /** captured-mob kind for the held item (filled catcher), drives its sprite */
  private heldMob: string | undefined = undefined;
  /** the held item is a capture orb, which gets a slow idle spin */
  private heldIsOrb = false;
  private orbSpin = 0;
  /** the held orb's parts (button glow, dome, figurine) for its idle/throw animation */
  private orbRig: OrbRig | null = null;
  /** 0..1 progress of the wind-up / throw / follow-through (1 = idle) */
  private orbThrowT = 1;
  private orbT = 0;
  /** builds the little captive figurine shown inside a held filled orb */
  private orbModels: MobModels | null = null;
  private swingT = 1; // 0..1, 1 = idle
  private raiseT = 1; // 0..1, drives the raise-up when the held item changes
  private bowCharge = 0;
  private eatAmt = 0;     // 0..1 eased eating raise
  private eatTarget = 0;  // target set each frame by setEating
  private eatPhase = 0;   // chew oscillator
  private blockAmt = 0;    // 0..1 eased shield raise (setBlocking)
  private blockTarget = 0;
  private bobT = 0;
  private atlas: Atlas;
  private heldLight: THREE.HemisphereLight;
  private heldDir: THREE.DirectionalLight;

  // scratch objects (no per-frame allocations in the render loop)
  private tmpC = new THREE.Color();
  private tmpC2 = new THREE.Color();
  private tmpV = new THREE.Vector3();

  daylight = 1;

  constructor(parent: HTMLElement, atlas: Atlas) {
    this.atlas = atlas;
    // Fancy graphics on a desktop get MSAA (smooth block silhouettes); phones
    // and headless test browsers keep the cheaper aliased path. The renderer is
    // rebuilt per world, so a changed setting applies from the next world.
    // (with Effects on, the smoothing happens in the effects' own target.)
    const coarse = this.phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    let ui: { fancy?: boolean; post?: boolean; shadows?: number; materials?: boolean } = {};
    try { ui = JSON.parse(localStorage.getItem('voxelcraft.ui') ?? '{}') ?? {}; } catch { /* default */ }
    const fancy = ui.fancy !== false, post = ui.post ?? !coarse, materials = ui.materials ?? !coarse, shadows = ui.shadows ?? (coarse ? 0 : 2);
    const msaa = fancy && !post && !coarse && !navigator.webdriver;
    // (several samples a pixel are the dearest thing of all on a phone, which gets
    // its edges smoothed in the last pass instead)
    this.smooth = !coarse;
    this.governor = this.newGovernor();
    patchLambert();
    // (an opaque canvas: THREE would ask for a see-through one, which the page
    // then has to blend over its background every frame)
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = { alpha: false, depth: true, stencil: false, antialias: msaa, powerPreference: 'high-performance' };
    const context = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    this.three = new THREE.WebGLRenderer({ canvas, ...(context ? { context } : {}), antialias: msaa, powerPreference: 'high-performance' });
    this.three.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.three.setSize(window.innerWidth, window.innerHeight);
    this.three.autoClear = false;
    this.canvas = this.three.domElement;
    this.canvas.id = 'game-canvas';
    parent.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 1000);
    this.camera.rotation.order = 'YXZ';
    this.overlayCamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 10);

    // three's own fog only affects entity materials (mobs, drops); chunks,
    // clouds and the sky use the shared sky-color fog in their shaders
    this.fog = new THREE.Fog(0xb4d2f6, 66, 120);
    this.scene.fog = this.fog;
    this.scene.background = null;

    this.three.info.autoReset = false; // counted per frame, across all passes
    this.opaqueMat = this.makeChunkMaterial();
    this.solidMat = this.makeChunkMaterial();
    this.solidMat.uniforms = this.opaqueMat.uniforms;
    this.waterMat = this.makeWaterMaterial();
    this.waterMat.side = THREE.FrontSide;
    this.waterBackMat = this.waterMat.clone();
    this.waterBackMat.uniforms = this.waterMat.uniforms;
    this.waterBackMat.side = THREE.BackSide;

    // entity lights (chunk lighting is baked; these affect Lambert mob materials)
    this.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x6b5a45, 0.95);
    this.dir = new THREE.DirectionalLight(0xffffff, 0.55);
    this.dir.position.set(0.4, 1, 0.6);
    this.scene.add(this.hemi, this.dir);

    // crack overlay
    this.crackMat = new THREE.MeshBasicMaterial({
      map: atlas.crackTextures[0], transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.004, 1.004, 1.004), this.crackMat);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    // block outline: thin dark wireframe hugging the targeted block's shape
    this.outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false }),
    );
    this.outline.visible = false;
    this.outline.renderOrder = 5;
    this.scene.add(this.outline);

    this.shadows = new SunShadow(this.three, atlas.texture);
    this.sky = new Sky(this.scene, this.three.getPixelRatio());
    // water reflects the same cloud layer (same map, color and drift)
    this.waterMat.uniforms.uCloudMap.value = this.sky.cloudMap;
    this.waterMat.uniforms.uCloudCol.value = this.sky.cloudCol;
    this.waterMat.uniforms.uCloudInfo.value = this.sky.cloudInfo;

    // held-item overlay: soft sky fill + a key light from the upper left so the
    // extruded pixel edges read as 3D
    this.heldLight = new THREE.HemisphereLight(0xffffff, 0x9a8f86, 1.6);
    this.heldDir = new THREE.DirectionalLight(0xffffff, 1.4);
    this.heldDir.position.set(-0.6, 1, 0.8);
    this.overlayScene.add(this.heldLight, this.heldDir);
    this.hand.root.add(this.heldGroup);
    this.overlayScene.add(this.hand.root);
    this.setHeldItem(0);

    // build the shaders this device will use now (during the loading screen)
    // and draw both chunk programs once: a real draw lets the driver finish its
    // pipeline setup instead of stalling the first frame with water in it
    this.env.uFancy.value = fancy ? 1 : 0;
    this.setEffects(shadows === 1 || shadows === 2 ? shadows : 0, post, materials);
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.01, -0.01, -1, 0.01, -0.01, -1, 0, 0.01, -1], 3));
      g.setAttribute('alight', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
      g.setAttribute('atint', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
      const warm = [new THREE.Mesh(g, this.opaqueMat), new THREE.Mesh(g, this.solidMat), new THREE.Mesh(g, this.waterBackMat), new THREE.Mesh(g, this.waterMat)];
      for (const m of warm) m.frustumCulled = false;
      this.scene.add(...warm);
      this.render('air');
      this.scene.remove(...warm);
      g.dispose();
    }

    this.canvas.addEventListener('webglcontextrestored', () => { this.shadows.reset(); this.onRestored?.(); });
    window.addEventListener('resize', this.onResize);
  }

  // --- render resolution ------------------------------------------------------
  // Render Scale: a fixed fraction of the (2x-capped) device pixel ratio, or
  // auto: the Governor finds what the device can hold.
  private scaleMode = 0; // 0 = auto, else a fixed fraction (1, 0.75, 0.5)
  private held: number | null = null;
  private scale = 1;
  private governor: Governor;

  /** 0 = auto, otherwise a fixed fraction of the device pixel ratio. */
  setRenderScale(mode: number): void {
    if (mode === this.scaleMode) return;
    this.scaleMode = mode;
    this.rescale();
  }
  /** Keep to a scale whatever the setting says (null: as set). */
  holdScale(s: number | null): void {
    if (s === this.held) return;
    this.held = s;
    this.rescale();
  }
  private rescale(): void {
    const s = this.held ?? (this.scaleMode > 0 ? this.scaleMode : this.governor.scale);
    if (s !== this.scale) this.applyScale(s);
  }
  /** Drawing fewer pixels can't help any more: time to switch something off. */
  get scaleSpent(): boolean { return this.held !== null || this.scaleMode !== 0 || this.governor.spent; }

  /** Where the automatic resolution starts: a phone with effects on begins a
   *  little lower and climbs, rather than stutter first. */
  private newGovernor(): Governor {
    return new Governor(!this.phone ? 1 : this.postOn || this.shadowLevel ? 0.8 : 0.9, 0.5);
  }

  /** Graphics: Fancy (water caustics + cloud reflections, underwater light,
   *  heat haze) or Fast. */
  setFancy(on: boolean): void {
    // (no anisotropic filtering: its wide footprint samples across the atlas'
    // tile borders and painted neighbouring tiles' colours into block seams)
    this.env.uFancy.value = on ? 1 : 0;
  }

  /** Sun shadows (0 off, 1 low, 2 high) and the effects chain. */
  setEffects(shadows: 0 | 1 | 2, post: boolean, materials = this.materialsOn): void {
    if (post && !Post.supported(this.three)) post = false;
    const first = !this.fxReady;
    const smooth = this.smooth;
    if (!first && shadows === this.shadowLevel && post === this.postOn && materials === this.materialsOn && smooth === this.smoothOn) return;
    if (!first && shadows === this.shadowLevel && post === this.postOn && materials === this.materialsOn) { this.smoothOn = smooth; if (this.post) this.post.smooth = smooth; return; }
    this.smoothOn = smooth;
    this.fxReady = true;
    this.shadowLevel = shadows;
    this.postOn = post;
    this.materialsOn = materials;
    if (materials) this.surfaces();
    if (post) { this.post ??= new Post(this.three, this.phone); this.post.smooth = smooth; } else this.post?.release();
    if (this.shadows.setLevel(shadows, this.phone)) for (const [key, list] of this.chunkMeshes) this.castChunk(key, list[0]);
    const defs: Record<string, string> = {};
    if (shadows) defs.SHADOWS = String(shadows);
    if (post) defs.POST = '';
    if (this.phone) defs.LITE = '';
    for (const m of [this.opaqueMat, this.solidMat, this.waterMat, ...this.ownMats]) { m.defines = { ...defs }; m.needsUpdate = true; }
    this.opaqueMat.defines.NO_HOLES = '';
    if (materials) for (const m of [this.opaqueMat, this.solidMat]) m.defines!.MATERIALS = this.phone ? 1 : 2;
    setLitDefines(shadows, post, this.phone);
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if ((x as THREE.MeshLambertMaterial).isMeshLambertMaterial) x.needsUpdate = true;
    });
    this.sky.setQuality(!this.phone && (post || shadows > 0), post);
    ENV.uLightP.value.z = post ? 1.05 : 0.15;
    if (post) this.post!.warm();
    this.governor = this.newGovernor();
    this.rescale();
  }
  private fxReady = false;
  /** materials of other modules that follow the same switches (POST, SHADOWS) */
  private ownMats: THREE.ShaderMaterial[] = [];
  addMaterial(m: THREE.ShaderMaterial): void { this.ownMats.push(m); m.defines = { ...this.solidMat.defines }; }
  get atlasTexture(): THREE.Texture { return this.atlas.texture; }
  get sheet(): Atlas { return this.atlas; }
  private materialsOn = false;
  private matMap = { value: null as THREE.Texture | null };
  private matGen = -1;
  /** The material map, made when first wanted and again when the textures change. */
  private surfaces(): void {
    if (this.matGen === this.atlas.generation) return;
    this.matGen = this.atlas.generation;
    this.matMap.value?.dispose();
    this.matMap.value = materialMap(this.atlas);
  }
  /** a touch device: the effects come in versions made for phone GPUs */
  readonly phone: boolean;
  /** smooth block edges in the effects' target */
  smooth = true;
  private smoothOn = true;

  /** Compile everything in the scene, plus `extra` (one of each kind of thing
   *  that can turn up later), so nothing has to be built mid-game. */
  warm(extra: THREE.Object3D[]): void {
    this.shadows.warm(extra);
    if (extra.length) this.scene.add(...extra);
    this.three.setRenderTarget(this.postOn ? this.post!.begin() : null);
    this.three.compile(this.scene, this.camera);
    this.three.compile(this.overlayScene, this.overlayCamera);
    this.three.setRenderTarget(null);
    this.scene.remove(...extra);
  }

  /** The current render scale (0.5..1) for the debug overlay. */
  renderScale(): number { return this.scale; }

  private applyScale(s: number): void {
    this.scale = s;
    this.three.setPixelRatio(Math.min(window.devicePixelRatio, 2) * s);
    this.three.setSize(window.innerWidth, window.innerHeight);
    this.sky.setPixelRatio(this.three.getPixelRatio());
  }

  /** Feed a frame (ms) while in game; steers the auto scale. */
  adaptResolution(ms: number, target: number): void {
    if (this.scaleMode !== 0 || this.held !== null) return;
    // headless test browsers render in software: keep their output stable
    if (navigator.webdriver) return;
    if (this.governor.feed(ms, target)) this.applyScale(this.governor.scale);
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.overlayCamera.aspect = this.camera.aspect;
    this.overlayCamera.updateProjectionMatrix();
    this.three.setSize(window.innerWidth, window.innerHeight);
  };

  private makeChunkMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...this.env,
        map: { value: this.atlas.texture },
        ...LAVA_UNIFORMS,
        uMatMap: this.matMap,
        uAlphaTest: { value: ALPHA_TEST },
        uFade: { value: 1 },
      },
      vertexShader: CHUNK_VERT,
      fragmentShader: CHUNK_FRAG,
    });
  }

  /** The fluid material (see WATER_FRAG); cloud uniforms are wired up once
   *  the cloud layer exists. */
  private makeWaterMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.env,
        map: { value: this.atlas.texture },
        uFade: { value: 1 },
        uStillRect: { value: new THREE.Vector4() },
        uFlowRect: { value: new THREE.Vector4() },
        uWaterLum: { value: 0.1 },
        uCloudMap: { value: null },
        uCloudCol: { value: new THREE.Color(1, 1, 1) },
        uCloudInfo: { value: new THREE.Vector3(0, 0, 0) },
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
    });
    return mat;
  }

  /** Point the water shader at the still/flow tiles and measure the still
   *  tile's mean luminance (so a resource-pack water normalises the same). */
  private waterTilesGen = -1;
  private refreshWaterTiles(): void {
    if (this.waterTilesGen === this.atlas.generation) return;
    this.waterTilesGen = this.atlas.generation;
    const u = this.waterMat.uniforms;
    const s = this.atlas.rect('water'), f = this.atlas.rect('water_flow');
    (u.uStillRect.value as THREE.Vector4).set(s.u0, s.v0, s.u1, s.v1);
    (u.uFlowRect.value as THREE.Vector4).set(f.u0, f.v0, f.u1, f.v1);
    const ls = this.atlas.rect('lava'), lf = this.atlas.rect('lava_flow');
    this.env.uLavaStill.value.set(ls.u0, ls.v0, ls.u1, ls.v1);
    this.env.uLavaFlow.value.set(lf.u0, lf.v0, lf.u1, lf.v1);
    const cv = this.atlas.canvas;
    const x0 = Math.round(s.u0 * cv.width), y0 = Math.round(s.v0 * cv.height);
    const w = Math.max(1, Math.round((s.u1 - s.u0) * cv.width)), h = Math.max(1, Math.round((s.v1 - s.v0) * cv.height));
    const d = cv.getContext('2d')!.getImageData(x0, y0, w, h).data;
    const lin = (c: number): number => Math.pow(c / 255, 2.2);
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    u.uWaterLum.value = Math.max(0.01, sum / (w * h));
  }

  setViewDistance(chunks: number): void {
    const d = chunks * 16;
    // a wide near..far band so terrain dissolves into the sky gradually; far
    // stays inside the meshed radius so the frontier is always fully fogged
    this.viewNear = Math.max(20, d * 0.64);
    this.viewFar = Math.max(40, d - 14);
  }

  /** How far you can see just now. */
  get sight(): number { return this.viewFar; }

  // --- chunk meshes ---------------------------------------------------------

  setChunkGeometry(key: string, cx: number, cz: number, geo: ChunkGeometry): void {
    // a fresh load (no existing mesh) fades in; a re-mesh after a block edit
    // already has a mesh and should swap in instantly to avoid flicker.
    const isNew = !this.chunkMeshes.has(key);
    // (one still easing in goes on from where it was)
    const fadeStart = this.chunkMeshes.get(key)?.[0]?.userData.fadeStart as number | undefined;
    this.removeMeshes(key);
    const list: THREE.Mesh[] = [];
    if (geo.solid) {
      const { starts, cutStarts } = geo.solid.userData;
      if (starts[0] > 0) list.push(this.makeChunkMesh(geo.solid, this.opaqueMat, starts, cx, cz, isNew, 0));
      if (cutStarts[0] > starts[0]) list.push(this.makeChunkMesh(geo.solid, this.solidMat, cutStarts, cx, cz, isNew, 1));
      this.castChunk(key, list[0]);
    }
    if (geo.water) {
      for (const mat of [this.waterBackMat, this.waterMat]) {
        const m = this.makeChunkMesh(geo.water, mat, geo.water.userData.starts, cx, cz, isNew);
        m.renderOrder = 1;
        list.push(m);
      }
    }
    if (fadeStart !== undefined && performance.now() - fadeStart < Renderer.FADE_TIME * 1000) {
      for (const m of list) { m.userData.fadeStart = fadeStart; this.fading.add(m); this.dither(m, true); }
      this.updateChunkFades(0);
    }
    this.chunkMeshes.set(key, list);
    const from = list[0]?.userData.fadeStart as number | undefined;
    this.culler.set(key, cx, cz, list, geo.graph ?? null, list[0] && this.fading.has(list[0]) ? from! + Renderer.FADE_TIME * 1000 : 0);
  }

  /** Let a chunk throw shadows (no-op while they are off). */
  private castChunk(key: string, m: THREE.Mesh | undefined): void {
    if (this.shadowLevel && m?.geometry.userData.cutStarts) this.shadows.setChunk(key, m.position.x / 16, m.position.z / 16, m.geometry);
  }

  /** Opaque blocks need the shader with holes in it while they ease in. */
  private dither(m: THREE.Mesh, on: boolean): void {
    if (on && m.material === this.opaqueMat) { m.material = this.solidMat; m.userData.opaque = true; }
    else if (!on && m.userData.opaque) m.material = this.opaqueMat;
  }

  /** The tiles changed under the meshes: treat every block as if it had holes
   *  until its chunk is meshed again. */
  distrustTiles(): void {
    for (const list of this.chunkMeshes.values()) for (const m of list) { this.dither(m, true); m.userData.opaque = false; }
    this.shadows.distrustTiles();
  }

  private makeChunkMesh(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, starts: Uint32Array | null, cx: number, cz: number, fade: boolean, part?: 0 | 1): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx * 16, 0, cz * 16);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.userData.fade = fade ? 0 : 1;
    // (only a chunk that eases in has one: a second edit soon after the first
    // must not make the ground see-through again)
    if (fade) m.userData.fadeStart = performance.now();
    m.userData.range = { starts, from: 0, count: Infinity, part } satisfies SectionRange;
    m.userData.culler = this.culler;
    m.onBeforeRender = chunkBeforeRender;
    m.onBeforeShadow = chunkBeforeShadow;
    this.scene.add(m);
    if (fade) { this.fading.add(m); this.dither(m, true); }
    return m;
  }

  /** Advance per-chunk fade-ins; called once per frame. Wall-clock based, so
   *  a low frame rate (whose dt gets clamped) can't leave chunks dithered. */
  updateChunkFades(_dt: number): void {
    if (this.fading.size === 0) return;
    const now = performance.now();
    for (const m of this.fading) {
      const f = Math.min(1, (now - (m.userData.fadeStart as number)) / (Renderer.FADE_TIME * 1000));
      m.userData.fade = f;
      if (f >= 1) { this.fading.delete(m); this.dither(m, false); }
    }
  }

  /** Is a new chunk still fading in? */
  get easing(): boolean { return this.fading.size > 0; }

  removeChunk(key: string): void {
    this.removeMeshes(key);
    this.culler.delete(key);
  }

  private removeMeshes(key: string): void {
    const list = this.chunkMeshes.get(key);
    if (!list) return;
    this.shadows.dropChunk(key);
    for (const m of list) { this.fading.delete(m); this.scene.remove(m); m.geometry.dispose(); }
    this.chunkMeshes.delete(key);
  }

  /** The graphics context is gone and the chunks' buffers with it. */
  dropChunks(): void {
    for (const key of [...this.chunkMeshes.keys()]) this.removeChunk(key);
  }

  // --- highlight / cracks ---------------------------------------------------

  /** Thin dark outline around the targeted block, shaped to partial blocks. */
  setOutline(pos: { x: number; y: number; z: number } | null): void {
    if (!pos) { this.outline.visible = false; return; }
    const id = this.blockAt ? this.blockAt(pos.x, pos.y, pos.z) : B.STONE;
    let x0 = 0, y0 = 0, z0 = 0, x1 = 1, y1 = 1, z1 = 1;
    if (id === B.TORCH || id === B.SOUL_TORCH) { x0 = z0 = 0.35; x1 = z1 = 0.65; y1 = 0.8; }
    else if (CROSS_BLOCKS.has(id)) { x0 = z0 = 0.12; x1 = z1 = 0.88; y1 = 0.85; }
    else if (id === B.BED || id === B.BED_HEAD) y1 = 0.5625;
    else if (id === B.PRESSURE_PLATE) { x0 = z0 = 0.0625; x1 = z1 = 0.9375; y1 = 0.08; }
    else if (id === B.REDSTONE_WIRE) y1 = 0.06;
    else if (TRAPDOOR_IDS.has(id)) y0 = 0.8125;
    const shaped = this.outlineShape?.(pos.x, pos.y, pos.z);
    if (shaped) [x0, y0, z0, x1, y1, z1] = shaped;
    const e = 0.003;
    this.outline.scale.set(x1 - x0 + e * 2, y1 - y0 + e * 2, z1 - z0 + e * 2);
    this.outline.position.set(pos.x + (x0 + x1) / 2, pos.y + (y0 + y1) / 2, pos.z + (z0 + z1) / 2);
    this.outline.visible = true;
  }

  setCrack(pos: { x: number; y: number; z: number } | null, stage: number): void {
    if (!pos || stage < 0) { this.crackMesh.visible = false; return; }
    this.crackMesh.visible = true;
    this.crackMesh.position.set(pos.x + 0.5, pos.y + 0.5, pos.z + 0.5);
    const tex = this.atlas.crackTextures[Math.min(9, stage)];
    if (this.crackMat.map !== tex) {
      this.crackMat.map = tex;
      this.crackMat.needsUpdate = true;
    }
  }

  // --- environment ----------------------------------------------------------

  /**
   * t in [0,1): 0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight.
   * Returns the current light level in [0.16, 1].
   * `weatherDark` (0..1) dims the sky for rain/thunder; `flash` (0..1) whites
   * it out briefly on a lightning strike.
   */
  updateEnvironment(t: number, camX: number, camZ: number, elapsed: number,
    weatherDark = 0, flash = 0, isNether = false): number {
    const e = this.env, air = this.air, cam = this.camera.position;
    void camX; void camZ;
    this.refreshWaterTiles();
    flowLava(Math.max(0, Math.min(0.1, elapsed - e.uTime.value)));
    e.uTime.value = elapsed;
    // torch light: warm with a subtle flicker
    const flick = 0.98 + 0.02 * Math.sin(elapsed * 9.3) + 0.012 * Math.sin(elapsed * 23.1 + 1.3);
    e.uTorchCol.value.copy(TORCH_LIGHT).multiplyScalar(flick);
    e.uSoulCol.value.copy(SOUL_LIGHT).multiplyScalar(0.97 + 0.03 * Math.sin(elapsed * 5.1 + 0.7));

    if (isNether) {
      // biome-tinted haze (NetherAtmosphere blends netherAir between biomes):
      // hot glow low over the lava sea, dark smoke under the roof
      const na = this.netherAir, pulse = 0.94 + 0.04 * Math.sin(elapsed * 0.7) + 0.02 * Math.sin(elapsed * 2.3 + 1.1);
      e.uSkyP.value.set(0, 1, 0, 0);
      e.uFlatCol.value.copy(na.fog);
      const g = na.glowK * pulse;
      e.uFlatLow.value.copy(na.fog).multiplyScalar(1.25);
      e.uFlatLow.value.r += na.glow.r * g * 0.34; e.uFlatLow.value.g += na.glow.g * g * 0.3; e.uFlatLow.value.b += na.glow.b * g * 0.26;
      e.uFlatTop.value.copy(na.fog).multiplyScalar(0.42);
      this.viewNearOverride = Math.min(na.near, this.viewNear); this.viewFarOverride = Math.min(na.far, this.viewFar);
      e.uKeyCol.value.setRGB(0, 0, 0);
      e.uSkyLight.value.copy(na.ambient).multiplyScalar(1.4);
      e.uFillHigh.value.copy(na.ambient);
      e.uFillLow.value.copy(na.ambient);
      e.uAmbient.value.copy(na.ambient).multiplyScalar(0.6);
      e.uLightP.value.x = 0; e.uLightP.value.y = 0;
      // the lava sea glows up the cavern and shimmers the air above it
      e.uNetherGlow.value.set(na.glow.r, na.glow.g, na.glow.b, g);
      e.uHeat.value.set(na.heat, na.lavaY, 0, 0);
      e.uMist.value.x = 0; e.uMist.value.w = 0;
      e.uFogP.value.w = 0.5;
      this.fog.color.copy(na.fog);
      this.hemi.intensity = 0.7;
      this.dir.intensity = 0.2;
      this.lightHand(this.tmpC.copy(na.ambient).multiplyScalar(1.5));
      this.sky.hideAll();
      this.sky.dome.position.copy(cam);
      this.setGrade(0, 0, true);
      this.daylight = 0.2;
      return 0.2;
    }
    this.viewNearOverride = -1; this.viewFarOverride = -1;
    e.uNetherGlow.value.w = 0;
    e.uHeat.value.x = 0;
    this.sky.update({ t, elapsed, weatherDark, flash, storm: air.storm, haze: air.haze, aurora: air.aurora, rainbow: air.rainbow }, cam);
    e.uLightP.value.y = air.wet;

    // light level other systems go by (mob spawning, sprites), as it always was
    const sunY = Math.sin(t * Math.PI * 2);
    let light = Math.max(0.16, Math.min(1, sunY * 2.4 + 0.42));
    light = Math.max(0.1, light * (1 - weatherDark * 0.6)); // precipitation dims the world
    this.daylight = light;

    // haze thickens in rain; mist lies in the low ground and pales the horizon
    e.uFogP.value.w = Math.min(0.85, air.haze + weatherDark * 0.9);
    const cave = air.cave;
    e.uMist.value.set(air.mist * (1 - cave), air.mistY, air.mistH, cave);
    e.uMistCol.value.copy(e.uHorizon.value).lerp(this.tmpC.copy(e.uFillHigh.value).multiplyScalar(1.45), 0.35);
    // without cast shadows the shaded sides have to carry the shape by themselves
    if (!this.shadowLevel) { e.uFillHigh.value.multiplyScalar(0.84); e.uFillLow.value.multiplyScalar(0.74); }
    e.uSkyP.value.z = Math.min(0.9, air.mist * 0.55);
    this.hemi.intensity = 0.25 + light * 0.75;
    this.dir.intensity = 0.1 + light * 0.5;
    this.lightHand(e.uFillHigh.value);

    // fog for THREE's own unlit materials: the sky along the current heading
    this.camera.getWorldDirection(this.tmpV);
    this.tmpV.y = 0;
    if (this.tmpV.lengthSq() < 1e-6) this.tmpV.set(1, 0, 0);
    this.tmpV.normalize();
    this.skyColorCPU(this.tmpV, this.fog.color).lerp(CAVE_FOG, cave);
    this.setGrade(this.sky.dayK, weatherDark, false);
    return light;
  }

  /** The air of a place with a sky of its own (rifts), after updateEnvironment
   *  has set the light for "no open sky". */
  setAir(a: import('../rifts/run/Level').Air): void {
    const e = this.env;
    e.uFlatCol.value.copy(a.fog); e.uFlatTop.value.copy(a.top); e.uFlatLow.value.copy(a.low);
    e.uSkyLight.value.copy(a.sky); e.uFillHigh.value.copy(a.sky); e.uFillLow.value.copy(a.sky).multiplyScalar(0.8);
    e.uAmbient.value.copy(a.ambient);
    e.uNetherGlow.value.w = 0; e.uHeat.value.x = 0;
    e.uKeyCol.value.copy(a.key); e.uKeyDir.value.copy(a.dir);
    this.fog.color.copy(a.fog);
    this.viewNearOverride = a.open ? a.near : Math.min(a.near, this.viewNear); this.viewFarOverride = a.open ? a.far : Math.min(a.far, this.viewFar);
    this.lightHand(this.tmpC.copy(a.ambient).add(a.sky));
    this.daylight = 0.5;
  }
  private viewNearOverride = -1;
  private viewFarOverride = -1;

  /** Colour grading, glow and light shafts for the hour. */
  private setGrade(dayK: number, dark: number, nether: boolean): void {
    if (!this.postOn) return;
    const g = this.post!.grade, sun = ENV.uSunDir.value;
    if (nether) {
      g.exposure = 1.08; g.saturation = 0.93; g.contrast = 0.12; g.vignette = 0.26; g.bloom = 0.6;
      g.tint.setRGB(1, 1, 1); g.shadow.setRGB(0.004, 0.0015, 0.002); g.rays.setRGB(0, 0, 0);
      return;
    }
    const night = 1 - dayK, dusk = Math.max(0, 1 - Math.abs(sun.y) / 0.34);
    g.exposure = 1 + 0.16 * night;
    g.saturation = 0.99 - 0.1 * night - dark * 0.2;
    g.contrast = 0.14 - 0.06 * night;
    g.vignette = 0.11 + 0.11 * night;
    g.bloom = 0.42 + 0.14 * night + 0.08 * dusk;
    g.tint.setRGB(1 + 0.05 * dusk - 0.03 * night, 1, 1 - 0.04 * dusk + 0.05 * night);
    g.shadow.setRGB(0.0008 + 0.001 * dusk, 0.0012, 0.0024 + 0.002 * night);
    // shafts only from a sun in view, and mostly when it stands low
    const clear = Math.max(0, 1 - dark * 3.4), s = this.post!.sun;
    this.tmpV.copy(sun).multiplyScalar(100).add(this.camera.position);
    this.camera.updateMatrixWorld();
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    this.tmpV.applyMatrix4(this.camera.matrixWorldInverse);
    const front = -this.tmpV.z / 100;
    this.tmpV.applyMatrix4(this.camera.projectionMatrix);
    s.set(this.tmpV.x * 0.5 + 0.5, this.tmpV.y * 0.5 + 0.5, front > 0.15 ? 1 : 0);
    const off = Math.max(Math.abs(s.x - 0.5), Math.abs(s.y - 0.5));
    const k = clear * Math.max(0, 1 - Math.max(0, off - 0.5) * 2.2) * Math.min(1, Math.max(0, sun.y + 0.06) * 12) * (0.12 + 0.34 * dusk) * Math.min(1, (front - 0.15) * 3);
    g.rays.copy(ENV.uGlow.value).lerp(this.tmpC.setRGB(1, 1, 1), 0.35).multiplyScalar(Math.max(0, k));
  }

  /** CPU mirror of the GLSL skyColor(), for three's entity fog. */
  private skyColorCPU(d: THREE.Vector3, out: THREE.Color): THREE.Color {
    const e = this.env, p = e.uSkyP.value;
    const q = 1 - Math.max(0, Math.min(1, d.y));
    out.copy(e.uHorizon.value).lerp(e.uZenith.value, 1 - q * q * q);
    const sd = d.dot(e.uSunDir.value), s2 = Math.max(0, sd) ** 2;
    out.lerp(e.uGlow2.value, p.w * (1 - smooth(-0.05, 0.6, d.y)) * (0.3 + 0.35 * (sd + 1) * (sd + 1) * 0.5));
    out.lerp(e.uGlow.value, Math.min(0.92, p.x * (s2 * s2 * s2 * 0.85 + s2 * 0.14) * (1 - smooth(-0.1, 0.45, d.y))));
    out.lerp(e.uMistCol.value, p.z * (1 - smooth(0, 0.32, d.y)));
    if (p.y > 0) out.lerp(e.uFlatCol.value, p.y);
    return out;
  }

  /** Light the hand like the place it is in: sky fill, sun or moon from its
   *  real direction, block light, and enough to see it by in the dark. */
  private lightHand(fill: THREE.Color): void {
    const e = this.env, a = this.air;
    const sky = a.eyeSky, open = smooth(0.35, 0.9, sky), b = a.eyeBlock * (1 - 0.6 * sky * e.uLightP.value.x);
    const t = e.uTorchCol.value, k = e.uKeyCol.value, n = e.uNetherGlow.value, low = 0.075;
    const s = n.w > 0 ? 1 : sky;
    this.heldLight.color.setRGB(fill.r * s + t.r * b + n.x * n.w * 0.2 + low, fill.g * s + t.g * b + n.y * n.w * 0.2 + low, fill.b * s + t.b * b + n.z * n.w * 0.2 + low * 1.1);
    this.heldLight.groundColor.copy(this.heldLight.color).multiplyScalar(0.55);
    this.heldLight.intensity = Math.PI * 0.95;
    // half the light keeps coming from the upper left, so the item always models well
    this.heldDir.color.setRGB(k.r * open + t.r * b * 0.5 + low, k.g * open + t.g * b * 0.5 + low, k.b * open + t.b * b * 0.5 + low);
    this.heldDir.intensity = Math.PI * 0.72;
    this.camera.getWorldQuaternion(this.tmpQ).invert();
    this.tmpV.copy(e.uKeyDir.value).applyQuaternion(this.tmpQ).multiplyScalar(0.7 * open).add(HAND_KEY);
    this.heldDir.position.copy(this.tmpV);
  }
  private tmpQ = new THREE.Quaternion();

  // --- held item / arm ------------------------------------------------------

  setHeldItem(id: number, mob?: string): void {
    if (id === this.heldId && mob === this.heldMob) return;
    this.heldId = id;
    this.heldMob = mob;
    this.heldIsOrb = false;
    if (this.heldMesh && this.orbRig) {
      // the orb (and a captive figurine's multi-material boxes) frees itself
      this.heldGroup.remove(this.heldMesh);
      disposeOrb(this.heldMesh);
      this.heldMesh = null;
    }
    this.orbRig = null;
    this.raiseT = 0; // animate the new item up into view
    if (this.heldMesh) {
      this.heldGroup.remove(this.heldMesh);
      this.heldMesh.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !this.bowGeos.includes(m.geometry)) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        if (mat) {
          const map = (mat as THREE.MeshBasicMaterial).map;
          if (map && map !== this.atlas.texture) map.dispose();
          mat.dispose();
        }
      });
      this.heldMesh = null;
    }
    for (const g of this.bowGeos) g.dispose();
    this.bowGeos = [];
    this.bowStage = -1;
    this.heldIdleRot.set(0, 0, 0);
    this.heldRestPos.set(0, 0, 0);
    this.heldScale = 1;
    this.heldVanilla = false;
    this.heldGroup.scale.setScalar(1);
    if (id !== 0 && hasDef(id) && (def(id).name === 'bed' || BLOCK_SPRITE_ICONS.has(def(id).name))) {
      // the bed holds as its extruded item sprite (a real little 3/4-view bed),
      // which reads far better in hand than a textured 9/16 slab
      const sprite = this.atlas.sprite(def(id).name);
      const mesh = sprite
        ? new THREE.Mesh(extrudeSpriteGeometry(sprite, 0.28), new THREE.MeshLambertMaterial({ vertexColors: true }))
        : new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), new THREE.MeshLambertMaterial({ color: 0xb02e2e }));
      // 3/4 turn so the extruded bed shows its depth; raised clear of the frame
      this.heldIdleRot.set(0.12, -0.55, -0.06);
      this.heldRestPos.set(-0.03, 0.1, 0);
      mesh.rotation.copy(this.heldIdleRot);
      this.heldMesh = mesh;
    } else if (id !== 0 && hasDef(id) && def(id).block && !def(id).opaque && !def(id).solid) {
      // cutout decorations (torch, flowers): hold the tile extruded like an item
      const d = def(id);
      this.heldMesh = this.vanillaItem(new THREE.Mesh(
        extrudeSpriteGeometry(this.atlas.tileCanvas(d.faces!.sides), 1), this.itemMaterial()));
    } else if (id !== 0 && hasShapedItemModel(id)) {
      // slabs, stairs, fences, anvils ... hold as their real little model
      const mesh = new THREE.Mesh(shapedItemGeometry(id, this.atlas)!,
        new THREE.MeshLambertMaterial({ map: this.atlas.texture, alphaTest: 0.35, vertexColors: true }));
      this.heldMesh = this.vanillaBlock(mesh);
    } else if (id !== 0 && hasDef(id) && def(id).block) {
      const d = def(id);
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      // BoxGeometry face order: +x,-x,+y,-y,+z,-z; 4 uvs per face
      const faceNames = [
        d.faces!.sides, d.faces!.sides, d.faces!.top,
        d.faces!.bottom, d.faces!.front ?? d.faces!.sides, d.faces!.sides,
      ];
      for (let f = 0; f < 6; f++) {
        const r = this.atlas.rect(faceNames[f]);
        const us = [r.u0, r.u1, r.u0, r.u1];
        const vs = [r.v0, r.v0, r.v1, r.v1];
        for (let v = 0; v < 4; v++) uv.setXY(f * 4 + v, us[v], vs[v]);
      }
      uv.needsUpdate = true;
      // bake Minecraft's face shading (top bright, the two visible sides at
      // different strengths) so the cube reads as 3D under the flat fill light
      const faceShade = [0.64, 0.82, 1, 0.5, 0.82, 0.64];
      const cols: number[] = [];
      for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) cols.push(faceShade[f], faceShade[f], faceShade[f]);
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: this.atlas.texture, alphaTest: 0.35, vertexColors: true }));
      this.heldMesh = this.vanillaBlock(mesh);
    } else if (isOrb(id) || id === I.MOB_CATCHER_FILLED) {
      // the capture orb is a real little 3D ball (layered glass dome, metal
      // band, glowing button; a filled one shows its captive inside), not a
      // flat extruded card — it bobs and turns gently in the hand
      const orb = this.buildCatcherOrb(id === I.MOB_CATCHER_FILLED ? this.heldMob : undefined);
      this.heldMesh = orb;
      this.heldIsOrb = true;
    } else if (id !== 0 && hasDef(id) && (def(id).sprite || spriteNameFor(id, this.heldMob))) {
      // pixel sprite extruded into a real 3D voxel model (Minecraft-style),
      // so tools/items in hand read with depth instead of as a flat card.
      const sprite = this.atlas.sprite(spriteNameFor(id, this.heldMob) ?? def(id).sprite!);
      const isBow = !!def(id).bow;
      const isShield = def(id).name === 'shield';
      let mesh: THREE.Mesh;
      if (sprite && isShield) {
        // the shield is held upright at the right edge, its face turned a
        // little toward the centre (Minecraft's off-guard shield pose)
        mesh = new THREE.Mesh(extrudeSpriteGeometry(sprite, 0.36), new THREE.MeshLambertMaterial({ vertexColors: true }));
        this.heldIdleRot.set(0.05, -0.62, 0);
        this.heldRestPos.set(0.03, 0.13, 0.02);
        mesh.rotation.copy(this.heldIdleRot);
        this.heldMesh = mesh;
        this.heldMesh.position.copy(this.heldRestPos);
        this.heldGroup.add(this.heldMesh);
        return;
      }
      if (sprite && !isBow) {
        mesh = new THREE.Mesh(extrudeSpriteGeometry(sprite, 1), this.itemMaterial());
      } else if (sprite) {
        // the bow keeps its idle sprite plus Minecraft's three pulling frames;
        // the draw pose swaps between them as the string comes back
        const own = def(id).sprite!, frames = [own, `${own}_pulling_0`, `${own}_pulling_1`, `${own}_pulling_2`];
        this.bowGeos = frames.map((n) => extrudeSpriteGeometry(this.atlas.sprite(n) ?? sprite, 0.36));
        mesh = new THREE.Mesh(this.bowGeos[0], new THREE.MeshLambertMaterial({ vertexColors: true }));
      } else {
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
      }
      this.heldMesh = this.vanillaItem(mesh);
      if (isBow) { this.heldScale = ITEM_SCALE / 0.36; mesh.scale.setScalar(this.heldScale); }
    } else {
      // bare arm: poking in from the lower right
      const arm = armMesh();
      arm.position.set(0.1, -0.14, 0.12);
      arm.rotation.set(0.62, -0.42, 0.2);
      this.heldMesh = arm;
    }
    this.heldMesh.position.copy(this.heldRestPos);
    this.heldGroup.add(this.heldMesh);
  }

  triggerSwing(): void {
    if (this.swingT > 0.6) this.hand.kick();
    this.swingT = 0;
  }

  /** Seconds since the hand last started a swing. */
  swingAge(): number { return this.swingT >= 1 ? 9 : this.swingT * SWING_TIME; }

  /** Hide the first-person hand rig (used while lying in a bed). */
  setHeldVisible(v: boolean): void {
    this.heldGroup.visible = v;
  }

  /** Bring the hand up from below again. */
  raiseHand(): void { this.raiseT = 0; }

  setBowCharge(charge: number): void {
    this.bowCharge = Math.max(0, Math.min(1, charge));
  }

  /** Raise the held shield into a blocking guard (target 1) or lower it. */
  setBlocking(on: boolean): void {
    this.blockTarget = on ? 1 : 0;
  }

  /** Drive the eating animation: target 1 while chewing, 0 otherwise. */
  setEating(on: boolean): void {
    this.eatTarget = on ? 1 : 0;
  }

  /** Update held-item animation; `moving` drives view bob. */
  updateHeld(dt: number, moving: boolean): void {
    this.hand.update(dt, this.camera);
    if (this.swingT < 1) this.swingT = Math.min(1, this.swingT + dt / SWING_TIME);
    if (this.raiseT < 1) this.raiseT = Math.min(1, this.raiseT + dt / 0.16);
    this.bobT += dt * (moving ? 7 : 2);
    const s = this.swingT;
    // Minecraft's swing: a quick sqrt-eased arc down and across
    const sw = Math.sin(Math.sqrt(s) * Math.PI);
    const sw2 = Math.sin(s * s * Math.PI);
    const bob = moving ? Math.sin(this.bobT) * 0.012 : Math.sin(this.bobT) * 0.004;
    const bobX = moving ? Math.cos(this.bobT * 0.5) * 0.008 : 0;
    // new item raises into view on a hotbar switch (smoothstep ease)
    const rk = this.raiseT;
    const lower = (1 - rk * rk * (3 - 2 * rk)) * 0.4;
    const drawingBow = this.bowCharge > 0.01 && this.heldId !== 0 && hasDef(this.heldId) && !!def(this.heldId).bow;

    if (drawingBow) {
      const pull = this.bowCharge;
      // swap in the matching pulling frame (Minecraft: 0 / 0.65 / 0.9 draw)
      const stage = pull < 0.65 ? 1 : pull < 0.9 ? 2 : 3;
      const mesh = this.heldMesh as THREE.Mesh | null;
      if (mesh && this.bowGeos.length === 4 && stage !== this.bowStage) {
        mesh.geometry = this.bowGeos[stage];
        this.bowStage = stage;
      }
      // bow raised in front, right of the crosshair, face-on with its upper
      // left tipped away so the nocked arrow points in toward the crosshair;
      // a faint tremble builds as the draw is held at full strength
      const shake = pull >= 0.9 ? Math.sin(this.bobT * 9) * 0.004 : 0;
      this.heldGroup.position.set(0.17 + shake, -0.17 + bob * 0.1 - lower * 0.5, -0.56 + pull * 0.03);
      this.heldGroup.rotation.set(0, 0, 0);
      this.heldGroup.scale.setScalar(1);
      if (mesh) {
        mesh.scale.setScalar(0.8 + pull * 0.05);
        mesh.rotation.set(-0.42, -0.52, 0.02);
        mesh.position.set(0, 0, 0);
      }
      return;
    }

    if (this.bowGeos.length && this.heldMesh) {
      const mesh = this.heldMesh as THREE.Mesh;
      if (this.bowStage !== 0) { mesh.geometry = this.bowGeos[0]; this.bowStage = 0; }
      mesh.scale.setScalar(this.heldScale);
      mesh.rotation.copy(this.heldIdleRot);
      mesh.position.copy(this.heldRestPos);
    }

    // eating: lift the food toward the mouth and nudge it with each chew
    this.eatAmt += (this.eatTarget - this.eatAmt) * Math.min(1, dt * 10);
    if (this.eatAmt > 0.01 && this.heldVanilla) {
      // vanilla-style eating: bring the food in to the bottom centre, turned
      // face-on (undoing the display turn so its lit face shows), a little
      // smaller, bobbing with each bite
      this.eatPhase += dt * 22;
      const e = this.eatAmt;
      const bite = Math.abs(Math.cos(this.eatPhase * 0.7)) * 0.06 * e;
      const ap = this.armPos;
      this.rigBegin();
      this.rigT(ap.x + (0.02 - ap.x) * e, ap.y + (-0.36 - ap.y) * e + bite + bob - lower * 1.5, ap.z + (-0.68 - ap.z) * e);
      this.rigR('y', -ITEM_ROT.y / DEG * e);
      this.rigR('x', 12 * e);
      this.rigS(1 - 0.3 * e);
      this.rigEnd();
      return;
    }
    if (this.eatAmt > 0.01) {
      this.eatPhase += dt * 22;
      const e = this.eatAmt;
      const chew = Math.sin(this.eatPhase) * 0.05 * e;            // quick bite jitter
      this.heldGroup.scale.setScalar(1);
      this.heldGroup.position.set(
        0.36 - e * 0.2,
        -0.34 + bob - lower + e * 0.1 + chew,                     // rise toward the face
        -0.6 + e * 0.08,                                          // a touch closer
      );
      this.heldGroup.rotation.set(
        -0.1 - e * 0.35 + chew * 1.6,                             // tilt food toward mouth
        0.1 + e * 0.3,
        0.05,
      );
      if (this.heldMesh) this.heldMesh.rotation.copy(this.heldIdleRot);
      return;
    }

    // shield guard: swing the shield in toward the centre, face-on to the view
    this.blockAmt += (this.blockTarget - this.blockAmt) * Math.min(1, dt * 14);
    if (this.blockAmt > 0.01) {
      const b = this.blockAmt;
      this.heldGroup.scale.setScalar(1);
      this.heldGroup.position.set(0.42 - b * 0.4, -0.36 + bob - lower - b * 0.04, -0.62 - b * 0.3);
      this.heldGroup.rotation.set(0, 0.25 + b * 0.15, 0);
      if (this.heldMesh) {
        const k = 1 - b;
        this.heldMesh.rotation.set(this.heldIdleRot.x * k, this.heldIdleRot.y * k + b * 0.2, this.heldIdleRot.z * k);
      }
      return;
    }

    if (this.heldVanilla) {
      // vanilla renderArmWithItem: swing offset, arm position, then the
      // attack arc (a 45 degree yaw in, roll + an 80 degree chop, yaw back)
      const sq = Math.sqrt(s);
      this.rigBegin();
      this.rigT(-0.4 * Math.sin(sq * Math.PI) + bobX, 0.2 * Math.sin(sq * Math.PI * 2) + bob, -0.2 * Math.sin(s * Math.PI));
      this.rigT(this.armPos.x, this.armPos.y - lower * 1.5, this.armPos.z);
      this.rigR('y', 45 - 20 * Math.sin(s * s * Math.PI));
      this.rigR('z', -20 * sw);
      this.rigR('x', -80 * sw);
      this.rigR('y', -45);
      this.rigEnd();
      return;
    }
    // rest pose: lower-right of the view, like Minecraft's right hand
    this.heldGroup.scale.setScalar(1);
    this.heldGroup.position.set(
      0.45 - sw * 0.22 + bobX,
      -0.4 + bob + sw2 * 0.06 - sw * 0.1 - lower,
      -0.62 - sw * 0.08,
    );
    this.heldGroup.rotation.set(
      -sw * 0.95 + bob * 2,
      sw2 * 0.35,
      sw * 0.3,
    );
    if (this.heldIsOrb && this.heldMesh && this.orbRig) this.animateHeldOrb(dt);
  }

  /** Play the held orb's wind-up -> throw -> follow-through (the thrown orb
   *  leaves the hand at ORB_RELEASE, matching EntityManager's launch delay). */
  triggerOrbThrow(): void {
    this.orbThrowT = 0;
  }

  /** Held orb: floats and sways in the palm with a breathing button glow; on a
   *  throw it cocks back (spinning up), snaps forward and vanishes from the
   *  hand, then the next orb rises back into the palm. */
  private animateHeldOrb(dt: number): void {
    const rig = this.orbRig!, mesh = this.heldMesh!;
    this.orbT += dt;
    if (this.orbThrowT < 1) this.orbThrowT = Math.min(1, this.orbThrowT + dt / ORB_THROW_TIME);
    const u = this.orbThrowT;
    const ease = (k: number): number => k * k * (3 - 2 * k);
    // idle: lifted + pulled in so the whole ball shows, floating and swaying
    let px = -0.1, py = 0.18 + Math.sin(this.orbT * 1.7) * 0.01, pz = 0.02;
    let rx = 0.2 + Math.sin(this.orbT * 1.1) * 0.05, rz = Math.sin(this.orbT * 0.8) * 0.06;
    let scale = 1, spinRate = 0, flare = 0;
    if (u < ORB_WIND) {
      // wind-up: draw back, up and out to the right, tipping back, spinning up
      const k = ease(u / ORB_WIND);
      px += 0.07 * k; py += 0.08 * k; pz += 0.12 * k; rx -= 0.8 * k; rz -= 0.3 * k;
      spinRate = 16 * k; flare = k;
    } else if (u < ORB_RELEASE + 0.1) {
      // the throw: whip forward and down toward the crosshair; the orb leaves
      const j = (u - ORB_WIND) / (ORB_RELEASE + 0.1 - ORB_WIND);
      const k = ease(Math.min(1, j * 1.4));
      px += 0.07 - 0.2 * k; py += 0.08 - 0.13 * k; pz += 0.12 - 0.5 * k; rx += -0.8 + 1.6 * k; rz += -0.3 + 0.3 * k;
      spinRate = 16; flare = 1 - k;
      if (u >= ORB_RELEASE) scale = 0;
    } else if (u < 1) {
      // follow-through: the empty hand settles, then the next orb rises in
      const f = (u - ORB_RELEASE - 0.1) / (1 - ORB_RELEASE - 0.1);
      const back = 1 - ease(Math.min(1, f * 1.6));
      px -= 0.13 * back; py -= 0.05 * back; pz -= 0.38 * back; rx += 0.8 * back;
      scale = f < 0.4 ? 0 : ease((f - 0.4) / 0.6);
      py -= (1 - scale) * 0.12;
    }
    const full = this.heldId === I.MOB_CATCHER_FILLED;
    if (spinRate > 0) this.orbSpin += dt * spinRate;
    else if (!full) this.orbSpin += dt * 0.9;       // an empty orb turns lazily
    else {
      // a full one turns back so its captive faces you
      this.orbSpin = Math.atan2(Math.sin(this.orbSpin), Math.cos(this.orbSpin));
      this.orbSpin *= 1 - Math.min(1, dt * 3);
    }
    rig.spin.rotation.y = full && spinRate === 0 ? this.orbSpin + Math.sin(this.orbT * 0.7) * 0.5 : this.orbSpin;
    mesh.position.set(px, py, pz);
    mesh.rotation.set(rx, 0, rz);
    mesh.scale.setScalar(Math.max(0.001, scale));
    // the button breathes (quicker when something is inside) and flares on a wind-up
    const pulse = 0.5 + 0.5 * Math.sin(this.orbT * (full ? 4.2 : 2.2));
    (rig.halo.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.35 + pulse * 0.4 + flare * 0.5);
    rig.halo.scale.setScalar(rig.R * (1 + pulse * 0.25 + flare * 0.8));
  }

  /** Lambert (or a little Phong sheen for metal tools) with vertex colours. */
  private itemMaterial(): THREE.Material {
    const name = this.heldId !== 0 && hasDef(this.heldId) ? def(this.heldId).name : '';
    // golden apples/carrots are food, not metal
    const isMetallic = !(hasDef(this.heldId) && def(this.heldId).food) &&
      (name.includes('iron') || name.includes('gold') || name.includes('diamond') || name.includes('netherite'));
    // Lambert/Phong with vertex colors: lit by the overlay lights (a metallic
    // PBR material rendered black here — there is no environment to reflect)
    return isMetallic
      ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x4a4a4a })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
  }

  /** Pose a 1-unit flat item with vanilla's first-person display transform. */
  private vanillaItem(mesh: THREE.Mesh): THREE.Mesh {
    this.heldVanilla = true;
    this.heldRestPos.copy(ITEM_POS);
    this.heldIdleRot.copy(ITEM_ROT);
    this.heldScale = ITEM_SCALE;
    mesh.rotation.copy(ITEM_ROT);
    mesh.scale.setScalar(ITEM_SCALE);
    return mesh;
  }

  /** Pose a 1-unit block model with vanilla's block display transform. */
  private vanillaBlock(mesh: THREE.Mesh): THREE.Mesh {
    this.heldVanilla = true;
    this.heldRestPos.set(0, 0.12, 0); // sit clear of the bottom of the view
    this.heldIdleRot.copy(BLOCK_ROT);
    this.heldScale = BLOCK_SCALE;
    mesh.rotation.copy(BLOCK_ROT);
    mesh.scale.setScalar(BLOCK_SCALE);
    return mesh;
  }

  // PoseStack-style composition for the hand rig: ops multiply on the right,
  // exactly like ItemInHandRenderer's translate/mulPose sequence.
  private rigBegin(): void { this.rigM.identity(); }
  private rigT(x: number, y: number, z: number): void { this.rigM.multiply(this.rigOp.makeTranslation(x, y, z)); }
  private rigR(axis: 'x' | 'y' | 'z', deg: number): void {
    const a = deg * DEG;
    this.rigM.multiply(axis === 'x' ? this.rigOp.makeRotationX(a) : axis === 'y' ? this.rigOp.makeRotationY(a) : this.rigOp.makeRotationZ(a));
  }
  private rigS(k: number): void { this.rigM.multiply(this.rigOp.makeScale(k, k, k)); }
  private rigEnd(): void {
    this.rigM.decompose(this.heldGroup.position, this.heldGroup.quaternion, this.heldGroup.scale);
    if (this.heldMesh) {
      this.heldMesh.position.copy(this.heldRestPos);
      this.heldMesh.rotation.copy(this.heldIdleRot);
    }
  }

  /** A held capture orb (see CatcherOrb): a filled one carries a little
   *  figurine of its captive standing under the glass, lit in its colour. */
  private buildCatcherOrb(mob?: string): THREE.Group {
    // the held rig sits ~0.6 from the eye: 0.24 across reads as a ball in the
    // palm without blocking the view
    const R = 0.12;
    let fig: THREE.Object3D | undefined;
    if (mob) {
      this.orbModels ??= new MobModels();
      try {
        fig = fitFigurine(this.orbModels.build(mob as MobKind).mesh, R);
      } catch {
        fig = undefined; // unknown kind: an empty-looking but lit orb
      }
    }
    const skin = orbSkin(this.heldId);
    const rig = buildOrbRig(R, mob ? (ORB_GLOW[mob] ?? ORB_IDLE_GLOW) : skin.glow, fig, skin);
    if (mob) {
      // the captive's colour glows up from the floor of the orb
      const c = new THREE.Color(ORB_GLOW[mob] ?? ORB_IDLE_GLOW);
      rig.floor.color.copy(c).multiplyScalar(0.35);
      // (tinted emissive rather than a point light: adding a light would
      // recompile every overlay shader mid-game)
      fig?.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
        if (m && 'emissive' in m) m.emissive.copy(c).multiplyScalar(0.12);
      });
    }
    this.orbRig = rig;
    return rig.root;
  }

  // --- frame ----------------------------------------------------------------

  /** how far you see in lava (the old bone whale carries you with open eyes) */
  lavaSight = 3;

  /** Draw the frame. `medium` is where the eye is: under water, in lava, or
   *  in air (a boolean `true` still means water, for older callers). */
  /** A program is thrown away when the last thing drawn with it goes, and has to be built
   *  again (a long frame) for the next of its kind: here they stay. */
  private keepPrograms(): void {
    for (const p of (this.three.info.programs ?? []) as unknown as { usedTimes: number; stays?: boolean }[]) if (!p.stays) { p.stays = true; p.usedTimes++; }
  }

  render(medium: boolean | 'water' | 'lava' | 'air'): void {
    const e = this.env;
    if (this.minAmbient > 0) { // Night Vision: lift the dark floor (updateEnvironment resets it each frame)
      const a = e.uAmbient.value, k = this.minAmbient;
      a.setRGB(Math.max(a.r, k), Math.max(a.g, k), Math.max(a.b, k * 1.04));
    }
    const m = medium === true ? 'water' : medium === false ? 'air' : medium;
    let near = this.viewNearOverride >= 0 ? this.viewNearOverride : this.viewNear;
    let far = this.viewFarOverride >= 0 ? this.viewFarOverride : this.viewFar;
    const flat = e.uSkyP.value.y, haze = e.uFogP.value.w, mist = e.uMist.value.x, cave = e.uMist.value.w;
    const mid = this.tmpC2.copy(e.uFlatCol.value), top = this.tmpC3.copy(e.uFlatTop.value), low = this.tmpC4.copy(e.uFlatLow.value);
    if (m === 'water') {
      // blue-green light from above, deep blue below; darker the deeper you are
      const a = this.air, s = e.uSkyLight.value, l = Math.min(1, (s.r + s.g + s.b) / 2.6) * Math.exp(-Math.min(a.depth, 30) * 0.045) + 0.02;
      e.uSkyP.value.y = 1;
      e.uFlatCol.value.setRGB(0.012, 0.13, 0.27).lerp(WARM_SEA, a.warmWater * 0.6).lerp(MURKY_SEA, a.murk).multiplyScalar(l);
      e.uFlatTop.value.setRGB(0.06, 0.36, 0.5).lerp(WARM_SEA, a.warmWater * 0.5).lerp(MURKY_SEA, a.murk * 0.8).multiplyScalar(l * 1.15);
      e.uFlatLow.value.setRGB(0.003, 0.035, 0.11).lerp(MURKY_SEA, a.murk * 0.7).multiplyScalar(l);
      e.uTintMul.value.setRGB(0.55, 0.85, 1.0).lerp(this.tmpC.setRGB(0.8, 0.9, 0.7), a.murk);
      e.uUnder.value = 1;
      e.uMist.value.x = 0; e.uMist.value.w = 0;
      near = 2; far = Math.min(this.viewFar, 46 - 24 * a.murk);
      e.uFogP.value.w = 0.55;
    } else if (m === 'lava') {
      e.uSkyP.value.y = 1;
      for (const u of [e.uFlatCol, e.uFlatTop, e.uFlatLow]) u.value.copy(LAVA_FOG).multiplyScalar(this.lavaSight > 3 ? 0.5 : 1);
      e.uTintMul.value.setRGB(1.0, 0.55, 0.3);
      e.uMist.value.x = 0; e.uMist.value.w = 0;
      near = 0; far = this.lavaSight;
    }
    const fp = e.uFogP.value;
    fp.x = near; fp.y = far; fp.z = m === 'air' ? 0.4 : 1;
    this.fog.near = near;
    this.fog.far = far;
    if (m !== 'air') this.fog.color.copy(e.uFlatCol.value);
    // sky objects can't be seen from inside a liquid
    const skyObjs = this.sky.objs;
    let hidden = 0;
    if (m !== 'air') {
      for (let i = 0; i < skyObjs.length; i++) if (skyObjs[i].visible) { skyObjs[i].visible = false; hidden |= 1 << i; }
    }
    const gl = this.three;
    gl.info.reset();
    this.shadows.update(this.camera.position, this.creatures, m !== 'lava' && flat === 0);
    const target = this.postOn ? this.post!.begin() : null;
    // (from the air nobody sees the water's far side; a phone needn't draw it)
    this.waterBackMat.visible = !this.phone || m === 'water';
    this.culler.apply(this.camera);
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(this.scene, this.camera);
    if (m !== 'air') {
      e.uSkyP.value.y = flat; fp.w = haze; e.uMist.value.x = mist; e.uMist.value.w = cave;
      e.uFlatCol.value.copy(mid); e.uFlatTop.value.copy(top); e.uFlatLow.value.copy(low);
      e.uTintMul.value.setRGB(1, 1, 1);
      e.uUnder.value = 0;
      for (let i = 0; i < skyObjs.length; i++) if (hidden & (1 << i)) skyObjs[i].visible = true;
    }
    gl.clearDepth();
    gl.render(this.overlayScene, this.overlayCamera);
    if (target) this.post!.finish();
    this.keepPrograms();
  }
  private tmpC3 = new THREE.Color();
  private tmpC4 = new THREE.Color();

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.dropChunks();
    this.shadows.dispose();
    this.sky.dispose();
    this.post?.dispose();
    this.three.dispose();
    this.canvas.remove();
  }
}

/** Per-mesh fade value -> shared material uniform (re-uploaded only on change),
 *  and the band of the chunk this camera sees. */
function chunkBeforeRender(this: THREE.Mesh, _r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera,
  geometry: THREE.BufferGeometry, material: THREE.Material): void {
  const mat = material as THREE.ShaderMaterial;
  const f = this.userData.fade as number;
  // (kept per material: they share their uniforms)
  if (mat.userData.fade !== f) { mat.userData.fade = f; mat.uniformsNeedUpdate = true; }
  if (mat.uniforms.uFade) mat.uniforms.uFade.value = f;
  const r = this.userData.range as SectionRange;
  if ((this.userData.culler as ChunkCuller).camera !== camera) { wholePart(this, geometry); return; }
  geometry.drawRange.start = r.from;
  geometry.drawRange.count = r.count;
}
function chunkBeforeShadow(this: THREE.Mesh, _r: THREE.WebGLRenderer, _o: THREE.Object3D, _c: THREE.Camera, _l: THREE.Camera,
  geometry: THREE.BufferGeometry): void {
  wholePart(this, geometry);
}
/** All sections of this mesh's share of the geometry. */
function wholePart(m: THREE.Mesh, geometry: THREE.BufferGeometry): void {
  const { starts } = m.userData.range as SectionRange;
  const a = starts ? starts[0] : 0, b = starts ? starts[starts.length - 1] : Infinity;
  geometry.drawRange.start = Math.min(a, b);
  geometry.drawRange.count = Math.abs(b - a);
}
