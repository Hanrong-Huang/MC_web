// What the rifts' own weapons do in a rift: each changes how you fight there by
// the rift's rule. Combat.ts asks for the one in hand with every blow. (In the
// main world: abroad.ts.)

import { def, hasDef } from '../../engine/Blocks';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { BEAT } from './Again';
import { M } from '../../engine/gfx/Marks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { CATS_PAW, EAVE_HOOK, FINISHING_STROKE, GREAT_BRUSH, IRON_FAN, MATCH_STAFF, MIRROR_BLADES, PAPER_KNIFE, PENDULUM, RETURNING_BOW, SECOND_HAND, SLINGSHOT, SNOW_BELL, THIRTEENTH, TOPSY } from './items';

type Dir = { x: number; y: number; z: number };
export interface Arm {
  /** how much harder a blow falls on this one (default 1) */
  cut?(a: Actor, run: Run, third: boolean): number;
  /** after a swing: the third one is the wide one; `n` were hit */
  swung?(run: Run, third: boolean, d: Dir, n: number): void;
  /** after coming down on them */
  slam?(run: Run, n: number): void;
  /** the attack held and let go: `k` 0..1 how long, `hit` strikes one of them
   *  (times the weapon's strength) and says whether it landed */
  charged?(run: Run, d: Dir, k: number, hit: Strike): void;
  /** somebody who couldn't move was beaten by it */
  finish?(run: Run, a: Actor, d: Dir): void;
}
export type Strike = (a: Actor, times: number, push: number, lift: number) => boolean;
/** seconds the button is held before it counts, and until it is full */
export const HOLD = 0.3, FULL = 0.55;

/** everybody within `r` of the line from here, `l` long */
function along(run: Run, x: number, y: number, z: number, d: Dir, l: number, r: number): Actor[] {
  return run.actors.list.filter((a) => {
    if (a.dead) return false;
    const X = a.pos.x - x, Y = a.my - y, Z = a.pos.z - z, t = Math.max(0, Math.min(l, X * d.x + Y * d.y + Z * d.z));
    return Math.hypot(X - d.x * t, (Y - d.y * t) * 0.8, Z - d.z * t) < r + a.kind.box.w / 2;
  });
}

/** how far a body of this size can go along `f` before something is in the way */
function clearWay(run: Run, f: { x: number; z: number }, far: number): number {
  const p = run.player, x = p.pos.x, z = p.pos.z, r = p.box.w / 2, tall = [0.1, 0.55, 0.95].map((q) => q * p.box.h);
  const free = (t: number): boolean => { for (const s of [-r, r]) for (const q of tall) if (run.world.isSolidAt(Math.floor(x + f.x * t - f.z * s), Math.floor(p.pos.y + q), Math.floor(z + f.z * t + f.x * s))) return false; return true; };
  let l = 0;
  while (l < far && free(l + r + 0.2)) l += 0.2;
  return l;
}

/** On a cord, straight to you: they land before your feet. */
function reel(run: Run, a: Actor): void {
  const p = run.player.pos, x = p.x - a.pos.x, z = p.z - a.pos.z, l = Math.hypot(x, z) || 1, w = 1 - a.kind.weight * 0.8, v = Math.min(20, Math.max(0, l - 1.6) * 4.2) * w;
  a.vel.x = x / l * v; a.vel.z = z / l * v; a.vel.y = Math.max(a.vel.y, 3.5 * w); a.onGround = false;
  a.stun = Math.max(a.stun, 0.8 * w);
}
/** The cord itself, from here to there. */
function cord(run: Run, x: number, y: number, z: number, to: Dir): void {
  const l = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
  run.level.manner.marks.add({ kind: M.CUT, x: (x + to.x) / 2, y: (y + to.y) / 2, z: (z + to.z) / 2, dx: (to.x - x) / l, dy: (to.y - y) / l, dz: (to.z - z) / l, w: l, h: 0.16, bend: 0.03, life: 0.22, color: run.level.paper ? 0x7c2a1e : 0xc8553a, a: 0.95 });
}
/** Those a blow of the Mirror Blades meets a second time: across the sky, or where there is none, behind you. */
function mirrored(run: Run, d: Dir, r: number): Actor[] {
  const p = run.player, h = Math.hypot(d.x, d.z) || 1, twin = run.level.twin, k = twin ? 1.7 : -1.7, x = p.pos.x + d.x / h * k, z = p.pos.z + d.z / h * k;
  return run.actors.list.filter((a) => !a.dead && !a.n.over && (twin ? a.up !== p.up : a.up === p.up && Math.abs(a.my - p.pos.y - 1) < 2.4) && Math.hypot(a.pos.x - x, a.pos.z - z) < r + a.kind.box.w / 2);
}
/** The shadow of a blow, where it falls. */
function shade(run: Run, d: Dir, w: number): void {
  const p = run.player, h = Math.hypot(d.x, d.z) || 1, twin = run.level.twin, k = twin ? 1.7 : -1.7;
  run.level.manner.marks.add({ kind: M.CUT, x: p.pos.x + d.x / h * k, y: twin ? p.pos.y + (p.up > 0 ? 17 : -15.2) : p.pos.y + p.box.h * 0.6, z: p.pos.z + d.z / h * k, dx: -d.z / h, dy: 0, dz: d.x / h, w, h: twin ? 1.1 : 0.5, bend: 0.3, life: 0.26, color: run.level.paper ? 0x2f3a6c : 0x8fa4dc, a: 0.85 });
}

const LINES = 0xe9e6dc, GOLD = 0xe8b84a;
/** `n` more strokes on this one. True when that was the last one missing. */
function sketch(run: Run, a: Actor, n: number): boolean {
  if (a.dead) return false;
  const was = a.age - (a.n.sketchAt ?? -9) < 9 ? a.n.sketch ?? 0 : 0, now = was + n, done = now >= 4, i = now % 4, marks = run.level.manner.marks;
  a.n.sketch = done ? 0 : now; a.n.sketchAt = a.age;
  // the strokes stay on it for a moment: a back, a belly, a horn, an eye
  const w = Math.max(1, a.kind.box.w * 1.6), S = [[0.9, 0.3], [0.9, -0.35], [0.3, 0.9]][Math.max(0, i - 1)] ?? [1, 0], c = run.host.renderer.camera, X = c.matrixWorld.elements;
  marks.add({ kind: M.CUT, x: a.pos.x, y: a.my + (i === 2 ? -0.3 : 0.3), z: a.pos.z, dx: X[0] * S[0], dy: S[1], dz: X[2] * S[0], w, h: 0.22, bend: i === 2 ? -0.3 : 0.3, life: done ? 0.3 : 0.9, color: done ? GOLD : LINES, a: 0.95 });
  run.sfx('dot', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: now * 3, vol: 0.45 });
  if (!done) return false;
  const p = run.player, h = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) || 1, d = { x: (a.pos.x - p.pos.x) / h, y: 0.06, z: (a.pos.z - p.pos.z) / h }, x = a.pos.x - d.x, y = a.my, z = a.pos.z - d.z, l = 7;
  run.crew.again.in(0.1, null, () => {
    for (const s of [-1, 1]) marks.add({ kind: M.CUT, x: x + d.x * l / 2, y: y + 0.25 * s, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h: 0.7, bend: 0.22 * s, life: 0.42, color: s > 0 ? GOLD : LINES, a: 0.95, dry: 0.3 });
    for (const o of along(run, x, y, z, d, l, 1.4)) if (run.actors.hit(o, { dmg: 15, x: o.pos.x - d.x, z: o.pos.z - d.z, push: 6, lift: 6, heavy: true, stop: 0.05, from: 'world' })) run.combat.chain();
    run.sfx('sweep', { x, y, z, pitch: 6 }); run.shake(0.2, 0.1); run.punch(0, -4);
  });
  return true;
}
/** the Thirteenth Stroke: how many blows since it last rang */
const strokes = new WeakMap<Run, number>();
export const strokesOf = (run: Run): number => strokes.get(run) ?? 0;
/** One more blow has landed. */
/** The Topsy Maul: their weight is gone for half a second, and then it is back, and more of it. */
function heft(run: Run, all: Actor[]): void {
  const up = all.filter((a) => !a.dead && !a.kind.open);
  if (!up.length) return;
  run.sfx('flip', { pitch: -3, vol: 0.7 }); run.punch(0, 3);
  for (const a of up) { const w = 1 - a.kind.weight * 0.8; a.vel.x *= 0.2; a.vel.z *= 0.2; a.vel.y = Math.max(a.vel.y, 13 * w); a.onGround = false; a.stun = Math.max(a.stun, 1.3 * w); }
  run.crew.again.in(0.42, null, () => { for (const a of up) if (!a.dead) a.vel.y = -26; });
  run.crew.again.in(0.62, null, () => {
    let n = 0;
    for (const a of up) {
      if (a.dead) continue;
      run.level.manner.slam(a.pos.x, a.soles, a.pos.z, a.up, 1);
      for (const b of run.actors.list) if (!b.dead && (b === a || !up.includes(b)) && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < (b === a ? 1 : 2.3 + b.kind.box.w / 2) && Math.abs(b.my - a.my) < 2.5 && run.actors.hit(b, { dmg: b === a ? 9 : 7, x: a.pos.x + 0.1, z: a.pos.z, push: b === a ? 0 : 5, lift: 3, heavy: true, stop: 0.05, from: 'world' })) { n++; run.combat.chain(); }
    }
    if (n) { run.sfx('slam', { pitch: 1, vol: 0.8 }); run.shake(0.25, 0.14); }
  });
}
/** The Cat's Paw: down it comes, `r` wide, and whoever is under it is flat for a moment. Its print stays on the ground. */
function paw(run: Run, x: number, z: number, r: number, dmg: number): void {
  const p = run.player, y = p.pos.y, marks = run.level.manner.marks, C = run.host.renderer.camera.matrixWorld.elements;
  // (out of the dark: four strokes fall from above)
  for (let i = 0; i < 4; i++) { const s = (i - 1.5) * r * 0.42; marks.add({ kind: M.CUT, x: x + C[0] * s, y: y + 2.1 * p.up, z: z + C[2] * s, dx: 0, dy: -p.up, dz: 0, w: 3.4, h: 0.42, bend: 0.12 * Math.sign(s), life: 0.2, color: 0xe8b04a, a: 0.9 }); }
  run.crew.again.in(0.1, null, () => {
    run.level.manner.slam(x, y, z, p.up, 1);
    run.sfx('slam', { x, y, z, pitch: 1, vol: 0.8 }); run.shake(0.24, 0.13);
    let n = 0;
    for (const a of run.actors.list) {
      if (a.dead || a.up !== p.up || Math.hypot(a.pos.x - x, a.pos.z - z) > r + a.kind.box.w / 2 || Math.abs(a.my - y - p.up) > 2.6) continue;
      if (run.actors.hit(a, { dmg, x, z, push: 0.5, lift: 0, heavy: true, stop: 0.06, from: 'world' })) n++;
      a.stun = Math.max(a.stun, 1.1 * (1 - a.kind.weight * 0.7)); a.vel.x *= 0.1; a.vel.z *= 0.1;
    }
    if (n) run.combat.chain(n);
  });
}
function count(run: Run, a: Actor): void {
  const n = (strokes.get(run) ?? 0) + 1, marks = run.level.manner.marks, p = run.player;
  strokes.set(run, n % 13);
  run.sfx('dot', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: n - 4, vol: 0.2 + n * 0.03 });
  if (n < 13) return;
  run.sfx('hour', { pitch: -3 }); run.shake(0.35, 0.16); run.punch(0, 5);
  const x = p.pos.x, y = p.pos.y + p.box.h * 0.6, z = p.pos.z;
  for (let i = 0; i < 12; i++) { const u = i / 12 * 6.2832, s = Math.sin(u), c = -Math.cos(u); marks.add({ kind: M.CUT, x: x + s * 3.2, y, z: z + c * 3.2, dx: s, dy: 0, dz: c, w: i % 3 ? 1.1 : 2, h: 0.4, bend: 0, life: 0.55, color: GOLD, a: 0.95 }); }
  run.crew.again.in(0.06, null, () => {
    for (const o of run.actors.list) {
      if (o.dead || Math.hypot(o.pos.x - x, o.pos.z - z) > 7 + o.kind.box.w / 2 || (!run.level.twin && Math.abs(o.my - y) > 4)) continue;
      if (run.actors.hit(o, { dmg: 14, x, z, push: 1, lift: 0, heavy: true, stop: 0.06, from: 'world' })) run.combat.chain();
      o.stun = Math.max(o.stun, 2.4 * (1 - o.kind.weight * 0.6)); o.vel.x *= 0.2; o.vel.z *= 0.2;
    }
  });
}
/** can't move: held by ink, knocked silly */
export const stuck = (a: Actor): boolean => a.stun > 0.25 || a.n.held > 0 || a.n.ink > 0;

const ARMS: Record<number, Arm> = {
  // the third swing is a stroke of ink: it holds whoever it meets, colours what is drawn, and costs no drop
  [GREAT_BRUSH]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.4;
      if (run.level.paper) run.level.manner.line(p.pos.x + d.x * 0.6, y, p.pos.z, d, 4, 1.8); else stroke(p.pos.x, y, p.pos.z, d);
      if (run.level.daub(p.pos.x + d.x * 2.6, y + d.y * 2.6, p.pos.z + d.z * 2.6)) return;
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x - d.x * 2.6, a.my - y - d.y * 2.6, a.pos.z - p.pos.z - d.z * 2.6) < 3) { a.stun = Math.max(a.stun, 1.1 * (1 - a.kind.weight * 0.7)); a.flash = 1; }
    },
    slam(run) { const p = run.player; run.level.daub(p.pos.x, p.pos.y + 0.6 * p.up, p.pos.z); },
    // held: one long line. It goes through everybody, and in the scroll it stays for a while and carries you
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.5, l = 4 + 5 * k;
      brush(run, p.pos.x, y, p.pos.z, d, l);
      for (const a of along(run, p.pos.x, y, p.pos.z, d, l, 1.3)) { hit(a, 1.3 + 0.7 * k, 3, 3); a.stun = Math.max(a.stun, 0.9 * (1 - a.kind.weight * 0.6)); }
      run.level.line(p.pos.x, y, p.pos.z, d, l);
    },
    finish(run, a) { run.level.daub(a.pos.x, a.my, a.pos.z); },
  },
  // the third swing is a gust: it hardly cuts, but nobody near stays where they are
  [IRON_FAN]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.4;
      run.level.manner.wind(p.pos.x, y, p.pos.z, d, 7);
      for (const a of run.actors.list) {
        if (a.dead) continue;
        const x = a.pos.x - p.pos.x, h = a.my - y, z = a.pos.z - p.pos.z, l = Math.hypot(x, h, z) || 1;
        if (l > 8 || (x * d.x + h * d.y + z * d.z) / l < 0.4) continue;
        const k = (1 - l / 12) * (1 - a.kind.weight * 0.8) * (stuck(a) ? 1.5 : 1);
        a.vel.x += d.x * 21 * k; a.vel.z += d.z * 21 * k; a.vel.y = Math.max(a.vel.y, 7.5 * k); a.onGround = false;
        a.stun = Math.max(a.stun, 0.7 * k);
      }
      run.level.gust(p.pos.x, y, p.pos.z, d, 8);
    },
    // held: it opens. Up you go, and whoever stands near goes with you: strike as you fall
    charged(run, _d, k, hit) {
      const p = run.player, u = p.up;
      for (const s of [-1, 1]) run.level.manner.wind(p.pos.x + s * 1.1, p.pos.y + (u > 0 ? 0.3 : p.box.h - 0.3), p.pos.z, { x: -s * 0.12, y: u, z: 0 }, 4.5);
      for (const a of run.actors.list) {
        if (a.dead || Math.hypot(a.pos.x - p.pos.x, a.my - p.pos.y - 1, a.pos.z - p.pos.z) > 4.6) continue;
        hit(a, 0.6, 1.5, 0);
        const w = 1 - a.kind.weight * 0.85; a.vel.y = (9.5 + 3 * k) * w; a.onGround = false; a.stun = Math.max(a.stun, 1.1 * w);
      }
      // (once for every time you have stood on something; speeds are away from the feet, on either face)
      if (!run.combat.aloft) { run.combat.aloft = true; p.vel.y = 12 + 3.5 * k; p.onGround = false; }
      run.level.gust(p.pos.x, p.pos.y + 1, p.pos.z, { x: 1, y: 0, z: 0 }, 5); run.level.gust(p.pos.x, p.pos.y + 1, p.pos.z, { x: -1, y: 0, z: 0 }, 5);
    },
    // the beaten one bowls over the others
    finish(run, a, d) { for (const o of run.actors.list) if (o !== a && !o.dead && Math.hypot(o.pos.x - a.pos.x, o.my - a.my, o.pos.z - a.pos.z) < 5) { const w = 1 - o.kind.weight * 0.8; o.vel.x += d.x * 13 * w; o.vel.z += d.z * 13 * w; o.vel.y = Math.max(o.vel.y, 6 * w); o.stun = Math.max(o.stun, 0.8 * w); } },
  },
  // cuts what stands still
  [PAPER_KNIFE]: {
    cut: (a) => (stuck(a) ? 2 : 1),
    // held: one cut right through them, and you stand behind them
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.5, x = p.pos.x, z = p.pos.z, h = Math.hypot(d.x, d.z) || 1, f = { x: d.x / h, y: 0, z: d.z / h };
      let l = 0;
      const free = (t: number): boolean => { for (const s of [-0.3, 0.3]) for (const q of [0.1, 1, 1.7]) if (run.world.isSolidAt(Math.floor(x + f.x * t + (f.x ? s : 0)), Math.floor(p.pos.y + q * p.size), Math.floor(z + f.z * t + (f.z ? s : 0)))) return false; return true; };
      for (const far = 4 + 3 * k; l < far && free(l + 0.35); l += 0.35);
      for (const a of along(run, x, y, z, f, l + 1.2, 1.1)) hit(a, (1.4 + 0.8 * k) * (stuck(a) ? 2 : 1), 1, 2);
      run.combat.dash(f, l);
      run.level.manner.line(x, y, z, f, l + 1, 0.55);
    },
    finish(run) { run.flip.refill(); run.player.hp = Math.min(20, run.player.hp + 1); },
  },
  // the third swing sets alight whom it hits, and they set each other alight
  [MATCH_STAFF]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.4 * p.size;
      tongue(run, p.pos.x, y, p.pos.z, d, 2.6 * (0.4 + 0.6 * p.size), 22);
      for (const a of along(run, p.pos.x, y, p.pos.z, d, 3, 1.2)) run.crew.fire.light(a, 3);
    },
    // down on them: a ring of fire
    slam(run) { const p = run.player; for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 3.6 + a.kind.box.w / 2 && Math.abs(a.my - p.pos.y - 1) < 2.6) run.crew.fire.light(a, 3); for (let i = 0; i < 8; i++) { const u = i / 8 * 6.28; tongue(run, p.pos.x, p.pos.y + 0.4, p.pos.z, { x: Math.cos(u), y: 0, z: Math.sin(u) }, 3, 5); } },
    // held: a tongue of fire, and what burns where it ends has hot air over it. Small, you light it under your own feet
    charged(run, d, k, hit) {
      const p = run.player, small = p.size < 1, y = p.pos.y + p.eyeHeight() - 0.4 * p.size;
      if (small) {
        for (const a of along(run, p.pos.x, p.pos.y + 0.4, p.pos.z, { x: 0, y: 1, z: 0 }, 1, 1.5)) { hit(a, 0.6, 5, 4); run.crew.fire.light(a, 2.5); }
        if (run.combat.aloft) return;
        run.combat.aloft = true;
        run.crew.fire.patch(p.pos.x, p.pos.y, p.pos.z, 3.4, 6 + 3 * k);
        p.vel.y = 6; p.onGround = false;
        return;
      }
      const l = 4 + 3 * k;
      tongue(run, p.pos.x, y, p.pos.z, d, l, 60);
      for (const a of along(run, p.pos.x, y, p.pos.z, d, l, 1.3)) { hit(a, 1.1 + 0.6 * k, 4, 3); run.crew.fire.light(a, 4); }
      const f = Math.hypot(d.x, d.z) || 1, to = Math.min(l - 1, clearWay(run, { x: d.x / f, z: d.z / f }, l - 1));
      if (d.y < 0.5) run.crew.fire.patch(p.pos.x + d.x / f * to, p.pos.y + 0.1, p.pos.z + d.z / f * to, 4 + 2 * k, 7);
    },
  },
  // the third swing sends a button: it jumps from one to the next
  [SLINGSHOT]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.2 * p.size;
      run.crew.shots.shoot(p.pos.x + d.x * 0.5, y + d.y * 0.5, p.pos.z + d.z * 0.5, d, 2, 9);
      run.sfx('swish', { pitch: 7 });
    },
    // down on them: buttons go off on all sides
    slam(run, n) { const p = run.player; if (n) for (let i = 0; i < 5; i++) { const u = i / 5 * 6.28 + p.yaw; run.crew.shots.shoot(p.pos.x, p.pos.y + 0.9, p.pos.z, { x: Math.cos(u), y: 0.05, z: Math.sin(u) }, 1, 7); } },
    // held: a bigger one goes much further. Small, the shot is you: straight on, between their legs, and grow where you come out
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.2 * p.size;
      run.sfx('swish', { pitch: 2 });
      if (p.size === 1) { run.crew.shots.shoot(p.pos.x + d.x * 0.5, y + d.y * 0.5, p.pos.z + d.z * 0.5, d, 3 + Math.round(3 * k), 13 + 6 * k, 1.7); return; }
      if (run.combat.aloft) return;
      run.combat.aloft = !p.onGround;
      const h = Math.hypot(d.x, d.z) || 1, f = { x: d.x / h, y: 0, z: d.z / h }, l = clearWay(run, f, 5 + 3 * k);
      for (const a of along(run, p.pos.x, p.pos.y + 0.4, p.pos.z, f, l, 0.6)) hit(a, 0.8 + 0.5 * k, 2, 4);
      run.combat.dash(f, l); run.level.launched();
      run.level.manner.line(p.pos.x, p.pos.y + 0.3, p.pos.z, f, l, 0.3);
    },
  },
  // whom the third swing meets, it meets again a second later
  [SECOND_HAND]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.4 * p.size;
      for (const a of along(run, p.pos.x, y, p.pos.z, d, 3.4, 1.2)) run.crew.again.repeat(a, 11);
    },
    slam(run) { const p = run.player; for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 3.6 + a.kind.box.w / 2 && Math.abs(a.my - p.pos.y - 1) < 2.6) run.crew.again.repeat(a, 12); },
    // held: it goes all the way round you, once or, held long enough, twice
    charged(run, d, k, hit) {
      const p = run.player;
      run.sfx('sweep', { pitch: 2 });
      run.crew.again.round(d, (3.4 + 1.1 * k) * (0.4 + 0.6 * p.size), k > 0.95 ? 2 : 1, (a, times) => { if (hit(a, (0.9 + 0.5 * k) * times, 6, 4)) run.combat.chain(); });
    },
  },
  // the third swing looses an arrow: out through all of them, and back through all of them
  [RETURNING_BOW]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.45 * p.size;
      run.crew.again.loose(p.pos.x + d.x * 0.5, y + d.y * 0.5, p.pos.z + d.z * 0.5, d, 9, 7);
      run.sfx('swish', { pitch: 7 });
    },
    // down on them: one to either side
    slam(run, n) { const p = run.player, d = p.aimDir(), l = Math.hypot(d.x, d.z) || 1; if (n) for (const s of [-1, 1]) run.crew.again.loose(p.pos.x, p.pos.y + 0.8, p.pos.z, { x: d.x / l * s, y: 0, z: d.z / l * s }, 7, 7); },
    charged(run, d, k) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.45 * p.size;
      run.crew.again.loose(p.pos.x + d.x * 0.5, y + d.y * 0.5, p.pos.z + d.z * 0.5, d, 11 + 5 * k, 11 + 7 * k, 1.8);
      run.sfx('swish', { pitch: 2 });
    },
  },
  // the third swing throws the hook: whoever it catches is pulled to your feet
  [EAVE_HOOK]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.45 * p.size, l = along(run, p.pos.x, y, p.pos.z, d, 8, 1.1).filter((a) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) > 2.2).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
      cord(run, p.pos.x, y, p.pos.z, l[0] ? { x: l[0].pos.x, y: l[0].my, z: l[0].pos.z } : { x: p.pos.x + d.x * 8, y: y + d.y * 8, z: p.pos.z + d.z * 8 });
      run.sfx('swish', { pitch: 5 });
      for (const a of l.slice(0, 2)) reel(run, a);
    },
    // down on them: all who stand round come in under the next blow
    slam(run) { const p = run.player; for (const a of run.actors.list) if (!a.dead && a.up === p.up && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 6.5 && Math.abs(a.my - p.pos.y - 1) < 2.6) reel(run, a); },
    // held: far out along the ground. Where a street hangs over you it goes up there too, and they come down on your side of the sky
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.45 * p.size, l = 9 + 4 * k, h = Math.hypot(d.x, d.z) || 1, x = p.pos.x + d.x / h * 3, z = p.pos.z + d.z / h * 3, n = run.level.snatch(x, z, 3 + 1.6 * k);
      if (run.level.twin) cord(run, p.pos.x, y, p.pos.z, { x, y: p.pos.y + (p.up > 0 ? 17 : -15), z });
      if (n) { run.sfx('sweep', { pitch: 3 }); run.punch(0, 4); }
      const f = along(run, p.pos.x, y, p.pos.z, d, l, 1.4);
      cord(run, p.pos.x, y, p.pos.z, { x: p.pos.x + d.x * l, y: y + d.y * l, z: p.pos.z + d.z * l });
      for (const a of f) if (hit(a, 0.9 + 0.4 * k, 0, 0)) reel(run, a);
    },
  },
  // every blow falls twice: here, and straight across on the other street. Without one: behind you
  [MIRROR_BLADES]: {
    swung(run, third, d) {
      const l = mirrored(run, d, third ? 2.9 : 2.2);
      shade(run, d, third ? 4.2 : 3);
      for (const a of l) if (run.actors.hit(a, { dmg: third ? 9 : 5, x: a.pos.x - d.x, z: a.pos.z - d.z, push: third ? 5 : 2, lift: third ? 4 : 1.5, heavy: third, stop: 0.03, from: 'world' })) {
        run.combat.chain();
        run.level.manner.blow({ a, x: a.pos.x, y: a.my, z: a.pos.z, d, big: third, how: null, first: false, far: run.level.twin ? 2 : 1, step: 0 });
      }
    },
    slam(run) { const p = run.player; for (const a of mirrored(run, p.aimDir(), 4)) if (run.actors.hit(a, { dmg: 11, x: p.pos.x, z: p.pos.z, push: 5, lift: 6, heavy: true, stop: 0.04, from: 'world' })) run.combat.chain(); },
    // held: all the way round, on both streets
    charged(run, d, k, hit) {
      const p = run.player, r = 3.2 + 1.2 * k, twin = run.level.twin;
      for (let i = 0; i < 4; i++) { const u = i * 1.571, q = { x: d.x * Math.cos(u) - d.z * Math.sin(u), y: 0, z: d.z * Math.cos(u) + d.x * Math.sin(u) }; run.level.manner.heave(p.pos.x, p.pos.y + p.box.h * 0.55, p.pos.z, q, k * 0.6, r * 0.8); if (twin) shade(run, q, 4.4); }
      for (const a of run.actors.list) if (!a.dead && !a.n.over && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < r + a.kind.box.w / 2 && (twin && a.up !== p.up || Math.abs(a.my - p.pos.y - 1) < 2.4)) if (hit(a, 1.05 + 0.55 * k, 5, 5)) run.combat.chain();
    },
    finish(run) { run.flip.refill(); },
  },
  // it rings, and it gets cold: whoever is cold is slow, and in the end stands still
  [SNOW_BELL]: {
    cut: (a) => (a.n.chill > 0 ? (stuck(a) ? 1.7 : 1.3) : 1),
    swung(run, third) {
      if (!third) return;
      const p = run.player;
      run.sfx('hour', { pitch: 9, vol: 0.3 });
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 5 && (run.level.twin || Math.abs(a.my - p.pos.y - 1) < 3)) run.crew.snow.chill(a, 2.6);
      run.crew.snow.flakes(p.pos.x, p.pos.y + 1, p.pos.z, 1, 16, 0);
    },
    slam(run) { const p = run.player; run.crew.snow.fall(p.pos.x, p.pos.y + 1, p.pos.z, 4.5, 2.5); },
    charged(run, _d, k, hit) {
      const p = run.player;
      run.sfx('hour', { pitch: 4, vol: 0.45 });
      run.crew.snow.fall(p.pos.x, p.pos.y + 1, p.pos.z, 5.5 + 2 * k, 4 + 2 * k);
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 3.6 + k && Math.abs(a.my - p.pos.y - 1) < 2.6) hit(a, 0.7 + 0.4 * k, 6, 4);
      run.crew.snow.flakes(p.pos.x, p.pos.y + 1, p.pos.z, 1.5, 26, 0);
    },
  },
  // every blow draws a stroke on whoever it meets; the fourth finishes the drawing, and out of it flies a dragon
  [FINISHING_STROKE]: {
    cut(a, run) { return sketch(run, a, 1) ? 1.4 : 1; },
    // held: two strokes on everybody in one long line
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.45 * p.size, l = 5 + 2 * k;
      run.level.manner.line(p.pos.x, y, p.pos.z, d, l, 0.7);
      for (const a of along(run, p.pos.x, y, p.pos.z, d, l, 1.3)) { if (k > 0.95) sketch(run, a, 1); hit(a, 1 + 0.5 * k, 2, 3); }
    },
  },
  // it counts what it hits, and with the thirteenth the hour strikes: they all stand still, as if time did
  [THIRTEENTH]: {
    cut(a, run) { count(run, a); return stuck(a) ? 1.35 : 1; },
    // held: all the way round, slow and heavy
    charged(run, d, k, hit) {
      const p = run.player, r = 3 + 1.2 * k;
      for (let i = 0; i < 3; i++) { const u = i * 2.094, q = { x: d.x * Math.cos(u) - d.z * Math.sin(u), y: 0, z: d.z * Math.cos(u) + d.x * Math.sin(u) }; run.level.manner.heave(p.pos.x, p.pos.y + p.box.h * 0.5, p.pos.z, q, k * 0.7, r * 0.8); }
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < r + a.kind.box.w / 2 && Math.abs(a.my - p.pos.y - 1) < 2.5 && hit(a, 1.1 + 0.6 * k, 5, 4) && k > 0.95) count(run, a);
    },
  },
  // the third swing turns the world over for whoever it meets: up, and down again
  [TOPSY]: {
    swung(run, third, d) { if (third) { const p = run.player; heft(run, along(run, p.pos.x, p.pos.y + 1, p.pos.z, d, 3.4, 1.3)); } },
    // held: everybody round you
    charged(run, d, k, hit) {
      const p = run.player, r = 3 + 1.4 * k, all: Actor[] = [];
      for (const s of [1, -1]) run.level.manner.heave(p.pos.x, p.pos.y + p.box.h * 0.5, p.pos.z, { x: d.x * s, y: 0.3, z: d.z * s }, k * 0.7, r * 0.8);
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < r + a.kind.box.w / 2 && Math.abs(a.my - p.pos.y - 1) < 2.5 && hit(a, 0.7 + 0.5 * k, 1, 3)) all.push(a);
      if (k > 0.6) heft(run, all);
    },
  },
  // the third swing is a great paw: down on all who stand ahead
  [CATS_PAW]: {
    swung(run, third, d) { if (!third) return; const p = run.player, h = Math.hypot(d.x, d.z) || 1, k = 0.5 + 0.5 * p.size; paw(run, p.pos.x + d.x / h * 2.6 * k, p.pos.z + d.z / h * 2.6 * k, 2.7, 11); },
    slam(run) { const p = run.player; paw(run, p.pos.x, p.pos.z, 4, 8); },
    // held: you pounce, as far as there is room, and it comes down with you
    charged(run, d, k, hit) {
      const p = run.player, h = Math.hypot(d.x, d.z) || 1, f = { x: d.x / h, y: 0, z: d.z / h }, l = clearWay(run, f, 4.5 + 3 * k);
      for (const a of along(run, p.pos.x, p.pos.y + p.box.h * 0.5, p.pos.z, f, l, 0.9)) hit(a, 0.5 + 0.3 * k, 2, 2);
      run.combat.dash(f, l); run.sfx('swish', { pitch: -4 });
      const x = p.pos.x + f.x * (l + 0.8), z = p.pos.z + f.z * (l + 0.8);
      run.crew.again.in(0.08, null, () => { if (!p.dead) paw(run, x, z, 2.8 + 0.8 * k, 10 + 6 * k); });
    },
    finish(run) { run.player.hp = Math.min(20, run.player.hp + 0.5); },
  },
  // it has a beat of its own: whoever strikes as it passes the middle strikes much harder
  [PENDULUM]: {
    cut: (_a, run) => (run.crew.again.beat ? 1.9 : 0.9),
    swung(run, third, d, n) {
      const g = run.crew.again, on = g.beat && n > 0, p = run.player;
      g.swung(n > 0);
      if (on) { run.sfx('hour', { pitch: 5, vol: 0.35 }); run.punch(0, 2.5); }
      if (!third) return;
      for (const a of along(run, p.pos.x, p.pos.y + 1, p.pos.z, d, 4, 1.4)) a.stun = Math.max(a.stun, (on ? 1.2 : 0.6) * (1 - a.kind.weight * 0.7));
    },
    slam(run) { const p = run.player; run.crew.again.swung(true); for (const a of run.actors.list) if (!a.dead && a.onGround && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 6 && Math.abs(a.my - p.pos.y - 1) < 2.6) { const w = 1 - a.kind.weight * 0.85; a.vel.y = Math.max(a.vel.y, 7 * w); a.onGround = false; a.stun = Math.max(a.stun, 0.9 * w); } },
    // held: out on its rod, through everybody in front, and back again the other way
    charged(run, d, k, hit) {
      const p = run.player, l = 4.4 + 1.4 * k, go = (back: boolean, early: boolean): void => {
        const y = p.pos.y + p.eyeHeight() - 0.7 * p.size;
        run.level.manner.heave(p.pos.x, y, p.pos.z, back ? { x: d.x, y: d.y + 0.25, z: d.z } : d, k, l * 0.8);
        for (const a of along(run, p.pos.x, y, p.pos.z, d, l, 1.5)) if (hit(a, (back ? 1 : 0.9) * (1 + 0.6 * k) * (early ? 1.4 : 1), 5, 5) && back) { const w = 1 - a.kind.weight * 0.8; a.vel.x = -d.x * 6 * w; a.vel.z = -d.z * 6 * w; run.combat.chain(); }
        if (back) { run.sfx('heave', { pitch: 3, vol: 0.7 }); run.shake(0.18, 0.1); }
      };
      go(false, false); run.crew.again.swung(false);
      run.crew.again.in(BEAT, null, (early) => { if (!p.dead) go(true, early); });
    },
  },
};
/** An ordinary bow: the right button is the rift's, so it is drawn with the left one, like a charged blow. */
const BOW: Arm = {
  charged(run, d, k) {
    if (run.player.shoot(0.35 + 0.65 * k, d)) run.sfx('swish', { pitch: 3 });
    else run.host.toast('You need arrows to shoot');
  },
};
export const armOf = (id: number): Arm | undefined => ARMS[id] ?? (id && hasDef(id) && def(id).bow ? BOW : undefined);
export const ownArm = (id: number): boolean => id in ARMS;

/** Fire along `d`, `l` long. */
export function tongue(run: { level: { paper: boolean } } | null, x: number, y: number, z: number, d: Dir, l: number, n: number): void {
  const paper = run?.level.paper;
  for (let i = 0, c = particles.amount(n); i < c; i++) {
    const t = Math.random(), w = 0.12 + t * 0.55, s = l * 3.2 * (0.75 + Math.random() * 0.4), q = Math.random();
    particles.add({ kind: paper ? P.INK : P.PIXEL, x: x + d.x * 0.7 + (Math.random() - 0.5) * w * 0.4, y: y + d.y * 0.7 + (Math.random() - 0.5) * w * 0.4, z: z + d.z * 0.7 + (Math.random() - 0.5) * w * 0.4, vx: d.x * s + (Math.random() - 0.5) * w * 6, vy: d.y * s + (Math.random() - 0.2) * w * 5, vz: d.z * s + (Math.random() - 0.5) * w * 6,
      life: 0.24 + Math.random() * 0.16, size: 0.1 + 0.14 * t, grow: 0.06, r: paper ? 0.5 : 0.95, g: paper ? 0.05 + q * 0.18 : 0.18 + q * 0.4, b: paper ? 0.02 : q * 0.08, a: 0.92, lit: LIT.SELF, drag: 1.4, inT: 0.01 + t * 0.03, outT: 0.14 });
  }
}
/** A long line of ink ahead. */
function brush(run: Run, x: number, y: number, z: number, d: Dir, l: number): void {
  if (run.level.paper) { run.level.manner.line(x, y, z, d, l, 1.5); return; }
  run.level.manner.marks.add({ kind: M.CUT, x: x + d.x * l / 2, y: y + d.y * l / 2, z: z + d.z * l / 2, dx: d.x, dy: d.y, dz: d.z, w: l, h: 1.1, bend: 0.1, life: 0.4, color: 0x15161b, a: 0.94, dry: 0.5 });
}
/** A broad stroke left in the air ahead. */
export function stroke(x: number, y: number, z: number, d: Dir): void {
  const yaw = Math.atan2(d.x, d.z);
  for (let i = 0, n = particles.amount(34); i < n; i++) {
    const k = i / n * 2 - 1, u = yaw + k * 1.05, r = 2.5 + Math.random() * 0.8;
    particles.add({ kind: P.INK, x: x + Math.sin(u) * r, y: y + d.y * r + k * 0.9 + (Math.random() - 0.5) * 0.35, z: z + Math.cos(u) * r, vx: Math.sin(u) * 1.6, vy: -0.4, vz: Math.cos(u) * 1.6, life: 0.3 + Math.random() * 0.3, size: 0.2, grow: 0.07, r: 0.02, g: 0.022, b: 0.03, a: 0.92, grav: 3, drag: 2, lit: LIT.SELF, inT: 0.01, outT: 0.25 });
  }
}
/** Wind you can see. */
export function gust(x: number, y: number, z: number, d: Dir): void {
  for (let i = 0, n = particles.amount(26); i < n; i++) {
    const a = Math.random() * 6.28, q = Math.random() * 0.9, s = 13 + Math.random() * 8;
    particles.add({ kind: i % 3 ? P.PUFF : P.DOT, x: x + d.x * 0.8 + Math.cos(a) * q, y: y + d.y * 0.8 + Math.sin(a) * q, z: z + d.z * 0.8 + Math.sin(a * 1.7) * q, vx: d.x * s, vy: d.y * s + (Math.random() - 0.4) * 2, vz: d.z * s, life: 0.3 + Math.random() * 0.25, size: i % 3 ? 0.3 : 0.12, grow: 1, r: 0.74, g: 0.76, b: 0.74, a: 0.26, drag: 2.2, lit: LIT.SELF, inT: 0.02, outT: 0.25 });
  }
}
