// How a gate looks: a tall seam of light standing in the air, its glow, its
// sign, a thread of light over it that shows from far away, and the lit signs
// on the stones at the start. All of it is one draw: a handful of cards in one
// instanced mesh, animated in the shader; nothing is written while nothing changes.

import * as THREE from 'three';
import { ENV, FOG_GLSL, SKY_GLSL } from '../../engine/gfx/Env';
import { skyUniforms } from '../../engine/gfx/Sky';
import { SIGN, drawSign, type SignId } from './signs';

/** what a card is */
export const K = { SEAM: 0, HALO: 1, BEAM: 2, FLOOR: 3, RAY: 4, SIGN: 5, CUT: 6 } as const;
const MAX = 48;
const SIGNS: SignId[] = ['city', 'ink', 'clock', 'giant', 'patch', 'nether', 'unknown'];

const VERT = /* glsl */ `
attribute vec4 iPos;   // foot of the card, what it is
attribute vec4 iSize;  // width, height, way it faces (or points), phase
attribute vec4 iCol;   // linear colour, strength
attribute vec4 iPar;   // open 0..1, sign, how far it shows, lit
uniform float uPx;     // size of a screen pixel at one block's distance
uniform float uTime;
varying vec2 vU;       // -1..1 across, 0..1 up
varying vec4 vCol;
varying vec4 vP;       // what, open, phase, lit
varying vec2 vSize;
varying vec2 vS;
varying float vWho;
${SKY_GLSL}${FOG_GLSL}
void main() {
  float k = iPos.w;
  vU = vec2(position.x * 2.0, position.y + 0.5);
  vCol = iCol;
  vP = vec4(k, iPar.x, iSize.w, iPar.w);
  vSize = iSize.xy;
  vWho = iPar.y;
  vS = vec2((iPar.y + 0.5 + position.x) / 7.0, position.y + 0.5);
  vec3 base = iPos.xyz, wp;
  vec2 to = base.xz - cameraPosition.xz;
  float d = length(to);
  vec3 side = vec3(-to.y, 0.0, to.x) / max(d, 0.001);
  float fade = 1.0 - smoothstep(iPar.z * 0.7, iPar.z, d);
  if (k < 1.5) {
    // stands upright and turns to face you
    wp = base + side * position.x * iSize.x + vec3(0.0, vU.y * iSize.y, 0.0);
    fade *= 1.0 - envFog(base + vec3(0.0, 2.0, 0.0)).a;
  } else if (k < 2.5) {
    // the thread: never thinner than a pixel or two, and drawn at the edge of
    // what can be seen when it stands further off
    float r = min(d, uFogP.y * 0.95) / max(d, 0.001);
    base = cameraPosition + (base - cameraPosition) * r;
    float w = max(iSize.x, d * uPx * 4.0) * r;
    wp = base + side * position.x * w + vec3(0.0, vU.y * iSize.y * r, 0.0);
    fade *= (0.3 + 0.7 * smoothstep(8.0, 60.0, d)) * smoothstep(30.0, 50.0, uFogP.y); // (not under water)
  } else if (k < 3.5) {
    wp = base + vec3(position.x * iSize.x, 0.0, position.y * iSize.x);
    vU = position.xy * 2.0;
    fade *= 1.0 - envFog(base).a;
  } else if (k < 4.5) {
    // from a stone toward a gate, rising a little
    vec3 dir = normalize(vec3(sin(iSize.z), 0.055, cos(iSize.z)));
    vec3 c = base + dir * vU.y * iSize.y;
    vec3 across = normalize(cross(dir, c - cameraPosition));
    wp = c + across * position.x * max(iSize.x, distance(c, cameraPosition) * uPx * 3.4);
  } else {
    // a sign: on a stone it keeps its place, in the air it turns to you
    vec3 r = k > 5.5 ? vec3(cos(iSize.z), 0.0, -sin(iSize.z)) : side;
    wp = base + r * position.x * iSize.x + vec3(0.0, vU.y * iSize.y + (k > 5.5 ? 0.0 : sin(uTime * 1.1 + iSize.w) * 0.08), 0.0);
    fade *= 1.0 - envFog(base).a;
  }
  vCol.a *= fade;
  gl_Position = vCol.a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform float uTime;
uniform vec4 uLightP;
#define uHdr (uLightP.z - 0.15)
uniform sampler2D uSigns;
varying vec2 vU;
varying vec4 vCol;
varying vec4 vP;
varying vec2 vSize;
varying vec2 vS;
varying float vWho;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y);
}
// half the width of the light at a height (blocks), each gate its own: two drops
// point to point, a stroke of a brush, a dial, a keyhole, a row of blocks
float shape(inout vec2 q, float y, float t) {
  float arch = pow(sin(3.14159 * clamp(y, 0.001, 0.999)), 0.62), who = floor(vWho + 0.5);
  if (who < 0.5) { float v = abs(y - 0.5) * 2.0; return mix(0.16, 1.12, pow(sin(3.14159 * clamp(v, 0.0, 1.0)), 0.8)) * smoothstep(1.0, 0.94, v); }
  if (who < 1.5) { q.x -= (y - 0.5) * 0.9 + sin(y * 5.0) * 0.12; return arch * (0.72 + 0.5 * (n2(vec2(q.y * 3.1, 7.0)) - 0.5) + 0.35 * step(0.6, n2(vec2(q.y * 9.0, sign(q.x) * 4.0)))); }
  if (who < 2.5) { float dy = q.y - 2.1; return max(sqrt(max(0.0, 1.9 - dy * dy)), 0.12 * arch); }
  if (who < 3.5) { float dy = q.y - 2.95, head = sqrt(max(0.0, 0.86 - dy * dy)); return max(head, q.y < 2.95 ? mix(0.98, 0.36, smoothstep(0.0, 2.3, q.y)) : 0.0); }
  return floor(arch * 5.0 + 0.5) / 5.0;
}
void main() {
  float k = vP.x, a = 0.0, add = 1.0, t = uTime + vP.z * 7.0;
  vec3 col = vCol.rgb;
  if (k < 0.5) {
    // the seam, on the same sixteenths of a block as everything else
    vec2 q = (floor(vec2(vU.x * vSize.x * 0.5, vU.y * vSize.y) * 16.0) + 0.5) / 16.0;
    float y = clamp(q.y / vSize.y, 0.0, 1.0), open = vP.y;
    float arch = shape(q, y, t);
    float wob = (n2(vec2(q.y * 1.7 - t * 0.9, vP.z)) - 0.5) * 0.3 + (n2(vec2(q.y * 5.0 + t * 1.6, 3.0 + step(0.0, q.x) * 9.0)) - 0.5) * 0.16;
    float still = vWho > 1.5 && vWho < 3.5 ? 0.25 : 1.0; // (a dial and a keyhole keep their edge)
    float hw = arch * mix(0.15, 0.92, open) * (1.0 + wob * mix(1.6, 1.0, open) * still);
    float e = abs(q.x) / max(hw, 0.001);
    if (e < 1.0) {
      // light streams up through it, whitest along the middle and at the rim
      float s = n2(vec2(q.x * 5.0, q.y * 1.1 - t * 1.3)) * 0.6 + n2(vec2(q.x * 11.0 + 4.0, q.y * 2.6 - t * 2.4)) * 0.4;
      float core = exp(-e * e * 7.0), rim = smoothstep(0.72, 1.0, e);
      vec3 deep = col * col * 0.35, body = mix(deep, col, smoothstep(0.25, 0.8, s + core * 0.35));
      col = mix(body, mix(col, vec3(1.0), 0.62), clamp(core * (0.55 + 0.45 * s) + rim * 0.45, 0.0, 1.0));
      col *= 1.0 + uHdr * (core * 0.45 + rim * 0.3);
      if (vWho > 0.5 && vWho < 1.5) { // ink runs along its rim
        float inkk = smoothstep(0.7, 0.86, e + (n2(vec2(q.x * 6.0, q.y * 2.0 - t * 0.3)) - 0.5) * 0.35);
        col = mix(col, vec3(0.012, 0.013, 0.018), inkk);
      } else if (vWho > 1.5 && vWho < 2.5) { // two hands go round on it, the long one twelve times as fast
        vec2 h = q - vec2(0.0, 2.1); float r = length(h), an = atan(h.x, h.y);
        float m1 = abs(sin((an - t * 0.55) * 0.5)) * r * 2.0, m2 = abs(sin((an - t * 0.0458) * 0.5)) * r * 2.0, tick = abs(sin(an * 6.0)) * r / 6.0;
        float dark = max(max(step(m1, 0.09) * step(r, 1.08), step(m2, 0.12) * step(r, 0.72)), step(tick, 0.035) * step(1.06, r) * step(r, 1.24));
        col = mix(col, vec3(0.05, 0.026, 0.01), dark * open * 0.9);
      }
      a = mix(0.8, 0.95, open); add = 0.15;
    } else {
      // threads of light that come loose at its edge
      float g = exp(-(abs(q.x) - hw) * mix(7.0, 3.4, open));
      float hair = step(0.72, n2(vec2(q.x * 9.0 - sign(q.x) * t * 0.8, q.y * 7.0 - t)));
      a = g * (0.3 + hair * 0.4) * arch * mix(0.5, 1.0, open);
      col = mix(col, vec3(1.0), 0.2);
      if (vWho > 0.5 && vWho < 1.5) { float spill = step(0.66, n2(vec2(q.x * 7.0, q.y * 6.0 - t * 0.2))) * g * arch; col = mix(col, vec3(0.012, 0.013, 0.018), spill); a = max(a, spill * 0.9); add = 1.0 - spill; }
    }
  } else if (k < 1.5) {
    vec2 p = vec2(vU.x, (vU.y - 0.5) * 2.0);
    float r = length(p);
    a = pow(max(0.0, 1.0 - r), 2.2) * (0.5 + 0.06 * sin(t * 1.7));
  } else if (k < 2.5) {
    float x = max(0.0, 1.0 - abs(vU.x));
    a = (0.45 * x + 0.75 * smoothstep(0.45, 0.8, x)) * pow(max(0.0, 1.0 - vU.y), 1.1) * (0.86 + 0.14 * sin(vU.y * 40.0 - t * 2.0));
    col = mix(col, vec3(1.0), 0.4 * smoothstep(0.5, 0.9, x)) * (1.0 + uHdr * 0.35);
    add = 0.3;
  } else if (k < 3.5) {
    float r = length(vU);
    a = pow(max(0.0, 1.0 - r), 1.7) * (0.55 + 0.05 * sin(t * 1.7));
  } else if (k < 4.5) {
    float x = max(0.0, 1.0 - abs(vU.x)), run = fract(vU.y * 2.0 - t * 0.22);
    a = x * smoothstep(0.0, 0.03, vU.y) * pow(max(0.0, 1.0 - vU.y), 1.2) * (0.55 + 0.6 * smoothstep(0.82, 1.0, run));
    col = mix(col, vec3(1.0), 0.35 * x);
    add = 0.5;
  } else {
    float s = texture2D(uSigns, vS).r;
    if (s < 0.5) discard;
    float lit = vP.w * (0.86 + 0.14 * sin(t * 1.4));
    // cut into the stone while it is dark, full of light once it is lit
    col = k > 5.5 ? mix(vec3(0.035, 0.03, 0.045), mix(col, vec3(1.0), 0.25) * (1.0 + uHdr * 0.8), lit) : mix(col, vec3(1.0), 0.3) * (1.0 + uHdr * 0.4);
    a = k > 5.5 ? 0.8 : 0.9; add = k > 5.5 ? 0.0 : 0.35;
  }
  a *= vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
}
`;

export class GateFX {
  private A = { iPos: new Float32Array(MAX * 4), iSize: new Float32Array(MAX * 4), iCol: new Float32Array(MAX * 4), iPar: new Float32Array(MAX * 4) };
  private attrs: THREE.InstancedBufferAttribute[] = [];
  private geo = new THREE.InstancedBufferGeometry();
  private mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private signs: THREE.CanvasTexture;
  private n = 0;
  private lin = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const cv = document.createElement('canvas');
    cv.width = 16 * SIGNS.length; cv.height = 16;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    SIGNS.forEach((id, i) => drawSign(c, id, i * 16 + ((16 - SIGN) >> 1), (16 - SIGN) >> 1, 1, '#fff'));
    this.signs = new THREE.CanvasTexture(cv);
    this.signs.magFilter = THREE.NearestFilter; this.signs.minFilter = THREE.LinearFilter; this.signs.generateMipmaps = false;
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, a] of Object.entries(this.A)) {
      const at = new THREE.InstancedBufferAttribute(a, 4);
      g.setAttribute(name, at);
      this.attrs.push(at);
    }
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms(), uFogP: ENV.uFogP, uMist: ENV.uMist, uLightP: ENV.uLightP, uTime: { value: 0 }, uPx: { value: 0.002 }, uSigns: { value: this.signs } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  /** Start over with no cards; add() puts them in, done() shows them. */
  begin(): void { this.n = 0; }
  add(kind: number, x: number, y: number, z: number, w: number, h: number, turn: number, colour: number, strength: number, open = 1, sign: SignId = 'city', range = 100, lit = 0): number {
    if (this.n >= MAX) return -1;
    const i = this.n++, o = i * 4, { iPos, iSize, iCol, iPar } = this.A, c = this.lin.set(colour);
    iPos[o] = x; iPos[o + 1] = y; iPos[o + 2] = z; iPos[o + 3] = kind;
    iSize[o] = w; iSize[o + 1] = h; iSize[o + 2] = turn; iSize[o + 3] = Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 5;
    iCol[o] = c.r; iCol[o + 1] = c.g; iCol[o + 2] = c.b; iCol[o + 3] = strength;
    iPar[o] = open; iPar[o + 1] = SIGNS.indexOf(sign); iPar[o + 2] = range; iPar[o + 3] = lit;
    return i;
  }
  done(): void {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of this.attrs) a.needsUpdate = true;
  }
  /** How far a seam stands open (it widens as you step in). */
  open(card: number, v: number): void {
    if (card < 0 || this.A.iPar[card * 4] === v) return;
    this.A.iPar[card * 4] = v;
    this.attrs[3].needsUpdate = true;
  }

  frame(time: number, cam: THREE.PerspectiveCamera, height: number): void {
    if (!this.mesh.visible) return;
    const u = this.mat.uniforms;
    u.uTime.value = time;
    u.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, height);
  }
  hide(): void { this.mesh.visible = false; }

  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); this.signs.dispose(); }
}
