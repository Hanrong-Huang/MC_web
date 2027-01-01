// What time stopping and going on does to the picture, over all of it for a
// moment: the rim of a dial runs out from you with its minute marks, and the
// light goes cold behind it; and when the three seconds are over the picture
// cracks like the glass of a clock, and falls out of its frame. One quad, drawn
// only while there is something to see, in the same coarse pixels as the blows.

import * as THREE from 'three';
import { ENV } from '../../engine/gfx/Env';
import type { Vec3 } from '../../engine/Physics';

const VERT = 'varying vec2 vQ; uniform vec3 at; void main() { vQ = position.xy * vec2(at.z, 1.0) - at.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = /* glsl */ `
uniform vec3 at;   // where it goes out from, and how wide the picture is
uniform vec4 k;    // the wave; the crack; the pieces; the weight of the last tick
varying vec2 vQ;
float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
// the pane as it breaks: x how far to the nearest crack, y which piece, z along the crack or across it
vec3 pane(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / 6.2831853 + 0.5, n = 13.0;
  float bend = (h1(floor(r * 5.0)) - 0.5) * 0.25 + (h1(floor(r * 5.0) + 1.0) - h1(floor(r * 5.0))) * fract(r * 5.0) * 0.25;
  float s = a * n + bend, id = floor(s), f = fract(s);
  float id2 = mod(id, n), l = 0.16 + 0.34 * h1(id2);
  if (r < 0.085 + 0.03 * h1(id2 + 40.0)) return vec3(0.1 - r, 99.0, 1.0);
  float side = min(f, 1.0 - f) * r * 6.2831853 / n, lo = 0.0, hi = l; float ring = 0.0;
  for (int i = 0; i < 4; i++) { if (r > hi) { lo = hi; ring += 1.0; hi = hi * (1.55 + 0.5 * h1(id2 * 3.1 + ring)) + 0.05; } }
  float across = min(r - lo, hi - r) + (lo == 0.0 ? r : 0.0);
  // (every other crack stops short of the middle)
  if (ring == 0.0 && mod(id2, 2.0) < 1.0 && f > 0.5) side = (1.0 - f) * r * 6.2831853 / n + max(0.0, 0.3 - r) * 0.6;
  if (ring == 0.0 && mod(id2, 2.0) > 0.0 && f < 0.5) side = f * r * 6.2831853 / n + max(0.0, 0.3 - r) * 0.6;
  return vec3(min(side, across), id2 + ring * 17.0, side < across ? 0.0 : 1.0);
}
void main() {
  float px = 2.0 / 132.0;
  vec2 q = (floor(vQ / px) + 0.5) * px; float r = length(q);
  vec3 add = vec3(0.0); float dark = 0.0;
  if (k.x > 0.0 && k.x < 1.0) {
    float R = 0.12 + 2.9 * k.x * (0.35 + 0.65 * k.x), fade = (1.0 - k.x) * smoothstep(0.0, 0.08, k.x), a = atan(q.x, q.y) / 6.2831853 + 0.5;
    float w = px * (0.8 + 1.1 * (1.0 - k.x)), m = fract(a * 12.0 + 0.5) - 0.5, u = fract(a * 60.0 + 0.5) - 0.5;
    float rim = step(abs(r - R), w), thin = step(abs(r - R * 0.8), px * 0.6) * 0.5;
    float big = step(abs(m) / 12.0 * 6.2831853 * r, px * 1.6) * step(R * 0.82, r) * step(r, R), small = step(abs(u) / 60.0 * 6.2831853 * r, px * 0.6) * step(R * 0.9, r) * step(r, R) * 0.6;
    float lit = max(max(rim, big), max(thin, small));
    add += mix(vec3(0.95, 0.66, 0.26), vec3(0.95, 0.9, 0.78), rim) * lit * fade * 1.1;
    float back = step(r, R) * exp((r - R) * 2.6);
    add += vec3(0.16, 0.3, 0.38) * back * fade; dark = max(lit * fade, step(r, R) * 0.42 * fade);
    dark = max(dark, exp(-abs(r - R) * 9.0) * step(R, r) * 0.45 * fade);
  }
  if (k.y > 0.0) {
    float s = k.z; vec2 p = q * (1.0 - 0.3 * s) + vec2(0.0, s * s * 0.95);
    vec3 c = pane(p); float h = h1(c.y * 1.7), far = length(p), seen = step(far, 0.06 + 2.6 * k.y * k.y * (0.6 + 0.4 * h1(floor(c.y)))), gap = s * 0.13 * (0.4 + h);
    float gone = step(h * 0.75 + 0.25, s), edge = step(c.x, px * 0.55 + gap) * step(gap * 0.9, c.x + px * 0.3) * seen * (1.0 - gone);
    float body = step(gap, c.x) * seen * (1.0 - gone) * smoothstep(0.0, 0.12, s);
    add += vec3(0.92, 0.95, 0.96) * edge * (1.0 - s * 0.5) + mix(vec3(0.24, 0.38, 0.46), vec3(0.8, 0.66, 0.42), step(0.72, h)) * body * (0.06 + 0.16 * h * h) * (1.0 - s);
    // what was on the glass goes with it: the rim of a dial and its hours
    float a = atan(p.x, p.y) / 6.2831853 + 0.5, m = fract(a * 12.0 + 0.5) - 0.5, whole = seen * (1.0 - gone) * step(gap, c.x) * smoothstep(0.55, 1.0, k.y);
    float u = fract(a * 60.0 + 0.5) - 0.5, arc = 6.2831853 * far;
    float face = max(step(abs(far - 0.84), px * 0.7), step(abs(m) / 12.0 * arc, px * 1.3) * step(abs(far - 0.7), 0.075));
    // (and farther out the rim of the great one, for the large pieces)
    face = max(face, max(step(abs(far - 1.62), px * 1.6), max(step(abs(m) / 12.0 * arc, px * 2.2) * step(abs(far - 1.36), 0.17), step(abs(u) / 60.0 * arc, px * 0.7) * step(abs(far - 1.54), 0.05)))) * whole;
    add = mix(add, vec3(0.86, 0.6, 0.24) * (1.0 - s * 0.4), face); dark = max(dark, face);
    // the edge of a piece is set in brass, here and there
    float set = edge * step(0.45, fract(h * 5.7 + 0.2 * step(0.0, p.y))) * step(0.12, far); add = mix(add, vec3(0.8, 0.52, 0.2) * (1.0 - s * 0.4), set * 0.85);
    dark = max(dark, max(edge * 0.95, body * (0.12 + 0.3 * fract(h * 7.3)) * (1.0 - s)));
    add += vec3(1.0, 0.94, 0.8) * exp(-s * 20.0) * step(0.001, s) * 0.55;
  }
  if (k.w > 0.0) dark = max(dark, k.w * k.w * (0.25 + 0.5 * smoothstep(0.4, 2.0, length(vQ)))); // (the edges go dark with it)
  if (dark < 0.004 && add.r < 0.004) discard;
  gl_FragColor = vec4(add, dark);
  #include <colorspace_fragment>
}`;

export class Pane {
  private mesh: THREE.Mesh;
  private at = new THREE.Vector3();
  private k = new THREE.Vector4();
  constructor(private scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { at: { value: this.at }, k: { value: this.k } }, vertexShader: VERT, fragmentShader: FRAG,
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Within the dial (and, once it has run out, everywhere) the picture has no colour, but for a small round about
   *  `p`; `reach`: as large as that is, in blocks. Null: the colour is back. */
  grey(camera: THREE.PerspectiveCamera, size: THREE.Vector2, p: Vec3 | null, wave = 1, reach = 2.9): void {
    const u = ENV.uStill.value;
    if (!p || wave <= 0) { u.set(0, 0, 0, 0); return; }
    const a = this.a.set(p.x, p.y, p.z).project(camera), m = camera.matrixWorld.elements, b = this.b.set(p.x + m[0] * reach, p.y + m[1] * reach, p.z + m[2] * reach).project(camera);
    const r = wave >= 1 ? 9 : 0.1 + 2.9 * wave * (0.35 + 0.65 * wave);
    u.set((a.x + 1) / 2 * size.x, (a.y + 1) / 2 * size.y, r * size.y / 2, Math.hypot((b.x - a.x) * size.x, (b.y - a.y) * size.y) / 2);
  }
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** 0..1 each: how far the wave has run, how far the cracks, and how long the pieces have been falling. */
  set(camera: THREE.PerspectiveCamera, from: Vec3 | null, wave: number, crack: number, fall: number, thud = 0): void {
    const on = (wave > 0 && wave < 1) || thud > 0 || (crack > 0 && fall < 1);
    this.mesh.visible = on;
    if (!on) return;
    if (from) { this.at.set(from.x, from.y, from.z).project(camera); this.at.x *= camera.aspect; } else this.at.set(0, 0, 0);
    this.at.z = camera.aspect;
    this.k.set(wave, crack, fall, thud);
  }
  show(on: boolean): void { ENV.uStill.value.set(0, 0, 0, 0); this.mesh.visible = on; this.k.set(0, 0, 0, 0); this.at.z = 1; }
  dispose(): void { ENV.uStill.value.set(0, 0, 0, 0); this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
