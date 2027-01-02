// The cat on the rug. It goes its rounds, and what it sees moving it runs down.
// It can't see who is small and under something, it can't get past what lies in
// its way, and a tower coming down on its head sends it off for a while; so does
// whoever runs in between its legs, small, and grows there. Being
// caught costs two hearts and puts you back at a hiding place.
//
// It finds its way over a map of the rug, one cell to a block: a flood from
// where it wants to be, and downhill from where it is.

import { m } from '../../i18n';
import { turnTo } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Spot } from '../build';
import type { Run } from '../run/Run';
import { CatBody } from './cat';
import { ring } from './foes';
import type { TowerThing } from './props';
import { FLOOR as F } from './room';
import type { GiantScene } from './scene';
import type { Size } from './size';
import type { Prey } from '../together/Party';

const X0 = 40, Z0 = 28, W = 60, D = 50;
/** half its width, for getting past things */
const GIRTH = 2.1;
/** the wall across the rug */
const WALL = 52;
const SOUTH: [number, number][] = [[80, 72], [77, 59], [61, 58], [54, 71], [66, 72]];
const NORTH: [number, number][] = [[91, 34], [72, 35], [66, 41], [72, 46], [82, 41]];
/** well out of your way */
const AWAY: [number, number][] = [[66, 41], [72, 46]];
type State = 'off' | 'round' | 'notice' | 'chase' | 'crouch' | 'spring' | 'miss' | 'paw' | 'dazed' | 'over' | 'watch' | 'lane' | 'wiggle' | 'flee';

export class Hunt {
  readonly body: CatBody;
  state: State = 'off';
  t = 0;
  /** times it has caught you; times something fell on it */
  caught = 0; hits = 0;
  /** times it looked for you in vain; has it been seen near? */
  fooled = 0;
  get shows(): boolean { return this.state === 'notice' || this.state === 'chase' || (this.state === 'round' && Math.hypot(this.body.pos.x - this.run.player.pos.x, this.body.pos.z - this.run.player.pos.z) < 26); }
  /** how long you have been past the tower in the lane */
  private past = 0;
  /** the way to the lane is yours: it keeps to the far side until you are at the mouth of it */
  easy = false;
  /** you are leaning on the tower in the lane, or it is coming down: too late for a jump */
  hold: (() => boolean) | null = null;
  /** which way it goes on, to be put back facing there */
  ahead: (() => { x: number; z: number } | null) | null = null;
  /** in the lane there is one thing to do */
  get cornered(): boolean { return this.state === 'lane' || this.state === 'wiggle' || (this.state === 'spring' && this.prey.pos.x > 88); }
  /** beaten back for good: the lane is shut */
  gone = false;
  private way = 0;
  private north = false;
  private solid = new Uint8Array(W * D);
  private far = new Int16Array(W * D);
  private list = new Int16Array(W * D);
  private goal = { x: 0, z: 0 };
  private plan = 0;
  /** caught on a corner a moment ago: cell by cell */
  private jam = 0;
  private from = { x: 0, y: 0, z: 0 };
  private to = { x: 0, y: 0, z: 0 };
  private dur = 1;
  private lost = 0;
  /** for the sign before it jumps */
  private head = { x: 0, y: 0, z: 0 };
  private hides: Spot[];

  // --- friends: whoever leads has it, the others see it do what it does ---------------------------------

  private preyId = -1; private stay = 0; private toldT = 0; private said = '';
  private to_ = { x: 0, y: 0, z: 0, yaw: 0 };
  /** whom it is after */
  private get prey(): Prey { const q = this.run.party; if (!q) return this.run.player as unknown as Prey; return q.standing().some((s) => s.id === this.preyId) ? q.prey(this.preyId) : NOBODY; }
  private choose(dt: number): void {
    const q = this.run.party!;
    this.stay -= dt;
    const l = q.standing().filter(({ p }) => p.pos.x > 40 && p.pos.z < 77 && p.pos.z > 27 && p.pos.y < F + 9), old = l.find((s) => s.id === this.preyId);
    // (who runs for the lane has it after them)
    const run = (this.easy || this.state === 'lane' || this.state === 'wiggle') ? l.find(({ p }) => p.pos.x > 88 && p.pos.z > 46.5 && p.pos.z < 66) : undefined;
    if (run) { this.preyId = run.id; this.stay = 1; return; }
    if (old && (this.stay > 0 || this.state === 'crouch' || this.state === 'spring' || this.state === 'over')) return;
    const c = this.body.pos, far = ({ p }: { p: Prey }): number => Math.hypot(p.pos.x - c.x, p.pos.z - c.z) + (this.hidden(p) ? 30 : 0) + ((p.pos.z < WALL) !== this.north ? 40 : 0);
    const best = l.sort((a, b) => far(a) - far(b))[0];
    this.preyId = best?.id ?? -1; this.stay = 1.5;
  }
  tell(): unknown[] { const c = this.body, w = c.want; return [this.state, r2(this.t), r2(c.pos.x), r2(c.pos.y), r2(c.pos.z), r2(c.yaw), this.gone ? 1 : 0, this.preyId, Object.values(w).map(r2), this.fooled]; }
  take(t: unknown[]): void {
    const [st, at, x, y, z, yaw, gone, prey, want, fooled] = t as [State, number, number, number, number, number, number, number, number[], number], c = this.body, was = this.state;
    if (this.run.party!.leads) return;
    const q = this.to_; q.x = x; q.y = y; q.z = z; q.yaw = yaw;
    if (gone && !this.gone) this.gone = true;
    this.preyId = prey; this.fooled = Math.max(this.fooled, fooled);
    Object.keys(c.want).forEach((k, i) => { (c.want as Record<string, number>)[k] = want[i] ?? 0; });
    if (st !== was) { this.state = st; this.t = at; c.show(st !== 'off'); if (was === 'off' || Math.hypot(c.pos.x - x, c.pos.z - z) > 14) { c.pos.x = x; c.pos.y = y; c.pos.z = z; c.yaw = yaw; } this.heard(was); } else if (Math.abs(this.t - at) > 0.25) this.t = at;
  }
  /** what goes with what it does now, for those who only see it */
  private heard(was: State): void {
    const run = this.run, c = this.to_, at = { x: c.x, y: F + 5, z: c.z };
    if (this.state === 'notice') run.sfx('warnPurr', { ...at, vol: 0.9 });
    else if (this.state === 'crouch') run.blows.warn('pounce', { from: this.head, secs: 0.85, hint: m('Shrink and get under something, or step aside') });
    else if (this.state === 'spring' || this.state === 'over') run.sfx('dive', at);
    else if (this.state === 'lane' && was === 'round') { run.sfx('roar', { ...at, pitch: 3, vol: 0.6 }); if (this.preyId === run.party!.me) run.ui.say(m('It\'s seen you. Run!'), 1.6); }
    else if (this.state === 'wiggle') run.sfx('warnPurr', at);
    else if (this.state === 'dazed' || (this.state === 'flee' && was !== 'off')) this.stars();
    if (was === 'spring' || was === 'over') { run.sfx('slam', { x: c.x, y: F, z: c.z, pitch: -7, vol: 0.7 }); run.level.manner.quake(c.x, F, c.z, 1, 3.4); ring(c.x, F, c.z, 3.4); }
  }
  /** One of the others has been caught, or has sat it down. */
  got(): void { if (this.state === 'spring' || this.state === 'over') { this.body.pos.y = F; this.enter('miss'); this.lost = 3; } }
  sat(): void { if (!this.gone && this.state !== 'off' && this.state !== 'over' && this.state !== 'dazed' && this.state !== 'flee') { this.stars(); this.enter('dazed'); } }
  /** This game has it now. */
  led(): void { if (this.state === 'off' || this.state === 'flee') return; this.survey(); this.north = this.body.pos.z < WALL; this.body.pos.y = F; this.enter('round'); this.lost = 1.5; this.plan = 0; }
  private follow(dt: number): void {
    const c = this.body, q = this.to_, p = this.run.player, k = 1 - Math.exp(-14 * dt), far = Math.hypot(q.x - c.pos.x, q.z - c.pos.z) > 9;
    c.pos.x += (q.x - c.pos.x) * (far ? 1 : k); c.pos.y += (q.y - c.pos.y) * k; c.pos.z += (q.z - c.pos.z) * (far ? 1 : k); c.yaw += turnTo(c.yaw, q.yaw) * k;
    this.body.want.key = this.state === 'chase' ? 6 : 1.5;
    if (this.state === 'spring' && this.t > 0.2 && !this.hidden() && Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < 2.8 && p.pos.y < F + 3) this.grab();
    if (this.state === 'flee' && this.t > 3.5) { this.state = 'off'; c.show(false); }
  }

  constructor(private run: Run, place: GiantScene, private size: Size) {
    this.body = new CatBody(run, place);
    this.body.show(false);
    this.body.onStep = () => run.sfx('slam', { x: this.body.pos.x, y: F, z: this.body.pos.z, pitch: -9, vol: this.state === 'chase' ? 0.22 : 0.13 });
    this.hides = run.map.all('hide');
  }

  /** On its rounds, from the far side. */
  begin(on: boolean): void {
    this.gone = !on; this.north = false; this.caught = 0;
    this.body.show(on);
    if (!on) { this.state = 'off'; return; }
    this.survey();
    // (in full view as you come in: across the rug behind the first hiding place, and round it)
    this.body.put(82, F, 60, 1.6);
    this.enter('round'); this.way = 2; this.lost = 6; this.past = 0;
    this.run.sfx('roar', { x: 82, y: F + 6, z: 60, pitch: 3, vol: 0.45 });
  }
  private enter(s: State): void {
    this.state = s; this.t = 0;
    const w = this.body.want;
    w.crouch = 0; w.reach = 0; w.shake = 0; w.jaw = 0; w.paw = 0; w.rear = 0; w.lie = 0; w.ears = s === 'chase' ? 0.8 : 0; w.lids = s === 'round' ? 0.3 : 0.02; w.tail = s === 'chase' ? 0.1 : 0.5; w.key = s === 'chase' ? 6 : 1.5;
  }

  // --- finding its way ----------------------------------------------------------------------------

  private cell(x: number, z: number): number { const i = Math.floor(x) - X0, k = Math.floor(z) - Z0; return i < 0 || k < 0 || i >= W || k >= D ? -1 : k * W + i; }
  /** Where can it stand? (after something has fallen, again) */
  survey(): void {
    const w = this.run.world, raw = this.list;
    for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) { let s = 0; for (let y = 0; y < 3 && !s; y++) if (w.isSolidAt(X0 + i, F + y, Z0 + k)) s = 1; raw[k * W + i] = s; }
    // (whatever is solid keeps its body off all round; only the rim of it has to be drawn wider)
    const r = Math.ceil(GIRTH), out = this.solid;
    for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) out[k * W + i] = i < 2 || k < 2 || i >= W - 1 || k >= D - 1 || raw[k * W + i] ? 1 : 0;
    for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) {
      const c = k * W + i;
      if (!raw[c] || (i > 0 && i < W - 1 && k > 0 && k < D - 1 && raw[c - 1] && raw[c + 1] && raw[c - W] && raw[c + W])) continue;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (i + a >= 0 && k + b >= 0 && i + a < W && k + b < D && Math.hypot(a, b) <= GIRTH) out[(k + b) * W + i + a] = 1;
    }
  }
  /** The free cell nearest a place on its own side. */
  private free(x: number, z: number): number {
    let best = -1, d = 1e9;
    for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) {
      const o = k * W + i;
      if (this.solid[o] || (Z0 + k < WALL) !== this.north) continue;
      const l = (X0 + i + 0.5 - x) ** 2 + (Z0 + k + 0.5 - z) ** 2;
      if (l < d) { d = l; best = o; }
    }
    return best;
  }
  private flood(x: number, z: number): void {
    const f = this.far, q = this.list;
    f.fill(-1);
    const s = this.free(x, z);
    if (s < 0) return;
    this.goal.x = X0 + s % W + 0.5; this.goal.z = Z0 + Math.floor(s / W) + 0.5;
    let a = 0, b = 0;
    f[s] = 0; q[b++] = s;
    while (a < b) { const c = q[a++], i = c % W, n = f[c] + 1; if (i > 0 && !this.solid[c - 1] && f[c - 1] < 0) { f[c - 1] = n; q[b++] = c - 1; } if (i < W - 1 && !this.solid[c + 1] && f[c + 1] < 0) { f[c + 1] = n; q[b++] = c + 1; } if (c >= W && !this.solid[c - W] && f[c - W] < 0) { f[c - W] = n; q[b++] = c - W; } if (c < W * (D - 1) && !this.solid[c + W] && f[c + W] < 0) { f[c + W] = n; q[b++] = c + W; } }
  }
  /** Go toward a place; true when as near as it gets. */
  private walk(x: number, z: number, v: number, dt: number): boolean {
    const p = this.body.pos;
    if ((this.plan -= dt) <= 0) { this.plan = 0.3; this.flood(x, z); }
    const c = this.cell(p.x, p.z);
    let tx = this.goal.x, tz = this.goal.z, l = Math.hypot(tx - p.x, tz - p.z);
    if (l < 0.8) return true;
    if (c >= 0) {
      // two cells ahead on the way down
      let o = c, first = c;
      for (let n = 0; n < 3; n++) { let best = o, d = this.far[o] < 0 ? 1e9 : this.far[o]; for (const [a, b] of AROUND) { const q = o + a + b * W; if (q < 0 || q >= W * D || this.solid[q] || this.far[q] < 0 || this.far[q] >= d) continue; if (a && b && (this.solid[o + a] || this.solid[o + b * W])) continue; d = this.far[q]; best = q; } o = best; if (!n) first = o; }
      if (this.jam > 0) { this.jam -= dt; o = first; }
      if (this.far[c] < 0) { const q = this.free(p.x, p.z); if (q >= 0 && q !== c) { tx = X0 + q % W + 0.5; tz = Z0 + Math.floor(q / W) + 0.5; } else return true; } else if (o !== c) { tx = X0 + o % W + 0.5; tz = Z0 + Math.floor(o / W) + 0.5; } 
    }
    l = Math.hypot(tx - p.x, tz - p.z) || 1;
    const off = this.body.turn(this.body.toward(tx, tz), v > 5 ? 5 : 2.6, dt), k = Math.max(0.12, Math.cos(off)) * v * dt;
    const nx = p.x + (tx - p.x) / l * Math.min(k, l), nz = p.z + (tz - p.z) / l * Math.min(k, l), was = c >= 0 && !!this.solid[c];
    const ok = (x: number, z: number): boolean => { const n = this.cell(x, z); return n >= 0 && (was || !this.solid[n]); };
    if (ok(nx, nz)) { p.x = nx; p.z = nz; } else { this.jam = 0.5; if (ok(nx, p.z)) p.x = nx; else if (ok(p.x, nz)) p.z = nz; else { const s = 0.5 * dt * v; p.x += (X0 + c % W + 0.5 - p.x) * s; p.z += (Z0 + Math.floor(c / W) + 0.5 - p.z) * s; } }
    return false;
  }

  // --- what it sees ------------------------------------------------------------------------------------

  /** Under something, small: it doesn't know you are there. */
  hidden(p: Prey = this.run.player as unknown as Prey): boolean {
    const w = this.run.world;
    if (p.size === 1) return false;
    for (let y = 1; y < 4; y++) if (w.isSolidAt(Math.floor(p.pos.x), Math.floor(p.pos.y) + y, Math.floor(p.pos.z))) return true;
    return false;
  }
  private sees(): boolean {
    if (this.easy) return false;
    const p = this.prey, c = this.body, dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, l = Math.hypot(dx, dz);
    if (p.dead || (p as { untouchable?: boolean }).untouchable || this.hidden(p) || l > (p.size < 1 ? 13 : 30) || p.pos.x < 41 || p.pos.z > 76) return false;
    if (l > 6 && Math.abs(turnTo(c.yaw, c.toward(p.pos.x, p.pos.z))) > 1.15) return false;
    if ((p.pos.z < WALL) !== this.north) return false;
    const ey = F + 7.4, ex = c.pos.x + dx / (l || 1) * 3, ez = c.pos.z + dz / (l || 1) * 3, ty = p.pos.y + (this.run.party ? 1.62 * p.size : this.run.player.eyeHeight()) * 0.9, vx = p.pos.x - ex, vy = ty - ey, vz = p.pos.z - ez, d = Math.hypot(vx, vy, vz) || 1;
    const hit = this.run.world.raycast(ex, ey, ez, vx / d, vy / d, vz / d, d);
    return !hit || hit.dist > d - 0.4;
  }

  /** Something came down here: on it? */
  bonk(b: [number, number, number, number, number, number], t: TowerThing): void {
    this.survey();
    if (this.state === 'off' || (this.run.party && !this.run.party.leads)) return;
    const p = this.body.pos, m = 2.6, on = p.x > b[0] - m && p.x < b[3] + m && p.z > b[2] - 4.5 && p.z < b[5] + 4.5;
    if (t.def.id === 'lane') { if (on || this.state === 'lane' || this.state === 'wiggle' || this.state === 'spring') this.stars(); this.flee(); return; } // (that shuts the lane: with nobody under it too)
    if (!on || this.state === 'over') return;
    this.stars();
    this.enter('dazed');
  }
  /** You grew between its legs, or came down on it full size: that sits it down for a while. */
  tripped(r: number): boolean {
    const p = this.run.player.pos, c = this.body.pos;
    if (this.gone || this.state === 'off' || this.state === 'over' || this.state === 'dazed' || this.state === 'flee' || Math.hypot(p.x - c.x, p.z - c.z) > r || Math.abs(p.y - F) > 4) return false;
    this.tripped_++;
    if (this.run.party && !this.run.party.leads) { this.run.party.level('trip'); this.state = 'dazed'; this.t = 0; } else this.enter('dazed');
    this.stars();
    this.run.level.manner.quake(c.x, F, c.z, 1, 4); ring(c.x, F, c.z, 4); this.run.shake(0.3, 0.16);
    return true;
  }
  /** how often (for the hints and the tests) */
  tripped_ = 0;
  private stars(): void {
    this.hits++;
    const v = this.body.spot('head', 0, 14, 0);
    this.run.sfx('roar', { x: v.x, y: v.y, z: v.z, pitch: 6, vol: 0.5 }); this.run.sfx('block', { x: v.x, y: v.y, z: v.z });
    for (let i = 0, n = particles.amount(26); i < n; i++) { const u = i / n * 6.283; particles.add({ kind: P.PIXEL, x: v.x + Math.cos(u), y: v.y + 0.6, z: v.z + Math.sin(u), vx: Math.cos(u) * 5, vy: 2 + Math.random() * 2, vz: Math.sin(u) * 5, life: 0.7, size: 0.11, grow: 0.02, r: 0.9, g: 0.765, b: 0.32, lit: LIT.SELF, drag: 2, grav: 5, outT: 0.3 }); }
  }
  private flee(): void { this.gone = true; this.enter('flee'); this.body.want.ears = 1; }

  /** It has you. */
  private grab(): void {
    const p = this.run.player;
    if (p.dead || p.untouchable || this.gone || this.hold?.()) return;
    this.caught++;
    this.run.sfx('hitHeavy', { pitch: 0 }); this.run.shake(0.4, 0.3);
    this.run.ui.say(this.cornered ? m('Caught! Run past the tower, grow, turn round and push it') : m('Caught! It dropped you back at a hiding place'), 2.6);
    let best: Spot | null = null, d = 1e9;
    for (const h of this.hides) { if ((h.z < WALL) !== this.north && !(h.x < 60 && h.z < WALL)) continue; const l = Math.hypot(h.x - p.pos.x, h.z - p.pos.z) + (Math.hypot(h.x - this.body.pos.x, h.z - this.body.pos.z) < 4 ? 6 : 0); if (l < d) { d = l; best = h; } }
    if (!best) return;
    const at = best;
    this.size.set(0.25); this.size.held = true;
    const to = this.ahead?.();
    this.run.back({ x: at.x, y: at.y, z: at.z, yaw: to ? Math.atan2(at.x - to.x, at.z - to.z) : p.yaw }, 3);
    if (this.run.party && !this.run.party.leads) { this.run.party.level('got'); this.state = 'miss'; this.t = 0; } else { if (this.run.party) this.body.pos.y = F; this.enter('miss'); this.lost = 3; }
    window.setTimeout(() => { this.size.held = false; }, 500);
  }

  // --- each frame --------------------------------------------------------------------------------------------

  update(dt: number, fighting: boolean): void {
    if (this.state === 'off') return;
    const party = this.run.party; if (party && dt > 0 && party.leads) this.choose(dt);
    const c = this.body, me = this.run.player, p = this.prey, w = c.want, pd = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    if (dt <= 0) return;
    this.t += dt; this.lost = Math.max(0, this.lost - dt);
    this.head.x = c.pos.x; this.head.y = F + 7; this.head.z = c.pos.z;
    // (out of its sight you get your breath back)
    if (this.hidden() && !me.dead && me.hp < 12) me.hp = Math.min(12, me.hp + dt * 0.7);
    if (party) {
      if (party.leads && party.with && ((this.toldT -= dt) <= 0 || this.said !== this.state)) { this.toldT = 0.1; this.said = this.state; party.level('h', this.tell()); }
      if (!party.leads) { this.follow(dt); this.shove(dt); c.update(dt); return; }
    }
    const inFort = p.pos.x < 60.5 && p.pos.z < 54.5 && p.pos.z > 34, side = (p.pos.z < WALL && !inFort) || (!!party && this.easy && p.pos.x > 88 && p.pos.z < 66); // (with friends it may have been drawn over there while you ran for the lane)
    // it keeps to your side of the wall, over the top of it
    if (!this.gone && side !== this.north && !inFort && !p.dead && (this.state === 'round' || this.state === 'watch' || this.state === 'chase' || this.state === 'paw')) { this.leap(side); }
    if (party && p.dead && (this.state === 'crouch' || this.state === 'wiggle' || this.state === 'chase')) { this.enter('round'); this.lost = 1; }
    switch (this.state) {
      case 'round': {
        if (this.easy && this.north && p.pos.x > 88 && p.pos.z > 46.5 && !p.dead) { this.enter('lane'); this.run.sfx('roar', { x: c.pos.x, y: F + 6, z: c.pos.z, pitch: 3, vol: 0.6 }); this.run.ui.say(m('It\'s seen you. Run!'), 1.6); break; }
        const l = this.north ? (this.easy ? AWAY : NORTH) : SOUTH, [x, z] = l[this.way % l.length];
        if (inFort && !this.north) { // it sits down by the fort and looks in over the wall
          if (this.walk(54, 58.5, 3.4, dt)) { c.turn(0.1, 2, dt); w.lookX = -0.2; this.enter('watch'); }
          break;
        }
        if (this.walk(x, z, this.hidden(p) && pd < 12 ? 5 : 3.6, dt)) { this.way++; this.plan = 0; }
        w.lookY = Math.sin(this.t * 0.8) * 0.7; w.lookX = -0.15;
        if (this.lost <= 0 && this.sees()) { this.enter('notice'); this.run.sfx('warnPurr', { x: c.pos.x, y: F + 6, z: c.pos.z, vol: 0.9 }); }
        break;
      }
      case 'watch':
        c.watch(p.pos.x, p.pos.y, p.pos.z); c.turn(c.toward(p.pos.x, p.pos.z), 1.2, dt); w.tail = 0.5 + Math.sin(this.t * 2) * 0.3;
        if (fighting) w.lids = 0.02;
        if (!inFort) this.enter('round');
        break;
      case 'notice':
        c.watch(p.pos.x, p.pos.y, p.pos.z); c.turn(c.toward(p.pos.x, p.pos.z), 2.4, dt); w.ears = 0.3; w.tail = 1; w.crouch = 0.25;
        if (this.t > 1) this.enter('chase');
        break;
      case 'chase': {
        c.watch(p.pos.x, p.pos.y, p.pos.z);
        if (p.pos.x > 88 && this.north && p.pos.z > 49) { this.enter('lane'); break; }
        const there = this.walk(p.pos.x, p.pos.z, 7, dt);
        if (there && pd > 7.5 && this.t > 2.5) { this.enter('round'); this.lost = 3; break; } // (it can't get at you there)
        if (this.hidden(p) || !this.sees()) { if (there || this.t > 5) { if (this.hidden(p) && pd < 9) this.enter('paw'); else { this.enter('round'); this.lost = 1.5; } } } else {
          if (!there) this.t = Math.min(this.t, 2);
          if (pd < 7.5 && Math.abs(turnTo(c.yaw, c.toward(p.pos.x, p.pos.z))) < 0.5) { this.enter('crouch'); this.run.blows.warn('pounce', { from: this.head, secs: 0.85, hint: m('Shrink and get under something, or step aside') }); }
        }
        break;
      }
      case 'crouch': // gathers itself: half a second to get out of the way
        c.turn(c.toward(p.pos.x, p.pos.z), this.t < 0.4 ? 4 : 0.4, dt); w.crouch = 1; w.shake = 1; w.ears = 1; w.tail = 0.1; w.reach = -0.6;
        if (this.t > 0.62) this.spring(p.pos.x, p.pos.z, 9, 0.5);
        break;
      case 'spring': this.flies(dt, 2.2); break;
      case 'miss': w.crouch = 0.3; if (this.t > 1.1) { this.enter(this.lost > 0 ? 'round' : 'chase'); this.plan = 0; } break;
      case 'paw': // feels about under it
        c.turn(c.toward(p.pos.x, p.pos.z), 3, dt); w.crouch = 0.9; w.lookX = -0.8; w.lookY = 0; w.paw = 0.6 + 0.4 * Math.sin(this.t * 7);
        if (Math.floor(this.t * 1.1) !== Math.floor((this.t - dt) * 1.1)) this.run.sfx('swish', { x: c.pos.x, y: F, z: c.pos.z, pitch: -4, vol: 0.7 });
        if (!this.hidden(p) && this.sees()) this.enter('chase'); else if (this.t > 3.4) { this.fooled++; this.lost = 3; this.enter('round'); this.way++; this.plan = 0; }
        break;
      case 'dazed': w.crouch = 0.8; w.lids = 0.6; w.ears = 1; w.lookY = Math.sin(this.t * 6) * 0.4; w.lookX = -0.3; if (this.t > 5.5) { this.enter('round'); this.plan = 0; this.lost = 1; } break;
      case 'over': this.flies(dt, 0); break;
      case 'lane': { // you ran into the lane: it comes to the mouth of it
        const x = 92, z = 47;
        c.watch(p.pos.x, p.pos.y, p.pos.z); w.ears = 0.8;
        if (this.walk(x, z, 8, dt) || (Math.abs(c.pos.x - x) < 2.6 && c.pos.z > 44)) { this.enter('wiggle'); this.run.sfx('warnPurr', { x: c.pos.x, y: F + 3, z: c.pos.z }); }
        if (p.pos.z < 45) this.enter(this.easy ? 'round' : 'chase');
        break;
      }
      case 'wiggle':
        c.turn(c.toward(p.pos.x, p.pos.z), 3, dt); w.crouch = 1; w.shake = 1; w.ears = 1; w.reach = -0.8; w.tail = 0.2;
        this.past = p.pos.z > 60.8 ? this.past + dt : 0;
        if (this.hold?.()) { this.past = Math.min(this.past, 3.4); this.t = Math.min(this.t, 8); }
        if (this.past > 4 || this.t > 9) this.spring(p.pos.x, Math.min(p.pos.z, 64), 16, 0.6);
        break;
      case 'flee': { // under the bed with it
        w.key = 9;
        if (this.t < 0.9) { w.crouch = 1; w.lids = 0.5; w.shake = 1; break; }
        w.lids = 0; w.crouch = 0;
        if (this.t - dt < 0.9) { this.from.x = c.pos.x; this.from.y = F; this.from.z = c.pos.z; this.to.x = 74; this.to.y = F; this.to.z = 35; this.dur = 0.8; }
        const k = Math.min(1, (this.t - 0.9) / 2.6), x = c.pos.x, z = c.pos.z;
        // over the books at the foot of the shelf and away
        c.pos.x = this.from.x + (58 - this.from.x) * k; c.pos.z = this.from.z + (18 - this.from.z) * k; c.pos.y = F + Math.max(0, Math.sin(Math.min(1, Math.max(0, (k - 0.45) / 0.4)) * 3.14)) * 12;
        w.reach = c.pos.y > F + 1 ? 1 : 0;
        c.turn(Math.atan2(x - c.pos.x, z - c.pos.z), 6, dt);
        if (k >= 1) { this.state = 'off'; c.show(false); }
        break;
      }
    }
    this.shove(dt);
    c.update(dt);
  }

  /** nobody stands inside it */
  private shove(dt: number): void {
    const c = this.body, p = this.run.player, pd = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    if (this.state !== 'off' && this.state !== 'spring' && pd < 2.6 && !p.dead && c.pos.y < F + 2 && !this.hidden(p)) { const k = (2.6 - pd) * 6 / (pd || 1); p.vel.x += (p.pos.x - c.pos.x) * k * dt * 8; p.vel.z += (p.pos.z - c.pos.z) * k * dt * 8; }
  }

  private spring(x: number, z: number, far: number, dur: number): void {
    const c = this.body.pos, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, far);
    this.from.x = c.x; this.from.y = c.y; this.from.z = c.z;
    this.to.x = c.x + dx / l * m; this.to.z = c.z + dz / l * m; this.to.y = F; this.dur = dur;
    this.enter('spring'); this.body.want.reach = 1; this.body.want.jaw = 0.9; this.body.want.ears = 1;
    this.run.sfx('dive', { x: c.x, y: c.y, z: c.z });
  }
  /** Over the wall, to the other half of the rug. */
  private leap(north: boolean): void {
    const c = this.body.pos;
    this.north = north;
    const to = north ? [76, 36] : [76, 60];
    this.from.x = c.x; this.from.y = c.y; this.from.z = c.z; this.to.x = to[0]; this.to.y = F; this.to.z = to[1]; this.dur = 1.15;
    this.enter('over'); this.body.want.reach = 1; this.way = 1; this.plan = 0;
    this.run.sfx('dive', { x: c.x, y: c.y, z: c.z });
  }
  private flies(dt: number, reach: number): void {
    const c = this.body, k = Math.min(1, this.t / this.dur), p = this.run.player, q = this.prey;
    const x = this.from.x + (this.to.x - this.from.x) * k, z = this.from.z + (this.to.z - this.from.z) * k;
    c.turn(Math.atan2(this.from.x - this.to.x, this.from.z - this.to.z), 9, dt);
    c.pos.x = x; c.pos.z = z; c.pos.y = F + Math.sin(k * Math.PI) * (this.state === 'over' ? 13 : 1.8);
    if (reach > 0 && k > 0.45 && !this.hidden() && Math.hypot(p.pos.x - x, p.pos.z - z) < reach + 0.6 && p.pos.y < F + 3) { this.grab(); return; }
    if (k < 1) return;
    c.pos.y = F;
    this.run.sfx('slam', { x, y: F, z, pitch: -7, vol: 0.7 }); this.run.shake(0.25, 0.14); this.run.level.manner.quake(x, F, z, 1, 3.4); ring(x, F, z, 3.4);
    const was = this.state;
    this.enter(was === 'over' ? 'round' : 'miss');
    if (was === 'over') { this.lost = 1.6; }
    if (was === 'spring' && q.pos.z > 49 && q.pos.x > 88 && this.north) { c.pos.x = Math.min(c.pos.x, 92.5); this.enter('lane'); c.pos.z = Math.min(c.pos.z, 52); }
  }
  dispose(): void { this.body.dispose(); }
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
const NOBODY: Prey = { pos: { x: 70, y: F, z: 200 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, up: 1, onGround: true, dead: true, size: 1 };
const AROUND: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
