// Pets that live at a pet bed: they wander about it by day, sleep round it at
// night, come running when you are back, and one of them has something for you
// each morning. Nothing hurts them there, and while you are far off they stand
// still (or aren't there at all).

import { I, def, isLiquid, isSolid } from '../Blocks';
import type { Entity } from '../EntityManager';
import { m } from '../../i18n';
import { particles } from '../gfx/Particles';
import { PET_BED } from './items';
import { voiceOf } from './voice';
import type { Pet, PetHost, Pets, Spot } from './Pets';

const { hypot, sin, cos, floor, random, atan2, min } = Math;
/** how far you may be while they are there, and while they move */
const SEEN = 48, MOVES = 26;
/** how far they stray from the bed */
const ROAM = 5;

/** What one may bring, by who it is; the last list is everybody else's. */
const GIFTS: Record<string, [number, number][]> = {
  ink_carp: [[I.INK_SAC, 2], [I.RAW_FISH, 1], [I.CLAY_BALL, 4]],
  cog_owl: [[I.REDSTONE, 4], [I.COPPER_INGOT, 1], [I.FEATHER, 2]],
  fluffling: [[I.STRING, 3], [I.COOKIE, 2], [I.APPLE, 1]],
  blocklet: [[I.STICK, 4], [I.CLAY_BALL, 3], [I.GOLD_NUGGET, 2]],
  ash_fox: [[I.COAL, 3], [I.GOLD_NUGGET, 3], [I.BLAZE_POWDER, 1]],
  whale_calf: [[I.BONE_MEAL, 4], [I.QUARTZ, 3]],
  eaves_ray: [[I.FEATHER, 2], [I.AMETHYST, 1], [I.CLAY_BALL, 4]],
  '': [[I.APPLE, 1], [I.STRING, 2], [I.FLINT, 2], [I.COAL, 2], [I.GOLD_NUGGET, 2]],
};

export class Home {
  /** you were away long enough to be greeted; how long since you came back */
  private away = 0;
  private greet = 0;
  private t = 0;
  /** who has this morning's present */
  private giver: Pet | null = null;
  private missing = 0;
  constructor(private h: PetHost, private pets: Pets) {}

  private far(s: Spot): number { const p = this.h.player; return p ? hypot(p.pos.x - s.x - 0.5, p.pos.z - s.z - 0.5) : Infinity; }
  /** Should it be standing there now? */
  about(p: Pet): boolean { return this.pets.atHome(p) && p.home!.dim === this.h.world.dimension && this.far(p.home!) < SEEN; }

  private clear(x: number, y: number, z: number): boolean { const id = this.h.world.getBlock(floor(x), floor(y), floor(z)); return !isSolid(id) && !isLiquid(id); }
  /** A free place round the bed, its own by its number among them. */
  private place(s: Spot, n: number, r = 1.35): { x: number; y: number; z: number } | null {
    for (let i = 0; i < 8; i++) {
      const a = (n * 3 + i) * Math.PI / 4, x = s.x + 0.5 + cos(a) * r, z = s.z + 0.5 + sin(a) * r;
      for (const dy of [0, 1, -1]) if (this.clear(x, s.y + dy, z) && this.clear(x, s.y + dy + 1, z) && !this.clear(x, s.y + dy - 1, z)) return { x, y: s.y + dy, z };
    }
    return this.clear(s.x + 0.5, s.y + 1, s.z + 0.5) ? { x: s.x + 0.5, y: s.y + 0.45, z: s.z + 0.5 } : null;
  }
  /** Where it appears. */
  door(p: Pet): { x: number; y: number; z: number } | null {
    const s = p.home!, w = this.h.world;
    if (!this.h.keeper.ready(s.x, s.z)) return null;
    if (w.getBlock(s.x, s.y, s.z) !== PET_BED) return null;
    const at = this.place(s, this.number(p));
    return at && this.pets.floats(this.pets.form(p).kind!) ? { ...at, y: at.y + 0.6 } : at;
  }
  private number(p: Pet): number { let n = 0; for (const o of this.pets.list) { if (o === p) break; if (o.home && o.home.x === p.home!.x && o.home.z === p.home!.z) n++; } return n; }
  private gone(p: Pet): void {
    this.pets.settleAt(p, null);
    this.h.onToast?.(m('Its bed is gone: {mob} is back in its orb.', { mob: this.pets.nameOf(p) }));
  }

  /** Who lives at this bed. */
  at(s: Spot): Pet[] { return this.pets.list.filter((p) => p.home && p.home.x === s.x && p.home.y === s.y && p.home.z === s.z && p.home.dim === s.dim); }

  // --- every frame ------------------------------------------------------------------------

  update(dt: number): void {
    this.greet -= dt;
    if ((this.t += dt) < 0.5) return;
    const step = this.t, w = this.h.world, dim = w.dimension as string;
    this.t = 0;
    let near = Infinity, any = false, lost: Pet | null = null;
    for (const p of this.pets.list) {
      const s = p.home;
      if (!s || s.dim !== dim) continue;
      any = true;
      near = min(near, this.far(s));
      if (near < SEEN && this.h.keeper.ready(s.x, s.z) && w.getBlock(s.x, s.y, s.z) !== PET_BED) lost = p;
    }
    // (missing for a few seconds, not just while a chunk settles)
    this.missing = lost ? this.missing + step : 0;
    if (lost && this.missing > 3) { this.gone(lost); this.missing = 2.5; return; }
    if (!any || near > 20) { this.away += step; return; }
    if (near > 11) return;
    if (this.away > 45) this.greet = 7;
    this.away = 0;
    this.morning();
  }

  /** Once a day, after sunrise, one of those at home comes with a present. */
  private morning(): void {
    const now = this.pets.clock(), day = floor(now), t = now - day;
    if (this.giver) { if (!this.pets.list.includes(this.giver) || !this.pets.entity(this.giver) || !this.pets.atHome(this.giver)) this.giver = null; return; }
    if (t < 0.01 || t > 0.45) return;
    const here: Pet[] = [];
    for (const p of this.pets.list) {
      if ((p.gift ?? -1) >= day) return;
      if (this.about(p) && this.pets.entity(p)) here.push(p);
    }
    if (here.length) this.giver = here[day % here.length];
  }
  private give(e: Entity, p: Pet): void {
    const h = this.h, me = h.player!, list = GIFTS[p.sp] ?? GIFTS[''], day = floor(this.pets.clock()), [id, n] = list[(day * 7 + p.lvl) % list.length];
    this.giver = null;
    p.gift = day;
    const d = h.spawnDrop(e.pos.x, e.pos.y + e.box.h * 0.6, e.pos.z, id, n), l = hypot(me.pos.x - e.pos.x, me.pos.z - e.pos.z) || 1;
    d.vel.x = (me.pos.x - e.pos.x) / l * 2.4; d.vel.y = 3.2; d.vel.z = (me.pos.z - e.pos.z) / l * 2.4;
    this.pat(e);
    h.onToast?.(m('{mob} has something for you: {item}', { mob: this.pets.nameOf(p), item: m(def(id).label) }));
  }

  /** You stroke it. */
  pat(e: Entity): void {
    this.h.spawnHearts(e.pos.x, e.pos.y + e.box.h, e.pos.z);
    this.h.audio.mobSound(voiceOf(e), 0.6, 'idle');
    e.mx.act = '';
    e.sitting = false;
    if (e.onGround) e.vel.y = 4;
  }

  drive(e: Entity, dt: number): void {
    const p = e.pet!, s = p.home!, me = this.h.player!, x = e.mx, mv = this.pets.move, g = mv.goal, up = this.pets.floats(e.kind as string);
    const you = hypot(me.pos.x - e.pos.x, me.pos.z - e.pos.z);
    e.target = null;
    if (you > MOVES) { e.vel.x = e.vel.y = e.vel.z = 0; this.h.placeMob(e, dt); return; }
    const day = this.pets.clock() % 1, night = day > 0.53 && day < 0.98 && this.h.world.dimension === 'overworld', n = this.number(p);
    if (hypot(e.pos.x - s.x - 0.5, e.pos.z - s.z - 0.5) > ROAM + 8 || Math.abs(e.pos.y - s.y) > 7) { const to = this.door(p); if (!to) return; e.pos.x = to.x; e.pos.y = to.y; e.pos.z = to.z; e.vel.x = e.vel.y = e.vel.z = 0; }
    g.near = 0.35; g.yaw = null; g.top = up ? 1.7 : e.moveSpeed * 0.7;
    const bringing = this.giver === p;
    if ((bringing || (this.greet > 0 && !night)) && you < 16 && !me.dead) {
      // to you, stopping short, each on its own side
      e.sitting = false; if (x.act === 'sleep') x.act = '';
      const a = n * 0.8 + 0.4, r = bringing ? 1.2 : 1.9;
      g.x = me.pos.x + cos(a) * r; g.z = me.pos.z + sin(a) * r; g.y = me.pos.y + (up ? 1 : 0); g.top = 5; g.near = 0.7;
      g.yaw = atan2(e.pos.x - me.pos.x, e.pos.z - me.pos.z);
      if (you < 3.2) {
        if (bringing) this.give(e, p);
        else if (random() < dt * 0.7) this.pat(e);
      }
    } else if (night) {
      if (!x.hasGoal) { x.hasGoal = true; const to = n ? this.place(s, n, 1.25) : null; x.gx = to ? to.x : s.x + 0.5; x.gz = to ? to.z : s.z + 0.5; x.gy = to ? to.y : s.y + 0.2; x.dry = 0; }
      x.dry += dt;
      const off = hypot(x.gx - e.pos.x, x.gz - e.pos.z);
      if (off < 0.6 || x.dry > 9) {
        // curled up where it lies
        e.sitting = true;
        if (x.act !== 'sleep') x.act = 'sleep';
        if (random() < dt * 0.35) particles.zzz(e.pos.x - sin(e.visYaw) * e.box.w * 0.5, e.pos.y + e.box.h * 0.8, e.pos.z - cos(e.visYaw) * e.box.w * 0.5);
      }
      g.x = x.gx; g.z = x.gz; g.y = x.gy + (up ? 0.6 : 0);
    } else {
      if (x.hasGoal) { x.hasGoal = false; x.retarget = 0; e.sitting = false; }
      if (x.act === 'sleep') x.act = '';
      if ((x.retarget -= dt) <= 0) {
        x.retarget = 4 + random() * 6;
        const a = random() * 6.283, r = 1.2 + random() * (ROAM - 1.2);
        x.gx = s.x + 0.5 + cos(a) * r; x.gz = s.z + 0.5 + sin(a) * r;
        if (random() < 0.25) { x.gx = e.pos.x; x.gz = e.pos.z; } // (stays put for once)
        if (random() < 0.12) this.h.audio.mobSound(voiceOf(e), 0.4 * Math.max(0, 1 - you / 18));
      }
      g.x = x.gx; g.z = x.gz; g.y = up ? mv.floorAt(e.pos.x, e.pos.y, e.pos.z) + 0.9 + sin(e.age * 0.8) * 0.3 : s.y;
      if (you < 4.5 && hypot(e.vel.x, e.vel.z) < 0.5) g.yaw = atan2(e.pos.x - me.pos.x, e.pos.z - me.pos.z);
    }
    if (up) mv.fly(e, dt, g); else mv.walk(e, dt, g);
  }
}
