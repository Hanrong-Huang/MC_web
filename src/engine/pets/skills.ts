// What monsters learn at level 15. The spider's is a line in Player (it takes
// you up walls); here are the creeper's tunnel, blasted the way you look, the
// shellcrab's shell between you and a shot, and the lampwick's flame for meat
// (its light is in owl.ts).

import { B, BLAST_PROOF, canHarvest, def, hasDef, isLiquid } from '../Blocks';
import type { Entity } from '../EntityManager';
import { smeltResult } from '../Inventory';
import { m } from '../../i18n';
import { particles } from '../gfx/Particles';
import { SKILL_LEVEL } from './data';
import type { PetHost, Pets } from './Pets';

const FUSE = 1, COOL = 20, DEEP = 5, REACH = 7;

interface Job { e: Entity; t: number; sat: boolean; x: number; y: number; z: number; d: [number, number, number]; tool: number; layer: number; found: Map<number, number> }

export class Skills {
  private job: Job | null = null;
  private cool = 0;
  private shell = 0;
  private fire = 0;
  constructor(private h: PetHost, private pets: Pets) {}

  // --- the shellcrab -------------------------------------------------------------------

  /** A monster's shot is about to hit you: does the crab jump in? Then it flies back. */
  blocks(shot: Entity): boolean {
    if (this.shell > 0) return false;
    const h = this.h, p = h.player!, e = this.pets.along('shellcrab', SKILL_LEVEL);
    if (!e || Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z) > 12) return false;
    this.shell = 1.5;
    const v = shot.vel, l = Math.hypot(v.x, v.z) || 1;
    // the crab is there, shell first
    const x = p.pos.x - v.x / l * 0.9, z = p.pos.z - v.z / l * 0.9;
    if (!h.world.isSolidAt(Math.floor(x), Math.floor(p.pos.y), Math.floor(z))) { e.pos.x = x; e.pos.y = p.pos.y; e.pos.z = z; e.vel.x = e.vel.z = 0; e.vel.y = 3; }
    e.yaw = e.visYaw = Math.atan2(v.x, v.z);
    e.swingT = 0.3;
    shot.pos.x -= v.x / l * 0.6; shot.pos.z -= v.z / l * 0.6;
    shot.owner = 'pet';
    v.x *= -0.8; v.z *= -0.8; v.y = Math.abs(v.y) * 0.3 + (shot.proj === 'arrow' ? 2 : 0);
    h.audio.play('hit', 0.9); h.audio.play('arrowHit', 0.8);
    particles.glint(shot.pos.x, shot.pos.y, shot.pos.z, 7);
    return true;
  }

  // --- the lampwick ------------------------------------------------------------------------

  /** Raw food in hand, and a flame to hold it over? */
  cooks(e: Entity, held: number): boolean {
    const out = held && e.pet?.sp === 'lampwick' && e.pet.lvl >= SKILL_LEVEL ? smeltResult(held) : undefined;
    return out !== undefined && !!def(out).food;
  }
  /** Up to eight at a time. */
  cook(e: Entity): void {
    const h = this.h, p = h.player!, inv = p.inventory, s = inv.getSelected(), out = s && smeltResult(s.id);
    if (!s || !out) return;
    if (this.fire > 0) { h.onToast?.(m('It has to catch its breath: {n} s', { n: Math.ceil(this.fire) })); return; }
    this.fire = 3;
    const n = Math.min(8, s.count);
    s.count -= n;
    if (s.count <= 0) inv.slots[inv.selected] = null;
    const left = inv.add(out, n);
    if (left > 0) h.spawnDrop(p.pos.x, p.pos.y + 1, p.pos.z, out, left);
    inv.onChange();
    e.swingT = 0.3;
    h.audio.play('fizz', 0.5);
    for (let i = 0; i < 9; i++) particles.flame(e.pos.x + (Math.random() - 0.5) * 0.5, e.pos.y + e.box.h * (0.5 + Math.random() * 0.6), e.pos.z + (Math.random() - 0.5) * 0.5, 0.1);
  }

  /** Pressing this creeper with a pickaxe in hand sets it off. */
  blastReady(e: Entity, held: number): boolean {
    return e.pet?.sp === 'creeper' && e.pet.lvl >= SKILL_LEVEL && hasDef(held) && def(held).toolInfo?.kind === 'pickaxe';
  }

  /** Start its fuse. Always answers the press, with a word when nothing happens. */
  blast(e: Entity): boolean {
    const h = this.h, p = h.player!;
    if (this.job) return true;
    if (this.cool > 0) { h.onToast?.(m('It has to catch its breath: {n} s', { n: Math.ceil(this.cool) })); return true; }
    const d = p.lookDir(), eye = p.pos.y + p.eyeHeight();
    const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
    const dir: [number, number, number] = ay > 0.8 ? [0, Math.sign(d.y), 0] : ax > az ? [Math.sign(d.x), 0, 0] : [0, 0, Math.sign(d.z)];
    const hit = h.world.raycast(p.pos.x, eye, p.pos.z, d.x, d.y, d.z, REACH);
    if (!hit) { h.onToast?.(m('Look at the rock it should blast.')); return true; }
    const feet = Math.floor(p.pos.y + 0.1);
    // level with your feet, so that you can walk in
    const y = dir[1] === 0 && Math.abs(hit.y - (feet + 1)) <= 1 ? feet + 1 : hit.y;
    this.job = { e, t: 0, sat: e.sitting, x: hit.x, y, z: hit.z, d: dir, tool: p.heldId(), layer: 0, found: new Map() };
    e.sitting = true;
    e.target = null;
    e.state = 'fuse';
    e.fuseT = FUSE;
    e.yaw = dir[1] ? p.yaw : Math.atan2(-dir[0], -dir[2]);
    h.audio.play('fuse', h.orbVol(e.pos.x, e.pos.y, e.pos.z));
    return true;
  }

  update(dt: number): void {
    this.cool = Math.max(0, this.cool - dt);
    this.shell = Math.max(0, this.shell - dt);
    this.fire = Math.max(0, this.fire - dt);
    const j = this.job;
    if (!j) return;
    if (j.e.dead) { this.job = null; return; }
    j.t += dt;
    if (j.t < FUSE) { j.e.state = 'fuse'; j.e.fuseT = 1.5 * (1 - j.t / FUSE); return; }
    if (j.layer === 0) {
      const h = this.h;
      j.e.state = 'idle';
      j.e.sitting = j.sat;
      h.audio.play('explode', 0.7 * h.orbVol(j.x, j.y, j.z));
      particles.blast(j.x + 0.5 - j.d[0], j.y + 0.5 - j.d[1], j.z + 0.5 - j.d[2], 2);
    }
    // one slice of rock every other frame or so
    if (j.t < FUSE + j.layer * 0.05) return;
    this.slice(j);
    if (++j.layer < DEEP) return;
    this.job = null;
    this.cool = COOL;
    // what came loose lies in piles where the tunnel begins
    const x = j.x + 0.5, y = j.y + 0.2, z = j.z + 0.5;
    for (const [id, n] of j.found) for (let left = n; left > 0; left -= def(id).stack) this.h.spawnDrop(x, y, z, id, Math.min(left, def(id).stack));
  }

  /** Three by three across the way it goes. */
  private slice(j: Job): void {
    const h = this.h, w = h.world, [dx, dy, dz] = j.d;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const x = j.x + dx * j.layer + (dx ? 0 : a), y = j.y + dy * j.layer + (dy ? 0 : b), z = j.z + dz * j.layer + (dz ? 0 : dx ? a : b);
      const id = w.getBlock(x, y, z);
      if (!this.rock(id, j.tool) || w.blockEntities.has(`${x},${y},${z}`) || h.canDestroyBlock?.(x, y, z, '') === false) continue;
      w.setBlock(x, y, z, B.AIR);
      if (a === 0 && b === 0) h.spawnBlockParticles(x, y, z, id, 8);
      const d = def(id).drop;
      if (d === null) continue;
      const what = d ?? { id, min: 1, max: 1 };
      const n = what.min + Math.floor(Math.random() * ((what.max ?? what.min) - what.min + 1));
      if (n > 0) j.found.set(what.id, (j.found.get(what.id) ?? 0) + n);
    }
  }

  /** Stone, ore and earth that the pickaxe in hand could take; never what is built of wood. */
  private rock(id: number, tool: number): boolean {
    if (id === B.AIR || isLiquid(id) || BLAST_PROOF.has(id) || !hasDef(id)) return false;
    const d = def(id);
    return d.solid && d.hardness >= 0 && d.hardness < 30 && (d.tool === 'pickaxe' || d.tool === 'shovel') && canHarvest(id, tool);
  }
}
