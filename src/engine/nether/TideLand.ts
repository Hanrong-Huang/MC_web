// The game's side of the tide lands: runs the tide, moves the lava sheet, warns
// before it climbs, and keeps the time in the save. Made by NetherController in
// worlds that have a tide.

import { NameGlow } from './nameglow';
import { Home, type HomeSave } from './home';
import { Seedbed, type SeedSave } from './seedbed';
import { Beds, type BedSave } from './beds';
import type { Msg } from '../../i18n';
import type { AudioEngine } from '../Audio';
import type { EntityManager } from '../EntityManager';
import { heave, lava } from '../gfx/Lava';
import { particles } from '../gfx/Particles';
import type { Player } from '../Player';
import type { Renderer } from '../Renderer';
import type { World } from '../World';
import { CITY_NAMES, cityNear } from './cities';
import { DRY_Y, N, PLACE_NAMES, type Place } from './ids';
import { Cloak } from './gear';
import type { LandGen } from './LandGen';
import { PlaceLife } from './PlaceLife';
import { SeaMesh } from './SeaMesh';
import { TideSign } from './TideSign';
import type { Tide } from './tide';
import { Cliffs, type CliffSave } from './cliffs';
import { BodyGuide } from './guide';
import { Flats, type FlatSave } from './flats';
import { Wood, type WoodSave } from './wood';

export interface TideSave { t: number; n: number; seen?: number; wood?: WoodSave; cliffs?: CliffSave; flats?: FlatSave; beds?: BedSave; seeds?: SeedSave; home?: HomeSave }

export interface LandHost {
  world: World; player: Player; renderer: Renderer; audio: AudioEngine; entities: EntityManager;
  toast(msg: string | Msg): void;
  /** with others: nobody shares how the land is yet, so it is well */
  online?: boolean;
  unlock?(id: string): void;
  /** the wind has begun a tune nearby (a hint, the first time) */
  tune?(): void;
}

export class TideLand {
  readonly tide: Tide;
  readonly sea: SeaMesh;
  readonly life: PlaceLife;
  readonly wood: Wood;
  readonly cliffs: Cliffs;
  readonly flats: Flats;
  readonly beds: Beds;
  readonly seeds: Seedbed;
  readonly home: Home;
  readonly name: NameGlow;
  /** leads through what the ill parts need */
  readonly guide: BodyGuide;
  private cloak: Cloak;
  private sign: TideSign;
  /** bits: 1 been here, 2 told about the rising tide, 4 about the tunes, 8 the forge, 16 the market, 32 and 64 about the soot, 128 and 512 about the gutter, 256 the ground moved, 1024 to 16384 about the hushed glass, 262144 the torn prints, 524288 and 1048576 the Seedbed, 2097152 the name in the cliff */
  private seen = 0;
  private away = true;
  private signT = 0;
  private called = false;
  private at = '';
  private atT = 0;

  constructor(private host: LandHost, root: HTMLElement) {
    this.tide = host.world.tide!;
    this.sea = new SeaMesh(host.renderer.scene, host.renderer.env, host.renderer.atlasTexture);
    host.renderer.addMaterial(this.sea.mesh.material);
    this.tide.heave = heave; // (whoever stands on it goes up and down with it)
    this.sea.onPop = (x, y, z, size) => {
      const p = host.player.pos, near = 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / 22;
      for (let i = 0; i < 3 + size * 6; i++) particles.ember(x + (Math.random() - 0.5) * size, y + 0.1, z + (Math.random() - 0.5) * size, 1.8);
      if (near > 0) host.audio.play('lavaPop', near * near * 0.5);
    };
    this.sign = new TideSign(root);
    const land = host.world.generator.nether as LandGen;
    this.wood = new Wood(host, land, !host.online);
    this.wood.tell = (bit, text) => this.tell(bit, text);
    this.cliffs = new Cliffs(host, land, !host.online);
    this.cliffs.tell = this.wood.tell;
    this.flats = new Flats(host, land, !host.online);
    host.player.settles = (id) => this.flats.home(id) ?? this.seeds.home(id) ?? this.home.home(id);
    host.player.slidesOff = (id, x, y, z) => this.flats.slides(id, x, y, z);
    this.flats.tell = this.wood.tell;
    this.beds = new Beds(host, land, !host.online);
    this.beds.tell = this.wood.tell;
    this.seeds = new Seedbed(host, land, !host.online);
    this.seeds.tell = this.wood.tell;
    this.home = new Home(host, land, () => !this.unwell && !this.seeds.phase && (this.home.begun || !this.guide.now));
    this.home.tell = (text) => host.toast(text);
    this.home.named = (name) => this.sign.enter(name);
    this.home.onDone = () => host.unlock?.('home_fire');
    this.name = new NameGlow(host, land);
    this.name.named = () => { if (this.name.near) this.sign.enter('The Hearth'); };
    this.life = new PlaceLife({ ...host, tune: () => { if (!this.guide.now) this.tell(4, 'The wind plays a tune. Step it on the glass.'); } }, land, this.wood, this.flats);
    this.guide = new BodyGuide(host, root, land, [this.wood.part, this.cliffs.part, this.flats.part, this.beds.part, this.seeds.part, this.home.part], (bit, text) => this.tell(bit, text));
    this.cloak = new Cloak(host.player, host.audio, (s) => host.toast(s));
    host.player.lavaCover = this.life.cover = this.cloak.cover;
  }

  save(): TideSave | undefined {
    return this.seen ? { t: Math.round(this.tide.t * 10) / 10, n: this.tide.round, seen: this.seen, wood: this.wood.save(), cliffs: this.cliffs.save(), flats: this.flats.save(), beds: this.beds.save(), seeds: this.seeds.save(), home: this.home.save() } : undefined;
  }
  load(s: TideSave | undefined): void {
    if (!this.host.online) { this.wood.load(s?.wood); this.cliffs.load(s?.cliffs); this.flats.load(s?.flats); this.beds.load(s?.beds); this.seeds.load(s?.seeds); this.home.load(s?.home); }
    if (!s) return;
    this.tide.set(Number(s.t) || 0);
    this.tide.round = Math.max(0, Math.floor(Number(s.n) || 0));
    this.seen = Math.floor(Number(s.seen) || 1);
    this.called = this.tide.warning > 0;
  }

  /** Is any part of it ill? (The fire in every hearth shows it.) */
  get unwell(): boolean { const b = (this.host.world.generator.nether as LandGen).body; return b.ill || b.cold || b.deaf || b.slipped || b.barren; }

  /** `run` is false while the game stands still. */
  update(dt: number, run: boolean): void {
    const { world, player, renderer } = this.host, tide = this.tide, here = world.dimension === 'nether';
    if (here && !(this.seen & 1)) this.seen |= 1; // (it waits for your first visit, at low tide)
    if (run) this.cloak.update(dt);
    if (run && this.seen) tide.advance(Math.min(dt, 1) * (here && (this.home.on || this.home.phase) ? this.home.haste : this.seeds.haste));
    if (here) {
      const p = player.pos;
      renderer.netherAir.lavaY = tide.level;
      lava.stir += (tide.moving - lava.stir) * Math.min(1, dt * 0.6);
      this.sea.update(dt, world, tide.level, tide.warning || (tide.phase === 'rising' ? 1 : 0), p.x, p.z);
      if (run) { this.call(); this.life.update(dt); this.cliffs.update(dt); this.beds.update(dt); this.seeds.update(dt); this.home.update(dt); if (this.away) { this.name.enter(!(this.seen & 2097152)); this.seen |= 2097152; } this.name.update(dt, tide, this.home.lit); }
    } else { if (!this.away) this.home.leave(); lava.stir = 0; this.sea.hide(); this.life.clear(); this.cliffs.clear(); this.beds.clear(); this.seeds.clear(); this.name.leave(); }
    if (!here || run) this.away = !here;
    if (here && run && this.home.phase && !this.guide.now) this.guide.begin('home' as Place);
    this.guide.update(dt, here && run);
    this.signT -= dt;
    if (this.signT <= 0) {
      this.signT = 0.12;
      const clock = player.inventory.count(N.TIDE_CLOCK) > 0;
      this.sign.update(here || clock ? tide : null, clock, !!this.home.phase);
      if (here) { if (!this.name.rising) this.where(player.pos.x, player.pos.z); } else this.at = '';
    }
  }

  /** Where the creatures leave you be: in the wood once it is well, on ground that is too
   *  far gone to care, and wherever you are busy making the land well. (But the wood needs
   *  its Lampwicks angry while it is ill.) */
  calm(x: number, z: number, kind = ''): boolean {
    if (this.home.calm || this.wood.calm(x, z)) return true;
    const p = this.host.player.pos;
    // (they keep to their wood: nobody is followed out of it)
    if (kind === 'lampwick') return !this.guide.about('hearth') && (this.host.world.generator.nether as LandGen).placeAt(p.x, p.z) !== 'hearth';
    return this.guide.busy() || this.flats.calm(x, z) || this.cliffs.calm(x, z) || this.beds.calm(x, z) || this.seeds.calm(x, z);
  }

  /** Names the place you walk into, once you are well inside it. */
  private where(x: number, z: number): void {
    const g = this.host.world.generator.nether as LandGen, city = cityNear(g, x, z, 4), to = city ? city.kind : g.placeAt(x, z);
    if (to === this.at) { this.atT = 0; return; }
    if (this.at && ++this.atT < 12) return;
    this.at = to; this.atT = 0;
    this.sign.enter(city ? CITY_NAMES[city.kind] : PLACE_NAMES[to as Place]);
    if (city) this.tell(city.kind === 'forge' ? 8 : 16, city.kind === 'forge' ? 'The Sunken Forge. Its lower halls are dry at low tide only.' : 'The Rope Market. The traders here take tide glass.');
  }

  /** Say something once per world. */
  private tell(bit: number, text: string): void {
    if (this.seen & bit) return;
    this.seen |= bit;
    this.host.toast(text);
  }

  /** Half a minute before the lava climbs: a long call from far off. */
  private call(): void {
    const w = this.tide.warning > 0;
    if (w && !this.called && this.home.phase !== 'end') {
      const a = this.host.audio as AudioEngine & { tideCall?: () => void }; // (the music helper's own call, once there is one)
      if (a.tideCall) a.tideCall(); else a.play('goatHorn', 0.5);
      this.tell(2, this.host.player.pos.y >= DRY_Y ? 'You are high enough here. The lava is about to rise.' : 'The lava is about to rise. Get above the pale line in the rock.');
    }
    this.called = w;
  }

  dispose(): void { this.host.player.lavaCover = null; this.host.player.slidesOff = this.host.player.settles = null; this.wood.dispose(); this.cliffs.dispose(); this.flats.dispose(); this.beds.dispose(); this.seeds.dispose(); this.home.dispose(); this.name.leave(); this.guide.dispose(); this.sea.dispose(); this.sign.dispose(); }
}
