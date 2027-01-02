// Who still lives in a beaten rift. A handful of its creatures keep to the dark
// corners and to the places that opened after the clear (map marks `foe`): they
// come up when you walk near, never where a light burns, never by your bed, and
// once a corner is cleared it stays quiet for a while. A lamp keeps it so for good.

import { clamp01 } from '../../engine/ease';
import { CX, CY, CZ } from '../../engine/Chunk';
import type { World } from '../../engine/World';
import type { Spot } from '../build';
import type { Actor, Kind } from '../run/Actors';
import type { Run } from '../run/Run';

/** how near you come before one gets up, how far off it is let go, how far a light reaches */
const WAKE = 17, FAR = 44, LIT = 9, MOST = 5;
/** seconds a corner stays empty once its creature is beaten */
const QUIET = 420;

interface Nook { at: Spot; rest: number; a: Actor | null; kind: number }

/** Does anything burn within `r` of here? */
export function lit(w: World, x: number, y: number, z: number, r: number): boolean {
  const c0 = Math.floor((x - r) / CX), c1 = Math.floor((x + r) / CX), d0 = Math.floor((z - r) / CZ), d1 = Math.floor((z + r) / CZ);
  for (let cx = c0; cx <= c1; cx++) for (let cz = d0; cz <= d1; cz++) {
    const c = w.getChunk(cx, cz);
    if (!c) continue;
    for (const set of [c.torches, c.glowers]) for (const i of set) if (Math.hypot(cx * CX + (i & 15) + 0.5 - x, (i >> 8) - y, cz * CZ + ((i >> 4) & 15) + 0.5 - z) < r) return true;
  }
  return false;
}

export interface Dweller { kind: Kind; /** what it leaves behind: item, how many at most, how often */ drop?: [number, number, number][] }
/** The same creature, walking about freely instead of keeping to the picture it fought in. */
export function roam(k: Kind, o: { hp?: number; dmg: number; reach: number; speed: number; wind?: number; /** what its model calls the blow */ blow?: string }): Kind {
  const wind = o.wind ?? 0.6, blow = o.blow ?? 'cut';
  return {
    ...k, id: k.id, hp: o.hp ?? k.hp, speed: o.speed, guard: undefined, beaten: undefined,
    // (its own start first: how it stands is worked out from what that sets)
    start(a, run) { k.start?.(a, run); a.awake = false; a.rest = 0.6 + Math.random(); a.n.way = Math.random() * 6.28; a.n.seed = Math.random() * 6.28; },
    hurt(a) { if (a.state !== blow) a.enter('idle'); a.rest = Math.max(a.rest, 0.35); },
    think(a, run, dt) {
      const p = run.player, dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1, level = Math.abs(p.pos.y - a.pos.y) < 2.2, far = Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z);
      if (!a.awake && d < 9 && level && !p.dead) { a.awake = true; run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 5, vol: 0.5 }); }
      if (a.awake && (d > 22 || p.dead || far > 20)) { a.awake = false; a.enter('idle'); }
      const step = (x: number, z: number, v: number): void => {
        const l = Math.hypot(x, z) || 1, ux = x / l, uz = z / l, w = a.kind.box.w / 2 + 0.4, X = Math.floor(a.pos.x + ux * w), Y = Math.floor(a.pos.y + 0.1), Z = Math.floor(a.pos.z + uz * w);
        if (!a.kind.flies && a.onGround && !run.world.isSolidAt(X, Y - 1, Z) && !run.world.isSolidAt(X, Y - 2, Z)) return; // (not over an edge)
        a.go.x = ux * v; a.go.z = uz * v;
        if (a.n.wall > 0 && a.onGround) a.vel.y = 8.6;
      };
      if (a.kind.flies) a.go.y = Math.max(-2, Math.min(2, (a.awake ? p.pos.y + 1.2 : a.home.y + 1.6 + Math.sin(a.age + a.n.seed) * 0.5) - a.pos.y));
      if (!a.awake) {
        if ((a.n.turn = (a.n.turn ?? 0) - dt) < 0) { a.n.turn = 2 + Math.random() * 4; a.n.way = far > 5 ? Math.atan2(a.home.z - a.pos.z, a.home.x - a.pos.x) : Math.random() * 6.28; a.n.go = Math.random() < 0.55 ? 1 : 0; }
        a.face = NaN;
        if (a.n.go) step(Math.cos(a.n.way), Math.sin(a.n.way), o.speed * 0.35);
        return;
      }
      if (a.state !== blow) a.face = Math.atan2(-dx, -dz);
      if (a.state === 'wind') {
        a.heat = Math.max(a.heat, clamp01(a.t / wind));
        if (a.t > wind) { a.enter(blow); a.n.hit = 0; a.vel.x = dx / d * 5; a.vel.z = dz / d * 5; run.sfx('swish', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 3 }); }
      } else if (a.state === blow) {
        if (!a.n.hit && a.t < 0.24 && d < o.reach && level) { a.n.hit = 1; run.strike(o.dmg, a.pos.x, a.pos.z, 4); }
        if (a.t > 0.6) { a.rest = 0.9 + Math.random() * 0.8; a.enter('idle'); }
      } else if (d > o.reach - 0.4) step(dx, dz, o.speed);
      else if (a.rest <= 0 && level) { a.enter('wind'); run.sfx('warn', { x: a.pos.x, y: a.my, z: a.pos.z, pitch: 2, vol: 0.6 }); }
    },
  };
}

export class Life {
  private nooks: Nook[];
  private t = 0;
  private next = 0;
  /** somebody is up and near: the hand strikes rather than digs */
  near = false;

  constructor(private run: Run, private who: Dweller[]) { this.nooks = run.map.all('foe').map((at, i) => ({ at, rest: 0, a: null, kind: i })); }

  update(dt: number): void {
    const run = this.run, l = run.actors.list, p = run.player;
    this.near = false;
    for (const a of l) if (!a.dead && a.awake && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 6 && Math.abs(a.my - p.pos.y - 0.9) < 4) this.near = true;
    if (l.length || run.combat.combo) { run.combat.update(dt); if (run.combat.stop <= 0) run.actors.update(dt); }
    for (const n of this.nooks) if (n.rest > 0) n.rest -= dt;
    if ((this.t -= dt) > 0 || !this.who.length) return;
    this.t = 0.4;
    // one corner a time: is it near, dark and out of sight of the bed?
    for (const n of this.nooks) if (n.a) {
      if (n.a.dead) { n.a = null; n.rest = QUIET; } else if (Math.hypot(n.a.pos.x - p.pos.x, n.a.pos.z - p.pos.z) > FAR) { run.actors.away(n.a); n.a = null; }
    }
    if (!this.nooks.length || p.dead || run.actors.count() >= MOST) return;
    const n = this.nooks[this.next = (this.next + 1) % this.nooks.length], q = n.at, d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z, (q.y - p.pos.y) * 1.4);
    if (n.a || n.rest > 0 || d > WAKE || d < 6) return;
    const w = run.world, x = Math.floor(q.x), y = Math.floor(q.y), z = Math.floor(q.z), bed = run.rifts.bed;
    if (y < 1 || y >= CY - 2 || !w.getChunk(x >> 4, z >> 4)?.ready || w.isSolidAt(x, y, z) || w.isSolidAt(x, y + 1, z) || !w.isSolidAt(x, y - 1, z)) return; // (built over: it is the player's now)
    if (lit(w, q.x, q.y, q.z, LIT) || (bed && Math.hypot(bed.x - q.x, bed.z - q.z) < 24)) return;
    n.a = run.actors.add(this.who[n.kind % this.who.length].kind, q.x, q.y + 0.02, q.z, 1, Math.random() * 6.28);
  }

  /** One of them was beaten: what it leaves. */
  beaten(a: Actor): void {
    const w = this.who.find((k) => k.kind.id === a.kind.id);
    for (const [id, n, odds] of w?.drop ?? []) if (Math.random() < odds) this.run.host.entities.spawnDrop(a.pos.x, a.my, a.pos.z, id, 1 + Math.floor(Math.random() * n));
  }
}
