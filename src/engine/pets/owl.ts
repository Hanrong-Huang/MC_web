// The clockwork owl among the pets: a light in the dark, a call before night
// and before the lava rises, and an ear for ore behind the rock. The Lampwick's
// light at level 15 comes from here too.

import * as THREE from 'three';
import { B, ID_LIMIT, allDefs, def } from '../Blocks';
import type { Entity } from '../EntityManager';
import { m } from '../../i18n';
import { damp } from '../ease';
import { particles } from '../gfx/Particles';
import { RIFT } from '../../rifts/ids';
import { SKILL_LEVEL } from './data';
import { PET_GLOW } from './glow';
import type { PetHost, Pets } from './Pets';

const { hypot, max, min, floor, sin } = Math;
/** time of day the call before nightfall comes (sunset is 0.5), seconds before the tide's */
const DUSK = 0.474, TIDE_CALL = 60;
/** how far it hears, how often by itself and when asked, how long the mark stays */
const EAR = 12, EVERY = 30, ASKED = 5, SHOWN = 5;

let ORE: Uint8Array | null = null;
/** Colour of an ore's mark, by its id's place in this list. */
const TINT: [RegExp, number][] = [[/diamond/, 0x7ff0ff], [/emerald/, 0x5fff8a], [/gold/, 0xffd24a], [/amethyst/, 0xc890ff], [/lapis/, 0x6a8cff], [/redstone/, 0xff5a4a], [/iron/, 0xffc8a0], [/copper/, 0xff9a5a], [/quartz/, 0xfff0e0], [/tide_glass/, 0x6ff0dc], [/debris/, 0xffa07a]];
export function isOre(id: number): boolean {
  if (!ORE) { ORE = new Uint8Array(ID_LIMIT); for (const d of allDefs()) if (d.block && /(_ore|^ancient_debris)$/.test(d.name)) ORE[d.id] = 1; }
  return ORE[id] === 1;
}

export class Owl {
  /** a search under way: a cube of cells, gone through a few hundred a frame */
  private scan: { x: number; y: number; z: number; i: number; best: number; at: number[] | null; id: number; asked: Entity | null } | null = null;
  private wait = 6;
  private told: string[] = [];
  private mark: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  private markT = 0;
  private dusk = -1;
  private tide = -1;
  private still = 0;
  private dark = 0;
  private darkT = 0;
  constructor(private h: PetHost, private pets: Pets) {}

  update(dt: number): void {
    this.light(dt);
    const e = this.pets.along('cog_owl', 1, 1);
    if (e) this.calls(e);
    this.listen(dt);
    if (this.markT > 0 && this.mark) {
      this.markT -= dt;
      this.mark.material.opacity = min(1, this.markT) * (0.6 + 0.4 * sin(this.markT * 7));
      this.mark.scale.setScalar(1.02 + 0.05 * sin(this.markT * 7));
      if (this.markT <= 0) this.mark.visible = false;
    }
  }

  // --- light ----------------------------------------------------------------------------

  private light(dt: number): void {
    const p = this.h.player, g = PET_GLOW.value;
    // (one told to stay is a lamp where it stands)
    const e = p && (this.pets.along('cog_owl', 1, 0, true) ?? this.pets.along('lampwick', SKILL_LEVEL, 0, true));
    if (!e || (e.sitting && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 14)) { if (g.w > 0) g.w = max(0, g.w - dt * 1.5); return; }
    if ((this.darkT -= dt) <= 0) {
      this.darkT = 0.4;
      const w = this.h.world, sky = w.dimension === 'overworld' ? w.skyLight(floor(p.pos.x), floor(p.pos.y + 1), floor(p.pos.z)) : 0;
      const day = this.pets.clock() % 1, night = day > 0.49 && day < 0.985 ? 1 : 0;
      this.dark = max(night, 1 - sky);
    }
    g.w = damp(g.w, 0.92 * this.dark, 2.5, dt);
    if (g.w < 0.01) return;
    // between the two of you, so that you see where you put your feet
    const s = e.sitting ? 1 : 0.5, x = p.pos.x + (e.pos.x - p.pos.x) * s, y = p.pos.y + (e.pos.y - p.pos.y) * s + 1, z = p.pos.z + (e.pos.z - p.pos.z) * s, far = hypot(x - g.x, y - g.y, z - g.z) > 12, k = far ? 1e3 : 8;
    g.x = damp(g.x, x, k, dt); g.y = damp(g.y, y, k, dt); g.z = damp(g.z, z, k, dt);
  }
  /** Nothing of it stays behind when the world is left. */
  dispose(): void { PET_GLOW.value.w = 0; if (this.mark) { this.mark.removeFromParent(); this.mark.geometry.dispose(); this.mark.material.dispose(); this.mark = null; } }

  // --- the call -------------------------------------------------------------------------------

  private calls(e: Entity): void {
    const w = this.h.world, now = this.pets.clock(), day = floor(now), t = now - day;
    if (w.dimension === 'overworld') {
      if (t > DUSK && t < 0.5 && this.dusk !== day) { this.dusk = day; this.call(e, 'night'); }
    } else if (w.dimension === 'nether' && w.tide) {
      const left = w.tide.untilRise;
      if (left < TIDE_CALL && left > 15 && this.tide !== w.tide.round) { this.tide = w.tide.round; this.call(e, 'tide'); }
    }
  }
  private call(e: Entity, what: 'night' | 'tide'): void {
    const h = this.h, mob = this.pets.nameOf(e.pet!);
    e.mx.flick = 12; // (the pose spreads its wings and rings the bell while this is over 9)
    e.mx.act = '';
    h.audio.mobSound('cog_owl_call', 1);
    particles.note(e.pos.x, e.pos.y + e.box.h + 0.2, e.pos.z, 0.13);
    h.onToast?.(what === 'night' ? m('{mob} calls: night falls in half a minute.', { mob }) : m('{mob} calls: the lava rises in a minute. Get up high.', { mob }));
  }

  // --- the ear ----------------------------------------------------------------------------------

  /** Pressed: listen now. Always answers. */
  ask(e: Entity): void {
    if (this.scan) return;
    if (this.wait > EVERY - ASKED) { this.h.onToast?.(m('It has to catch its breath: {n} s', { n: Math.ceil(this.wait - EVERY + ASKED) })); return; }
    this.begin(e);
    this.h.audio.mobSound('cog_owl', 0.7);
    e.mx.act = 'listen';
  }
  private begin(asked: Entity | null): void {
    const p = this.h.player!;
    this.scan = { x: floor(p.pos.x) - EAR, y: floor(p.pos.y + 0.8) - EAR, z: floor(p.pos.z) - EAR, i: 0, best: (EAR + 0.5) ** 2, at: null, id: 0, asked };
    this.wait = EVERY;
  }
  private listen(dt: number): void {
    const p = this.h.player, w = this.h.world, s = this.scan;
    this.wait = max(0, this.wait - dt);
    if (!p || w.dimension === RIFT) { this.scan = null; return; }
    if (!s) {
      if (this.wait <= 0) { this.wait = 1; if (this.pets.along('cog_owl', 1, 2) && w.skyLight(floor(p.pos.x), floor(p.pos.y + 1), floor(p.pos.z)) < 0.4) this.begin(null); }
      return;
    }
    const N = EAR * 2 + 1, end = min(N * N * N, s.i + 700);
    for (; s.i < end; s.i++) {
      const dx = s.i % N, dz = floor(s.i / N) % N, dy = floor(s.i / (N * N));
      const d = (dx - EAR) ** 2 + (dy - EAR) ** 2 + (dz - EAR) ** 2;
      if (d >= s.best) continue;
      const x = s.x + dx, y = s.y + dy, z = s.z + dz, id = w.getBlock(x, y, z);
      if (!isOre(id) || this.told.includes(`${x},${y},${z}`) || this.open(x, y, z)) continue;
      s.best = d; s.at = [x, y, z]; s.id = id;
    }
    if (s.i < N * N * N) return;
    this.scan = null;
    const e = s.asked && !s.asked.dead ? s.asked : this.pets.along('cog_owl', 1, 2);
    if (!e) return;
    if (!s.at) { if (s.asked) this.h.onToast?.(m('{mob} hears no ore near here.', { mob: this.pets.nameOf(e.pet!) })); return; }
    this.point(e, s.at, s.id);
  }
  /** In the open already, where you can see it yourself? */
  private open(x: number, y: number, z: number): boolean {
    const w = this.h.world;
    for (let k = 0; k < 6; k++) if (w.getBlock(x + (k === 0 ? 1 : k === 1 ? -1 : 0), y + (k === 2 ? 1 : k === 3 ? -1 : 0), z + (k === 4 ? 1 : k === 5 ? -1 : 0)) === B.AIR) return true;
    return false;
  }
  private point(e: Entity, at: number[], id: number): void {
    const h = this.h, p = h.player!, [x, y, z] = at, dx = x + 0.5 - p.pos.x, dz = z + 0.5 - p.pos.z, d = hypot(dx, y - p.pos.y, dz);
    // it won't name this one again; the vein round it is found with it
    this.told.push(at.join());
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (h.world.getBlock(x + a, y + b, z + c) === id) this.told.push(`${x + a},${y + b},${z + c}`);
    if (this.told.length > 160) this.told.splice(0, 60);
    const mark = this.mark ??= this.make(), tint = TINT.find((t) => t[0].test(def(id).name))?.[1] ?? 0xd8d8e0;
    mark.material.color.setHex(tint);
    mark.position.set(x + 0.5, y + 0.5, z + 0.5);
    mark.visible = true;
    this.markT = SHOWN;
    e.yaw = Math.atan2(-(x + 0.5 - e.pos.x), -(z + 0.5 - e.pos.z));
    e.mx.act = 'listen'; e.mx.actT = 1.6;
    h.audio.mobSound('cog_owl_ore', max(0.45, 1 - d / 16), 'idle', (dx * Math.cos(p.yaw) - dz * sin(p.yaw)) / max(1, d) * 0.9);
    h.onToast?.(m('{mob} hears {ore}, {n} blocks away.', { mob: this.pets.nameOf(e.pet!), ore: m(def(id).label), n: Math.round(d) }));
  }
  private make(): NonNullable<Owl['mark']> {
    const mark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    mark.renderOrder = 20;
    mark.frustumCulled = false;
    this.h.scene.add(mark);
    return mark;
  }

  // --- about you -----------------------------------------------------------------------------------

  drive(e: Entity, dt: number): void {
    const p = this.h.player!, x = e.mx, mv = this.pets.move, g = mv.goal;
    x.beat = this.pets.clock() % 1; // the hands on its dial
    if (x.flick > 9) x.flick = max(0, x.flick - dt * 0.75);
    if (x.actT > 0) { x.actT -= dt; if (x.actT <= 0 && x.act === 'listen') x.act = ''; }
    // you stand about: it settles on the ground beside you
    this.still = hypot(p.vel.x, p.vel.z) < 0.4 && p.onGround && !e.target ? this.still + dt : 0;
    const near = hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 5;
    const ground = mv.floorAt(e.pos.x, e.pos.y, e.pos.z, 4);
    if (e.sitting) { x.act = x.act === 'listen' ? x.act : 'perch'; mv.fly(e, dt); return; }
    if (this.still > 3 && near && e.pos.y - ground < 4) {
      if (x.act !== 'perch') { x.gx = e.pos.x; x.gz = e.pos.z; }
      if (e.pos.y - ground < 0.25) x.act = 'perch'; else if (x.act === 'perch') x.act = '';
      g.x = x.gx || e.pos.x; g.z = x.gz || e.pos.z; g.y = ground + 0.01; g.top = 2.4; g.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      mv.fly(e, dt, g);
      return;
    }
    if (x.act === 'perch') x.act = '';
    mv.fly(e, dt, null, [1.4, 1.1, 0.7][e.variant] ?? 1.4, 2.3);
  }
}
