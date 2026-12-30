// What the tide's things do in your hands: arrows from the tide glass bow burst
// into shards, and the molten-scale cloak keeps the lava off for eight seconds.

import type { AudioEngine } from '../Audio';
import type { Entity, EntityManager } from '../EntityManager';
import type { Host } from '../mobs/brain';
import { enchLevel, def } from '../Blocks';
import { m, type Msg } from '../../i18n';
import { particles } from '../gfx/Particles';
import type { Player } from '../Player';
import { N } from './ids';

const RING = 2.8;

/** After a glass arrow's step: 1 is the arrow, 2 one of its shards. */
export function glassArrow(h: Host & Pick<EntityManager, 'shootArrow'>, e: Entity, audio: AudioEngine): void {
  if (!e.dead && e.stuckT < 0) return;
  const whole = e.glass === 1;
  e.dead = true; e.glass = 0;
  particles.blockBurst(Math.floor(e.pos.x), Math.floor(e.pos.y), Math.floor(e.pos.z), N.TIDE_GLASS_BLOCK, whole ? 7 : 2);
  const p = h.player, d = p ? Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) : 30;
  if (!whole || e.pos.y < 0) return;
  audio.dig('glass', Math.max(0.15, 0.9 - d / 50), 1, N.TIDE_GLASS_BLOCK);
  for (const o of h.mobList) {
    if (o.dead || h.isPet(o) || o.kind === 'charcoal_trader') continue;
    const dx = o.pos.x - e.pos.x, dy = o.pos.y + o.box.h / 2 - e.pos.y, dz = o.pos.z - e.pos.z;
    if (Math.hypot(dx, dy, dz) < RING + o.box.w / 2) h.hurt(o, Math.max(2, Math.round(e.dmg * 0.35)), dx, dz, p ?? undefined);
  }
  // three shards, thrown up and out from where it broke
  const back = Math.hypot(e.vel.x, e.vel.y, e.vel.z) || 1, a0 = Math.random() * 6.28;
  for (let i = 0; i < 3; i++) {
    const a = a0 + i * 2.094, s = h.shootArrow('player', e.pos.x - e.vel.x / back * 0.3, e.pos.y - e.vel.y / back * 0.3 + 0.1, e.pos.z - e.vel.z / back * 0.3, Math.cos(a), 0.9, Math.sin(a), 8.5, Math.max(1, Math.round(e.dmg * 0.3)), false, true);
    s.glass = 2; s.mesh.scale.setScalar(0.55);
  }
}

/** Seconds of cover the cloak has when cool, and how fast it cools. */
export const COVER = 8;
const COOL = 0.5;

export class Cloak {
  private left = COVER;
  private since = 9;
  private warned = false;

  constructor(private player: Player, private audio: AudioEngine, private toast: (s: string | Msg) => void) {}

  /** Asked every half second in lava: does the cloak take it? */
  cover = (): boolean => {
    const inv = this.player.inventory, i = inv.armor.findIndex((s) => s?.id === N.MOLTEN_CLOAK), s = inv.armor[i];
    if (!s || this.left <= 0) return false;
    this.left -= 0.5; this.since = 0;
    if (this.left <= 2.5 && !this.warned) { this.warned = true; this.audio.play('fizz', 0.7); this.toast('Your cloak is burning through. Get out of the lava!'); }
    if (Math.random() < 1 / (1 + enchLevel(s, 'unbreaking'))) {
      s.dur = (s.dur ?? def(s.id).durability ?? 1) - 1;
      if (s.dur <= 0) { inv.armor[i] = null; this.audio.play('snap'); this.toast(m('Your {item} broke!', { item: m(def(N.MOLTEN_CLOAK).label) })); }
      inv.onChange();
    }
    return true;
  };

  update(dt: number): void {
    this.since += dt;
    if (this.since < 1 || this.left >= COVER) return;
    this.left = Math.min(COVER, this.left + dt * COOL);
    if (this.left > 4) this.warned = false;
  }
}
