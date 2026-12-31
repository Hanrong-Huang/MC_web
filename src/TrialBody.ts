// Places to try the parts of the Nether's body in, each ill as it is found. Only in
// builds made for trying things out (VITE_TRY): …/#try=wood stands at the edge of
// the Bellows Wood, …/#try=cliff at the foot of the Updraught, …/#try=ear out on the
// Listening Flats, …/#try=bed before a hill of the Keepsake Beds, …/#try=seed in a hollow of the Seedbed; …/#try=home on the old road, all five of them well. What leads you through them is the game's own (nether/guide.ts). Nothing is saved.

import { I } from './engine/Blocks';
import { lookoutIn, treesNear, type Lookout } from './engine/nether/bellows';
import { N, type Place } from './engine/nether/ids';
import { lowOf, pitOf } from './engine/nether/pit';
import type { LandGen } from './engine/nether/LandGen';
import { back, seat, STAND } from './engine/nether/cradle';
import { bedsNear, bedView, FOOT, type Bed } from './engine/nether/keepsake';
import { type Ear, earIn, earView } from './engine/nether/listening';
import type { TideLand } from './engine/nether/TideLand';
import { cliffIn, gutter, type Cliff } from './engine/nether/updraught';
import type { Player } from './engine/Player';
import type { World } from './engine/World';

const { abs, atan2, hypot } = Math;

export type Part = 'wood' | 'cliff' | 'ear' | 'bed' | 'seed' | 'home';
interface Host { toast(text: string): void; world: World; player: Player; land: TideLand; go(x: number, y: number, z: number, dim: 'nether'): Promise<unknown> }
/** where you begin, and what you look at from there */
interface Start { x: number; y: number; z: number; ux: number; uz: number; pitch: number }
interface Kind {
  start(): Start;
  /** once you are there: what you are given */
  begin?(): void;
  /** three times a second */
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
    for (const o of [L.wood, L.cliffs, L.flats, L.beds, L.seeds]) o.load({ ok: 1 });
    L.home.load(part === 'home' ? undefined : { ok: 1 });
    this.kind = { wood: () => this.wood(), cliff: () => this.cliff(), ear: () => this.ear(), bed: () => this.bed(), seed: () => this.seed(), home: () => this.home() }[part]();
    const s = this.kind.start();
    void h.go(s.x + 0.5, s.y, s.z + 0.5, 'nether').then(() => {
      if (this.gone) return;
      h.player.yaw = atan2(-s.ux, -s.uz); h.player.pitch = s.pitch;
      h.world.tide?.set(1);
      this.kind.begin?.();
      h.land.guide.begin(({ wood: 'hearth', cliff: 'upflow', ear: 'glass', bed: 'bone', seed: 'glowmoss', home: 'home' } as const)[part] as Place);
      this.there = true;
    });
  }
  private get g(): LandGen { return this.h.world.generator.nether as LandGen; }

  // --- the fire carried home -----------------------------------------------------------

  private home(): Kind {
    const g = this.g;
    return {
      // on the road, a little short of where the fire lies
      start: () => {
        const l = lowOf(g), p = pitOf(g);
        if (!l || !p) return { x: 0, y: 60, z: 0, ux: 1, uz: 0, pitch: 0 };
        const q = g.roadAt(l.t - 18)!, x = Math.round(q.x), z = Math.round(q.z), y = g.standAt(x, z, Math.floor(q.h) - 3, 70);
        return { x, y: y < 0 ? Math.ceil(q.h) + 1 : y, z, ux: (l.x - x) / 18, uz: (l.z - z) / 18, pitch: -0.05 };
      },
      ill: () => !this.h.land.home.done,
    };
  }

  // --- the Bellows Wood ------------------------------------------------------------

  private wood(): Kind {
    const { land: { wood } } = this.h;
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

  // --- the Keepsake Beds ---------------------------------------------------------------

  private bed(): Kind {
    const { land: { beds }, player: p } = this.h;
    beds.load(undefined);
    return {
      // the hill with the most open ground before it
      start: () => {
        let best: Bed | null = null, most = -1e9;
        for (const b of bedsNear(this.g, 0, 0, 620)) {
          let open = 0;
          for (let k = 40; k < 76; k += 6) for (const u of [-18, -9, 0, 9, 18]) { const x = b.x + b.dx * k - b.dz * u, z = b.z + b.dz * k + b.dx * u; if (abs(this.g.standAt(x, z, 28, 70) - FOOT) < 3) open++; if (this.g.densityAt(x, FOOT + 26, z) > 0) open -= 2; }
          const s = open - hypot(b.x, b.z) * 0.02;
          if (s > most) { most = s; best = b; }
        }
        if (!best) return { x: 0, y: 60, z: 0, ux: 1, uz: 0, pitch: 0 };
        const v = bedView(best);
        return { ...v, ux: best.x - v.x, uz: best.z - v.z, pitch: -0.2 };
      },
      begin: () => { p.inventory.slots[0] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      ill: () => beds.slipped,
    };
  }

  // --- the Seedbed ---------------------------------------------------------------------

  private seed(): Kind {
    const { land: { seeds }, player: p } = this.h;
    seeds.load(undefined);
    return {
      start: () => {
        const f = seat(this.g, 0, 0, 900).sort((a, b) => hypot(a.x, a.z) - hypot(b.x, b.z))[0];
        if (!f) return { x: 0, y: 60, z: 0, ux: 1, uz: 0, pitch: 0 };
        const [x, z] = back(f, 44, 0);
        return { x, y: STAND, z, ux: f.x - x, uz: f.z - z, pitch: 0.12 };
      },
      begin: () => { p.inventory.slots[0] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      ill: () => seeds.barren,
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
    if (!this.said && !this.kind.ill()) { this.said = true; this.h.toast('This part is well again. Reload the page to start over'); }
  }

  dispose(): void { this.gone = true; }
}
