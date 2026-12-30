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
import { emptyDim, type Dimension } from '../engine/World';
import { RIFT, RIFT_IDS, type RiftId } from './ids';
import { riftMap } from './build';
import type { Run } from './run/Run';

/** What is kept of one rift (SaveState.rifts). */
export interface RiftSave {
  /** the camp reached in the run under way (0 = just inside) */
  part: number;
  /** falls and seconds so far */
  falls: number; time: number;
  /** what the level wants to remember of itself */
  bag?: Record<string, number>;
  /** the best of all runs; medal 1 bronze .. 3 gold */
  cleared?: { time: number; falls: number; day: number; medal?: number };
}
type Place = { x: number; y: number; z: number; yaw: number; pitch: number; dim: Dimension };
export interface RiftsSave {
  v: 1;
  known: Partial<Record<RiftId, RiftSave>>;
  /** in a rift when the game was closed: which one, and where its gate stands */
  inside?: { id: RiftId; back: Place };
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
  day(): number;
}

export class Rifts {
  private known: Partial<Record<RiftId, RiftSave>> = {};
  private back: Place | null = null;
  private wanted: RiftsSave['inside'] | null = null;
  run: Run | null = null;
  private busy = false;

  constructor(readonly host: RiftHost) {}

  /** Is the player in a rift right now? */
  get inside(): boolean { return this.host.world.dimension === RIFT; }
  progress(id: RiftId): RiftSave | undefined { return this.known[id]; }

  // --- in and out ----------------------------------------------------------------

  /** Get a rift's code and land ready, so stepping in has nothing to wait for. */
  async preload(id: RiftId): Promise<typeof import('./run/Run')> {
    const code = import('./run/Run');
    void code.then((c) => { c.RiftAudio.preload(this.host.audio, id); return c.level(id); }).catch(() => { /* asked for again on entering */ });
    if (!this.inside && this.host.world.generator.rift !== id) {
      this.host.world.generator.rift = id;
      this.host.world.dropSpares();
      const at = riftMap(id).at('start');
      this.host.world.prepare(RIFT, at.x, at.z, 3);
    }
    return code;
  }

  async enter(id: RiftId, back?: Place): Promise<boolean> {
    if (this.busy || this.inside) return false;
    this.busy = true;
    const { world, player, entities } = this.host;
    try {
      const code = await this.preload(id), make = await code.level(id);
      const save = this.known[id] ??= { part: 0, falls: 0, time: 0 };
      const from: Place = back ?? { ...player.pos, yaw: player.yaw, pitch: player.pitch, dim: world.dimension };
      const run = new code.Run(this, id, save, make);
      const at = run.camp();
      await this.host.jump({ dim: RIFT, x: at.x, z: at.z }, () => {
        this.back = from;
        world.generator.rift = id;
        (world.dimData as unknown as Record<string, unknown>)[RIFT] = emptyDim();
        if (player.isRiding()) player.dismount(false);
        entities.mobsEnabled = false;
        world.switchDimension(RIFT);
        this.run = run;
        run.start();
      }, 'light', 0.35, 0.8);
      return true;
    } catch (err) {
      console.error('Could not open the rift', err);
      this.host.toast('The rift would not open. Check your connection and try again.');
      return false;
    } finally { this.busy = false; }
  }

  /** Back out through the gate, to where the player came from. */
  async leave(): Promise<void> {
    const to = this.back;
    if (this.busy || !to || !this.inside) return;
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
    }, 'light', 0.3, 0.7).finally(() => { this.busy = false; });
    this.host.save();
  }

  /** Everything a rift changed goes back to normal. */
  private close(): void {
    this.run?.dispose();
    this.run = null;
    this.back = null;
    this.host.entities.mobsEnabled = true;
    this.host.player.up = 1;
    this.host.player.rules = null;
  }

  /** After loading a save made inside a rift. */
  resume(): void {
    const w = this.wanted;
    this.wanted = null;
    if (w) { void this.enter(w.id, w.back); return; }
    // (a link with #rift=city goes straight in, to try one without the walk)
    const id = /rift=(\w+)/.exec(location.hash)?.[1];
    if (RIFT_IDS.includes(id as RiftId)) void this.enter(id as RiftId);
  }

  // --- what main.ts asks -------------------------------------------------------------

  update(dt: number): void {
    if (this.run && !this.inside) this.close(); // taken elsewhere by a command
    this.run?.update(dt);
  }
  ability(): void { if (this.inside) this.run?.ability(); }
  /** The player's health ran out: true when the rift deals with it. */
  fell(): boolean { return this.inside && !!this.run?.fell(); }
  /** No digging or building while the run is on. */
  locked(): boolean { return this.inside && !this.run?.home; }
  /** Colours of the air (Renderer), roll of the head and offset of the eyes. */
  look(renderer: Renderer): void { if (this.inside) this.run?.look(renderer); }
  roll(): number { return this.run?.flip.roll ?? 0; }
  eyeShift(): number { return this.run?.flip.shift ?? 0; }
  /** Seen from somewhere else, the lens is longer. */
  fov(base: number): number | null { return this.run?.view.pose() ? this.run.fov(base) : null; }
  pose(): { x: number; y: number; z: number; yaw: number; pitch: number } | null { return this.run?.pose() ?? null; }

  // --- saving ------------------------------------------------------------------------------

  /** The player's place for a save: outside, at the gate, so that a version
   *  without rifts still finds them somewhere. */
  outside(): Place | null { return this.inside ? this.back : null; }

  serialize(): RiftsSave | undefined {
    if (!Object.keys(this.known).length) return undefined;
    this.run?.keep();
    return JSON.parse(JSON.stringify({ v: 1, known: this.known, ...(this.inside && this.run && this.back ? { inside: { id: this.run.id, back: this.back } } : {}) })) as RiftsSave;
  }

  load(s: unknown): void {
    const o = s as RiftsSave | undefined;
    if (!o || typeof o !== 'object' || !o.known) return;
    const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    for (const id of RIFT_IDS) {
      const k = o.known[id];
      if (!k || typeof k !== 'object') continue;
      this.known[id] = { part: n(k.part), falls: n(k.falls), time: n(k.time),
        ...(k.bag && typeof k.bag === 'object' ? { bag: Object.fromEntries(Object.entries(k.bag).filter((e) => typeof e[1] === 'number')) } : {}),
        ...(k.cleared ? { cleared: { time: n(k.cleared.time), falls: n(k.cleared.falls), day: n(k.cleared.day), medal: n(k.cleared.medal) } } : {}) };
    }
    const i = o.inside, b = i?.back;
    if (i && this.known[i.id] && b && [b.x, b.y, b.z].every(Number.isFinite)) this.wanted = { id: i.id, back: { ...b, yaw: b.yaw || 0, pitch: b.pitch || 0, dim: b.dim === 'nether' ? 'nether' : 'overworld' } };
  }

  dispose(): void { if (this.run) this.close(); }
}
