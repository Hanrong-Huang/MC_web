// The game's side of the tide lands: runs the tide, moves the lava sheet, warns
// before it climbs, and keeps the time in the save. Made by NetherController in
// worlds that have a tide.

import type { Msg } from '../../i18n';
import type { AudioEngine } from '../Audio';
import type { EntityManager } from '../EntityManager';
import { heave, lava } from '../gfx/Lava';
import { particles } from '../gfx/Particles';
import type { Player } from '../Player';
import type { Renderer } from '../Renderer';
import type { World } from '../World';
import { CITY_NAMES, cityNear } from './cities';
import { N, PLACE_NAMES, type Place } from './ids';
import { Cloak } from './gear';
import type { LandGen } from './LandGen';
import { PlaceLife } from './PlaceLife';
import { SeaMesh } from './SeaMesh';
import { TideSign } from './TideSign';
import type { Tide } from './tide';

export interface TideSave { t: number; n: number; seen?: number }

export interface LandHost {
  world: World; player: Player; renderer: Renderer; audio: AudioEngine; entities: EntityManager;
  toast(msg: string | Msg): void;
  /** the wind has begun a tune nearby (a hint, the first time) */
  tune?(): void;
}

export class TideLand {
  readonly tide: Tide;
  readonly sea: SeaMesh;
  readonly life: PlaceLife;
  private cloak: Cloak;
  private sign: TideSign;
  /** bits: 1 been here, 2 told about the rising tide, 4 about the tunes, 8 the forge, 16 the market */
  private seen = 0;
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
    this.life = new PlaceLife({ ...host, tune: () => this.tell(4, 'The wind plays a tune. Step it on the glass.') }, host.world.generator.nether as LandGen);
    this.cloak = new Cloak(host.player, host.audio, (s) => host.toast(s));
    host.player.lavaCover = this.life.cover = this.cloak.cover;
  }

  save(): TideSave | undefined {
    return this.seen ? { t: Math.round(this.tide.t * 10) / 10, n: this.tide.round, seen: this.seen } : undefined;
  }
  load(s: TideSave | undefined): void {
    if (!s) return;
    this.tide.set(Number(s.t) || 0);
    this.tide.round = Math.max(0, Math.floor(Number(s.n) || 0));
    this.seen = Math.floor(Number(s.seen) || 1);
    this.called = this.tide.warning > 0;
  }

  /** `run` is false while the game stands still. */
  update(dt: number, run: boolean): void {
    const { world, player, renderer } = this.host, tide = this.tide, here = world.dimension === 'nether';
    if (here && !(this.seen & 1)) this.seen |= 1; // (it waits for your first visit, at low tide)
    if (run) this.cloak.update(dt);
    if (run && this.seen) tide.advance(Math.min(dt, 1));
    if (here) {
      const p = player.pos;
      renderer.netherAir.lavaY = tide.level;
      lava.stir += (tide.moving - lava.stir) * Math.min(1, dt * 0.6);
      this.sea.update(dt, world, tide.level, tide.warning || (tide.phase === 'rising' ? 1 : 0), p.x, p.z);
      if (run) { this.call(); this.life.update(dt); }
    } else { lava.stir = 0; this.sea.hide(); this.life.clear(); }
    this.signT -= dt;
    if (this.signT <= 0) {
      this.signT = 0.12;
      const clock = player.inventory.count(N.TIDE_CLOCK) > 0;
      this.sign.update(here || clock ? tide : null, clock);
      if (here) this.where(player.pos.x, player.pos.z); else this.at = '';
    }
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
    if (w && !this.called) {
      const a = this.host.audio as AudioEngine & { tideCall?: () => void }; // (the music helper's own call, once there is one)
      if (a.tideCall) a.tideCall(); else a.play('goatHorn', 0.5);
      this.tell(2, 'The lava is about to rise. Get above the shore stones.');
    }
    this.called = w;
  }

  dispose(): void { this.host.player.lavaCover = null; this.sea.dispose(); this.sign.dispose(); }
}
