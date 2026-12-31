// Throwing an orb at something: whether it holds, breaking out when it
// doesn't, and the orb's way back to the hand. The flight, the beam that draws
// the creature in and the shaking on the ground are EntityManager's.

import * as THREE from 'three';
import type { Entity, OrbState } from '../EntityManager';
import type { AudioEngine } from '../Audio';
import type { Player } from '../Player';
import type { World } from '../World';
import type { Vec3 } from '../Physics';
import { CAPTURABLE, I, mobLabel } from '../Blocks';
import { m, type Msg } from '../../i18n';
import { setOrbOpen, ORB_GLOW, ORB_IDLE_GLOW } from '../CatcherOrb';
import { disposeGroup } from '../EntityManager';
import { ANGRY, catchChance, rankOf } from './data';
import type { Pets } from './Pets';

export interface CatchHost {
  scene: THREE.Scene; world: World; audio: AudioEngine; player: Player | null; pets: Pets;
  onToast: ((text: string | Msg) => void) | null;
  isPet(e: Entity): boolean;
  claim(e: Entity): boolean;
  fullHp(e: Entity): number;
  captureMob(e: Entity, fx?: boolean): string | null;
  orbBurst(x: number, y: number, z: number, color: number, n: number): void;
  orbStarBurst(x: number, y: number, z: number, color: number): void;
  orbVol(x: number, y: number, z: number): number;
  handPos(): Vec3 | null;
  killOrbEntity(e: Entity): void;
  spawnDrop(x: number, y: number, z: number, id: number, n: number): Entity;
  spawnAngry(x: number, y: number, z: number): void;
}

/** Still raging after it broke out of an orb? */
export const raging = (e: Entity): boolean => e.age < e.calmAt;

/** A flying orb reached a creature. */
export function touch(h: CatchHost, e: Entity, hit: Entity): void {
  const o = e.orb!, { x, y, z } = e.pos;
  const no = (why: string | Msg): void => {
    h.audio.play('fail');
    h.orbBurst(x, y, z, ORB_IDLE_GLOW, 5);
    h.onToast?.(why);
    goBack(h, e, o);
  };
  if (hit.pet) { // your own: back to the pet page
    const p = hit.pet;
    h.pets.callBack(p);
    h.onToast?.(m('Recalled {mob}', { mob: h.pets.nameOf(p) }));
    goBack(h, e, o);
    return;
  }
  if (!CAPTURABLE.has(hit.kind) || h.isPet(hit)) { no('Rift Orbs only hold monsters'); return; }
  if (raging(hit)) { no('It is raging. Give it a moment.'); return; }
  if (h.pets.full()) { no('Your pet page is full. Set one free first.'); return; }
  if (!h.claim(hit)) { goBack(h, e, o); return; } // (someone else's)
  const wins = h.pets.luck() < catchChance(o.ball, rankOf(hit.kind), hit.hp / h.fullHp(hit));
  const mesh = hit.mesh;
  o.mob = hit.kind as string;
  if (wins) {
    o.won = h.pets.caught(hit) ?? undefined;
    h.captureMob(hit, false);
    hit.corpse = true; // the orb has its mesh now
  } else {
    o.held = hit;
    hit.held = true; // it stands still, out of reach, until the orb bursts
    hit.target = null;
  }
  o.scale = mesh.scale.x;
  if (hit.shadow) hit.shadow.visible = false;
  o.phase = 'absorb';
  o.t = 0;
  o.victim = mesh;
  o.victimMats = hit.materials;
  o.vFrom = { x: hit.pos.x, y: hit.pos.y, z: hit.pos.z };
  o.vH = hit.box.h;
  o.hover = { x, y, z };
  // bounce back off it a little and hang there while it opens
  const l = Math.hypot(e.vel.x, e.vel.z) || 1;
  o.back = { x: -e.vel.x / l, y: 0, z: -e.vel.z / l };
  e.vel = { x: 0, y: 0, z: 0 };
  if (o.rig) { // the open dome faces it
    o.rig.root.rotation.set(0, Math.atan2(hit.pos.x - x, hit.pos.z - z), 0);
    o.rig.spin.rotation.set(0, 0, 0);
  }
  e.mesh.add(mesh); // offsets are set each frame
  h.audio.play('orbOpen', h.orbVol(x, y, z));
}

/** The creature is out of the orb and in the world again, and furious. */
export function letGo(h: CatchHost, o: OrbState): void {
  const hit = o.held;
  if (!hit) return;
  o.held = undefined;
  o.victim = undefined;
  hit.mesh.removeFromParent();
  if (hit.dead) { disposeGroup(hit.mesh); return; } // (gone meanwhile: another dimension)
  hit.held = false;
  hit.mesh.scale.setScalar(o.scale ?? 1);
  hit.mesh.position.set(hit.pos.x, hit.pos.y, hit.pos.z);
  hit.mesh.rotation.set(0, hit.visYaw, 0);
  for (const x of hit.materials) x.emissive.setScalar(x.userData.glows ? 1 : 0);
  hit.tintPlain = 0;
  if (hit.shadow) hit.shadow.visible = true;
  h.scene.add(hit.mesh);
  hit.calmAt = hit.age + ANGRY;
  hit.angryT = Math.max(hit.angryT, 12);
  hit.state = 'chase';
  hit.stateTime = 3;
}

const TMP = new THREE.Color();
const BURST = 0.42;

/** Not held: the orb jerks, flies open, and the creature grows back out of it. */
export function breakOut(h: CatchHost, e: Entity, o: OrbState): void {
  const rig = o.rig!, hit = o.held, t = o.t;
  const glow = ORB_GLOW[o.mob ?? ''] ?? ORB_IDLE_GLOW;
  if (!o.popped) {
    o.popped = true;
    h.audio.play('orbRelease', h.orbVol(e.pos.x, e.pos.y, e.pos.z));
    h.orbStarBurst(e.pos.x, e.pos.y + 0.1, e.pos.z, 0xff5a4a);
    if (hit) { e.mesh.add(hit.mesh); o.victim = hit.mesh; }
    (rig.halo.material as THREE.SpriteMaterial).color.setHex(0xff5a4a);
  }
  const k = Math.min(1, t / BURST), out = 1 - (1 - k) ** 3;
  setOrbOpen(rig, Math.min(1, t / 0.07));
  rig.floor.color.setHex(0xff7a5a);
  // the orb is kicked up and away from it
  if (o.pivot) o.pivot.rotation.z = Math.sin(t * 40) * 0.25 * (1 - k);
  e.mesh.position.set(e.pos.x, e.pos.y + Math.sin(k * Math.PI) * 0.35, e.pos.z);
  if (hit && !hit.dead) {
    const f = o.vFrom!, s = (o.scale ?? 1) * Math.max(0.02, out + 0.16 * Math.sin(k * Math.PI));
    hit.mesh.scale.setScalar(s);
    hit.mesh.position.set((f.x - e.pos.x) * out, f.y - e.mesh.position.y + (1 - out) * 0.1, (f.z - e.pos.z) * out);
    hit.mesh.rotation.y = hit.visYaw + (1 - out) * 5;
    TMP.setHex(glow).lerp(TMP.clone().setHex(0xff5a4a), 0.5).multiplyScalar(1 - k);
    for (const x of hit.materials) x.emissive.copy(TMP);
  }
  if (t < BURST) return;
  if (hit && !hit.dead) h.spawnAngry(hit.pos.x, hit.pos.y + hit.box.h + 0.2, hit.pos.z);
  letGo(h, o);
  h.onToast?.(m('{mob} broke free!', { mob: m(mobLabel(o.mob ?? '')) }));
  goBack(h, e, o);
}

/** Send the orb home to the hand it came from. */
export function goBack(h: CatchHost, e: Entity, o: OrbState): void {
  letGo(h, o);
  o.phase = 'back';
  o.t = 0;
  o.from = { ...e.pos };
  if (o.beam) o.beam.visible = false;
  if (o.pivot) o.pivot.rotation.z = 0;
  if (o.rig) setOrbOpen(o.rig, 0);
  e.vel = { x: 0, y: 0, z: 0 };
}

/** A shallow arc back into the hand. */
export function flyBack(h: CatchHost, e: Entity, o: OrbState, dt: number): void {
  const p = h.player, hand = h.handPos(), f = o.from!;
  if (!p || !hand || p.dead) { land(h, e, o); return; }
  const far = Math.hypot(hand.x - f.x, hand.y - f.y, hand.z - f.z);
  const T = Math.max(0.3, Math.min(0.9, far / 15)), k = Math.min(1, o.t / T), s = k * k * (3 - 2 * k);
  e.pos.x = f.x + (hand.x - f.x) * s;
  e.pos.y = f.y + (hand.y - f.y) * s + Math.sin(k * Math.PI) * Math.min(1.4, 0.3 + far * 0.12);
  e.pos.z = f.z + (hand.z - f.z) * s;
  e.mesh.position.set(e.pos.x, e.pos.y, e.pos.z);
  if (o.rig) { o.rig.spin.rotation.y -= dt * 16; o.rig.root.rotation.x -= dt * 7; }
  if (k >= 1) land(h, e, o);
}

/** The orb is yours again (or lies on the ground, if nobody can take it). */
function land(h: CatchHost, e: Entity, o: OrbState): void {
  const p = h.player;
  if (o.paid) {
    const left = p && !p.dead ? p.inventory.add(o.ball, 1) : 1;
    if (left > 0) h.spawnDrop(e.pos.x, e.pos.y, e.pos.z, o.ball, left);
  }
  if (p && !p.dead) h.audio.play('pop', 0.7);
  if (o.won) h.pets.settle(o.won);
  h.killOrbEntity(e);
}

/** Orbs on their way, as items: what a save made at this moment has to give back. */
export function flyingOrbs(list: Entity[]): { id: number; count: number; mob?: string }[] {
  const out: { id: number; count: number }[] = [];
  for (const e of list) {
    const o = e.kind === 'catcher' && !e.dead ? e.orb : null;
    if (o && o.paid && !o.won) out.push({ id: o.ball, count: 1 });
  }
  return out;
}
export const PLAIN = I.MOB_CATCHER;
