// The scroll with depth: what is not blocks in the player's own copy of it. The
// fall of water, the ranges all round that never come nearer, the gateways that
// turn the picture flat and back again, and the brush, which paints what stands
// there. The land is in home.ts.

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { SHAPED } from '../../engine/Blocks';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { B } from '../../engine/Blocks';
import { m } from '../../i18n';
import type { Cue } from '../run/Level';
import type { Run } from '../run/Run';
import { RiftUI } from '../run/UI';
import type { Shot } from '../run/View';
import { hills } from '../home/make';
import { arches, FALL } from './home';
import { K, PIGMENTS, washed, washOf } from './ids';
import { uOf, WALK, wx } from './scroll';
import { INK_GLSL, INK_U } from './wash';

const TINT: Record<typeof PIGMENTS[number], [number, number, number]> = { azurite: [0.06, 0.24, 0.5], malachite: [0.06, 0.4, 0.22], ochre: [0.55, 0.24, 0.07], cinnabar: [0.58, 0.06, 0.03], gamboge: [0.78, 0.46, 0.05] };
/** the main world's stuff, as far as a brush knows it */
const STONES = new Set<number>([K.ROCK, K.STONE, K.SLATE, K.JADE, B.STONE, B.COBBLE, B.STONE_BRICKS, B.MOSSY_COBBLE, B.MOSSY_STONE_BRICKS, B.CRACKED_STONE_BRICKS, B.CHISELED_STONE_BRICKS, B.SMOOTH_STONE, B.BRICKS, B.ANDESITE, B.TUFF, B.LIMESTONE, B.SANDSTONE]);
const TIMBER = new Set<number>([K.PLANK, K.POST, K.LACQUER, B.PLANKS, B.CHERRY_PLANKS, B.MAPLE_PLANKS, B.BAMBOO_PLANKS, B.CRIMSON_PLANKS, B.WARPED_PLANKS]);
const PLASTER = new Set<number>([K.PLASTER, K.PAPER, K.CLOUD, B.WOOL, B.SNOW_BLOCK, B.QUARTZ_BLOCK, B.CALCITE, B.TERRACOTTA]);
const ROOFS = new Set<number>([K.TILE, B.ROOF_TILES, B.CELADON_TILES]);
const EARTHS = new Set<number>([K.EARTH, B.GRASS, B.DIRT, B.MOSS_BLOCK]);
const stuffOf = (id: number): number => (PLASTER.has(id) ? 0 : STONES.has(id) ? 1 : TIMBER.has(id) ? 2 : ROOFS.has(id) ? 3 : EARTHS.has(id) ? 4 : washOf(id)?.stuff ?? -1);
const PLAIN = [K.PLASTER, K.STONE, K.PLANK, K.TILE, K.EARTH];

export class Deep {
  private root = new THREE.Group();
  private mats: THREE.Material[] = [];
  private ring: THREE.Mesh[] = [];
  private colour = 0;
  private last: number;
  /** between two gateways: the picture is flat */
  flat = false;
  painted = 0;
  private spray = 0;

  constructor(private run: Run, private shot: Shot) {
    run.scene.add(this.root);
    this.water(); this.ranges();
    this.last = uOf(run.player.pos.x);
  }

  private mesh(g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters> = {}): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...INK_U, ...(o.uniforms ?? {}) }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...o });
    if (o.uniforms) mat.uniforms = { ...INK_U, ...o.uniforms };
    this.mats.push(mat);
    const x = new THREE.Mesh(g, mat); this.root.add(x);
    return x;
  }

  /** The fall: a curtain with a bend in it, and the foam at its foot. */
  private water(): void {
    const { u, z, top, foot, wide } = FALL, g = new THREE.PlaneGeometry(1, 1, 6, 14), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), v = uv.getY(i), over = Math.max(0, v - 0.93) / 0.07; p.setXYZ(i, a * (wide + (1 - v) * 1.6), v * (top + 0.12 - foot), 1.5 + (1 - v) * 0.7 - over * over * 1.7 + Math.cos(a * 3.1) * 0.35); }
    const w = this.mesh(g, /* glsl */ `
varying vec2 vU; varying float vF;
void main() { vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vF = smoothstep(60.0, 150.0, -v.z); gl_Position = projectionMatrix * v; }`, /* glsl */ `
varying vec2 vU; varying float vF;
${INK_GLSL}
void main() {
  float x = vU.x * 7.0 + 0.7 * sin(vU.y * 21.0 + uInk.y * 1.3) * (1.0 - vU.y), y = vU.y * ${(top - foot).toFixed(1)}, t = uInk.y;
  float a = sin(x * 3.7 + sin(y * 0.35 + t * 4.0) * 0.8) * 0.5 + 0.5, b = sin(x * 9.3 + sin(x * 1.7) * 2.0 + sin(y * 0.21 + t * 6.0) * 1.7 + 2.0) * 0.5 + 0.5, c = sin(y * 0.9 + t * 13.0 + a * 3.0) * 0.5 + 0.5;
  float foam = smoothstep(0.55, 1.0, a * 0.55 + b * 0.35 + c * 0.22) + smoothstep(0.12, 0.0, vU.y);
  vec3 o = mix(vec3(0.10, 0.36, 0.52), vec3(0.88, 0.94, 0.93), clamp(foam, 0.0, 1.0));
  float e = smoothstep(0.0, 0.08, min(vU.x, 1.0 - vU.x) + 0.03 * a);
  gl_FragColor = vec4(mix(o, PAPER, vF * 0.8), e * 0.94);
  #include <colorspace_fragment>
}`, { transparent: true });
    w.position.set(wx(u), foot, z); w.renderOrder = 2;
  }

  /** Two ranges in a ring about the eye, each fading into bare paper at its foot. */
  private ranges(): void {
    for (const [i, r, base, wild, dark] of [[0, 118, -13, 46, 0.4], [1, 175, -10, 84, 0.25]] as const) {
      const n = 260, pos: number[] = [], idx: number[] = [];
      for (let k = 0; k <= n; k++) {
        const q = k / n * n, a = k / n * Math.PI * 2, j = k === n ? 0 : q, p = hills(j, 0, 6 + i * 3, 5 + i), t = Math.max(0, Math.min(1, (p - 0.36) / 0.3)), s = t * t * (3 - 2 * t);
        const h = wild * (0.2 * p + s * (0.4 + 0.7 * hills(j, 9, 13, 7 + i)) + 0.06 * hills(j, 3, 1.7, 8)), x = Math.sin(a) * r, z = Math.cos(a) * r;
        for (const d of [0, 2, 16 + i * 8, 90]) pos.push(x, h - d, z);
        if (k) for (let c = 0; c < 3; c++) { const o = (k - 1) * 4 + c; idx.push(o, o + 1, o + 4, o + 4, o + 1, o + 5); }
      }
      const g = new THREE.BufferGeometry(), depth = new Float32Array(pos.length / 3);
      for (let k = 0; k < depth.length; k++) depth[k] = [0, 2, 16 + i * 8, 90][k % 4];
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(depth, 1)); g.setIndex(idx);
      const o = this.mesh(g, /* glsl */ `
attribute float aD; varying vec3 vP;
void main() { vP = vec3(atan(position.x, position.z) * ${r.toFixed(1)}, position.y, aD); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99995; }`, /* glsl */ `
varying vec3 vP;
${INK_GLSL}
void main() {
  float d = vP.z, s = ${(1.6 + i).toFixed(1)}, q = vP.x + sin(vP.x * 0.13 / s) * 4.0 * s, dry = sin(q * 1.3 / s + vP.y * 0.5 / s) * sin(q * 0.61 / s - vP.y * 0.23 / s);
  float ink = (1.0 - smoothstep(0.0, ${(24 + i * 10).toFixed(1)}, d)) * (0.85 + 0.15 * dry) + 0.4 * (1.0 - smoothstep(0.0, 0.8 * s, d));
  vec3 tone = mix(vec3(0.05, 0.24, 0.36), vec3(0.12, 0.40, 0.30), smoothstep(0.1, 0.8, d / 26.0 + 0.2 * dry));
  gl_FragColor = vec4(mix(PAPER, tone, clamp(ink * ${dark.toFixed(2)}, 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}`);
      o.frustumCulled = false; o.renderOrder = -12 - i; o.userData.base = base;
      this.ring.push(o);
    }
  }

  // --- the gateways -------------------------------------------------------------------------------

  /** Walked through one? Between the two of a pair you are on the scroll again. */
  private gates(): void {
    const p = this.run.player, u = uOf(p.pos.x), was = this.last;
    this.last = u;
    if (Math.abs(u - was) > 3 || p.dead) { if (this.flat && !arches().some(([a, b]) => u > a && u < b)) this.fold(false, 0); return; }
    if (!this.flat && Math.abs(p.pos.z - WALK) > 1.9) return;
    for (const [a, b] of arches()) for (const g of [a, b]) if ((was < g) !== (u < g)) {
      const y = this.run.map.all('arch').find((q) => Math.abs(uOf(q.x) - g) < 0.6)?.y ?? 0;
      if (this.flat || (p.pos.y > y - 1 && p.pos.y < y + 4)) this.fold(u > a && u < b);
    }
  }
  private fold(flat: boolean, secs?: number): void {
    if (flat === this.flat) return;
    this.flat = flat;
    this.run.view.set(flat ? this.shot : null, secs);
    this.run.sfx(flat ? 'flip' : 'flipBack', { vol: 0.6 });
    if (flat) this.did.flat++;
  }
  readonly did = { flat: 0, paint: 0 };
  /** (after a fall: where you stand decides) */
  settle(): void { const u = uOf(this.run.player.pos.x); this.last = u; }

  // --- the brush --------------------------------------------------------------------------------------

  /** A stroke on what you look at. The same colour once more takes the next one
   *  up; with sneak held the paint comes off. */
  paint(): boolean {
    const run = this.run, p = run.player, w = run.world, t = p.target;
    if (this.flat || !t) return false;
    const id = w.getBlock(t.x, t.y, t.z), stuff = stuffOf(id), had = washOf(id);
    if (stuff < 0 || SHAPED.has(id)) { run.host.toast(m('Paint holds on walls, stone, wood, tiles and earth')); return false; }
    if (p.sneaking) { if (!had) return false; w.setBlock(t.x, t.y, t.z, PLAIN[had.stuff]); run.sfx('wash', { x: t.x, y: t.y, z: t.z, vol: 0.5 }); return true; }
    if (had && had.colour === this.painted) this.painted = (this.painted + 1) % PIGMENTS.length;
    w.setBlock(t.x, t.y, t.z, washed(stuff, this.painted));
    this.did.paint++;
    run.sfx('splash', { x: t.x, y: t.y, z: t.z, vol: 0.6 }); run.host.renderer.triggerSwing();
    const [r, g, b] = TINT[PIGMENTS[this.painted]];
    for (let i = 0, n = particles.amount(16); i < n; i++) particles.add({ kind: P.PIXEL, x: t.x + Math.random(), y: t.y + Math.random(), z: t.z + Math.random(), vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2.4, vz: (Math.random() - 0.5) * 3, life: 0.5, size: 0.07, grow: 0, r, g, b, a: 0.8, grav: 7, lit: LIT.SELF, outT: 0.25 });
    return true;
  }

  cues(): Cue[] {
    const run = this.run, p = run.player, key = RiftUI.key;
    return [
      { id: 'brush', when: () => !this.flat && run.t > 6 && !!p.target && stuffOf(p.target.id) >= 0 && this.did.paint === 0, done: () => this.did.paint > 0, text: (t) => (t ? m('Tap the brush to paint what you look at') : m('{key} paints what you look at', { key: key() })) },
      { id: 'next', when: () => this.did.paint > 0 && this.did.paint < 6 && !!p.target && !!washOf(p.target.id), done: () => this.did.paint > 5, text: () => m('Paint it again for the next of the five colours. Sneak and paint to take it off') },
      { id: 'arch', when: () => !this.flat && arches().some(([a, b]) => Math.min(Math.abs(uOf(p.pos.x) - a), Math.abs(uOf(p.pos.x) - b)) < 7) && Math.abs(p.pos.z - WALK) < 8, done: () => this.did.flat > 0, text: () => m('Go through this gate and the picture goes flat. The next one changes it back') },
      { id: 'boat', when: () => run.host.entities.entities.some((e) => e.kind === 'boat' && !e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 6) && !p.isRiding(), done: () => p.isRiding(), text: () => m('The river goes under the hill, to a village nobody has painted yet') },
      { id: 'climbing', when: () => p.onLadder && p.pos.y < 70, done: () => p.pos.y > 80, text: () => m('Hold {key} to climb', { key: keyMsg(bindingFor('jump')) }) },
    ];
  }

  // --- each frame ----------------------------------------------------------------------------------------

  update(dt: number): void {
    this.gates();
    const run = this.run, c = run.host.renderer.camera.position;
    this.colour = damp(this.colour, 1, 1, dt);
    INK_U.uInk.value.z = this.colour;
    for (const o of this.ring) o.position.set(c.x, c.y * 0.86 + 7 + (o.userData.base as number), c.z);
    // spray at the foot of the fall
    const x = wx(FALL.u), d = Math.hypot(c.x - x, c.z - FALL.z);
    if (d < 60 && (this.spray -= dt) < 0) {
      this.spray = 0.07;
      const a = (Math.random() - 0.5) * FALL.wide;
      particles.add({ kind: P.PUFF, x: x + a, y: FALL.foot + 0.3, z: FALL.z + 2.4 + Math.random() * 1.6, vx: (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random() * 1.4, vz: 0.8 + Math.random(), life: 1.8, size: 0.7, grow: 1.7, r: 0.85, g: 0.9, b: 0.9, a: 0.32, drag: 0.7, inT: 0.2, outT: 1.2 });
    }
  }
  dispose(): void { this.root.removeFromParent(); for (const c of this.root.children) (c as THREE.Mesh).geometry.dispose(); for (const x of this.mats) x.dispose(); }
}
