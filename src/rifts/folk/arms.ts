// What the rifts' own weapons do in a rift: each changes how you fight there by
// the rift's rule. Combat.ts asks for the one in hand with every blow. (In the
// main world: abroad.ts.)

import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { GREAT_BRUSH, IRON_FAN, MATCH_STAFF, PAPER_KNIFE, SLINGSHOT } from './items';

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

/** can't move: held by ink, knocked silly */
export const stuck = (a: Actor): boolean => a.stun > 0.25 || a.n.held > 0 || a.n.ink > 0;

const ARMS: Record<number, Arm> = {
  // the third swing is a stroke of ink: it holds whoever it meets, colours what is drawn, and costs no drop
  [GREAT_BRUSH]: {
    swung(run, third, d) {
      if (!third) return;
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.4;
      stroke(p.pos.x, y, p.pos.z, d);
      if (run.level.daub(p.pos.x + d.x * 2.6, y + d.y * 2.6, p.pos.z + d.z * 2.6)) return;
      for (const a of run.actors.list) if (!a.dead && Math.hypot(a.pos.x - p.pos.x - d.x * 2.6, a.my - y - d.y * 2.6, a.pos.z - p.pos.z - d.z * 2.6) < 3) { a.stun = Math.max(a.stun, 1.1 * (1 - a.kind.weight * 0.7)); a.flash = 1; }
    },
    slam(run) { const p = run.player; run.level.daub(p.pos.x, p.pos.y + 0.6 * p.up, p.pos.z); },
    // held: one long line. It goes through everybody, and in the scroll it stays for a while and carries you
    charged(run, d, k, hit) {
      const p = run.player, y = p.pos.y + p.eyeHeight() - 0.5, l = 4 + 5 * k;
      for (let i = 0, n = particles.amount(60); i < n; i++) { const t = i / n * l; particles.add({ kind: P.DOT, x: p.pos.x + d.x * t, y: y + d.y * t + (Math.random() - 0.5) * 0.5, z: p.pos.z + d.z * t, vx: d.x * 2, vy: -0.6, vz: d.z * 2, life: 0.35 + t * 0.03, size: 0.42 - t * 0.02, grow: 0.12, r: 0.02, g: 0.022, b: 0.03, a: 0.95, grav: 2, lit: LIT.SELF, inT: 0.01 + t * 0.012, outT: 0.25 }); }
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
      gust(p.pos.x, y, p.pos.z, d);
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
      for (let i = 0, n = particles.amount(40); i < n; i++) { const a = i / n * 6.28 * 3, r = 0.6 + (i / n) * 2.4; particles.add({ kind: i % 3 ? P.PUFF : P.DOT, x: p.pos.x + Math.cos(a) * r, y: p.pos.y + (u > 0 ? 0.1 : p.box.h), z: p.pos.z + Math.sin(a) * r, vx: -Math.sin(a) * 4, vy: (7 + Math.random() * 7) * u, vz: Math.cos(a) * 4, life: 0.45 + Math.random() * 0.3, size: 0.34, grow: 1, r: 0.86, g: 0.9, b: 0.93, a: 0.45, drag: 1.6, lit: LIT.SELF, inT: 0.02, outT: 0.3 }); }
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
      for (let i = 0, n = particles.amount(26); i < n; i++) { const t = i / n * (l + 1); particles.add({ kind: P.SPARK, x: x + f.x * t, y: y + 0.12 * Math.sin(i), z: z + f.z * t, vx: f.x * 5, vy: 0, vz: f.z * 5, life: 0.22, size: 0.2, grow: 0, r: 0.95, g: 0.97, b: 1, a: 0.9, add: true, lit: LIT.SELF, outT: 0.16 }); }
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
      for (let i = 0, n = particles.amount(24); i < n; i++) { const t = i / n * l; particles.add({ kind: P.SPARK, x: p.pos.x + f.x * t, y: p.pos.y + 0.25, z: p.pos.z + f.z * t, vx: f.x * 6, vy: 0.4, vz: f.z * 6, life: 0.24, size: 0.12, grow: 0, r: 1, g: 0.75, b: 0.45, a: 0.9, add: true, lit: LIT.SELF, outT: 0.16 }); }
    },
  },
};
export const armOf = (id: number): Arm | undefined => ARMS[id];

/** Fire along `d`, `l` long. */
export function tongue(run: { level: { paper: boolean } } | null, x: number, y: number, z: number, d: Dir, l: number, n: number): void {
  const add = !run?.level.paper;
  for (let i = 0, c = particles.amount(n); i < c; i++) {
    const t = Math.random(), w = 0.12 + t * 0.55, s = l * 3.2 * (0.75 + Math.random() * 0.4), q = Math.random();
    particles.add({ kind: P.DOT, x: x + d.x * 0.7 + (Math.random() - 0.5) * w * 0.4, y: y + d.y * 0.7 + (Math.random() - 0.5) * w * 0.4, z: z + d.z * 0.7 + (Math.random() - 0.5) * w * 0.4, vx: d.x * s + (Math.random() - 0.5) * w * 6, vy: d.y * s + (Math.random() - 0.2) * w * 5, vz: d.z * s + (Math.random() - 0.5) * w * 6,
      life: 0.24 + Math.random() * 0.16, size: 0.2 + 0.25 * t, grow: 0.2, r: 1, g: add ? 0.3 + q * 0.45 : 0.18 + q * 0.3, b: q * 0.15, a: 0.85, add, lit: LIT.SELF, drag: 1.4, inT: 0.01 + t * 0.03, outT: 0.2 });
  }
}
/** A broad stroke left in the air ahead. */
export function stroke(x: number, y: number, z: number, d: Dir): void {
  const yaw = Math.atan2(d.x, d.z);
  for (let i = 0, n = particles.amount(34); i < n; i++) {
    const k = i / n * 2 - 1, u = yaw + k * 1.05, r = 2.5 + Math.random() * 0.8;
    particles.add({ kind: P.DOT, x: x + Math.sin(u) * r, y: y + d.y * r + k * 0.9 + (Math.random() - 0.5) * 0.35, z: z + Math.cos(u) * r, vx: Math.sin(u) * 1.6, vy: -0.4, vz: Math.cos(u) * 1.6, life: 0.3 + Math.random() * 0.3, size: 0.34, grow: 0.1, r: 0.02, g: 0.022, b: 0.03, a: 0.92, grav: 3, drag: 2, lit: LIT.SELF, inT: 0.01, outT: 0.25 });
  }
}
/** Wind you can see. */
export function gust(x: number, y: number, z: number, d: Dir): void {
  for (let i = 0, n = particles.amount(26); i < n; i++) {
    const a = Math.random() * 6.28, q = Math.random() * 0.9, s = 13 + Math.random() * 8;
    particles.add({ kind: i % 3 ? P.PUFF : P.DOT, x: x + d.x * 0.8 + Math.cos(a) * q, y: y + d.y * 0.8 + Math.sin(a) * q, z: z + d.z * 0.8 + Math.sin(a * 1.7) * q, vx: d.x * s, vy: d.y * s + (Math.random() - 0.4) * 2, vz: d.z * s, life: 0.3 + Math.random() * 0.25, size: i % 3 ? 0.3 : 0.12, grow: 1, r: 0.86, g: 0.9, b: 0.93, a: 0.42, drag: 2.2, lit: LIT.SELF, inT: 0.02, outT: 0.25 });
  }
}
