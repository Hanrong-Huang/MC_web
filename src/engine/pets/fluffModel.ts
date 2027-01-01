// What ran the clockwork cat: a ball of dust from under the bed, the cat it
// makes of itself with a patched satchel on, and the big tin one with a key in
// its back that you can ride.

import type { Entity } from '../EntityManager';
import type { Coat, Face, Joints } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, legs4, type Model } from '../mobs/parts';

const DUST: Coat = { base: '#a99bb0', alt: '#c3b6c8', rate: 0.3, top: '#bcafc2', belly: '#8d7f96', bellyUp: 0.2, noise: 0.16 };
const PALE = '#e6dcea', DEEP = '#6f6279', PINK = '#e79aa6', NAVY = '#241f33';
const TIN: Coat = { base: '#c9785a', alt: '#b5654a', rate: 0.12, top: '#dd8f6c', belly: '#ead9c0', bellyUp: 0.24, noise: 0.07 };
const BRASS: Coat = { base: '#d2a24a', alt: '#b08233', rate: 0.2, top: '#ecc673', noise: 0.09 };

/** Hairs of dust standing off an edge. */
const hairs = (f: Face): void => { for (let x = 0; x < f.w; x++) { const m = Math.min(x, f.w - 1 - x), n = (m * 7 + 2) % 3; f.clear(x, 0, 1, n); f.p((m & 1) ? PALE : '#a99bb0', x, n, 1, 1); } };
const bigEye = (f: Face, x: number, y: number, w: number, h: number): void => {
  f.eyes('#8d7f96', (g) => { g.p(NAVY, x, y, w, h).p('#ffffff', x, y, Math.max(1, w - 1), 1); if (h > 2) g.p('#8f7ad0', x + w - 1, y + h - 1); }, (g) => g.p(DEEP, x, y + h - 1, w, 1));
};
const stitches = (f: Face, col = '#f4e6cf'): void => { for (let x = 0; x < f.w; x += 2) f.p(col, x, 0).p(col, x, f.h - 1); for (let y = 0; y < f.h; y += 2) f.p(col, 0, y).p(col, f.w - 1, y); };

function ball(k: Parameters<Model>[0]): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 4, 0);
  // a cube with its corners rubbed off
  k.box('body', 0, 0.8, 0, 7, 6.4, 7, DUST, { f: (f) => { bigEye(f, 1, 2, 2, 3); bigEye(f, 4, 2, 2, 3); f.p(PINK, 3, 4, 1, 1); f.p(DEEP, 3, 5, 1, 1); } });
  k.box('body', 0, 1.8, 0.2, 8.6, 4.4, 5.6, DUST).box('body', 0, 1.8, 1, 5.6, 4.4, 8, DUST).box('body', 0, 6.4, 0.2, 5, 1.6, 5, DUST);
  k.bone('tuft', 'body', 0, 7.6, 0);
  for (const r of [0.3, 1.4, 2.5]) k.box('tuft', 0, 7.4, 0, 4, 2.6, 0, DUST, { f: hairs, b: hairs }, { cut: true, rot: [0, r, 0], key: 'tu' });
  for (const [sx, S] of SIDES) {
    k.box('body', sx * 4.4, 2, 0.6, 0, 4, 5, DUST, { s: hairs }, { cut: true, key: 'si' });
    k.bone(`ear${S}`, 'body', sx * 2.4, 7, -0.6, 0, 0, sx * -0.35); k.box(`ear${S}`, sx * 2.5, 6.8, -0.6, 2, 2, 1.2, DUST, { f: (f) => f.p(PINK, 0, 1, 1, 1) });
    k.bone(`leg${S}`, 'root', sx * 1.9, 1.4, -0.4); k.box(`leg${S}`, sx * 1.9, 0, -0.8, 1.9, 1.5, 2.6, DEEP, undefined, { key: 'ft' });
  }
}

function cat(k: Parameters<Model>[0]): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 8, 0);
  k.box('body', 0, 5, 0.6, 7, 6.4, 12, DUST).box('body', 0, 6, 0.8, 8.4, 4.2, 10, DUST);
  k.box('body', 0, 11.2, 0.6, 5, 0.8, 9, DUST).box('body', 0, 5, -4.6, 8, 7.4, 4, DUST, { f: (f) => f.p(PALE, 2, 1, f.w - 4, f.h - 2) });
  k.bone('neck', 'body', 0, 10.6, -5.4).bone('head', 'neck', 0, 11.6, -6);
  k.box('head', 0, 9.6, -9, 8, 6.8, 6.4, DUST, { f: (f) => { bigEye(f, 1, 2, 2, 3); bigEye(f, 5, 2, 2, 3); f.p(PALE, 2, 5, 4, 2).p(PINK, 3, 4, 2, 1).p(DEEP, 3, 6, 2, 1); } });
  k.box('head', 0, 10.2, -8.6, 9.6, 4.4, 4.8, DUST);
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 2.6, 16, -8); k.box(`ear${S}`, sx * 2.7, 15.8, -8, 2.6, 2.4, 1.4, DUST, { f: (f) => f.p(PINK, 1, 1, 1, 1) }).box(`ear${S}`, sx * 3, 18, -8, 1.2, 1.4, 1, DUST);
    k.box('head', sx * 5, 10, -9.6, 0, 4, 3, DUST, { s: hairs }, { cut: true, key: 'ck' });
    // a bag on either side, cut from an old quilt
    k.box('body', sx * 5, 5.4, 2.2, 2.6, 5, 5.6, sx < 0 ? '#b8604e' : '#4e7f8e', { a: (f) => stitches(f), s: (f) => { stitches(f); f.p('#ecc673', (f.w >> 1) - 0.5, 1, 1, 2); f.p(sx < 0 ? '#d99a5a' : '#c9a24a', 1, 3, 2, 1); } });
  }
  k.box('body', 0, 11.6, 2.2, 9.6, 0.8, 2.6, '#7a4c34', { t: (f) => f.p('#ecc673', (f.w >> 1) - 1, 1, 2, 1) });
  legs4(k, { x: 2.4, zf: -3.6, zb: 5, h: 5.6, w: 2.6, fur: DUST, foot: PALE, footH: 1, knee: 2.6 });
  k.bone('tail', 'body', 0, 10.4, 6.4, -0.75).bone('tail2', 'tail', 0, 10.4, 11, -0.45);
  k.box('tail', 0, 9, 9, 2.8, 2.8, 5.4, DUST).box('tail2', 0, 8.2, 14, 4.4, 4.4, 6.6, DUST).box('tail2', 0, 9.2, 17.6, 2.6, 2.6, 2, PALE);
  for (const s of [-1, 1]) k.box('tail2', s * 2.4, 8, 14, 0, 5, 6, DUST, { s: hairs }, { cut: true, key: 'th' });
}

function clockwork(k: Parameters<Model>[0]): void {
  const plate = (f: Face): void => { f.p('#8f4a34', 0, 0, 1, f.h).p('#8f4a34', f.w - 1, 0, 1, f.h); for (const [x, y] of [[1, 1], [f.w - 2, 1], [1, f.h - 2], [f.w - 2, f.h - 2]]) f.p('#f0c98a', x, y); };
  const stripes = (f: Face): void => { for (let x = 4; x < f.w - 3; x += 6) f.p('#8f4a34', x, 0, 2, Math.round(f.h * 0.42)); };
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 17, 0);
  k.box('body', 0, 11, 1, 14, 12.6, 24, TIN, { s: (f) => { stripes(f); f.p('#4e7f8e', f.w - 9, 6, 5, 4); f.p('#f4e6cf', f.w - 9, 6).p('#f4e6cf', f.w - 7, 6).p('#f4e6cf', f.w - 5, 6).p('#f4e6cf', f.w - 9, 9).p('#f4e6cf', f.w - 7, 9); }, t: stripes });
  k.box('body', 0, 10.4, -9.6, 15, 13.6, 6, TIN, { a: plate, f: (f) => { plate(f); f.p('#ead9c0', 4, 3, f.w - 8, f.h - 3); } }).box('body', 0, 10.4, 11, 15, 13.6, 6, TIN, { a: plate });
  // the works show through a window in its flank
  for (const [sx] of SIDES) { k.box('body', sx * 7.2, 13, 1, 0.8, 7, 8, BRASS, { s: (f) => { f.p('#3a2618', 1, 1, f.w - 2, f.h - 2); for (const [x, y] of [[2, 2], [5, 4]]) f.glow('#ffcf70', x, y, 2, 2, 0.8).p('#d2a24a', x - 1, y).p('#d2a24a', x + 2, y + 1).p('#d2a24a', x, y + 2); } }, { key: 'win' }); }
  // a saddle, bags behind it
  k.box('body', 0, 23.4, -0.6, 11, 1.4, 11, '#7a4c34', { t: (f) => { stitches(f, '#d9a86a'); f.p('#9c6444', 2, 2, f.w - 4, f.h - 4); } }).box('body', 0, 24.4, -5.6, 7, 2.4, 1.6, BRASS).box('body', 0, 24.4, 5, 9, 2, 1.6, '#7a4c34');
  for (const [sx] of SIDES) k.box('body', sx * 8.6, 14, 8.4, 3.6, 8.4, 9, sx < 0 ? '#b8604e' : '#4e7f8e', { a: (f) => stitches(f), s: (f) => { stitches(f); f.p('#7a4c34', 0, 3, f.w, 1).p('#ecc673', (f.w >> 1) - 1, 3, 2, 2); } });
  k.box('body', 0, 23.4, 8.4, 17, 1, 4, '#7a4c34');
  // the key
  k.bone('key', 'body', 0, 24, 13.4);
  k.box('key', 0, 23.4, 13.4, 1.8, 4.6, 1.8, BRASS).box('key', 0, 27.4, 13.4, 10, 5, 1.4, BRASS, { f: (f) => f.clear(1, 1, 3, 3).clear(f.w - 4, 1, 3, 3), b: (f) => f.clear(1, 1, 3, 3).clear(f.w - 4, 1, 3, 3) }, { cut: true });

  k.bone('neck', 'body', 0, 21, -11).bone('head', 'neck', 0, 23, -13);
  k.box('neck', 0, 17, -13, 9, 8, 5, BRASS, { a: (f) => { for (let y = 1; y < f.h; y += 2) f.p('#8f6a24', 0, y, f.w, 1); } });
  k.box('head', 0, 18, -20, 16, 12.6, 12, TIN, {
    f: (f) => {
      f.p('#ead9c0', 4, 7, 8, 5).p('#f4b0a4', 7, 7, 2, 1).p('#8f4a34', 7, 8, 1, 2).p('#8f4a34', 8, 8, 1, 2).p('#8f4a34', 5, 10, 2, 1).p('#8f4a34', 9, 10, 2, 1);
      f.p('#8f4a34', 7, 0, 2, 3).p('#8f4a34', 4, 0, 1, 2).p('#8f4a34', 11, 0, 1, 2);
      f.eyes('#b5654a', (g) => { for (const x of [2, 10]) { g.p('#7d5a1c', x - 1, 3, 6, 4); g.glow('#a8f0c8', x, 3, 4, 4).glow('#e8fff2', x, 3, 1, 1).p(NAVY, x + 1.5, 3, 1, 4); } }, (g) => { for (const x of [2, 10]) g.p('#8f4a34', x, 5, 4, 1); });
    },
    s: stripes, t: stripes,
  });
  k.box('head', 0, 18.4, -27, 7, 4.6, 2.4, '#ead9c0', { f: (f) => f.p('#f4b0a4', 2, 0, 3, 1).p('#8f4a34', 3, 1, 1, 2) });
  k.bone('jaw', 'head', 0, 19, -20); k.box('jaw', 0, 17, -24, 6, 1.6, 6, BRASS);
  for (const [sx, S] of SIDES) {
    k.bone(`ear${S}`, 'head', sx * 5, 30, -18); k.box(`ear${S}`, sx * 5, 30, -18, 5, 3, 2, TIN, { f: (f) => f.p('#f4b0a4', 1, 1, 3, 2) }).box(`ear${S}`, sx * 5.6, 33, -18, 3, 2.4, 2, TIN);
    k.box('head', sx * 7.8, 21.4, -16, 1.2, 4, 4, BRASS, { s: (f) => f.p('#8f6a24', 1, 1, 2, 2) }, { key: 'bolt' });
    for (const y of [20.4, 22]) k.box('head', sx * 9, y, -25.4, 8, 0.4, 0.4, '#e8e0d0', undefined, { rot: [0, sx * 0.3, sx * (y > 21 ? 0.1 : -0.12)], key: 'wh' });
  }
  legs4(k, { x: 4.6, zf: -8.6, zb: 10.6, h: 12.4, w: 5, fur: TIN, furLo: BRASS, foot: '#ead9c0', footH: 2, knee: 6, paint: { a: (f) => f.p('#8f4a34', 0, f.h - 2, f.w, 1) } });
  // tail of ball joints, a tuft of the old dust at its end
  k.bone('tail', 'body', 0, 21, 13.6, -0.5).bone('tail2', 'tail', 0, 21, 21, -0.45).bone('tail3', 'tail2', 0, 21, 28, -0.4);
  k.box('tail', 0, 19.4, 17.4, 3.4, 3.4, 7, TIN).box('tail', 0, 19, 21, 4.2, 4.2, 1.6, BRASS).box('tail2', 0, 19.4, 24.6, 3.4, 3.4, 6, TIN).box('tail2', 0, 19, 28, 4.2, 4.2, 1.6, BRASS).box('tail3', 0, 18.4, 32, 5.4, 5.4, 7, DUST);
  for (const s of [-1, 1]) k.box('tail3', s * 2.9, 18, 32, 0, 6, 7, DUST, { s: hairs }, { cut: true, key: 'th' });
}

export const fluff: Model = (k, v) => {
  if (v >= 2) { clockwork(k); return { legLen: 0.75 }; }
  if (v === 1) { cat(k); return { legLen: 0.35 }; }
  ball(k);
  return { legLen: 0.12 };
};

const { sin, max, min, abs, PI } = Math;
/** (The two cats walk like the game's other four-legged animals; these are the extras.) */
export function fluffPose(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0;
  if (e.variant === 1) return;
  if (e.variant >= 2) {
    const go = min(1, Math.hypot(e.vel.x, e.vel.z) / 6);
    x.beat += dt * (0.5 + go * 7);
    J.key.rotation.y = x.beat;
    J.tail3.rotation.set(sin(t * 2) * 0.15, sin(t * 1.7 - 1.6) * 0.3, 0);
    J.jaw.rotation.x = -(x.voice > 0 ? 0.5 : 0) - hit * 0.6;
    return;
  }
  // it rolls when it is in a hurry, and hops and breathes otherwise
  const sp = Math.hypot(e.vel.x, e.vel.z), roll = sp > 3.4 && x.act !== 'carry' ? 1 : 0, asleep = x.act === 'sleep', u = (J.body.userData ??= {});
  x.fly += (roll - x.fly) * min(1, 8 * dt);
  u.turn = x.fly > 0.05 ? (u.turn ?? 0) + sp * dt / 0.26 : 0;
  const hop = abs(sin(e.walkCycle * 0.8)) * a * (1 - x.fly), puff = 1 + sin(t * (asleep ? 1.2 : 2.6)) * 0.03, sq = x.land > 0 ? sin(x.land / 0.16 * PI) * 0.22 : 0;
  J.root.position.y = hop * 0.14 + x.fly * 0.06;
  J.body.rotation.set(-(u.turn % (PI * 2)) * x.fly - hit * 0.6, 0, sin(e.walkCycle * 0.8) * 0.14 * a * (1 - x.fly));
  J.body.scale.set(puff + sq, 1 + (1 - puff) - sq * 0.8 + hop * 0.12 - (asleep ? 0.16 : 0), puff + sq);
  J.legL.rotation.x = sin(e.walkCycle) * a * 1.1; J.legR.rotation.x = -J.legL.rotation.x;
  const hide = 1 - x.fly; J.legL.scale.setScalar(max(0.01, hide)); J.legR.scale.setScalar(max(0.01, hide));
  J.earL.rotation.z = J.earL.r0.z + sin(t * 1.9) * 0.1 - x.fly; J.earR.rotation.z = J.earR.r0.z - sin(t * 2.3) * 0.1 + x.fly;
  J.tuft.rotation.set(sin(t * 3.1) * 0.12, 0, sin(t * 2.3) * 0.14);
}
