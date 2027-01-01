// Weather: a rain/snow particle field that follows the camera, a state machine
// (clear -> overcast -> rain -> thunder -> clear), and lightning strikes that
// flash the sky, ignite exposed TNT, and damage surface mobs/players.
// Snow falls in cold biomes, rain elsewhere; both are pure cosmetics except
// thunder, which interacts with the world via a strike callback.

import * as THREE from 'three';
import { World } from './World';
import { B, WET_LUT } from './Blocks';
import { ENV } from './gfx/Env';

export type WeatherKind = 'clear' | 'rain' | 'thunder';

export interface WeatherHooks {
  /** called when a lightning bolt strikes the given world position */
  onStrike: (x: number, y: number, z: number) => void;
  /** biome check: true = cold (snow), false = temperate (rain) */
  isColdAt: (x: number, z: number) => boolean;
}

const SPAN = 70;

/** Ground height (top of the highest light-blocking block) for columns
 *  around the camera, refreshed as the camera moves, so drops stop at roofs,
 *  tree canopies and overhangs instead of falling through them indoors. */
class RoofGrid {
  private h = new Int16Array(SPAN * SPAN);
  ox = 1e9;
  oz = 1e9;
  /** the same heights for the vertex shader */
  readonly tex = new THREE.DataTexture(new Float32Array(SPAN * SPAN), SPAN, SPAN, THREE.RedFormat, THREE.FloatType);
  private age = 99;

  refresh(world: World, cx: number, cz: number, dt: number): void {
    this.age += dt;
    const nx = Math.floor(cx) - SPAN / 2, nz = Math.floor(cz) - SPAN / 2;
    if (this.age < 1 && Math.abs(nx - this.ox) < 4 && Math.abs(nz - this.oz) < 4) return;
    this.age = 0; this.ox = nx; this.oz = nz;
    for (let z = 0; z < SPAN; z++) {
      for (let x = 0; x < SPAN; x++) {
        const wx = nx + x, wz = nz + z;
        const c = world.getChunk(Math.floor(wx / 16), Math.floor(wz / 16));
        this.h[z * SPAN + x] = c && c.ready ? c.heightmap[(wz & 15) * 16 + (wx & 15)] : -999;
      }
    }
    (this.tex.image.data as Float32Array).set(this.h);
    this.tex.needsUpdate = true;
  }
}

const FALL_VERT = /* glsl */ `
attribute vec4 iSeed; // where in the box, and how fast
uniform float uTime;
uniform vec4 uBox;    // centre x, camera y, centre z, box size
uniform vec4 uKind;   // fall speed, streak length (0 = flake), width, share shown
uniform vec4 uRoof;   // roof map origin x, z, size
uniform highp sampler2D uRoofMap;
varying vec2 vC;
varying float vA;
void main() {
  float s = uBox.w, snow = step(uKind.y, 0.0);
  // drops live at fixed spots of a repeating box, so the camera moves through
  // the rain instead of carrying it along
  float v = uKind.x * (0.8 + iSeed.w * 0.4), H = 30.0;
  vec3 p = vec3(iSeed.x * s, iSeed.y * H - uTime * v, iSeed.z * s);
  p.xz += snow * vec2(sin(uTime * 0.9 + iSeed.w * 40.0), cos(uTime * 0.7 + iSeed.x * 40.0)) * 0.7 + (1.0 - snow) * vec2(0.07, 0.03) * -p.y;
  p.xz = mod(p.xz - uBox.xz + s * 0.5, s) - s * 0.5 + uBox.xz;
  p.y = mod(p.y - uBox.y + 8.0, H) - 8.0 + uBox.y;
  vC = position.xy * 2.0;
  // nothing falls below a roof, a canopy or the ground
  vec2 q = (floor(p.xz) - uRoof.xy + 0.5) / uRoof.z;
  float roof = textureLod(uRoofMap, q, 0.0).r;
  float d = distance(p, cameraPosition);
  vA = step(iSeed.x * 0.37 + iSeed.z * 0.63, uKind.w) * step(roof, p.y) * smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(s * 0.32, s * 0.5, length(p.xz - uBox.xz)));
  vec3 wp;
  if (snow > 0.5) {
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = p + (r * position.x + u * position.y) * uKind.z * (0.6 + iSeed.w * 0.8);
  } else {
    vec3 dir = normalize(vec3(0.07, 1.0, 0.03));
    wp = p + dir * (position.y + 0.5) * uKind.y * (0.7 + 0.6 * iSeed.w) + normalize(cross(dir, cameraPosition - p)) * position.x * uKind.z * (1.0 + d * 0.06);
  }
  gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const FALL_FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec4 uKind;
varying vec2 vC;
varying float vA;
void main() {
  float a = uKind.y > 0.0 ? (1.0 - abs(vC.x)) * (0.5 - 0.5 * vC.y) * 0.62 : smoothstep(1.0, 0.35, length(vC)) * 0.92;
  gl_FragColor = vec4(uCol, a * vA);
  #include <colorspace_fragment>
}
`;

/** Everything that falls: one instanced draw, moved entirely on the GPU. */
class DropField {
  readonly points: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private mat: THREE.ShaderMaterial;

  constructor(n: number, roof: THREE.Texture, speed: number, streak: number, width: number, private size: number) {
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uBox: { value: new THREE.Vector4(0, 0, 0, size) }, uKind: { value: new THREE.Vector4(speed, streak, width, 0) },
        uRoof: { value: new THREE.Vector4(0, 0, SPAN, 0) }, uRoofMap: { value: roof }, uCol: { value: new THREE.Color(1, 1, 1) },
      },
      vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.points = new THREE.Mesh(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  /** `k` 0..1 = how much of it falls; colour comes from the sky's light. */
  update(t: number, x: number, y: number, z: number, k: number, roof: RoofGrid, light: THREE.Color, white: number): void {
    const u = this.mat.uniforms;
    u.uTime.value = t;
    (u.uBox.value as THREE.Vector4).set(x, y, z, this.size);
    (u.uKind.value as THREE.Vector4).w = k;
    (u.uRoof.value as THREE.Vector4).set(roof.ox, roof.oz, SPAN, 0);
    (u.uCol.value as THREE.Color).setRGB(0.05 + light.r * white, 0.055 + light.g * white, 0.07 + light.b * white * 1.06);
  }

  dispose(): void { this.geo.dispose(); this.mat.dispose(); }
}

export class Weather {
  kind: WeatherKind = 'clear';
  /** seconds until the next weather change is considered */
  private timer = 40 + Math.random() * 60;
  /** 0..1, how heavily it's precipitating right now (fades in/out) */
  intensity = 0;
  /** seconds of sky-flash remaining after a strike */
  private flashT = 0;
  /** seconds until the next strike attempt (only during thunder) */
  private nextStrike = 6 + Math.random() * 8;
  private rain: DropField;
  private roof = new RoofGrid();
  private t = 0;
  private snow: DropField;
  private scene: THREE.Scene;
  private world: World;
  private hooks: WeatherHooks;
  /** base sky color the renderer is using, darkened while raining */
  private darken = 0;
  /** when true (e.g. in the Nether), no precipitation, gloom, or lightning */
  private suppressed = false;
  /** multiplayer: the server picks the weather (setKind), no local rolls */
  netControlled = false;

  constructor(scene: THREE.Scene, world: World, hooks: WeatherHooks) {
    this.scene = scene;
    this.world = world;
    this.hooks = hooks;
    // rain: fine streaks; snow: slow, drifting flakes. Phones get half as many
    const few = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 0.5 : 1;
    this.rain = new DropField(4200 * few, this.roof.tex, 24, 1.05, 0.02, SPAN - 8);
    this.snow = new DropField(3600 * few, this.roof.tex, 2.6, 0, 0.085, 40);
    this.rain.points.visible = this.snow.points.visible = false;
    scene.add(this.rain.points);
    scene.add(this.snow.points);
  }

  /** seconds of daylight-ish level; renderer applies this as a darkening factor */
  darkening(): number { return this.darken; }
  /** 0..1 sky whiteout from a recent lightning strike */
  flashAmount(): number { return Math.max(0, this.flashT / 0.35); }

  /** Suppress all weather (Nether/other dimensions have no sky to rain from). */
  setSuppressed(on: boolean): void { this.suppressed = on; }

  /** Drive the state machine + particle motion. Call every frame. */
  update(dt: number, camX: number, camY: number, camZ: number): void {
    if (this.suppressed) {
      // force a fast fade to a clear, gloom-free sky with no drops or lightning
      this.kind = 'clear';
      this.intensity += (0 - this.intensity) * Math.min(1, dt * 1.2);
      this.darken += (0 - this.darken) * Math.min(1, dt * 1.2);
      this.flashT = Math.max(0, this.flashT - dt);
      this.rain.points.visible = this.snow.points.visible = false;
      return;
    }
    this.timer -= dt;
    if (this.timer <= 0 && !this.netControlled) this.rollWeather();

    // fade intensity toward target
    const target = this.kind === 'clear' ? 0 : 1;
    this.intensity += (target - this.intensity) * Math.min(1, dt * 0.6);
    const active = this.intensity > 0.02;

    // darken factor ramps with intensity; thunder adds extra gloom
    const wantDark = active ? (this.kind === 'thunder' ? 0.42 : 0.28) : 0;
    this.darken += (wantDark - this.darken) * Math.min(1, dt * 0.6);

    // rain or snow by the biome under the camera
    const cold = active && this.hooks.isColdAt(camX, camZ);
    this.rain.points.visible = active && !cold;
    this.snow.points.visible = cold;
    if (active) {
      this.t += dt;
      this.roof.refresh(this.world, camX, camZ, dt);
      const k = this.intensity * (this.kind === 'thunder' ? 1 : 0.75), l = ENV.uSkyLight.value;
      if (cold) this.snow.update(this.t, camX, camY, camZ, k, this.roof, l, 1.5);
      else this.rain.update(this.t, camX, camY, camZ, k, this.roof, l, 1.35);
    }

    // lightning: only during thunder, attempt a strike on a timer
    this.flashT = Math.max(0, this.flashT - dt);
    if (this.kind === 'thunder') {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.nextStrike = 5 + Math.random() * 12;
        this.attemptStrike(camX, camZ);
      }
    }
  }

  private rollWeather(): void {
    // 50% clear, ~35% rain, ~15% thunder; durations vary
    const r = Math.random();
    if (this.kind === 'clear') {
      if (r < 0.15) { this.kind = 'thunder'; this.timer = 60 + Math.random() * 80; }
      else { this.kind = 'rain'; this.timer = 80 + Math.random() * 120; }
    } else {
      // chance to escalate rain into a thunderstorm
      if (this.kind === 'rain' && r < 0.3) { this.kind = 'thunder'; this.timer = 50 + Math.random() * 70; }
      else { this.kind = 'clear'; this.timer = 100 + Math.random() * 160; }
    }
    this.nextStrike = 4 + Math.random() * 8;
  }

  /** Pick a column near the player, find its surface, and strike there. */
  private attemptStrike(camX: number, camZ: number): void {
    const ang = Math.random() * Math.PI * 2;
    const dist = 12 + Math.random() * 40;
    const x = Math.floor(camX + Math.cos(ang) * dist);
    const z = Math.floor(camZ + Math.sin(ang) * dist);
    // walk down from above to find the highest non-air block
    let y = 150;
    while (y > 1) {
      const id = this.world.getBlock(x, y, z);
      if (id !== B.AIR && !WET_LUT[id]) break;
      y--;
    }
    if (y <= 1) return;
    this.flashT = 0.35;
    this.hooks.onStrike(x, y + 1, z);
  }

  /** A lightning flash without a strike of our own (another player's bolt). */
  flash(): void { if (!this.suppressed) this.flashT = 0.35; }

  /** Force a specific weather (used by pause-menu toggle / dev). */
  setKind(k: WeatherKind): void {
    this.kind = k;
    this.timer = k === 'clear' ? 120 : 80;
    this.nextStrike = 4 + Math.random() * 6;
  }

  dispose(): void {
    this.scene.remove(this.rain.points);
    this.scene.remove(this.snow.points);
    this.rain.dispose();
    this.snow.dispose();
    this.roof.tex.dispose();
  }
}
