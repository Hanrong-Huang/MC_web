// One visit to a rift: what every rift has in common. The level (one folder per
// rift) says what is where and what happens; here are the camps, falling and
// trying again, the ability, fighting, hints, air and sound.

import type * as THREE from 'three';
import type { AudioEngine } from '../../engine/Audio';
import type { Player } from '../../engine/Player';
import type { Renderer } from '../../engine/Renderer';
import type { World } from '../../engine/World';
import { reducedMotion } from '../../engine/ease';
import { m } from '../../i18n';
import { RiftAudio, type RiftSfx, type SfxAt } from '../audio';
import { riftMap, type RiftMap, type Spot } from '../build';
import { RIFT_NAMES, type RiftId } from '../ids';
import type { PlayerRules } from '../gravity';
import type { Rifts, RiftHost, RiftSave } from '../Rifts';
import { Actor, Actors } from './Actors';
import { Combat } from './Combat';
import { Flip } from './Flip';
import type { Level } from './Level';
import { RiftUI } from './UI';

type Make = (run: Run) => Level;
const LEVELS: Partial<Record<RiftId, () => Promise<Make>>> = {
  city: async () => { const { City } = await import('../city/level'); return (run) => new City(run); },
};
export const level = (id: RiftId): Promise<Make> => LEVELS[id]?.() ?? Promise.reject(new Error(`No rift "${id}"`));

export { RiftAudio };
export class Run implements PlayerRules {
  readonly host: RiftHost;
  readonly world: World;
  readonly player: Player;
  readonly scene: THREE.Scene;
  readonly map: RiftMap;
  readonly actors: Actors;
  readonly combat: Combat;
  readonly flip: Flip;
  readonly ui: RiftUI;
  readonly audio: RiftAudio;
  readonly level: Level;
  /** the run is over and the place is the player's own */
  home = false;
  part: number;
  /** seconds in this part since it was set up */
  t = 0;
  private retrying = false;
  private over = false;

  constructor(readonly rifts: Rifts, readonly id: RiftId, readonly save: RiftSave, make: Make) {
    const h = this.host = rifts.host;
    this.world = h.world; this.player = h.player; this.scene = h.renderer.scene;
    this.map = riftMap(id);
    this.part = save.part;
    this.actors = new Actors(this);
    this.combat = new Combat(this);
    this.flip = new Flip(h.player);
    this.audio = new RiftAudio(h.audio as AudioEngine, id);
    this.ui = new RiftUI(this);
    this.level = make(this);
    this.part = Math.min(this.part, this.level.parts.length - 1);
  }

  camp(): Spot { return this.map.at(this.level.parts[this.part].camp); }

  // --- in, on, again --------------------------------------------------------------------

  /** The player has just arrived. */
  start(): void {
    this.player.rules = this;
    this.player.portalExitPending = true;
    this.stand();
    this.level.begin(this.part);
    this.audio.enter();
    this.ui.title(m(RIFT_NAMES[this.id]), this.level.parts[this.part].name);
    this.sfx('title');
  }

  /** On your feet, at the last camp or another safe spot. */
  private stand(c: Spot = this.camp(), up: 1 | -1 = this.level.parts[this.part].up ?? 1): void {
    const p = this.player;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.ensureChunk(Math.floor(c.x / 16) + dx, Math.floor(c.z / 16) + dz);
    p.pos = { x: c.x, y: up > 0 ? c.y + 0.01 : c.y - 1.81, z: c.z };
    p.vel = { x: 0, y: 0, z: 0 };
    p.yaw = c.yaw ?? 0; p.pitch = 0;
    p.flying = p.sprinting = false;
    p.clearFall();
    this.flip.set(up);
    this.combat.reset();
    this.t = 0;
  }

  /** A camp is reached: from now on you start here. */
  reach(part: number): void {
    if (part <= this.part) return;
    this.part = this.save.part = part;
    this.t = 0;
    const p = this.player;
    p.hp = 20;
    if (p.hunger < 14) p.hunger = 14;
    this.sfx('camp');
    this.ui.part(this.level.parts[part].name);
    this.level.begin(part);
    this.host.save();
  }

  /** The player's health ran out, or the player fell out of the place. */
  fell(): boolean {
    if (this.home) return false;
    if (this.retrying) return true;
    this.retrying = true;
    this.save.falls++;
    this.sfx('retry');
    void this.again();
    return true;
  }
  /** Fell out of the place: back to the last safe spot for a heart, or, with no
   *  such spot or no heart to spare, to the camp. */
  private lost(): void {
    const at = this.level.rescue(), p = this.player;
    if (!at || this.retrying) { this.fell(); return; }
    this.retrying = true;
    this.save.falls++;
    this.sfx('retry');
    p.untouchable = true;
    void this.host.cover(0.2).then(() => {
      if (!this.over) {
        this.stand(at, at.up ?? 1);
        if (p.mode === 'survival') p.hp = Math.max(2, p.hp - 2);
        this.host.arrive();
      }
      p.untouchable = false;
      this.retrying = false;
      return this.host.lift(0.3);
    });
  }
  private async again(): Promise<void> {
    const p = this.player, hunger = p.hunger;
    p.dead = true; // (no control and no blows until you stand again)
    await this.host.cover(0.28);
    if (!this.over) {
      p.respawn(this.camp());
      p.hunger = Math.max(10, hunger);
      this.stand();
      this.actors.clear();
      this.level.begin(this.part);
      this.host.arrive();
    }
    this.retrying = false;
    void this.host.lift(0.35);
  }

  // --- the player's part --------------------------------------------------------------------

  swing(): boolean {
    if (this.home) return false;
    this.combat.press();
    return true;
  }
  /** A finger on the world hits, rather than uses what is in the hand. */
  fights(): boolean { return !this.home && this.combat.near(5); }

  /** The ability key: in this rift, whatever its rule is. */
  ability(): void {
    if (this.player.dead || !this.host.playing()) return;
    const was = this.player.up;
    if (this.flip.turn()) { this.sfx(was > 0 ? 'flip' : 'flipBack'); this.ui.used(); } else this.sfx('flipDud');
  }

  onSlam(n: number): void { this.level.slammed(n); }
  beaten(a: Actor): void {
    this.flip.refill();
    this.sfx('beaten', { x: a.pos.x, y: a.my, z: a.pos.z });
    this.level.beaten(a);
  }

  /** A blow to the player from somewhere. Returns whether it hurt. */
  strike(dmg: number, x: number, z: number, push = 5, why = 'Beaten in a rift'): boolean {
    const p = this.player;
    if (p.dead || p.untouchable || this.flip.since < 0.12) return false;
    const hurt = p.damage(dmg, undefined, why);
    if (hurt) p.applyKnockback(p.pos.x - x, p.pos.z - z, push);
    return hurt;
  }

  shake(seconds: number, size: number): void {
    const p = this.player;
    if (reducedMotion() || size < p.shakeMag * (p.shakeT / p.shakeDur)) return;
    p.shakeT = p.shakeDur = seconds; p.shakeMag = size;
  }
  sfx(name: RiftSfx, at?: SfxAt): void { this.audio.sfx(name, at); }

  // --- each frame ---------------------------------------------------------------------------------

  update(dt: number): void {
    const p = this.player, playing = this.host.playing();
    this.flip.update(dt);
    this.combat.update(dt);
    if (playing) this.save.time += dt;
    this.t += dt;
    const live = this.combat.stop > 0 ? 0 : dt;
    this.level.update(live, dt);
    if (live > 0) this.actors.update(live);
    const [lo, hi] = this.level.bounds();
    if (!p.dead && (p.pos.y < lo || p.pos.y > hi)) this.lost();
    // camps ahead
    if (!p.dead) for (let i = this.part + 1; i < this.level.parts.length; i++) {
      const c = this.map.at(this.level.parts[i].camp);
      if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 5.5 && this.level.ready(i)) { this.reach(i); break; }
    }
    this.ui.update(dt, playing);
    let foes = 0;
    for (const a of this.actors.list) if (a.awake && !a.dead) foes++;
    this.audio.update(dt, { part: this.part, foes, heat: Math.max(0, 1 - p.hp / 14) * 0.6 + Math.min(0.4, foes * 0.08), boss: 0, up: p.up, camp: foes === 0 && Math.hypot(p.pos.x - this.camp().x, p.pos.z - this.camp().z) < 7 && this.part > 0 },
      { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, yaw: p.yaw });
  }

  pose(): ReturnType<Level['pose']> { return this.level.pose(); }

  /** The place's own air, over what the renderer has set for "no open sky". */
  look(r: Renderer): void { r.setAir(this.level.air); }

  keep(): void { this.save.part = this.part; }

  dispose(): void {
    this.over = true;
    this.audio.leave();
    this.actors.clear();
    this.level.dispose();
    this.ui.dispose();
    this.flip.set(1);
  }
}
