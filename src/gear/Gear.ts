// What the gear from the rifts does while it is worn or held. The engine asks
// at four moments: a landing, a blow taken, the use button held, a swing.

import type { AudioEngine } from '../engine/Audio';
import { ARMOR_CHEST, ARMOR_FEET, B, def, enchLevel } from '../engine/Blocks';
import type { Entity, EntityManager } from '../engine/EntityManager';
import { LIT, P, particles } from '../engine/gfx/Particles';
import type { Player } from '../engine/Player';
import type { Renderer } from '../engine/Renderer';
import { E } from '../echoes/ids';
import { m, type Msg } from '../i18n';
import type { Rifts } from '../rifts/Rifts';
import { CLOAK, SOLES, WATCH, landing, ring } from './data';

export interface GearHost { player: Player; entities: EntityManager; audio: AudioEngine; renderer: Renderer; rifts: Rifts | null; toast(x: string | Msg): void; /** the tile lantern hangs near */ soft(): boolean }

export const wears = (p: Player, id: number): boolean => p.inventory.armor[id === E.TILE_BOOTS ? ARMOR_FEET : ARMOR_CHEST]?.id === id;

/** Bosses and big works shrug it off: they stand nowhere, their fight moves them. */
const boss = (a: { kind: { speed: number; flies?: boolean } }): boolean => a.kind.speed === 0 && !!a.kind.flies;

export class Gear {
  private inkRest = 0;
  private watchRest = 0;
  private held = 0;
  private spent = false;
  constructor(private h: GearHost) {}

  /** The run under way, if the player is in one. */
  private run() { const r = this.h.rifts; return r?.inside && r.run && !r.run.home ? r.run : null; }
  private foes(reach: number): Entity[] {
    const { player: p, entities: en } = this.h;
    return en.entities.filter((e) => en.isMob(e) && !e.dead && !e.pet && !e.tamed && e.kind !== 'villager' && e !== p.riding && en.hostile(e) && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < reach + e.box.w / 2 && Math.abs(e.pos.y - p.pos.y) < 3);
  }
  private wear(slot: number, by = 1): void {
    const inv = this.h.player.inventory, s = inv.armor[slot];
    if (!s || this.h.player.mode === 'creative' || Math.random() >= 1 / (1 + enchLevel(s, 'unbreaking'))) return;
    s.dur = (s.dur ?? def(s.id).durability ?? 1) - by;
    if (s.dur <= 0) { inv.armor[slot] = null; this.h.audio.play('snap'); this.h.toast(m('Your {item} broke!', { item: m(def(s.id).label) })); }
    inv.onChange();
  }

  /** The player came down `fall` blocks and is about to be hurt by `dmg`. */
  landed(fall: number, dmg: number): number {
    const { player: p, entities: en, audio } = this.h, boots = wears(p, E.TILE_BOOTS), hit = boots && !this.run() && p.size === 1 ? ring(fall) : 0;
    if (hit > 0) {
      const y = p.up > 0 ? p.pos.y : p.pos.y + p.box.h;
      let n = 0;
      for (const e of this.foes(SOLES.reach)) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
        en.hurt(e, hit, dx, dz, p);
        e.vel.x += dx / l * 6; e.vel.z += dz / l * 6; e.vel.y = Math.max(e.vel.y, 5); n++;
      }
      // chips of tile and dust in a ring
      for (let i = 0, c = particles.amount(30); i < c; i++) {
        const u = i / c * 6.283, s = 4.5 + Math.random() * 2, chip = i % 3 === 0;
        particles.add({ kind: chip ? P.PIXEL : P.PUFF, x: p.pos.x + Math.cos(u) * 0.6, y: y + 0.12 * p.up, z: p.pos.z + Math.sin(u) * 0.6, vx: Math.cos(u) * s, vy: (chip ? 2.6 : 0.4) * p.up, vz: Math.sin(u) * s,
          life: chip ? 0.6 : 0.45, size: chip ? 0.1 : 0.28, grow: chip ? 0 : 0.7, r: chip ? 0.18 : 0.6, g: chip ? 0.27 : 0.58, b: chip ? 0.36 : 0.55, a: chip ? 1 : 0.42, grav: chip ? 14 * p.up : 0, drag: chip ? 1 : 4, outT: 0.3 });
      }
      audio.dig('stone', n ? 1.1 : 0.8, 0.8, B.ROOF_TILES);
      if (n) p.addExhaustion(0.2);
    }
    if (boots && dmg > 0) this.wear(ARMOR_FEET, 1);
    return landing(dmg, boots, this.h.soft());
  }

  /** A blow got through to the player. */
  struck(): void {
    const p = this.h.player;
    if (this.inkRest > 0 || !wears(p, E.STRAW_CLOAK) || p.dead) return;
    const run = this.run();
    let n = 0;
    if (run) { for (const a of run.actors.list) if (!a.dead && !boss(a) && Math.hypot(a.pos.x - p.pos.x, a.my - p.pos.y - 0.9, a.pos.z - p.pos.z) < CLOAK.reach + a.kind.box.w / 2) { a.slow = CLOAK.secs; n++; } } else for (const e of this.foes(CLOAK.reach)) if (this.h.entities.claim(e)) { e.slow = CLOAK.secs; n++; }
    this.inkRest = n ? CLOAK.rest : 1.5;
    this.h.audio.play('splash', 0.5);
    for (let i = 0, c = particles.amount(34); i < c; i++) {
      const u = Math.random() * 6.283, s = 2 + Math.random() * 4;
      particles.add({ kind: i % 4 ? P.DOT : P.PUFF, x: p.pos.x, y: p.pos.y + 1, z: p.pos.z, vx: Math.cos(u) * s, vy: 1.4 + Math.random() * 2.4, vz: Math.sin(u) * s, life: 0.55 + Math.random() * 0.4, size: 0.1 + Math.random() * 0.16, r: 0.012, g: 0.014, b: 0.024, a: 0.92, grav: 11, drag: 0.8, outT: 0.2 });
    }
  }

  /** The use button with the watch in hand: held for a moment, everything close stops. */
  watch(dt: number, clicked: boolean): void {
    const { player: p, audio, renderer, toast } = this.h;
    if (this.spent && !clicked) return;
    if (this.watchRest > 0) { if (clicked) { audio.play('fail'); toast(m('Ready again in {n} s', { n: Math.ceil(this.watchRest) })); this.spent = true; } return; }
    if (clicked) { this.spent = false; this.held = 0; audio.play('click', 0.7); }
    this.fresh = 0.12;
    if ((this.held += dt) < WATCH.hold) return;
    this.held = 0; this.spent = true; this.watchRest = WATCH.rest;
    renderer.triggerSwing();
    const run = this.run();
    if (run) { for (const a of run.actors.list) if (!a.dead && !boss(a) && Math.hypot(a.pos.x - p.pos.x, a.my - p.pos.y - 0.9, a.pos.z - p.pos.z) < WATCH.reach) { a.still = a.kind.weight > 0.7 ? WATCH.big : WATCH.secs; this.stopped(a.pos.x, a.my, a.pos.z); } } else for (const e of this.foes(WATCH.reach)) if (this.h.entities.claim(e)) { e.still = e.box.h > 2.4 ? WATCH.big : WATCH.secs; this.stopped(e.pos.x, e.pos.y + e.box.h / 2, e.pos.z); }
    audio.play('anchorDeplete', 0.7);
    for (let i = 0, c = particles.amount(40); i < c; i++) { // a ring of light runs out to where it reaches
      const u = i / c * 6.283;
      particles.add({ kind: P.PIXEL, x: p.pos.x + Math.cos(u) * 0.6, y: p.pos.y + 0.5, z: p.pos.z + Math.sin(u) * 0.6, vx: Math.cos(u) * 15, vy: 0, vz: Math.sin(u) * 15, life: 0.55, size: 0.1, grow: 0, r: 1, g: 0.72, b: 0.28, a: 0.85, lit: LIT.SELF, drag: 0.9, outT: 0.25 });
    }
    const inv = p.inventory, s = inv.getSelected();
    if (s && p.mode === 'survival' && Math.random() < 1 / (1 + enchLevel(s, 'unbreaking'))) {
      s.dur = (s.dur ?? def(s.id).durability ?? 1) - 1;
      if (s.dur <= 0) { inv.slots[inv.selected] = null; audio.play('snap'); toast(m('Your {item} broke!', { item: m(def(E.POCKET_WATCH).label) })); }
      inv.onChange();
    }
  }
  private fresh = 0;
  private stopped(x: number, y: number, z: number): void {
    for (let i = 0; i < 12; i++) { const u = i / 12 * 6.283; particles.add({ kind: P.PIXEL, x: x + Math.cos(u) * 0.55, y: y + Math.sin(u) * 0.55, z, vx: 0, vy: 0, vz: 0, life: 1.2, size: i % 3 ? 0.07 : 0.13, r: 1, g: 0.74, b: 0.3, a: 0.9, lit: LIT.SELF, outT: 0.6 }); }
  }

  /** seconds until the watch goes again (for a test, a badge) */
  get rest(): number { return this.watchRest; }

  update(dt: number): void {
    if (this.inkRest > 0) this.inkRest -= dt;
    if (this.watchRest > 0) { this.watchRest -= dt; if (this.watchRest <= 0 && this.h.player.heldId() === E.POCKET_WATCH) this.h.audio.play('click', 0.6); }
    if (this.fresh > 0 && (this.fresh -= dt) <= 0) this.held = 0; // (let go too soon)
  }
}
