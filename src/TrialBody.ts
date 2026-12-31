// Places to try the parts of the Nether's body in, each ill as it is found. Only in
// builds made for trying things out (VITE_TRY): …/#try=wood stands at the edge of
// the Bellows Wood, …/#try=cliff at the foot of the Updraught, …/#try=ear out on the
// Listening Flats. What leads you through
// them is the game's own (nether/guide.ts). Nothing is saved.

import { I, isSolid } from './engine/Blocks';
import type { EntityManager, MobKind } from './engine/EntityManager';
import { lookoutIn, treesNear, type Lookout } from './engine/nether/bellows';
import { CLIFFS } from './engine/nether/cliffs';
import { EARS } from './engine/nether/flats';
import { N } from './engine/nether/ids';
import type { LandGen } from './engine/nether/LandGen';
import { type Ear, earIn, earView } from './engine/nether/listening';
import type { TideLand } from './engine/nether/TideLand';
import { cliffIn, gutter, type Cliff } from './engine/nether/updraught';
import { TREES } from './engine/nether/wood';
import type { Player } from './engine/Player';
import type { World } from './engine/World';

const { abs, atan2, cos, floor, hypot, random, round, sin, PI } = Math;

export type Part = 'wood' | 'cliff' | 'ear';
interface Host { toast(text: string): void; world: World; player: Player; entities: EntityManager; land: TideLand; go(x: number, y: number, z: number, dim: 'nether'): Promise<unknown> }
/** where you begin, and what you look at from there */
interface Start { x: number; y: number; z: number; ux: number; uz: number; pitch: number }
interface Kind {
  start(): Start;
  /** once you are there: what you are given */
  begin?(): void;
  /** three times a second */
  tick?(): void;
  ill(): boolean;
}

export class TrialBody {
  private said = false;
  private gone = false;
  private there = false;
  private t = 1;
  private kind: Kind;

  constructor(private h: Host, part: Part) {
    // (only the place it is about is ill)
    const L = h.land;
    for (const o of [L.wood, L.cliffs, L.flats]) o.load({ ok: 1 });
    this.kind = { wood: () => this.wood(), cliff: () => this.cliff(), ear: () => this.ear() }[part]();
    const s = this.kind.start();
    void h.go(s.x + 0.5, s.y, s.z + 0.5, 'nether').then(() => {
      if (this.gone) return;
      h.player.yaw = atan2(-s.ux, -s.uz); h.player.pitch = s.pitch;
      h.world.tide?.set(1);
      this.kind.begin?.();
      h.land.guide.begin(({ wood: 'hearth', cliff: 'upflow', ear: 'glass' } as const)[part]);
      this.there = true;
    });
  }
  private get g(): LandGen { return this.h.world.generator.nether as LandGen; }

  // --- the Bellows Wood ------------------------------------------------------------

  private wood(): Kind {
    const { land: { wood }, entities, player: p } = this.h;
    wood.load(undefined);
    return {
      // the lookout with the most trees before it
      start: () => {
        let best: Lookout | null = null, most = 0;
        for (let z = -7; z < 7; z++) for (let x = -7; x < 7; x++) {
          const l = lookoutIn(this.g, x, z);
          if (!l) continue;
          const n = treesNear(this.g, l.x + l.ux * 40, l.z + l.uz * 40, 40).reduce((s, t) => s + t.mouths.length, 0) - hypot(l.x, l.z) * 0.004;
          if (n > most) { most = n; best = l; }
        }
        return best ? { ...best, pitch: 0.16 } : { x: 0, y: 60, z: 0, ux: 1, uz: 0, pitch: 0 };
      },
      tick: () => { // two Lampwicks about you at least
        if (!wood.ill || random() > 0.2) return;
        let n = 0;
        for (const e of entities.entities) if ((e.kind as string) === 'lampwick' && !e.dead && !e.pet && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 26) n++;
        if (n < 2) this.come('lampwick', 11, 2);
      },
      ill: () => wood.ill,
    };
  }

  // --- the Updraught -----------------------------------------------------------------

  private cliff(): Kind {
    const { land: { cliffs }, player: p } = this.h;
    cliffs.load(undefined);
    return {
      // two cliffs near each other, and open flats before the first
      start: () => {
        const all: Cliff[] = [];
        for (let z = -13; z < 13; z++) for (let x = -13; x < 13; x++) { const c = cliffIn(this.g, x, z); if (c) all.push(c); }
        let best = all[0], most = -1e9;
        for (const c of all) {
          let next = 1e9;
          for (const o of all) if (o !== c) next = Math.min(next, hypot(o.x - c.x, o.z - c.z));
          let open = 0;
          for (let i = 6; i < 28; i += 2) { const [x, z] = gutter(c, i, 6), y = this.g.standAt(x, z, 29, 40); if (y > 29 && y < c.y + 1) open++; }
          const s = open * 6 + (c.top - c.y) * 0.5 - next * 0.4 - hypot(c.x, c.z) * 0.03;
          if (s > most) { most = s; best = c; }
        }
        for (const i of [27, 25, 23, 21, 18, 15]) for (const u of [6, -6, 9, -9, 4]) { const [x, z] = gutter(best, i, u), y = this.g.standAt(x, z, 29, 40); if (y > 29 && y < best.y + 2) return { x, y, z, ux: best.x - x, uz: best.z - z, pitch: 0.42 }; }
        return { x: best.x - best.dx * 9, y: best.y + 1, z: best.z - best.dz * 9, ux: best.dx, uz: best.dz, pitch: 0.42 };
      },
      begin: () => { const s = p.inventory.slots; s[0] = { id: N.CINDERSTONE, count: 48 }; s[1] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      ill: () => cliffs.cold,
    };
  }

  // --- the Listening Flats -----------------------------------------------------------

  private ear(): Kind {
    const { land: { flats }, player: p } = this.h;
    flats.load(undefined);
    return {
      // the ear with the widest floor before it and another not far off
      start: () => {
        const all: Ear[] = [];
        for (let z = -5; z < 5; z++) for (let x = -5; x < 5; x++) { const e = earIn(this.g, x, z); if (e?.pieces.length === 3) all.push(e); }
        let best = all[0], most = -1e9;
        for (const e of all) {
          const c = e.choir;
          let flat = 0, next = 1e9;
          for (let k = -8; k < 56; k += 8) for (const u of [-24, -12, 0, 12, 24]) { const y = this.g.standAt(c.x - e.dx * k - e.dz * u, c.z - e.dz * k + e.dx * u, 41, 60); if (y > 40 && abs(y - c.y) < 2) flat++; }
          for (const o of all) if (o !== e) next = Math.min(next, hypot(o.choir.x - c.x, o.choir.z - c.z));
          const s = flat - next * 0.05 - hypot(c.x, c.z) * 0.01;
          if (s > most) { most = s; best = e; }
        }
        const v = earView(this.g, best);
        return { ...v, ux: best.x - v.x, uz: best.z - v.z, pitch: 0.12 };
      },
      begin: () => { p.inventory.slots[0] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      ill: () => flats.deaf,
    };
  }

  // --- every frame ---------------------------------------------------------------------

  update(dt: number): void {
    if (!this.there) return;
    const p = this.h.player;
    // (blows are felt, but nobody dies here)
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2));
    if ((this.t -= dt) > 0) return;
    this.t = 0.3;
    this.kind.tick?.();
    if (!this.said && !this.kind.ill()) { this.said = true; this.h.toast('This part is well again. Reload the page to start over'); }
  }

  /** One of a kind, some way off, `up` over the ground. */
  private come(kind: string, far: number, up: number): void {
    const { player: p, world: w, entities } = this.h, a = random() * PI * 2, d = far + random() * 5, x = floor(p.pos.x + cos(a) * d), z = floor(p.pos.z + sin(a) * d);
    let y = floor(p.pos.y) + 8;
    while (y > 41 && !isSolid(w.getBlock(x, y - 1, z))) y--;
    if (abs(y - p.pos.y) > 16 || y <= 41 || isSolid(w.getBlock(x, y + up, z))) return;
    entities.spawnMob(kind as MobKind, x + 0.5, y + up, z + 0.5);
  }

  dispose(): void { this.gone = true; }
}
