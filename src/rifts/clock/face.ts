// The great face at the top: the quiet way there, the fight with the keeper, and
// what follows it. The level asks it each frame once the player is near.

import * as THREE from 'three';
import { clamp01, damp, smooth } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { m } from '../../i18n';
import type { Air } from '../run/Level';
import type { RiftBoss } from '../run/Boss';
import type { Run } from '../run/Run';
import { T, type Draw } from './draw';
import type { Pack } from './foes';
import type { Arena } from './arena';
import { Keeper } from './keeper';
import { ARENA, TOP } from './plan';
import { Signs } from './signs';

type State = 'wait' | 'intro' | 'fight' | 'spent' | 'won';
/** the light of each stage: fog, ambient, sky */
const MOODS = [[[0.07, 0.1, 0.17], [0.24, 0.28, 0.35], [0.6, 0.7, 0.86]], [[0.08, 0.07, 0.17], [0.25, 0.22, 0.36], [0.62, 0.58, 0.86]], [[0.2, 0.05, 0.05], [0.32, 0.2, 0.2], [0.8, 0.52, 0.48]], [[0.5, 0.33, 0.16], [0.46, 0.37, 0.26], [1.05, 0.85, 0.6]]] as const;

export class Face {
  state: State = 'wait';
  keeper: Keeper | null = null;
  readonly signs: Signs;
  readonly boss: RiftBoss;
  /** clocks round the rim that go again (0..12), once he is beaten */
  going = 0;
  private t = 0;
  private omen = 0;
  private named = false;
  private air: number[][] = MOODS[0].map((c) => [...c]);
  private hand = 0; private min = 0;
  /** the floor grows together again, after him */
  private floor: Arena | null = null;
  /** the player stands in the light that leads out */
  stood = 0;
  private c = new THREE.Color();

  constructor(private run: Run, private pack: Pack, private hearts: (n: number) => void) {
    this.signs = new Signs(run.scene, TOP);
    const f = this;
    this.boss = {
      name: m('The Timekeeper'),
      get hp() { return f.keeper?.hp ?? 0; }, get maxHp() { return f.keeper?.maxHp ?? 1; },
      get phase() { return f.state === 'fight' || f.state === 'spent' ? f.keeper!.phase : 0; },
      get spent() { return f.state === 'spent' && f.keeper!.t > 1.8; },
      get omen() { return f.state === 'wait' ? f.omen : 0; },
      get pos() { return f.keeper?.pos ?? CENTRE; },
      get side() { return f.keeper?.open ? 1 as const : -1 as const; },
      get again() { return !!f.bag().met; },
      size: 5,
      sealed: () => this.sealed(),
    };
  }
  private bag(): Record<string, number> { return this.run.save.bag ??= {}; }
  /** where to start from: the last fire, or, once you have met him, his door */
  get camp(): string { return this.bag().dial ? 'camp:dial' : 'camp:face'; }

  begin(): void {
    this.keeper?.arena.part(false, true); this.keeper?.leave(); this.keeper = null; this.signs.clear(); this.t = 0; this.named = false; this.stood = 0; this.run.view.wide = 1; this.run.view.lean.x = this.run.view.lean.z = 0;
    this.state = this.bag().dial === 2 ? 'won' : 'wait'; this.going = this.state === 'won' ? 12 : 0;
  }

  /** On the way there: the light goes, and you hear only your steps. */
  walk(s: number): void { this.omen = this.bag().dial ? 1 : clamp01((s - 675) / 14); }

  /** the floor under a place: 0 whole, less where an hour has come loose */
  level(x: number, z: number): number { return this.keeper?.arena.level(x, z) ?? 0; }
  get loose(): boolean { return !!this.keeper?.arena.loose; }
  /** the key went down */
  turned(): void { this.keeper?.caught(); }

  /** `step`: seconds gone by in the tower, `dt` by his own clock */
  /** `here`: the player is up here (with friends the fight may go on without you) */
  update(step: number, dt: number, real: number, here = true): void {
    const run = this.run, p = run.player, r = Math.hypot(p.pos.x, p.pos.z);
    this.t += dt;
    if (here && r > 20 && r < 27) for (let i = 1; i < 12; i++) { const a = i / 12 * 6.283, x = p.pos.x - Math.sin(a) * 23, z = p.pos.z + Math.cos(a) * 23, l = Math.hypot(x, z); if (l < 1.45 && l > 0.01) { p.pos.x += x / l * (1.45 - l); p.pos.z += z / l * (1.45 - l); } }
    if (this.state === 'wait') { if (!p.dead && !run.view.moving && r < ARENA - 1.6 && p.pos.y > TOP - 0.5) this.meet(); } else if (this.state === 'intro' || this.state === 'fight') this.fight(step, dt);
    else if (this.state === 'spent') { this.keeper!.update(step, dt); this.hold(); } else this.after(dt);
    const k = this.keeper;
    if (!here) { this.signs.update(real); return; }
    // both of them in the picture
    const far = k && !k.spent ? Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z) : 0;
    run.view.wide = k ? Math.max(1, Math.min(1.38, 1 + (far - 8) / 24)) : 1;
    const narrow = run.host.renderer.camera.aspect < 1, pull = far > 0.01 ? Math.min(narrow ? 0.45 : 0.3, (narrow ? 6.5 : 4.5) / far) : 0;
    run.view.lean.x = pull && k ? (k.pos.x - p.pos.x) * pull : 0; run.view.lean.z = pull && k ? (k.pos.z - p.pos.z) * pull : 0;
    this.signs.update(real);
    this.hand = k ? this.pack.time.h / 12 * 6.283 : this.state === 'won' ? this.hand + dt * 0.12 : 0;
    this.min += dt * (this.state === 'won' ? 1.4 : 0);
  }

  /** `told`: a friend is at it already, and he has been through so many stages. */
  meet(told?: number, brief?: boolean): void {
    const party = this.run.party;
    if (party && !party.leads && told === undefined) { if (this.run.t - this.asked > 0.4 || this.run.t < this.asked) { this.asked = this.run.t; party.level('meet'); } return; }
    if (this.state !== 'wait') return;
    const again = !!this.bag().dial;
    this.bag().dial = 1; this.state = 'intro'; this.t = 0;
    this.run.sfx('bossGate'); this.pack.clear();
    this.keeper = new Keeper(this.run, this.pack, this.signs, this.hearts); this.from = Math.min(2, told ?? this.bag().stage ?? 0);
    if (party) { this.keeper.led = party.leads; this.keeper.tougher(1 + 0.6 * (party.size - 1)); }
    this.brief = brief ?? (again && !!this.bag().met); this.keeper.begin(this.brief, this.from); this.in_ = false;
    if (!again) this.run.host.save();
  }
  private asked = -9; private in_ = false;
  /** the stage it began with */
  from = 0;
  /** he comes down without much ado */
  brief = false;
  /** (friends) not in there any more */
  outside(): void { this.in_ = false; }
  /** Nobody leaves while it lasts; friends may still come in. */
  private hold(): void { const p = this.run.player, r = Math.hypot(p.pos.x, p.pos.z), R = ARENA - 0.5; if (this.run.party && !this.in_) { if (r > R || p.pos.y < TOP - 2) return; this.in_ = true; } if (r > R) { p.pos.x *= R / r; p.pos.z *= R / r; } }

  private fight(step: number, dt: number): void {
    const run = this.run, k = this.keeper!;
    this.hold();
    const quiet = this.state === 'intro' && !this.bag().met ? 1.5 : 0.1;
    if (this.state === 'intro' && this.t < quiet) return;
    k.update(step, dt);
    if (this.state === 'intro') {
      if (k.phase > 0) { this.state = 'fight'; this.bag().met = 1; } else if (!this.named && k.t > k.entrance * 0.62) { this.named = true; run.sfx('roar', { x: 0, y: TOP, z: 0 }); run.ui.title(m('The Timekeeper'), [m('Time runs back for everything here, but not for him'), m('The edge of the floor falls away. Stay near the middle'), m('Each of his blows now falls a second time')][Math.min(2, this.bag().stage ?? 0)]); }
    }
    if (k.phase - 1 > (this.bag().stage ?? 0)) this.bag().stage = k.phase - 1; // (another try begins there)
    if (k.spent) { this.state = 'spent'; this.t = 0; run.view.wide = 1; }
  }

  /** The owl is in the orb: one clock after the other starts again. */
  private sealed(): void {
    if (this.state !== 'spent') return;
    const c = this.keeper!.pos;
    for (let i = 0, n = particles.amount(90); i < n; i++) { const u = Math.random() * 6.28, r = 1 + Math.random() * 4; particles.add({ kind: P.PIXEL, x: c.x + Math.cos(u) * r, y: TOP + 0.5 + Math.random() * 3, z: c.z + Math.sin(u) * r, vx: -Math.cos(u) * r * 0.9, vy: Math.random() * 2, vz: -Math.sin(u) * r * 0.9, life: 1.1 + Math.random(), size: 0.14, grow: 0.02, r: 0.9, g: 0.684, b: 0.288, a: 0.9, lit: LIT.SELF, inT: 0.1, outT: 0.6 }); }
    this.floor = this.keeper!.arena; this.floor.part(false); this.keeper!.leave(); this.keeper = null;
    this.state = 'won'; this.t = 0; this.going = 0; this.hand = 0; this.bag().dial = 2; delete this.bag().stage; this.pack.clear(); this.hearts(20);
  }
  private after(dt: number): void {
    this.floor?.update(dt, dt);
    const want = Math.min(12, Math.max(0, (this.t - 2.6) / 0.42)), was = Math.floor(this.going);
    if (this.going < 12) { this.going = Math.max(this.going, want); const n = Math.floor(this.going); if (n > was) { const a = n / 12 * 6.283; this.run.sfx('hour', { x: Math.sin(a) * 22, y: TOP, z: -Math.cos(a) * 22, pitch: [0, 7, 3, 10, 5, 12][n % 6] - 5, vol: 0.55 }); } }
    const p = this.run.player, in_ = !p.dead && this.t > 3 && Math.abs(p.pos.x) < 1.6 && Math.abs(p.pos.z + 23) < 1.3 && p.pos.y < TOP + 2;
    this.stood = in_ ? this.stood + dt : 0;
  }

  /** The air up here, over the tower's own. */
  tint(a: Air, dt: number): void {
    const k = this.keeper, i = this.state === 'won' ? 3 : k && k.phase > 1 ? k.phase - 1 : 0, w = MOODS[i];
    for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) this.air[q][c] = damp(this.air[q][c], w[q][c], 1.4, dt);
    a.fog.setRGB(this.air[0][0], this.air[0][1], this.air[0][2]); a.ambient.setRGB(this.air[1][0], this.air[1][1], this.air[1][2]); a.sky.setRGB(this.air[2][0], this.air[2][1], this.air[2][2]);
  }

  /** The hands of the face, the clocks and works round its rim, the way out. */
  draw(d: Draw, time: number): void {
    const k = this.keeper, won = this.state === 'won';
    d.plain(); d.light = 0.8;
    const blade = (a: number, len: number, w: number, y: number, hot: number): void => {
      const ux = Math.sin(a), uz = -Math.cos(a);
      d.tint(1 + hot * 0.3, 0.92, 0.7 - hot * 0.3); d.glowing = 0.35 + hot * 0.4; d.at(T.brass, ux * len * 0.42, TOP + y, uz * len * 0.42, ux, uz, len, 0.08, w); d.at(T.brass, ux * len * 0.8, TOP + y, uz * len * 0.8, ux, uz, len * 0.2, 0.09, w * 2.3); d.plain();
    };
    blade(this.hand, 11, 0.9, 0.07, k?.open ? 0.8 : 0); if (won) blade(this.min, 16, 0.55, 0.1, 0.2);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283, sn = Math.sin(a), cs = -Math.cos(a), go = this.going > i, x = sn * 23, z = cs * 23;
      if (i === 0) continue; // (the way out is there)
      d.light = go ? 1 : 0.45; d.at(T.case, x, TOP + 1.2, z, -cs, sn, 1.9, 2.4, 1.2); d.glowing = go ? 0.9 : 0.12; d.at(T.dial, x - sn * 0.1, TOP + 3.1, z - cs * 0.1, -cs, sn, 1.9, 1.6, 1.3); d.glowing = 0; d.at(T.brass, x, TOP + 4.05, z, -cs, sn, 2.2, 0.35, 1.5);
      if (go) d.glow(x, TOP + 3.2, z, 2.6, 0.6, 0.42, 0.18);
      d.flat(i % 2 ? T.brass : T.brass_old, Math.sin(a + 0.26) * 25.4, TOP + 0.5, -Math.cos(a + 0.26) * 25.4, 2.3, 0.5, (i % 2 ? 1 : -1) * (k ? this.pack.time.w * 0.5 : time * (won ? 0.8 : 0)) + i);
    }
    // the way out, onto the ledge
    d.light = 0.8; for (const u of [-1, 1]) d.at(T.brass, u * 2, TOP + 2.2, -23, 1, 0, 0.7, 4.4, 0.9); d.at(T.brass, 0, TOP + 4.6, -23, 1, 0, 5, 0.7, 1.1);
    if (won && this.t > 2.8) { const e = smooth((this.t - 2.8) / 1.2); d.glowing = 1; d.tint(1.2 * e, 0.8 * e, 0.36 * e); d.at(T.glow, 0, TOP + 2.1, -23, 1, 0, 3.2, 4.1, 0.1); d.plain(); d.glow(0, TOP + 2.2, -22.7, 5, 0.8 * e, 0.5 * e, 0.2 * e); }
    k?.draw(d); this.floor?.draw(d, 0);
  }
  /** Long after: every clock goes, the hands turn, and nobody waits here (`hour`: what they show). */
  rest(hour: number): void { this.state = 'won'; this.going = 12; this.t = 0; this.hand = hour / 12 * 6.283; this.min = hour * 6.283; }
  dispose(): void { this.keeper?.leave(); this.signs.dispose(); void this.c; }
}
const CENTRE = { x: 0, y: TOP + 2, z: 0 };
