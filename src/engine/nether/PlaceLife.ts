// What the five places do to you: singing glass and its tunes, the breath of the
// Bellows Wood (wood.ts), crust that melts under anyone who stops, falls that carry
// upwards. One small update a frame, around the player only.

import type { AudioEngine } from '../Audio';
import { particles } from '../gfx/Particles';
import type { World } from '../World';
import { B } from '../Blocks';
import { choirNear, type Choir } from './built';
import { N, PITCH } from './ids';
import type { LandGen } from './LandGen';
import type { LandHost } from './TideLand';
import type { Flats } from './flats';
import type { Wood } from './wood';

/** steps of the note block for the five glasses, and their hues */
const HUE = [0.1, 0.96, 0.73, 0.57, 0.42];
/** how long you may stand on the crust, and when it closes again */
const MELT = 1, SET = 9;
/** seconds on a plate until it counts */
const STAND = 0.2;

interface Vent { x: number; y: number; z: number; k: number; lift: number }

export class PlaceLife {
  private vents: Vent[] = [];
  private scanT = 0;
  private still = 0;
  private melted: { x: number; y: number; z: number; t: number }[] = [];
  private onGlass = '';
  private choir: Choir | null = null;
  private choirT = 0;
  private song = -1;        // which note of the tune the wind is on
  private songT = 3;
  private step = 0;         // how much of it has been answered
  private burnT = 0;
  /** worn against the lava (nether/gear.ts): seconds of cover left, asked when hurt */
  cover: () => boolean = () => false;
  private emberT = 0;

  constructor(private host: LandHost, private land: LandGen, readonly wood: Wood, readonly flats: Flats) {}

  clear(): void { this.wood.clear(); this.flats.clear(); this.vents.length = 0; this.choir = null; this.melted.length = 0; this.onGlass = ''; }

  update(dt: number): void {
    const { player: p, world: w } = this.host;
    this.wood.update(dt);
    this.flats.update(dt);
    if (p.dead) return;
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 0.5; this.scan(); }
    if (!p.flying && !p.riding) { this.breathe(dt); this.rise(dt, w); this.crust(dt, w); this.tread(dt, w); }
    this.puff(dt);
    this.wind(dt);
    this.harden(dt, w);
  }

  private scan(): void {
    const { player: p, world: w } = this.host, cx = Math.floor(p.pos.x / 16), cz = Math.floor(p.pos.z / 16);
    this.vents.length = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = w.getChunk(cx + dx, cz + dz);
      if (!c?.ready) continue;
      for (const i of c.glowers) {
        if (c.data[i] !== N.HEARTH_VENT) continue;
        const x = c.cx * 16 + (i & 15), z = c.cz * 16 + ((i >> 4) & 15), y = i >> 8;
        if (Math.abs(x - p.pos.x) + Math.abs(z - p.pos.z) < 26 && Math.abs(y - p.pos.y) < 30) this.vents.push({ x, y, z, k: 0, lift: 0 });
      }
    }
    const old = this.choir;
    this.choir = choirNear(this.land, p.pos.x, p.pos.z, 18);
    if (this.choir !== old) { this.song = -1; this.songT = 1.5; this.step = 0; Object.assign(this.flats.tune, { right: 0, wrong: 0, slips: 0 }); }
  }

  /** While the wood breathes in, its mouths carry whoever stands on them up into a sac. */
  private breathe(dt: number): void {
    const p = this.host.player, W = this.wood;
    // (whoever has stood in a sac is not blown back into it: the hole in its floor lets them down, softly)
    if (W.inside) {
      const i = W.inside, dx = p.pos.x - i.x - 0.5, dz = p.pos.z - i.z - 0.5, up = p.pos.y - i.y - 1;
      if (up < 2.5 || dx * dx + dz * dz > 100) W.inside = null;
      else if (dx * dx + dz * dz < 6 && !p.onGround) { if (p.vel.y < -6) p.vel.y = Math.min(-6, p.vel.y + 60 * dt); p.softFall(); return; }
    }
    for (const v of this.vents) {
      [v.k, v.lift] = this.wood.blow(v.x, v.y, v.z);
      const dx = p.pos.x - v.x - 0.5, dz = p.pos.z - v.z - 0.5, up = p.pos.y - v.y - 1, blast = v.k > 1;
      if (p.onGround && up > 4 && up > v.lift - 7 && dx * dx + dz * dz < 25) { W.inside = { x: v.x, y: v.y, z: v.z }; return; }
      if (v.k < 0.2 || up < -0.2 || up > v.lift + 1 || dx * dx + dz * dz > (blast && up < 6 ? 16 : 2.6)) continue;
      const want = 11 * v.k * (1 - Math.max(0, up - v.lift + 4) / 5);
      if (p.vel.y < want) p.vel.y = Math.min(want, p.vel.y + 70 * dt);
      // (kept over the mouth, so that the way in is not missed)
      if (up > 2 || blast) { const k = Math.min(1, dt * (blast ? 5 : 2.2)); p.vel.x -= dx * k * 4; p.vel.z -= dz * k * 4; }
      p.softFall();
      return;
    }
  }

  private puff(dt: number): void {
    this.emberT -= dt;
    if (this.emberT > 0) return;
    this.emberT = 0.07;
    for (const v of this.vents) {
      if (v.k < 0.3 || !particles.room(0.6) || Math.random() < 0.4) continue;
      particles.ember(v.x + 0.2 + Math.random() * 0.6, v.y + 1.1 + Math.random() * 2, v.z + 0.2 + Math.random() * 0.6, v.k > 1 ? 14 : 8);
    }
  }

  /** Inside lava that runs up: carried along, and burnt without cover. */
  private rise(dt: number, w: World): void {
    const p = this.host.player, x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
    this.burnT -= dt;
    if (w.getBlock(x, Math.floor(p.pos.y + 0.9), z) !== N.UPFLOW && w.getBlock(x, Math.floor(p.pos.y + 0.1), z) !== N.UPFLOW) return;
    p.vel.y = Math.min(13, p.vel.y + 90 * dt);
    p.softFall();
    if (this.burnT > 0 || p.mode !== 'survival') return;
    this.burnT = 0.5;
    if (this.cover()) return;
    p.setOnFire(3);
    p.damage(1, undefined, 'Went for a dip in the lava');
  }

  private crust(dt: number, w: World): void {
    const p = this.host.player, x = Math.floor(p.pos.x), y = Math.floor(p.pos.y - 0.1), z = Math.floor(p.pos.z);
    if (!p.onGround || w.getBlock(x, y, z) !== N.CRUST) { this.still = Math.max(0, this.still - dt * 2); return; }
    const was = this.still;
    this.still = Math.hypot(p.vel.x, p.vel.z) > 2.6 ? Math.max(0, was - dt) : was + dt;
    if (Math.floor(was * 4) !== Math.floor(this.still * 4) && this.still > was) { // it creaks first
      this.host.audio.play('crackle', 0.7);
      for (let i = 0; i < 5; i++) particles.ember(p.pos.x + Math.random() - 0.5, y + 1.05, p.pos.z + Math.random() - 0.5, 1.2);
    }
    if (this.still < MELT) return;
    this.still = 0;
    this.host.audio.play('lavaPop');
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (w.getBlock(x + dx, y, z + dz) !== N.CRUST) continue;
      w.setBlock(x + dx, y, z + dz, B.LAVA);
      this.melted.push({ x: x + dx, y, z: z + dz, t: SET + Math.random() * 2 });
    }
  }

  private harden(dt: number, w: World): void {
    const p = this.host.player;
    for (let i = this.melted.length - 1; i >= 0; i--) {
      const m = this.melted[i];
      if ((m.t -= dt) > 0) continue;
      if (Math.abs(p.pos.x - m.x) < 2.5 && Math.abs(p.pos.z - m.z) < 2.5 && Math.abs(p.pos.y - m.y) < 3) { m.t = 1; continue; }
      if (w.getBlock(m.x, m.y, m.z) === B.LAVA) w.setBlock(m.x, m.y, m.z, N.CRUST);
      this.melted.splice(i, 1);
    }
  }

  // --- singing glass -----------------------------------------------------------------

  private sing(note: number, x: number, y: number, z: number, vol: number): void {
    (this.host.audio as AudioEngine).noteBlock('chime', PITCH[note], vol);
    particles.note(x, y + 0.6, z, HUE[note]);
    for (let i = 0; i < 4; i++) particles.glint(x + Math.random() - 0.5, y + 0.2, z + Math.random() - 0.5, 1);
    this.flats.ring(x, z, 0.42 * vol, note + 1);
  }

  /** the plate you are on, until it has counted */
  private on: { c: Choir; pad: number; t: number } | null = null;
  private tread(dt: number, w: World): void {
    const p = this.host.player;
    if (!p.onGround) { if (p.vel.y > 1) { this.onGlass = ''; this.on = null; } return; }
    const x = Math.floor(p.pos.x), y = Math.floor(p.pos.y - 0.1), z = Math.floor(p.pos.z), id = w.getBlock(x, y, z), note = id - N.GLASS_0;
    if (note < 0 || note > 4) { this.onGlass = ''; this.on = null; return; }
    const c = this.choir, pad = c && y === c.y - 1 ? c.pads.findIndex((q) => x >= q.x && x <= q.x + 1 && z >= q.z && z <= q.z + 1) : -1, key = pad >= 0 ? `p${pad}` : `${note}`;
    if (key === this.onGlass) {
      const o = this.on;
      if (o && (o.t += dt) >= STAND) { this.on = null; this.answer(o.c, o.pad); }
      return;
    }
    this.onGlass = key;
    this.sing(note, p.pos.x, p.pos.y, p.pos.z, 1);
    this.on = pad >= 0 && c && (this.shut(c) || this.flats.waits(c)) && !this.flats.gaps(c) ? { c, pad, t: 0 } : null; // (it counts once you stand on it, not in passing over a corner)
  }

  private shut(c: Choir): boolean { return this.host.world.getBlock(c.x, c.y - 1, c.z) === N.GLASS_CRACKED; }

  private answer(c: Choir, pad: number): void {
    const s = this.flats.tune, q = c.pads[pad];
    this.song = -1; this.songT = 7; // the wind listens
    if (c.tune[this.step] === pad) {
      this.step++; s.wrong = 0;
      for (let i = 0; i < 16; i++) particles.glint(q.x + Math.random() * 2, c.y + 0.1 + Math.random() * 1.4, q.z + Math.random() * 2, 1);
    } else {
      // (that may have been its first note again)
      const again = c.tune[0] === pad;
      this.host.audio.play('fail', 0.5);
      for (let i = 0; i < 10; i++) particles.dust(q.x + Math.random() * 2, c.y + 0.1, q.z + Math.random() * 2);
      s.slips++; s.wrong = again ? 0 : 8; this.step = again ? 1 : 0;
      if (!again) this.songT = 1.6;
    }
    s.right = this.step;
    if (this.step < c.tune.length) return;
    s.right = s.slips = 0;
    this.step = 0;
    this.host.audio.play('level');
    this.flats.wake(c);
    if (this.shut(c)) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      this.host.world.setBlock(c.x + dx, c.y - 1, c.z + dz, B.AIR);
      particles.blockBurst(c.x + dx, c.y - 1, c.z + dz, N.GLASS_CRACKED, 5);
    }
  }

  /** The wind plays the tune, lighting each pad, until somebody answers it. */
  private wind(dt: number): void {
    const c = this.choir;
    if (!c) return;
    this.songT -= dt;
    this.flats.tune.wrong = Math.max(0, this.flats.tune.wrong - dt);
    if (this.step && this.songT < 0) { this.step = this.flats.tune.right = 0; } // (left in the middle: from the start)
    if (this.songT > 0) return;
    if (!this.shut(c) && !this.flats.waits(c)) { this.songT = 5; return; }
    const deaf = this.flats.waits(c);
    if (++this.song >= c.tune.length) { this.song = -1; this.songT = deaf ? 4 : 5.5; return; }
    this.songT = deaf ? 0.95 : 0.62;
    const p = c.pads[c.tune[this.song]];
    if (this.flats.answer(c, p.note)) return; // (that note is gone from here: what is left of it answers from out there)
    this.sing(p.note, p.x + 1, c.y, p.z + 1, 0.7);
    for (let i = 0; i < 6; i++) particles.ember(p.x + Math.random() * 2, c.y + 0.1, p.z + Math.random() * 2, 2.2);
    if (deaf) this.flats.beam(p.x + 1, c.y, p.z + 1, p.note, 7);
    if (!this.flats.waits(c)) this.host.tune?.();
  }
}
