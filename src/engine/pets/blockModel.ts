// The smallest block of the unfinished world, and what it makes of itself: one
// cube on two feet, three of them in a tower that lies down as a bridge, and
// the Patchwork again, small enough to ride and in a better mood.

import type { Entity } from '../EntityManager';
import { shade, type Coat, type Face, type Joints, type Paint } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, legs4, type Model } from '../mobs/parts';

const RED = '#c0442f', BLUE = '#3a7ab4', YELLOW = '#d9a236', GREEN = '#5a9b52', PLUM = '#86558a', BARE = '#d9c9ab', INK = '#20222b', THREAD = '#f4ead2', SLATE = '#46506a';
const wood = (c: string): Coat => ({ base: c, alt: shade(c, 0.92), rate: 0.18, top: shade(c, 1.12), noise: 0.07 });
/** light along the top, dark along the foot, as on every toy block */
const bevel = (c: string) => (f: Face): void => { f.p(shade(c, 1.2), 0, 0, f.w, 1).p(shade(c, 0.66), 0, f.h - 1, f.w, 1).p(shade(c, 0.8), f.w - 1, 1, 1, f.h - 2); };
const face = (f: Face, c: string): void => {
  bevel(c)(f);
  f.eyes(shade(c, 0.7), (g) => { for (const x of [1, f.w - 3]) g.p(INK, x, 2, 2, 3).p('#ffffff', x, 2); }, (g) => { for (const x of [1, f.w - 3]) g.p(INK, x, 4, 2, 1); });
  f.p('#b5503c', (f.w >> 1) - 1, 5, 2, 1).p('#eda08a', 0, 5).p('#eda08a', f.w - 1, 5);
};
const plain = (c: string): Paint => ({ a: bevel(c) });
/** cubes of eight in several colours */
const blocks = (...cols: string[]): Paint => ({ a: (f) => { for (let y = 0, j = 0; y < f.h; y += 6, j++) for (let x = 0, i = 0; x < f.w; x += 6, i++) { const c = cols[(i * 3 + j * 5 + f.w) % cols.length]; f.p(c, x, y, 6, 6).p(shade(c, 1.18), x, y, 6, 1).p(shade(c, 0.68), x, y + 5, 6, 1).p(shade(c, 0.8), x + 5, y, 1, 6); } } });

function one(k: Parameters<Model>[0]): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 1.6, 0);
  k.box('body', 0, 1.6, 0, 8, 7.4, 8, wood(YELLOW), { a: bevel(YELLOW), f: (f) => face(f, YELLOW) });
  for (const [sx, S] of SIDES) { k.bone(`leg${S}`, 'root', sx * 2, 2, 0); k.box(`leg${S}`, sx * 2, 0, -0.4, 2.2, 2, 3, wood(sx < 0 ? RED : BLUE), undefined, { key: `f${S}` }); }
}
function three(k: Parameters<Model>[0]): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 0, 0);
  [[RED, 1.8, 'a'], [BLUE, 8.2, 'b'], [YELLOW, 14.6, 'c']].forEach(([c, y, n], i) => {
    k.bone(`b${n}`, 'body', 0, (y as number) + 3.2, 0);
    k.box(`b${n}`, 0, y as number, 0, 8, 6.4, 8, wood(c as string), { a: bevel(c as string), ...(i === 2 ? { f: (f: Face) => face(f, c as string) } : { f: (f: Face) => { bevel(c as string)(f); f.p(THREAD, 3, 2, 2, 2); } }) });
  });
  for (const [sx, S] of SIDES) {
    k.bone(`leg${S}`, 'root', sx * 2, 2, 0); k.box(`leg${S}`, sx * 2, 0, -0.4, 2.4, 2.2, 3.4, wood(PLUM), undefined, { key: 'ft' });
    k.bone(`arm${S}`, 'bb', sx * 4.4, 11.6, 0); k.box(`arm${S}`, sx * 5, 7.6, 0, 1.8, 4.6, 2, wood(GREEN), undefined, { key: 'ar' });
  }
}
function grown(k: Parameters<Model>[0]): void {
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 14, 0);
  k.box('body', 0, 9, 0, 14, 12, 24, wood(BLUE), blocks(BLUE, RED, BLUE, GREEN, BARE));
  // the roof on its back, low enough to sit on, and a cushion
  k.box('body', 0, 21, 1, 19, 2, 27, wood(SLATE), { a: (f) => { for (let x = 1; x < f.w; x += 4) f.p('#c8973f', x, 0, 2, 1); }, t: (f) => { for (let y = 0; y < f.h; y += 3) f.p(shade(SLATE, 0.76), 0, y, f.w, 1); } });
  k.box('body', 0, 23, 2, 13, 1.6, 18, wood(SLATE), { t: (f) => { for (let y = 0; y < f.h; y += 3) f.p(shade(SLATE, 0.76), 0, y, f.w, 1); } });
  k.box('body', 0, 24, -1, 9, 1.6, 9, '#a8453a', { a: (f) => { for (let x = 0; x < f.w; x += 2) f.p(THREAD, x, 0).p(THREAD, x, f.h - 1); } });
  k.bone('neck', 'body', 0, 17, -11).bone('head', 'neck', 0, 18, -12);
  k.box('head', 0, 13, -18, 15, 11, 12, wood(BARE), { ...blocks(BARE, BARE, '#cdbd9e'), f: (f) => {
    // a button, a lamp, and stitches that turn up now
    f.p('#33363f', 1, 2, 5, 5).p('#4a4e5a', 2, 2, 2, 1).p(THREAD, 2, 3).p(THREAD, 4, 5).p(THREAD, 4, 3).p(THREAD, 2, 5);
    f.eyes(shade(BARE, 0.7), (g) => { g.p('#5a3a1c', 9, 2, 5, 5).glow('#ffcf7a', 10, 3, 3, 3).glow('#fff0c0', 11, 4, 1, 1); }, (g) => { g.p('#5a3a1c', 9, 2, 5, 5).p('#a8813e', 10, 5, 3, 1); });
    for (let i = 0; i < 5; i++) f.p('#7d2f26', 4 + i * 2, i === 0 || i === 4 ? 8 : 9, 1, 2);
  } });
  k.box('head', 0, 24, -18, 15, 3, 12, wood(GREEN), blocks(GREEN, YELLOW, PLUM));
  for (const [sx, S] of SIDES) { k.bone(`ear${S}`, 'head', sx * 7.6, 20, -16); k.box(`ear${S}`, sx * 8.6, 17, -16, 2, 5, 5, wood(sx < 0 ? RED : BLUE), plain(sx < 0 ? RED : BLUE), { key: `e${S}` }); }
  // the clock at its throat, and the key in its side
  k.box('body', 0, 10, -12.6, 8, 8, 1.4, '#c9983f', { f: (f) => { f.p('#efe4cc', 1, 1, 6, 6).p(INK, 3, 2, 1, 3).p(RED, 4, 4, 2, 1); } });
  k.bone('key', 'body', 7, 15, 5); k.box('key', 8.4, 14, 5, 3, 1.8, 1.8, '#4a4853').box('key', 10.6, 12, 5, 1.6, 6, 5, '#c9983f', { s: (f) => f.clear(1, 2, 2, 2) }, { cut: true });
  legs4(k, { x: 5, zf: -8, zb: 8.6, h: 10, w: 5.4, fur: wood(YELLOW), furLo: wood(RED), foot: PLUM, footH: 2, knee: 5 });
  // a brush for a tail, dipped in every colour
  k.bone('tail', 'body', 0, 18, 12, -0.5);
  k.box('tail', 0, 16.8, 16, 2.4, 2.4, 8, wood(YELLOW)).box('tail', 0, 16.2, 20.6, 3.6, 3.6, 2, '#c9983f').box('tail', 0, 15.8, 24.4, 4.4, 4.4, 6, INK, { a: (f) => { f.p(RED, 0, 0, 1, f.h).p(BLUE, 1, 0, 1, f.h).p(GREEN, 2, 0, 1, f.h).p(YELLOW, 3, 0, 1, f.h); } });
}

export const block: Model = (k, v) => {
  if (v >= 2) { grown(k); return { legLen: 0.6 }; }
  if (v === 1) { three(k); return { legLen: 0.14 }; }
  one(k);
  return { legLen: 0.12 };
};

const { sin, max, min, abs, PI } = Math;
export function blockPose(e: Entity, J: Joints, x: MobX, dt: number): void {
  const t = e.age + x.seed, a = e.limbAmt, hit = e.swingT > 0 ? sin((1 - min(1, e.swingT / 0.3)) * PI) : 0, k = min(1, dt * 14);
  if (e.variant >= 2) { x.beat += dt * (0.6 + a * 5); J.key.rotation.x = x.beat; J.tail.rotation.y = sin(t * 2.2) * 0.3; J.head.rotation.x -= hit * 0.5; return; }
  // laid out or stood upon it is a block and nothing else
  const flat = x.act === 'step' || x.act === 'bridge' ? 1 : 0, hop = abs(sin(e.walkCycle * 0.8)) * a * (1 - flat), sq = x.land > 0 ? sin(x.land / 0.16 * PI) * 0.2 : 0;
  x.fly += (flat - x.fly) * k;
  const f = x.fly;
  J.root.position.y = hop * 0.16;
  J.legL.rotation.x = sin(e.walkCycle) * a * 1.1; J.legR.rotation.x = -J.legL.rotation.x;
  for (const l of [J.legL, J.legR]) l.scale.setScalar(max(0.01, 1 - f));
  if (e.variant === 1) {
    const w = 1 + f * 0.98;
    for (const [n, i] of [['ba', 1], ['bb', 0], ['bc', -1]] as const) {
      const b = J[n], sway = sin(t * 2 + i * 1.3) * 0.05 * (1 - f);
      // from a tower to three blocks one behind the other, top level with your soles
      b.position.x += (b.p0.x + sway * 1.4 - b.position.x) * k; b.position.y += (b.p0.y + (0.5 - b.p0.y) * f - b.position.y) * k; b.position.z += (b.p0.z + i * f - b.position.z) * k;
      b.rotation.set(-hit * 0.4 * (1 - f), sway, sway * 2); b.scale.set(w + sq, (1 - sq) * (1 + f * 1.46), w + sq);
    }
    for (const n of ['armL', 'armR']) { J[n].scale.setScalar(max(0.01, 1 - f)); J[n].rotation.x = sin(e.walkCycle) * a * (n === 'armL' ? -0.8 : 0.8) - hit * 1.6; }
    return;
  }
  const b = 1 + sin(t * 3) * 0.025, w = b + sq + f * 0.98;
  J.body.scale.set(w, 2 - b - sq + hop * 0.14 + f * 1.1, w);
  J.body.position.y = J.body.p0.y * (1 - f);
  J.body.rotation.set(-hit * 0.7, 0, sin(e.walkCycle * 0.8) * 0.16 * a * (1 - f));
}
