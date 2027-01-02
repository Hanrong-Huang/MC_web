// The pieces of the story where they lie: a scrap of paper turning over a small
// stand of light, with a thread of light above it that shows from some way off.
// Walk up to one and it is yours: a soft sound, one line, and on you go. Five
// at most in a place; one draw each, and only for those near enough to see.

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import type { Player } from '../engine/Player';
import type { Renderer } from '../engine/Renderer';
import type { World } from '../engine/World';
import { particles } from '../engine/gfx/Particles';
import { LandGen } from '../engine/nether/LandGen';
import { PLACES } from '../engine/nether/ids';
import { m, type Msg } from '../i18n';
import { RIFT } from '../rifts/ids';
import type { Rifts } from '../rifts/Rifts';
import { riftPlaces } from '../rifts/places';
import { LIGHT } from '../rifts/gate/signs';
import type { Notebook } from './Notebook';
import { netherSpot, riftSpots, settle, type PieceSpot } from './spots';
import { pieceOf } from './story';

export interface ShardHost {
  world: World; player: Player; renderer: Renderer; audio: AudioEngine;
  playing(): boolean;
  toast(x: string | Msg): void;
}
/** how near it is seen, and how near it is taken */
const SEE = 46, TAKE = 1.7;

const VERT = /* glsl */ `
attribute vec3 aCard; // what (0 floor, 1 thread, 2 paper), width, height
uniform float uTime; uniform float uUp; uniform float uSee;
varying vec2 vU; varying float vK; varying float vA;
void main() {
  vK = aCard.x; vU = position.xy * 2.0;
  vec3 foot = modelMatrix[3].xyz, wp;
  float d = distance(cameraPosition, foot);
  vA = 1.0 - smoothstep(uSee * 0.7, uSee, d);
  if (vK < 0.5) wp = foot + vec3(position.x * aCard.y, 0.03 * uUp, position.y * aCard.y);
  else if (vK < 1.5) {
    vec2 to = foot.xz - cameraPosition.xz;
    vec3 side = normalize(vec3(-to.y, 0.0, to.x) + vec3(0.0001, 0.0, 0.0));
    wp = foot + side * position.x * max(aCard.y, d * 0.006) + vec3(0.0, (position.y + 0.5) * aCard.z * uUp, 0.0);
    vA *= 0.35 + 0.65 * smoothstep(3.0, 14.0, d);
  } else {
    // always turned to the camera; swings a little, as if it hung on a thread
    float a = sin(uTime * 1.3) * 0.22, s = 1.0 + smoothstep(8.0, 30.0, d) * 0.9;
    vec2 p = position.xy * aCard.yz * s; p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = foot + vec3(0.0, (1.05 + sin(uTime * 1.9) * 0.07) * uUp, 0.0) + r * p.x + u * p.y;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uCol; uniform float uGone;
varying vec2 vU; varying float vK; varying float vA;
void main() {
  vec3 col = uCol; float a, add = 0.9;
  if (vK < 0.5) { float r = length(vU); a = pow(max(0.0, 1.0 - r), 1.6) * 0.8 + 0.35 * smoothstep(0.08, 0.0, abs(r - 0.72 - 0.04 * sin(uTime * 2.1))); }
  else if (vK < 1.5) { float x = max(0.0, 1.0 - abs(vU.x)); a = (0.25 * x + 0.6 * smoothstep(0.5, 0.9, x)) * pow(max(0.0, 0.5 - vU.y * 0.5), 1.4); col = mix(col, vec3(1.0), 0.35 * x); }
  else {
    // sixteen dots across, with torn corners, lines of writing and a glint that runs over it
    vec2 q = floor((vU * 0.5 + 0.5) * vec2(16.0, 13.0)), e = min(q, vec2(15.0, 12.0) - q);
    float torn = mod(q.x * 7.0 + q.y * 5.0, 3.0);
    if (e.x + e.y < 2.0 + torn * 0.5 || (e.y < 1.0 && torn < 1.0) || (e.x < 1.0 && torn > 1.0)) discard;
    bool rim = e.x < 1.5 || e.y < 1.5;
    vec3 paper = rim ? vec3(0.42, 0.29, 0.16) : vec3(0.92, 0.82, 0.6);
    if (!rim && q.y > 7.0 && q.y < 11.0 && q.x > 3.0 && q.x < 12.0) paper = mix(uCol, vec3(0.2, 0.18, 0.2), 0.35);
    if (!rim && (q.y == 3.0 || q.y == 5.0) && q.x > 2.0 && q.x < (q.y == 3.0 ? 9.0 : 13.0)) paper = vec3(0.45, 0.35, 0.25);
    float g = fract(uTime * 0.31) * 46.0 - 8.0;
    paper += vec3(0.9, 0.85, 0.7) * smoothstep(2.6, 0.0, abs(q.x + q.y - g));
    col = paper; a = 1.0; add = 0.0;
  }
  a *= vA * (1.0 - uGone);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
}`;

interface Lying { at: PieceSpot; /** the land may not be there yet */ sure: boolean; mesh: THREE.Mesh | null; gone: number }

export class Shards {
  private list: Lying[] = [];
  private where = '';
  /** places of the Nether still to be looked for */
  private todo: number[] = [];
  private geo: THREE.BufferGeometry | null = null;
  private t = 0;
  private look = 0;

  constructor(private book: Notebook, private h: ShardHost, private rifts: Rifts) {}

  /** What lies in the place the player is in (tests and the console ask). */
  get spots(): readonly PieceSpot[] { return this.list.filter((l) => l.gone === 0).map((l) => l.at); }

  update(dt: number): void {
    this.t += dt;
    const run = this.rifts.run, dim = this.h.world.dimension as string, here = dim === RIFT ? (run ? `${run.id}/${run.mode}` : '') : dim;
    if (here !== this.where) { this.clear(); this.where = here; this.lay(); }
    if (this.todo.length && this.h.playing()) this.search(this.todo.shift()!);
    if (!this.list.length) return;
    const p = this.h.player, mid = p.pos.y + p.box.h / 2, scan = (this.look += dt) > 0.3;
    if (scan) this.look = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const l = this.list[i], a = l.at;
      if (l.gone > 0) {
        l.gone += dt * 1.6;
        if (l.mesh) (l.mesh.material as THREE.ShaderMaterial).uniforms.uGone.value = Math.min(1, l.gone);
        if (l.gone >= 1) { this.drop(l); this.list.splice(i, 1); }
        continue;
      }
      const d = Math.hypot(p.pos.x - a.x, p.pos.z - a.z);
      if (scan) this.show(l, d);
      if (l.mesh) (l.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = this.t;
      if (l.sure && d < TAKE + (p.box.w - 0.6) / 2 && Math.abs(mid - (a.y + 0.9 * a.up)) < 1.7 && !p.dead && this.h.playing()) this.take(l);
    }
  }

  // --- laying them out ------------------------------------------------------------------------

  private lay(): void {
    const { world: w } = this.h, run = this.rifts.run;
    if (this.where === 'nether') { if (w.generator.nether instanceof LandGen) this.todo = PLACES.map((_, i) => i).filter((i) => !this.book.has(`nether:${i + 1}`)); return; }
    if (!run || w.dimension !== RIFT || run.mode === 'deep') return; // (the other side of a rift has a land of its own, and tells nothing)
    for (const at of riftSpots(run.map, run.id, run.level.parts, run.home)) if (!this.book.has(at.piece)) this.list.push({ at, sure: true, mesh: null, gone: 0 });
  }
  /** One place of the Nether at a time: a few milliseconds each. */
  private search(i: number): void {
    const g = this.h.world.generator, s = riftPlaces(g).spawn, at = netherSpot(g.nether as LandGen, i, s.x / 8, s.z / 8);
    if (at) this.list.push({ at: { piece: `nether:${i + 1}`, x: at.x + 0.5, y: at.y, z: at.z + 0.5, up: 1 }, sure: false, mesh: null, gone: 0 });
  }

  private show(l: Lying, d: number): void {
    const { world: w, renderer } = this.h, a = l.at;
    if (!l.sure) {
      if (d > SEE + 20 || !this.landed(a.x, a.z)) return;
      const s = settle((x, y, z) => w.getBlock(x, y, z), { x: Math.floor(a.x), y: a.y, z: Math.floor(a.z) });
      if (!s) return; // (somebody has built there: it waits)
      a.x = s.x + 0.5; a.y = s.y; a.z = s.z + 0.5;
      l.sure = true;
    }
    const far = this.where.includes('/') ? SEE + 26 : SEE; // (a camera may stand well back in a rift)
    if (d < far && !l.mesh) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uUp: { value: a.up }, uSee: { value: far }, uGone: { value: 0 }, uCol: { value: new THREE.Color(this.colour(a.piece)) } },
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      l.mesh = new THREE.Mesh(this.geo ??= cards(), mat);
      l.mesh.position.set(a.x, a.y, a.z);
      l.mesh.renderOrder = 5;
      l.mesh.frustumCulled = false;
      renderer.scene.add(l.mesh);
    } else if (d > far + 6 && l.mesh) this.drop(l);
  }
  private landed(x: number, z: number): boolean { for (const [dx, dz] of [[0, 0], [6, 6], [-6, 6], [6, -6], [-6, -6]]) if (!this.h.world.getChunk(Math.floor((x + dx) / 16), Math.floor((z + dz) / 16))?.ready) return false; return true; }
  private colour(piece: string): number { const c = piece.split(':')[0]; return c === 'nether' ? 0xff9a50 : LIGHT[c as keyof typeof LIGHT]; }

  // --- taking one -------------------------------------------------------------------------------

  private take(l: Lying): void {
    const a = l.at, { audio } = this.h;
    if (!this.book.piece(a.piece)) return;
    l.gone = 0.001;
    // three soft notes going up, higher the more of the story is known
    const base = 3 + Math.min(4, Math.floor(this.book.read / 7));
    [0, 4, 7].forEach((n, i) => setTimeout(() => audio.noteBlock('chime', base + n, 0.42 - i * 0.05), i * 95));
    for (let i = 0; i < 6; i++) particles.glint(a.x, a.y + 0.9 * a.up, a.z, 2);
    this.h.toast(m('A piece of the story: {name}', { name: pieceOf(a.piece).title }));
  }

  private drop(l: Lying): void { if (!l.mesh) return; l.mesh.removeFromParent(); (l.mesh.material as THREE.Material).dispose(); l.mesh = null; }
  private clear(): void { for (const l of this.list) this.drop(l); this.list = []; this.todo = []; }
  dispose(): void { this.clear(); this.geo?.dispose(); }
}

/** Three cards: the light on the ground, the thread, the paper. */
function cards(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], card: number[] = [], idx: number[] = [];
  [[0, 1.7, 0], [1, 0.22, 7], [2, 0.66, 0.54]].forEach((c, i) => {
    pos.push(-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0);
    for (let k = 0; k < 4; k++) card.push(...c);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 3));
  g.setIndex(idx);
  return g;
}
