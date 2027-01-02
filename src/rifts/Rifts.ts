// Rifts, as far as the rest of the game sees them: which ones this world knows,
// going in and out, and the few questions main.ts asks each frame. The rifts
// themselves (run/ and one folder each) are loaded when a gate comes near.

import type { World } from '../engine/World';
import type { Player } from '../engine/Player';
import type { Renderer } from '../engine/Renderer';
import type { AudioEngine } from '../engine/Audio';
import type { EntityManager } from '../engine/EntityManager';
import type { Input } from '../engine/Input';
import type { VeilLook } from '../ui/Veil';
import type { Msg } from '../i18n';
import { B } from '../engine/Blocks';
import type { GroundDropSave, LandSave, SlotData } from '../engine/Persistence';
import { emptyDim, type Dimension } from '../engine/World';
import { RIFT, RIFT_IDS, RIFT_PETS, type RiftId } from './ids';
import { deepOf, homeOf, riftMap, type Spot } from './build';
import { landing } from './gate/landing';
import { salvaged } from './home/Camps';
import { firstLand, openLand, packLand, sameLand, type CampSave } from './home/land';
import type { Mode, Run } from './run/Run';
import { MOVERS, OUT_THERE } from './folk/moving';
import type { Neighbours } from './folk/Neighbours';
import type { Band } from './together/Band';
import type { Pose } from '../net/protocol';

/** what can make another go harder (home/AgainPanel.ts says what each does) */
export type Hard = 'fast' | 'camps' | 'dark';
export const HARD: readonly Hard[] = ['fast', 'camps', 'dark'];

/** What is kept of one rift (SaveState.rifts). */
export interface RiftSave {
  /** the camp reached in the run under way (0 = just inside) */
  part: number;
  /** falls and seconds so far */
  falls: number; time: number;
  /** what the level wants to remember of itself */
  bag?: Record<string, number>;
  /** what the people here remember, clues, things found and bought (folk/Crew.ts) */
  folk?: Record<string, number>;
  /** the best of all runs; medal 1 bronze .. 3 gold */
  cleared?: { time: number; falls: number; day: number; medal?: number; hard?: number };
  /** what stands at the camps of the run under way, and what lies about in it */
  camp?: CampSave;
  /** the farthest camp that was walked to, lit or not */
  far?: number;
  drops?: GroundDropSave[];
  /** another go at a beaten rift: a run of its own, with what makes it harder */
  again?: RiftSave;
  hard?: Hard[];
  /** the other side of a beaten rift: how far you are there, and whether you have been through */
  deep?: RiftSave;
}
type Place = { x: number; y: number; z: number; yaw: number; pitch: number; dim: Dimension };
export interface RiftsSave {
  v: 1;
  known: Partial<Record<RiftId, RiftSave>>;
  /** buttons, the money of the rifts */
  purse?: number;
  /** things still to be handed over (from a camp whose run is over) */
  owed?: SlotData[];
  /** the abilities chosen (src/abilities) */
  able?: { chosen?: string; second?: string; used?: string[]; known?: string[] };
  /** in a rift when the game was closed: which one, and where its gate stands */
  inside?: { id: RiftId; back: Place; /** in another go, or on the other side; or where in the home (soles) */ again?: boolean; deep?: boolean; at?: Spot & { up?: 1 | -1 } };
}

export interface RiftHost {
  root: HTMLElement;
  world: World; player: Player; renderer: Renderer; audio: AudioEngine; entities: EntityManager; input: Input;
  /** can the player act (no menu, not dead)? */
  playing(): boolean;
  toast(x: string | Msg): void;
  /** main's own way to swap the world behind the veil */
  jump(to: { dim: Dimension; x: number; z: number }, act: () => void, look: VeilLook, out: number, back: number): Promise<void>;
  /** a quick curtain for a retry */
  cover(seconds: number): Promise<void>; lift(seconds: number): Promise<void>;
  arrive(): void;
  save(): void;
  /** in a few seconds, without a dropped frame */
  saveSoon(): void;
  day(): number;
  /** a panel opens over the game, or closes */
  panel(open: boolean): void;
  /** hand things to the player: into the bag, or at their feet */
  give(items: SlotData[]): void;
  /** what is cooking on campfires in the rift, taken out of the world's list */
  campfires(put?: NonNullable<LandSave['campfires']>): NonNullable<LandSave['campfires']>;
  /** the sun comes up (somebody who moved out can do that) */
  morning?(): void; night?(): boolean;
  /** a rift was beaten: what it gives, and what it changes outside (src/echoes) */
  won?(id: RiftId): void;
  /** in a shared world: your home as the server keeps it (null: none yet; throws when it can't be had now) */
  land?(id: RiftId): Promise<LandSave | null>;
  /** in a shared world: the line to friends who go into the same rift */
  band?: Band;
  /** where one of them is in there, for the picture (null: gone) */
  friend?(id: number, pose: Pose | null): void;
  /** how often the arm was swung */
  swings?(): number;
}
/** friends can go into these together; the others are for one alone so far */
const TOGETHER: readonly RiftId[] = ['city', 'clock', 'ink', 'giant'];

export class Rifts {
  private known: Partial<Record<RiftId, RiftSave>> = {};
  private back: Place | null = null;
  private wanted: RiftsSave['inside'] | null = null;
  run: Run | null = null;
  /** buttons, the money of the rifts */
  purse = 0;
  private busy = false;

  /** the lands that are the player's own, folded up, and those the save hasn't got yet */
  private lands: Partial<Record<RiftId, LandSave>> = {};
  private unsaved = new Set<RiftId>();
  /** where you wake up in the home you are in */
  bed: LandSave['bed'];
  /** a creature of a rift was beaten, as 'city:imp' (the book counts them) */
  onBeaten: ((id: string) => void) | null = null;
  /** handed over once the player stands somewhere again */
  private owed: SlotData[] = [];

  constructor(readonly host: RiftHost) {}

  /** Is the player in a rift right now? */
  get inside(): boolean { return this.host.world.dimension === RIFT; }
  /** ... and is that place their own? */
  get home(): boolean { return this.inside && !!this.run?.home; }
  progress(id: RiftId): RiftSave | undefined { return this.known[id]; }

  // --- in and out ----------------------------------------------------------------

  /** Get a rift's code and land ready, so stepping in has nothing to wait for. */
  async preload(id: RiftId, deep = false): Promise<typeof import('./run/Run')> {
    const code = import('./run/Run');
    void code.then((c) => { c.RiftAudio.preload(this.host.audio, id); return c.level(id, deep); }).catch(() => { /* asked for again on entering */ });
    const land = this.known[id]?.cleared ? homeOf(id) : id, w = this.host.world;
    if (!this.inside && w.generator.rift !== land) {
      w.generator.rift = land;
      w.dropSpares();
      const at = riftMap(land).at('start');
      w.prepare(RIFT, at.x, at.z, 3);
    }
    return code;
  }

  /** Go in: on with the run, or, once the rift is beaten, home. `at` is where you
   *  stood when the game was closed; `camp` says it is a camp you travel to, where
   *  something may have been built since. */
  enter(id: RiftId, back?: Place, at?: RiftsSave['inside'] extends infer I ? Partial<NonNullable<I>> : never, camp = false): Promise<boolean> {
    if (this.inside) return Promise.resolve(false);
    const { player, world } = this.host;
    const from: Place = back ?? { ...player.pos, yaw: player.yaw, pitch: player.pitch, dim: world.dimension };
    const done = !!this.known[id]?.cleared;
    // (in a shared world: with friends who are in there, whatever you have done yourself; else as ever)
    if (this.host.band && done && !at && TOGETHER.includes(id)) return this.withFriends(id, from);
    return this.go(id, done && at?.again && this.known[id]?.again ? 'again' : done && at?.deep && this.known[id]?.deep ? 'deep' : done ? 'home' : 'run', from, at?.at, camp);
  }

  private async withFriends(id: RiftId, from: Place): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    const band = this.host.band!;
    let n = 0;
    try { n = await band.join(id, from, true); } finally { this.busy = false; }
    if (!n) band.leave();
    return this.go(id, n ? 'again' : 'home', from);
  }

  /** Another go at a beaten rift, from its home. */
  async again(id: RiftId, hard: Hard[], over: boolean): Promise<void> {
    const k = this.known[id];
    if (!k || !this.back || this.busy) return;
    this.closeAgain(id);
    if (over || !k.again) {
      if (k.again) this.salvage(k.again);
      k.again = { part: 0, falls: 0, time: 0, hard: hard.slice() };
    }
    await this.go(id, 'again', this.back);
  }

  /** Through to the other side of a beaten rift, from its home. */
  async deep(id: RiftId): Promise<void> {
    const k = this.known[id];
    if (!k?.cleared || !this.back || this.busy) return;
    k.deep ??= { part: 0, falls: 0, time: 0 };
    await this.go(id, 'deep', this.back);
  }

  private async go(id: RiftId, mode: Mode, from: Place, at?: Spot & { up?: 1 | -1 }, camp = false): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    const { world, player, entities } = this.host, was = this.inside;
    let run: Run | null = null, there = false;
    const band = mode !== 'home' && mode !== 'deep' && TOGETHER.includes(id) ? this.host.band : undefined;
    try {
      const code = await this.preload(id, mode === 'deep'), make = await code.level(id, mode === 'deep');
      // (who is in there already? then it is their run you join, where it stands)
      const room = band ? await band.join(id, from, false) : 0, snap = room && band && !band.leads ? await ask(band) : null;
      const base = this.known[id] ??= { part: 0, falls: 0, time: 0 }, save = mode === 'again' ? (base.again ??= { part: 0, falls: 0, time: 0 }) : mode === 'deep' ? (base.deep ??= { part: 0, falls: 0, time: 0 }) : base;
      const party = room && band ? await import('./together/Party') : null;
      const build = (): Run => {
        const r = new code.Run(this, id, save, make, mode, base), s = snap as { part?: number; hard?: Hard[] } | null;
        if (party && band && r.level.shared) r.party = new party.Party(r, band, r.level.shared);
        if (s) { r.part = Math.min(Math.max(0, Math.floor(s.part ?? 0)), r.level.parts.length - 1); r.hard.clear(); for (const h of HARD) if (s.hard?.includes(h)) r.hard.add(h); }
        return r;
      };
      // (from one side of a rift to the other the old one goes first)
      if (!was) run = build();
      if (mode === 'home' && this.host.land && !this.lands[id]) { const l = await this.host.land(id); if (l) this.lands[id] = l; }
      const c = at ?? (mode === 'home' ? riftMap(homeOf(id)).at('start') : run?.camp() ?? riftMap(mode === 'deep' ? deepOf(id) : id).at('start'));
      await this.host.jump({ dim: RIFT, x: c.x, z: c.z }, () => {
        there = true;
        if (was) { this.close(); world.switchDimension(from.dim); }
        run ??= build();
        this.back = from;
        world.generator.rift = mode === 'home' ? homeOf(id) : mode === 'deep' ? deepOf(id) : id;
        world.dropSpares();
        const land = mode === 'home' ? this.landOf(id) : null;
        (world.dimData as unknown as Record<string, unknown>)[RIFT] = land ? openLand(land) : emptyDim();
        if (player.isRiding()) player.dismount(false);
        entities.mobsEnabled = false;
        world.switchDimension(RIFT);
        world.split = run.map.split;
        this.bed = land?.bed;
        entities.loadDrops(land ? land.drops ?? [] : save.drops ?? [], RIFT);
        if (land) { entities.loadCarts(land.carts ?? [], RIFT); entities.loadBoats(land.boats ?? [], RIFT); this.host.campfires(land.campfires ?? []); }
        this.run = run;
        run.start(at && camp ? this.landing(at) : at);
        run.party?.begin(snap);
        this.settle();
      }, 'light', 0.35, 0.8);
      if (!there) { run?.dispose(); band?.leave(); }
      return there;
    } catch (err) {
      console.error('Could not open the rift', err);
      if (!there) { run?.dispose(); band?.leave(); }
      this.host.toast('The rift would not open. Check your connection and try again.');
      return false;
    } finally { this.busy = false; }
  }

  /** Room to stand at a camp of the home you are in, or near it; failing that, where you wake up. */
  private landing(at: Spot): Spot { return landing(this.host.world, at) ?? this.run!.place!.wake(); }
  /** From one place of your home to a camp. */
  visit(at: Spot): void {
    const run = this.run;
    if (!this.home || !run) return;
    run.stand(this.landing(at), 1);
    run.place!.open(); // (set down in the gate's light, you don't go straight out again)
  }

  /** Back out through the gate, to where the player came from; out of another go, to the home. */
  async leave(): Promise<void> {
    const to = this.back;
    if (this.busy || !to || !this.inside) return;
    if (this.run?.mode === 'again') { await this.go(this.run.id, 'home', to); this.host.save(); return; }
    // (from the other side you come out where you went in)
    if (this.run?.mode === 'deep') { const id = this.run.id, d = riftMap(homeOf(id)).at('deep'); await this.go(id, 'home', to, d); this.host.save(); return; }
    this.busy = true;
    const { world, player } = this.host;
    await this.host.jump({ dim: to.dim, x: to.x, z: to.z }, () => {
      this.close();
      world.switchDimension(to.dim);
      for (let dz = -16; dz <= 16; dz += 16) for (let dx = -16; dx <= 16; dx += 16) world.ensureChunk(Math.floor((to.x + dx) / 16), Math.floor((to.z + dz) / 16));
      player.pos = { x: to.x, y: to.y + 0.01, z: to.z };
      player.vel = { x: 0, y: 0, z: 0 };
      player.yaw = to.yaw; player.pitch = to.pitch;
      player.clearFall();
      player.portalExitPending = true;
      this.settle();
    }, 'light', 0.3, 0.7).finally(() => { this.busy = false; });
    this.host.save();
  }

  /** Everything a rift changed goes back to normal; what is the player's is folded up. */
  private close(): void {
    const { world, entities, player } = this.host, run = this.run;
    if (run) {
      run.keep();
      if (run.home) this.fold(run);
      else { // what lay about comes along
        this.sweep(run.save);
      }
    }
    entities.clearLoose(RIFT);
    this.host.campfires([]);
    run?.dispose();
    this.run = null;
    this.back = null;
    this.bed = undefined;
    world.split = null;
    entities.mobsEnabled = true;
    player.up = 1;
    player.rules = null;
  }

  /** What lies about in the run comes along, once. */
  sweep(s: RiftSave): void {
    const e = this.host.entities;
    delete s.drops;
    for (const d of e.saveDrops(RIFT)) this.owed.push({ id: d.id, count: d.count, ...(d.dur ? { dur: d.dur } : {}), ...(d.mob ? { mob: d.mob } : {}), ...(d.ench ? { ench: d.ench } : {}) });
    e.clearLoose(RIFT);
  }

  /** Things from a run that is over or thrown away: the player gets them back. */
  salvage(s: RiftSave): void {
    this.owed.push(...salvaged(s.camp), ...(s.drops ?? []).map((d) => ({ id: d.id, count: d.count, ...(d.dur ? { dur: d.dur } : {}), ...(d.mob ? { mob: d.mob } : {}), ...(d.ench ? { ench: d.ench } : {}) })));
    delete s.camp; delete s.drops;
  }
  /** Another go whose boss is caught and paid for is over, even if the player never walked out by the gate. */
  private closeAgain(id: RiftId): void { const k = this.known[id]; if (k?.again?.bag?.paid) { this.salvage(k.again); delete k.again; } }
  private settle(): void { if (this.owed.length) this.host.give(this.owed.splice(0)); }

  /** After loading a save made inside a rift. */
  resume(): void {
    const w = this.wanted;
    this.wanted = null;
    if (w) { void this.enter(w.id, w.back, w); return; }
    // (a link with #rift=city goes straight in, to try one without the walk)
    const id = /rift=(\w+)/.exec(location.hash)?.[1];
    // (... and with `after` as well, to the place as it is once its boss is beaten)
    if (RIFT_IDS.includes(id as RiftId) && /after/.test(location.hash) && !this.known[id as RiftId]) {
      this.known[id as RiftId] = { part: 0, falls: 0, time: 0, cleared: { time: 0, falls: 0, day: 1, medal: 1 } };
      const pets = this.host.entities.pets, pet = pets.add(RIFT_PETS[id as RiftId]);
      if (pet) pets.settle(pet);
    }
    if (RIFT_IDS.includes(id as RiftId)) void this.enter(id as RiftId);
    else this.settle();
  }

  // --- the lands -----------------------------------------------------------------------

  /** A rift's land; the first time it is the map with what stood at the camps. */
  private landOf(id: RiftId): LandSave {
    const k = this.known[id]!;
    let l = this.lands[id];
    if (!l) {
      l = this.lands[id] = firstLand(riftMap(homeOf(id)), k.camp);
      delete k.camp;
      this.unsaved.add(id);
    }
    return l;
  }
  /** Fold up the home the player is in; true when something about it changed. */
  private fold(run: Run): boolean {
    const { world, entities } = this.host;
    if (world.dimension === RIFT) world.stashModified();
    const l = packLand(world.dimData[RIFT], run.map, { drops: entities.saveDrops(RIFT), carts: entities.saveCarts(RIFT), boats: entities.saveBoats(RIFT), campfires: this.host.campfires(), bed: this.bed }), was = this.lands[run.id];
    if (was && sameLand(was, l)) return false;
    this.lands[run.id] = l;
    this.unsaved.add(run.id);
    return true;
  }

  isBed(id: number): boolean { return id === B.BED || id === B.BED_HEAD; }

  // --- what main.ts asks -------------------------------------------------------------

  update(dt: number): void {
    if (this.run && !this.inside) this.close(); // taken elsewhere by a command
    this.run?.update(dt);
    this.neighbours(dt);
  }
  /** those of a finished rift who have moved out (folk/Neighbours.ts), fetched once there is one */
  private out: Neighbours | null = null;
  private fetching = false;
  private neighbours(dt: number): void {
    if (this.inside || this.host.band) { this.out?.dispose(); this.out = null; return; } // (in a shared world nobody has moved out: there it is everybody's sun)
    if (this.out) { this.out.update(dt); return; }
    if (this.fetching || !Object.entries(MOVERS).some(([id, who]) => this.known[id as RiftId]?.folk?.[OUT_THERE(who)])) return;
    this.fetching = true;
    void import('./folk/Neighbours').then((c) => { if (!this.inside && !this.over) this.out = new c.Neighbours(this); }).catch(() => { /* asked for again */ }).finally(() => { this.fetching = false; });
  }
  private over = false;
  ability(): void { if (this.inside) this.run?.ability(); }
  /** The ability key in a run: what the fight has filled. */
  great(): void { if (!this.inside) return; if (this.host.player.dead) this.run?.party?.give_up(); else this.run?.great.press(); }
  /** The use button: true when somebody near took it for a word. */
  use(): boolean { return this.inside ? !!this.run?.crew.use() : !!this.out?.use(); }
  /** The player's health ran out: true when the rift deals with it. */
  fell(): boolean { return this.inside && !!this.run?.fell(); }
  /** No digging or building while the run is on, but for some furniture at the
   *  camps (`held`: what would be put into the cell; without it the cell is dug). */
  locked(x?: number, y?: number, z?: number, held?: number): boolean {
    if (!this.inside) return false;
    if (this.run?.home) return this.run.view.away || (held !== undefined && this.host.player.size < 1); // (in a flat picture the hands are for walking, and tiny ones build nothing)
    return x === undefined || y === undefined || z === undefined || !this.run?.camps?.may(x, y, z, held);
  }
  /** Colours of the air (Renderer), roll of the head and offset of the eyes. */
  look(renderer: Renderer): void { if (this.inside) this.run?.look(renderer); }
  roll(): number { const r = this.run; return !r ? 0 : (r.view.flat && r.view.away ? 0 : r.flip.roll) + r.kick.roll * r.flip.calm; }
  eyeShift(): number { return this.run?.flip.shift ?? 0; }
  /** Seen from somewhere else, the lens is longer. */
  fov(base: number): number | null { return this.run && (this.run.view.pose() || Math.abs(this.run.kick.fov) > 0.05) ? this.run.fov(base) : null; }
  pose(): { x: number; y: number; z: number; yaw: number; pitch: number } | null { return this.run?.pose() ?? null; }

  // --- saving ------------------------------------------------------------------------------

  /** The player's place for a save: outside, at the gate, so that a version
   *  without rifts still finds them somewhere. */
  outside(): Place | null { return this.inside ? this.back : null; }

  serialize(): RiftsSave | undefined {
    if (!Object.keys(this.known).length) return undefined;
    const run = this.run, p = this.host.player;
    let inside: RiftsSave['inside'];
    if (this.inside && run && this.back) {
      run.keep();
      if (!run.home) { const d = this.host.entities.saveDrops(RIFT); if (d.length) run.save.drops = d; else delete run.save.drops; }
      inside = { id: run.id, back: this.back, ...(run.mode === 'again' && !run.done ? { again: true } : {}), ...(run.mode === 'deep' ? { deep: true } : {}),
        ...(run.home && !p.dead ? { at: { x: p.pos.x, y: p.up > 0 ? p.pos.y : p.pos.y + 1.8, z: p.pos.z, yaw: p.yaw, up: p.up } } : {}) };
    }
    return JSON.parse(JSON.stringify({ v: 1, known: this.known, ...(this.purse ? { purse: this.purse } : {}), ...(this.owed.length ? { owed: this.owed } : {}), ...(inside ? { inside } : {}) })) as RiftsSave;
  }

  /** Is every home there is known here (in a shared world they come from the server one by one)? */
  allHome(): boolean { return RIFT_IDS.every((id) => !this.known[id]?.cleared || !!this.lands[id]); }
  /** The lands a save has to write: those that changed since the last one that
   *  went through, or `all` of them (an export). */
  landsToSave(all = false): Record<string, LandSave> | undefined {
    if (this.home && this.run) this.fold(this.run);
    const out: Record<string, LandSave> = {};
    for (const id of RIFT_IDS) { const l = this.lands[id]; if (l && (all || this.unsaved.has(id))) out[id] = l; }
    return Object.keys(out).length ? out : undefined;
  }
  /** That save is on the disk. (A land folded up again meanwhile still waits.) */
  landsSaved(l: Record<string, LandSave> | undefined): void {
    for (const id of RIFT_IDS) if (l?.[id] && l[id] === this.lands[id]) this.unsaved.delete(id);
  }

  load(s: unknown, lands?: Record<string, LandSave>): void {
    for (const id of RIFT_IDS) if (lands?.[id]) this.lands[id] = lands[id];
    const o = s as RiftsSave | undefined;
    if (!o || typeof o !== 'object' || !o.known) return;
    for (const id of RIFT_IDS) {
      const k = readSave(o.known[id]);
      if (k) { this.known[id] = k; this.closeAgain(id); }
    }
    if (typeof o.purse === 'number' && o.purse > 0) this.purse = Math.min(9999, Math.floor(o.purse));
    if (Array.isArray(o.owed)) this.owed = o.owed.filter((d) => d && Number.isInteger(d.id) && d.id > 0 && Number.isInteger(d.count) && d.count > 0 && d.count <= 64);
    const i = o.inside, b = i?.back;
    if (!i || !this.known[i.id] || !b || ![b.x, b.y, b.z].every(Number.isFinite)) return;
    const a = i.at;
    this.wanted = { id: i.id, back: { ...b, yaw: b.yaw || 0, pitch: b.pitch || 0, dim: b.dim === 'nether' ? 'nether' : 'overworld' }, ...(i.again ? { again: true } : {}), ...(i.deep ? { deep: true } : {}),
      ...(a && [a.x, a.y, a.z].every(Number.isFinite) ? { at: { x: a.x, y: a.y, z: a.z, yaw: a.yaw || 0, up: a.up === -1 ? -1 : 1 } } : {}) };
  }

  dispose(): void { this.over = true; this.out?.dispose(); this.out = null; if (this.run) this.close(); }
}

/** How do things stand in there? (asked of whoever leads; it may still be on its way in itself) */
function ask(band: Band): Promise<unknown> {
  return new Promise((done) => {
    const end = (s: unknown): void => { clearTimeout(t); clearInterval(again); band.deaf(); done(s); };
    const t = setTimeout(() => end(null), 9000), again = setInterval(() => band.tell(['ask'], band.lead), 1500);
    band.listen((_, x) => { if (x[0] === 'all') end(x[1]); }, () => { if (band.leads) end(null); });
    band.tell(['ask'], band.lead);
  });
}

/** One rift's record out of a save, with only what makes sense left in it. */
function readSave(k: RiftSave | undefined, deep = true): RiftSave | null {
  if (!k || typeof k !== 'object') return null;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const cells = Array.isArray(k.camp?.cells) ? k.camp.cells.filter((c) => Array.isArray(c) && c.length >= 4 && c.every((v) => Number.isInteger(v))) : [];
  const again = deep ? readSave(k.again, false) : null, other = deep ? readSave(k.deep, false) : null, hard = Array.isArray(k.hard) ? HARD.filter((h) => k.hard!.includes(h)) : [];
  return {
    part: n(k.part), ...(n(k.far) ? { far: n(k.far) } : {}), falls: n(k.falls), time: n(k.time),
    ...(k.bag && typeof k.bag === 'object' ? { bag: Object.fromEntries(Object.entries(k.bag).filter((e) => typeof e[1] === 'number')) } : {}),
    ...(k.folk && typeof k.folk === 'object' ? { folk: Object.fromEntries(Object.entries(k.folk).filter((e) => typeof e[1] === 'number')) } : {}),
    ...(k.cleared ? { cleared: { time: n(k.cleared.time), falls: n(k.cleared.falls), day: n(k.cleared.day), medal: n(k.cleared.medal), hard: n(k.cleared.hard) } } : {}),
    ...(cells.length ? { camp: { cells, be: k.camp!.be && typeof k.camp!.be === 'object' ? k.camp!.be : {} } } : {}),
    ...(Array.isArray(k.drops) && k.drops.length ? { drops: k.drops } : {}),
    ...(again ? { again } : {}), ...(other ? { deep: other } : {}), ...(hard.length ? { hard } : {}),
  };
}
