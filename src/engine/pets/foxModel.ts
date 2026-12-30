// The ash fox once it lives with you: its brush first turns to smoke, then to
// three flames. (The young one is the wild ash fox itself, nether/models.ts.)

import type { Entity } from '../EntityManager';
import type { Coat, Face, Joints, Paint } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import { SIDES, legs4, type Model } from '../mobs/parts';
import { ash_fox } from '../nether/models';

const HOT = '#ffb648', FIRE = '#ff7a22', CORE = '#fff0b0', COAL = '#2c262c';
const PALE = '#dccfc6';

/** Smoke: soft lumps thinning to nothing at the end, an ember here and there. */
function smoke(f: Face): void {
  for (let x = 0; x < f.w; x++) for (let y = 0; y < f.h; y++) {
    const k = x / f.w, edge = Math.min(y, f.h - 1 - y) / f.h, h = (x * 7 + Math.min(y, f.h - 1 - y) * 11) % 5;
    if (k > 0.5 && h < (k - 0.5) * 9 && edge < 0.4) { f.clear(x, y); continue; }
    f.p(['#4e464e', '#6d646c', '#8d848b', '#a59ca2'][Math.min(3, Math.floor(k * 3) + (h > 2 ? 1 : 0))], x, y);
    if (h === 4 && k < 0.45) f.glow('#e0622a', x, y);
  }
}
/** A flame lying on its side, brightest where it starts. */
function flame(f: Face): void {
  for (let x = 0; x < f.w; x++) for (let y = 0; y < f.h; y++) {
    const m = Math.min(y, f.h - 1 - y), k = x / f.w, h = (x * 5 + m * 3) % 4;
    if (m < (k - 0.35) * f.h * 0.7 - (h === 0 ? 0.8 : 0)) { f.clear(x, y); continue; }
    f.glow(k < 0.1 ? CORE : k < 0.42 ? HOT : h > 1 ? FIRE : HOT, x, y, 1, 1, k < 0.6 ? 1 : 0.8);
  }
}
const embers = (n: number): Paint => ({ s: (f) => { for (let i = 0; i < n; i++) { const x = (i * 5 + 2) % f.w, y = 1 + (i * 3) % Math.max(1, f.h - 2); f.glow(i % 2 ? HOT : '#d0582a', x, y).glow('#8a3418', x + 1, y); } } });

export const fox: Model = (k, v) => {
  if (v <= 0) return ash_fox(k, 0);
  const big = v >= 2;
  const ash: Coat = big ? { base: '#4a4048', alt: '#5d5058', rate: 0.24, noise: 0.13, top: '#322a32', belly: '#c9b4a4', bellyUp: 0.28 }
    : { base: '#7d737c', alt: '#988d94', rate: 0.24, noise: 0.13, top: '#5a5058', belly: PALE, bellyUp: 0.3 };
  const W = big ? 8.6 : 6.6, H = big ? 8 : 6.4, D = big ? 17 : 13, leg = big ? 9.4 : 7, y = leg - 1, z0 = -D / 2 + 0.4;
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, y + H * 0.5, 0);
  k.box('body', 0, y, 0.4, W, H, D, ash, embers(big ? 7 : 4));
  k.box('body', 0, y + 0.4, z0 + 1.6, W + 1.2, H + 0.6, D * 0.34, ash, { f: (f) => f.p(PALE, 2, 2, f.w - 4, f.h - 2) });
  const nz = z0 - 0.4, hy = y + H - 0.6, hw = big ? 9 : 7.6, hh = big ? 7 : 6;
  k.bone('neck', 'body', 0, hy - 1, nz + 1).bone('head', 'neck', 0, hy, nz);
  k.box('head', 0, hy - 1.4, nz - 3, hw, hh, 6, ash, {
    f: (f) => { f.p(PALE, 0, f.h - 3, 2, 3).p(PALE, f.w - 2, f.h - 3, 2, 3); f.pair(1, 2, { white: null, pupil: big ? '#ffd070' : '#ffa23a', lid: '#4a4048', h: big ? 2 : 1, w: 2, glow: true, brow: COAL }); },
    t: (f) => { f.glow(FIRE, f.w >> 1, 1, 1, 2); if (big) f.glow(HOT, (f.w >> 1) - 1, 2, 1, 2).glow(HOT, (f.w >> 1) + 1, 2, 1, 2); },
  });
  k.box('head', 0, hy - 1.2, nz - 7.4, big ? 4 : 3.2, big ? 3.2 : 2.8, 3.6, PALE, { f: (f) => f.p(COAL, 1, 0, f.w - 2, 1), t: (f) => f.p(big ? '#4a4048' : '#7d737c', 0, 0, f.w, f.h - 1) });
  for (const [sx, S] of SIDES) {
    const ex = sx * hw * 0.32, ey = hy + hh - 1.8;
    k.bone(`ear${S}`, 'head', ex, ey, nz - 2.4);
    k.box(`ear${S}`, ex, ey, nz - 2.4, big ? 2.8 : 2.4, big ? 3 : 2.6, 1.4, COAL, { f: (f) => f.p('#c65a26', 1, 0, 1, f.h) });
    k.box(`ear${S}`, ex + sx * 0.4, ey + (big ? 3 : 2.6), nz - 2.4, 1.4, big ? 2.6 : 2, 1.2, COAL, { a: (f) => { if (big) f.glow(FIRE, 0, 0, f.w, 1); } });
    k.box('head', sx * (hw / 2 + 0.1), hy - 1.6, nz - 1.4, 0, big ? 5 : 4, 4, PALE, { s: (f) => { for (let x = 0; x < f.w; x++) { const n = (x * 3 + 1) % 3; f.clear(x, f.h - n, 1, n); } } }, { cut: true, key: 'ck' });
    if (big) { // a mane of embers over the shoulders
      for (const i of [0, 1, 2]) k.box('body', sx * (2.2 - i * 0.3), y + H - 0.6, z0 + 2 + i * 3.4, 0, 4.4 - i, 4, FIRE, { s: (f) => { for (let x = 0; x < f.w; x++) { const n = (x * 5 + i) % 3; f.clear(x, 0, 1, n); f.glow(FIRE, x, n, 1, 1).glow(HOT, x, n + 1, 1, f.h - n - 1); } } }, { cut: true, rot: [0, 0, sx * -0.4], key: `mn${i}` });
    }
  }
  legs4(k, { x: W * 0.32, zf: z0 + 2.4, zb: D / 2 - 2.4, h: leg, w: big ? 2.8 : 2.2, fur: ash, furLo: COAL, foot: big ? undefined : COAL, knee: leg * 0.45, paintLo: big ? { a: (f) => { f.glow(FIRE, 0, f.h - 2, f.w, 1).glow(HOT, 0, f.h - 1, f.w, 1, 0.8); } } : undefined });
  const ty = y + H - 1.4, tz = D / 2;
  if (!big) {
    k.bone('tail', 'body', 0, ty, tz, -0.35).bone('tail2', 'tail', 0, ty, tz + 6, -0.2);
    k.box('tail', 0, ty - 2.2, tz + 3, 4.4, 4.4, 7, ash);
    for (const r of [0, Math.PI / 2]) k.box('tail2', 0, ty - 4, tz + 13, 0, 8, 16, '#6d646c', { s: smoke }, { cut: true, rot: [0, 0, r], at: [0, ty, tz + 13], key: 'sm' });
    k.box('tail2', 0, ty - 2.6, tz + 8.4, 5.2, 5.2, 5, '#5a5058', { a: (f) => f.dots('#8d848b', 5) });
  } else {
    k.bone('tail', 'body', 0, ty, tz, -0.3);
    for (const [i, yaw] of [[0, 0], [1, 0.55], [2, -0.55]] as const) {
      const id = i ? `tail${i + 3}` : 'tail3';
      k.bone(id, 'tail', 0, ty, tz + 0.6, i ? -0.1 : -0.4, yaw);
      k.box(id, 0, ty - 1.8, tz + 3.4, 3.6, 3.6, 6, COAL, { a: (f) => f.dots('#4a4048', 4).glow(FIRE, 0, 1, 1, 1) });
      for (const r of [0, Math.PI / 2]) k.box(id, 0, ty - 4, tz + 13, 0, 8, 15, FIRE, { s: flame }, { cut: true, rot: [0, 0, r], at: [0, ty, tz + 13], key: 'fl' });
      k.box(id, 0, ty - 2, tz + 7.6, 4, 4, 4, HOT, { a: (f) => { f.glow(HOT, 0, 0, f.w, f.h).glow(CORE, 1, 1, 2, 2); } }, { key: 'co' });
    }
  }
  return { legLen: leg / 16 };
};

const { sin, min } = Math;
/** What the common gait leaves out: the smoke curls, the flames flicker, the nose works. */
export function foxPose(e: Entity, J: Joints, x: MobX): void {
  const t = e.age + x.seed, go = min(1, Math.hypot(e.vel.x, e.vel.z) / 5);
  if (x.act === 'scent') { J.neck.rotation.x -= 0.35 + sin(e.age * 14) * 0.05; J.head.rotation.x += 0.15 + sin(e.age * 14) * 0.06; }
  if (e.variant === 0 && J.tail2) { J.tail2.rotation.y = sin(t * 4) * 0.25; return; }
  if (e.variant === 1) { J.tail2.scale.set(1 + sin(t * 2.1) * 0.05, 1 + sin(t * 1.7) * 0.06, 1 + sin(t * 1.3) * 0.08 + go * 0.12); return; }
  for (let i = 0; i < 3; i++) {
    const j = J[i ? `tail${i + 3}` : 'tail3']; if (!j) continue;
    j.rotation.set(j.r0.x + sin(t * 2.2 + i * 2) * 0.1 - go * 0.05, j.r0.y * (1 - go * 0.45) + sin(t * 1.7 + i * 2.1) * 0.14, 0);
    j.scale.set(1 + sin(t * 9 + i) * 0.05, 1 + sin(t * 11 + i * 2) * 0.07, 1 + sin(t * 7 + i * 3) * 0.08 + go * 0.15);
  }
}
