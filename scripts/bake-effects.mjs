// Paints the pixel effects of public/fx/ (explosions, hits, sparkles, rings):
// runs effects of pixelfx, plus a few recipes of our own made with its drawing
// tools, and packs the frames into one sheet the game plays (gfx/Effects.ts).
//
//   git clone https://github.com/patch-gg/pixelfx /tmp/pixelfx   (baked at 5294518)
//   node scripts/bake-effects.mjs /tmp/pixelfx [preview-dir]
//
// pixelfx: MIT License, Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez.
// Its font and the effects that write words are not used.
//
// Out: effects.png, one grey byte per pixel = a colour number of that effect (0 =
// nothing), and effects.json: where each frame sits, how long it stays and the
// effect's colours. A colour is a solid part (rgb, cover, how much it shines by
// itself) and a light part (rgb added on top), so smoke takes the world's light
// while the fire in it glows.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [lib, preview] = process.argv.slice(2);
if (!lib) { console.error('usage: node scripts/bake-effects.mjs <pixelfx folder> [preview folder]'); process.exit(1); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'fx');
const from = (f) => import(pathToFileURL(path.join(path.resolve(lib), 'src', f)).href);
const C = await from('core/index.js');
const { Painter, Particles, Lights, P, Rng, PAL, RAMP, fit, band, flare, sparkle, clamp, smooth, ease, cycle, rand, hex, mix, WHITE, TAU } = C;
const { floorRing, glyph, arc, drawArc, mote } = await from('fx/arcane/_lib.js');

// soft light reaches far and costs a lot of sheet: keep it close to its source
// (the game adds its own flash and bloom)
let glowMax = 14, glowK = 1, air = false; // air: no light on a floor that isn't there
const glow = Painter.prototype.glow, line = Painter.prototype.glowLine, ringG = Painter.prototype.glowRing;
Painter.prototype.glow = function (x, y, r, c, k = 0.5) { if (!air || y < -5) glow.call(this, x, y, Math.min(r, glowMax), c, k * glowK); };
Painter.prototype.glowLine = function (a, b, x, y, r, c, k = 0.5) { line.call(this, a, b, x, y, Math.min(r, glowMax), c, k * glowK); };
Painter.prototype.glowRing = function (x, y, R, r, c, k = 0.5) { ringG.call(this, x, y, R, Math.min(r, glowMax), c, k * glowK); };

// --- our own recipes ---------------------------------------------------------------------
// flat ones are seen from above and lie on the ground, so their rings are round

const own = (size, origin, duration, create) => ({ meta: { size, origin, duration, options: {} }, create });
const pureRecipe = (size, duration, draw) => own([size, size], [size / 2, size / 2], duration, () => { let t = 0; return { update(dt) { t += dt; }, draw(p) { draw(p, t / duration, t); } }; });

/**
 * A blast in the open air: a white flash, a fireball that breaks into smoke, sparks and embers. Round, so it looks
 * right from any side and in a crater. The recipe follows Sprite Fusion's open-source explosion as adapted in
 * pixelfx's explosions/small-explosion (MIT License, Copyright (c) 2026 Hugo Duprez, Copyright (c) 2026 Patch).
 */
const blast = own([190, 210], [95, 125], 1.7, () => {
  const F = fit(['#4a1712', '#c9281f', '#f2561d', '#ff8a2a', '#ffc23d', '#ffe26b', '#fff3a6', '#ffffff'], 8), R = new Rng(19), ps = new Particles({ rng: R, sparks: [F[6], F[5], F[3], F[2]] }), BIG = C.PF.SMOKES | C.PF.BIG;
  const out = (a, d, sp, up = 0) => [Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * sp, Math.sin(a) * sp - up];
  for (let i = 0; i < 46; i++) ps.spawn(P.FIRE, ...out(R.range(0, TAU), R.range(0, 16), R.range(20, 150), 12), R.range(0.4, 0.95), 0, R.range(6, 13), 0, R.chance(0.55) ? BIG : 0);
  const S = ['#8a8480', '#6f6a68', '#565252', '#3a3637'].map(hex);
  for (let i = 0; i < 34; i++) ps.spawn(P.SMOKE, ...out(R.range(0, TAU), R.range(0, 18), R.range(5, 105), 26), R.range(0.95, 1.6), S[i % 4], R.range(7, 13), R.range(0.08, 0.4), C.PF.BIG);
  for (let i = 0; i < 70; i++) ps.spawn(P.SPARK, ...out(R.range(0, TAU), 4, R.range(130, 360), 50), R.range(0.18, 0.55));
  for (let i = 0; i < 34; i++) ps.spawn(P.EMBER, ...out(R.range(0, TAU), 12, R.range(30, 130), 40), R.range(0.7, 1.5), F[3]);
  let t = 0;
  return {
    update(dt) { t += dt; ps.update(dt); },
    draw(p) {
      const k = t / 0.3;
      ps.draw(p, 'back');
      ps.draw(p, 'front');
      if (t < 0.075) { const r = 21 + t * 130; p.circle(0, 0, r + 1.5, F[3]); p.circle(0, 0, r, F[6]); p.circle(0, 0, r * 0.72, WHITE); }
      if (k < 1) p.ring(0, 0, 20 + 48 * ease.outCubic(k), Math.max(1, 3.5 * (1 - k)), k < 0.4 ? F[6] : F[4], 1.25 * (1 - k));
    },
  };
});

/** Light drawn into one point: something is being caught. */
const gather = pureRecipe(64, 0.42, (p, u) => {
  const A = RAMP.arcane, r = 25 * (1 - ease.inQuad(clamp(u / 0.8))), k = Math.min(1, u * 9);
  if (r > 1) { p.ring(0, 0, r, 1 + 1.5 * u, A[5], 0.9 * k); p.glowRing(0, 0, r, 5, A[4], 0.6 * k); }
  for (let i = 0; i < 26; i++) {
    const a = rand(i, 1) * TAU + u * 1.6, v = clamp((u - rand(i, 2) * 0.35) / 0.55);
    if (v <= 0 || v >= 1) continue;
    const d = 28 * (1 - v * v) * (0.7 + 0.3 * rand(i, 3)), L = 2 + 5 * v;
    p.line(Math.cos(a) * d, Math.sin(a) * d, Math.cos(a + 0.12) * (d + L), Math.sin(a + 0.12) * (d + L), (q) => (q < 0.35 ? WHITE : q < 0.7 ? A[6] : A[4]));
  }
  if (u > 0.35) sparkle(p, 0, 0, 13 * Math.sin(Math.PI * clamp((u - 0.35) / 0.65)), A[6], A[5], 0.7);
});

/** A shock running out over the ground. */
const shock = pureRecipe(132, 0.42, (p, u) => {
  const r = 6 + 56 * ease.outCubic(u), k = Math.pow(1 - u, 0.8);
  band(p, 0, 0, r, 1, Math.max(1, 7 * (1 - u)), 1.15 * k, ['#6a6e78', '#a8aeb8', '#dfe4ea', '#ffffff'].map(hex));
  if (u > 0.12) band(p, 0, 0, r * 0.66, 1, Math.max(1, 3 * (1 - u)), 0.7 * k, ['#6a6e78', '#8c919c', '#a8aeb8', '#dfe4ea'].map(hex));
  p.glowRing(0, 0, r, 6, WHITE, 0.3 * k);
});

/** Dust driven outward along the ground by a heavy landing. */
const dustRing = own([120, 120], [60, 60], 0.75, () => {
  const R = new Rng(5), D = RAMP.dust, L = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + R.range(-0.1, 0.1);
    L.push({ x: Math.cos(a), y: Math.sin(a), v: R.range(24, 50), s: R.range(2.2, 4.6), d: R.range(0, 0.06), life: R.range(0.4, 0.68), c: R.pick([D[4], D[5], D[5], D[6]]) });
  }
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      for (const pass of [0, 1]) for (const q of L) {
        const u = (t - q.d) / q.life;
        if (u <= 0 || u >= 1) continue;
        const r = 5 + q.v * ease.outCubic(u), s = q.s * (0.6 + 0.8 * u), k = Math.pow(1 - u, 0.7);
        if (pass) p.disc(q.x * r - s * 0.25, q.y * r - s * 0.3, s * 0.6, mix(q.c, WHITE, 0.22), 0.6 * k);
        else p.disc(q.x * r, q.y * r, s, q.c, 0.62 * k);
      }
      for (let i = 0; i < 30; i++) { // grit skipping ahead of it
        const a = rand(i, 1) * TAU, u = t / (0.3 + rand(i, 2) * 0.35);
        if (u < 1) { const r = 6 + (30 + 26 * rand(i, 3)) * ease.outQuad(u); p.dot(Math.cos(a) * r, Math.sin(a) * r, D[3 + (i % 3)], 1.3 - u); }
      }
    },
  };
});

/** A blade's sweep seen from above: a crescent that runs round and thins out. Up is away from the hand. */
const sweep = pureRecipe(112, 0.26, (p, u) => {
  const R = ['#4d5a6e', '#8fa3bd', '#d3e2f2', '#ffffff'].map(hex);
  const head = -1.25 + 2.5 * ease.outCubic(clamp(u / 0.45)), tail = -1.3 + 2.5 * ease.inQuad(clamp((u - 0.12) / 0.88));
  p.shade(-54, -54, 54, 54, (x, y, o) => {
    const r = Math.hypot(x, y), a = Math.atan2(x, -y); // 0 = straight ahead
    if (a < tail || a > head || r > 50 || r < 26) return;
    const q = (a - tail) / Math.max(0.05, head - tail), th = 19 * Math.pow(q, 0.7) * (1 - 0.6 * u) + 2, d = (49 - r) / th;
    if (d < 0 || d > 1) return;
    o.c = d < 0.16 ? R[3] : d < 0.45 ? R[2] : d < 0.75 ? R[1] : R[0];
    o.a = (0.35 + 0.9 * q) * (1.15 - 0.5 * d) * (1 - u * 0.35);
    if (d < 0.3) { o.l = R[2]; o.k = 0.35 * q; }
  });
});

/** A circle of runes for magic on the ground: it draws itself, turns and goes. */
const runes = pureRecipe(100, 1.5, (p, u, t) => {
  const R = RAMP.arcane, inn = ease.outCubic(clamp(u / 0.22)), k = Math.min(1, u * 12) * (1 - smooth(0.72, 1, u)), turn = t * 0.7;
  const hot = 1 - smooth(0.2, 0.45, u), M = mix(R[5], WHITE, 0.6 * hot);
  floorRing(p, 0, 0, 44 * inn, 1, M, k); floorRing(p, 0, 0, 41.5 * inn, 1, R[4], 0.7 * k);
  floorRing(p, 0, 0, 29 * inn, 1, R[5], k);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + turn; glyph(p, i * 5 + 2, Math.cos(a) * 35.5 * inn, Math.sin(a) * 35.5 * inn + 2, i % 3 ? R[5] : R[6], k); }
  const pts = (n, r, rot) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * TAU + rot) * r, Math.sin((i / n) * TAU + rot) * r]);
  p.polyline(pts(4, 28 * inn, -turn), R[4], 0.9 * k); p.polyline(pts(4, 28 * inn, -turn + Math.PI / 4), R[4], 0.9 * k);
  floorRing(p, 0, 0, 12 * inn, 1, R[6], k);
  p.glowRing(0, 0, 43 * inn, 7, R[4], (0.3 + 0.4 * hot) * k);
  p.glow(0, 0, 13, R[4], 0.4 * k);
  if (hot > 0) p.glowRing(0, 0, 28 * inn, 6, R[5], 0.5 * hot * k);
});

/** Plus signs and sparks climbing: healing, growth. */
const rising = own([44, 52], [22, 46], 1.15, () => {
  const R = new Rng(8), H = RAMP.heal, L = Array.from({ length: 15 }, (_, i) => ({ x: R.range(-16, 16), y: -R.range(0, 9), v: R.range(18, 34), d: i * 0.032, life: R.range(0.5, 0.75), s: i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0, w: R.range(0, TAU) }));
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      for (const q of L) {
        const u = (t - q.d) / q.life;
        if (u <= 0 || u >= 1) continue;
        const x = Math.round(q.x + Math.sin(q.w + t * 4) * 1.5), y = Math.round(q.y - q.v * u * (1.3 - 0.3 * u)), a = Math.min(1, (1 - u) * 2.4), c = u < 0.18 ? WHITE : u < 0.6 ? H[6] : H[5];
        if (q.s === 0) { p.dot(x, y, c, a); p.glow(x + 0.5, y + 0.5, 3, H[5], 0.5 * a); continue; }
        for (let i = -q.s; i <= q.s; i++) { p.dot(x + i, y, i ? H[5] : c, a); p.dot(x, y + i, i ? H[5] : c, a); }
        if (q.s === 2) for (const [dx, dy] of [[1, 3], [3, 1]]) p.dot(x + dx - 1, y + dy - (dx === 3 ? 0 : 0), H[3], 0);
        p.glow(x + 0.5, y + 0.5, 4 + q.s * 2, H[5], 0.4 * a);
      }
    },
  };
});

/** A small star that opens and shuts: one thing taken in. */
const twinkle = pureRecipe(26, 0.34, (p, u) => {
  const G = RAMP.gold, k = Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12));
  if (k <= 0) return;
  sparkle(p, 0, 0, 9 * k, G[6], G[5], 0.7 * k);
  if (u > 0.3) for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.785, r = 3 + 8 * (u - 0.3); p.dot(Math.cos(a) * r, Math.sin(a) * r, G[6], 1.4 - u); }
});

/** Lightning running over the ground from where it struck. */
const crackle = own([124, 124], [62, 62], 0.55, () => {
  const E = RAMP.electric;
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const u = t / 0.55, R = new Rng(40 + Math.floor(t * 20)), reach = 14 + 40 * ease.outCubic(clamp(u * 2.2)), k = Math.pow(1 - u, 0.7);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.5 + R.range(-0.22, 0.22), r0 = 3 + 22 * u;
        drawArc(p, arc(R, Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a) * reach, Math.sin(a) * reach, { jag: 0.3, forks: 2 }), { core: WHITE, body: E[4], halo: E[2], glow: E[3] }, k, 0.45);
      }
      if (u < 0.3) { p.circle(0, 0, 9 * (1 - u * 3), WHITE); p.glow(0, 0, 14, E[4], 0.8 * (1 - u * 3)); }
    },
  };
});

/** A bolt from the clouds: it leaps down, burns twice and dies in pieces. The foot is on the ground. */
const strike = own([72, 208], [36, 206], 0.62, () => {
  const E = RAMP.electric, R = new Rng(77);
  const make = () => { const main = C.bolt(R, R.range(-9, 9), -205, 0, 0, { jag: 0.16, depth: 6 }); return [{ pts: main, w: 1 }, ...C.forks(R, main, { count: 5, len: 34, jag: 0.3, spread: 0.8 }).map((f) => ({ pts: f.pts ?? f, w: 0.55 }))]; };
  const one = make(), two = make();
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const again = t > 0.17, k = again ? Math.pow(clamp(1 - (t - 0.17) / 0.42), 0.8) : 1 - 0.75 * smooth(0.06, 0.15, t);
      const cols = { core: WHITE, body: E[4], halo: E[3], glow: E[3] };
      if (k > 0.02) drawArc(p, again ? two : one, cols, k, 0.5);
      if (k > 0.5) for (const [i, q] of (again ? two : one)[0].pts.entries()) if (i) { const o = (again ? two : one)[0].pts[i - 1]; p.beam(o[0], o[1], q[0], q[1], 2.4 * k, WHITE); }
      p.glow(0, -4, 14, E[4], 0.9 * k);
    },
  };
});

/** A heart that pops out, beats and lets go of small ones. */
const HEART = ['.oo...oo.', 'oWRooRRRo', 'oWRRRRRRo', 'oRRRRRRRo', '.oRRRRRo.', '..oRRRo..', '...oRo...', '....o....'];
const MINI = ['.R.R.', 'RWRRR', 'RRRRR', '.RRR.', '..R..'];
const love = own([56, 60], [28, 40], 1.15, () => {
  const R = new Rng(4), L = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + R.range(-0.2, 0.2), v: R.range(15, 23), d: R.range(0.05, 0.16), life: R.range(0.55, 0.9), mini: i % 3 !== 2 })), PC = { o: hex('#7a1430'), R: hex('#f0405e'), W: hex('#ffd0d8') };
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const u = t / 1.15;
      if (t < 0.3) p.ring(0, -6, 5 + 17 * ease.outCubic(t / 0.3), Math.max(1, 2.4 * (1 - t / 0.3)), hex('#ff9ab0'), 1.1 * (1 - t / 0.3));
      for (const q of L) {
        const v = (t - q.d) / q.life;
        if (v <= 0 || v >= 1) continue;
        const r = 5 + q.v * ease.outCubic(v), x = Math.round(Math.cos(q.a) * r), y = Math.round(-6 + Math.sin(q.a) * r * 0.8 - 9 * v * v);
        if (q.mini) p.sprite(MINI, PC, x - 2, y - 2, { a: Math.min(1, (1 - v) * 2.5) }); else sparkle(p, x, y, 3 * (1 - v), hex('#ffd0d8'), PC.R, 0.4);
      }
      const y = Math.round(-10 - 7 * ease.outCubic(u)), k = u > 0.75 ? (1 - u) * 4 : 1, big = t < 0.1 ? 0 : (t > 0.16 && t < 0.24) || (t > 0.4 && t < 0.48);
      if (t < 0.05) p.circle(0, -6, 4, WHITE);
      else p.sprite(HEART, PC, -4, y - 4, { a: k });
      if (big) p.sprite(HEART, { ...PC, o: hex('#ff9ab0'), R: hex('#ff6a86') }, -4, y - 5, { a: k });
      p.glow(0, y, 13, PC.R, 0.35 * k);
    },
  };
});

/** A quick burst of flame (something catches fire, a fireball lands). */
const flameBurst = own([72, 72], [36, 60], 0.95, () => {
  const R = new Rng(12), ps = new Particles({ rng: R, ground: () => 0 });
  for (let i = 0; i < 20; i++) { const a = R.range(0, TAU), d = R.range(0, 6); ps.spawn(P.FIRE, Math.cos(a) * d, -6 + Math.sin(a) * d * 0.6, Math.cos(a) * R.range(10, 60), -R.range(10, 70), R.range(0.35, 0.75), 0, R.range(3.2, 6), R.range(0, 0.1)); }
  for (let i = 0; i < 16; i++) { const a = R.range(-Math.PI, 0); ps.spawn(P.SPARK, 0, -6, Math.cos(a) * R.range(50, 130), Math.sin(a) * R.range(50, 130), R.range(0.2, 0.45)); }
  for (let i = 0; i < 10; i++) ps.spawn(P.EMBER, R.range(-10, 10), -R.range(2, 14), R.range(-20, 20), -R.range(20, 60), R.range(0.5, 0.85), RAMP.fire[5]);
  return { update(dt) { ps.update(dt); }, draw(p) { ps.draw(p); } };
});

/** A column of light round someone: a level gained, a blessing. */
const column = own([48, 74], [24, 68], 1.35, () => {
  const G = RAMP.gold, R = new Rng(3), M = Array.from({ length: 22 }, () => ({ x: R.range(-15, 15), y: R.range(0, 22), v: R.range(28, 62), d: R.range(0, 0.55), life: R.range(0.45, 0.8) }));
  let t = 0;
  return {
    update(dt) { t += dt; },
    draw(p) {
      const u = t / 1.35, w = 15 * ease.outBack(clamp(u / 0.16)) * (1 - ease.inCubic(clamp((u - 0.35) / 0.55))), k = Math.min(1, u * 14) * (1 - smooth(0.5, 0.92, u));
      if (w > 0.5) p.shade(-w - 1, -66, w + 1, 0, (x, y, o) => {
        const e = Math.abs(x) / w, h = -y / 66, up = Math.pow(1 - h, 1.3);
        if (e > 1) return;
        const ray = Math.pow(rand(Math.floor(x), 5 + Math.floor(t * 7)), 2) * 0.6 + 0.12, soft = 1 - e * e;
        o.l = ray > 0.5 ? G[6] : G[5]; o.k = k * up * ray * soft * 0.9;
      });
      for (const q of M) {
        const v = (t - q.d) / q.life;
        if (v <= 0 || v >= 1) continue;
        mote(p, q.x * (1 - 0.3 * v), -q.y - q.v * v, 0, -q.v, v < 0.3 ? WHITE : G[5], 0.9, 1 - v, 0.5);
      }
    },
  };
});

// --- what goes in ------------------------------------------------------------------------
// t: [first second, last second, frames, how strongly frames crowd at the start];
// lift: the anchor is that many pixels over where it was drawn from (the middle of a hit), side: and to the right;
// speed plays it faster than it was drawn; floor cuts what hangs below the ground;
// air: happens off the ground, what lands is cut away;
// self: how much solid colours shine by themselves (1 all, 0 none, 'fire' by colour)

const steel = ['#1a2130', '#2c3a52', '#4d6284', '#7f97b8', '#b9cbe0', '#e6f0fa', '#ffffff'];
const LIST = {
  blast: { mod: blast, t: [0.008, 1.6, 20, 1.55], glow: 10, self: 'fire', warm: 1, colors: 96 },
  plasma: { src: 'explosions/plasma-explosion', t: [0, 0.9, 10, 1.35], glow: 10, colors: 64 },
  slam: { src: 'impacts/ground-slam', o: {}, t: [0.01, 1.6, 13, 1.7], glow: 10, floor: 1, self: 'fire', colors: 72 },
  hit: { src: 'impacts/hit-spark', lift: 20, t: [0, 0.4, 7, 1.3], air: 1, colors: 40 },
  crit: { src: 'impacts/crit-hit', lift: 26, t: [0, 0.62, 10, 1.3], air: 1, colors: 48 },
  block: { src: 'impacts/parry', lift: 30, o: { palette: steel }, t: [0, 0.6, 9, 1.3], air: 1, colors: 40 },
  claw: { src: 'melee/claw-swipe', lift: 21, side: 33, t: [0.05, 0.6, 9, 1], colors: 40 },
  poof: { src: 'spawn/poof', lift: 20, o: { palette: ['#34343e', '#6c6c78', '#a3a3ae', '#d2d2da', '#f4f4f8', '#ffffff'] }, t: [0, 1.35, 13, 1.3], glow: 9, self: 'fire', colors: 56 },
  splash: { src: 'water/splash', o: { stone: false }, t: [0.16, 1.2, 14, 1.25], glow: 7, floor: 2, self: 0.25, colors: 48 },
  gather: { mod: gather, t: [0.03, 0.42, 9, 1], glow: 8, colors: 32 },
  burst: { src: 'pickups/collect-burst', lift: 30, t: [0, 1.0, 12, 1.25], colors: 48 },
  zap: { src: 'lightning/zap-hit', t: [0.05, 0.62, 9, 1], glow: 10, colors: 48 },
  frost: { src: 'ice/snowflake-burst', lift: 48, t: [0.35, 1.9, 11, 1.4], glow: 10, colors: 48 },
  dark: { src: 'shadow/dark-explosion', lift: 54, t: [0.9, 2.4, 8, 1.4], glow: 8, floor: 1, self: 'fire', colors: 64 },
  strike: { mod: strike, t: [0.01, 0.58, 7, 1], glow: 9, colors: 32 },
  love: { mod: love, t: [0.02, 1.1, 14, 1], glow: 8, colors: 40 },
  shock: { mod: shock, t: [0, 0.4, 8, 1.2], colors: 24, self: 0.3 },
  dust: { mod: dustRing, t: [0.02, 0.7, 9, 1.2], colors: 32, self: 0 },
  sweep: { mod: sweep, t: [0.03, 0.25, 7, 1], colors: 24, self: 0.35 },
  runes: { mod: runes, t: [0.03, 1.47, 15, 1], glow: 8, colors: 40 },
  rising: { mod: rising, t: [0.03, 1.1, 14, 1], glow: 6, colors: 32 },
  twinkle: { mod: twinkle, t: [0.02, 0.32, 5, 1], glow: 8, colors: 32 },
  crackle: { mod: crackle, t: [0.02, 0.52, 9, 1.1], glow: 7, colors: 40 },
  flame: { mod: flameBurst, t: [0.03, 0.85, 11, 1.1], glow: 9, self: 'fire', warm: 1, colors: 48 },
  column: { mod: column, t: [0.03, 1.3, 15, 1.1], glow: 8, colors: 40 },
};

// --- frames ------------------------------------------------------------------------------

/** How much a solid colour shines by itself: flames and white heat do, smoke and stone don't. */
const shines = (r, g, b) => {
  const hi = Math.max(r, g, b) / 255, sat = hi ? 1 - Math.min(r, g, b) / 255 / hi : 0;
  return Math.max(smooth(0.42, 0.66, sat) * smooth(0.45, 0.8, hi), smooth(0.93, 0.99, hi));
};
const LMAX = 11, STEP = 24; // faint light is dropped, the rest goes in steps like the rest of the picture

async function frames(name, e) {
  const mod = e.mod ?? await from(`fx/${e.src}.js`), [W, H] = mod.meta.size, [X, Y] = mod.meta.origin;
  glowMax = e.glow ?? 11; glowK = e.glowK ?? 1; air = !!e.air;
  const fx = C.createFx(mod, { x: X, y: Y, ...e.o }), f = C.createFrame(W, H), [t0, t1, n, pow] = e.t;
  const at = Array.from({ length: n + 1 }, (_, i) => t0 + (t1 - t0) * Math.pow(i / n, pow)), out = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    // step finely, so a fast flash isn't skipped over
    const m = Math.max(1, Math.round((at[i] - t) * 120)), dt = (at[i] - t) / m;
    if (dt > 0) for (let j = 0; j < m; j++) fx.update(dt);
    t = at[i];
    C.clearFrame(f); fx.draw(f);
    const last = clamp((n - i) / 2.5); // the end thins out rather than stopping
    const px = new Array(W * H).fill(null);
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (e.floor && y >= Y + e.floor || air && y >= Y - 2) continue;
      const c = f.color[y * W + x], l = f.light[y * W + x];
      let a = (c >>> 24) / 255 * last;
      const L = [l & 255, (l >>> 8) & 255, (l >>> 16) & 255], big = Math.max(...L) * last;
      const s = big < LMAX ? 0 : Math.round(big / STEP + 0.3) * STEP / big * last;
      if (a < 0.06) a = 0;
      if (!a && !s) continue;
      const r = c & 255, b = (c >>> 16) & 255;
      let g = (c >>> 8) & 255;
      if (e.warm && r > 60 && g < r * 0.4) g += (r * 0.4 - g) * 0.6; // dying flame: embers, not cherry red
      px[y * W + x] = a ? [r, g, b, a * 255, Math.min(255, L[0] * s), Math.min(255, L[1] * s), Math.min(255, L[2] * s)] : [0, 0, 0, 0, L[0] * s, L[1] * s, L[2] * s].map((v) => Math.min(255, v));
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const w = x1 < 0 ? 1 : x1 - x0 + 1, h = y1 < 0 ? 1 : y1 - y0 + 1, crop = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) crop.push(x1 < 0 ? null : px[(y + y0) * W + x + x0]);
    // where its left and bottom edges are from the anchor, pixels, y up
    out.push({ w, h, ox: x1 < 0 ? 0 : x0 - X - (e.side ?? 0), oy: x1 < 0 ? 0 : Y - (y1 + 1) - (e.lift ?? 0), ms: Math.round((at[i + 1] - at[i]) * 1000 / (e.speed ?? 1)), px: crop });
  }
  return out;
}

/** At most n colours for an effect: the commonest, then moved to the middle of what they stand for. */
function palette(list, n) {
  const bins = new Map();
  for (const f of list) for (const v of f.px) if (v) {
    const k = v.map((x) => x >> 3).join();
    const b = bins.get(k);
    if (b) { b.n++; for (let i = 0; i < 7; i++) b.v[i] += v[i]; } else bins.set(k, { n: 1, v: [...v] });
  }
  const pts = [...bins.values()].map((b) => ({ n: b.n, v: b.v.map((x) => x / b.n) }));
  const d2 = (a, b) => { let s = 0; const ka = a[3] / 255, kb = b[3] / 255; for (let i = 0; i < 3; i++) s += (a[i] * ka - b[i] * kb) ** 2; s += (a[3] - b[3]) ** 2 * 0.8; for (let i = 4; i < 7; i++) s += (a[i] - b[i]) ** 2; return s; };
  // spread the seeds: each next one is the point that is worst served, weighed by how common it is
  const c = [pts.reduce((a, b) => (b.n > a.n ? b : a)).v.slice()], near = pts.map((p) => d2(p.v, c[0]));
  while (c.length < Math.min(n, pts.length)) {
    let best = 0, bs = -1;
    for (let i = 0; i < pts.length; i++) { const s = near[i] * Math.pow(pts[i].n, 0.6); if (s > bs) { bs = s; best = i; } }
    const v = pts[best].v.slice();
    c.push(v);
    for (let i = 0; i < pts.length; i++) near[i] = Math.min(near[i], d2(pts[i].v, v));
  }
  const pick = (v) => { let b = 0, bd = Infinity; for (let i = 0; i < c.length; i++) { const d = d2(v, c[i]); if (d < bd) { bd = d; b = i; } } return b; };
  for (let it = 0; it < 10; it++) {
    const s = c.map(() => ({ n: 0, v: [0, 0, 0, 0, 0, 0, 0] }));
    for (const p of pts) { const q = s[pick(p.v)]; q.n += p.n; for (let i = 0; i < 7; i++) q.v[i] += p.v[i] * p.n; }
    s.forEach((q, i) => { if (q.n) c[i] = q.v.map((x) => x / q.n); });
  }
  const lum = (v) => (v[0] + v[1] + v[2]) * v[3] / 255 + v[4] + v[5] + v[6];
  c.sort((a, b) => lum(a) - lum(b)); // neighbours alike: packs smaller
  return { c, pick };
}

// --- the sheet ------------------------------------------------------------------------------

const all = [];
const data = { width: 1024, height: 0, effects: {} };
for (const [name, e] of Object.entries(LIST)) {
  const list = await frames(name, e);
  while (list.length > 1 && list[list.length - 1].px.every((v) => !v)) list.pop();
  const { c, pick } = palette(list, e.colors ?? 48), memo = new Map();
  for (const f of list) f.ix = Uint8Array.from(f.px, (v) => { if (!v) return 0; const k = v.join(); let i = memo.get(k); if (i === undefined) memo.set(k, i = pick(v) + 1); return i; });
  const bytes = [];
  for (const v of c) { const s = e.self === 'fire' ? shines(v[0], v[1], v[2]) : e.self ?? 1; bytes.push(...v.slice(0, 4).map(Math.round), ...v.slice(4).map(Math.round), Math.round(s * 255)); }
  data.effects[name] = { pal: Buffer.from(bytes).toString('base64'), frames: null };
  all.push(...list.map((f) => ({ ...f, name })));
  data.effects[name].list = list;
}
// shelves, tallest first
const W = data.width, order = Object.values(data.effects).flatMap((e) => e.list).sort((a, b) => b.h - a.h || b.w - a.w), shelves = [];
let H = 0;
for (const f of order) {
  let s = shelves.find((q) => q.h >= f.h && q.h <= f.h * 1.35 + 3 && q.x + f.w <= W);
  if (!s) { s = { y: H, h: f.h, x: 0 }; H += f.h; shelves.push(s); }
  f.x = s.x; f.y = s.y; s.x += f.w;
}
data.height = H;
const img = new Uint8Array(W * H);
for (const f of order) for (let y = 0; y < f.h; y++) img.set(f.ix.subarray(y * f.w, (y + 1) * f.w), (f.y + y) * W + f.x);

const crc = (() => { const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); return (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
function png(w, h, type, bpp, raw) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = type;
  const rows = Buffer.alloc((w * bpp + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(raw.buffer, raw.byteOffset + y * w * bpp, w * bpp).copy(rows, y * (w * bpp + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
fs.mkdirSync(OUT, { recursive: true });
const sheet = png(W, H, 0, 1, img);
fs.writeFileSync(path.join(OUT, 'effects.png'), sheet);
for (const e of Object.values(data.effects)) { e.frames = e.list.flatMap((f) => [f.x, f.y, f.w, f.h, f.ox, f.oy, f.ms]); delete e.list; }
const json = JSON.stringify(data);
fs.writeFileSync(path.join(OUT, 'effects.json'), json);
console.log(`${W}x${H}, effects.png ${(sheet.length / 1024).toFixed(0)} kB, effects.json ${(json.length / 1024).toFixed(0)} kB`);

// a picture of every frame over a mid grey, to look at
if (preview) {
  fs.mkdirSync(preview, { recursive: true });
  for (const [name, e] of Object.entries(data.effects)) {
    const F = e.frames, n = F.length / 7, pal = Buffer.from(e.pal, 'base64');
    let l = 0, r = 0, b = 0, t = 0, px = 0;
    for (let i = 0; i < n; i++) { const [, , w, h, ox, oy] = F.slice(i * 7); l = Math.min(l, ox); r = Math.max(r, ox + w); b = Math.min(b, oy); t = Math.max(t, oy + h); px += w * h; }
    const cw = r - l + 2, ch = t - b + 2, cols = Math.max(1, Math.min(n, Math.floor(1500 / cw / 2))), rows = Math.ceil(n / cols), PW = cw * cols * 2, PH = ch * rows * 2, o = new Uint8Array(PW * PH * 3).fill(70);
    for (let i = 0; i < n; i++) {
      const [x, y, w, h, ox, oy] = F.slice(i * 7), X = (i % cols) * cw + 1 + ox - l, Y = Math.floor(i / cols) * ch + 1 + (t - oy - h);
      for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
        const k = img[(y + v) * W + x + u];
        if (!k) continue;
        const p = pal.subarray((k - 1) * 8, k * 8), a = p[3] / 255;
        for (let q = 0; q < 4; q++) for (let c = 0; c < 3; c++) o[(((Y + v) * 2 + (q >> 1)) * PW + (X + u) * 2 + (q & 1)) * 3 + c] = Math.min(255, p[c] * a + 70 * (1 - a) + p[4 + c]);
      }
    }
    fs.writeFileSync(path.join(preview, `${name}.png`), png(PW, PH, 2, 3, o));
    console.log(`${name.padEnd(9)} ${n} frames, up to ${r - l}x${t - b}, ${(px / 1024).toFixed(0)} k pixels, ${F.filter((_, i) => i % 7 === 6).reduce((a, v) => a + v, 0)} ms`);
  }
}
