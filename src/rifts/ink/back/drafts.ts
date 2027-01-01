// The scrap heap's own: dragons the Hand drew and threw away. They are chalk, so
// blows glance off them, but ink in the face takes the lines out of them and
// down they come. Their rush along the whole floor can't be stepped out of:
// either throw ink at the head as it comes, or take the floor from under your
// feet and let it pass over you; the floor lifts you up again. Where one comes
// down in a pit, the floor that comes back throws it out.
//   1 one of them     2 two, turn about, and their spittle eats the floor
//   3 three, and two of them at a time

import { clamp01, damp, easeOut } from '../../../engine/ease';
import { m, type Msg } from '../../../i18n';
import type { RiftSfx } from '../../audio';
import type { Actor, Kind } from '../../run/Actors';
import type { RiftBoss } from '../../run/Boss';
import { Body, GAP, NODES } from '../dragonModel';
import { splash } from '../foes';
import { uOf, WALK } from '../scroll';
import type { Back } from './level';
import { HEAP, sx } from './sheet';

const AIM = 1.15, RUSH = 19, HIGH = 0.9, STUCK = 1.7, DOWN = 3, HARDER = 1.35;
const TEACH: Msg = m('Ink its face, or ink away the floor and drop underneath');
type Move = 'off' | 'enter' | 'swim' | 'aim' | 'rush' | 'high' | 'stoop' | 'stuck' | 'down' | 'calm';
interface Draft { body: Body; bit: Actor | null; i: number; hp: number; max: number; state: Move; t: number; x: number; y: number; z: number; dir: number; size: number; seed: number; pit: boolean; hit: number; got: number; to: number }
const LIFE = [[90], [75, 75], [60, 60, 60]];
const TITLES: Msg[] = [m('The first draft'), m('Two more, and they\'re cross'), m('Here they all come')];
const place: Kind['model'] = (k) => { k.bone('root', null, 0, 0, 0); k.box('root', 0, 0, 0, 0.1, 0.1, 0.1, '#1b1a1e'); return { legLen: 1 }; };

export class Drafts implements RiftBoss {
  readonly name = m('The Drafts');
  readonly maxHp = LIFE.flat().reduce((a, b) => a + b, 0);
  phase = 0;
  readonly spent = false;
  omen = 0;
  readonly pos = { x: 0, y: -100, z: WALK };
  readonly log = { rushes: 0, passed: 0, faced: 0, stoops: 0, hits: 0, flung: 0 };
  /** beaten, and at peace */
  done = false;
  private list: Draft[] = [];
  private wait = 0;
  private time = 0;
  private hitAt = -9;
  private last: Move = 'stoop';
  private warm = 1.5;
  /** the last ink thrown: for a moment a head may still run into it */
  private wet = { x: 0, y: 0, rx: 0, ry: 0, t: 9 };

  constructor(private lv: Back) {
    for (let i = 0; i < 3; i++) {
      const size = 0.62 - i * 0.05, body = new Body(lv.host, size, false, true);
      body.legs = i !== 0; body.plain = true;
      this.list.push({ body, bit: null, i, hp: 0, max: 1, state: 'off', t: 0, x: 0, y: -100, z: WALK, dir: 1, size, seed: i * 2.1, pit: false, hit: 0, got: 0, to: 0 });
    }
  }
  private get run(): Back['host'] { return this.lv.host; }
  private get bag(): Record<string, number> { return (this.run.save.bag ??= {}); }
  get fighting(): boolean { return this.phase > 0 && !this.done; }
  get again(): boolean { return !!this.bag.met; }
  sealed(): void { /* nobody catches these */ }
  get hp(): number { let n = 0; for (let k = this.phase; k < 3; k++) n += LIFE[k].reduce((a, b) => a + b, 0); if (this.phase) { let up = 0; for (const d of this.list) up += Math.max(0, d.hp); n += up || (this.done ? 0 : LIFE[this.phase - 1].reduce((a, b) => a + b, 0)); } return n; } // (between two stages the next ones are still on their way)
  private sfx(d: Draft, name: RiftSfx, pitch = 0, vol = 1): void { this.run.sfx(name, { x: d.x, y: d.y, z: WALK, pitch, vol }); }
  private enter(d: Draft, s: Move): void { d.state = s; d.t = 0; }

  // --- coming and going --------------------------------------------------------------------------

  begin(): void {
    this.phase = 0; this.omen = 0; this.wait = 0;
    this.done = !!this.bag.paid;
    for (const d of this.list) { d.bit = null; d.hp = 0; d.body.colour.fill(0); d.body.headColour = 0; this.enter(d, this.done ? 'calm' : 'off'); if (this.done) this.lay(d, sx((HEAP.s0 + HEAP.s1) / 2) + d.i * 6 - 6, HEAP.y + 7, 2); else if (this.warm <= 0) d.body.root.visible = false; }
    this.wet.t = 9;
  }
  /** All of it where it starts from, hidden. */
  private lay(d: Draft, x: number, y: number, z: number): void {
    d.x = x; d.y = y; d.z = z;
    const a = d.body.at;
    for (let i = 0; i < NODES; i++) { a[i * 3] = x + i * GAP * d.size; a[i * 3 + 1] = y; a[i * 3 + 2] = z; }
  }
  private meet(): void {
    this.phase = Math.min(3, 1 + (this.bag.stage ?? 0));
    this.bag.met = 1;
    this.call(); this.run.stage({ title: TITLES[this.phase - 1], at: { x: sx((HEAP.s0 + HEAP.s1) / 2), y: HEAP.y + 5, z: 3 }, far: 22, high: 3 });
  }
  /** Those of this stage climb out of the heap. */
  private call(): void {
    LIFE[this.phase - 1].forEach((hp, i) => {
      const d = this.list[(i + this.phase - 1) % 3];
      d.hp = d.max = hp; d.got = 0;
      this.lay(d, sx(HEAP.s1 + 9 + i * 3), HEAP.y - 7 - i * 5, 3); this.enter(d, 'enter');
      const kind: Kind = { id: 'draft', hp: 9999, box: { w: 2, h: 2 }, weight: 1, speed: 0, flies: true, open: true, model: place, burst: 0xe9e6dc,
        think: (o) => { o.vel.x = o.vel.y = o.vel.z = 0; }, pose: () => { /* it is only a place */ }, guard: (o, dmg) => this.guard(d, o, dmg) };
      const b = this.run.actors.add(kind, d.x, -60, WALK); b.awake = true; b.n.dragon = 1; b.group.visible = false; d.bit = b;
    });
    this.wait = 1.6;
  }

  private open(d: Draft): boolean { return d.state === 'stuck' || d.state === 'down'; }
  private guard(d: Draft, o: Actor, dmg: number): number {
    if (d.hp <= 0 || !this.open(d)) { if (d.state === 'rush' || d.state === 'stoop') { this.sfx(d, 'block', 5, 0.5); o.flash = 0; } return 0; }
    if (this.time - this.hitAt < 0.06) return 0;
    this.hitAt = this.time; this.log.hits++;
    if (d.state === 'down') dmg *= HARDER;
    this.hurt(d, dmg);
    o.flash = 0;
    if (++d.got % 5 === 4 && this.lv.ink < this.lv.full) this.lv.ink++;
    return Math.min(dmg, 1);
  }
  /** Your own dragon goes through them: they feel it, but it sends nobody home. */
  jar(share: number): void {
    for (const d of this.list) {
      if (d.hp <= 0 || d.state === 'enter' || d.state === 'calm' || d.state === 'off') continue;
      const v = Math.min(share * d.max, d.hp - 2);
      if (v < 1) continue;
      d.hp -= v; d.hit = 1; splash(d.x, d.y, 10);
      this.run.host.entities.onPlayerHit?.({ x: d.x, y: d.y + 1, z: WALK }, Math.round(v), true, false);
    }
  }
  private hurt(d: Draft, dmg: number): void {
    d.hp = Math.max(0, d.hp - dmg); d.hit = 1;
    splash(d.x, d.y, 4);
    if (d.hp > 0) return;
    // it has had enough: it goes up behind the picture and stays there
    this.sfx(d, 'camp', 4, 0.8); this.run.shake(0.3, 0.12);
    this.enter(d, 'calm'); d.body.colour.fill(0); d.body.headColour = 0; if (d.bit) d.bit.pos.y = -60;
    if (this.list.some((o) => o.hp > 0)) return;
    if (this.phase < 3) {
      this.bag.stage = this.phase; this.phase++;
      const p = this.run.player; p.hp = Math.min(20, p.hp + 8);
      this.wait = 9;
      this.run.stage({ title: TITLES[this.phase - 1], at: { x: sx((HEAP.s0 + HEAP.s1) / 2), y: HEAP.y + 5, z: 3 }, far: 22, high: 3, act: () => this.call() });
      return;
    }
    this.done = true; this.bag.stage = 0;
    this.run.blows.clear(); this.lv.blots.clear();
    this.lv.won();
  }

  /** Ink came down at x, y: the head it reaches loses its lines. */
  inked(x: number, y: number, rx: number, ry: number): void { Object.assign(this.wet, { x, y, rx, ry, t: 0 }); this.wash(); }
  private wash(): void {
    const { x, y, rx, ry } = this.wet;
    for (const d of this.list) {
      if (d.hp <= 0 || !['aim', 'rush', 'high', 'stoop'].includes(d.state) || Math.abs(d.z - WALK) > 3) continue;
      const u = (d.x - x) / (rx + 1), v = (d.y - y) / (ry + 1);
      if (u * u + v * v > 1) continue;
      this.log.faced++;
      this.run.blows.off(d.state === 'aim' || d.state === 'rush' ? `rush${d.i}` : `stoop${d.i}`);
      this.fall(d);
      if (this.lv.ink < this.lv.full) this.lv.ink++;
    }
  }
  private fall(d: Draft): void {
    this.enter(d, 'down'); d.got = 0; d.pit = false;
    for (let i = 0; i < NODES; i++) d.body.colour[i] = i < 12 ? 1 : 0;
    this.sfx(d, 'impact', 3); this.run.shake(0.35, 0.18); this.run.punch(0, -5);
    splash(d.x, d.y, 20);
  }
  /** Where a throw goes that nobody aims. */
  nearest(x: number, y: number, out: { u: number; y: number }): boolean {
    let best = 9;
    for (const d of this.list) { if (d.hp <= 0 || !['aim', 'rush', 'high', 'stoop'].includes(d.state)) continue; const l = Math.hypot(d.x - x, d.y - y); if (l < best) { best = l; out.u = uOf(d.x); out.y = d.y; } }
    return best < 9;
  }

  // --- each frame ---------------------------------------------------------------------------------------

  update(dt: number, real: number): void {
    const run = this.run, p = run.player, lv = this.lv;
    this.time += dt;
    if ((this.wet.t += dt) < 0.4 && this.phase) this.wash();
    if (this.warm > 0) { this.warm -= real; if (this.warm <= 0) for (const d of this.list) if (d.state === 'off') d.body.root.visible = false; }
    if (!this.done && this.phase === 0) {
      if (run.part !== 3) return;
      this.omen = clamp01((lv.s - HEAP.s0 + 12) / 13);
      if (lv.s > HEAP.s0 + 4 && !p.dead && Math.abs(p.pos.y - HEAP.y) < 3) this.meet();
      return;
    }
    if (this.fighting && !run.show.on) {
      // nobody leaves while it lasts
      const a = sx(HEAP.s0), b = sx(HEAP.s1);
      if (p.pos.x < a) { p.pos.x = a; p.vel.x = Math.max(0, p.vel.x); } else if (p.pos.x > b) { p.pos.x = b; p.vel.x = Math.min(0, p.vel.x); }
      if (!p.dead && (this.wait -= dt) <= 0) this.next();
    }
    let first: Draft | null = null;
    for (const d of this.list) {
      if (d.state === 'off') continue;
      d.body.root.visible = true;
      d.t += dt; d.hit = Math.max(0, d.hit - dt * 5);
      this.move(d, dt);
      this.trail(d);
      d.body.update(real);
      if (d.bit && d.hp > 0) { d.bit.pos.x = d.x; d.bit.pos.y = d.bit.home.y = this.open(d) || d.state === 'rush' || d.state === 'stoop' ? d.y - 1 : -60; d.bit.pos.z = WALK; }
      if (d.hp > 0 && (!first || d.state !== 'swim')) first = d;
    }
    if (first) { this.pos.x = first.x; this.pos.y = first.y; this.pos.z = first.z; }
  }

  /** Whose turn it is, and what they do. */
  private next(): void {
    const free = this.list.filter((d) => d.hp > 0 && d.state === 'swim' && d.t > 0.5), busy = this.list.filter((d) => d.hp > 0 && !['swim', 'enter', 'calm', 'off'].includes(d.state)).length;
    if (!free.length || busy >= (this.phase > 2 ? 2 : 1)) { this.wait = 0.2; return; }
    const p = this.run.player, d = free[(Math.random() * free.length) | 0], rush = this.last !== 'aim';
    this.last = rush ? 'aim' : 'high';
    this.enter(d, this.last);
    const mid = sx((HEAP.s0 + HEAP.s1) / 2);
    if (rush) {
      // from the farther end, so there is time to see it
      const other = this.list.find((o) => o !== d && (o.state === 'aim' || o.state === 'rush'));
      d.dir = other ? -other.dir : p.pos.x > mid ? 1 : -1;
      this.run.blows.warn(`rush${d.i}`, { from: d, secs: AIM, lasts: 2.4, trick: true, hint: TEACH });
      this.sfx(d, 'roar', 5, 0.7);
    } else { this.run.blows.warn(`stoop${d.i}`, { from: d, secs: HIGH + 0.2, hint: m('Step aside, then hit it while its head is stuck') }); this.sfx(d, 'warn', 3); }
    this.wait = (rush ? 3.4 : 2.9) - this.phase * 0.45;
  }

  private to(d: Draft, x: number, y: number, z: number, k: number, dt: number): void { d.x = damp(d.x, x, k, dt); d.y = damp(d.y, y, k, dt); d.z = damp(d.z, z, k, dt); }
  /** the floor under it: a pit while the drawing there is gone */
  private floor(x: number): number { const u = uOf(x), l = this.lv.lines.named('slab').find((q) => u > q.p.u0 - 0.5 && u < q.p.u1 + 0.5); return l && l.left > 0 ? HEAP.y - HEAP.deep : HEAP.y; }

  private move(d: Draft, dt: number): void {
    const p = this.run.player, t = d.t, a = this.time * (0.7 + d.i * 0.07) + d.seed, y = HEAP.y, mid = sx((HEAP.s0 + HEAP.s1) / 2), b = d.body;
    b.jaw = damp(b.jaw, d.state === 'rush' || d.state === 'aim' ? 1 : this.open(d) ? 0.5 + 0.3 * Math.sin(t * 9) : 0.15, 9, dt);
    switch (d.state) {
      case 'enter':
        this.to(d, mid + 12 - t * 12, y + 8 + Math.sin(t * 2) * 2, 2, 3, dt);
        if (t > 1.7) this.enter(d, 'swim');
        break;
      case 'swim': case 'calm': {
        // over and behind the picture, round and round one another
        const w = d.state === 'calm' ? 13 : 15, up = d.state === 'calm' ? 7.5 : 8.5;
        this.to(d, mid + Math.sin(a) * w, y + up + Math.sin(a * 2.3) * 1.6 + d.i * 0.8, 1.5 + Math.cos(a) * 2.2, d.state === 'calm' ? 1.4 : 2.6, dt);
        if (d.state === 'swim' && this.phase > 1 && t > 1.2 && !p.dead && this.floor(p.pos.x) === HEAP.y) { d.t = 0.6 - Math.random() * 2; this.lv.blots.lob(d.x, d.y, p.pos.x + p.vel.x * 0.4, p.pos.y + 0.5, 2, 1.05); this.sfx(d, 'swish', 7, 0.5); }
        break;
      }
      case 'aim': {
        const x = d.dir > 0 ? sx(HEAP.s0 - 5) : sx(HEAP.s1 + 5);
        this.to(d, x - d.dir * easeOut(t / AIM) * 1.5, y + 1.5, WALK, 6, dt);
        if (t > AIM) { d.x = x; d.y = y + 1.5; d.z = WALK; d.got = 0; this.enter(d, 'rush'); this.log.rushes++; this.sfx(d, 'dive', -4); this.run.shake(0.4, 0.1); }
        break;
      }
      case 'rush': {
        const was = d.x;
        d.x += d.dir * RUSH * dt; d.y = damp(d.y, y + 1.4, 8, dt); d.z = WALK;
        // (low as the floor and higher than a jump: whoever is down in a pit is under it)
        if (!d.got && !p.dead && (p.pos.x - was) * d.dir > -1.2 && (p.pos.x - d.x) * d.dir < 1.2) {
          if (p.pos.y + 1.5 > y - 0.6 && p.pos.y < y + 3.6) { d.got = 1; this.run.strike(6, d.x - d.dir * 2, WALK, 9, undefined, `rush${d.i}`); }
        }
        if (!d.got && (d.x - p.pos.x) * d.dir > 1.5) { d.got = 2; this.log.passed++; }
        if ((d.dir > 0 ? d.x > sx(HEAP.s1 + 7) : d.x < sx(HEAP.s0 - 7))) { this.run.blows.off(`rush${d.i}`); this.enter(d, 'swim'); }
        break;
      }
      case 'high':
        if (t < HIGH * 0.7) d.to = p.pos.x + p.vel.x * 0.15;
        this.to(d, d.to, y + 7.5, WALK, 7, dt);
        if (t > HIGH) { this.enter(d, 'stoop'); this.log.stoops++; this.sfx(d, 'dive', 0); }
        break;
      case 'stoop': {
        const f = this.floor(d.x);
        d.y -= (14 + t * 40) * dt; d.x = damp(d.x, d.to, 10, dt); d.z = WALK;
        if (d.y > f + 0.9) break;
        d.y = f + 0.9; d.pit = f < y; d.got = 0;
        if (!p.dead && Math.abs(p.pos.x - d.x) < 1.3 && Math.abs(p.pos.y - f) < 2.4) this.run.strike(4, d.x, WALK, 7, undefined, `stoop${d.i}`);
        splash(d.x, f, 18); this.sfx(d, 'impact', 1); this.run.shake(0.3, 0.16);
        this.enter(d, 'stuck');
        break;
      }
      case 'stuck': case 'down': {
        const f = this.floor(d.x);
        // the floor came back under it
        if (d.pit && f === y) { d.pit = false; this.log.flung++; this.fall(d); d.y = y + 3; this.hurt(d, 16); if (d.hp <= 0) break; }
        d.y = d.state === 'stuck' ? f + 0.9 : damp(d.y, f + 0.95, 7, dt); d.z = damp(d.z, WALK, 9, dt); d.pit = f < y;
        d.x = Math.max(sx(HEAP.s0 + 1.5), Math.min(sx(HEAP.s1 - 1.5), d.x));
        if (d.hit > 0) d.y += Math.sin(this.time * 60) * 0.06 * d.hit;
        b.headColour = d.state === 'down' ? 1 : 0;
        if (t > (d.state === 'down' ? DOWN : STUCK)) { b.colour.fill(0); b.headColour = 0; this.enter(d, 'swim'); this.sfx(d, 'swish', -4); }
        break;
      }
    }
  }
  /** The rest of it comes along behind the head. */
  private trail(d: Draft): void {
    const a = d.body.at, g = GAP * d.size, low = this.open(d) || d.state === 'rush';
    a[0] = d.x; a[1] = d.y; a[2] = d.z;
    for (let i = 1; i < NODES; i++) {
      const k = i * 3, X = a[k] - a[k - 3], Y = a[k + 1] - a[k - 2], Z = a[k + 2] - a[k - 1], l = Math.hypot(X, Y, Z) || 1;
      a[k] = a[k - 3] + X / l * g; a[k + 1] = a[k - 2] + Y / l * g; a[k + 2] = a[k - 1] + Z / l * g;
      if (low && a[k + 2] > WALK - 1.6) a[k + 1] = Math.max(a[k + 1], (d.pit ? HEAP.y - HEAP.deep : HEAP.y) + 0.6);
    }
  }
  dispose(): void { for (const d of this.list) d.body.dispose(); }
}
