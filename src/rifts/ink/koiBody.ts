// The koi with a body of its own: round, thick in the back, its fins and its
// tail sheets of silk that come after it. One mesh, bent and swum in the
// vertex shader, many times over (the big one over the gate, those in the
// gardens). Painted as the dragon is: the back in dark washes, the belly bare,
// ink where it turns away from you, and wet.

import * as THREE from 'three';
import { INK_GLSL, INK_U } from './wash';

export interface Put {
  x: number; y: number; z: number; len: number;
  /** where it is going, and where its back is */
  h: readonly number[]; u: readonly number[];
  /** round its own long way */
  roll?: number;
  /** how it is bent: toward its back, toward its left */
  up?: number; left?: number;
  t: number; kind: number; seed: number; a: number;
  /** the water over it (its back may be out) */
  water?: number;
  /** seen from above on an upright sheet: how much that is pressed together */
  flat?: number;
}

const RINGS = 30, ROUND = 14, MOST = 40, END = 0.93;
const SHAPE = (s: number): number => Math.pow(Math.max(Math.sin(Math.PI * Math.pow(Math.min(1, (s + 0.004) / 0.985), 0.6)), 0), 0.72);

/** attributes: where it is on the straight fish (x: 0 nose .. 1 tail), which way it looks, and what it is:
 *  kind of part, how far from its root, across it */
function build(body: boolean): THREE.InstancedBufferGeometry {
  const p: number[] = [], n: number[] = [], q: number[] = [], idx: number[] = [];
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, part: number, a: number, b: number): void => { p.push(x, y, z); n.push(nx, ny, nz); q.push(part, a, b); };
  if (body) {
    for (let i = 0; i <= RINGS; i++) {
      const s = END * Math.pow(i / RINGS, 1.7), f = i === 0 ? 0 : SHAPE(s), w = 0.101 * Math.max(f, i ? 0.20 * Math.min(1, s * 9) : 0), up = 0.116 * Math.max(f, i ? 0.27 * Math.min(1, s * 9) : 0), dn = 0.128 * Math.max(f, i ? 0.25 * Math.min(1, s * 9) : 0);
      for (let j = 0; j <= ROUND; j++) {
        // from under the belly up one side and down the other; a back that is a little sharper than the belly
        const a = (j / ROUND * 2 - 1) * Math.PI, c = Math.cos(a), d = Math.sin(a), h = c > 0 ? up : dn, y = h * (c > 0 ? c : -Math.pow(-c, 0.85)), z = w * Math.sign(d) * Math.pow(Math.abs(d), 0.86);
        const l = Math.hypot(c / Math.max(h, 0.01), d / Math.max(w, 0.01)), ds = (SHAPE(s + 0.01) - SHAPE(Math.max(0, s - 0.01))) / 0.02 * 0.11, ny = c / Math.max(h, 0.01) / l, nz = d / Math.max(w, 0.01) / l, k = Math.hypot(1, ds);
        put(s, y - 0.004, z, -ds / k, ny / k, nz / k, 0, a, 0);
      }
    }
    const W = ROUND + 1; for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) { const o = i * W + j; idx.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
  } else {
    // a fin: rays from a root line to a far line
    const fin = (part: number, rays: number, steps: number, at: (r: number, k: number) => [number, number, number], no: [number, number, number]): void => {
      const o = p.length / 3; for (let r = 0; r <= rays; r++) for (let k = 0; k <= steps; k++) { const [x, y, z] = at(r / rays, k / steps); put(x, y, z, ...no, part, k / steps, r / rays); }
      for (let r = 0; r < rays; r++) for (let k = 0; k < steps; k++) { const i = o + r * (steps + 1) + k; idx.push(i, i + 1, i + steps + 1, i + 1, i + steps + 2, i + steps + 1); }
    };
    const round = (r: number): number => Math.pow(Math.sin(Math.PI * (0.12 + 0.80 * r)), 0.55);
    for (const s of [-1, 1]) {
      fin(1, 7, 4, (r, k) => { const l = 0.27 * round(1 - r * 0.9) * k, an = 0.25 + 1.15 * r; return [0.245 + 0.035 * r + Math.sin(an) * l * 0.9, -0.052 - 0.035 * k, s * (0.082 + Math.cos(an) * l)]; }, [0, 1, 0]);
      fin(2, 5, 3, (r, k) => { const l = 0.125 * round(1 - r * 0.9) * k, an = 0.45 + 0.95 * r; return [0.535 + 0.03 * r + Math.sin(an) * l, -0.088 - 0.03 * k, s * (0.045 + Math.cos(an) * l * 0.8)]; }, [0, 1, 0]);
      // the tail: two sheets that lean away from each other, forked
      fin(4, 12, 6, (r, k) => { const v = r * 2 - 1, L = 0.47 * (0.50 + 0.48 * Math.pow(Math.abs(v), 1.15)), h = (0.022 + 0.25 * k * (0.35 + 0.65 * Math.sqrt(k))) * v; return [0.895 + L * k, h * 0.92 + 0.004, s * (0.006 + Math.abs(h) * 0.36 + 0.02 * k)]; }, [0, 0.3, s * 0.95]);
    }
    fin(3, 10, 3, (r, k) => { const x = 0.315 + 0.30 * r, h = 0.105 * Math.pow(Math.sin(Math.PI * Math.pow(0.03 + 0.95 * r, 0.42)), 0.7); return [x + 0.05 * k, 0.104 * Math.max(SHAPE(x), 0.2) + h * k, 0]; }, [0, 0, 1]);
    fin(5, 5, 3, (r, k) => [0.715 + 0.05 * r + 0.07 * k, -0.062 - 0.085 * k * (1 - 0.55 * r) + 0.012 * r, 0], [0, 0, 1]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(idx);
  return g;
}

const VERT = /* glsl */ `
attribute vec3 aPart;
attribute vec4 iAt;   // x, y, z, how long
attribute vec4 iHead; // where it is going, where its tail is
attribute vec4 iBack; // where its back is, alpha
attribute vec4 iBend; // toward its back, toward its left, kind, seed
attribute vec4 iWet;  // the water over it, how flat it lies on its sheet (0: not at all)
varying vec3 vP, vN, vPart, vW; varying vec4 vI; varying vec2 vU;
void main() {
  vec3 p = position, n = normal; float s = p.x, t = iHead.w, part = aPart.x;
  // what hangs on it has a life of its own
  if (part > 0.5) {
    float k = aPart.y;
    if (part < 2.5) { float f = sin(t * 0.55 + (part > 1.5 ? 1.4 : 0.0) - k * 0.9) * 0.5 + 0.15; p.y += f * k * (part > 1.5 ? 0.05 : 0.10); p.x += 0.05 * k * sin(t * 0.55 + 1.0); }
    else if (part > 3.5 && part < 4.5) { p.z += sin(t * 1.0 - k * 2.6 - 0.6) * 0.055 * k * k; p.y *= 1.0 + 0.10 * k * sin(t * 0.5 - k); }
    else p.z += sin(t - s * 5.2 - k) * 0.02 * k;
  }
  float wave = smoothstep(0.14, 1.1, s) * 0.105 * sin(s * 5.2 - t);
  p.z += wave; 
  // along an arc: nothing at the middle, its ends round it
  vec2 b = iBend.xy; float k = length(b), u = s - 0.45, an = k * u; vec2 d = k < 0.01 ? vec2(1.0, 0.0) : b / k, e = vec2(-d.y, d.x);
  vec2 yz = p.yz, nn = n.yz; float r = dot(yz, d), q = dot(yz, e), m = dot(nn, d);
  float x = k < 0.01 ? -u : -sin(an) / k, off = k < 0.01 ? 0.0 : (1.0 - cos(an)) / k;
  vec3 c = vec3(x + sin(an) * r, d * (off + cos(an) * r) + e * q), N = vec3(-n.x * cos(an) + sin(an) * m, d * (cos(an) * m + n.x * sin(an)) + e * dot(nn, e));
  vec3 H = iHead.xyz, U = iBack.xyz, L = cross(U, H);
  vec3 w = (H * c.x + U * c.y + L * c.z) * iAt.w; vec3 wn = normalize(H * N.x + U * N.y + L * N.z);
  if (iWet.y > 0.0) { w.y *= iWet.y; w.z *= 0.6; }
  w += iAt.xyz;
  vP = position; vN = wn; vPart = aPart; vW = w; vI = vec4(iBend.z, iBend.w, iBack.w, iWet.x); vU = vec2(iWet.y, iAt.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vP, vN, vPart, vW; varying vec4 vI; varying vec2 vU;
${INK_GLSL}
const vec3 RED = vec3(0.74, 0.060, 0.022), MILK = vec3(0.93, 0.90, 0.83);
float blob(vec2 p, vec2 c, vec2 r, float n) { return 1.0 - smoothstep(0.90, 1.03, length((p - c) / r) + n); }
void main() {
  float kind = vI.x, seed = vI.y, a = vI.z, s = vP.x; vec3 v = normalize(cameraPosition - vW), n = normalize(vN), c;
  float g = inkGrain(vec2(s * 7.0 + seed * 3.1, vPart.y * 2.1 + seed));
  // the light comes from over you; on an upright sheet from in front of it
  vec3 sun = vU.x > 0.0 ? normalize(vec3(-0.25, 0.45, 0.85)) : normalize(vec3(-0.35, 0.85, 0.42));
  if (vPart.x < 0.5) {
    float th = vPart.y, R = 0.108 * max(0.25, smoothstep(0.0, 0.16, s) * smoothstep(1.05, 0.5, s) + 0.1), q = th * R, top = cos(th); vec2 m = vec2(s, q); float no = 0.10 * g, red;
    if (kind > 0.5 && kind < 1.5) {
      // the one the child painted. These marks are its name: a cap to one side, two saddles, five drops of ink
      red = max(blob(m, vec2(0.085, 0.040), vec2(0.075, 0.080), no), max(blob(m, vec2(0.325, 0.022), vec2(0.130, 0.170), no), blob(m, vec2(0.61, 0.026), vec2(0.135, 0.125), no)));
      red = max(red, max(blob(m, vec2(0.195, 0.105), vec2(0.06, 0.07), no), blob(m, vec2(0.81, -0.004), vec2(0.045, 0.05), no)));
    } else red = kind > 1.5 ? 0.0 : smoothstep(-0.62, -0.30, top + 0.16 * g);
    vec3 base = kind > 1.5 ? mix(vec3(0.34, 0.29, 0.23), SOOT * 1.6, smoothstep(-0.4, 0.5, top + 0.1 * g)) : mix(MILK, RED, red);
    // washes: dark along the back, one beside the other, and the belly left bare
    float back = smoothstep(-0.05, 0.95, top + 0.14 * g); base = mix(base, mix(vec3(0.19, 0.215, 0.24), RED * 0.42, red), back * (kind > 1.5 ? 0.0 : mix(0.56, 0.52, red)));
    base *= mix(vec3(1.0), vec3(0.78, 0.83, 0.88), smoothstep(-0.1, -0.9, top) * 0.35);
    if (kind > 0.5 && kind < 1.5) {
      float ink = max(blob(m, vec2(0.455, -0.065), vec2(0.036, 0.034), no * 2.0), max(blob(m, vec2(0.50, -0.030), vec2(0.018, 0.02), no * 2.0), blob(m, vec2(0.70, 0.004), vec2(0.030, 0.03), no * 2.0)));
      ink = max(ink, max(blob(m, vec2(0.775, 0.040), vec2(0.026, 0.024), no * 2.0), blob(m, vec2(0.47, 0.11), vec2(0.026, 0.03), no * 2.0))); base = mix(base, SOOT * 1.3, ink * 0.92);
    }
    // round: a light side and one in shadow
    float l = dot(n, sun) * 0.5 + 0.5; c = base * (0.50 + 0.62 * smoothstep(0.10, 0.92, l));
    // scales: little hooks of ink, each with a wet rim; none on the head nor under the belly
    vec2 h = vec2(s * 31.0, th * 4.4); h.x += 0.5 * mod(floor(h.y), 2.0); vec2 f = fract(h) - 0.5; float sc = smoothstep(0.20, 0.27, s) * (1.0 - smoothstep(0.80, 0.9, s)) * smoothstep(-0.75, -0.2, top), d = length(f * vec2(1.0, 0.85));
    float hook = (1.0 - smoothstep(0.03, 0.10, abs(d - 0.43))) * step(f.x, 0.10); c = mix(c, mix(SOOT * 2.2, RED * 0.30, red), hook * sc * 0.42);
    float tilt = (f.x * 0.5 + f.y * 0.25) * sc; vec3 hv = normalize(sun + v); float wet = pow(max(dot(normalize(n + tilt * 0.35 * v.yzx), hv), 0.0), 46.0); c += vec3(1.0, 0.98, 0.92) * wet * (0.55 + 0.25 * sc) * (1.0 - 0.6 * hook);
    // the plate of the gills, the mouth, the line along its side
    c = mix(c, SOOT * 1.5, (1.0 - smoothstep(0.002, 0.008, abs(s - 0.185 - 0.018 * cos(th * 1.5)))) * smoothstep(0.5, 0.9, abs(th)) * smoothstep(2.6, 2.0, abs(th)) * 0.7);
    c = mix(c, SOOT * 1.8, (1.0 - smoothstep(0.02, 0.07, abs(abs(th) - 1.95 + s * 2.0))) * step(s, 0.035) * 0.8);
    c = mix(c, SOOT * 2.0, (1.0 - smoothstep(0.01, 0.05, abs(abs(th) - 1.50))) * sc * 0.16);
    // the eye: a gold ring, a wet point
    float ey = length(vec2(s - 0.092, (abs(th) - 1.18) * 0.062)); c = mix(c, vec3(0.62, 0.43, 0.14), 1.0 - smoothstep(0.0175, 0.020, ey)); c = mix(c, SOOT * 0.5, max(1.0 - smoothstep(0.0115, 0.0135, ey), (1.0 - smoothstep(0.0015, 0.0035, abs(ey - 0.0195))) * 0.9));
    c = mix(c, vec3(1.0), 1.0 - smoothstep(0.003, 0.0045, length(vec2(s - 0.088, (abs(th) - 1.10) * 0.062))));
    // and the brush that goes round it, now full and now dry
    float edge = dot(n, v), run = 0.5 + 0.5 * sin(s * 11.0 + seed + sign(th) * 1.3); c = mix(c, SOOT, smoothstep(0.30 + 0.12 * run, 0.10 + 0.10 * run, edge + 0.05 * g) * (0.62 + 0.3 * run) * smoothstep(0.0, 0.05, s));
  } else {
    // silk: bare at the root, rays in it, gone in threads at the end
    float k = vPart.y, r = vPart.z, rays = vPart.x > 3.5 && vPart.x < 4.5 ? 15.0 : vPart.x > 2.5 ? 12.0 : 9.0, ray = 0.5 + 0.5 * sin(r * rays * 6.2832 + 0.6 * g + k * 0.6), cut = 0.80 + 0.17 * ray + 0.05 * g;
    vec3 silk = kind > 1.5 ? vec3(0.16, 0.15, 0.14) : kind > 0.5 ? MILK * 0.98 : mix(RED * 1.3, MILK, 0.25 * k);
    c = silk * (0.70 + 0.34 * abs(dot(n, sun))); c = mix(c, kind > 0.5 ? SOOT * 2.6 : RED * 0.4, smoothstep(0.60, 0.95, 1.0 - ray) * (0.50 - 0.28 * k));
    if (kind > 0.5 && kind < 1.5) { c = mix(c, RED, (1.0 - smoothstep(0.0, 0.5, k + 0.2 * g)) * (vPart.x > 2.5 && vPart.x < 4.5 ? 0.75 : 0.25)); c = mix(c, SOOT * 1.6, blob(vec2(k, r), vec2(0.42, 0.3), vec2(0.20, 0.10), 0.1 * g) * (vPart.x < 1.5 ? 0.8 : 0.0)); }
    a *= (1.0 - smoothstep(cut - 0.10, cut, k)) * mix(0.96, 0.50, k) * (0.72 + 0.28 * (1.0 - ray));
    float rim = min(r, 1.0 - r); c = mix(c, SOOT * 1.6, (1.0 - smoothstep(0.0, 0.035, rim)) * 0.55);
  }
  // what is under water has the water's colour on it, the more the deeper
  float deep = vI.w - vW.y; if (deep > 0.0) { c = mix(c, vec3(0.075, 0.10, 0.11), min(0.74, 0.24 + deep * 1.3)); c += vec3(0.5) * (1.0 - smoothstep(0.0, 0.022, deep)) * (vPart.x < 0.5 ? 1.0 : 0.3); }
  if (a < 0.02) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

export class KoiBody {
  readonly root = new THREE.Group();
  private n = 0;
  private a: THREE.InstancedBufferAttribute[] = [];
  private geo: THREE.InstancedBufferGeometry[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  constructor(order: number) {
    this.a = ['iAt', 'iHead', 'iBack', 'iBend', 'iWet'].map(() => { const q = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); q.setUsage(THREE.DynamicDrawUsage); return q; });
    for (const body of [true, false]) {
      const g = build(body); ['iAt', 'iHead', 'iBack', 'iBend', 'iWet'].forEach((n, i) => g.setAttribute(n, this.a[i])); g.instanceCount = 0;
      const x = new THREE.ShaderMaterial({ uniforms: { ...INK_U }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: body, side: body ? THREE.FrontSide : THREE.DoubleSide });
      const m = new THREE.Mesh(g, x); m.frustumCulled = false; m.renderOrder = order + (body ? 0 : 1); this.geo.push(g); this.mats.push(x); this.root.add(m);
    }
  }
  begin(): void { this.n = 0; }
  put(o: Put): void {
    if (this.n >= MOST) return;
    const i = this.n++ * 4, [p, h, b, d, w] = this.a, r = o.roll ?? 0, c = Math.cos(r), s = Math.sin(r), [hx, hy, hz] = o.h, [ux, uy, uz] = o.u, lx = uy * hz - uz * hy, ly = uz * hx - ux * hz, lz = ux * hy - uy * hx;
    p.array.set([o.x, o.y, o.z, o.len], i); h.array.set([hx, hy, hz, o.t], i); b.array.set([ux * c + lx * s, uy * c + ly * s, uz * c + lz * s, o.a], i);
    const up = o.up ?? 0, left = o.left ?? 0; d.array.set([up * c + left * s, left * c - up * s, o.kind, o.seed], i); w.array.set([o.water ?? -999, o.flat ?? 0, 0, 0], i);
  }
  end(): void { for (const g of this.geo) g.instanceCount = this.n; this.root.visible = this.n > 0; if (this.n) for (const q of this.a) q.needsUpdate = true; }
  dispose(): void { this.root.removeFromParent(); for (const g of this.geo) g.dispose(); for (const m of this.mats) m.dispose(); }
}
