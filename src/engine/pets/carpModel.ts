// The ink carp's line: a round little fish somebody painted with three strokes,
// a long one that leaps, and the dragon it always was.

import type { Entity } from '../EntityManager';
import { mix, type Coat, type Face, type Joints, type Paint } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, blob, type Model } from '../mobs/parts';

/** ink from thick to thin, the paper, the painter's red seal, and gold leaf */
const INK = ['#15181d', '#23282f', '#3b434d', '#6b7680'], PAPER = '#efe9dc', SEAL = '#b8382b', GOLD = '#d8a548';

/** A fin as a brush leaves it: thick at the root, torn into hairs at the end. */
function brush(f: Face, root: 'x' | 'y' = 'x', hue = INK): void {
  const long = root === 'x' ? f.w : f.h, wide = root === 'x' ? f.h : f.w;
  for (let i = 0; i < long; i++) for (let j = 0; j < wide; j++) {
    const k = i / Math.max(1, long - 1), hair = (j * 7 + 3) % 5, x = root === 'x' ? i : j, y = root === 'x' ? j : i;
    if (k > 0.45 + hair * 0.13) f.clear(x, y); else f.p(k < 0.25 ? hue[0] : k < 0.55 ? hue[1 + (j & 1)] : hue[2 + ((i + j) & 1)], x, y);
  }
}
const fin = (root: 'x' | 'y', hue = INK): Paint => ({ a: (f) => brush(f, root, hue) });

const eye = (f: Face, x: number, y: number, s: number, iris: string, lit = false): void => {
  f.eyes(PAPER, (g) => { g.p(INK[0], x, y, s, s); if (lit) g.glow(iris, x + (s > 2 ? 1 : 0), y + (s > 2 ? 1 : 0), s > 2 ? 1 : 2, 1); else g.p('#ffffff', x, y); }, (g) => g.p(INK[2], x, y + s - 1, s, 1));
};

function fish(k: Parameters<Model>[0], big: boolean): void {
  const bw = big ? 6.4 : 6, bh = big ? 7 : 6, bd = big ? 13 : 7, y = big ? 2.6 : 2, mid = y + bh * 0.5, z0 = -bd / 2;
  const hide: Coat = { base: PAPER, alt: '#d8d0c0', rate: 0.12, belly: '#fbf7ee', bellyUp: 0.3, top: big ? '#c9c4b8' : '#ded7c8', noise: 0.05 };
  k.bone('root', null, 0, y, 0).bone('body', 'root', 0, mid, 0);
  k.box('body', 0, y, 0, bw, bh, bd, hide, {
    s: (f) => {
      // two loaded strokes over the flank, their edges bleeding
      blob(f, INK[2], f.w * 0.36, 1.6, f.w * 0.27, 2.4); blob(f, INK[1], f.w * 0.34, 0.9, f.w * 0.2, 1.7);
      blob(f, INK[2], f.w * 0.84, 2.6, f.w * 0.17, 2); blob(f, INK[0], f.w * 0.86, 2, f.w * 0.1, 1.2);
      if (big) for (let x = 2; x < f.w - 1; x += 2) f.p(GOLD, x, 3 + ((x >> 1) & 1), 1, 1); // the line along its side
    },
    t: (f) => { blob(f, INK[1], f.w * 0.5, f.h * 0.34, f.w * 0.5, f.h * 0.2); blob(f, INK[0], f.w * 0.45, f.h * 0.86, f.w * 0.5, f.h * 0.14); },
  });
  k.box('body', 0, y + 0.8, z0 + bd + 0.8, bw - 1.8, bh - 2, 2.4, hide, { s: (f) => f.p(INK[2], 0, 0, f.w, 1) });
  // the head, a seal stamped on its brow
  k.bone('head', 'body', 0, mid, z0 + 0.4);
  k.box('head', 0, y + 0.5, z0 - 1.4, bw - 0.6, bh - 1, 3.6, hide, {
    f: (f) => { f.p('#c8a596', f.w / 2 - 1, f.h - 2, 2, 1); },
    t: (f) => { f.p(SEAL, f.w / 2 - 1.5, 1, 3, Math.min(3, f.h - 1)); f.p('#e0705c', f.w / 2 - 0.5, 1, 1, 1); },
  });
  k.box('head', 0, y + 1.2, z0 - 3.6, bw - 2.6, bh - 3.2, 1.4, hide, { f: (f) => f.p('#8a5a50', 1, f.h - 1, f.w - 2, 1) });
  for (const [sx, S] of SIDES) {
    k.box('head', sx * (bw / 2 - 0.5), y + bh * 0.42, z0 - 2.3, 1.4, 2.2, 2.2, PAPER, { s: (f) => eye(f, 0, 0, 2, '#fff'), f: (f) => f.eyes(PAPER, (g) => { g.p(INK[0], 0, 0, 1, 2); }, (g) => g.p(INK[2], 0, 1, 1, 1)) });
    if (big) { k.bone(`whisk${S}`, 'head', sx * 1.8, y + 1.6, z0 - 4); k.box(`whisk${S}`, sx * 2.6, y + 1, z0 - 5.6, 0.5, 0.5, 3.6, INK[1], undefined, { rot: [0, sx * -0.5, 0], key: 'wh' }); }
    k.bone(`fin${S}`, 'body', sx * bw / 2, y + 1.6, z0 + bd * 0.3, 0, 0, sx * -0.35);
    k.box(`fin${S}`, sx * (bw / 2 + (big ? 3 : 2)), y + 1.5, z0 + bd * 0.3 + 1, big ? 6 : 4, 0, big ? 5 : 4, INK[1], { t: (f) => brush(f), u: (f) => brush(f) }, { cut: true, key: `pf${S}` });
  }
  k.bone('dorsal', 'body', 0, y + bh, 0);
  k.box('dorsal', 0, y + bh - 0.4, 0.4, 0, big ? 4 : 2.6, bd * 0.66, INK[1], { s: (f) => { for (let x = 0; x < f.w; x++) { const h = Math.round(f.h * (1 - x / f.w * 0.75)); f.clear(x, 0, 1, f.h - h); f.p(x & 1 ? INK[1] : INK[2], x, f.h - h, 1, h).p(INK[0], x, f.h - 1); } } }, { cut: true });
  // tail: a stalk, then two long torn strokes
  const t0 = z0 + bd + 1.4, tl = big ? 9 : 5.5;
  k.bone('tail', 'body', 0, mid, t0).bone('tail2', 'tail', 0, mid, t0 + 2);
  k.box('tail', 0, mid - 1.2, t0 + 1, 2, 2.4, 2.6, hide, { s: (f) => f.p(INK[1], 0, 0, f.w, 1) });
  for (const s of [-1, 1]) k.box('tail2', 0, mid - (big ? 2.6 : 2), t0 + 2 + tl / 2, 0, big ? 5 : 4, tl, INK[1], { s: (f) => brush(f) }, { cut: true, rot: [s * 0.42, 0, 0], at: [0, mid, t0 + 1.6], key: `tf${s}` });
  k.box('tail2', 0, mid, t0 + 2 + tl * 0.42, big ? 6 : 4, 0, tl * 0.8, INK[2], { t: (f) => brush(f, 'y'), u: (f) => brush(f, 'y') }, { cut: true });
}

function dragon(k: Parameters<Model>[0]): void {
  const y = 6, back: Coat = { base: '#2b3139', alt: '#39424c', rate: 0.24, top: '#1b1f25', belly: PAPER, bellyUp: 0.34, noise: 0.14 };
  const scale: Paint = {
    s: (f) => { for (let x = 0; x < f.w; x++) for (let j = 1; j < f.h * 0.62; j += 2) if ((x + (j >> 1)) % 2) f.p(j < 3 ? '#454f5a' : '#59646f', x, j); f.p(GOLD, 0, Math.round(f.h * 0.62), f.w, 1); },
    t: (f) => { for (let i = 0; i < f.h; i += 2) f.p('#39424c', 1 + (i % 4 ? 1 : 0), i, f.w - 3, 1); },
  };
  k.bone('root', null, 0, y, 0).bone('body', 'root', 0, y + 4, -6);
  // the trunk: the piece that carries you, then five that follow it
  k.box('body', 0, y, -6, 10, 9, 13, back, scale);
  // a mat like a mounted scroll
  k.box('body', 0, y + 8.8, -5, 10.8, 0.7, 8, PAPER, { t: (f) => { f.p('#8c3a30', 0, 0, f.w, 1).p('#8c3a30', 0, f.h - 1, f.w, 1); blob(f, INK[2], 4, 4, 3, 1.4); blob(f, INK[1], 7, 3, 1.4, 1); f.p(SEAL, f.w - 3, f.h - 4, 2, 2); }, s: (f) => f.p('#8c3a30', 0, 0, f.w, 1) });
  const W = [9.4, 8.6, 7.4, 6, 4.4], L = [9, 9, 9, 8, 8];
  let z = 0.5, last = 'body';
  W.forEach((w, i) => {
    const id = `seg${i}`, h = w * 0.86, lo = y + 4 - h * 0.45;
    k.bone(id, last, 0, y + 4, z);
    k.box(id, 0, lo, z + L[i] / 2 - 0.4, w, h, L[i] + 0.8, back, scale);
    // a mane of brush hairs all down its back
    k.box(id, 0, lo + h - 0.4, z + L[i] / 2, 0, 4.6 - i * 0.5, L[i], INK[0], { s: (f) => { for (let x = 0; x < f.w; x++) { const n = Math.round(f.h * (0.45 + 0.5 * ((x * 5 + i * 3) % 4) / 3)); f.clear(x, 0, 1, f.h - n); f.p((x + i) % 3 ? INK[1] : INK[3], x, f.h - n, 1, 1); } } }, { cut: true });
    last = id; z += L[i];
  });
  // the end of it: strokes of a dry brush
  k.bone('tuft', last, 0, y + 4, z - 0.5);
  for (const r of [-0.5, 0, 0.5]) k.box('tuft', 0, y + 2, z + 4.5, 0, 4, 10, INK[1], { s: (f) => brush(f) }, { cut: true, rot: [r, 0, 0], at: [0, y + 4, z - 0.5], key: `tu${r}` });
  k.box('tuft', 0, y + 4, z + 4, 6, 0, 9, INK[2], { t: (f) => brush(f, 'y'), u: (f) => brush(f, 'y') }, { cut: true });

  // neck and head, held low and ahead of whoever rides
  k.bone('neck', 'body', 0, y + 5, -12, 0.18).bone('head', 'neck', 0, y + 7, -18, -0.1);
  k.box('neck', 0, y + 1, -15.5, 8, 7.4, 8.4, back, scale);
  k.box('neck', 0, y + 8, -14.6, 0, 5, 7, INK[0], { s: (f) => { for (let x = 0; x < f.w; x++) { const n = 2 + ((x * 3) % 4); f.clear(x, 0, 1, f.h - n); f.p(INK[3], x, f.h - n); } } }, { cut: true });
  k.box('head', 0, y + 3, -21, 8.6, 7, 7, back, { t: (f) => f.p(SEAL, f.w / 2 - 1.5, 1, 3, 3).p('#e0705c', f.w / 2 - 0.5, 2, 1, 1) });
  k.box('head', 0, y + 3.4, -27, 6, 4, 6.4, back, { f: (f) => f.p(INK[0], 1, 1, 1, 1).p(INK[0], f.w - 2, 1, 1, 1), s: (f) => f.p(PAPER, 1, f.h - 1, 1, 1).p(PAPER, 4, f.h - 1, 1, 1), t: (f) => f.p('#454f5a', 1, 0, f.w - 2, 2) });
  k.box('head', 0, y + 7, -29.4, 4, 1.6, 2, '#39424c');
  k.bone('jaw', 'head', 0, y + 3.4, -20);
  k.box('jaw', 0, y + 1.8, -24.6, 5.4, 1.8, 9.6, back, { s: (f) => f.p(PAPER, 1, 0, 1, 1).p(PAPER, 3, 0, 1, 1), t: (f) => f.p('#a84a3e', 1, 1, f.w - 2, f.h - 2) });
  // a beard of ink under the chin
  k.box('jaw', 0, y - 1.4, -26, 0, 3.6, 5, INK[0], { s: (f) => brush(f, 'y') }, { cut: true });
  for (const [sx, S] of SIDES) {
    k.box('head', sx * 4, y + 6.4, -21.8, 1.6, 2.6, 3.4, '#39424c', { s: (f) => eye(f, 0, 0, 3, '#ffe08a', true), f: (f) => f.eyes(INK[2], (g) => g.glow('#ffe08a', 0, 1, 1, 1)) });
    k.box('head', sx * 4.2, y + 8.8, -21, 2, 1, 5, INK[0], undefined, { rot: [0.2, 0, sx * -0.2], key: 'brow' });
    // antlers, two strokes each
    k.bone(`horn${S}`, 'head', sx * 2.4, y + 9.6, -18.4);
    k.box(`horn${S}`, sx * 2.8, y + 9.4, -16.6, 1.3, 1.3, 8, GOLD, { s: (f) => f.p('#f1cf80', 0, 0, f.w, 1) }, { rot: [0.55, sx * 0.25, 0], key: 'h1' });
    k.box(`horn${S}`, sx * 4.2, y + 10.4, -15.4, 1, 1, 4.6, mix(GOLD, PAPER, 0.3), undefined, { rot: [1.1, sx * 0.5, 0], key: 'h2' });
    k.bone(`whisk${S}`, 'head', sx * 2.6, y + 5.2, -29).bone(`whisk2${S}`, `whisk${S}`, sx * 6, y + 5.2, -25);
    k.box(`whisk${S}`, sx * 4.4, y + 5, -27, 0.6, 0.6, 6, INK[1], undefined, { rot: [0, sx * 0.75, 0], key: 'w1' });
    k.box(`whisk2${S}`, sx * 6.8, y + 5.1, -20.6, 0.4, 0.4, 9, INK[2], undefined, { rot: [0, sx * 0.18, 0], key: 'w2' });
    // cheek hair, and four short legs that trail
    k.box('head', sx * 4.6, y + 3, -16.4, 0, 6, 6, INK[0], { s: (f) => brush(f) }, { cut: true, rot: [0, sx * 0.45, 0], key: 'ck' });
    for (const [end, bone, lz, lx] of [['F', 'body', -9, 5], ['B', 'seg1', 14, 4]] as const) {
      k.bone(`leg${end}${S}`, bone, sx * lx, y + 2, lz, 0.9);
      k.box(`leg${end}${S}`, sx * (lx + 0.6), y - 3, lz, 2.4, 5.6, 2.8, back, undefined, { key: 'lg' });
      k.box(`leg${end}${S}`, sx * (lx + 0.6), y - 5.6, lz - 0.8, 3.2, 2.8, 3.4, '#39424c', { f: (f) => { for (let x = 0; x < f.w; x += 2) f.p(GOLD, x, f.h - 2, 1, 2); } }, { key: 'pw' });
      k.box(`leg${end}${S}`, sx * (lx + 0.8), y - 4, lz + 3.4, 0, 3.4, 4, INK[1], { s: (f) => brush(f) }, { cut: true, key: 'hr' });
    }
  }
}

export const carp: Model = (k, v) => {
  if (v >= 2) dragon(k); else fish(k, v === 1);
  return { legLen: 0.3 };
};

const { sin, cos, max, min, abs } = Math;
/** Swims through air as through water; the dragon runs a wave down its length. */
export function carpPose(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, sp = Math.hypot(e.vel.x, e.vel.z), go = min(1, sp / 5), hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * Math.PI) : 0;
  x.beat += dt * (2.2 + go * 5);
  const b = x.beat, u = J.head.userData, asleep = x.act === 'sleep' ? 0.35 : 1;
  if (e.variant >= 2) {
    const amp = (0.12 + go * 0.05) * asleep;
    for (let i = 0; i < 5; i++) J[`seg${i}`].rotation.set(sin(b * 0.8 - i * 0.95) * amp * (0.7 + i * 0.14) - x.pitch * 0.2, sin(b * 0.5 - i * 0.8) * amp * 0.9 - x.roll * 0.12, 0);
    J.tuft.rotation.set(sin(b * 0.8 - 4.9) * 0.3, sin(b * 0.5 - 4) * 0.3, 0);
    J.neck.rotation.set(J.neck.r0.x - sin(b * 0.8 + 0.7) * 0.05 + hit * 0.3, (u.ly ?? 0) * 0.3 - x.roll * 0.2, 0);
    J.head.rotation.set(J.head.r0.x + (u.lx ?? 0) * 0.5 - hit * 0.5, (u.ly ?? 0) * 0.5, 0);
    J.jaw.rotation.x = -(0.05 + hit * 0.6 + (x.voice > 0 ? 0.45 : 0) + max(0, sin(t * 0.7) - 0.9) * 2);
    J.hornL.rotation.z = sin(t) * 0.01;
    for (const [s, S] of [[-1, 'L'], [1, 'R']] as const) {
      J[`whisk${S}`].rotation.set(sin(b * 0.6 + s) * 0.12, s * 0.1 + sin(b * 0.45) * 0.1, 0);
      J[`whisk2${S}`].rotation.set(sin(b * 0.6 - 1 + s) * 0.22, sin(b * 0.45 - 1) * 0.25 - s * go * 0.3, 0);
      J[`legF${S}`].rotation.x = J[`legF${S}`].r0.x + go * 0.35 + sin(b * 0.8 + s) * 0.2; J[`legB${S}`].rotation.x = J[`legB${S}`].r0.x + go * 0.35 + cos(b * 0.8 + s) * 0.2;
    }
    J.root.position.y = J.root.p0.y + sin(b * 0.8) * 0.05 * asleep;
    J.body.rotation.set(x.pitch + sin(b * 0.8 + 0.9) * 0.04, 0, x.roll);
    return;
  }
  const amp = (0.2 + go * 0.25) * asleep, s = sin(b * 1.5);
  J.body.rotation.set(x.pitch - hit * 0.3, s * amp * 0.25, x.roll);
  J.tail.rotation.y = sin(b * 1.5 - 0.9) * amp; J.tail2.rotation.y = sin(b * 1.5 - 1.7) * amp * 1.7;
  J.head.rotation.set((u.lx ?? 0) * 0.4 + hit * 0.4, -s * amp * 0.3 + (u.ly ?? 0) * 0.4, 0);
  const f = sin(t * (3 + go * 4)) * 0.3;
  J.finL.rotation.z = J.finL.r0.z - 0.1 - f; J.finR.rotation.z = J.finR.r0.z + 0.1 + f;
  J.dorsal.rotation.z = s * 0.1;
  if (J.whiskL) { J.whiskL.rotation.y = 0.2 + s * 0.2; J.whiskR.rotation.y = -0.2 + s * 0.2; }
  J.root.position.y = J.root.p0.y + abs(sin(t * 1.4)) * 0.03;
}
