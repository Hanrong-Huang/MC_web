// Sun and moon shadows. Two depth maps, both looking along the key light:
//  - the terrain map covers a wide circle round the camera and only changes when
//    it has to (the camera walked a few blocks, the sun moved a notch, a chunk
//    was remeshed). It is drawn into a spare map a few chunks per frame and
//    swapped in when complete, so no single frame pays for it;
//  - the creature map covers a small circle and is redrawn every other frame.
// The projection is snapped to whole texels, so edges stand still while the
// camera moves.

import * as THREE from 'three';
import { ALPHA_TEST } from '../Textures';
import { CY, chunkKey, type Chunk } from '../Chunk';
import { OPAQUE_LUT } from '../Blocks';
import { ENV, bindShared } from './Env';

/** a chunk's opaque part and its part with holes, as far as it has them */
interface Caster { key: string; meshes: THREE.Mesh[]; cx: number; cz: number; y0: number; y1: number; floor: number; /** the lowest section worth drawing */ low: number }

/** chunks drawn into the spare map per frame */
const PER_FRAME = 14;
/** the light turns in notches of this many radians */
const SUN_STEP = 0.22 * Math.PI / 180;
/** distance the camera may stray from the map's centre before it is redrawn */
const STRAY = 5;
const DEPTH = 190;

/** ... and on a phone: a smaller, nearer map, refreshed a little at a time (16 bits
 *  over this depth still tell three millimetres apart) */
const PHONE = { perFrame: 4, sunStep: 0.6 * Math.PI / 180, stray: 7 };

const SIDE_X = [1, -1, 0, 0], SIDE_Z = [0, 0, 1, -1];

/** The lowest of a chunk's ground that the sky can see, looking through leaves,
 *  plants, glass and water. Every other column will do: the cut is made at whole
 *  sections of sixteen. */
export function groundOf(c: Chunk): number {
  let low = CY;
  for (let z = 0; z < 16; z += 2) {
    for (let x = 0; x < 16; x += 2) {
      const col = x | (z << 4);
      let y = Math.min(c.heightmap[z * 16 + x], CY) - 1;
      while (y > 0 && !OPAQUE_LUT[c.data[col | (y << 8)]]) y--;
      if (y < low) low = y;
    }
  }
  return low;
}

function makeMap(size: number, phone: boolean): THREE.WebGLRenderTarget {
  const depth = new THREE.DepthTexture(size, size, phone ? THREE.UnsignedShortType : THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: depth, generateMipmaps: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
}

export class SunShadow {
  level: 0 | 1 | 2 = 0;
  private maps: THREE.WebGLRenderTarget[] = []; // [shown, spare]
  private ent: THREE.WebGLRenderTarget | null = null;
  private terrain = new THREE.Scene();
  private casters = new Map<string, Caster>();
  private creatures = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private entCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private entMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  /** opaque blocks: depth alone, nothing to look up or discard */
  private chunkMat: THREE.ShaderMaterial;
  /** leaves, plants, glass: light falls through their holes */
  private cutMat: THREE.ShaderMaterial;
  private phone = false;
  private radius = 64;
  private entRadius = 24;
  /** build in progress: casters still to draw */
  private queue: Caster[] = [];
  private building = false;
  /** the spare map still holds an older picture */
  private unwiped = false;
  /** chunks taken away while they waited in the queue: meshed again they take
   *  their place there, or the map would come out with a hole in its shadows */
  private gap = new Set<string>();
  private stale = true;
  private nextDir = new THREE.Vector3();
  private shownDir = new THREE.Vector3(0, 0, 0);
  private center = new THREE.Vector3(1e9, 0, 0);
  private nextCenter = new THREE.Vector3();
  private frame = 0;
  private changedT = 0;
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private z = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private entCount = -1;
  /** frames the last terrain redraw took, draw calls of the last frame (debug) */
  lastDraws = 0;

  constructor(private gl: THREE.WebGLRenderer, atlas: THREE.Texture) {
    this.terrain.matrixWorldAutoUpdate = false;
    this.creatures.matrixAutoUpdate = false;
    this.creatures.overrideMaterial = this.entMat;
    this.chunkMat = new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0)); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
      colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3,
    });
    this.cutMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0)); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vU; void main() { if (texture2D(map, vU).a < ' + ALPHA_TEST + ') discard; gl_FragColor = vec4(1.0); }',
      colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3,
    });
    this.entMat.polygonOffset = true;
    this.entMat.polygonOffsetFactor = 1.5;
    this.entMat.polygonOffsetUnits = 4;
  }

  /** 0 off, 1 low, 2 high. Returns true when shaders have to be rebuilt. */
  setLevel(l: 0 | 1 | 2, phone = false): boolean {
    if (l === this.level) return false;
    this.level = l;
    this.phone = phone;
    this.freeMaps();
    if (l > 0) {
      const size = l === 2 ? (phone ? 1536 : 2048) : 1024, es = l === 2 && !phone ? 1024 : 512;
      this.radius = phone ? (l === 2 ? 48 : 36) : l === 2 ? 64 : 48;
      this.entRadius = phone ? 14 : l === 2 ? 24 : 20;
      this.maps = [makeMap(size, phone), makeMap(size, phone)];
      this.ent = makeMap(es, phone);
      ENV.uShT.value.set(1 / size, 1 / es, 0, 0);
      bindShared(ENV.uShEnt, this.ent.depthTexture!);
    }
    this.stale = true;
    this.building = false;
    this.shownDir.set(0, 0, 0);
    ENV.uShP.value.set(0, this.radius, this.entRadius, l === 2 ? 0.07 : 0.11);
    return true;
  }

  private freeMaps(): void {
    for (const t of this.maps) { t.depthTexture?.dispose(); t.dispose(); }
    this.maps = [];
    if (this.ent) { this.ent.depthTexture?.dispose(); this.ent.dispose(); this.ent = null; }
  }

  // --- casters ---------------------------------------------------------------------

  /** Height of a chunk's lowest ground under the open sky (see `groundOf`).
   *  Sunlight comes in no lower than that and its neighbours', so the caves
   *  below throw no shadow and needn't be drawn. */
  ground: (cx: number, cz: number) => number = () => 0;

  /** A chunk's solid geometry appeared or was rebuilt. */
  setChunk(key: string, cx: number, cz: number, geo: THREE.BufferGeometry): void {
    this.dropChunk(key);
    const holes = geo.userData.starts[0] as number, end = geo.userData.cutStarts[0] as number;
    const meshes: THREE.Mesh[] = [];
    for (const [mat, from, to] of [[this.chunkMat, 0, holes], [this.cutMat, holes, end]] as const) {
      if (to <= from) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx * 16, 0, cz * 16);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.matrixWorld.copy(mesh.matrix);
      mesh.frustumCulled = false;
      mesh.visible = false;
      // (the eye's pass draws only the bands it can see of this same geometry)
      // (indices run from the top down)
      const starts = (mat === this.chunkMat ? geo.userData.starts : geo.userData.cutStarts) as Uint32Array;
      mesh.onBeforeRender = (_r, _s, _c, g) => { g.drawRange.start = from; g.drawRange.count = Math.max(0, starts[this.casters.get(key)?.low ?? 0] - from); };
      this.terrain.add(mesh);
      meshes.push(mesh);
    }
    const b = geo.boundingBox!;
    const c: Caster = { key, meshes, cx, cz, y0: b.min.y, y1: b.max.y, floor: this.ground(cx, cz), low: 0 };
    this.casters.set(key, c);
    if (this.building && this.gap.delete(key)) { this.lowOf(c); this.queue.push(c); }
    this.touched(cx, cz);
  }

  dropChunk(key: string): void {
    const c = this.casters.get(key);
    if (!c) return;
    for (const m of c.meshes) this.terrain.remove(m);
    this.casters.delete(key);
    const i = this.queue.indexOf(c);
    if (i >= 0) { this.queue.splice(i, 1); this.gap.add(key); }
    this.touched(c.cx, c.cz);
  }

  /** The tiles changed: anything may have holes until it is meshed again. */
  distrustTiles(): void {
    for (const c of this.casters.values()) for (const m of c.meshes) m.material = this.cutMat;
    this.stale = true;
  }

  private touched(cx: number, cz: number): void {
    if (Math.abs(cx * 16 + 8 - this.center.x) < this.radius + 12 && Math.abs(cz * 16 + 8 - this.center.z) < this.radius + 12) this.stale = true;
  }

  // --- per frame ----------------------------------------------------------------------

  /** Aim `cam` along `dir` at `at`, with its frame snapped to whole texels, and
   *  write the world -> shadow-map matrix. */
  private aim(cam: THREE.OrthographicCamera, dir: THREE.Vector3, at: THREE.Vector3, r: number, texel: number): void {
    this.z.copy(dir);
    // texel rows run along the sun's path, so its slow turn slides edges evenly
    this.x.set(0, 0, 1).cross(this.z);
    if (this.x.lengthSq() < 1e-4) this.x.set(1, 0, 0);
    this.x.normalize();
    this.y.crossVectors(this.z, this.x);
    const px = Math.round(at.dot(this.x) / texel) * texel, py = Math.round(at.dot(this.y) / texel) * texel;
    const pz = at.dot(this.z);
    cam.position.set(0, 0, 0).addScaledVector(this.x, px).addScaledVector(this.y, py).addScaledVector(this.z, pz + DEPTH / 2);
    this.m.makeBasis(this.x, this.y, this.z);
    cam.quaternion.setFromRotationMatrix(this.m);
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = 0; cam.far = DEPTH;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  private matrixOf(cam: THREE.OrthographicCamera, out: THREE.Matrix4): void {
    out.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }

  /** Bring the maps up to date. `creatures` are the roots of everything that
   *  moves near the camera; only their Lambert meshes throw shadows. */
  update(eye: THREE.Vector3, creatures: readonly THREE.Object3D[], on: boolean): void {
    if (this.level === 0) return;
    this.lastDraws = 0;
    const p = ENV.uShP.value, dir = ENV.uKeyDir.value, key = ENV.uKeyCol.value;
    const bright = Math.max(key.r, key.g, key.b);
    if (!on || bright < 0.01 || dir.y < 0.04) { p.x = 0; this.shownDir.set(0, 0, 0); this.building = false; return; }
    const gl = this.gl, target = gl.getRenderTarget(), auto = gl.autoClear;
    gl.autoClear = false;
    this.frame++;
    const now = performance.now();

    // --- terrain: start a redraw?
    const first = this.shownDir.lengthSq() === 0;
    if (!this.building) {
      const far = Math.max(Math.abs(eye.x - this.center.x), Math.abs(eye.z - this.center.z), Math.abs(eye.y - this.center.y) * 0.5) > (this.phone ? PHONE.stray : STRAY);
      const turned = this.shownDir.angleTo(dir) > (this.phone ? PHONE.sunStep : SUN_STEP);
      if (first || far || turned || (this.stale && now > this.changedT)) this.begin(eye, dir);
    }
    if (this.building) {
      const spare = this.maps[1];
      gl.setRenderTarget(spare);
      if (this.unwiped) { gl.clear(true, true, false); this.unwiped = false; }
      const n = first ? this.queue.length : Math.min(this.queue.length, this.phone ? PHONE.perFrame : PER_FRAME);
      const batch = this.queue.splice(0, n);
      for (const c of batch) for (const m of c.meshes) { m.visible = true; this.lastDraws++; }
      if (batch.length) { gl.render(this.terrain, this.cam); this.forget(); }
      for (const c of batch) for (const m of c.meshes) m.visible = false;
      if (!this.queue.length) this.finish();
    }

    // --- creatures
    if (creatures.length || this.entCount !== 0) {
      if ((this.frame & 1) === 0 || first || this.entCount < 0) {
        this.aim(this.entCam, this.shownDir.lengthSq() ? this.shownDir : dir, eye, this.entRadius, (this.entRadius * 2) * ENV.uShT.value.y);
        this.matrixOf(this.entCam, ENV.uShEntMat.value);
        gl.setRenderTarget(this.ent);
        gl.clear(true, true, false);
        this.entCam.layers.set(1);
        this.creatures.children = creatures as THREE.Object3D[];
        const c0 = gl.info.render.calls;
        gl.render(this.creatures, this.entCam);
        this.forget();
        this.lastDraws += gl.info.render.calls - c0;
        this.creatures.children = [];
        this.entCount = creatures.length;
      }
    }
    gl.autoClear = auto;
    gl.setRenderTarget(target);
    // the light is weak near the horizon: let its shadows go with it
    p.x = Math.min(1, (dir.y - 0.04) / 0.1);
  }

  /** Only the depths matter: a tiled GPU needn't write the colours out. */
  private forget(): void {
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
  }

  /** The lowest band of a chunk the sun can reach, or reach past. */
  private lowOf(c: Caster): void {
    let low = c.floor;
    for (let i = 0; i < 4; i++) low = Math.min(low, this.casters.get(chunkKey(c.cx + SIDE_X[i], c.cz + SIDE_Z[i]))?.floor ?? low);
    c.low = Math.max(0, low - 1) >> 4;
  }

  private begin(eye: THREE.Vector3, dir: THREE.Vector3): void {
    this.building = this.unwiped = true;
    this.gap.clear();
    this.stale = false;
    this.changedT = performance.now() + 120; // edits in a row share one redraw
    this.nextDir.copy(dir);
    this.nextCenter.copy(eye);
    this.aim(this.cam, this.nextDir, eye, this.radius, (this.radius * 2) * ENV.uShT.value.x);
    // chunks whose box touches the map's square
    this.queue.length = 0;
    const o = this.cam.position, r = this.radius;
    const hx = (Math.abs(this.x.x) + Math.abs(this.x.z)) * 8, hy = (Math.abs(this.y.x) + Math.abs(this.y.z)) * 8;
    for (const c of this.casters.values()) {
      const x = c.cx * 16 + 8 - o.x, z = c.cz * 16 + 8 - o.z, y = (c.y0 + c.y1) / 2 - o.y, h = (c.y1 - c.y0) / 2;
      if (Math.abs(x * this.x.x + y * this.x.y + z * this.x.z) > r + hx + h * Math.abs(this.x.y)) continue;
      if (Math.abs(x * this.y.x + y * this.y.y + z * this.y.z) > r + hy + h * Math.abs(this.y.y)) continue;
      this.lowOf(c);
      this.queue.push(c);
    }
  }

  private finish(): void {
    this.building = false;
    this.maps.reverse();
    this.center.copy(this.nextCenter);
    this.shownDir.copy(this.nextDir);
    this.matrixOf(this.cam, ENV.uShMat.value);
    bindShared(ENV.uShMap, this.maps[0].depthTexture!);
  }

  /** The GPU forgot everything (context restored). */
  reset(): void { this.shownDir.set(0, 0, 0); this.building = false; this.stale = true; this.entCount = -1; }

  /** Compile the depth shaders ahead of time. */
  warm(objs: THREE.Object3D[]): void {
    if (this.level === 0) return;
    const gl = this.gl;
    gl.setRenderTarget(this.ent);
    this.creatures.children = objs;
    for (const o of objs) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.layers.enable(1); });
    this.entCam.layers.set(1);
    gl.compile(this.creatures, this.entCam);
    this.creatures.children = [];
    const g = new THREE.BoxGeometry(), t = [new THREE.Mesh(g, this.chunkMat), new THREE.Mesh(g, this.cutMat)];
    this.terrain.add(...t);
    gl.compile(this.terrain, this.cam);
    this.terrain.remove(...t);
    g.dispose();
    gl.setRenderTarget(null);
  }

  dispose(): void {
    this.freeMaps();
    this.chunkMat.dispose();
    this.cutMat.dispose();
    this.entMat.dispose();
    this.casters.clear();
    this.queue.length = 0;
  }
}
