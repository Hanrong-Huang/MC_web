// Friends on the same run. Every creature is played by one game, and it hunts
// that game's own player: so whether you got out of the way is decided on your
// own screen. The others see it where that game says it is. Who strikes one
// takes it over on the spot, and has it after them from then on; the large ones
// stay with whoever they are after, and the blows are passed on. Whoever leads
// (Band.leads) says who comes and when. What else a level shares, it says
// itself (Shared).

import { wornBits } from '../../engine/Rattan';
import type { Actor, Hit, Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Pose } from '../../net/protocol';
import { turnTo } from '../../engine/ease';
import type { Band, Told } from './Band';
import { PartyUI } from './PartyUI';

/** What a level shares beyond its creatures. */
export interface Shared {
  /** numbers of a creature that are nobody else's business (instead of PRIVATE) */
  readonly own?: ReadonlySet<string>;
  /** by name, as they are sent */
  readonly kinds: Record<string, Kind>;
  /** each game makes these for itself */
  local(k: Kind): boolean;
  /** the state of things, for somebody who has just come or was away */
  tell(): unknown;
  /** ... taken over from whoever leads */
  take(s: unknown): void;
  /** something of the level's own that somebody told */
  hear(t: Told, from: number): void;
  /** once a frame */
  update(dt: number): void;
  /** does a friend sit on something of the level's? Where that is, from frame to frame */
  seat?(id: number): { x: number; y: number; z: number } | null;
  /** (this game leads now) */
  led(): void;
}

/** A creature that more than one game knows. `owner` plays it (0: it lies there, nobody needs to). */
export interface Tie { id: string; owner: number; /** when it last changed hands */ at: number; snaps: Snap[]; /** last heard of */ seen: number; said: string }
interface Snap { t: number; x: number; y: number; z: number; yaw: number }
type Rec = { x: number; y: number; z: number; v: [number, number, number]; up: 1 | -1; yaw: number; s: string; t: number; n: Record<string, number>; hp: number; st?: number; re?: number; rs?: number; f: number };

/** Another player in here. */
export interface Mate {
  id: number; name: string;
  pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number };
  yaw: number; up: 1 | -1; onGround: boolean; hp: number; dead: boolean;
  /** lies there and can be helped up */
  down: boolean;
  /** in here and seen (not just arriving) */
  here: boolean;
  /** seconds since the last word */
  quiet: number;
  /** 1, or less where one can be small */
  size: number;
}
/** what the creatures and the boss need to know of whoever they are after */
export type Prey = Pick<Mate, 'pos' | 'vel' | 'yaw' | 'up' | 'onGround' | 'dead' | 'size'>;

const DELAY = 0.13, POSE = 0.08, BEAT = 0.1, FULL = 1;
/** nobody takes one over that has just been taken over */
const HELD = 0.45;
/** help: this near, for this long; and how long you lie there at most */
const NEAR = 2.4, HELP = 1.6, LIE = 20;
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** numbers a creature needs only for the next moment */
const PRIVATE = new Set(['plan', 'dir', 'hop', 'lurk', 'blue', 'slide', 'lx', 'lz', 'lu', 'idle', 'jolt']);

/** words that count whichever try they belong to */
const ALWAYS = new Set(['me', 'up', 'wipe', 'ask', 'all', 'hi', 'camp']);

export class Party {
  readonly mates = new Map<number, Mate>();
  /** seconds you have been down (-1: you are not), and how far somebody has got with helping you */
  lying = -1;
  private helped = 0;
  private help = new Map<number, number>();
  private n = 0;
  /** how often everybody began anew: things that are always there are named by it */
  gen = 0;
  private poseT = 0; private beat = 0; private full = 0;
  private held: [number, Told][] | null = null;
  /** everybody begins anew, and the curtain is still down */
  private anew = false;
  private skew: number | null = null;
  private was = true;
  private safeT = 0;
  readonly ui: PartyUI;
  /** (tests) */
  readonly seen = { claims: 0, lost: 0, forwarded: 0, helped: 0, wipes: 0 };

  constructor(readonly run: Run, readonly band: Band, readonly shared: Shared) {
    this.was = band.leads;
    this.ui = new PartyUI(run, this);
    this.crowd();
  }

  /** (what a kind only needs for its next step) */
  private get private(): ReadonlySet<string> { return this.shared.own ?? PRIVATE; }
  get me(): number { return this.band.me; }
  get leads(): boolean { return this.band.leads; }
  /** are there others in here now? */
  get with(): boolean { return this.band.friends.length > 0; }
  /** how many play together, you included */
  get size(): number { let n = 1; for (const m of this.mates.values()) if (m.here) n++; return n; }
  private now(): number { return performance.now() / 1000; }
  /** A clock all of them share (seconds). */
  get clock(): number { return this.now() + (this.skew ?? 0); }

  /** (what is told belongs to one try: once everybody begins anew, words from before no longer count) */
  tell(...t: Told): void { if (!this.anew) this.band.tell(this.gen ? [`${t[0]}#${this.gen}`, ...t.slice(1)] : t); }
  level(...t: Told): void { this.tell('L', ...t); }

  /** Everybody who is up, you first: whom they may be after. */
  standing(): { id: number; p: Prey }[] {
    const l: { id: number; p: Prey }[] = [];
    if (!this.run.player.dead) l.push({ id: this.me, p: this.run.player as unknown as Prey });
    for (const m of this.mates.values()) if (m.here && !m.dead && !m.down) l.push({ id: m.id, p: m });
    return l;
  }
  prey(id: number): Prey { return this.mates.get(id) ?? (this.run.player as unknown as Prey); }

  // --- coming in ------------------------------------------------------------------------------

  /** The run stands. `snap`: how it is going, from whoever leads. */
  begin(snap: unknown): void {
    if (snap) this.take(snap);
    this.band.listen((f, t) => this.hear(f, t), () => this.crowd());
    this.tell('hi');
  }
  /** All there is to know. */
  snapshot(): unknown {
    const l: unknown[] = [];
    for (const a of this.run.actors.list) if (a.net && !a.dead) l.push([a.net.id, this.kindOf(a), a.net.owner, a.maxHp, this.rec(a)]);
    return { part: this.run.part, gen: this.gen, clock: this.clock, a: l, l: this.shared.tell(), hard: [...this.run.hard] };
  }
  private take(raw: unknown): void {
    const s = raw as { part: number; gen: number; clock: number; a: [string, string, number, number, Rec][]; l: unknown };
    if (!s || typeof s !== 'object' || !Array.isArray(s.a)) return;
    const run = this.run;
    this.gen = s.gen; this.skew = s.clock - this.now();
    if (s.part !== run.part) { run.part = s.part; run.actors.clear(); run.level.begin(s.part); }
    for (const a of [...run.actors.list]) if (a.net) run.actors.away(a);
    for (const [id, kind, owner, max, rec] of s.a) this.made(id, kind, owner, max, rec);
    this.shared.take(s.l);
  }

  /** Who is in here has changed. */
  private crowd(): void {
    const on = new Set(this.band.friends.map((f) => f.id));
    for (const f of this.band.friends) if (!this.mates.has(f.id)) this.mates.set(f.id, { id: f.id, name: f.name, pos: { x: 0, y: -99, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, up: 1, onGround: true, hp: 20, dead: false, down: false, here: false, quiet: 0, size: 1 });
    for (const [id, m] of this.mates) if (!on.has(id)) { this.mates.delete(id); this.help.delete(id); this.run.host.friend?.(id, null); this.seen.lost++; if (m.here && this.band.line.open) this.ui.left(m.name); }
    // what a game that is gone played goes to whoever leads
    const lead = this.band.lead;
    for (const a of this.run.actors.list) {
      const t = a.net;
      if (!t || t.owner === 0 || t.owner === this.me || on.has(t.owner)) continue;
      if (a.kind.speed === 0 && a.onGround && !a.n.over) this.own(a, 0); else this.own(a, lead);
    }
    if (this.leads && !this.was) this.shared.led();
    // (the line was down: how do things stand now?)
    if (!this.leads && this.was && this.band.line.open && on.size) this.tell('ask');
    this.was = this.leads;
    if (!on.size && this.lying >= 0) this.lying = LIE;
  }

  // --- the creatures ------------------------------------------------------------------------------

  /** Does this game play it? */
  owns(a: Actor): boolean { const t = a.net; return !t || t.owner === this.me || t.owner === 0; }
  private kindOf(a: Actor): string { for (const k in this.shared.kinds) if (this.shared.kinds[k] === a.kind) return k; return a.kind.id; }
  private find(id: string): Actor | undefined { return this.run.actors.list.find((a) => a.net?.id === id && !a.dead); }
  has(id: string): boolean { return !!this.find(id); }

  /** This game has made one that the others don't know of yet. `id`: it is always there, and everybody has it. */
  add(a: Actor, owner = this.me, id?: string): void {
    if (a.net) return;
    a.net = { id: id ?? `${this.me}.${++this.n}`, owner, at: -9, snaps: [], seen: this.now(), said: '' };
    if (!id && this.with) this.tell('new', a.net.id, this.kindOf(a), owner, a.maxHp, this.rec(a));
    if (owner !== this.me && owner) this.snap(a, a.net);
  }
  private made(id: string, kind: string, owner: number, max: number, rec: Rec): Actor | null {
    const k = this.shared.kinds[kind];
    if (!k || this.has(id)) return null;
    const a = this.run.actors.add(k, rec.x, rec.up > 0 ? rec.y : rec.y + k.box.h, rec.z, rec.up, rec.yaw);
    a.maxHp = max; a.hp = rec.hp;
    a.net = { id, owner, at: -9, snaps: [], seen: this.now(), said: '' };
    this.put(a, rec); this.snap(a, a.net);
    return a;
  }

  private rec(a: Actor): Rec {
    const n: Record<string, number> = {};
    for (const k in a.n) if (!this.private.has(k) && a.n[k]) n[k] = r2(a.n[k]);
    return { x: r2(a.pos.x), y: r2(a.pos.y), z: r2(a.pos.z), v: [r2(a.vel.x), r2(a.vel.y), r2(a.vel.z)], up: a.up, yaw: r2(a.yaw), s: a.state, t: r2(a.t), n, hp: r2(a.hp), ...(a.stun > 0 ? { st: r2(a.stun) } : {}), ...(a.reeling > 0 ? { re: r2(a.reeling) } : {}), ...(a.rest > 0 ? { rs: r2(a.rest) } : {}), f: a.floor };
  }
  private put(a: Actor, r: Rec): void {
    a.pos.x = r.x; a.pos.y = r.y; a.pos.z = r.z; [a.vel.x, a.vel.y, a.vel.z] = r.v;
    a.up = r.up; a.yaw = r.yaw; a.state = r.s; a.t = r.t; a.stun = r.st ?? 0; a.reeling = r.re ?? 0; a.rest = r.rs ?? 0; a.hp = Math.min(a.hp, r.hp);
    (a as { floor: number }).floor = r.f;
    this.num(a, r.n);
  }
  private num(a: Actor, n: Record<string, number>): void { for (const k in a.n) if (!this.private.has(k)) delete a.n[k]; Object.assign(a.n, n); if (!a.n.seed && a.kind.speed) a.n.seed = 1 + Math.random() * 6; }
  private snap(a: Actor, t: Tie): void { t.snaps.length = 0; t.snaps.push({ t: this.now(), x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw }); }

  /** It changes hands. */
  private own(a: Actor, owner: number): void {
    const t = a.net!;
    if (t.owner === owner) return;
    t.owner = owner; t.at = t.seen = this.now(); t.said = '';
    if (owner !== this.me) { this.snap(a, t); this.run.blows.off('blow', a); } else if (a.n.hurl) a.n.hurl = 0; // (whoever flung it up is gone: it just falls)
  }
  /** Have it, now: you struck it, or it goes with you. False when somebody else has just done so. */
  claim(a: Actor, sure = false): boolean {
    const t = a.net;
    if (!t || t.owner === this.me) return true;
    if (!sure && (a.n.hurl || (t.owner && this.now() - t.at < HELD))) return false;
    this.own(a, this.me); this.seen.claims++;
    this.passed(a);
    return true;
  }
  /** Somebody else is to play it. */
  give(a: Actor, to: number): void {
    const t = a.net;
    if (!t || t.owner === to) return;
    this.own(a, to); this.passed(a);
  }
  private passed(a: Actor): void { const t = a.net!; if (this.with) this.tell('own', t.id, t.owner, this.rec(a), this.kindOf(a), a.maxHp); }

  /** A blow on one that another game plays: true or false when all is done about it here, undefined when it is yours to deal with. */
  blow(a: Actor, h: Hit): boolean | undefined {
    if (this.owns(a)) { if (a.net && a.net.owner === 0) this.claim(a); return undefined; }
    if (a.kind.weight < 0.8 && h.from !== 'world' && this.claim(a)) return undefined;
    this.seen.forwarded++;
    this.tell('hit', a.net!.id, h, this.run.player.size);
    // (what comes of it is up to the other game; what it looks like you see at once)
    const dmg = a.kind.guard ? a.kind.guard(a, h.dmg, h) : h.dmg;
    if (dmg <= 0) { a.sore = 0; return false; }
    this.run.great.struck(a, h, dmg);
    a.flash = 1; a.sore = 0; a.held = Math.max(a.held, h.stop ?? 0);
    this.run.host.entities.onPlayerHit?.({ x: a.pos.x, y: a.pos.y + (a.up > 0 ? 0 : a.kind.box.h - 1), z: a.pos.z }, Math.round(dmg * (a.reeling > 0 ? 1.5 : 1)), h.heavy, false);
    return true;
  }
  /** (told by Actors.hit) it lost that much here */
  hurt(a: Actor, dmg: number): void { if (a.net && this.with) this.tell('hurt', a.net.id, r2(dmg)); }
  /** It is gone, and not because its health ran out. */
  gone(a: Actor): void { if (a.net && this.owns(a) && this.with) this.tell('gone', a.net.id); }

  /** A frame of one that another game plays. False: play it yourself. */
  follow(a: Actor, dt: number): boolean {
    const t = a.net;
    if (!t || a.dead) return false;
    if (t.owner === this.me || t.owner === 0) return false;
    a.age += dt; a.t += dt; a.sore += dt;
    a.flash = Math.max(0, a.flash - dt * 6); a.heat = Math.max(0, a.heat - dt * 1.5);
    a.stun = Math.max(0, a.stun - dt); a.reeling = Math.max(0, a.reeling - dt);
    if (a.held > 0) { a.held -= dt; a.sync(dt); return true; }
    const at = this.now() - DELAY, s = t.snaps;
    while (s.length > 2 && s[1].t < at) s.shift();
    const p = s[0], q = s[Math.min(1, s.length - 1)], k = q.t > p.t ? Math.max(0, Math.min(1.25, (at - p.t) / (q.t - p.t))) : 1;
    const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k, inv = 1 / Math.max(dt, 1e-3);
    const far = Math.hypot(x - a.pos.x, y - a.pos.y, z - a.pos.z) > 6, e = far ? 1 : 1 - Math.exp(-24 * dt);
    const dx = (x - a.pos.x) * e, dy = (y - a.pos.y) * e, dz = (z - a.pos.z) * e;
    a.vel.x = far ? 0 : dx * inv; a.vel.y = far ? 0 : dy * inv; a.vel.z = far ? 0 : dz * inv;
    a.pos.x += dx; a.pos.y += dy; a.pos.z += dz;
    if (a.onGround) a.walked += Math.hypot(a.vel.x, a.vel.z) * dt;
    a.yaw += turnTo(a.yaw, p.yaw + turnTo(p.yaw, q.yaw) * Math.min(1, k)) * (1 - Math.exp(-14 * dt));
    a.sync(dt);
    return true;
  }

  /** One that is after you, and you are far away, goes to a friend who is there. */
  private pass(): void {
    const p = this.run.player.pos;
    for (const a of this.run.actors.list) {
      if (a.net?.owner !== this.me || a.dead || !a.kind.speed || Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z) < 30) continue;
      const to = this.standing().find((s) => s.id !== this.me && Math.hypot(a.pos.x - s.p.pos.x, a.pos.y - s.p.pos.y, a.pos.z - s.p.pos.z) < 22);
      if (to) this.give(a, to.id);
    }
  }
  /** What yours do, ten times a second. */
  private creatures(): void {
    const now = this.now(), all = now - this.full > FULL, l: unknown[] = [];
    if (all) { this.full = now; this.pass(); }
    for (const a of this.run.actors.list) {
      const t = a.net;
      if (!t || a.dead) continue;
      // (something that lay there has begun to move: it is yours now)
      if (t.owner === 0) { if (Math.hypot(a.vel.x, a.vel.z) > 0.3 || a.n.over) this.claim(a); else continue; }
      if (t.owner !== this.me) continue;
      const said = `${a.state}|${a.up}|${a.n.over ? 1 : 0}|${a.stun > 0 ? 1 : 0}|${a.reeling > 0 ? 1 : 0}`, news = said !== t.said;
      const last = t.snaps[0], still = !!last && Math.abs(last.x - a.pos.x) + Math.abs(last.y - a.pos.y) + Math.abs(last.z - a.pos.z) < 0.02 && Math.abs(last.yaw - a.yaw) < 0.02;
      if (still && !news && !all) continue;
      t.said = said; t.snaps.length = 1; t.snaps[0] = { t: now, x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw };
      const f = (a.up > 0 ? 1 : 0) | (a.onGround ? 2 : 0) | (a.stun > 0 ? 4 : 0) | (a.reeling > 0 ? 8 : 0);
      const e: unknown[] = [t.id, r2(a.pos.x), r2(a.pos.y), r2(a.pos.z), r2(a.yaw), f, a.state, r2(a.t), Math.round(a.heat * 9)];
      if (news || all) e.push(this.rec(a).n);
      l.push(e);
    }
    if (l.length || all) this.tell('a', r2(this.clock), all ? 1 : 0, l);
  }
  private heard(from: number, clock: number, all: number, l: unknown[][]): void {
    if (from === this.band.lead) { const s = clock - this.now(); this.skew = this.skew === null || s > this.skew ? s : this.skew + (s - this.skew) * 0.02; }
    const now = this.now(), ids = all ? new Set(l.map((e) => e[0] as string)) : null;
    for (const [id, x, y, z, yaw, f, s, t, heat, n] of l as [string, number, number, number, number, number, string, number, number, Record<string, number> | undefined][]) {
      const a = this.find(id), q = a?.net;
      if (a && q?.owner === 0) this.own(a, from); // (it lay there, and now it is on the move)
      if (!a || !q || q.owner !== from) continue;
      q.seen = now;
      q.snaps.push({ t: now, x, y, z, yaw });
      if (q.snaps.length > 12) q.snaps.shift();
      const up = f & 1 ? 1 : -1;
      if (up !== a.up) { a.up = up; q.snaps.splice(0, q.snaps.length - 1); }
      a.onGround = !!(f & 2);
      if (f & 4) a.stun = Math.max(a.stun, 0.25); else a.stun = 0;
      if (f & 8) a.reeling = Math.max(a.reeling, 0.25); else a.reeling = 0;
      if (s !== a.state) { a.state = s; a.t = t; } else if (Math.abs(a.t - t) > 0.25) a.t = t;
      a.heat = Math.max(a.heat, heat / 9);
      if (n) this.num(a, n);
    }
    // (one its game no longer speaks of is gone)
    if (ids) for (const a of this.run.actors.list) if (a.net && !a.dead && a.net.owner === from && !ids.has(a.net.id) && now - Math.max(a.net.at, a.net.seen) > 1.5) { a.dead = true; a.gone = 0.2; }
  }

  // --- what the others say --------------------------------------------------------------------------

  private hear(from: number, t: Told): void {
    if (this.held) { this.held.push([from, t]); return; }
    const m = this.mates.get(from), run = this.run;
    if (!m || !Array.isArray(t) || typeof t[0] !== 'string') return;
    m.quiet = 0;
    const [what, gen] = t[0].split('#');
    if (+(gen ?? 0) < this.gen && !ALWAYS.has(what)) return;
    switch (what) {
      case 'me': this.pose(m, t); break;
      case 'a': this.heard(from, t[1] as number, t[2] as number, t[3] as unknown[][]); break;
      case 'new': this.made(t[1] as string, t[2] as string, t[3] as number, t[4] as number, t[5] as Rec); break;
      case 'own': {
        const a = this.find(t[1] as string), to = t[2] as number;
        if (!a?.net) { this.made(t[1] as string, t[4] as string, to, t[5] as number, t[3] as Rec); break; }
        // (both took it in the same moment: it goes to the one with the smaller number)
        if (to === from && a.net.owner === this.me && this.now() - a.net.at < 0.3 && this.me < from) { this.passed(a); break; }
        const mine = to === this.me;
        this.own(a, to);
        if (mine) { this.put(a, t[3] as Rec); a.n.hurl = 0; } else { a.up = (t[3] as Rec).up; this.num(a, (t[3] as Rec).n); }
        break;
      }
      case 'hurt': { const a = this.find(t[1] as string); if (a) this.loses(a, t[2] as number); break; }
      case 'hit': { const a = this.find(t[1] as string); if (a && this.owns(a)) { this.quietly = true; this.striker = (t[3] as number) ?? 1; run.actors.hit(a, t[2] as Hit); this.quietly = false; } break; }
      case 'gone': { const a = this.find(t[1] as string); if (a) { a.dead = true; a.gone = 0.2; } break; }
      case 'camp': if ((t[1] as number) > run.part) run.reach(t[1] as number); break;
      case 'up': if (this.lying >= 0) this.rise(m.name); break;
      case 'wipe': if ((t[1] as number) > this.gen) this.wiped(t[1] as number); break;
      case 'ask': this.band.tell(['all', this.snapshot()], from); break;
      case 'all': this.take(t[1]); break;
      case 'hi': m.here = true; this.ui.came(m.name); break;
      case 'L': this.shared.hear(t.slice(1) as Told, from); break;
    }
  }
  /** a blow passed on by another game: they see its number, not you */
  quietly = false;
  /** ... from somebody of this size */
  striker = 1;
  /** Somebody else took that much off it. */
  private loses(a: Actor, dmg: number): void {
    a.hp -= dmg; a.flash = Math.max(a.flash, 0.7); a.awake = true; a.sore = 0;
    if (a.hp > 0) return;
    a.dead = true; a.hp = 0;
    this.run.level.manner.gone(a);
    this.run.rifts.onBeaten?.(`${this.run.id}:${a.kind.id}`);
    this.run.sfx('beaten', { x: a.pos.x, y: a.my, z: a.pos.z, vol: 0.7 });
    a.kind.beaten?.(a, this.run);
  }

  // --- you, and the others -------------------------------------------------------------------------------

  private say(): void {
    const p = this.run.player, h = this.run.host, size = this.run.level.looms ?? p.size;
    this.tell('me', r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.yaw), r2(p.pitch),
      (p.up > 0 ? 1 : 0) | (p.onGround ? 2 : 0) | (p.sneaking ? 4 : 0) | (p.dead ? 8 : 0) | (this.lying >= 0 ? 16 : 0) | (wornBits(p.inventory.armor, p.smoulders) << 5), p.heldId(), h.swings?.() ?? 0, Math.ceil(p.hp), ...(size === 1 ? [] : [r2(size)]));
  }
  private pose(m: Mate, t: Told): void {
    const [, x, y, z, yaw, pitch, f, held, swing, hp, size = 1] = t as [string, number, number, number, number, number, number, number, number, number, number?];
    m.vel.x = (x - m.pos.x) / POSE; m.vel.z = (z - m.pos.z) / POSE; m.vel.y = (y - m.pos.y) / POSE;
    m.pos.x = x; m.pos.y = y; m.pos.z = z; m.yaw = yaw; m.up = f & 1 ? 1 : -1; m.onGround = !!(f & 2); m.dead = !!(f & 8); m.down = !!(f & 16); m.hp = hp; m.here = true; m.size = size;
    const pose: Pose = { x, y, z, yaw, pitch, dim: this.run.world.dimension, sneak: !!(f & 4), held, swing, dead: m.dead && !m.down, riding: false, sleeping: false, over: m.up < 0, fallen: m.down, ...(f >> 5 ? { worn: f >> 5 } : {}), ...(size === 1 ? {} : { size }) }, seat = this.run.level.shared?.seat?.(m.id);
    if (seat) { pose.riding = true; pose.seat = seat; }
    this.run.host.friend?.(m.id, pose);
  }

  /** Your health ran out. 'down': you lie there until somebody helps you up; 'camp': back to the camp alone; false: everybody begins again. */
  fell(): 'down' | 'camp' | false {
    if (this.lying >= 0) return 'down';
    if (!this.standing().some((s) => s.id !== this.me)) { if (this.with) { this.seen.wipes++; this.band.tell(['wipe', ++this.gen]); this.anew = true; } return false; }
    const run = this.run, p = run.player, [lo, hi] = run.level.bounds();
    // (what is after you goes on to somebody who is up)
    for (const a of run.actors.list) if (a.net?.owner === this.me && !a.dead && a.kind.speed) this.give(a, this.nearest(a));
    if (p.pos.y < lo || p.pos.y > hi) return 'camp';
    p.dead = true; p.hp = 0; this.lying = this.helped = 0;
    run.sfx('fall'); this.say();
    return 'down';
  }
  private nearest(a: Actor): number { let id = this.me, d = Infinity; for (const s of this.standing()) { if (s.id === this.me) continue; const l = Math.hypot(s.p.pos.x - a.pos.x, s.p.pos.z - a.pos.z); if (l < d) { d = l; id = s.id; } } return id; }
  /** Somebody helped you up. */
  private rise(by: string): void {
    const p = this.run.player;
    this.lying = -1; p.dead = false; p.hp = 8; p.vel.x = p.vel.y = p.vel.z = 0; p.clearFall();
    p.untouchable = true; this.safeT = 1.6;
    this.run.combat.reset(); this.run.sfx('camp'); this.ui.up(by); this.say();
  }
  /** It is won while you lie there: up with you. */
  lift(): void { if (this.lying >= 0) this.rise([...this.mates.values()].find((m) => m.here && !m.dead)?.name ?? ''); }
  /** Enough of lying there: to the camp. */
  give_up(): void { if (this.lying > 0.6) this.lying = LIE; }
  private wiped(gen: number): void { this.gen = gen; this.lying = -1; this.anew = true; this.run.wipe(); }
  /** What is said while the curtain is down waits until all is set up again. */
  hold(): void { this.held ??= []; }
  go(): void { const l = this.held; this.held = null; this.anew = false; if (l) for (const [f, t] of l) this.hear(f, t); }
  /** On your feet at the camp. */
  back(): void { this.lying = -1; }

  update(dt: number): void {
    const run = this.run, p = run.player;
    if (this.safeT > 0 && (this.safeT -= dt) <= 0) p.untouchable = false;
    for (const m of this.mates.values()) m.quiet += dt;
    if (this.lying >= 0) {
      this.lying += dt; p.vel.x = p.vel.z = 0;
      if (this.lying >= LIE) { this.lying = -1; run.camped(); }
    }
    if (this.held) return; // (the curtain is down: what still stands here is of the last try)
    if (this.with) {
      if ((this.poseT -= dt) <= 0) { this.poseT = POSE; this.say(); }
      if ((this.beat -= dt) <= 0) { this.beat = BEAT; this.creatures(); }
      this.lend(dt);
      if (this.shared.kinds) for (const a of run.actors.list) if (!a.net && !a.dead && !this.shared.local(a.kind)) this.add(a);
    }
    this.shared.update(dt);
    this.ui.update(dt);
  }
  /** Beside a friend who is down. */
  private lend(dt: number): void {
    const p = this.run.player;
    for (const m of this.mates.values()) {
      const feet = (q: { pos: { y: number }; up: number }): number => (q.up > 0 ? q.pos.y : q.pos.y + 1.8);
      if (!m.down || p.dead || m.up !== p.up || Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) > NEAR || Math.abs(feet(m) - feet(p)) > 1.6) { this.help.delete(m.id); continue; }
      const t = (this.help.get(m.id) ?? 0) + dt;
      this.help.set(m.id, t);
      if (t >= HELP) { this.help.delete(m.id); m.down = false; this.seen.helped++; this.band.tell(['up'], m.id); this.run.sfx('camp', { x: m.pos.x, y: m.pos.y, z: m.pos.z }); }
    }
  }
  /** 0..1 how far you have got with helping one of them (null: nobody lies near) */
  helping(): { m: Mate; k: number } | null { for (const [id, t] of this.help) { const m = this.mates.get(id); if (m) return { m, k: t / HELP }; } return null; }
  /** 0..1 of the time you have lain there */
  get gone_(): number { return Math.max(0, this.lying) / LIE; }

  dispose(): void { this.ui.dispose(); for (const id of this.mates.keys()) this.run.host.friend?.(id, null); if (this.safeT > 0) this.run.player.untouchable = false; this.band.deaf(); this.band.leave(); }
}
