// What a rift sounds like: its own effects, its place and its music. The main
// world's music and ambience step back while one of these is in (Guest.ts).
//
//   harmony.ts    the chords all four themes share, and the mirror
//   theme.ts      what a rift brings: scores, faders, a place
//   city.ts       The Inverted City: the music
//   cityPlace.ts  ... and its air
//   fx.ts         the effects

import type { AudioEngine } from '../../engine/Audio';
import type { Guest, Kit } from '../../engine/audio/Guest';
import { LayerPlayer } from '../../engine/audio/Layers';
import type { RiftId } from '../ids';
import { CITY } from './city';
import { FX } from './fx';
import type { RiftSfx } from './fx';
import { HOME } from './harmony';
import type { Now, Place, Theme } from './theme';

export type { RiftSfx };
export interface SfxAt { /** how many hits in a row before this one */ pitch?: number; vol?: number; /** where it happens: fades and pans with distance */ x?: number; y?: number; z?: number }

/** How the moment feels, for the music. */
export interface Mood {
  part: number;
  /** creatures after the player */
  foes: number;
  /** 0 calm to 1 desperate */
  heat: number;
  /** 0 none; up to 1: on the way to its door (1 = at the door, all quiet);
   *  then 2, 3, 4: its three stages; 5: the last stretch */
  boss: number;
  camp: boolean;
  /** 1 standing on the ground, -1 on the ceiling */
  up?: 1 | -1;
  /** running water close by, 0..1 */
  water?: number;
}

/** rifts without a theme of their own yet borrow the city's */
const THEMES: Partial<Record<RiftId, Theme>> = { city: CITY };
const themeOf = (id: RiftId): Theme => THEMES[id] ?? CITY;

/** Straight up to a quarter of full scale, then bending over to two fifths: a
 *  slam keeps its weight and gains some grit, which small speakers carry best. */
function rounding(): Float32Array<ArrayBuffer> {
  const n = 1025, c = new Float32Array(n), knee = 0.22, top = 0.4;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    c[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  return c;
}

/** heard clearly up to here, not at all beyond there (blocks) */
const NEAR = 3.5, FAR = 42;
/** these must reach you wherever you look */
const PLAIN = new Set<RiftSfx>(['warn', 'gate']);

export class RiftAudio implements Guest {
  readonly key = HOME;
  readonly uses: Theme['calm'];
  private theme: Theme;
  private kit: Kit | null = null;
  private player: LayerPlayer | null = null;
  private place: Place | null = null;
  /** everything musical of ours, and everything of the place, through one node each */
  private song: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private air: GainNode | null = null;
  /** the effects' way out: rounds off the peaks of the big ones */
  private stage: WaveShaperNode | null = null;
  private ear = { x: 0, y: 0, z: 0, yaw: 0 };
  private now: Now = { up: 1, camp: false, energy: 0.4, omen: 0, danger: 0, lean: false };
  private here = false;
  private airOff = 0;
  private calmT = 9;         // seconds since the last of them
  private fightT = 0;
  private fighting = false;
  private act = 0;           // the boss's: 0 = none
  private actAt = 0;
  private faderT = 0;
  private wasUp = 1;
  private wasCamp = false;

  constructor(private engine: AudioEngine, readonly id: RiftId) {
    this.theme = themeOf(id);
    this.uses = [...this.theme.calm, ...this.theme.fight];
  }

  /** A gate is near: send for the instruments, so that the music is ready when you are. */
  static preload(engine: AudioEngine, id: RiftId): void { engine.kit()?.need(themeOf(id).calm); }

  // --- in and out ------------------------------------------------------------------

  enter(): void {
    if (this.here) return;
    this.here = true;
    this.engine.lodge(this);
    this.open();
  }

  leave(): void {
    if (!this.here) return;
    this.here = false;
    const k = this.kit;
    if (k) {
      const t = k.ctx.currentTime;
      this.player?.stop(2.2);
      this.place?.leave(1.8);
      this.place = null;
      if (this.air) { this.air.gain.setValueAtTime(this.air.gain.value, t); this.air.gain.linearRampToValueAtTime(0, t + 1.2); }
      this.airOff = t + 1.3;
    }
    this.engine.lodge(null);
  }

  /** Build our corner of the desk, as soon as there is a sound context. */
  private open(): void {
    const k = this.kit = this.engine.kit();
    if (!k) return;
    const { ctx } = k;
    this.now.lean = k.lean;
    this.song = ctx.createGain();
    this.song.gain.value = this.theme.gain;
    this.tone = k.filt('lowpass', 18000, 0.5);
    this.song.connect(this.tone).connect(k.music);
    this.air = ctx.createGain();
    this.air.connect(k.amb);
    this.stage = ctx.createWaveShaper();
    this.stage.curve = rounding();
    this.stage.connect(k.sfx);
    k.room('street', 1);
    this.place = this.theme.place(k, this.air);
    this.player = new LayerPlayer({ ctx, bus: this.song, note: k.note, free: k.free, leave: k.forget });
    k.need(this.theme.calm);
    k.need(this.theme.fight);
  }

  // --- the music's clock (called by the engine's timer, paused or not) ------------------

  pump(now: number, ahead: number, paused: boolean): boolean {
    const k = this.kit, p = this.player;
    if (!k || !p) return this.here;
    if (this.here) {
      const on = k.musicOn();
      if (on && !p.busy && now >= this.actAt) this.play();
      else if (!on && p.playing) p.stop(0.5);
      p.heat(paused ? Math.min(0.1, this.now.danger) : this.now.danger);
    }
    p.pump(now, ahead);
    if (this.here || !p.idle || now < this.airOff) return true;
    // gone, and quiet: hand everything back
    if (this.air) { k.free(this.air); this.air.disconnect(); }
    if (this.stage) { k.free(this.stage); this.stage.disconnect(); this.stage = null; }
    this.song?.disconnect();
    this.tone?.disconnect();
    this.player = null; this.kit = null; this.song = null; this.tone = null; this.air = null;
    return false;
  }

  private play(): void {
    const p = this.player!, n = this.now, boss = this.act > 0 && this.theme.boss;
    p.start(boss ? boss(n) : this.theme.road(n), { tonic: HOME, heat: n.danger, phase: boss ? this.act - 1 : 0, in: 0.1 });
    this.theme.faders(n, (id, v) => p.fade(id, v, 0.05));
  }

  // --- every frame -------------------------------------------------------------------------

  update(dt: number, m: Mood, ear: { x: number; y: number; z: number; yaw: number }): void {
    if (!this.here) return;
    if (!this.kit) this.open();
    const n = this.now, e = this.ear, p = this.player;
    const speed = dt > 0 ? Math.hypot(ear.x - e.x, ear.z - e.z) / dt : 0;
    if (speed < 20) n.energy += (Math.min(1, speed / 6) - n.energy) * Math.min(1, dt * 0.5); // (more is a jump to another place)
    e.x = ear.x; e.y = ear.y; e.z = ear.z; e.yaw = ear.yaw;
    n.up = m.up === -1 ? -1 : 1;
    n.camp = m.camp && !m.foes && m.boss <= 0;
    n.omen = m.boss > 0 && m.boss <= 1 ? m.boss : 0;
    this.trouble(dt, m);
    this.bossStage(m.boss > 1 ? Math.min(4, Math.floor(m.boss) - 1) : 0);
    this.place?.tick(dt, n, this.act ? 0.8 : n.omen, m.water ?? 0);
    if (!p) return;
    this.faderT -= dt;
    if (n.up !== this.wasUp || n.camp !== this.wasCamp || this.faderT <= 0) {
      this.faderT = 0.25; this.wasUp = n.up; this.wasCamp = n.camp;
      if (p.playing) this.theme.faders(n, (id, v, secs) => p.fade(id, Math.round(v * 20) / 20, secs));
    }
  }

  /** Fights bring the layers in, a few creatures the first, more of them the next,
   *  and the longer one lasts the more. Afterwards they leave one by one. */
  private trouble(dt: number, m: Mood): void {
    const n = this.now;
    if (m.foes > 0 || this.act) {
      this.calmT = 0;
      this.fightT += dt;
      const want = Math.min(1, 0.27 + 0.075 * Math.min(6, m.foes) + 0.35 * m.heat + Math.min(0.14, this.fightT * 0.006));
      n.danger += (want - n.danger) * Math.min(1, dt * (want > n.danger ? 3 : 0.35));
      if (!this.fighting) { this.fighting = true; if (n.danger < 0.2) this.player?.cue('start', 'beat'); }
      return;
    }
    this.calmT += dt;
    if (this.calmT < 2.6) return; // the drums stay for a bar
    this.fighting = false;
    this.fightT = 0;
    n.danger = Math.max(0, n.danger - dt * 0.14);
  }

  /** The boss's score, once a rift has one: two seconds of nothing, then it. */
  private bossStage(to: number): void {
    if (to === this.act) return;
    const was = this.act, p = this.player, k = this.kit;
    this.act = to;
    if (!this.theme.boss || !p || !k) return;
    if (was && to) { p.phase(to - 1); return; }
    p.stop(to ? 0.08 : 2);
    this.actAt = k.ctx.currentTime + (to ? 2 : 2.2);
  }

  /** It is beaten: both halves of the tune, together, and home. */
  won(): void {
    this.now.danger = 0;
    this.act = 0;
    this.player?.end('won');
  }

  // --- effects ----------------------------------------------------------------------------------

  sfx(name: RiftSfx, at: SfxAt = {}): void {
    const k = this.kit, f = FX[name];
    if (!k || !k.soundOn()) return;
    if (name === 'retry') this.fall();
    let vol = at.vol ?? 1, pan = 0, lp = 18000;
    if (at.x !== undefined) {
      const e = this.ear, dx = at.x - e.x, dy = (at.y ?? e.y) - e.y, dz = (at.z ?? e.z) - e.z, d = Math.hypot(dx, dy, dz);
      if (d >= FAR) return;
      const plain = PLAIN.has(name);
      if (d > NEAR) vol *= Math.pow(NEAR / d, plain ? 0.35 : 0.75) * Math.min(1, (FAR - d) / 14);
      // the ear's own left and right: hanging from the ceiling they change sides
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw), near = Math.min(1, d / 2.5);
      pan = ((dx * c - dz * s) / Math.max(1, d)) * (plain ? 0.8 : 0.68) * near * this.now.up;
      const behind = (dx * s + dz * c) / Math.max(1, d); // (you look along -sin, -cos)
      lp = 18000 / (1 + d * (plain ? 0.06 : 0.14)) * (behind > 0.2 ? 1 - 0.4 * behind * near : 1);
    }
    if (vol <= 0.02 || (f.gap && !k.gate(`rift:${name}`, f.gap))) return;
    const e = k.open('sfx', f.gain * vol, { pan, lp: lp < 15000 ? lp : undefined, to: this.stage! });
    if (!e) return;
    f.build({ k, e, out: this.stage!, vol: Math.min(1, vol), pan, lp, step: Math.max(0, Math.round(at.pitch ?? 0)), key: this.key, turn: (n) => k.turn(`rift:${name}`, n) });
    k.seal(e);
  }

  /** Down: the music goes dull and small, and begins again from its quietest. */
  private fall(): void {
    const k = this.kit!, g = this.song!.gain, f = this.tone!.frequency, t = k.ctx.currentTime;
    this.now.danger = 0;
    this.fighting = false;
    this.calmT = 9;
    this.fightT = 0;
    for (const p of [g, f]) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
    f.exponentialRampToValueAtTime(420, t + 0.45);
    f.setValueAtTime(420, t + 0.9);
    f.exponentialRampToValueAtTime(18000, t + 3.4);
    const full = this.theme.gain;
    g.linearRampToValueAtTime(full * 0.45, t + 0.45);
    g.setValueAtTime(full * 0.45, t + 0.9);
    g.linearRampToValueAtTime(full, t + 3);
  }
}
