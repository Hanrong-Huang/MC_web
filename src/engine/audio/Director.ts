// The music director: which piece plays, when, how full, and how one gives way
// to the next. It follows the place, the hour, the weather and the danger, all
// smoothed by Scenes.ts so nothing flaps at a border.
//
// Moving on. A piece is never cut and the next never just starts: the old one
// drops its tune at a bar line and thins out to its bed; a neutral pad, on notes
// the two pieces share, holds the middle; the new piece is put in the closest
// key and enters on the beat. After a natural ending there is silence, and the
// place is heard on its own for a while.
//
// Danger. The piece steps aside (its clock runs on) and the chase score takes
// the same scale; when it is over the piece comes back in at a bar line.

import { compose, fragment, stinger, suits, TITLE_SEED } from '../AudioMusic';
import type { ComposeOpts, Composition, DayPart, Inst, Layer, MNote, MusicBiomeKey, MusicEnv, StingerKind } from '../AudioMusic';
import type { Scape } from '../AudioScape';
import type { SampledInst } from '../AudioSamples';
import { CHASE } from './chase';
import type { Desk } from './Desk';
import type { SfxName } from './Foley';
import type { Guest } from './Guest';
import { Habitat } from './Habitat';
import { NONE } from './Instruments';
import { LayerPlayer } from './Layers';
import { SceneKeeper, common } from './Scenes';
import type { Ground, Scene } from './Scenes';
import { clamp, rand } from './Synth';

/** A piece on the desk: its notes, its clock, and a fader per layer. */
export interface Piece {
  id: string; name: string; gain: number; notes: MNote[]; i: number; t0: number; end: number;
  out: GainNode; layers: GainNode[]; levels: number[]; extra: AudioNode[];
  env: Ground | 'menu'; place?: string; tonic: number; minor: boolean; coll: number; bar: number; bars: Composition['bars'];
  sampled: ReadonlySet<Inst>; uses: ReadonlySet<Inst>; fading: boolean; hushed: boolean;
}

/** Biomes with a sound of their own: these win over "coast" and "peak". */
const DISTINCT = new Set(['cherry_grove', 'bamboo_grove', 'karst', 'lotus_marsh', 'mushroom_island', 'coral_reef', 'kelp_forest', 'autumn_forest',
  'hot_springs', 'jungle', 'swamp', 'ice_spikes', 'volcano']);
const GREETING: Record<string, StingerKind> = {
  cherry_grove: 'eastern', bamboo_grove: 'eastern', karst: 'eastern', lotus_marsh: 'eastern',
  snow: 'frost', ice_spikes: 'frost', snowy_taiga: 'frost', ocean: 'sea', deep_ocean: 'sea', coral_reef: 'sea', kelp_forest: 'sea',
};
const DARK = new Set<StingerKind>(['nightfall', 'cave', 'death', 'nether']);
/** what the neutral pad between two pieces is played on */
const BRIDGE: Record<Ground, Inst[]> = { surface: ['pad', 'strings'], cave: ['choir', 'pad'], nether: ['choir', 'air'], underwater: ['glass', 'choir'] };
/** the instruments a session opens with: the title theme's, then the ones most pieces share */
export const FIRST: readonly SampledInst[] = ['piano', 'pad', 'basses', 'strings'];

export abstract class Director extends Habitat {
  protected desk: Desk | null = null;
  protected musicMode: 'menu' | 'game' = 'game';
  protected piece: Piece | null = null;
  protected old: Piece[] = [];         // pieces (and bridges) fading out
  protected nextPieceAt = 6;
  private next: { c: Composition; near?: number; scene: string } | null = null; // chosen ahead, its instruments loading
  private menuCount = 0;
  private recent: string[] = [];      // pieces heard lately, newest first
  protected time: number | undefined;   // world clock 0..1 (0 = sunrise), when the caller gives it
  protected scape: Scape | null = null;
  protected biome: MusicBiomeKey | undefined;
  protected envAt = -99;         // ctx time of the last ambientTick (game is live)
  private fragT = 40;          // seconds until a short musical fragment between pieces
  protected underwater = false;
  private scenes: SceneKeeper | null = null;
  protected musicCtx: Ground = 'surface';
  private lastColl = 0;               // the scale last heard, for cues in between
  private tidyAt = 0;
  private dayPart: 'day' | 'night' | '' = '';
  private nightSince = -1;            // ctx time the current night began under the open sky (-1 = it isn't night)
  private surfaceSince = 0;
  private greetWant = '';
  private greetSince = 0;
  private greeted = new Set<string>();
  protected threat = 0;          // smoothed chase intensity
  private threatSince = -1;
  private calmSince = -1;
  private chase: LayerPlayer | null = null;
  private battle_: LayerPlayer | null = null;
  protected energy = 0.35;            // how much is going on, 0..1: fills a piece out or thins it
  protected paused = false;
  protected guest: Guest | null = null; // a place with sound of its own (Guest.ts)
  protected parting: Guest[] = [];      // left, still ringing out

  protected duck(depth: number, hold: number, release = 1.8): void { this.desk?.duck(depth, hold, release); }
  protected abstract musicAllowed(): boolean;
  protected abstract raining(): 'off' | 'rain' | 'thunder';

  // ---- what is it about ----------------------------------------------------------

  /** The hour in words. Without a clock (older callers) day and night only. */
  protected dayPartNow(): DayPart {
    const t = this.time;
    if (t === undefined) return this.env === 'night' ? 'night' : 'day';
    return t < 0.055 || t > 0.955 ? 'dawn' : t < 0.43 ? 'day' : t < 0.535 ? 'dusk' : 'night';
  }

  /** The place flavour as read right now: a village, a peak or the coast beat an
   *  ordinary biome, but never one with a sound of its own (a karst river is not
   *  "the beach"). In the Nether, its region. */
  private placeNow(ground: Ground): string {
    const s = this.scape;
    if (s && ground === 'surface') {
      if (s.villagers >= 3) return 'village';
      if (s.label && DISTINCT.has(s.label)) return s.label;
      if (s.y > 112 && s.sky > 0.9) return 'peak';
      if (s.ocean) return s.label.includes('ocean') ? s.label : s.leaves < 0.1 && s.y > 64 ? 'beach' : 'ocean';
      return s.label || this.biome || '';
    }
    if (ground === 'cave') return s && s.crystal > 0.15 ? 'crystal' : s && s.y < 26 ? 'deep' : 'cave';
    return this.biome ?? '';
  }

  private read(): Scene {
    const ground: Ground = this.env === 'nether' ? 'nether' : this.underwater ? 'underwater' : this.env === 'cave' ? 'cave' : 'surface';
    const r = this.raining();
    return { ground, place: this.placeNow(ground), part: ground === 'surface' ? this.dayPartNow() : 'day', sky: ground !== 'surface' || r === 'off' ? 'dry' : r === 'thunder' ? 'storm' : 'rain' };
  }
  /** The settled scene the music answers to. */
  protected get scene(): Scene { return this.scenes?.scene ?? this.read(); }

  protected musicEnv(): MusicEnv {
    if (this.musicMode === 'menu') return 'menu';
    const g = this.scene.ground;
    if (g !== 'surface') return g;
    if (this.scene.part === 'night') return 'night';
    return this.scape?.creative && this.scene.part === 'day' ? 'creative' : 'day';
  }
  protected musicBiome(): string | undefined {
    const s = this.scene;
    return s.ground === 'surface' || s.ground === 'nether' ? s.place || undefined : this.biome;
  }
  private moodOpts(): ComposeOpts {
    const sc = this.scene;
    return {
      rain: sc.sky !== 'dry', storm: sc.sky === 'storm', part: sc.part,
      depth: sc.place === 'deep' ? 0.85 : 0.25, crystal: sc.place === 'crystal',
    };
  }
  private fits(p: Piece): boolean { return suits(p.id, this.musicEnv(), this.musicBiome(), this.moodOpts()); }

  // ---- the title and the world ------------------------------------------------------

  /** Title-screen music on/off. The game switches it off when a world starts;
   *  in-game pieces then follow ambientTick's environment. */
  protected switchMenu(on: boolean): boolean {
    const want = on ? 'menu' : 'game';
    if (this.musicMode === want) return false;
    this.musicMode = want;
    this.fadePiece(on ? 1.5 : 4);
    this.chase?.stop(1);
    this.battle_?.stop(1);
    this.next = null;
    this.scenes = null;
    this.menuCount = 0;
    this.envAt = -99;
    this.threat = 0;
    if (this.ctx) this.nextPieceAt = this.ctx.currentTime + (on ? 1.2 : rand(9, 18));
    if (on) { this.scape = null; this.dayPart = ''; this.musicCtx = 'surface'; } else this.fragT = rand(50, 90);
    return true;
  }

  /** A guest is moving in: everything here fades and stays quiet. Or it has
   *  moved out: read the scene afresh and start again after a breath. */
  protected stepAside(on: boolean, fade: number): void {
    const ctx = this.ctx;
    this.next = null;
    this.threat = 0;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!on) {
      this.scenes = null;
      if (this.musicMode === 'game') this.nextPieceAt = now + rand(5, 9);
      return;
    }
    this.fadePiece(fade);
    for (const q of this.old) {
      q.out.gain.cancelScheduledValues(now);
      q.out.gain.setValueAtTime(q.out.gain.value, now);
      q.out.gain.linearRampToValueAtTime(0, now + fade);
      q.end = Math.min(q.end, now + fade + 0.15);
    }
    this.chase?.stop(fade);
    this.battle_?.stop(fade);
  }

  /** What the harp, the horns and the rest need to be sampled when they're wanted. */
  protected want(insts: Iterable<Inst>): void { void this.samples?.need(insts); }

  // ---- scheduling ---------------------------------------------------------------------

  /** Instantiate a piece's notes up to `horizon`. */
  private schedule(p: Piece, now: number, horizon: number): void {
    while (p.i < p.notes.length && p.t0 + p.notes[p.i].t < horizon) {
      const n = p.notes[p.i++];
      const at = p.t0 + n.t;
      if (at < now - 0.08 || p.hushed) continue; // a sleeping tab, or danger: drop, don't pile up
      this.note(n, Math.max(at, now + 0.01), p.layers[n.l ?? 0], p.sampled);
    }
  }

  private dispose(p: Piece): void {
    for (const g of p.layers) { this.free(g); g.disconnect(); }
    for (const n of p.extra) n.disconnect();
    p.out.disconnect();
  }
  /** Silence and release whatever still sounds into a node that is going away. */
  private free(to: AudioNode): void { this.release(to); this.samples?.drop(to); }

  /** Schedule music up to `now + ahead`. Public for offline-render harnesses. */
  pumpMusic(now: number, ahead: number): void {
    // pieces fading under a crossfade keep playing (quieter and quieter) until done
    if (this.old.length) {
      this.old = this.old.filter((q) => {
        if (now > q.end) { this.dispose(q); return false; }
        this.schedule(q, now, Math.min(now + ahead, q.end - 0.2));
        return true;
      });
    }
    this.battle_?.pump(now, ahead);
    this.pumpChase(now, ahead);
    const p = this.piece;
    if (now > this.tidyAt) { this.tidyAt = now + 10; this.samples?.tidy(this.guest?.uses ?? p?.uses ?? NONE); }
    if (this.parting.length) this.parting = this.parting.filter((g) => g.pump(now, ahead, this.paused));
    if (this.guest) { this.guest.pump(now, ahead, this.paused); return; }
    if (p) {
      this.schedule(p, now, now + ahead);
      if (now > p.end) {
        this.dispose(p);
        this.piece = null;
        // a natural ending earns a silence
        this.nextPieceAt = now + (this.musicMode === 'menu' ? rand(5, 10) : this.scape?.creative ? rand(30, 70) : rand(50, 110));
      }
      return;
    }
    if (!this.musicAllowed() || this.inDanger()) return;
    const live = this.musicMode === 'menu' || now - this.envAt < 4;
    if (!live || now < this.nextPieceAt - 7) return;
    this.choose();
    // give the instruments a few seconds to arrive (the synth voices take over if they don't)
    if (now >= this.nextPieceAt && (now > this.nextPieceAt + 5 || this.samples?.settled(this.next!.c.notes.map((n) => n.i)) !== false)) this.startPiece(now);
  }

  private sceneKey(): string { const s = this.scene; return `${this.musicMode}|${s.ground}|${s.place}|${s.part}|${s.sky}`; }

  /** Pick the next piece and send for its instruments. */
  private choose(near = this.next?.near, arriving = false): Composition {
    const key = this.sceneKey();
    if (this.next && this.next.scene === key && this.next.near === near) return this.next.c;
    const menu = this.musicMode === 'menu';
    const seed = menu && this.menuCount === 0 ? TITLE_SEED : (Math.random() * 2 ** 31) | 0;
    const c = compose(this.musicEnv(), menu ? undefined : this.musicBiome(), seed, { ...this.moodOpts(), recent: this.recent, near, arriving });
    this.next = { c, near, scene: key };
    this.want(new Set(c.notes.map((n) => n.i)));
    return c;
  }

  /** Begin the chosen piece (or one from a given seed, for harnesses). */
  startPiece(now: number, seed?: number): string {
    if (!this.ctx || !this.musicBus) return '';
    const c = seed === undefined ? this.choose() : compose(this.musicEnv(), this.musicMode === 'menu' ? undefined : this.musicBiome(), seed, { ...this.moodOpts(), recent: this.recent });
    this.menuCount++;
    const handover = this.next?.near !== undefined;
    this.next = null;
    return this.startComposed(c, now, handover);
  }

  private stage(c: Composition, at: number, gain = c.gain): Piece {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = gain;
    const extra: AudioNode[] = [];
    if (this.musicMode === 'menu') {
      // title screen warmth: a little low-mid body
      const body = ctx.createBiquadFilter();
      body.type = 'lowshelf'; body.frequency.value = 240; body.gain.value = 1.5;
      out.connect(body).connect(this.musicBus!);
      extra.push(body);
    } else out.connect(this.musicBus!);
    const levels = this.levels();
    const layers = levels.map((v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; });
    return {
      id: c.id, name: c.name, gain, notes: c.notes, i: 0, t0: at, end: at + c.len + 9, out, layers, levels, extra,
      env: this.musicMode === 'menu' ? 'menu' : this.musicCtx, place: this.musicMode === 'menu' ? undefined : this.musicBiome(),
      tonic: c.tonic, minor: c.minor, coll: c.coll, bar: c.bar, bars: c.bars, sampled: this.samples?.ready() ?? NONE, uses: new Set(c.notes.map((n) => n.i)), fading: false, hushed: false,
    };
  }

  /** Put a composed piece on the desk and let the scheduler play it. */
  startComposed(c: Composition, now: number, handover = false): string {
    if (!this.ctx || !this.musicBus) return '';
    this.recent = [c.id, ...this.recent.filter((x) => x !== c.id)].slice(0, 3);
    this.desk?.echo.delayTime.setTargetAtTime(clamp(c.beat * 0.75, 0.25, 1.2), now, 0.3);
    this.piece = this.stage(c, now + 0.2);
    const p = this.piece, skip = handover ? c.enter ?? 0 : 0;
    if (skip) { // straight to the tune: the bridge was its introduction
      p.t0 -= skip;
      p.end -= skip;
      while (p.i < p.notes.length && p.notes[p.i].t < skip - 0.05) p.i++;
    }
    this.lastColl = c.coll;
    return c.name;
  }

  // ---- how full ------------------------------------------------------------------------

  /** Layer faders for the moment: standing still the piece is its tune over a
   *  bed; on the move the broken chords and the colours come up. */
  private levels(): number[] {
    if (this.musicMode === 'menu') return [1, 1, 1, 1];
    const e = this.energy;
    return [1, 0.62 + 0.42 * e, 0.94 + 0.08 * e, e < 0.2 ? 0.5 : 0.7 + 0.4 * e];
  }

  /** `speed` in blocks a second: feeds the energy the layers follow. */
  protected exertion(speed: number, dt: number): void {
    const to = clamp(speed / 7, 0, 1);
    this.energy += (to - this.energy) * clamp(dt * (to > this.energy ? 0.09 : 0.03), 0, 1);
    const p = this.piece;
    if (!p || p.fading || p.hushed || !this.ctx) return;
    this.levels().forEach((v, i) => {
      if (Math.abs(v - p.levels[i]) < 0.04) return;
      p.levels[i] = v;
      p.layers[i].gain.setTargetAtTime(v, this.ctx!.currentTime, 2.5);
    });
  }

  // ---- moving on -------------------------------------------------------------------------

  /** The next bar line of a piece after `from`, if one comes before `to`. */
  private barAfter(p: Piece, from: number, to: number): number {
    for (const b of p.bars) { const t = p.t0 + b.t; if (t >= from) return t <= to ? t : from; }
    return from;
  }

  /** Let a piece go from `at`: the tune first, then the motion, the bed last. */
  private letGo(p: Piece, at: number, secs: number): void {
    const now = this.ctx!.currentTime;
    p.fading = true;
    const fall = (g: AudioParam, a: number, d: number): void => {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      const v = g.value, s = Math.max(now, a);
      g.setValueAtTime(v, s);
      g.linearRampToValueAtTime(v * 0.68, s + d * 0.5); // (two slopes: close to equal power)
      g.linearRampToValueAtTime(0, s + d);
    };
    fall(p.layers[0].gain, at, secs);
    fall(p.layers[1].gain, at, secs * 0.62);
    fall(p.layers[2].gain, at, Math.min(1.8, secs * 0.4));
    fall(p.layers[3].gain, at, secs * 0.5);
    p.end = at + secs + 0.15;
    // the lines end where the bar does: nothing new is struck in the tune
    p.notes = p.notes.filter((n, i) => i < p.i || n.l !== 2 || p.t0 + n.t < at - 0.05);
    this.old.push(p);
    if (this.piece === p) this.piece = null;
  }

  /** Fade the current piece out over `sec`, now. */
  protected fadePiece(sec: number): void {
    const p = this.piece;
    if (p && this.ctx) this.letGo(p, this.ctx.currentTime, sec);
  }

  /** Hand over to a piece for the scene as it is now. */
  private moveOn(quick = false): void {
    const ctx = this.ctx, p = this.piece;
    if (!ctx || !this.musicBus) return;
    const now = ctx.currentTime;
    if (!p) { this.next = null; return; }
    const at = this.barAfter(p, now + 0.35, now + (quick ? 2.2 : 4.5));
    const secs = clamp(p.bar * (quick ? 1.6 : 2.3), quick ? 3.6 : 5, 9);
    this.letGo(p, at, secs);
    if (!this.musicAllowed() || this.inDanger()) return;
    const c = this.choose(p.coll, true);
    const enter = at + clamp(secs * 0.62, 2.6, 5.5);
    this.nextPieceAt = enter;
    // the bridge: an open chord both pieces know, swelling as the one leaves and gone as the other settles
    const pcs = common(p.coll, c.coll, c.tonic);
    const g = this.scene.ground;
    const [i, j] = BRIDGE[g];
    const len = enter - at + Math.min(7, c.bar * 1.75);
    const near = (pc: number, to: number): number => to + ((((pc - to) % 12) + 17) % 12) - 5;
    const notes: MNote[] = [
      { t: 0, i, m: near(pcs[0], 50), v: 0.36, d: len, p: -0.2 },
      { t: 0.3, i, m: near(pcs[1], 57), v: 0.33, d: len, p: 0.2 },
      { t: 0.8, i: j, m: near(pcs[2], 64), v: j === 'strings' ? 0.24 : 0.24, d: len - 0.6, p: 0 },
      { t: 0.5, i: 'bass', m: near(pcs[0], 41), v: 0.2, d: len - 0.4, p: 0 },
    ];
    this.want([i, j, 'bass']);
    const bridge = this.stage({ id: 'bridge', name: 'bridge', notes, len, beat: 1, bar: c.bar, tonic: c.tonic, minor: c.minor, coll: c.coll, gain: 1.5, bars: [] }, at);
    bridge.fading = true;
    bridge.end = at + len + 4;
    this.old.push(bridge);
  }

  /** Follow the scene (called every frame; cheap unless something changed). */
  private follow(now: number): void {
    const read = this.read();
    this.scenes ??= new SceneKeeper(read, now);
    const from = this.scenes.scene.ground;
    const moved = this.scenes.update(now, read);
    const sc = this.scenes.scene;
    this.musicCtx = sc.ground;
    if (moved?.includes('ground')) {
      const to = sc.ground;
      if (this.piece && this.piece.env !== to) this.moveOn(to === 'nether' || to === 'underwater' || from === 'underwater');
      else if (!this.piece && this.nextPieceAt - now > 25) this.nextPieceAt = now + rand(6, 16); // somewhere new: don't keep it waiting
      if (to === 'cave' && from === 'surface' && now - this.surfaceSince > 30) { this.playStinger('cave', 180); this.want(CHASE.needs); }
      if (to === 'nether') { this.playStinger('nether', 120); this.want(CHASE.needs); }
      if (to === 'surface') this.surfaceSince = now;
      return;
    }
    // a piece that belongs to what you left bows out once it has had its say
    const p = this.piece;
    if (!p || p.fading || p.hushed || p.env === 'menu' || read.ground !== sc.ground) return;
    if (moved?.includes('sky') && sc.sky === 'storm' && !this.fits(p)) { this.moveOn(); return; }
    if (now - p.t0 < 35 || p.t0 + p.bars[p.bars.length - 1].t - now < 26) return;
    if (this.fits(p)) return;
    // (an hour later the same day piece may still see itself out; another country or region may not)
    if (sc.ground === 'surface' && sc.place === p.place && sc.sky !== 'storm' && now - p.t0 < 80) return;
    this.moveOn();
  }

  // ---- cues ----------------------------------------------------------------------------------

  /** The first time a new kind of country is entered, a few notes greet it. */
  protected greetPlace(now: number, label: string): void {
    if (label !== this.greetWant) { this.greetWant = label; this.greetSince = now; return; }
    if (now - this.greetSince < 5 || this.greeted.has(label)) return;
    const first = this.greeted.size === 0; // where the world opened: nothing to announce
    this.greeted.add(label);
    if (first || label === 'river' || label === 'plains') return;
    this.playStinger(GREETING[label] ?? 'discover', 100);
  }

  /** A short situational cue: arriving in a village, topping a peak, dawn…
   *  Sits in the scale of whatever is playing and ducks it while it sounds. */
  playStinger(kind: StingerKind, gap = 240): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.musicAllowed() || this.guest) return false;
    const now = ctx.currentTime;
    const urgent = kind === 'death' || kind === 'survived';
    if (this.inDanger() && !urgent) return false;
    if (now - (this.lastAt.get('sting:' + kind) ?? -1e9) < gap || (!urgent && now - (this.lastAt.get('sting') ?? -1e9) < 40)) return false;
    this.lastAt.set('sting:' + kind, now);
    this.lastAt.set('sting', now);
    const p = this.piece;
    // on the piece's own seven notes: its major key, or for a dark cue the minor one beside it
    const key = this.old.length || p ? 48 + ((this.lastColl + (DARK.has(kind) ? 9 : 0)) % 12) : undefined;
    const c = stinger(kind, (Math.random() * 2 ** 31) | 0, key);
    this.want(new Set(c.notes.map((n) => n.i)));
    const t0 = now + 0.15;
    const sampled = this.samples?.ready() ?? NONE;
    for (const n of c.notes) this.note(n, t0 + n.t, this.musicBus, sampled);
    if (p && !p.fading) {
      const g = p.out.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0.35 * p.gain, now + 0.8);
      g.setValueAtTime(0.35 * p.gain, t0 + c.len * 0.7);
      g.linearRampToValueAtTime(p.gain, t0 + c.len + 2.5);
    } else if (!p && this.nextPieceAt < t0 + c.len + 4 && !this.old.length) this.nextPieceAt = t0 + c.len + rand(4, 10);
    return true;
  }

  private playFragment(env: MusicEnv): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const c = fragment(env, (Math.random() * 2 ** 31) | 0, this.musicBiome());
    const t0 = ctx.currentTime + 0.1;
    this.want(new Set(c.notes.map((n) => n.i)));
    const sampled = this.samples?.ready() ?? NONE;
    for (const n of c.notes) this.note(n, t0 + n.t, this.musicBus, sampled);
  }

  /** Two effects also touch the music: dying silences it for a slow falling
   *  figure, and an advancement is sung in the key of whatever is playing. */
  override play(name: SfxName, vol = 1): void {
    super.play(name, vol);
    if (name === 'death') {
      this.chase?.stop(1.2);
      this.fadePiece(1.6);
      if (this.ctx) this.nextPieceAt = this.ctx.currentTime + rand(25, 45);
      this.playStinger('death', 6);
    }
  }
  protected override songKey(): number { return this.guest?.key ?? this.piece?.tonic ?? 53; }

  // ---- danger ------------------------------------------------------------------------------------

  private layered(): LayerPlayer | null {
    if (!this.ctx || !this.musicBus) return null;
    return new LayerPlayer({ ctx: this.ctx, bus: this.musicBus, note: (n, at, to) => this.note(n, at, to, this.samples?.ready() ?? NONE), free: (to) => this.free(to), leave: (to) => this.samples?.forget(to) });
  }
  private inDanger(): boolean { return !!this.chase?.playing || !!this.battle_?.playing; }

  /** The player for scored fights (see Layers.ts). Nothing in the game uses it
   *  yet; while one plays, pieces and the chase music stay out of its way. Load
   *  its instruments ahead with `await battle.ready(score)`. */
  get battle(): (LayerPlayer & { ready(s: { needs: readonly Inst[] }): Promise<void> }) | null {
    this.battle_ ??= this.layered();
    if (!this.battle_) return null;
    return Object.assign(this.battle_, { ready: async (s: { needs: readonly Inst[] }) => { await this.samples?.need(s.needs); } });
  }

  /** The piece steps aside, its clock running on; and comes back on a bar line. */
  private hushPiece(on: boolean): void {
    const p = this.piece, now = this.ctx!.currentTime;
    if (!p || p.fading || p.hushed === on) return;
    p.hushed = on;
    if (on) { p.layers.forEach((g, i) => { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, i ? 0.3 : 0.8); }); return; }
    const at = this.barAfter(p, now + 1.5, now + 6);
    const lv = this.levels();
    p.levels = lv;
    p.layers.forEach((g, i) => { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(0, now); g.gain.setTargetAtTime(lv[i], at + (i === 2 ? p.bar : 0), i ? 1.6 : 2.2); });
    // (notes struck before the bar line stay unheard: the clock skips them)
    while (p.i < p.notes.length && p.t0 + p.notes[p.i].t < at - 0.1) p.i++;
  }

  /** Follow the hunters: `threat` 0..1 is how many are how close. */
  private pumpChase(now: number, ahead: number): void {
    const fight = !!this.battle_?.playing;
    const on = !fight && this.musicMode === 'game' && this.musicAllowed();
    if (this.threat > 0.1 && on) { if (this.threatSince < 0) this.threatSince = now; this.calmSince = -1; } else if (this.threat < 0.05 || !on) { this.threatSince = -1; if (this.calmSince < 0) this.calmSince = now; }
    const c = this.chase;
    if (this.threatSince >= 0 && now - this.threatSince > 0.4 && !c?.playing) {
      this.chase ??= this.layered();
      if (this.chase) {
        this.want(CHASE.needs);
        // the dark mode on the same seven notes as the piece that was playing
        this.chase.start(CHASE, { tonic: 45 + ((this.lastColl + 4 + 3) % 12), heat: this.threat });
        this.chase.cue('start', 'now');
        this.next = null;
      }
    }
    if (this.chase?.playing) {
      this.chase.heat(this.paused ? 0.02 : this.threat);
      if (fight || !on) this.chase.stop(1);
      else if (this.calmSince >= 0 && now - this.calmSince > 3) {
        this.chase.end('calm');
        if (!this.piece) this.nextPieceAt = now + rand(20, 45);
      }
    }
    this.chase?.pump(now, ahead);
    if (this.piece) this.hushPiece(fight || !!this.chase?.playing);
  }

  // ---- every frame -----------------------------------------------------------------------------------

  /** The music's share of ambientTick. */
  protected directMusic(dt: number, now: number): void {
    if (this.guest) return;
    this.follow(now);
    const sc = this.scene;
    // dawn and dusk on the surface
    if ((this.env === 'day' || this.env === 'night') && sc.ground === 'surface') {
      if (this.dayPart && this.env !== this.dayPart) {
        const lasted = this.nightSince >= 0 ? now - this.nightSince : 0;
        this.playStinger(this.env === 'night' ? 'nightfall' : lasted > 150 && this.scape && !this.scape.creative ? 'survived' : 'sunrise', 300);
        if (this.env === 'night' && this.scape && !this.scape.creative) this.want(CHASE.needs);
      }
      if (this.env === 'night') { if (this.nightSince < 0) this.nightSince = now; } else this.nightSince = -1;
      this.dayPart = this.env;
    }
    // a short musical fragment now and then in the long gaps between pieces
    this.fragT -= dt;
    if (this.fragT <= 0) {
      this.fragT = rand(45, 100);
      if (!this.piece && !this.old.length && !this.inDanger() && this.musicAllowed() && this.nextPieceAt - now > 20) this.playFragment(this.musicEnv());
    }
  }

  /** The chase follows the probe: quick to rise, slow to settle. */
  protected feelThreat(to: number): void {
    this.threat += (to - this.threat) * (to > this.threat ? 0.4 : 0.09);
    if (this.threat < 0.01) this.threat = 0;
  }
}
export type { Layer };
