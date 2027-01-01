// The trophies of beaten bosses in the player's homes: which stand where, their
// moving parts while you are near, what they do, and the light of your own that
// all five open together. A trophy is never lost: taken down, blown up or
// missing altogether, it is back in the bag.

import * as THREE from 'three';
import type { AudioEngine } from '../engine/Audio';
import { def } from '../engine/Blocks';
import { disposeGroup, type EntityManager } from '../engine/EntityManager';
import { LIT, P, particles } from '../engine/gfx/Particles';
import { Kit, bake, instantiate, type Built3, type Template } from '../engine/mobs/rig';
import type { SlotData } from '../engine/Persistence';
import type { Player } from '../engine/Player';
import type { Weather } from '../engine/Weather';
import type { Renderer } from '../engine/Renderer';
import type { World } from '../engine/World';
import { isTrophy, E } from '../echoes/ids';
import { HUNG, metaOf } from '../echoes/shapes';
import { m, type Msg } from '../i18n';
import { RIFT, RIFT_IDS, type RiftId } from '../rifts/ids';
import type { Rifts } from '../rifts/Rifts';
import { REACH, felt, readPlaced, RIFT_OF, TROPHY_OF, type Boon, type Placed } from './data';
import { HomeLight } from './HomeLight';
import { blank, cat, flame, works } from './models';
import { Picture } from './picture';

export interface TrophyHost {
  root: HTMLElement; scene: THREE.Scene; world: World; player: Player; audio: AudioEngine; entities: EntityManager; weather(): Weather; renderer: Renderer;
  /** in a shared world */
  shared?: boolean;
  rifts: Rifts | null;
  time(): number;
  playing(): boolean;
  panel(open: boolean): void;
  toast(x: string | Msg): void;
  give(items: SlotData[]): void;
}
/** as far as their parts are drawn, and as far as they move */
const SEEN = 44, MOVES = 26;

interface Live { at: Placed; group: THREE.Group; built: Built3 | null; picture: Picture | null; t: number; say: number }
const MODELS: Partial<Record<number, (k: Kit) => void>> = { [E.TILE_LANTERN]: flame, [E.HOUSE_CLOCK]: works, [E.TIN_CAT]: cat, [E.BLANK_BLOCK]: blank };
const baked = new Map<number, Template>();

export class Trophies {
  /** where the player's own stand */
  list: Placed[] = [];
  /** in a shared world: those of others round here */
  private theirs: Placed[] = [];
  private live: Live[] = [];
  private lookT = 0;
  readonly light: HomeLight;

  constructor(private h: TrophyHost) { this.light = new HomeLight(h); }

  /** The name of where the player is: a dimension, or the rift that is their own. */
  where(): string { const w = this.h.world.dimension; return w === RIFT ? (this.h.rifts?.home ? this.h.rifts.run!.id : '') : w; }

  // --- what they do -------------------------------------------------------------------

  /** Is one of this kind near enough to a place in the player's world? */
  near(boon: Boon, x: number, y: number, z: number): boolean { return (this.list.length > 0 && felt(this.list, boon, this.where(), x, y, z)) || (this.theirs.length > 0 && felt(this.theirs, boon, this.where(), x, y, z)); }
  /** The purring cat a burstpod keeps away from. */
  cat(x: number, y: number, z: number): { pos: { x: number; y: number; z: number } } | null {
    if (!this.near('cat', x, y, z)) return null;
    const dim = this.where(), c = [...this.list, ...this.theirs].find((p) => p.id === E.TIN_CAT && p.dim === dim && Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y, p.z + 0.5 - z) <= REACH);
    return c ? { pos: { x: c.x + 0.5, y: c.y, z: c.z + 0.5 } } : null;
  }
  mine(boon: Boon): boolean { const p = this.h.player.pos; return this.near(boon, p.x, p.y + 0.9, p.z); }

  // --- set up and taken down -----------------------------------------------------------------

  medal(id: number): number { const r = RIFT_OF.get(id); return r ? this.h.rifts?.progress(r)?.cleared?.medal ?? 0 : 0; }

  /** Any block of the world changed; `own` = in this player's game, not by word of the server. */
  changed(x: number, y: number, z: number, was: number, now: number, own = true): void {
    if (was === now) return;
    if (isTrophy(was)) {
      const dim = this.where(), i = this.list.findIndex((p) => p.x === x && p.y === y && p.z === z && p.dim === dim);
      if (i >= 0) { this.list.splice(i, 1); this.lookT = 0; if (!this.carried(was)) this.h.give([{ id: was, count: 1 }]); }
      const j = this.theirs.findIndex((p) => p.x === x && p.y === y && p.z === z && p.dim === dim); // (it goes back to whoever put it there)
      if (j >= 0) { this.theirs.splice(j, 1); this.lookT = 0; }
    }
    if (isTrophy(now)) {
      const dim = this.where();
      if (!dim) return;
      if (!own) { // (a friend's, or your own as you come near it again)
        const at = (p: Placed): boolean => p.x === x && p.y === y && p.z === z && p.dim === dim;
        if (!this.list.some(at) && !this.theirs.some(at)) { this.theirs.push({ id: now, dim, x, y, z }); this.lookT = 0; }
        return;
      }
      this.list.push({ id: now, dim, x, y, z });
      this.lookT = 0;
      this.base(this.list[this.list.length - 1], this.meta(x, y, z));
    }
  }
  private meta(x: number, y: number, z: number): number { return this.h.world.bedFacings.get(`${x},${y},${z}`) ?? 0; }
  /** Its base in the metal of the best medal. */
  private base(p: Placed, was: number): void {
    const to = metaOf(was, (was & HUNG) !== 0, this.medal(p.id));
    if (to === was) return;
    this.h.world.bedFacings.set(`${p.x},${p.y},${p.z}`, to);
    this.h.world.markDirty(Math.floor(p.x / 16), Math.floor(p.z / 16));
  }
  /** A medal got better: the bases follow (those that aren't here when they are next seen). */
  polish(): void { this.lookT = 0; }

  private carried(id: number): boolean { const i = this.h.player.inventory; return i.count(id) > 0; }

  /** Won, or another one of a boss already beaten that is nowhere any more. */
  won(id: RiftId): void { const t = TROPHY_OF[id]; if (!this.somewhere(t)) this.h.give([{ id: t, count: 1 }]); this.polish(); }

  /** Is this trophy anywhere: standing, in the bag, in a chest, lying about? */
  private somewhere(id: number): boolean {
    const { world, player, entities, rifts } = this.h, says = (v: unknown): boolean => new RegExp(`"id":${id}\\b`).test(JSON.stringify(v, (k, x: unknown) => (k === 'world' ? undefined : x)) ?? '');
    if (this.list.some((p) => p.id === id) || player.inventory.count(id) > 0) return true;
    for (const d of Object.values(world.dimData)) for (const b of d.blockEntities.values()) if (b.type === 'chest' && b.slots.some((s) => s?.id === id)) return true;
    if (entities.entities.some((e) => e.kind === 'drop' && !e.dead && e.itemId === id)) return true;
    if (entities.pets.list.some((p) => says(p.bag ?? ''))) return true;
    return says(rifts?.landsToSave(true) ?? {});
  }
  /** Once a day: whatever was burnt, dropped into the void or left lying comes back. */
  audit(): void {
    const { rifts } = this.h, lost: SlotData[] = [];
    if (!rifts) return;
    if (this.h.shared && !rifts.allHome()) return; // (one may lie in a chest of a home that is still with the server)
    for (const r of RIFT_IDS) if (rifts.progress(r)?.cleared && !this.somewhere(TROPHY_OF[r])) lost.push({ id: TROPHY_OF[r], count: 1 });
    if (!lost.length) return;
    this.h.give(lost);
    this.h.toast(lost.length === 1 ? m('{item} found its way back to you', { item: m(def(lost[0].id).label) }) : 'Your trophies found their way back to you');
  }

  // --- each frame ------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.list.length === 0 && this.theirs.length === 0 && this.live.length === 0) return;
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.5; this.look(); }
    const p = this.h.player.pos;
    for (const l of this.live) {
      const d = Math.hypot(l.at.x + 0.5 - p.x, l.at.y - p.y, l.at.z + 0.5 - p.z);
      if (d < MOVES) this.move(l, dt, d);
    }
    this.light.update(dt);
  }

  /** Which of them are near, and are they still there? */
  private look(): void {
    const { world, player } = this.h, dim = this.where(), p = player.pos;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i], here = t.dim === dim && Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z) < SEEN && !!world.getChunk(Math.floor(t.x / 16), Math.floor(t.z / 16))?.ready;
      const at = this.live.findIndex((l) => l.at === t);
      if (here && world.getBlock(t.x, t.y, t.z) !== t.id) { this.list.splice(i, 1); if (at >= 0) this.drop(at); continue; }
      if (here) this.base(t, this.meta(t.x, t.y, t.z));
      if (here && at < 0) this.raise(t); else if (!here && at >= 0) this.drop(at);
    }
    for (let i = this.theirs.length - 1; i >= 0; i--) {
      const t = this.theirs[i], near = t.dim === dim && !!world.getChunk(Math.floor(t.x / 16), Math.floor(t.z / 16))?.ready;
      if (near && world.getBlock(t.x, t.y, t.z) !== t.id) { this.theirs.splice(i, 1); continue; }
      const at = this.live.findIndex((l) => l.at === t), here = near && Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z) < SEEN;
      if (here && at < 0) this.raise(t); else if (!here && at >= 0) this.drop(at);
    }
    for (let i = this.live.length - 1; i >= 0; i--) if (!this.list.includes(this.live[i].at) && !this.theirs.includes(this.live[i].at)) this.drop(i);
    this.light.look(this.list, dim);
  }

  private raise(at: Placed): void {
    const g = new THREE.Group(), make = MODELS[at.id], meta = this.meta(at.x, at.y, at.z), hung = (meta & HUNG) !== 0;
    let built: Built3 | null = null, picture: Picture | null = null;
    if (make) {
      let t = baked.get(at.id);
      if (!t) { const k = new Kit(); make(k); baked.set(at.id, t = bake(k)); }
      built = instantiate(t);
      built.group.rotation.y = Math.PI; // (creatures look to -z, blocks to +z)
      g.add(built.group);
    } else { picture = new Picture(); picture.mesh.position.set(0, 9.5 / 16, -0.5 / 16 + 0.002); g.add(picture.mesh); }
    const up = at.id === E.TIN_CAT || at.id === E.BLANK_BLOCK ? 2 : at.id === E.TILE_LANTERN ? (hung ? 4 : 3) : 0;
    g.position.set(at.x + 0.5, at.y + up / 16, at.z + 0.5);
    g.rotation.y = (meta & 3) * Math.PI / 2;
    this.h.scene.add(g);
    this.live.push({ at, group: g, built, picture, t: Math.random() * 10, say: 1 });
  }
  private drop(i: number): void {
    const l = this.live[i];
    l.group.removeFromParent();
    if (l.built) { disposeGroup(l.built.group); for (const x of l.built.mats) x.dispose(); }
    l.picture?.dispose();
    this.live.splice(i, 1);
  }

  private move(l: Live, dt: number, d: number): void {
    const t = l.t += dt, J = l.built?.joints, { sin, cos, PI } = Math, h = this.h;
    switch (l.at.id) {
      case E.TILE_LANTERN: {
        const f = 1 + 0.16 * sin(t * 11) + 0.1 * sin(t * 17.3);
        J!.a.scale.set(1, f, 1); J!.a.rotation.set(0.12 * sin(t * 5.1), t * 0.8, 0.12 * cos(t * 4.3)); J!.b.rotation.set(0.3 * sin(t * 7.7), 0, 0.26 * cos(t * 8.9)); J!.c.rotation.set(0.5 * sin(t * 9.7 + 1), 0, 0.5 * cos(t * 11.9));
        if (Math.random() < dt * 1.6 && particles.room(0.5)) particles.add({ kind: P.PIXEL, x: l.group.position.x, y: l.group.position.y - 0.25, z: l.group.position.z, vx: (Math.random() - 0.5) * 0.3, vy: -0.35, vz: (Math.random() - 0.5) * 0.3, life: 0.8, size: 0.05, grow: 0.01, r: 1, g: 0.55, b: 0.2, a: 0.9, lit: LIT.SELF, outT: 0.4 });
        break;
      }
      case E.LIVING_PICTURE: {
        const w = h.weather(), dim = h.world.dimension;
        l.picture!.update(dt, { time: h.time(), kind: dim === 'nether' ? 'heat' : w.intensity < 0.05 ? 'clear' : this.snowy() ? 'snow' : w.kind === 'thunder' ? 'thunder' : 'rain', k: dim === 'nether' ? 0 : w.intensity });
        break;
      }
      case E.HOUSE_CLOCK: {
        // noon and midnight at the top, once round a day; the red hand goes round with the lava's tide
        J!.hour.rotation.z = -(h.time() - 0.25) * 4 * PI;
        J!.tide.rotation.z = h.world.tide ? -h.world.tide.t / 480 * 2 * PI : 0;
        J!.tide.visible = !!h.world.tide;
        const s = sin(t * PI);
        J!.swing.rotation.z = s * 0.2;
        if ((l.say -= dt) <= 0) { l.say = 1; if (d < 7) h.audio.play('click', 0.1 * (1 - d / 7)); }
        break;
      }
      case E.TIN_CAT: {
        const b = sin(t * 1.5), flick = Math.max(0, sin(t * 0.63) - 0.97) * 20;
        J!.body.scale.set(1 + b * 0.012, 1 + b * 0.03, 1 + b * 0.012);
        J!.head.position.y = J!.head.p0.y + b * 0.006; J!.head.rotation.z = 0.05 * sin(t * 0.21);
        J!.key.rotation.y = t * 0.9; J!.earL.rotation.z = flick; J!.tip.rotation.y = 0.35 * sin(t * 0.9);
        if ((l.say -= dt) <= 0) { l.say = 5 + Math.random() * 5; if (d < 9) { h.audio.mobSound('cat', 0.35 * (1 - d / 9), 'idle'); if (particles.room(0.7)) particles.zzz(l.group.position.x, l.group.position.y + 0.5, l.group.position.z); } }
        break;
      }
      case E.BLANK_BLOCK: {
        const on = this.light.open ? 1 : 0;
        J!.root.position.y = 0.03 + 0.03 * sin(t * 1.1) + on * 0.06;
        J!.b.rotation.y = on ? t * 0.7 : 0.12 * sin(t * 0.4);
        break;
      }
    }
  }
  private snowy(): boolean { const p = this.h.player.pos; return this.h.world.generator.freezes(Math.floor(p.x), Math.floor(p.z)); }

  save(): Placed[] { return this.list; }
  load(v: unknown): void { this.list = readPlaced(v); }
  dispose(): void { while (this.live.length) this.drop(0); this.light.dispose(); }
}
