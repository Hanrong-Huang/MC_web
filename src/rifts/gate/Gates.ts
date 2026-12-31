// The gates in the world while you walk about: lighting them up, getting a rift
// ready as you come near, going in when you step into the light, and telling
// the maps where they are. Works in worlds of any age; only new ones have the
// ruins around them.

import type { AudioEngine } from '../../engine/Audio';
import type { Player } from '../../engine/Player';
import type { Renderer } from '../../engine/Renderer';
import type { World } from '../../engine/World';
import { isSolid } from '../../engine/Blocks';
import { reducedMotion } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { isOpen } from '../build';
import { RIFT_NAMES, type RiftId } from '../ids';
import { DX, DZ, GATE_IDS, cellX, cellZ, riftPlaces, type GateId, type GateSpot, type RiftPlaces } from '../places';
import type { Rifts } from '../Rifts';
import { GateFX, K } from './GateFX';
import { LIGHT } from './signs';
import './gate.css';

export interface GateHost {
  root: HTMLElement; world: World; player: Player; renderer: Renderer; audio: AudioEngine;
  /** can the player act (no menu, not on the way somewhere)? */
  playing(): boolean;
  /** the hum of the nearest gate: loudness and side */
  hum(level: number, pan: number): void;
}
export type GateState = 'unknown' | 'entered' | 'cleared';
export interface GateMark<I = RiftId> { id: I; x: number; y: number; z: number; dim: GateSpot['dim']; state: GateState }

const READY = 30, HOLD = 0.4, SHOW = 9, HUM = 22;

export class Gates {
  readonly places: RiftPlaces;
  private fx: GateFX;
  private card: HTMLElement;
  private name: HTMLElement;
  private sub: HTMLElement;
  private drawn = '';
  /** the seam of each gate among the cards */
  private seams = new Map<RiftId, number>();
  private here: GateSpot[] = [];
  private ready: RiftId | null = null;
  /** seconds in the light, and whether stepping into it counts */
  private t = 0;
  private armed = false;
  private shown: RiftId | null = null;
  private mote = 0;
  private look = 0;
  /** stones whose face is still there to carry a sign */
  private faces = '';

  /** `rifts` is null in a shared world: the gates stand there but stay shut. */
  constructor(private host: GateHost, private rifts: Rifts | null) {
    this.places = riftPlaces(host.world.generator);
    this.fx = new GateFX(host.renderer.scene);
    this.card = el('div', 'gate-card', host.root);
    this.card.setAttribute('role', 'status');
    this.name = el('div', 'gate-name', this.card);
    this.sub = el('div', 'gate-sub', this.card);
  }

  state(id: RiftId): GateState {
    const p = this.rifts?.progress(id);
    return !p ? 'unknown' : p.cleared ? 'cleared' : 'entered';
  }
  private usable(id: RiftId): boolean { return !!this.rifts && isOpen(id); }

  /** What the maps show, one list for each world. */
  marks(dim: string): GateMark[] {
    const l = GATE_IDS.map((id) => this.places.gates[id]);
    if (this.last) l.push(this.places.ring.gate);
    return l.filter((g) => g.dim === dim).map((g) => ({ id: g.id, x: g.x, y: g.y, z: g.z, dim: g.dim, state: this.state(g.id) }));
  }
  /** ... and the little maps: with the old gate to the Nether, which is no secret to anybody. */
  allMarks(dim: string): GateMark<RiftId | 'nether'>[] {
    const o = this.places.old, l: GateMark<RiftId | 'nether'>[] = this.marks(dim);
    if (dim === 'overworld' && this.stands) l.push({ id: 'nether', x: o.x, y: o.y, z: o.z, dim: 'overworld', state: 'cleared' });
    return l;
  }
  /** Is there a light in the middle of the ring? (Once the four are beaten.) */
  get last(): boolean { return this.stands && GATE_IDS.every((id) => this.state(id) === 'cleared'); }
  /** does the old gate stand in this world? */
  get stands(): boolean { return this.host.world.generator.genV >= 3; }

  /** Three steps before a gate, on open ground, with your back to it. */
  stand(id: RiftId): { x: number; y: number; z: number; yaw: number; pitch: number; dim: GateSpot['dim'] } {
    const g = id === 'patch' ? this.places.ring.gate : this.places.gates[id], w = this.host.world;
    for (const v of [-3, -2, -4, 3, 2, -5]) for (const u of [0, 1]) for (const up of [0, 1, -1, 2, -2, -3]) {
      const x = cellX(g, u, v), z = cellZ(g, u, v), y = g.y + up;
      if (!isSolid(w.getBlock(x, y - 1, z)) || isSolid(w.getBlock(x, y, z)) || isSolid(w.getBlock(x, y + 1, z))) continue;
      return { x: x + 0.5, y, z: z + 0.5, yaw: Math.atan2(-DX[g.dir], -DZ[g.dir]), pitch: 0, dim: g.dim };
    }
    return { x: g.x + DX[g.dir] * 3, y: g.y, z: g.z + DZ[g.dir] * 3, yaw: Math.atan2(-DX[g.dir], -DZ[g.dir]), pitch: 0, dim: g.dim };
  }

  /** A new player's first look: at the ring, between two of its stones. */
  greet(): void {
    const { player, world } = this.host, r = this.places.ring;
    if (world.generator.genV >= 3 && world.dimension === 'overworld') player.yaw = Math.atan2(player.pos.x - r.x - 0.5, player.pos.z - r.z - 0.5);
  }

  // --- the picture -------------------------------------------------------------------

  /** Put the cards of this dimension together (only when something about them changed). */
  private draw(): void {
    const { world } = this.host, { gates, ring } = this.places, fx = this.fx;
    const land = world.dimension === 'overworld' && world.generator.genV >= 3;
    const key = `${world.dimension}|${GATE_IDS.map((id) => this.state(id)[0]).join('')}|${land ? this.faces : ''}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.seams.clear();
    this.here = GATE_IDS.map((id) => gates[id]).filter((g) => g.dim === world.dimension);
    if (land && this.last) this.here.push(ring.gate);
    fx.begin();
    for (const g of this.here) {
      const open = this.usable(g.id), c = LIGHT[g.id], k = open ? 1 : 0.4, top = g.y + 4.15;
      fx.add(K.FLOOR, g.x, g.y + 0.03, g.z, 9, 0, 0, c, 0.5 * k);
      fx.add(K.HALO, g.x, g.y - 0.7, g.z, 6.6, 6, 0, c, 0.55 * k);
      this.seams.set(g.id, fx.add(K.SEAM, g.x, g.y - 0.05, g.z, 5, 4.2, 0, c, open ? 1 : 0.75, open ? 1 : 0, g.id));
      fx.add(K.BEAM, g.x, top + 1.5, g.z, 0.24, 110, 0, c, open ? 1 : 0.5, 1, 'city', g.dim === 'nether' ? 160 : 520);
      fx.add(K.SIGN, g.x + DX[g.dir] * 0.9, top + 0.35, g.z + DZ[g.dir] * 0.9, 1.35, 1.35, 0, c, open ? 0.95 : 0.5, 1, g.id, 26);
    }
    if (land) { // the old gate has a light of its own: only the thread over it, and its flame
      const o = this.places.old;
      fx.add(K.BEAM, o.x, o.y + 10.5, o.z, 0.3, 110, 0, LIGHT.nether, 1, 1, 'nether', 520);
      fx.add(K.SIGN, o.x + DX[o.dir] * 0.9, o.y + 6.6, o.z + DZ[o.dir] * 0.9, 1.5, 1.5, 0, LIGHT.nether, 0.95, 1, 'nether', 32);
    }
    if (land) for (const [i, s] of ring.stones.entries()) {
      if (this.faces[i] !== '1') continue;
      const done = this.state(s.id) === 'cleared', first = s.id === 'city' && !done;
      for (const f of [1, -1]) { // the side to the middle, and its back
        fx.add(K.CUT, s.x + 0.5 + DX[s.dir] * 0.52 * f, s.y + 1.1, s.z + 0.5 + DZ[s.dir] * 0.52 * f, 2.3 * f * (s.dir === 0 || s.dir === 1 ? -1 : 1), 2.3, (s.dir & 1) === 0 ? 0 : Math.PI / 2, LIGHT[s.id], 1, 1, s.id, 70, done ? 1 : first ? 0.7 : 0.08);
      }
      if (done || first) fx.add(K.HALO, s.x + 0.5 + DX[s.dir] * 0.8, s.y - 0.2, s.z + 0.5 + DZ[s.dir] * 0.8, 5, 5, 0, LIGHT[s.id], done ? 0.4 : 0.25, 1, s.id, 60);
      // a thin light from the first stone shows the way until that rift is beaten
      if (first) fx.add(K.RAY, s.x + 0.5, s.y + 4.7, s.z + 0.5, 0.16, 64, Math.atan2(gates.city.x - s.x - 0.5, gates.city.z - s.z - 0.5), LIGHT.city, 0.9);
    }
    fx.done();
  }

  // --- each frame -----------------------------------------------------------------------

  update(dt: number, time: number): void {
    const { player, renderer, world } = this.host, p = player.pos;
    if (world.dimension !== 'overworld' && world.dimension !== 'nether') { // inside a rift
      this.fx.hide(); this.drawn = ''; this.look = 0; this.t = 0; this.armed = false; this.ready = null; this.say(null);
      return;
    }
    if ((this.look -= dt) <= 0) {
      this.look = 0.5;
      this.faces = world.generator.genV >= 3 ? this.places.ring.stones.map((s) => (isSolid(world.getBlock(s.x, s.y + 2, s.z)) ? '1' : '0')).join('') : '';
      this.draw();
    }
    this.fx.frame(reducedMotion() ? time * 0.35 : time, renderer.camera, renderer.canvas.clientHeight);

    let g: GateSpot | null = null, d = Infinity;
    for (const x of this.here) { const q = Math.hypot(x.x - p.x, x.z - p.z, (x.y + 1.5 - p.y) * 0.7); if (q < d) { d = q; g = x; } }
    const playing = this.host.playing() && !player.dead;
    this.sound(g, d, playing);
    if (!g) { this.say(null); return; }
    const open = this.usable(g.id);
    if (d < 26) this.motes(dt, g, open);
    if (playing) this.say(d < SHOW ? g : null);
    if (d < READY && open && playing) {
      if (this.ready !== g.id) { this.ready = g.id; void this.rifts!.preload(g.id).catch(() => { this.ready = null; }); }
    } else if (d > READY * 2) this.ready = null;

    // in the light?
    const across = (g.dir & 1) === 0 ? p.x - g.x : p.z - g.z, deep = (g.dir & 1) === 0 ? p.z - g.z : p.x - g.x, h = p.y - g.y;
    // (once it has hold of you it lets go a little later, and it slows you, so
    // that running through is still going in)
    const wide = this.t > 0 ? 0.9 : 0, inside = Math.abs(across) < 0.95 + wide * 0.4 && Math.abs(deep) < 0.6 + wide && h > -1.2 && h < 3.4;
    if (!inside && Math.hypot(across, deep) > 1.8) this.armed = true;
    if (this.t > 0 && inside) { const k = Math.exp(-dt * 14); player.vel.x *= k; player.vel.z *= k; }
    this.t = inside && this.armed && open && playing ? this.t + dt : Math.max(0, this.t - dt * 2);
    if (open) this.fx.open(this.seams.get(g.id) ?? -1, 1 + Math.min(1, this.t / HOLD) * 0.7);
    if (this.t < HOLD) return;
    this.t = 0; this.armed = false;
    void this.rifts!.enter(g.id, this.stand(g.id));
  }

  private sound(g: GateSpot | null, d: number, playing: boolean): void {
    if (!g || !playing || d > HUM) { this.host.hum(0, 0); return; }
    const { player } = this.host, dx = g.x - player.pos.x, dz = g.z - player.pos.z, c = Math.cos(player.yaw), s = Math.sin(player.yaw);
    this.host.hum(Math.pow(1 - d / HUM, 1.5) * (this.usable(g.id) ? 1 : 0.45), Math.max(-1, Math.min(1, (dx * c - dz * s) / Math.max(1.5, d))));
  }

  /** Specks of light drawn in from the ground around it, and up. */
  private motes(dt: number, g: GateSpot, open: boolean): void {
    this.mote += dt * (open ? 11 : 3);
    for (; this.mote >= 1; this.mote--) {
      if (!particles.room(0.6)) { this.mote = 0; return; }
      const a = Math.random() * 6.283, r = 0.9 + Math.random() * 2.6, c = this.rgb(LIGHT[g.id]), up = Math.random() * 2.6;
      particles.add({
        kind: Math.random() < 0.3 ? P.SPARK : P.DOT, lit: LIT.SELF, add: true, x: g.x + Math.cos(a) * r, y: g.y + 0.1 + up, z: g.z + Math.sin(a) * r,
        vx: -Math.cos(a) * r * 0.42, vy: 0.25 + Math.random() * 0.5, vz: -Math.sin(a) * r * 0.42, life: 1.6 + Math.random() * 0.9,
        size: 0.09 + Math.random() * 0.1, grow: 0.03, r: c[0], g: c[1], b: c[2], a: open ? 0.9 : 0.5, inT: 0.4, outT: 0.5, swirl: 0.4,
      });
    }
  }
  private tint: [number, number, number] = [1, 1, 1];
  private tintOf = -1;
  private rgb(c: number): [number, number, number] {
    if (this.tintOf !== c) { this.tintOf = c; [c >> 16, (c >> 8) & 255, c & 255].forEach((v, i) => { this.tint[i] = (v / 255) ** 2.2; }); }
    return this.tint;
  }

  // --- its name --------------------------------------------------------------------------------

  private say(g: GateSpot | null): void {
    const id = g?.id ?? null;
    if (id === this.shown) return;
    this.shown = id;
    this.card.classList.toggle('show', !!g);
    if (!g) return;
    put(this.name, RIFT_NAMES[g.id]);
    put(this.sub, this.line(g.id));
    this.card.style.setProperty('--gate', `#${LIGHT[g.id].toString(16).padStart(6, '0')}`);
  }
  private line(id: RiftId): Msg {
    if (!this.rifts) return m('Rifts only open in your own worlds for now');
    if (!isOpen(id)) return m('This rift is not open yet');
    const s = this.state(id);
    return s === 'unknown' ? m('Step into the light') : s === 'entered' ? m('Step in to go on from your last camp') : m('Step in to go back');
  }

  dispose(): void { this.host.hum(0, 0); this.fx.dispose(); this.card.remove(); }
}
