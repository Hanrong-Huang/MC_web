// What the fluffling does: it brings you what lies about; as a cat it carries a
// bag; as the clockwork one it carries you as well. What it fetches stays the
// dropped thing it was until you have it, so nothing is lost on the way. The
// bag belongs to the pet's record, not to its body: a rest, a call back or a
// save leave it as it is.

import { def, hasDef } from '../Blocks';
import { ChestState, type Inventory, type Slot } from '../Inventory';
import type { Entity } from '../EntityManager';
import { moveEntity } from '../Physics';
import { damp } from '../ease';
import { particles } from '../gfx/Particles';
import { BAG } from './data';
import type { Pet, PetHost, Pets } from './Pets';

const { hypot, sin, cos, min, max, abs } = Math;
/** how far it runs for something */
const FETCH = 11;

/** Put a stack into slots, onto its own kind first; answers what is left. */
export function stow(slots: Slot[], s: NonNullable<Slot>): number {
  const single = s.dur !== undefined || !!s.ench || s.mob !== undefined, most = def(s.id).stack;
  let n = s.count;
  if (!single) for (const o of slots) if (n > 0 && o && o.id === s.id && o.dur === undefined && !o.ench && o.mob === undefined && o.count < most) { const k = min(n, most - o.count); o.count += k; n -= k; }
  for (let i = 0; i < slots.length && n > 0; i++) if (!slots[i]) { const k = min(n, most); slots[i] = { ...s, count: k }; n -= k; }
  return n;
}

/** A bag as a save has it: only the filled places. */
export type BagSave = [place: number, item: NonNullable<Slot>][];

export class Fluff {
  /** the thing it is after, and whether it has it already */
  private prey: Entity | null = null;
  private has = false;
  private lookT = 0;
  /** things you threw away yourself: left where they are */
  private leave = new WeakSet<Entity>();
  constructor(private h: PetHost, private pets: Pets) {}

  // --- the bag -------------------------------------------------------------------------

  /** Its bag, as large as its form allows (or as full as it is already). */
  bag(p: Pet): ChestState | null {
    const size = p.sp === 'fluffling' ? BAG[p.form] ?? 0 : 0;
    if (!size) return null;
    const b = p.bag ??= Object.assign(new ChestState(), { slots: [] as Slot[] });
    while (b.slots.length < size) b.slots.push(null);
    return b;
  }
  static used(p: Pet): number { return p.bag ? p.bag.slots.filter((s) => s).length : 0; }
  static save(p: Pet): BagSave | undefined {
    const out: BagSave = [];
    p.bag?.slots.forEach((s, i) => { if (s && s.count > 0) out.push([i, { ...s }]); });
    return out.length ? out : undefined;
  }
  static load(raw: unknown): ChestState | undefined {
    if (!Array.isArray(raw)) return undefined;
    const b = Object.assign(new ChestState(), { slots: [] as Slot[] });
    for (const r of raw.slice(0, 64)) {
      const s = Array.isArray(r) ? r[1] as NonNullable<Slot> : null, at = Array.isArray(r) && Number.isInteger(r[0]) ? max(0, min(63, r[0] as number)) : 0;
      if (!s || typeof s !== 'object' || !hasDef(s.id) || !Number.isFinite(s.count) || s.count < 1) continue;
      while (b.slots.length <= at) b.slots.push(null);
      const item = { ...s, count: min(def(s.id).stack, Math.floor(s.count)) };
      if (!b.slots[at]) b.slots[at] = item; else b.slots.push(item);
    }
    return b.slots.length ? b : undefined;
  }
  /** Move everything into the player's own bag; false when some of it has no room. */
  empty(p: Pet, inv: Inventory): boolean {
    if (!p.bag) return true;
    const b = p.bag.slots;
    for (let i = 0; i < b.length; i++) { const s = b[i]; if (s) { const left = stow(inv.slots, s); if (left > 0) s.count = left; else b[i] = null; } }
    inv.onChange();
    return b.every((s) => !s);
  }

  // --- fetching ----------------------------------------------------------------------------

  private room(e: Entity, d: Entity): boolean {
    const inv = this.h.player!.inventory;
    for (const s of inv.slots) if (!s || (s.id === d.itemId && s.dur === undefined && !s.ench && s.count < def(d.itemId).stack)) return true;
    const b = !this.h.net && e.pet ? this.bag(e.pet) : null;
    return !!b && b.slots.some((s) => !s || (s.id === d.itemId && s.dur === undefined && !s.ench && s.count < def(d.itemId).stack));
  }
  private look(e: Entity): void {
    const p = this.h.player!, dim = this.h.world.dimension;
    let best = FETCH;
    for (const d of this.h.entities) {
      if (d.kind !== 'drop' || d.dead || d.dropDim !== dim) continue;
      if (d.age < 0) { this.leave.add(d); continue; } // (thrown a moment ago)
      if (d.remote || d.reelT > 0 || d.age < 0.8 || this.leave.has(d)) continue;
      const mine = hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z), far = hypot(d.pos.x - e.pos.x, d.pos.z - e.pos.z);
      if (mine < 2.6 || mine > FETCH + 3 || far >= best || abs(d.pos.y - e.pos.y) > 4 || !this.room(e, d)) continue;
      best = far; this.prey = d;
    }
  }
  private drop(): void { this.prey = null; this.has = false; }

  drive(e: Entity, dt: number): void {
    const p = this.h.player!, mv = this.pets.move, x = e.mx, g = mv.goal;
    this.lookT -= dt;
    if (this.prey && (this.prey.dead || this.prey.remote || this.prey.dropDim !== this.h.world.dimension || e.target || p.dead)) this.drop();
    if (!this.prey && !e.sitting && !e.target && !p.dead && this.lookT <= 0) { this.lookT = 0.4; this.look(e); }
    const d = this.prey;
    if (x.act === 'carry' && !this.has) x.act = '';
    if (!d || e.sitting) { if (e.sitting) this.drop(); mv.walk(e, dt); return; }
    if (!this.has) {
      g.x = d.pos.x; g.y = d.pos.y; g.z = d.pos.z; g.near = 0.3; g.yaw = null; g.top = 6.2;
      mv.walk(e, dt, g);
      const far = hypot(d.pos.x - e.pos.x, d.pos.z - e.pos.z);
      if (far < 0.6 + e.box.w / 2 && abs(d.pos.y - e.pos.y) < 1.4) { this.has = true; x.act = 'carry'; this.h.audio.play('pop', 0.35); } else if ((x.dry += dt) > 7) { this.leave.add(d); x.dry = 0; this.drop(); } // (can't get at it)
      return;
    }
    x.dry = 0;
    g.x = p.pos.x; g.y = p.pos.y; g.z = p.pos.z; g.near = 1.1; g.yaw = null; g.top = 6.2;
    mv.walk(e, dt, g);
    // held in its mouth, and let go at your feet: from there you pick it up as ever
    const far = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z), nose = e.box.w * 0.7 + 0.1, step = min(dt, 0.1);
    if (far < 2 || !this.room(e, d)) {
      const cat = e.pet && !this.h.net && !this.roomInBag(d) ? this.bag(e.pet) : null;
      if (cat) { const left = stow(cat.slots, item(d)); if (left <= 0) { d.dead = true; particles.glint(e.pos.x, e.pos.y + 0.6, e.pos.z, 4); this.h.audio.play('pop', 0.5); } else d.count = left; }
      this.drop();
      return;
    }
    const tx = e.pos.x - sin(e.visYaw) * nose - d.pos.x, ty = e.pos.y + e.box.h * 0.45 - d.pos.y, tz = e.pos.z - cos(e.visYaw) * nose - d.pos.z;
    d.vel.x = tx * 14; d.vel.y = ty * 14; d.vel.z = tz * 14;
    if (hypot(tx, ty, tz) > 3) { d.pos.x += tx; d.pos.y += ty; d.pos.z += tz; } else moveEntity(this.h.world, d.pos, d.vel, step, d.box);
    d.vel.x = d.vel.y = d.vel.z = 0;
  }
  private roomInBag(d: Entity): boolean {
    for (const s of this.h.player!.inventory.slots) if (!s || (s.id === d.itemId && s.dur === undefined && !s.ench && s.count < def(d.itemId).stack)) return true;
    return false;
  }

  // --- riding ---------------------------------------------------------------------------------

  /** The clockwork cat runs like a horse and jumps better. */
  ride(e: Entity, dt: number, fwd: number, strafe: number, yaw: number, jump: boolean): void {
    const h = this.h, s = sin(yaw), c = cos(yaw);
    let x = -s * fwd + c * strafe, z = -c * fwd - s * strafe;
    const l = hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    e.yaw = yaw;
    const r = h.applyGroundMove(e, dt, x, z, fwd > 0 ? 9.6 : 5);
    if (jump && e.onGround) { e.vel.y = 12.4; h.audio.play('jump', 0.6); } else if ((r.hitX || r.hitZ) && e.onGround && l > 0) e.vel.y = 8.9;
    e.mx.pitch = damp(e.mx.pitch, 0, 5, dt);
    h.tintMob(e);
    h.animateMob(e, dt, h.player!);
    e.visYaw = yaw;
    h.placeMob(e, dt);
    if (e.onGround && hypot(e.vel.x, e.vel.z) > 2 && (e.restT -= dt) <= 0) { e.restT = 0.27; h.audio.play('hoof', 0.5); }
  }
}

const item = (d: Entity): NonNullable<Slot> => ({ id: d.itemId, count: d.count, ...(d.dmg > 0 ? { dur: d.dmg } : {}), ...(d.mob !== undefined ? { mob: d.mob } : {}), ...(d.ench ? { ench: d.ench } : {}) });
