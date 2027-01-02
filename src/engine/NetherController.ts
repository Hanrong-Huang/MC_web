// The Nether pass's game-side glue, kept out of main.ts: biome air (haze,
// light, particles, ambience + music flavour), portal sheets and their hum,
// lighting frames of any size, portal travel with a swirl/nausea transition
// and proper 8:1 linking (remembered portals, then a scan, then a new portal
// on a safe ledge), the respawn anchor, the Portal Compass and persistence.

import * as THREE from 'three';
import { m, type Msg } from '../i18n';
import { B, I, isSolid, emitLevel } from './Blocks';
import { CX, CZ } from './Chunk';
import type { World } from './World';
import type { Player } from './Player';
import type { Renderer } from './Renderer';
import type { AudioEngine } from './Audio';
import type { EntityManager } from './EntityManager';
import { NetherAtmosphere, NetherBiome } from './NetherAtmosphere';
import { netherFX } from './NetherFX';
import { portalFX } from './PortalFX';
import {
  Dim, PortalRec, findFrame, hearthStone, lightFrame, ringNear, stonesMissing, portalSheet, collapseIfBroken, scaleToDim, portalStands,
  findPortalSite, buildPortal, scanForPortal, nearestRec, remember, NETHER_MIN_Y, NETHER_MAX_Y,
  PORTAL_TIME_SURVIVAL, PORTAL_TIME_CREATIVE,
} from './NetherPortal';
import { NetherOverlay } from '../ui/NetherOverlay';
import { TideLand, type TideSave } from './nether/TideLand';
import { TIDE_AIR } from './nether/air';
import { DRY_Y, N } from './nether/ids';
import { type Landing, landing } from './nether/arrival';
import { LandGen } from './nether/LandGen';

/** Persisted Nether-pass state (SaveState.nether). */
export interface NetherSave {
  portals?: { overworld: PortalRec[]; nether: PortalRec[] };
  anchor?: { x: number; y: number; z: number };
  owEntry?: { x: number; z: number };
  tide?: TideSave;
}

export interface NetherHost {
  world: World;
  player: Player;
  renderer: Renderer;
  audio: AudioEngine;
  entities: EntityManager;
  toast(msg: string | Msg): void;
  unlock(id: string): void;
  /** playing with others */
  online?: boolean;
  /** the bed spawn is replaced when an anchor is set */
  clearBedSpawn(): void;
}

const WARMTH = new THREE.Color(0x8a3a1c);

export class NetherController {
  readonly atmo = new NetherAtmosphere();
  private overlay: NetherOverlay;
  /** the lava tide, in worlds that have one (nether/) */
  readonly land: TideLand | null;
  private portals: Record<Dim, PortalRec[]> = { overworld: [], nether: [] };
  anchor: { x: number; y: number; z: number } | null = null;
  private owEntry: { x: number; z: number } | null = null;
  /** 1 right after a trip, fading: the swirl clears and the wobble settles */
  private travelFade = 0;
  /** the trip is under way: the swirl closes and stays until the far side stands */
  crossing = false;
  private close = false;
  private wasCrossing = false;
  /** on the way home, or down */
  private up = false;
  private wobbleT = 0;
  private roll = 0;
  private fovOff = 0;
  private wasInPortal = false;
  private audioT = 0;
  private collapsing = false;

  constructor(private host: NetherHost, root: HTMLElement) {
    this.overlay = new NetherOverlay(root);
    netherFX.attach(host.renderer.scene);
    portalFX.attach(host.renderer.scene);
    this.land = host.world.tide ? new TideLand(host, root) : null;
    host.entities.onScorch = (x, y, z) => this.land?.wood.scorch(x, y, z);
    host.entities.calm = (x, z, kind) => host.world.dimension === 'nether' && !!this.land?.calm(x, z, kind);
    host.entities.single = () => host.world.dimension === 'nether' && !!this.land?.wood.ill && !!this.land.guide.busy();
    if (this.land) this.atmo.air = TIDE_AIR;
  }

  dispose(): void {
    this.overlay.dispose();
    this.land?.dispose();
    netherFX.clear();
    portalFX.reset();
  }

  // --- persistence ------------------------------------------------------------

  serialize(): NetherSave {
    return {
      portals: { overworld: this.portals.overworld.map((r) => ({ ...r })), nether: this.portals.nether.map((r) => ({ ...r })) },
      ...(this.anchor ? { anchor: { ...this.anchor } } : {}),
      ...(this.owEntry ? { owEntry: { ...this.owEntry } } : {}),
      ...(this.land?.save() ? { tide: this.land.save() } : {}),
    };
  }

  load(s: NetherSave | undefined): void {
    if (!s) return;
    if (s.portals) {
      this.portals.overworld = (s.portals.overworld ?? []).map((r) => ({ ...r }));
      this.portals.nether = (s.portals.nether ?? []).map((r) => ({ ...r }));
    }
    this.anchor = s.anchor ? { ...s.anchor } : null;
    this.owEntry = s.owEntry ? { ...s.owEntry } : null;
    this.land?.load(s.tide);
  }

  /** Biome flavour for the Nether music (undefined outside the Nether). */
  musicBiome(): NetherBiome | undefined {
    return this.host.world.dimension === 'nether' ? this.atmo.dominant() : undefined;
  }

  // --- per frame ----------------------------------------------------------------

  update(dt: number, elapsed: number, playing: boolean, still = false): void {
    const { world, player, renderer, audio } = this.host;
    if (this.land) this.land.name.hidden = this.crossing || this.travelFade > 0.6;
    this.land?.update(dt, playing && !still);
    this.climb(dt);
    const nether = world.dimension === 'nether';
    const cam = renderer.camera.position;
    const p = player.pos;
    if (nether) {
      this.atmo.update(dt, world, p.x, p.y + 1, p.z);
      this.atmo.apply(renderer.netherAir);
      const warm = this.land?.home.glow ?? 0; // (the land breathes out: it grows light all about)
      if (warm > 0) { const a = renderer.netherAir; a.ambient.multiplyScalar(1 + 0.4 * warm); a.glowK *= 1 + 0.6 * warm; a.far *= 1 + 0.4 * warm; a.fog.lerp(WARMTH, 0.35 * warm); }
      const clear = this.land?.name.clear ?? 0;
      if (clear > 0) { const a = renderer.netherAir; a.near *= 1 + 0.5 * clear; a.far *= 1 + 0.3 * clear; }
      this.overlay.setVignette(this.atmo.vignette());
    } else {
      this.overlay.setVignette(null);
    }
    // (the fire goes with the breath of what lies below: up and down with the tide, by fits while it is ill)
    portalFX.update(dt, world, cam.x, cam.z, elapsed, nether ? 1 : -1, world.tide?.height ?? 0.5, this.land?.unwell ? 1 : 0, nether ? 0.45 + renderer.netherAir.ambient.r * 1.6 : Math.max(0.16, renderer.daylight));
    const air = renderer.netherAir;
    netherFX.update(dt, world, cam, nether ? this.atmo.w : null, portalFX.cells,
      nether ? 0.55 + air.ambient.r * 2 : Math.max(0.35, renderer.daylight),
      nether ? air.near : 40, nether ? air.far : 70);

    // portal charge-up: swirl creeps in, the view wobbles, a rising whoosh
    const need = player.mode === 'creative' ? PORTAL_TIME_CREATIVE : PORTAL_TIME_SURVIVAL;
    const charge = Math.min(1, player.portalTimer / need);
    const inPortal = player.portalTimer > 0.01;
    if (inPortal && !this.wasInPortal) {
      audio.portalTrigger();
      // the other side is made while the portal charges up
      const d = this.destination();
      world.prepare(d.dim, d.x, d.z, 3);
    }
    this.wasInPortal = inPortal;
    // the earth grows in from the sides while you stand there, shuts as you are taken, and comes apart on the far side
    const grown = 0.66 * Math.pow(charge, 1.25);
    if (this.crossing && !this.wasCrossing) this.travelFade = Math.max(this.travelFade, 0.66);
    this.wasCrossing = this.crossing;
    this.travelFade = this.crossing ? Math.min(1, this.travelFade + dt / 0.8) : Math.max(0, this.travelFade - dt / 1.7);
    if (!this.crossing && this.travelFade <= 0) this.up = nether;
    if (this.close) this.overlay.ready();
    this.overlay.close(dt, playing || this.crossing ? Math.max(grown, this.travelFade) : 0, this.up);
    this.wobbleT += dt;
    const k = Math.max(charge, this.travelFade * 0.8);
    this.roll = Math.sin(this.wobbleT * 1.9) * 0.1 * k + Math.sin(this.wobbleT * 3.3) * 0.03 * k;
    this.fovOff = Math.sin(this.wobbleT * 1.3) * 7 * k + 6 * k;

    // compass readout
    const held = player.heldId();
    const target = this.compassTarget();
    this.overlay.setCompass(playing && held === I.PORTAL_COMPASS, p.x, p.z, player.yaw, target);

    // ambience: biome beds, the portal hum and the charge swell (5 Hz)
    this.audioT -= dt;
    if (this.audioT <= 0) {
      this.audioT = 0.2;
      const near = portalFX.nearest(cam.x, cam.y, cam.z);
      let hum = 0, pan = 0;
      this.close = !!near && near.dist < 20;
      if (near && near.dist < 14) {
        hum = Math.pow(1 - near.dist / 14, 1.6);
        const dx = near.cell.x + 0.5 - cam.x, dz = near.cell.z + 0.5 - cam.z;
        const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
        pan = Math.max(-1, Math.min(1, (dx * cy - dz * sy) / Math.max(1, near.dist)));
      }
      if (this.gateHum > hum) { hum = this.gateHum; pan = this.gatePan; }
      // (deaf ground has next to no sound of its own)
      const w = nether && playing ? this.atmo.w : null, loud = this.land?.flats.loud ?? 1;
      audio.netherScape(w && loud < 1 ? { ...w, wastes: w.wastes * loud } : w, playing ? hum : 0, pan, playing ? charge : 0);
    }
  }

  /** a rift's gate hums like a portal does (rifts/gate/Gates.ts) */
  private gateHum = 0;
  private gatePan = 0;
  hum(level: number, pan: number): void { this.gateHum = level; this.gatePan = pan; }

  /** Camera roll (radians) from the portal nausea. */
  cameraRoll(): number { return this.roll; }
  /** Extra field of view (degrees) from the portal nausea. */
  fovOffset(): number { return this.fovOff; }

  /** Where the Portal Compass points: the remembered portal nearest you in this dimension. */
  private compassTarget(): { x: number; z: number } | null {
    const { world, player } = this.host;
    const list = this.portals[world.dimension as Dim] ?? []; // (none in a rift)
    const r = nearestRec(list, player.pos.x, player.pos.y, player.pos.z, 1e6);
    if (!r) return null;
    const [ax, az] = r.axis === 'x' ? [1, 0] : [0, 1];
    return { x: r.x + ax * r.w / 2 + (r.axis === 'z' ? 0.5 : 0), z: r.z + az * r.w / 2 + (r.axis === 'x' ? 0.5 : 0) };
  }

  // --- block hooks ----------------------------------------------------------------

  /** World.onBlockChanged tap: a broken frame or sheet collapses its portal. */
  onBlockChanged(x: number, y: number, z: number, oldId: number, newId: number): void {
    if (oldId === B.PORTAL || newId === B.PORTAL) portalFX.dirty();
    if (this.collapsing || oldId === newId) return;
    if (newId === B.FIRE) this.land?.wood.scorch(x + 0.5, y, z + 0.5);
    if (newId !== B.AIR) this.land?.cliffs.laid(x, y, z);
    this.land?.flats.changed(x, y, z, oldId, newId);
    this.land?.home.changed(x, y, z, oldId, newId);
    if (newId === B.AIR) this.land?.beds.changed(x, y, z, oldId);
    this.land?.seeds.changed(x, y, z, oldId, newId);
    if (oldId !== B.PORTAL && !hearthStone(oldId)) return;
    if (newId === B.PORTAL || hearthStone(newId)) return;
    const w = this.host.world;
    this.collapsing = true;
    try {
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        if (w.getBlock(x + dx, y + dy, z + dz) !== B.PORTAL) continue;
        if (collapseIfBroken(w, x + dx, y + dy, z + dz) > 0) {
          // (what lit it falls out, so nobody is left below without a fire)
          this.host.entities.spawnDrop(x + dx + 0.5, y + dy + 0.3, z + dz + 0.5, N.KINDLING, 1);
          this.host.audio.play('portalFizz');
          netherFX.portalBurst(x + 0.5, y + 0.5, z + 0.5, 18);
        }
      }
    } finally {
      this.collapsing = false;
    }
  }

  /** A Kindling held to a spot: the ring of stone about it takes fire. If there is none, say
   *  what is missing. */
  tryLight(x: number, y: number, z: number): boolean {
    const w = this.host.world;
    if (w.dimension !== 'overworld' && w.dimension !== 'nether') return false; // (inside a rift)
    const rec = ringNear(w, x, y, z);
    if (!rec) {
      const gaps = stonesMissing(w, x, y, z);
      for (const [gx, gy, gz] of gaps) netherFX.portalBurst(gx + 0.5, gy + 0.3, gz + 0.5, 14, 0.25);
      this.host.toast(gaps.length === 1 ? m('One stone is missing from the ring') : gaps.length ? m('{n} stones are missing from the ring', { n: gaps.length })
        : m('No hearth here. Put stones round a hole, two wide and three high'));
      return false;
    }
    this.kindle(rec);
    return true;
  }

  /** Flint and steel wakes a fire only below, in a whole ring: whoever came down before there
   *  were Kindlings has nothing else in hand to get home with. */
  relight(x: number, y: number, z: number): boolean {
    const w = this.host.world, rec = w.dimension === 'nether' ? findFrame(w, x, y, z) : null;
    if (rec) this.kindle(rec);
    return !!rec;
  }

  private kindle(rec: PortalRec): void {
    const w = this.host.world;
    lightFrame(w, rec);
    remember(this.portals[w.dimension as Dim], rec);
    this.host.audio.play('portalLight');
    this.host.toast(w.dimension === 'nether' ? 'The fire pulls upward. Step into it and stand still.' : 'The fire pulls inward. Step into it and stand still.');
    const [ax, az] = rec.axis === 'x' ? [1, 0] : [0, 1];
    this.kindled = { rec, t: 0 };
    portalFX.kindle(rec.x + ax * rec.w / 2 + 0.5 * az, rec.y, rec.z + az * rec.w / 2 + 0.5 * ax);
  }

  /** the one just lit: sparks go up the ring with the fire, and some fly as it closes */
  private kindled: { rec: PortalRec; t: number } | null = null;
  private climb(dt: number): void {
    const k = this.kindled;
    if (!k) return;
    const was = k.t, { rec } = k, [ax, az] = rec.axis === 'x' ? [1, 0] : [0, 1], up = (k.t += dt) * 3.4 - 1.6;
    if (up < rec.h + 1.4 && Math.floor(was * 14) !== Math.floor(k.t * 14)) for (const s of [-0.5, rec.w + 0.5]) netherFX.portalBurst(rec.x + ax * s + 0.5 * az, rec.y + Math.min(rec.h + 0.6, up), rec.z + az * s + 0.5 * ax, 3, 0.35);
    if (was < 2.1 && k.t >= 2.1) netherFX.portalBurst(rec.x + ax * rec.w / 2 + 0.5 * az, rec.y + rec.h / 2, rec.z + az * rec.w / 2 + 0.5 * ax, 22, 0.7);
    if (k.t > 3) this.kindled = null;
  }

  // --- travel -----------------------------------------------------------------------

  /** Jump straight to another dimension (a command teleport, not a portal):
   *  swap the world over, reset the portal/particle effects and snap the air. */
  switchTo(dim: Dim, x: number, y: number, z: number): void {
    const { world } = this.host;
    if (world.dimension === dim) return;
    world.switchDimension(dim);
    portalFX.reset();
    netherFX.clear();
    this.atmo.snap(world, x, y + 1, z);
  }

  /** Where the portal at the player's feet will most likely lead. */
  destination(): { dim: Dim; x: number; z: number } {
    const { world, player } = this.host;
    const from = world.dimension as Dim, to: Dim = from === 'overworld' ? 'nether' : 'overworld';
    const p = player.pos;
    const here = nearestRec(this.portals[from], p.x, p.y, p.z, 6);
    if (here?.link) return { dim: to, x: here.link.x, z: here.link.z };
    const t = scaleToDim(to, p.x, p.y, p.z);
    const known = nearestRec(this.portals[to], t.x, t.y, t.z, to === 'overworld' ? 128 : 16) ?? this.first(to, t.x, t.z);
    return { dim: to, x: (known ?? t).x, z: (known ?? t).z };
  }
  /** The very first fire down comes out on the open ground before the cliff with the name. */
  private first(to: Dim, x: number, z: number): Landing | null {
    const g = this.host.world.generator.nether;
    return to === 'nether' && !this.portals.nether.length && g instanceof LandGen ? landing(g, x, z) : null;
  }

  /** Take the player through the portal they're standing in. */
  travel(): void {
    const { world, player, audio } = this.host;
    const from = world.dimension as Dim;
    const to: Dim = from === 'overworld' ? 'nether' : 'overworld';
    const p = player.pos;

    // the sheet we're leaving: remember it so the way back finds it
    let src: PortalRec | null = null;
    for (let dy = 0; dy <= 1 && !src; dy++) {
      for (let dz = -1; dz <= 1 && !src; dz++) {
        for (let dx = -1; dx <= 1 && !src; dx++) {
          const s = portalSheet(world, Math.floor(p.x) + dx, Math.floor(p.y) + dy, Math.floor(p.z) + dz);
          if (s) src = s.rec;
        }
      }
    }
    if (src) remember(this.portals[from], src);
    const same = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean => a.x === b.x && a.y === b.y && a.z === b.z;
    const srcRec = src ? this.portals[from].find((o) => same(o, src!)) : undefined;
    if (from === 'overworld') this.owEntry = { x: p.x, z: p.z };

    const t = scaleToDim(to, p.x, p.y, p.z);
    audio.play('portalTravel');
    world.switchDimension(to);
    portalFX.reset();
    netherFX.clear();
    const ensure = (x: number, z: number, r = 1): void => {
      const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) world.ensureChunk(cx + dx, cz + dz);
    };
    ensure(t.x, t.z);

    // 1. a portal we remember on the other side (vanilla search: 128 blocks in
    //    the Overworld, 16 in the Nether)
    const list = this.portals[to];
    const radius = to === 'overworld' ? 128 : 16;
    let rec: PortalRec | null = null;
    // 0. the portal this one was paired with on an earlier trip (round trips
    //    always come home, even when the partner was built far from 1/8 coords)
    if (srcRec?.link) {
      const l = srcRec.link;
      ensure(l.x, l.z);
      if (world.getBlock(l.x, l.y, l.z) === B.PORTAL) rec = list.find((o) => same(o, l)) ?? portalSheet(world, l.x, l.y, l.z)?.rec ?? null;
    }
    for (let tries = 0; tries < 6 && !rec; tries++) {
      const cand = nearestRec(list, t.x, t.y, t.z, radius);
      if (!cand) break;
      ensure(cand.x, cand.z);
      if (portalStands(world, cand)) rec = cand;
      else list.splice(list.indexOf(cand), 1);
    }
    // (the first time: on the open ground before the cliff; whoever you play with may have been there)
    const pad = rec ? null : this.first(to, t.x, t.z);
    if (pad) { ensure(pad.x, pad.z); if (world.getBlock(pad.x, pad.y, pad.z) === B.PORTAL) rec = portalSheet(world, pad.x, pad.y, pad.z)?.rec ?? null; }
    // 2. any portal standing in the landing area (older saves, creative builds)
    if (!rec) {
      const lo = to === 'nether' ? NETHER_MIN_Y - 2 : 2, hi = to === 'nether' ? NETHER_MAX_Y + 8 : 150;
      const hit = scanForPortal(world, t.x, t.y, t.z, 14, lo, hi);
      if (hit) rec = portalSheet(world, hit[0], hit[1], hit[2])?.rec ?? null;
    }
    // 3. build one: on a natural ledge nearby, or carved out on a lip of stone
    let built = false;
    if (!rec) {
      const ty = to === 'overworld' ? this.overworldY(t.x, t.z, t.y) : t.y;
      const low = this.land ? DRY_Y + 1 : undefined; // (never where the tide comes)
      let site = pad ? null : findPortalSite(world, to, t.x, ty, t.z, 12, low);
      if (!site && !pad) {
        // nothing close (the lava sea, solid rock): look further afield for real ground
        ensure(t.x, t.z, 2);
        site = findPortalSite(world, to, t.x, ty, t.z, 30, low);
      }
      const look = to === 'nether' && this.land ? { ring: N.CINDERSTONE, shelf: N.FORGE_BRICK } : undefined;
      // last resort: carve a ledge, well above the Nether's lava sea
      rec = pad ? buildPortal(world, pad.x, pad.y, pad.z, pad.axis, true, look) : site ? buildPortal(world, site.x, site.y, site.z, site.axis, false, look)
        : buildPortal(world, t.x, to === 'nether' ? Math.max(ty, 64) : ty, t.z, 'x', true, look);
      built = true;
    }
    if (srcRec) { srcRec.link = { x: rec.x, y: rec.y, z: rec.z }; rec.link = { x: srcRec.x, y: srcRec.y, z: srcRec.z }; }
    remember(list, rec);

    // stand in the middle of the sheet, facing out of it toward open air
    const [ax, az] = rec.axis === 'x' ? [1, 0] : [0, 1];
    const mid = Math.floor((rec.w - 1) / 2);
    const sx = rec.x + ax * mid, sz = rec.z + az * mid;
    const open = (dir: number): boolean => {
      const ox = rec!.axis === 'z' ? dir : 0, oz = rec!.axis === 'x' ? dir : 0;
      return !isSolid(world.getBlock(sx + ox, rec!.y, sz + oz)) && !isSolid(world.getBlock(sx + ox, rec!.y + 1, sz + oz));
    };
    const ahead = to === 'nether' ? this.toward(rec) : 0;
    const dir = ahead && open(ahead) ? ahead : open(1) || !open(-1) ? 1 : -1;
    player.pos = { x: sx + 0.5 + (rec.w % 2 === 0 ? ax * 0.5 : 0), y: rec.y + 0.01, z: sz + 0.5 + (rec.w % 2 === 0 ? az * 0.5 : 0) };
    // (a step out of it, where there is ground to stand on: nobody arrives with a face full of fire)
    const ox = rec.axis === 'z' ? dir : 0, oz = rec.axis === 'x' ? dir : 0;
    const good = (k: number): boolean => { const u = world.getBlock(sx + ox * k, rec!.y - 1, sz + oz * k); return isSolid(u) && u !== B.LAVA && !isSolid(world.getBlock(sx + ox * k, rec!.y, sz + oz * k)) && !isSolid(world.getBlock(sx + ox * k, rec!.y + 1, sz + oz * k)); };
    const out = good(1) ? (good(2) ? 1.7 : 1) : 0;
    player.pos.x += ox * out; player.pos.z += oz * out;
    player.vel = { x: 0, y: 0, z: 0 };
    // yaw 0 looks toward -z; face along +dir on the sheet's normal
    player.yaw = rec.axis === 'x' ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    player.portalTimer = 0;
    player.portalCooldown = 1.0;
    player.portalExitPending = true; // no bouncing back until they step out
    this.travelFade = 1;
    this.wasInPortal = true;
    netherFX.portalBurst(player.pos.x, player.pos.y + 1, player.pos.z, 50, 1.6);
    portalFX.dirty();
    if (to === 'nether') this.atmo.snap(world, player.pos.x, player.pos.y + 1, player.pos.z);

    if (to === 'nether') this.host.unlock('nether');
    if (to === 'overworld' && this.owEntry && Math.hypot(player.pos.x - this.owEntry.x, player.pos.z - this.owEntry.z) >= 7000) {
      this.host.unlock('subspace');
    }
    this.host.toast(to === 'nether'
      ? (built ? 'The fire drew you down. A hearth has come up on this side too' : 'The fire drew you down')
      : (built ? 'The fire carried you up. A hearth has come up on this side too' : 'The fire carried you up'));
  }

  /** Which way out of a hearth below looks at the cliff with the name; 0 where neither does. */
  private toward(r: PortalRec): number {
    const g = this.host.world.generator.nether, f = g instanceof LandGen ? g.face : null;
    if (!f || Math.hypot(f.x - r.x, f.z - r.z) > 80) return 0;
    const d = r.axis === 'z' ? f.x - r.x : f.z - r.z;
    return Math.abs(d) > 20 ? Math.sign(d) : 0;
  }

  /** Landing height in the Overworld: stay near the scaled height, never buried in the sky. */
  private overworldY(x: number, z: number, y: number): number {
    const c = this.host.world.getChunk(Math.floor(x / CX), Math.floor(z / CZ));
    if (!c || !c.ready) return Math.max(64, y);
    const h = c.heightmap[(((z % 16) + 16) % 16) * 16 + (((x % 16) + 16) % 16)];
    return Math.max(4, Math.min(150, h));
  }

  // --- respawn anchor -------------------------------------------------------------------

  /** Right-click on an anchor. Returns true when the click was used. */
  useAnchor(x: number, y: number, z: number, heldId: number, creative: boolean): boolean {
    const { world, audio, player, entities } = this.host;
    const key = `${x},${y},${z}`;
    const charge = world.bedFacings.get(key) ?? 0;
    if (heldId === B.GLOWSTONE && charge < 4) {
      world.bedFacings.set(key, charge + 1);
      if (!creative) player.inventory.consumeSelected();
      this.remeshAround(x, z);
      audio.play('anchorCharge');
      netherFX.portalBurst(x + 0.5, y + 1.05, z + 0.5, 16, 0.8);
      if (charge + 1 >= 4) this.host.unlock('anchor_full');
      return true;
    }
    if (charge <= 0) return false;
    if (world.dimension !== 'nether') {
      // it keeps warm only where it belongs: up here the coals go out, and that is all
      world.bedFacings.set(key, 0);
      this.remeshAround(x, z);
      audio.play('anchorDeplete');
      this.host.toast('Up here it only goes cold. It keeps you warm down in the Hearth.');
      return true;
    }
    const was = this.anchor;
    this.anchor = { x, y, z };
    this.host.clearBedSpawn();
    audio.play('anchorSet');
    netherFX.portalBurst(x + 0.5, y + 1.1, z + 0.5, 24, 0.6);
    if (!was || was.x !== x || was.y !== y || was.z !== z) this.host.toast('Respawn point set');
    return true;
  }

  /** A bed spawn replaces the anchor spawn (one spawn point, as in vanilla). */
  clearAnchor(): void { this.anchor = null; }

  /**
   * On respawn: if an anchor spawn is set and still charged, switch to the
   * Nether, spend a charge and return a standing spot beside it. Otherwise
   * forget it and return null (the caller falls back to bed / world spawn).
   */
  respawnAtAnchor(): { x: number; y: number; z: number } | null {
    const a = this.anchor;
    if (!a) return null;
    const { world } = this.host;
    if (world.dimension !== 'nether') { world.switchDimension('nether'); portalFX.reset(); netherFX.clear(); }
    const cx = Math.floor(a.x / CX), cz = Math.floor(a.z / CZ);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) world.ensureChunk(cx + dx, cz + dz);
    const key = `${a.x},${a.y},${a.z}`;
    const charge = world.bedFacings.get(key) ?? 0;
    let spot: { x: number; y: number; z: number } | null = null;
    if (world.getBlock(a.x, a.y, a.z) === B.RESPAWN_ANCHOR && charge > 0) {
      // the nearest free two-high gap on solid ground around the anchor
      search:
      for (let r = 1; r <= 2; r++) {
        for (let dy = 0; dy >= -1; dy--) {
          for (let dz = -r; dz <= r; dz++) {
            for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
              const x = a.x + dx, y = a.y + dy, z = a.z + dz;
              if (!isSolid(world.getBlock(x, y - 1, z)) || world.getBlock(x, y - 1, z) === B.LAVA) continue;
              if (isSolid(world.getBlock(x, y, z)) || isSolid(world.getBlock(x, y + 1, z))) continue;
              if (world.getBlock(x, y, z) === B.LAVA) continue;
              spot = { x: x + 0.5, y, z: z + 0.5 };
              break search;
            }
          }
        }
      }
      if (!spot) spot = { x: a.x + 0.5, y: a.y + 1, z: a.z + 0.5 }; // on top, as a last resort
    }
    if (!spot) {
      this.anchor = null;
      this.host.toast('Your warming pan was cold, gone or blocked');
      if (world.dimension !== 'overworld') { world.switchDimension('overworld'); portalFX.reset(); netherFX.clear(); }
      return null;
    }
    world.bedFacings.set(key, charge - 1);
    this.remeshAround(a.x, a.z);
    this.host.audio.play('anchorDeplete');
    this.atmo.snap(world, spot.x, spot.y + 1, spot.z);
    return spot;
  }

  private remeshAround(x: number, z: number): void {
    const cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.host.world.markDirty(cx + dx, cz + dz);
  }

  // --- dev / harness helpers ----------------------------------------------------------

  /** Live numbers for harnesses. */
  debug(): Record<string, unknown> {
    return {
      biome: this.atmo.dominant(),
      weights: { ...this.atmo.w },
      particles: netherFX.count,
      portalCells: portalFX.cells.length,
      portals: { overworld: this.portals.overworld.length, nether: this.portals.nether.length },
      anchor: this.anchor,
      light: emitLevel(B.RESPAWN_ANCHOR, 4),
    };
  }
}
