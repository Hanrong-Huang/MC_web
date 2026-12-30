// What monsters learn at level 15. The spider's is a line in Player (it takes
// you up walls); the creeper's is here: a tunnel blasted the way you look.

import { B, BLAST_PROOF, canHarvest, def, hasDef, isLiquid } from '../Blocks';
import type { Entity } from '../EntityManager';
import { m } from '../../i18n';
import { particles } from '../gfx/Particles';
import { SKILL_LEVEL } from './data';
import type { PetHost, Pets } from './Pets';

const FUSE = 1, COOL = 20, DEEP = 5, REACH = 7;

interface Job { e: Entity; t: number; sat: boolean; x: number; y: number; z: number; d: [number, number, number]; tool: number; layer: number; found: Map<number, number> }

export class Skills {
  private job: Job | null = null;
  private cool = 0;
  constructor(private h: PetHost, private pets: Pets) {}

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
