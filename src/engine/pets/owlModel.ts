// The clockwork owl: a walnut-and-brass owlet with cogs for eyes, one with a
// dial on its belly and a bell at its throat, and one that has put the
// keeper's armour back on, a great wheel turning behind its shoulders.

import type { Entity } from '../EntityManager';
import type { Coat, Face, Joints } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, type Model } from '../mobs/parts';

const WOOD: Coat = { base: '#7a5236', alt: '#64412a', rate: 0.26, top: '#8d6242', belly: '#d9bd8c', bellyUp: 0.2, noise: 0.13 };
const BRASS: Coat = { base: '#c9963e', alt: '#a97828', rate: 0.2, top: '#e6bb62', noise: 0.1 };
const IRON: Coat = { base: '#4c5560', alt: '#3d454f', rate: 0.22, top: '#66717d', noise: 0.1 };
const LAMP = '#ffd884', HOT = '#fff4cc', DARK = '#2a1d16';

/** A cog seen flat: teeth round a rim, spokes, a hub. */
function cog(f: Face, rim = '#e6bb62', dark = '#8a5f1e'): void {
  const c = (f.w - 1) / 2, r = f.w / 2;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const u = x - c, v = y - c, d = Math.hypot(u, v), a = Math.atan2(v, u);
    const tooth = d <= r && (d <= r - 1 || Math.cos(a * 8) > 0.1), hole = f.w > 7 && d > r * 0.32 && d < r * 0.62 && Math.abs(Math.sin(a * 2)) > 0.35;
    if (!tooth || hole) f.clear(x, y); else f.p(d < r * 0.32 || (d > r * 0.62 && d < r - 1) ? rim : dark, x, y);
  }
}
/** An eye that is a lamp behind a toothed ring. */
function lampEye(f: Face): void {
  const n = f.w;
  f.eyes('#8a5f1e', (g) => {
    g.glow(LAMP, 0, 0, n, n).glow(HOT, 1, 0, 1, 2).p('#8a5f1e', 0, 0).p('#8a5f1e', n - 1, 0).p('#8a5f1e', 0, n - 1).p('#8a5f1e', n - 1, n - 1);
    g.p(DARK, n >> 1, n >> 1, n > 4 ? 2 : 1, n > 4 ? 2 : 1);
  }, (g) => { g.p('#a97828', 0, 0, n, n).p('#64412a', 0, n >> 1, n, 1); });
}
const plumes = (f: Face): void => { for (let y = 1; y < f.h; y += 2) for (let x = (y >> 1) & 1; x < f.w; x += 2) f.p('#a5784e', x, y); };
const quills = (f: Face, metal: boolean): void => { for (let x = 0; x < f.w; x++) { const n = f.h - ((x * 5) % 3); f.clear(x, n, 1, f.h - n); f.p(metal ? (x & 1 ? '#c9963e' : '#e6bb62') : x & 1 ? '#5a3a25' : '#8d6242', x, f.h * 0.4 | 0, 1, n - (f.h * 0.4 | 0)); f.p(metal ? '#8a5f1e' : '#d9bd8c', x, n - 1); } };

export const owl: Model = (k, v) => {
  const n = Math.max(0, Math.min(2, v)), W = [7, 9, 13][n], H = [6.6, 9.6, 13][n], D = [6, 7.6, 10][n], legs = [1.4, 2, 3][n], y = legs, z0 = -D / 2, old = n === 2;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, y + H * 0.4, 0);
  k.box('body', 0, y, 0, W, H, D, WOOD, { f: (f) => { f.p('#d9bd8c', 1, 1, f.w - 2, f.h - 2); plumes(f); }, s: plumes, b: plumes });
  k.box('body', 0, y - 0.3, 0, W + 0.6, 1, D + 0.6, BRASS);
  // the tail: a pendulum plate
  k.bone('tail', 'body', 0, y + 1.6, -z0 - 0.4, 0.5);
  k.box('tail', 0, y + 1, -z0 + [1.6, 2.4, 4][n], W * 0.5, 0.8, [4, 5.4, 9][n], old ? BRASS : WOOD, { t: (f) => { for (let x = 1; x < f.w; x += 2) f.p('#64412a', x, 1, 1, f.h - 1); } });

  // the head: wide, with a cog round either eye
  const hw = W + [0.8, 0.6, -1][n], hh = [5.4, 6.4, 7.6][n], hd = D - 0.4, hy = y + H - 0.4;
  k.bone('head', 'body', 0, hy, 0);
  k.box('head', 0, hy, 0, hw, hh, hd, WOOD, { f: (f) => f.p('#d9bd8c', 0, 1, f.w, f.h - 1), s: plumes, b: plumes });
  const e = [4, 4, 5][n], ex = hw / 2 - e / 2 - (n ? 0.1 : 0), ey = hy + hh - e - [0.9, 1, 1.4][n];
  for (const [sx, S] of SIDES) {
    k.bone(`eye${S}`, 'head', sx * ex, ey + e / 2, -hd / 2 - 0.6);
    k.box(`eye${S}`, sx * ex, ey - 1, -hd / 2 - 0.3 + sx * 0.08, e + 2, e + 2, 0, BRASS, { f: (f) => cog(f), b: (f) => cog(f) }, { cut: true });
    k.box('head', sx * ex, ey, -hd / 2 - 0.4, e, e, 0.9, BRASS, { f: lampEye }, { key: 'eye' });
    // ear tufts are the hands of a clock
    k.bone(`ear${S}`, 'head', sx * hw * 0.36, hy + hh - 0.4, 0, 0, 0, sx * -0.4);
    k.box(`ear${S}`, sx * hw * 0.36, hy + hh - 0.6, 0, [1.4, 1.6, 2][n], [3, 4, 5.4][n], 1.2, IRON, { f: (f) => f.p('#8a95a0', 0, 0, 1, f.h) });
    k.box(`ear${S}`, sx * hw * 0.36, hy + hh + [2, 3, 4.4][n], 0, 0.8, [1.6, 2, 3][n], 0.8, BRASS);
  }
  k.bone('beak', 'head', 0, ey + 0.8, -hd / 2 - 0.6);
  k.box('beak', 0, ey - 0.8, -hd / 2 - 1, [1.4, 1.8, 2.6][n], [2, 2.6, 3.4][n], [1.4, 1.8, 2.6][n], BRASS, { f: (f) => f.p('#8a5f1e', 0, f.h - 1, f.w, 1) });

  // what it wears on its front
  if (n === 0) { k.bone('gear', 'body', 0, y + 2.6, z0 - 0.4); k.box('gear', 0, y, z0 - 0.4, 5.2, 5.2, 0, BRASS, { f: (f) => cog(f), b: (f) => cog(f) }, { cut: true }); } else {
    const d = old ? 8 : 6, cy = y + H * 0.44;
    k.box('body', 0, cy - d / 2, z0 - 0.3, d, d, 1, BRASS, { f: (f) => { f.p('#f4ead0', 1, 1, f.w - 2, f.h - 2); const m = f.w - 2, h = f.w >> 1; for (const [x, q] of [[h - 1, 1], [h, 1], [h - 1, m], [h, m]]) f.p('#7a5236', x, q); f.p('#7a5236', 1, h - 1, 1, 2).p('#7a5236', m, h - 1, 1, 2); } });
    k.bone('hour', 'body', 0, cy, z0 - 1).bone('minute', 'body', 0, cy, z0 - 1.1);
    k.box('hour', 0, cy - 0.3, z0 - 1, 0.8, d * 0.3, 0.3, IRON).box('minute', 0, cy - 0.3, z0 - 1.2, 0.6, d * 0.44, 0.3, '#9c3a2a');
    // the bell at its throat
    k.bone('bell', 'body', 0, y + H - 0.6, z0 - 1);
    k.box('bell', 0, y + H - [0, 3.4, 3.6][n], z0 - 1.4, [0, 2.6, 3.6][n], [0, 2.4, 3][n], [0, 2.4, 3][n], BRASS, { a: (f) => f.p('#fff0b8', 0, 0, 1, 1) }).box('bell', 0, y + H - [0, 4, 4.4][n], z0 - 1.4, 1, 1, 1, DARK);
  }

  for (const [sx, S] of SIDES) {
    const wx = sx * (W / 2 + 0.2), wl = [6, 8.6, 13][n], wd = [4, 5, 8][n];
    k.bone(`wing${S}`, 'body', wx, y + H * 0.82, 0);
    k.box(`wing${S}`, wx + sx * wl * 0.3, y + H * 0.82 - 0.6, 0.3, wl * 0.62, 1.1, wd, old ? BRASS : WOOD, { t: (f) => { for (let i = 1; i < f.h; i += 2) f.p(old ? '#8a5f1e' : '#64412a', 0, i, f.w, 1); } }, { key: 'wi' });
    k.box(`wing${S}`, wx + sx * wl * 0.3, y + H * 0.82 - 0.4, 0.3 + wd * 0.6, wl * 0.62, 0, wd * 0.9, WOOD, { t: (f) => quills(f, old), u: (f) => quills(f, old) }, { cut: true, key: 'wq' });
    k.bone(`tip${S}`, `wing${S}`, wx + sx * wl * 0.58, y + H * 0.82, 0.3);
    k.box(`tip${S}`, wx + sx * wl * 0.8, y + H * 0.82 - 0.5, 0.6, wl * 0.5, 0.9, wd * 0.8, old ? BRASS : WOOD, undefined, { key: 'ti' });
    k.box(`tip${S}`, wx + sx * wl * 0.8, y + H * 0.82 - 0.4, 0.6 + wd * 0.55, wl * 0.5, 0, wd * 0.9, WOOD, { t: (f) => quills(f, old), u: (f) => quills(f, old) }, { cut: true, key: 'tq' });
    k.bone(`leg${S}`, 'root', sx * W * 0.24, legs, 0);
    k.box(`leg${S}`, sx * W * 0.24, 0, 0, 1.2, legs + 0.4, 1.2, BRASS, undefined, { key: 'lg' }).box(`leg${S}`, sx * W * 0.24, 0, -1.2, [2, 2.6, 3.6][n], 0.8, [2.6, 3.2, 4.4][n], IRON, undefined, { key: 'ft' });
    if (old) k.box('body', sx * (W / 2 - 0.6), y + H - 3.4, 0, 4.4, 4, D + 1.6, IRON, { a: (f) => f.p('#c9963e', 0, f.h - 1, f.w, 1), t: (f) => f.p('#8a95a0', 1, 1, 1, f.h - 2) }, { key: 'sh' });
  }
  if (old) {
    // breastplate, a crest of brass, and the great wheel at its back
    k.box('body', 0, y + H * 0.02, z0 + 0.6, W + 1, H * 0.2, D * 0.7, IRON, { a: (f) => f.p('#c9963e', 0, 0, f.w, 1) });
    k.box('head', 0, hy + hh - 0.4, 0.6, hw * 0.5, 1.4, hd * 0.9, IRON, { a: (f) => f.p('#c9963e', 0, 0, f.w, 1) }).box('head', 0, hy + hh + 0.6, 1, 1.6, 3.4, hd * 0.8, BRASS);
    k.bone('gear', 'body', 0, y + H * 0.8, -z0 + 1);
    k.box('gear', 0, y + H * 0.8 - 11, -z0 + 1, 22, 22, 0, BRASS, { f: (f) => cog(f), b: (f) => cog(f) }, { cut: true });
    k.box('gear', 0, y + H * 0.8 - 1.5, -z0 + 1, 3, 3, 1.6, IRON);
  }
  return { legLen: 0.2 };
};

const { sin, cos, max, min } = Math;
/** Wings beat only while it is in the air; the wheels never stop. `x.beat` holds the hour. */
export function owlPose(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, sit = x.act === 'perch' || x.act === 'sleep' || e.sitting, u = J.head.userData, asleep = x.act === 'sleep';
  x.rest += ((sit ? 1 : 0) - x.rest) * min(1, 6 * dt);
  const r = x.rest, rate = [11, 9, 6.5][e.variant] ?? 9, f = sin(t * rate), g = sin(t * rate - 0.9), hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * Math.PI) : 0, warn = x.flick > 9 ? min(1, (x.flick - 9) * 2) : 0;
  const open = 1 - r + warn;
  J.wingL.rotation.set(0, r * 0.9, -(f * 0.62 + 0.1) * open + r * 1.12 * (1 - warn)); J.wingR.rotation.set(0, -r * 0.9, (f * 0.62 + 0.1) * open - r * 1.12 * (1 - warn));
  J.tipL.rotation.z = -g * 0.5 * open + r * 0.2; J.tipR.rotation.z = g * 0.5 * open - r * 0.2;
  J.root.position.y = J.root.p0.y - f * 0.05 * (1 - r);
  J.body.rotation.set((1 - r) * (x.pitch - 0.25) - hit * 0.4 + sin(t * 1.7) * 0.02, 0, x.roll * (1 - r));
  // an owl turns its head much further than it should
  const far = Math.max(0, sin(t * 0.37) - 0.86) * 7;
  J.head.rotation.set((u.lx ?? 0) * 0.6 + (1 - r) * 0.2 + (asleep ? -0.35 : 0) + hit * 0.3, (u.ly ?? 0) * 0.9 + far * 2.2 * r * (asleep ? 0 : 1), (u.lz ?? 0) + max(0, sin(t * 0.61) - 0.8) * 1.6);
  J.beak.rotation.x = x.voice > 0 || warn > 0 ? 0.35 + sin(e.age * 20) * 0.2 : 0;
  J.tail.rotation.set(J.tail.r0.x + (1 - r) * 0.3, sin(t * 2.6) * 0.16, 0);
  J.legL.rotation.x = (1 - r) * 0.9; J.legR.rotation.x = (1 - r) * 0.9;
  J.eyeL.rotation.z = asleep ? 0 : t * 0.9; J.eyeR.rotation.z = asleep ? 0 : -t * 0.9;
  if (J.gear) J.gear.rotation.z = e.variant === 2 ? t * 0.35 : -t * 1.1;
  if (J.hour) { J.hour.rotation.z = -x.beat * Math.PI * 4; J.minute.rotation.z = -x.beat * Math.PI * 48; J.bell.rotation.set(sin(t * 3) * 0.12 + warn * sin(e.age * 16) * 0.6, 0, cos(t * 2.3) * 0.12 * (1 - r)); }
  const s = x.act === 'listen' ? 1 : 0;
  J.earL.rotation.z = J.earL.r0.z + sin(t * 1.1) * 0.08 + s * sin(e.age * 9) * 0.3; J.earR.rotation.z = J.earR.r0.z - sin(t * 1.3) * 0.08 - s * sin(e.age * 9) * 0.3;
}
