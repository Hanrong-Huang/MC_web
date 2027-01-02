// What a rift sounds like: its own effects, its place, its music and its boss.
// The main world's music and ambience step back while one is in (Guest.ts).
//
//   harmony.ts    the chords all four themes share, and the mirror
//   theme.ts      what a rift brings: scores, faders, a place, a boss
//   far.ts        a place's air: what is always there, and what happens far off
//   city.ts cityBoss.ts cityPlace.ts         The Inverted City
//   ink.ts inkBoss.ts inkPlace.ts            Ink Landscape
//   clock.ts clockBoss.ts clockPlace.ts      The Stopped Clocktower
//   giant.ts giantBoss.ts giantPlace.ts      The Giant's Room
//   patch.ts together.ts                     The Unfinished World: all four
//   fx.ts fxBoss.ts                          the effects
//   nether.ts netherTheme.ts netherPlace.ts  the Nether's five places and its tide
//
// Call update() every frame with the moment (Mood) and the ear; the rest follows.
// For a boss, Mood.boss says where the fight is; bell() is the one thing that has
// to be asked for, because it answers when the world will turn.

import type { AudioEngine } from '../../engine/Audio';
import type { Wind } from '../../engine/audio/Desk';
import type { Guest, Kit } from '../../engine/audio/Guest';
import { LayerPlayer } from '../../engine/audio/Layers';
import type { Inst } from '../../engine/audio/score';
import type { RiftId } from '../ids';
import { CITY } from './city';
import { APART, CLIPS, gainOf, LIKE, STRAYS, type Clip } from './clips';
import { FX } from './fx';
import type { FxTable, RiftSfx } from './fx';
import { BOSS_FX, WARN_SECS } from './fxBoss';
import { AGAIN, COMES, LEVEL } from './entrance';
import { HOME } from './harmony';
import type { Now, Place, Theme } from './theme';

export type { RiftSfx };
export { AGAIN, COMES };
export { WARN_SECS };
export interface SfxAt {
  /** how many hits in a row before this one */ pitch?: number; vol?: number;
  /** where it happens: fades and pans with distance */ x?: number; y?: number; z?: number;
  /** Seconds from now. A blow lands in a tenth of a second of quiet: that is there
   *  by itself when it lands WARN_SECS after its warning began, or when `impact` is
   *  asked for a tenth of a second early, with in: 0.1. */ in?: number;
}

/** Where a boss fight is. Give it from the walk to the door until the orb is taken. */
export interface BossMood {
  /** 0 still behind its door; then its three stages (four, for the last of them). The first time it is not 0
   *  everything stops for two seconds, and the fight's music comes in after them
   *  (or a second after its `roar`, if that comes late). */
  phase: 0 | 1 | 2 | 3 | 4;
  /** phase 0: how near its door you are, 0..1; the music thins out towards 1 */
  door?: number;
  /** 1 .. 0. Under 0.15 the last stretch begins by itself. */
  health?: number;
  /** the side its belly faces: high and low voices change places with it */
  side?: 1 | -1;
  /** you have seen it come in before: a short silence will do */
  again?: boolean;
  /** the last blow has fallen: everything stops */
  spent?: boolean;
  /** the orb has closed on it: the whole tune, and home */
  sealed?: boolean;
  x?: number; y?: number; z?: number;
}

/** How the moment feels, for the music. */
export interface Mood {
  part: number;
  /** creatures after the player */
  foes: number;
  /** 0 calm to 1 desperate */
  heat: number;
  /** The boss. (A number still works: 0 none; up to 1 on the way to its door;
   *  2, 3, 4 its three stages; 5 the last stretch.) */
  boss: number | BossMood | null;
  camp: boolean;
  /** 1 standing on the ground, -1 on the ceiling */
  up?: 1 | -1;
  /** running water close by, 0..1 */
  water?: number;
  /** the player's health, 0..1: under 0.3 the heart is heard and the rest goes dull */
  hp?: number;
  /** ink: how much of the picture has its colour, 0..1; in the fight, how much of the dragon */
  colour?: number;
  /** clocktower: -1 time runs back, 0 it stands still, 1 it runs on. In the fight: who is winning it, 1 the keeper, -1 you */
  time?: number;
  /** giant's room: 1 the size of a bean */
  small?: number;
  /** giant's room: 1 inside the cat */
  inside?: number;
  /** the last rift: the theme its part recalls (patch.ts) */
  tune?: number;
}

/** Whose sound this can be. */
export type Where = RiftId | 'nether';
/** The others come when a gate to them is near. */
const LATE: Partial<Record<Where, () => Promise<Theme>>> = {
  ink: () => import('./ink').then((m) => m.INK),
  clock: () => import('./clock').then((m) => m.CLOCK),
  giant: () => import('./giant').then((m) => m.GIANT),
  patch: () => import('./patch').then((m) => m.PATCH),
  nether: () => import('./netherTheme').then((m) => m.NETHER),
};
const themes = new Map<Where, Theme>([['city', CITY]]);
async function fetchTheme(id: Where): Promise<Theme> {
  let t = themes.get(id);
  if (!t) { t = await LATE[id]!(); themes.set(id, t); }
  return t;
}
/** what is heard even while time stands */
const OVER: ReadonlySet<RiftSfx> = new Set<RiftSfx>(['freeze', 'stopped', 'still', 'strain', 'shatter']);
const EFFECTS: FxTable = { ...FX, ...BOSS_FX };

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
const PLAIN = new Set<RiftSfx>(['warn', 'gate', 'warnTiles', 'warnSweep', 'warnRoll', 'warnBreath', 'warnTear', 'warnWind', 'warnPurr', 'bell', 'count', 'roar', 'impact', 'bossGate', 'hand']);
/** a bell's beat when no music plays */
const BEAT = 60 / 126;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const asBoss = (b: Mood['boss']): BossMood | null => {
  if (typeof b !== 'number') return b;
  if (b <= 0) return null;
  if (b < 2) return { phase: 0, door: Math.min(1, b) };
  return b >= 5 ? { phase: 3, health: 0.1 } : { phase: (Math.floor(b) - 1) as 1 | 2 | 3 };
};

export class RiftAudio implements Guest {
  readonly key = HOME;
  private theme: Theme | null;
  private asked = false;
  private askT = 0;
  private kit: Kit | null = null;
  private player: LayerPlayer | null = null;
  private scenery: Place | null = null;
  /** Everything musical of ours goes through these: its level, the holes cut into
   *  it (a bell's empty beat, the tenth of a second before a blow), its dullness. */
  private song: GainNode | null = null;
  private gap: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  /** and everything of the place */
  private air: GainNode | null = null;
  private haze: BiquadFilterNode | null = null;
  /** the effects' way out: rounds off the peaks of the big ones */
  private stage: WaveShaperNode | null = null;
  private ear = { x: 0, y: 0, z: 0, yaw: 0 };
  protected readonly now: Now = { up: 1, camp: false, energy: 0.4, omen: 0, danger: 0, lean: false, colour: 0, time: 1, small: 0, inside: 0, act: 0, health: 1, side: 1, tune: 0, stage: 0, spot: 'glass', lead: 'glass', tide: 0 };
  private here = false;
  private airOff = 0;
  private calmT = 9;         // seconds since the last of them
  private fightT = 0;
  private fighting = false;
  private faderT = 0;
  private wasKey = -1;
  private wantT = 0;
  // the boss
  private scene: 'none' | 'hush' | 'fight' | 'spent' | 'over' = 'none';
  private playAt = 0;        // no music before this
  private stillTo = 0;       // nothing at all until then
  /** its entrance, while that plays: when it began on the audio clock, or (paused) how far it had come */
  private come: { at: number; held: number; out: GainNode | null } | null = null;
  private voiceT = 0;
  private lateT = 0;
  private hasVoice = false;
  // time, size, health
  private turnAt = 0;
  private fallTo = 0;
  private hurt = 0;
  private beatT = 0;
  private dullAt = 18000;
  private levelAt = 1;
  private warnTo = 0;
  private roomSmall = false;
  /** which score plays, for a theme with several */
  private score = '';

  constructor(private engine: AudioEngine, readonly id: Where) {
    this.theme = themes.get(id) ?? null;
  }

  /** what to keep in memory */
  get uses(): readonly Inst[] {
    const t = this.theme;
    return t ? [...t.calm, ...t.fight, ...(this.now.act || this.now.omen ? t.foe ?? [] : [])] : [];
  }

  /** A gate is near: send for its music, so that it is ready when you are. */
  static preload(engine: AudioEngine, id: Where): void {
    void fetchTheme(id).then((t) => engine.kit()?.need(t.calm)).catch(() => { /* asked for again on entering */ });
  }

  // --- the boss comes: music that the picture follows --------------------------------------

  /** Begin its entrance, `from` seconds into it. False: its recordings aren't here, or nobody
   *  would hear them; then it comes the short way. */
  comes(from = 0): boolean {
    const k = this.kit, c = this.theme?.comes;
    if (!k || !c || !this.here || !k.musicOn() || !k.has('two', c.set) || (from < COMES.still && !k.has('rise', c.set))) return false;
    this.player?.stop(from ? 0.1 : 1.2);
    this.scene = 'hush';
    if (this.theme!.foe) k.need(this.theme!.foe);
    this.come = { at: 0, held: from, out: null };
    this.roll_(from ? 0.02 : 0.1);
    return true;
  }
  /** How far its entrance has come (s), or -1 when none plays. Stands while the game is paused. */
  get coming(): number { const c = this.come, k = this.kit; return !c || !k ? -1 : c.held >= 0 ? c.held : Math.max(0, k.ctx.currentTime - c.at); }
  /** Seen it: on to the two beats. */
  skip(): void { const c = this.come; if (c && c.held < 0 && this.coming < AGAIN) { this.hold(0.12); c.held = AGAIN; this.roll_(0.14); } }

  private roll_(wait: number): void {
    const k = this.kit!, c = this.come!, t = k.ctx.currentTime, set = this.theme!.comes!.set, from = c.held, at = c.at = t + wait - from;
    c.held = -1;
    const out = c.out = k.ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(this.theme!.gain, t + wait + (from && from < COMES.still ? 0.25 : 0.01));
    out.connect(this.tone!); // (past the gap, which keeps everything else quiet meanwhile)
    if (from < COMES.still) k.strike('rise', set, t + wait, LEVEL.rise, out, { lp: 16000, hold: 30, from });
    if (from < COMES.one) k.strike('two', set, at + COMES.one, LEVEL.two, out, { lp: 16000, hold: 30, from: 0 });
    this.playAt = this.stillTo = at + COMES.fight;
    this.rest(t, this.stillTo - 0.06, 0, 0.05);
  }
  /** Stop its sound where it is. */
  private hold(fade: number): void {
    const k = this.kit, c = this.come, o = c?.out;
    if (!k || !c || !o) return;
    const t = k.ctx.currentTime;
    c.held = Math.max(0, t - c.at); c.out = null;
    o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + fade);
    this.out(o, t + fade + 0.05);
  }
  /** what is fading, and when it can go */
  private leaving: { g: GainNode; t: number }[] = [];
  private out(g: GainNode, t: number): void { this.leaving.push({ g, t }); }
  private sweep(now: number): void {
    for (let i = this.leaving.length - 1; i >= 0; i--) { const l = this.leaving[i]; if (now < l.t) continue; this.kit!.free(l.g); l.g.disconnect(); this.leaving.splice(i, 1); }
  }
  /** It is over, or called off: the two beats may ring on into the fight. */
  private came(off: boolean): void {
    const c = this.come;
    if (!c) return;
    if (off) this.hold(0.5); else if (c.out) this.out(c.out, c.at + COMES.one + 5);
    this.come = null;
  }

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
      k.wind('on');
      this.came(true);
      this.player?.stop(2.2);
      this.scenery?.leave(1.8);
      this.scenery = null;
      if (this.hasVoice) { k.bedStop('riftFoe', 1); this.hasVoice = false; }
      if (this.air) { this.air.gain.cancelScheduledValues(t); this.air.gain.setValueAtTime(this.air.gain.value, t); this.air.gain.linearRampToValueAtTime(0, t + 1.2); }
      this.airOff = t + 1.3;
    }
    this.engine.lodge(null);
  }

  /** Build our corner of the desk, as soon as there is a sound context and a theme. */
  private open(): void {
    const th = this.theme;
    if (!th) { this.ask(); return; }
    const k = this.kit = this.engine.kit();
    if (!k) return;
    const { ctx } = k;
    this.now.lean = k.lean;
    this.score = th.swap?.(this.now) ?? '';
    this.song = ctx.createGain();
    this.song.gain.value = th.gain;
    this.gap = ctx.createGain();
    this.tone = k.filt('lowpass', 18000, 0.5);
    this.song.connect(this.gap).connect(this.tone).connect(k.music);
    this.air = ctx.createGain();
    this.haze = k.filt('lowpass', 18000, 0.5);
    this.air.connect(this.haze).connect(k.amb);
    this.stage = ctx.createWaveShaper();
    this.stage.curve = rounding();
    this.stage.connect(k.sfx);
    k.room(th.space, 1);
    if (this.rolls) k.roll();
    this.scenery = th.place(k, this.air);
    this.player = new LayerPlayer({ ctx, bus: this.song, note: k.note, free: k.free, leave: k.forget });
    k.need(th.calm);
    k.need(th.fight);
    k.fetch('rift');
    if (this.rolls) k.fetch('time');
  }

  private ask(): void {
    if (this.asked) return;
    this.asked = true;
    void fetchTheme(this.id).then((t) => { this.theme = t; if (this.here && !this.kit) this.open(); }).catch(() => { this.askT = 3; }).finally(() => { this.asked = false; });
  }

  // --- the music's clock (called by the engine's timer, paused or not) ------------------

  pump(now: number, ahead: number, paused: boolean): boolean {
    const k = this.kit, p = this.player;
    if (!k || !p) return this.here;
    this.sweep(now);
    const c = this.come;
    if (c && this.here) {
      // (the game stands still: so does this, unless it is about to be over)
      if (paused && c.held < 0 && now < c.at + COMES.one - 0.1) { this.hold(0.1); this.playAt = this.stillTo = now + 1e6; }
      else if (!paused && c.held >= 0) this.roll_(0.08);
    }
    if (this.here) {
      if (!k.musicOn()) { if (p.playing) p.stop(0.5); }
      else if (!p.busy && now >= this.playAt - 0.3) this.play(now);
      p.heat(paused ? Math.min(0.1, this.now.danger) : this.now.danger);
    }
    p.pump(now, ahead);
    if (this.here || !p.idle || now < this.airOff || this.leaving.length) return true;
    // gone, and quiet: hand everything back
    if (this.air) k.free(this.air);
    if (this.stage) k.free(this.stage);
    for (const n of [this.air, this.haze, this.stage, this.song, this.gap, this.tone]) n?.disconnect();
    this.player = null; this.kit = null; this.song = null; this.gap = null; this.tone = null; this.air = null; this.haze = null; this.stage = null;
    return false;
  }

  /** Whatever belongs here now. */
  private play(now: number): void {
    const p = this.player!, n = this.now, th = this.theme!, s = this.scene;
    if (s === 'hush') this.scene = 'fight';
    if (s === 'spent' && !th.after) return;
    const boss = th.boss && (s === 'hush' || s === 'fight' || s === 'spent') ? th.boss(n) : null;
    p.start(boss ?? th.road(n), { tonic: HOME, heat: n.danger, phase: boss ? (s === 'spent' ? 4 : th.phase?.(n) ?? Math.max(0, n.act - 1)) : 0, in: Math.max(0.06, this.playAt - now) });
    th.faders(n, (id, v) => p.fade(id, v, 0.05));
  }

  // --- every frame -------------------------------------------------------------------------

  update(dt: number, m: Mood, ear: { x: number; y: number; z: number; yaw: number }): void {
    if (!this.here) return;
    if (!this.kit) { if ((this.askT -= dt) <= 0) this.open(); }
    const n = this.now, e = this.ear, p = this.player, k = this.kit;
    const speed = dt > 0 ? Math.hypot(ear.x - e.x, ear.z - e.z) / dt : 0;
    if (speed < 20) n.energy += (Math.min(1, speed / 6) - n.energy) * Math.min(1, dt * 0.5); // (more is a jump to another place)
    e.x = ear.x; e.y = ear.y; e.z = ear.z; e.yaw = ear.yaw;
    const b = asBoss(m.boss);
    n.up = m.up === -1 ? -1 : 1;
    n.camp = m.camp && !m.foes && !(b && b.phase > 0 && !b.sealed);
    n.colour = clamp01(m.colour ?? 0);
    n.time = Math.max(-1, Math.min(1, m.time ?? 1));
    n.small = clamp01(m.small ?? 0);
    n.inside = clamp01(m.inside ?? 0);
    if (!k || !p) return;
    if (this.theme!.comes && (m.part >= this.theme!.comes.part || n.omen > 0) && (this.lateT -= dt) <= 0) { this.lateT = 5; k.fetch(this.theme!.comes.set); }
    n.tune = m.tune ?? 0;
    this.fight(b, k, p);
    this.swap(k, p);
    this.trouble(dt, m);
    this.voice(dt, b, k);
    this.body(dt, m, k);
    const t = k.ctx.currentTime, still = t < this.stillTo ? 1 : this.scene === 'spent' ? 0.9 : this.scene === 'fight' ? 0.8 : n.omen;
    this.scenery?.tick(dt, n, still, m.water ?? 0);
    this.strays(dt, k);
    if (this.theme!.timed && this.scene !== 'fight' && this.scene !== 'spent') {
      const go = n.camp || Math.abs(n.time) > 0.12 ? (n.time < -0.12 && !n.camp ? -1 : 1) : 0;
      if (go !== p.direction && t > this.turnAt && p.playing) { this.turnAt = t + 0.3; p.go(go); }
    }
    this.faderT -= dt;
    // the moments a listener would notice a quarter of a second late
    const key = n.up + 1 + (n.camp ? 4 : 0) + (n.side + 1) * 8 + n.act * 32 + (n.small > 0.5 ? 512 : 0);
    if (key !== this.wasKey || this.faderT <= 0) {
      this.faderT = 0.25; this.wasKey = key;
      if (p.playing) this.theme!.faders(n, (id, v, secs) => p.fade(id, Math.round(v * 20) / 20, secs));
    }
  }

  /** Another part, another tune: the old one goes in half a second, and the next begins. */
  private swap(k: Kit, p: LayerPlayer): void {
    const th = this.theme!, want = th.swap?.(this.now) ?? '';
    if (want === this.score) return;
    this.score = want;
    k.need(th.calm);
    k.need(th.fight);
    if (!p.playing || this.scene === 'hush' || this.scene === 'spent' || this.scene === 'over') return;
    const t = k.ctx.currentTime, secs = this.scene === 'fight' ? 0.35 : 1.6;
    p.stop(secs);
    this.playAt = Math.max(this.playAt, t + secs + 0.15);
  }

  /** Fights bring the layers in, a few creatures the first, more of them the next,
   *  and the longer one lasts the more. Afterwards they leave one by one. */
  private trouble(dt: number, m: Mood): void {
    const n = this.now;
    if (n.act) { n.danger = n.act === 5 ? 0.6 : 0.6 + 0.4 * (1 - n.health); this.fighting = true; this.calmT = 9; return; }
    if (m.foes > 0) {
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

  // --- the boss ---------------------------------------------------------------------------------

  private fight(b: BossMood | null, k: Kit, p: LayerPlayer): void {
    const n = this.now, t = k.ctx.currentTime, th = this.theme!;
    n.omen = b && b.phase === 0 && !b.sealed && !b.spent ? clamp01(b.door ?? 0) : 0;
    if (b) {
      n.health = clamp01(b.health ?? 1);
      n.stage = b.phase;
      n.side = b.side === -1 ? -1 : 1;
      if (th.foe && t > this.wantT) { this.wantT = t + 5; k.need(th.foe); }
    }
    if (!th.boss) return;
    if (this.come) {
      if (b && !b.sealed && !b.spent && b.phase > 0) n.act = Math.min(3, b.phase);
      if (b && t < this.playAt + 1.5 && !(b.phase > 0 && t > this.playAt)) return;
      this.came(!b);
    }
    if (b?.sealed) { if (this.scene !== 'over') this.won(); return; }
    if (b?.spent) { if (this.scene === 'hush' || this.scene === 'fight') this.spent(k, p); return; }
    if (b && b.phase > 0) {
      if (this.scene === 'hush' && t >= this.playAt && !k.musicOn()) this.scene = 'fight'; // (with the music off the fight goes on all the same)
      const act = n.health < (n.act === 4 ? 0.2 : 0.15) ? 4 : Math.min(3, b.phase);
      if (this.scene === 'none' || this.scene === 'over') {
        // nothing at all, for two seconds
        p.stop(0.07);
        this.scene = 'hush';
        this.playAt = this.stillTo = t + (b.again ? 0.7 : 2);
        n.act = act;
        this.rest(t, this.stillTo - 0.06, 0, 0.05);
      } else if (act !== n.act) { n.act = act; if (this.scene === 'fight' && !th.phase) p.phase(act - 1); }
      return;
    }
    // it has let you go, or got you
    if (this.scene === 'over') { if (!b) this.scene = 'none'; return; }
    if (this.scene === 'none') return;
    this.scene = 'none';
    n.act = 0;
    n.danger = 0;
    p.stop(1.4);
    this.stillTo = 0;
    this.playAt = t + 1.8;
  }

  /** The last blow: one beat of nothing. Then only its breath, or, where the boss
   *  has one more thing to do, what `after` plays. */
  private spent(k: Kit, p: LayerPlayer): void {
    const t = k.ctx.currentTime, one = p.playing ? p.beat : BEAT;
    p.stop(0.03);
    this.scene = 'spent';
    this.now.act = 5;
    this.stillTo = this.playAt = t + Math.max(0.42, one);
    this.voiceT = 0;
    this.rest(t, this.stillTo - 0.03, 0, 0.03);
  }

  /** It is beaten and taken: the tune, whole, and home. */
  won(): void {
    const p = this.player, k = this.kit, n = this.now, th = this.theme;
    this.scene = 'over';
    n.danger = 0;
    n.act = 0;
    this.stillTo = 0;
    this.playAt = 0;
    if (!p || !k || !th || !k.musicOn()) return;
    if (th.boss && (!p.playing || p.id !== th.boss(n).id)) p.start(th.boss(n), { tonic: HOME, heat: 1, in: 0.05 });
    p.end('won');
  }

  /** The bell that turns the world over. The music leaves the next beat empty, the
   *  bell falls on the one after it, and eight beats are counted out. Answers how
   *  many seconds from now the world has to turn. */
  bell(at: SfxAt = {}): number {
    const k = this.kit, p = this.player;
    const t = k?.ctx.currentTime ?? 0, on = !!p?.playing, one = on ? p!.beat : BEAT;
    const from = on ? p!.beatAfter(t + 0.06) : t + 0.06, hit = from + one, turn = hit + 8 * one - t;
    if (!k) return turn;
    this.rest(from, hit, 0, 0.05);
    this.sound('bell', { ...at, in: hit - t });
    for (let i = 1; i < 8; i++) this.sound('count', { vol: 0.7 + i * 0.045, pitch: i, in: hit + i * one - t });
    return turn;
  }

  /** A hole in the music (and the place) from one moment to another. */
  private rest(from: number, to: number, floor = 0, back = 0.08): void {
    const t = this.kit!.ctx.currentTime;
    for (const g of [this.gap!.gain, this.air!.gain]) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      if (from > t + 0.02) g.setValueAtTime(1, from - 0.012);
      g.linearRampToValueAtTime(floor, Math.max(t, from) + 0.012);
      g.setValueAtTime(floor, Math.max(to, t + 0.02));
      g.linearRampToValueAtTime(1, Math.max(to, t + 0.02) + back);
    }
  }

  /** What it is never without: the nearer, the heavier. */
  private voice(dt: number, b: BossMood | null, k: Kit): void {
    if ((this.voiceT -= dt) > 0) return;
    this.voiceT = 0.12;
    const v = this.theme!.voice, n = this.now, t = k.ctx.currentTime;
    const on = v && b && !b.sealed && this.scene !== 'over' && (b.phase > 0 || (b.door ?? 0) > 0.15);
    if (!on) { if (this.hasVoice) { k.bedStop('riftFoe', 0.8); this.hasVoice = false; } return; }
    const e = this.ear;
    let near = 0.3 + 0.35 * (b.door ?? 1), pan = 0;
    if (b.x !== undefined && b.phase > 0) {
      const dx = b.x - e.x, dz = (b.z ?? e.z) - e.z, d = Math.hypot(dx, (b.y ?? e.y) - e.y, dz);
      near = clamp01(1 - (d - 3) / 38);
      pan = ((dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / Math.max(1, d)) * Math.min(1, d / 4) * 0.7 * n.up;
    }
    // spent: its breath, going slowly in and out
    const spent = this.scene === 'spent', breath = spent ? 0.16 + 0.14 * Math.sin(t * 1.7) : 1;
    const level = !k.soundOn() || t < this.stillTo ? 0 : v.level * breath * (0.1 + 0.9 * near * near) * (b.phase ? 1 : b.door ?? 1);
    this.hasVoice = true;
    k.bed('riftFoe', null, level, { pan, lp: spent ? 380 : 260 + 2600 * near * near, tc: t < this.stillTo ? 0.03 : 0.25 }, 1, (into, bed) => v.build(k, into, bed));
  }

  // --- the player's own body ------------------------------------------------------------------------

  /** Badly hurt: everything else goes dull and the heart is heard, faster the worse
   *  it is. Small: the room goes low and far. Both come and go slowly. */
  private body(dt: number, m: Mood, k: Kit): void {
    const n = this.now, t = k.ctx.currentTime, hp = m.hp ?? 1;
    const want = hp > 0 && hp < 0.3 ? 0.35 + 0.65 * (1 - hp / 0.3) : 0;
    this.hurt += (want - this.hurt) * Math.min(1, dt * (want > this.hurt ? 2.2 : 0.45));
    if (this.hurt > 0.12 && hp > 0 && this.scene !== 'over' && k.soundOn() && t >= this.stillTo) {
      const every = 60 / (62 + 58 * this.hurt);
      if ((this.beatT -= dt) <= 0) { this.beatT = every; this.sound('heart', { vol: 1.78 * (0.35 + 0.65 * this.hurt), // (5 dB up: it has to be heard over the fight)
         pitch: Math.min(260, every * 290) }); }
    } else this.beatT = 0;
    // a room the size of a hall
    const th = this.theme!, tiny = n.small > 0.5;
    if (th.spaceSmall && tiny !== this.roomSmall) { this.roomSmall = tiny; k.room(tiny ? th.spaceSmall : th.space, 0.8); }
    if (t < this.fallTo) return;
    let f = 18000;
    if (this.hurt > 0.05) f = 5200 * Math.pow(0.24, this.hurt);
    f = Math.min(f, 18000 * Math.pow(0.1, n.small), 18000 * Math.pow(0.045, n.inside));
    if (Math.abs(f / this.dullAt - 1) > 0.06) {
      this.dullAt = f;
      this.tone!.frequency.setTargetAtTime(f, t, 0.22);
      this.haze!.frequency.setTargetAtTime(Math.max(900, f), t, 0.22);
    }
    // (badly hurt: 4 dB less music. A warning: 2 dB less, for as long as it lasts)
    const g = (1 - 0.38 * n.small) * (1 - 0.3 * n.inside) * (1 - 0.37 * Math.min(1, this.hurt * 1.6)) * (t < this.warnTo ? 0.8 : 1);
    if (Math.abs(g - this.levelAt) > 0.03) { this.levelAt = g; this.song!.gain.setTargetAtTime(th.gain * g, t, 0.2); }
  }

  /** Another echo, for a place with more than one. */
  protected room(space: Theme['space'], secs: number): void { this.kit?.room(space, secs); }

  // --- effects ----------------------------------------------------------------------------------

  sfx(name: RiftSfx, at: SfxAt = {}): void {
    const k = this.kit;
    if (!k) return;
    const t = k.ctx.currentTime;
    if (name === 'retry') this.fall();
    if (name === 'bell') { this.bell(at); return; }
    if (name === 'roar' && this.scene === 'hush' && !this.come) this.playAt = Math.max(this.playAt, t + 1.1); // (its music waits for it to finish)
    // (a blow falls into a tenth of a second of nothing: its warning knows when)
    const lead = (WARN_SECS as Partial<Record<RiftSfx, number>>)[name];
    if (lead || name === 'warn') this.warnTo = Math.max(this.warnTo, t + (at.in ?? 0) + (lead ?? 0.6));
    if (lead) this.rest(t + (at.in ?? 0) + lead - 0.1, t + (at.in ?? 0) + lead, 0.03, 0.4);
    if (name === 'impact' && at.in) this.rest(t + at.in - 0.1, t + at.in, 0.03, 0.4);
    this.sound(name, at);
  }

  /** Time runs back, or stands, or goes on, and the sound with it. False: there is no tape for that. */
  wind(w: Wind, k?: number, clear?: number): boolean { return this.kit?.wind(w, k, clear) ?? false; }
  /** Here time can be turned: the tape runs from now on. */
  roll(): void { this.rolls = true; this.kit?.roll(); this.kit?.fetch('time'); }
  private rolls = false;

  private sound(name: RiftSfx, at: SfxAt): void {
    const k = this.kit, like = LIKE[name], f = this.theme?.fx?.[name] ?? EFFECTS[name] ?? (like && EFFECTS[like[0]]);
    if (!k || !f || !k.soundOn()) return;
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
    // a recording, where there is one
    const c = CLIPS[name];
    if (c && this.clip(k, c, vol, pan, lp, at, OVER.has(name))) { if (!c.under) return; vol *= c.under; }
    else if (like) vol *= like[1];
    if (vol <= 0.02) return;
    const e = k.open('sfx', f.gain * vol, { pan, lp: lp < 15000 ? lp : undefined, to: OVER.has(name) ? k.over : this.stage!, at: at.in ? k.ctx.currentTime + Math.max(0.005, at.in) : undefined });
    if (!e) return;
    f.build({ k, e, out: this.stage!, vol: Math.min(1, vol), pan, lp, step: Math.max(0, Math.round(at.pitch ?? 0)), key: this.key, turn: (n) => k.turn(`rift:${name}`, n) });
    k.seal(e);
  }

  private turns = new Map<Clip, number>();
  /** Play a recording. False while it hasn't come. */
  private clip(k: Kit, c: Clip, vol: number, pan: number, lp: number, at: SfxAt, over = false): boolean {
    const i = ((this.turns.get(c) ?? Math.floor(Math.random() * c.files.length)) + 1 + (c.files.length > 2 && Math.random() < 0.4 ? 1 : 0)) % c.files.length, file = c.files[i];
    const set = c.set ?? 'rift';
    if (!k.has(file, set)) return false;
    this.turns.set(c, i);
    const r = (n = 0): number => (Math.random() * 2 - 1) * n;
    k.strike(file, set, k.ctx.currentTime + Math.max(0.005, at.in ?? 0), gainOf(c.db + (c.each?.[i] ?? 0) + r(c.jitter)) * vol, over ? k.over : k.sfx, { pan, lp: Math.min(16000, lp), rate: Math.pow(2, (r(c.tune)) / 12) });
    if (c.duck) k.duck(c.duck[0] * vol, c.duck[1], 0.8);
    return true;
  }

  /** What is heard far off now and then, one at a time, and nothing new while a boss is there. */
  private strayT = 0;
  private due = new Map<string, number>();
  private last = new Map<string, string>();
  private strays(dt: number, k: Kit): void {
    const l = STRAYS[this.id];
    if (!l) return;
    this.strayT = Math.max(0, this.strayT - dt);
    const quiet = this.scene === 'none' || this.scene === 'over';
    for (const s of l) {
      const t = (this.due.get(s.id) ?? s.every[0] * (0.4 + Math.random())) - dt;
      if (t > 0 || !quiet || this.strayT > 0 || !k.soundOn()) { this.due.set(s.id, Math.max(0, t)); continue; }
      this.due.set(s.id, s.every[0] + Math.random() * (s.every[1] - s.every[0]));
      const can = s.files.filter((f) => k.has(f.file, 'rift') && (s.id !== 'chain' || f.file !== this.last.get(s.id)));
      if (!can.length) continue;
      const f = can[Math.floor(Math.random() * can.length)], r = (n: number): number => (Math.random() * 2 - 1) * n;
      this.last.set(s.id, f.file); this.strayT = APART;
      k.strike(f.file, 'rift', k.ctx.currentTime + 0.01, gainOf(f.db + r(s.jitter)), this.air!, { pan: r(s.pan), lp: 12000, rate: Math.pow(2, r(s.tune) / 12) });
    }
  }

  /** Down: the music goes dull and small, and begins again from its quietest. */
  private fall(): void {
    const k = this.kit!, g = this.song!.gain, f = this.tone!.frequency, t = k.ctx.currentTime;
    this.now.danger = 0;
    this.fighting = false;
    this.calmT = 9;
    this.fightT = 0;
    this.hurt = 0;
    this.fallTo = t + 3.4;
    this.dullAt = 18000;
    this.levelAt = 1;
    for (const p of [g, f]) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
    f.exponentialRampToValueAtTime(420, t + 0.45);
    f.setValueAtTime(420, t + 0.9);
    f.exponentialRampToValueAtTime(18000, t + 3.4);
    const full = this.theme!.gain;
    g.linearRampToValueAtTime(full * 0.45, t + 0.45);
    g.setValueAtTime(full * 0.45, t + 0.9);
    g.linearRampToValueAtTime(full, t + 3);
  }
}
