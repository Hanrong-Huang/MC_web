// One visit to a rift: what every rift has in common. The level (one folder per
// rift) says what is where and what happens; here are the camps, falling and
// trying again, the ability, fighting, hints, air and sound.

import { Color } from 'three';
import type * as THREE from 'three';
import type { AudioEngine } from '../../engine/Audio';
import type { Player } from '../../engine/Player';
import type { Renderer } from '../../engine/Renderer';
import type { World } from '../../engine/World';
import { def } from '../../engine/Blocks';
import { isOrb } from '../../engine/pets/items';
import { reducedMotion } from '../../engine/ease';
import { m, type Msg } from '../../i18n';
import { RiftAudio, type BossMood, type RiftSfx, type SfxAt } from '../audio';
import { deepOf, homeOf, riftMap, type RiftMap, type Spot } from '../build';
import { DEEP_NAMES, RIFT_NAMES, RIFT_PETS, type RiftId } from '../ids';
import type { PlayerRules } from '../gravity';
import type { Hard, Rifts, RiftHost, RiftSave } from '../Rifts';
import { Crew } from '../folk/Crew';
import { Camps } from '../home/Camps';
import { Home } from '../home/Home';
import { Life } from '../home/Life';
import { Paw } from '../home/Paw';
import { Actor, Actors } from './Actors';
import { Bars } from './Bars';
import { Blows } from './Blows';
import { Combat } from './Combat';
import { Scene, type Stage } from './Scene';
import { Body } from './Body';
import { Seal } from './Boss';
import { Great } from './Great';
import { Flip } from './Flip';
import { showResults, type Result } from './Results';
import type { Air, Level } from './Level';
import { RiftUI } from './UI';
import { View } from './View';
import type { Party } from '../together/Party';

type Make = (run: Run) => Level;
/** seen from the side, a jump still counts this long after the edge */
const LATE = 0.13;
/** blows that come flying (Rattan.ts) */
const SHOT = new Set(['arrow', 'lamp', 'imp']);
const LEVELS: Partial<Record<RiftId, () => Promise<Make>>> = {
  city: async () => { const { City } = await import('../city/level'); return (run) => new City(run); },
  giant: async () => { const { Giant } = await import('../giant/level'); return (run) => new Giant(run); },
  clock: async () => { const { Clock } = await import('../clock/level'); return (run) => new Clock(run); },
  ink: async () => { const { Ink } = await import('../ink/level'); return (run) => new Ink(run); },
  patch: async () => { const { Patch } = await import('../patch/level'); return (run) => new Patch(run); },
};
/** the other side of each (build.ts, DEEPS) */
const DEEPS: Partial<Record<RiftId, () => Promise<Make>>> = {
  ink: async () => { const { Back } = await import('../ink/back/level'); return (run) => new Back(run); },
  city: async () => { const { Under } = await import('../city/under/level'); return (run) => new Under(run); },
  giant: async () => { const { Night } = await import('../giant/night/level'); return (run) => new Night(run); },
  clock: async () => { const { Hour } = await import('../clock/hour/level'); return (run) => new Hour(run); },
};
export const level = (id: RiftId, deep = false): Promise<Make> => (deep ? DEEPS : LEVELS)[id]?.() ?? Promise.reject(new Error(`No rift "${id}"`));

/** a first run, the place once it is your own, another go at a beaten rift, or its other side */
export type Mode = 'run' | 'home' | 'again' | 'deep';
export { RiftAudio };
export class Run implements PlayerRules {
  readonly host: RiftHost;
  readonly world: World;
  readonly player: Player;
  readonly scene: THREE.Scene;
  readonly map: RiftMap;
  readonly actors: Actors;
  readonly combat: Combat;
  /** what comes before a blow, and who has been caught by it twice */
  /** the power of the place, let off all at once */
  readonly great: Great;
  readonly blows: Blows;
  readonly show: Scene;
  private bars: Bars;
  readonly flip: Flip;
  readonly view: View;
  readonly body: Body;
  readonly seal: Seal;
  readonly ui: RiftUI;
  readonly audio: RiftAudio;
  readonly level: Level;
  /** the people here, their wares, and what lies hidden (folk/) */
  readonly crew: Crew;
  /** the run is over and the place is the player's own */
  readonly home: boolean;
  /** (then) its two gates, its panel and where you wake up */
  readonly place: Home | null = null;
  /** (and) who lives there, and the door for a pet */
  readonly life: Life | null = null;
  readonly paw: Paw | null = null;
  /** what the player put down at the camps of a run */
  readonly camps: Camps | null = null;
  /** friends who are in here too (together/); null when you play alone */
  party: Party | null = null;
  /** what makes another go harder */
  readonly hard: Set<Hard>;
  part: number;
  /** seconds in this part since it was set up */
  t = 0;
  retrying = false;
  private over = false;

  /** `save` is the progress of this go, `base` what is kept of the rift for good. */
  constructor(readonly rifts: Rifts, readonly id: RiftId, readonly save: RiftSave, make: Make, readonly mode: Mode = 'run', readonly base: RiftSave = save) {
    this.home = mode === 'home';
    this.hard = new Set(save.hard);
    const h = this.host = rifts.host;
    this.world = h.world; this.player = h.player; this.scene = h.renderer.scene;
    this.map = riftMap(this.home ? homeOf(id) : mode === 'deep' ? deepOf(id) : id);
    this.part = this.home ? 0 : save.part;
    this.actors = new Actors(this);
    this.combat = new Combat(this);
    this.blows = new Blows(this); this.show = new Scene(this); this.bars = new Bars(this.scene);
    this.great = new Great(this);
    this.flip = new Flip(h.player);
    this.view = new View(this);
    this.body = new Body(this);
    this.seal = new Seal(this);
    this.audio = new RiftAudio(h.audio as AudioEngine, id);
    this.ui = new RiftUI(this);
    this.level = make(this);
    this.crew = new Crew(this);
    this.part = Math.min(this.part, this.level.parts.length - 1);
    if (this.home) { this.place = new Home(this); this.life = new Life(this, this.level.dwellers()); this.paw = new Paw(this); } else this.camps = new Camps(this);
  }

  /** what the place is called */
  get name(): Msg { return m(this.mode === 'deep' ? DEEP_NAMES[this.id]! : RIFT_NAMES[this.id]); }
  camp(): Spot { return this.map.at(this.level.parts[this.part].camp); }

  // --- in, on, again --------------------------------------------------------------------

  /** The player has just arrived; `at` is where they were when the game was closed. */
  start(at?: (Spot & { up?: 1 | -1 }) | null): void {
    this.player.portalExitPending = true;
    if (this.place) {
      this.place.open();
      const w = at ?? this.map.at('start');
      this.stand(w, w === at ? at.up ?? 1 : 1);
      this.level.home();
      this.level.cues.push(this.paw!.cue());
      this.crew.begin();
      this.audio.enter();
      this.ui.title(m(RIFT_NAMES[this.id]), m('It is yours now. Build where you like.'));
      this.sfx('title', { vol: 0.6 });
      return;
    }
    this.player.rules = this;
    this.camps!.open();
    this.combat.recall(this.save.bag ?? {}); this.great.recall(this.save.bag ?? {});
    this.stand();
    this.actors.rehearse(Object.values(this.level.kinds));
    this.level.begin(this.part);
    this.great.begin();
    // (what only shows later on is made ready while the picture is still dark)
    this.host.renderer.warm([]);
    this.crew.begin();
    this.audio.enter();
    this.ui.title(this.name, this.level.parts[this.part].name);
    this.sfx('title');
  }

  /** On your feet, at the last camp or another safe spot. */
  stand(c: Spot = this.camp(), up: 1 | -1 = this.level.parts[this.part].up ?? 1): void {
    const p = this.player;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.ensureChunk(Math.floor(c.x / 16) + dx, Math.floor(c.z / 16) + dz);
    p.pos = { x: c.x, y: up > 0 ? c.y + 0.01 : c.y - p.box.h - 0.01, z: c.z };
    p.vel = { x: 0, y: 0, z: 0 };
    p.yaw = c.yaw ?? 0; p.pitch = 0;
    p.flying = p.sprinting = false;
    p.clearFall();
    this.flip.set(up);
    this.great.stop(); this.combat.reset();
    this.blows.clear(); this.show.reset();
    this.seal.reset();
    this.view.cut();
    this.t = 0;
  }

  /** A camp is reached: from now on you start here. A cold one only counts as the way
   *  you have come (`part`); where you start again stays the last warm one (`save.part`). */
  reach(part: number, cold = false): void {
    if (part <= this.part) return;
    this.part = part;
    this.party?.tell('camp', part);
    this.save.far = Math.max(part, this.save.far ?? 0);
    this.t = 0;
    if (cold) { this.ui.part(this.level.parts[part].name, true); this.level.pass(part); this.ui.guide.again(); this.crew.pass(); return; }
    this.save.part = Math.max(this.save.part, part); // (a friend's run may be behind your own)
    const p = this.player;
    if (!p.dead) p.hp = 20;
    if (p.hunger < 14) p.hunger = 14;
    this.sfx('camp');
    this.ui.part(this.level.parts[part].name);
    this.level.pass(part);
    this.ui.guide.again();
    this.crew.pass();
    this.host.saveSoon();
  }

  /** The player's health ran out, or the player fell out of the place. */
  fell(): boolean {
    if (this.retrying) return true;
    const how = this.party?.fell();
    if (how === 'down') return true;
    this.retry(how === 'camp');
    return true;
  }
  /** `alone`: the others play on, so the place stays as it is. */
  private retry(alone: boolean): void {
    this.retrying = true;
    if (!this.home) this.save.falls++;
    this.sfx('retry');
    this.party?.hold();
    void this.again(alone);
  }
  /** (together) back to the camp alone; everybody begins the part again */
  camped(): void { if (!this.retrying) this.retry(true); }
  wipe(): void { if (!this.retrying) this.retry(false); }
  /** May the player ask to go on from the last camp? (Not at home, and not once the boss has fallen.) */
  get astray(): boolean { const b = this.level.boss; return !this.home && !(b && b.phase > 0 && b.hp <= 0) && !this.save.bag?.paid && this.seal.state === 'none' && !this.view.moving; }
  /** Fell out of the place: back to the last safe spot for a heart, or, with no
   *  such spot or no heart to spare, to the camp. */
  private lost(): void {
    const at = this.level.rescue();
    if (!at || this.retrying) { this.fell(); return; }
    this.back(at, 2);
  }
  /** Behind a quick curtain to a place, for some health (never the last of it). */
  back(at: Spot & { up?: 1 | -1 }, cost: number): void {
    const p = this.player;
    if (this.retrying) return;
    this.retrying = true;
    if (!this.home) this.save.falls++;
    this.sfx('retry');
    p.untouchable = true;
    void this.host.cover(0.2).then(() => {
      if (!this.over) {
        this.stand(at, at.up ?? 1);
        if (p.mode === 'survival') p.hp = Math.max(2, p.hp - cost);
        this.host.arrive();
        this.ui.guide.again();
      }
      p.untouchable = false;
      return this.up_(0.3);
    });
  }
  /** Somebody takes you to a place by name, behind a curtain. */
  go(mark: string): void {
    const at = this.map.marks.get(mark)?.[0];
    if (!at || this.retrying) return;
    this.retrying = true;
    void this.host.cover(0.35).then(() => {
      if (!this.over) { this.stand(at, 1); this.host.arrive(); }
      return this.up_(0.6);
    });
  }
  /** The curtain goes up, unless something was the end of you behind it. */
  private up_(seconds: number): Promise<void> {
    this.retrying = false;
    if (!this.over && this.player.dead) { this.fell(); return Promise.resolve(); }
    return this.host.lift(seconds);
  }
  private async again(alone = false): Promise<void> {
    const p = this.player, hunger = p.hunger;
    p.dead = true; // (no control and no blows until you stand again)
    await this.host.cover(0.28);
    if (!this.over) {
      const bed = this.place?.wake();
      p.respawn(bed ?? this.camp());
      p.hunger = Math.max(10, hunger);
      if (bed) this.stand(bed, 1);
      else {
        if (!this.party) this.part = this.save.part;
        this.stand();
        this.party?.back();
        if (alone) this.level.returned(this.part);
        else {
          this.actors.clear();
          this.level.begin(this.part);
          this.crew.begin();
        }
      }
      this.host.arrive();
    }
    this.retrying = false;
    this.party?.go();
    void this.host.lift(0.35);
  }

  // --- the player's part --------------------------------------------------------------------

  swing(): boolean {
    if (this.crew.tap()) return true;
    // (at home the hand digs and builds, unless somebody is after you or the picture is flat)
    if (this.home) { if (!this.view.away && !this.life!.near) return false; this.combat.press(); return true; }
    if (this.seal.press() || this.level.enough()) return true;
    this.combat.press();
    return true;
  }
  /** A finger on the world hits, rather than uses what is in the hand. */
  fights(): boolean { return this.home ? this.view.away || this.combat.near(5) : (this.view.away || this.seal.state !== 'none' || this.combat.near(5) || this.close()); }
  /** Somebody comes at you, from whichever side: a tap is a blow then, wherever it lands (an orb in the hand is still thrown). */
  private close(): boolean { const p = this.player.pos; return !isOrb(this.player.heldId()) && this.actors.list.some((a) => !a.dead && a.awake && a.maxHp < 9999 && Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z) < 8); }
  turn(dx: number, dy: number): boolean { return this.view.turn(dx, dy); }
  steer(fwd: number, strafe: number): ReturnType<View['steer']> { return this.view.steer(fwd, strafe); }
  aim(): ReturnType<View['aim']> { return this.view.aim(); }

  /** The right button, where the hand has no use for it: this rift's power, tapped or held. */
  second(): boolean {
    if (this.home || this.player.dead || !this.host.playing()) return false;
    if (this.level.holds && this.crew.close) this.tap = this.t;
    this.right = true; this.ability();
    return true;
  }
  private right = false;
  /** when the right button went down beside somebody, where its short tap is for talking */
  private tap = -1;
  private tapped(): void {
    if (this.tap < 0 || this.host.input.rightDown) return;
    if (this.t - this.tap < 0.25) this.crew.use(true);
    this.tap = -1;
  }
  /** Is the ability held: by the right button, or a finger? (at home: by its key) */
  get holding(): boolean {
    const i = this.host.input;
    this.right &&= i.rightDown;
    return this.right || this.ui.holding || (this.home && i.held('ability'));
  }
  busy(): boolean { const p = this.player.pos; return !this.home && this.actors.list.some((a) => !a.dead && a.awake && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 12); }

  /** The power of this rift, whatever its rule is. */
  ability(): void {
    if (this.player.dead || !this.host.playing()) return;
    this.crew.end();
    const own = this.level.ability();
    if (own !== null) { if (own) { this.ui.used(); this.combat.prime(); } return; }
    const was = this.player.up;
    if (this.flip.turn()) { this.sfx(was > 0 ? 'flip' : 'flipBack'); this.ui.used(); this.combat.prime(); } else this.sfx('flipDud');
  }

  onSlam(n: number): void { this.level.slammed(n); }
  beaten(a: Actor): void {
    this.rifts.onBeaten?.(`${this.id}:${a.kind.id}`);
    this.flip.refill();
    this.sfx('beaten', { x: a.pos.x, y: a.my, z: a.pos.z });
    if (this.life) this.life.beaten(a); else this.level.beaten(a);
    this.crew.beaten(a);
  }

  /** A blow to the player from somewhere. Returns whether it hurt. (`blow`: which one, as it was announced to `blows`;
   *  one announced as a `trick` finds you through a dodge too) */
  strike(dmg: number, x: number, z: number, push = 5, why = 'Beaten in a rift', blow = ''): boolean {
    const p = this.player;
    if (this.show.on || this.great.on) return false;
    if (!this.blows.trick(blow) && this.combat.dodge.slip(x, z)) return false;
    if (p.dead || p.untouchable || this.retrying || this.flip.since < 0.12 || this.view.moving || (this.seal.state !== 'none' && this.seal.state !== 'done')) return false;
    const hurt = p.damage(dmg, undefined, why, SHOT.has(blow));
    if (hurt && blow) { this.blows.hit(blow); if (p.dead || p.hp <= 0 || this.retrying) this.blows.ended(blow); }
    if (hurt) p.applyKnockback(p.pos.x - x, p.pos.z - z, this.edge(p.pos.x - x, p.pos.z - z) ? Math.min(push, 1.5) : push);
    return hurt;
  }

  /** Seen from the side: is there no ground where a push that way would take you? (A blow costs health, not the platform too.) */
  private edge(dx: number, dz: number): boolean {
    const p = this.player, l = Math.hypot(dx, dz);
    if (this.view.shot?.kind !== 'side' || l < 0.05 || p.up < 0) return false;
    const y = Math.floor(p.pos.y - 0.5);
    for (let k = 0.6; k < 3; k += 0.6) { let g = false; for (let d = 0; d < 3 && !g; d++) g = this.world.isSolidAt(Math.floor(p.pos.x + dx / l * k), y - d, Math.floor(p.pos.z + dz / l * k)); if (!g) return true; }
    return false;
  }

  /** A boss goes on to its next stage. */
  stage(s: Stage): void { this.show.play(s); }

  shake(seconds: number, size: number): void {
    const p = this.player;
    size *= 0.3 + 0.7 * this.flip.calm;
    if (reducedMotion() || size < p.shakeMag * (p.shakeT / p.shakeDur)) return;
    p.shakeT = p.shakeDur = seconds; p.shakeMag = size;
  }
  /** A nudge to the head: a tilt (radians) and a breath of the lens (degrees), gone in a moment. */
  readonly kick = { roll: 0, fov: 0, r: 0, f: 0 };
  punch(roll: number, fov: number): void { if (reducedMotion()) return; const k = this.kick; k.r = Math.max(-0.08, Math.min(0.08, k.r + roll)); k.f = Math.max(-9, Math.min(12, k.f + fov)); }
  private feel(dt: number): void {
    const k = this.kick, a = 1 - Math.exp(-38 * dt), b = Math.exp(-9 * dt);
    k.r *= b; k.f *= b; k.roll += (k.r - k.roll) * a; k.fov += (k.f - k.fov) * a;
  }

  /** The bell that turns the world over: seconds until it does. */
  bell(at?: SfxAt): number { return this.audio.bell(at); }
  sfx(name: RiftSfx, at?: SfxAt): void { this.audio.sfx(name, at); }

  // --- each frame ---------------------------------------------------------------------------------

  update(dt: number): void {
    const p = this.player, playing = this.host.playing();
    this.flip.update(dt);
    if (this.place) { this.dwell(dt, playing); return; }
    this.combat.update(dt);
    if (playing) this.save.time += dt;
    this.t += dt;
    this.tapped();
    this.ledge();
    this.feel(dt);
    // (after a dodge at the last moment everything but you takes its time)
    const live = this.combat.stop > 0 ? 0 : dt * Math.min(this.combat.dodge.pace, this.blows.pace, this.show.pace, this.great.pace);
    this.great.update(dt);
    this.show.update(dt); this.blows.update(live);
    const with_ = !!this.party?.with; // (what friends share goes on for all of them, whatever your own eyes make of it)
    this.level.update(with_ ? dt : live, dt);
    const pace = this.level.pace() * (this.hard.has('fast') ? 1.25 : 1);
    if (live > 0 && pace > 0) this.actors.update(live * pace, live);
    this.actors.apart(dt);
    this.party?.update(dt);
    this.bars.update(this.actors.list, dt);
    this.level.manner.update(dt);
    this.view.update(dt);
    this.body.update(dt);
    this.seal.update(dt);
    this.crew.update(dt, playing);
    const [lo, hi] = this.level.bounds();
    if (p.hunger < 18) p.hunger = 18; // (nothing to eat in here: hearts come back all the same)
    if (!p.dead && (p.pos.y < lo || p.pos.y > hi)) this.lost();
    // camps ahead
    if (!p.dead) for (let i = this.part + 1; i < this.level.parts.length; i++) {
      const c = this.map.at(this.level.parts[i].camp);
      // (fewer camps: every other one stays cold, never the last. The way goes on all the same)
      if ((Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 5.5 && this.level.ready(i)) || this.level.past(i)) { this.reach(i, this.hard.has('camps') && i % 2 === 1 && i < this.level.parts.length - 1); break; }
    }
    this.ui.update(dt, playing);
    let foes = 0;
    for (const a of this.actors.list) if (a.awake && !a.dead) foes++;
    this.audio.update(dt, { part: this.part, foes, heat: Math.max(0, 1 - p.hp / 14) * 0.6 + Math.min(0.4, foes * 0.08), boss: this.bossMood(), up: p.up, hp: p.hp / 20, ...this.level.mood(), camp: foes === 0 && Math.hypot(p.pos.x - this.camp().x, p.pos.z - this.camp().z) < 7 && this.part > 0 },
      { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, yaw: p.yaw });
  }

  /** falls don't hurt here (gravity.ts) */
  readonly soft = true;

  /** the height of the ground you last stood on */
  private stood = 0;
  /** Seen from the side: whoever comes down just short of a ledge, and holds on
   *  toward it, gets a foot up on it; and hands, on one no higher than a jump from where
   *  they stood last (a step too far can be taken back). */
  private ledge(): void {
    const p = this.player, l = Math.hypot(p.wish.x, p.wish.z), side = this.view.shot?.kind === 'side';
    p.late = side ? LATE : 0;
    if (p.onGround) this.stood = p.pos.y;
    if (!side || p.dead || p.onGround || p.flying || p.size !== 1 || p.up < 0 || p.vel.y > 1 || p.vel.y < -14 || l < 0.3) return;
    const w = this.world, X = Math.floor(p.pos.x + p.wish.x / l * (p.box.w / 2 + 0.2)), Z = Math.floor(p.pos.z + p.wish.z / l * (p.box.w / 2 + 0.2)), x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
    for (let y = Math.floor(p.pos.y); y <= p.pos.y + 0.8; y++) {
      const up = y + 1 - p.pos.y;
      if (!w.isSolidAt(X, y, Z) || w.isSolidAt(X, y + 1, Z) || w.isSolidAt(X, y + 2, Z) || w.isSolidAt(x, y + 1, z) || w.isSolidAt(x, y + 2, z)) continue;
      if (up > (y + 1 <= this.stood + 1.2 ? 1.75 : 0.96)) continue;
      p.vel.y = Math.sqrt(64 * (up + 0.14));
      p.clearFall();
      return;
    }
  }

  /** A frame in a place of your own: no score, the quiet music, and creatures only where it is dark. */
  private dwell(dt: number, playing: boolean): void {
    const p = this.player, [lo, hi] = this.level.bounds();
    this.t += dt;
    this.level.dwell(dt);
    this.life!.update(dt);
    this.paw!.update(dt);
    this.view.update(dt);
    this.body.update(dt);
    if (!p.dead && !p.flying && (p.up > 0 ? p.pos.y < lo : p.pos.y > hi)) this.lost();
    // (upside down the body goes by this rift's rules; on your feet by the usual ones, wings and all)
    p.rules = p.up < 0 || this.view.away || this.life!.near ? this : null;
    if (p.up < 0 || this.view.away) p.gliding = false;
    this.place!.update(dt, playing && !p.dead);
    this.crew.update(dt, playing);
    this.ui.update(dt, playing);
    this.audio.update(dt, { part: 0, foes: 0, heat: this.life!.near ? 0.25 : 0, boss: null, up: p.up, hp: p.hp / 20, ...this.level.mood(), camp: true },
      { x: p.pos.x, y: p.pos.y + p.eyeHeight(), z: p.pos.z, yaw: p.yaw });
  }

  private mood: BossMood = { phase: 0 };
  private bossMood(): BossMood | null {
    const b = this.level.boss, s = this.seal.state, o = this.mood;
    if (!b || (b.phase === 0 && b.omen <= 0 && s === 'none')) return null;
    o.phase = Math.min(4, Math.max(b.phase, s === 'none' ? 0 : 1)) as BossMood['phase'];
    o.door = b.omen; o.health = b.maxHp > 0 ? b.hp / b.maxHp : 0; o.side = b.side; o.again = b.again;
    o.spent = b.hp <= 0 && o.phase > 0; o.sealed = s === 'done';
    if (s === 'none' || s === 'ready') { o.x = b.pos.x; o.y = b.pos.y; o.z = b.pos.z; }
    return o;
  }

  /** The orb closed on the boss: the rift is beaten. */
  cleared(): void {
    const s = this.save, deep = this.mode === 'deep', b = deep ? s : this.base, first = !b.cleared, [gold, falls] = this.level.par, hard = this.hard.size;
    const medal = s.time <= gold && s.falls <= falls ? 3 : s.time <= gold * 2 && s.falls <= falls + 3 ? 2 : 1;
    const old = b.cleared;
    (s.bag ??= {}).paid = 1;
    this.party?.band.shut(); // (whoever comes now begins a run of their own)
    const best = old?.time ?? null;
    b.cleared = { time: old ? Math.min(old.time, Math.round(s.time)) : Math.round(s.time), falls: old ? Math.min(old.falls, s.falls) : s.falls, day: old?.day ?? this.host.day(), medal: Math.max(old?.medal ?? 0, medal), hard: Math.max(old?.hard ?? 0, hard) };
    const shards = first ? 3 : medal + hard;
    const pets = this.host.entities.pets;
    pets.giveShards(shards);
    pets.reward(first ? 60 : 30, true);
    const pet = first && !deep ? pets.add(RIFT_PETS[this.id]) : null, prize = this.level.prize;
    if (pet) pets.settle(pet);
    if (first && deep && prize) { this.host.give([{ id: prize.item, count: 1 }]); this.ui.found(m(def(prize.item).label), prize.note); this.crew.set(prize.clue); }
    this.result = { time: Math.round(s.time), falls: s.falls, medal, shards, best, pet: pet ? m(pets.form(pet).name) : null, first };
    this.host.toast(m('Rift Shards: {n}', { n: shards }));
    this.host.won?.(this.id);
    this.host.save();
  }

  /** The run is over: out by the gate, and the next one starts from the beginning. */
  finish(): void {
    if (this.ending) return;
    const s = this.save;
    if (!s.bag?.paid) this.cleared(); // (the game was closed between the throw and the click)
    const r = this.result;
    // (as things stand now, not as they were when the boss fell: what lies about is handed over)
    this.camps!.keep(); this.rifts.sweep(s);
    if (this.mode === 'again') { this.rifts.salvage(s); delete this.base.again; } else if (this.mode === 'deep') this.rifts.salvage(s);
    this.part = s.part = 0; s.bag = {}; s.time = s.falls = 0; delete s.far;
    if (!r) { void this.rifts.leave(); return; } // (closed after that: the numbers of the fight are gone)
    this.player.untouchable = true;
    this.host.panel(true);
    this.ending = showResults(this, r, () => { this.player.untouchable = false; this.host.panel(false); void this.rifts.leave(); });
  }
  /** the run is over (its page of results is up) */
  get done(): boolean { return this.ending !== null; }
  /** how the run went, once the boss is caught, and the page that says so */
  private result: Result | null = null;
  private ending: (() => void) | null = null;

  /** the player's own eyes, for a moment somewhere else than in the head */
  eyes: ReturnType<Level['pose']> = null;
  pose(): ReturnType<Level['pose']> { return this.show.pose(this.view.pose() ?? this.eyes ?? this.level.pose()); }
  fov(base: number): number { return this.view.fov(base) + this.kick.fov * (this.view.shot ? 0.25 : 0.3 + 0.7 * this.flip.calm); }

  /** The place's own air, over what the renderer has set for "no open sky". */
  look(r: Renderer): void {
    const a = this.level.air, d = this.view.k * this.view.dist;
    if (this.hard.has('dark')) { // the lamps go on burning; what lies between them sinks into the dark
      const n = Object.assign(this.far, a, { near: a.near * 0.7 + d, far: a.far * 0.62 + d });
      n.ambient = this.dim[0].copy(a.ambient).multiplyScalar(0.4); n.sky = this.dim[1].copy(a.sky).multiplyScalar(0.35);
      n.key = this.dim[2].copy(a.key).multiplyScalar(0.3); n.fog = this.dim[3].copy(a.fog).multiplyScalar(0.45);
      r.setAir(n);
      return;
    }
    if (d < 0.5) { r.setAir(a); return; }
    // (the haze begins behind the picture, however far back the camera stands)
    r.setAir(Object.assign(this.far, a, { near: a.near + d, far: a.far + d }));
  }
  private far = {} as Air;
  private dim = [new Color(), new Color(), new Color(), new Color()];

  /** Before a save: what this visit has to remember. */
  keep(): void {
    if (this.home) return;
    this.camps!.keep();
    if (!this.done) { this.combat.keep(this.save.bag ??= {}); this.great.keep(this.save.bag); }
  }

  dispose(): void {
    this.over = true;
    this.party?.dispose();
    this.player.late = 0;
    this.great.stop(); this.combat.reset(); this.show.reset(true);
    this.audio.leave();
    if (this.ending) { this.ending(); this.player.untouchable = false; this.host.panel(false); }
    this.bars.dispose();
    this.crew.dispose();
    this.actors.clear();
    this.level.manner.dispose();
    this.level.dispose();
    this.place?.dispose();
    this.paw?.dispose();
    this.camps?.dispose();
    this.ui.dispose();
    this.view.shot = null;
    this.body.dispose();
    this.seal.reset();
    this.flip.set(1);
  }
}
