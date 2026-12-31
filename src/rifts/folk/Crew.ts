// The people of the rift you are in: where they stand, who is near, talking,
// buying, and what lies hidden. The level says who they are (Level.cast).

import * as THREE from 'three';
import { m, type Msg } from '../../i18n';
import { def } from '../../engine/Blocks';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import { heldMesh } from '../../net/RemotePlayers';
import { touchUI } from '../../ui/TouchControls';
import type { Actor } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Cast, Find, Good, Here, Line, Topic } from './cast';
import { Fire } from './Fire';
import { Purse } from './Purse';
import { Again } from './Again';
import { Shots } from './Shots';
import { Snow } from './Snow';
import { OUT_THERE } from './moving';
import { Someone } from './Someone';
import { TalkUI, type Choice } from './TalkUI';

/** you may talk from here, and this far off it is over */
const NEAR = 4.2, FAR = 7.5;
/** seen from the side everything is close together, and the same button is wanted for what stands behind them */
const BESIDE = 3.4;
/** creatures this close: no time for that */
const TROUBLE = 15;
/** a line over somebody's head stays this long */
const STAY = 5;

export class Crew implements Here {
  readonly purse: Purse;
  /** what the weapons of the giant's room leave behind */
  readonly fire: Fire;
  readonly again: Again;
  readonly shots: Shots;
  readonly snow: Snow;
  readonly people: Someone[] = [];
  private cast: Cast | null;
  private ui: TalkUI;
  private with: Someone | null = null;
  private lines: Msg[] = [];
  private i = 0;
  private after: (() => void) | null = null;
  private last: Msg | null = null;
  private open = false;
  private barking: { s: Someone; text: Msg; t: number } | null = null;
  private barked = new Map<Someone, number>();
  private finds: { f: Find; g: THREE.Object3D; got: boolean; seen: boolean }[] = [];
  private t = 0;
  /** no talking for a moment after it is over (the same click) */
  private wait = 0;

  constructor(readonly run: Run) {
    this.purse = new Purse(run); this.fire = new Fire(run); this.shots = new Shots(run); this.again = new Again(run); this.snow = new Snow(run);
    this.ui = new TalkUI(run, () => this.next(), (s) => { if (this.close && this.near((q) => q === s)) this.talk(s); });
    this.cast = run.level.cast;
    if (!this.cast) return;
    for (const p of this.cast.people) this.people.push(new Someone(p, run.scene));
    for (const f of this.cast.finds) {
      const g = this.picture(f);
      run.scene.add(g);
      this.finds.push({ f, g, got: this.has(`got:${f.id}`), seen: !f.asleep || this.has(`seen:${f.id}`) });
    }
  }

  // --- what is remembered -----------------------------------------------------------------------------

  private get notes(): Record<string, number> { return (this.run.base.folk ??= {}); }
  has(f: string): boolean { return !!this.notes[f]; }
  count(f: string): number { return this.notes[f] ?? 0; }
  set(f: string, n = 1): void {
    const was = this.has(f);
    this.notes[f] = n;
    if (!was && n && this.cast?.clues.some(([id]) => id === f)) {
      this.run.host.toast(this.clues === this.cast.clues.length ? m('You know the answer now') : m('A piece of the answer ({n} of {of})', { n: this.clues, of: this.cast.clues.length }));
      this.run.sfx('camp', { vol: 0.5, pitch: 7 });
    }
  }
  get home(): boolean { return this.run.home; }
  private early = false;
  get part(): number { const l = this.run.level; return l ? (this.early ? l.soon : l.leg) : this.run.part; }
  get clues(): number { return this.cast?.clues.filter(([id]) => this.has(id)).length ?? 0; }
  /** What you know so far, for whoever is asked. */
  known(): Msg[] {
    const c = this.cast!, l = c.clues.filter(([id]) => this.has(id)).map(([, t]) => t);
    return l.length ? [c.question, ...l] : [c.question, m('Nobody\'s told you anything about it yet.')];
  }

  // --- where they are ----------------------------------------------------------------------------------------

  /** Camp reached on foot: nobody moves before your eyes, and they may speak to you again. */
  pass(): void {
    this.barked.clear();
    if (!this.home) this.set('visits', this.count('visits') + 1);
  }
  /** A part begins, or you came back: everybody to their place. */
  begin(): void {
    if (!this.ready) { this.ready = true; this.rehearse(); }
    this.end();
    this.fire.clear(); this.shots.clear(); this.again.clear(); this.snow.clear();
    this.barked.clear(); this.barking = null;
    for (const s of this.people) this.place(s, true);
    if (!this.home) this.set('visits', this.count('visits') + 1);
  }
  private place(s: Someone, now: boolean): void {
    // (they are at the places of the next part before that comes into sight)
    this.early = true;
    const at = this.home && this.has(OUT_THERE(s.who.id)) ? null : s.who.stands.find((q) => !q.when || q.when(this)) ?? null; // (who has moved out is not at home)
    this.early = false;
    if (at === s.stand && (s.root.visible || !at)) return;
    if (at && s.stand && !now && s.root.visible && at.x === s.stand.x && at.z === s.stand.z && at.up !== s.stand.up) { s.leap(at); return; } // (you turned over, so they do)
    // (never before your eyes: neither where they were nor where they will be. At a calm distance they come in their own way, never right beside you)
    let enter = false;
    if (!now) {
      if (s.root.visible && this.sees(s.pos)) return;
      if (at && this.sees(at)) { const d = this.far({ pos: at }); if (d < 8 || d > 26) return; enter = true; }
    }
    this.barked.delete(s);
    s.root.visible = !!at;
    s.stand = at;
    if (!at) return;
    s.put(at);
    s.dress(!s.who.asleep || this.home || this.has(`woke:${s.who.id}`), true);
    s.enter(enter);
    if (enter) this.run.level.manner.blink(at.x, at.y, at.z);
  }
  /** Could the player see somebody at this place now? */
  private sees(q: { x: number; y: number; z: number }): boolean {
    const cam = this.run.host.renderer.camera, v = this.v.set(q.x, q.y + 1, q.z), away = this.run.view.away, d = v.distanceTo(cam.position);
    if (!away && d > 60) return false;
    v.project(cam);
    const m = 1 + 2.5 / Math.max(3, d); // (room for a body at the edge)
    if (v.z > 1 || Math.abs(v.x) > m || Math.abs(v.y) > m + 0.1) return false;
    if (away) return true;
    const p = cam.position, x = q.x - p.x, y = q.y + 1 - p.y, z = q.z - p.z, w = this.run.world.raycast(p.x, p.y, p.z, x / d, y / d, z / d, d);
    return !w || w.dist > d - 0.8 || !this.run.world.isSolidAt(w.x, w.y, w.z);
  }
  private v = new THREE.Vector3();
  private far(s: { pos: { x: number; y: number; z: number } }): number { const p = this.run.player.pos; return Math.hypot(s.pos.x - p.x, s.pos.y - p.y, s.pos.z - p.z); }

  /** how far to walk to a talk with them: whoever calls across the sky is as near as the place under them */
  private off(s: Someone): number { const p = this.run.player.pos; return s.who.across === 'over' ? Math.hypot(s.pos.x - p.x, s.pos.z - p.z) * 0.72 : s.who.across === 'near' && s.up !== this.run.player.up ? Math.hypot(s.pos.x - this.run.player.pos.x, s.pos.y + s.up * (s.who.tall ?? 1.7) - p.y - 1, s.pos.z - p.z) : this.far(s); }
  private hears(s: Someone): boolean { return s.up === this.run.player.up || !!s.who.across; }

  /** Everybody and everything of it in front of the lens for a few frames behind the curtain:
   *  no model, picture or shader is made later, while you walk. */
  private ready = false;
  private extras: THREE.Object3D[] = [];
  private shown = 0;
  private rehearse(): void {
    const p = this.run.player.pos, add = (g: THREE.Object3D): void => { g.visible = true; g.position.set(p.x, p.y, p.z); g.traverse((o) => { o.frustumCulled = false; }); this.run.scene.add(g); this.extras.push(g); };
    for (const s of this.people) { if (s.who.asleep) add(s.likeness(false)); for (let f = 0; f < (s.who.forms ?? 1); f++) add(s.likeness(true, f)); }
    for (const q of this.finds) if (!q.got) { this.look(q); add(q.g.clone()); }
    this.shown = 5;
  }
  private dismiss(): void { for (const g of this.extras) { g.removeFromParent(); g.traverse((o) => { if (o.userData.own) ((o as THREE.Mesh).material as THREE.Material).dispose(); }); } this.extras.length = 0; }

  /** The rift's rule reached this place (ink came down on it): who sleeps there wakes. */
  reach(x: number, y: number, rx: number, ry: number): boolean {
    let any = false;
    const hit = (a: number, b: number): boolean => ((a - x) / (rx + 0.5)) ** 2 + ((b - y) / (ry + 1)) ** 2 < 1;
    for (const s of this.people) if (s.root.visible && !s.awake && hit(s.pos.x, s.pos.y + 1)) {
      s.dress(true); this.set(`woke:${s.who.id}`); any = true;
      this.run.sfx('camp', { x: s.pos.x, y: s.pos.y, z: s.pos.z, vol: 0.6, pitch: 4 });
      this.barked.delete(s);
    }
    for (const q of this.finds) if (!q.seen && !q.got && this.there(q.f) && hit(q.f.x, q.f.y)) { q.seen = true; any = true; this.set(`seen:${q.f.id}`); this.look(q); }
    return any;
  }
  /** Is somebody or something there still asleep (where to aim)? */
  target(x: number, y: number, reach: number): { x: number; y: number } | null {
    let best = reach, to: { x: number; y: number } | null = null;
    const see = (a: number, b: number): void => { const d = Math.hypot(a - x, b - y); if (d < best) { best = d; to = { x: a, y: b }; } };
    for (const s of this.people) if (s.root.visible && !s.awake) see(s.pos.x, s.pos.y + 1);
    for (const q of this.finds) if (!q.seen && !q.got && this.there(q.f)) see(q.f.x, q.f.y + 0.3);
    return to;
  }

  // --- talking ---------------------------------------------------------------------------------------------------

  private trouble(): boolean {
    if (this.run.level.tense) return true;
    const p = this.run.player.pos;
    for (const a of this.run.actors.list) if (!a.dead && a.maxHp < 9999 && Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z) < TROUBLE) return true;
    return false;
  }
  private get free(): boolean { const r = this.run; return !r.player.dead && !r.view.moving && r.seal.state === 'none' && !this.trouble(); }
  private near(only?: (s: Someone) => boolean): Someone | null {
    const side = !!this.run.view.across(), reach = side ? BESIDE : NEAR; // (of two beside you it is the one you look at)
    let best = 1e9, who: Someone | null = null;
    for (const s of this.people) { if (!s.root.visible || !s.awake || s.shown < 1 || s.hidden > 0.3 || !this.hears(s) || (only && !only(s))) continue; const d = this.off(s) + (side || this.aimed(s) ? 0 : reach); if (this.off(s) < reach && d < best) { best = d; who = s; } }
    return who;
  }

  /** Is the hand, or the eye, on them? The right button is the rift's own power as well, and they stand where that is needed. */
  private meant(s: Someone): boolean { return this.run.player.onGround && this.aimed(s) && (this.news(s) || !this.run.level.wants()); } // (in the middle of a jump nobody means to chat)
  /** Have they anything to say that has not been said? */
  private news(s: Someone): boolean { return s.who.lines.some((l) => !l.again && !this.has(`s:${s.who.id}:${l.id}`) && (!l.when || l.when(this))); }
  private aimed(s: Someone): boolean {
    const p = this.run.player, view = this.run.view, d = p.aimDir(), y = p.pos.y + p.eyeHeight();
    let x = s.pos.x - p.pos.x, z = s.pos.z - p.pos.z;
    const dy = s.pos.y + 1 * s.up - y;
    const c = view.across();
    if (c) { const l = x * c.x + z * c.z; x = c.x * l; z = c.z * l; if (Math.abs(l) < 0.7 && Math.abs(dy) < 1.4) return true; } // (seen from the side: how far off they stand doesn't count)
    if (s.who.across === 'over') return d.y * s.up < -0.6;
    const t = Math.max(0, x * d.x + dy * d.y + z * d.z);
    return Math.hypot(x - d.x * t, z - d.z * t) < (c ? 0.75 : 1) && Math.abs(dy - d.y * t) < (c ? 1.35 : 1.6);
  }
  /** The power here is something held, so a talk takes a short tap. (At home the button has no power.) */
  private get held(): boolean { return this.run.level.holds && !this.home; }
  /** Somebody to talk to is right here. */
  get close(): boolean { return !this.with && this.wait <= 0 && !!this.cast && this.free && !!this.near(); }
  /** The use button. True when somebody took it. `sure`: a short tap where the power is something held.
   *  A finger has to be on them: what is pressed beside them is meant for something else. */
  use(sure = false): boolean {
    if (this.with) { this.next(); return true; }
    if (this.wait > 0) return true; // (the click that ended it, or one too many: not a throw in their face)
    if (!this.cast || !this.free) return false;
    const s = touchUI() ? this.near((q) => this.ui.touched(q)) : this.near();
    if (!s || !(touchUI() ? this.run.player.onGround : sure || (!this.held && this.meant(s)))) return false;
    this.talk(s);
    return true;
  }
  /** The attack button: goes on with a talk; a tap on somebody may also start one. */
  tap(): boolean { return this.with ? (this.next(), true) : touchUI() && this.use(); }

  private talk(s: Someone): void {
    this.with = s; s.talking = true; this.barking = null; this.last = null;
    this.ui.open(s.who.name);
    const id = s.who.id, fresh = s.who.lines.find((l) => !l.again && !this.has(`s:${id}:${l.id}`) && (!l.when || l.when(this)));
    if (fresh) { this.set(`s:${id}:${fresh.id}`); this.speak(fresh.text, () => { fresh.then?.(this); this.ask(); }); return; }
    const l = this.turn(id, s.who.lines);
    if (l) this.speak(l.text, () => { l.then?.(this); this.ask(); }); else this.ask();
  }
  /** One of those that may be said again, each in its turn. */
  private turn(id: string, all: Line[]): Line | null {
    const l = all.filter((q) => q.again && (!q.when || q.when(this)));
    if (!l.length) return null;
    const n = this.count(`n:${id}`);
    this.notes[`n:${id}`] = n + 1;
    return l[n % l.length];
  }
  private speak(text: Msg[], after: () => void): void {
    this.lines = text; this.i = 0; this.after = after;
    if (!text.length) { this.after = null; after(); return; }
    this.last = text[0];
    this.ui.say(text[0]);
  }
  private next(): void {
    if (!this.with || this.ui.asking || !this.ui.finish()) return;
    if (++this.i < this.lines.length) { this.last = this.lines[this.i]; this.ui.say(this.last); return; }
    const f = this.after; this.after = null; f?.();
  }

  private topics(s: Someone): Topic[] { return (s.who.topics ?? []).filter((q) => (!q.when || q.when(this)) && !(q.once && this.has(`t:${s.who.id}:${q.id}`))); }
  private ask(): void {
    const s = this.with;
    if (!s) return;
    const list = this.topics(s);
    if (!list.length) { this.end(); return; }
    this.curtain(true);
    const c: Choice[] = list.map((q) => ({ label: q.label, wares: q.shop, pick: () => {
      this.set(`t:${s.who.id}:${q.id}`);
      if (q.shop) { this.wares(s); return; }
      this.curtain(false);
      this.ui.open(s.who.name);
      this.speak(typeof q.text === 'function' ? q.text(this) : q.text ?? [], () => { q.then?.(this); if (this.with === s) this.ask(); });
    } }));
    c.push({ label: m('Goodbye'), back: true, pick: () => this.end() });
    this.ui.ask(s.who.name, this.last, c);
  }
  private wares(s: Someone): void {
    this.curtain(true);
    const goods = (s.who.goods ?? []).filter((g) => !g.when || g.when(this)), had = (g: Good): boolean => !!g.once && this.has(`had:${g.id}`);
    this.ui.shop(s.who.name, goods, this.purse.n, had, (g) => {
      const h = this.run.host;
      if (had(g)) return;
      if (this.purse.n < g.price) { h.audio.play('fail'); h.toast(m('You need {n} more buttons', { n: g.price - this.purse.n })); return; }
      this.purse.add(-g.price); this.purse.hold(3);
      this.set(`had:${g.id}`, this.count(`had:${g.id}`) + 1);
      if (g.item) { h.give([{ id: g.item, count: g.count ?? 1 }]); h.toast(m('{item} is in your bag', { item: m(def(g.item).label) })); }
      g.take?.(this);
      h.audio.play('level');
      h.save();
      if (g.tells) { this.curtain(false); this.ui.open(s.who.name); this.speak(g.tells, () => { if (this.with === s) this.wares(s); }); return; }
      this.wares(s);
    }, () => this.ask());
  }
  /** The game holds still and the mouse is free while there is something to pick. */
  private curtain(on: boolean): void { if (on !== this.open) { this.open = on; this.run.host.panel(on); } if (!on) this.ui.close(); }

  /** who the player is talking to */
  get talking(): string | null { return this.with?.who.id ?? null; }
  /** It is over. */
  end(): void {
    if (!this.with) return;
    this.with.talking = false;
    this.with = null; this.after = null; this.wait = 0.35;
    this.curtain(false);
    this.ui.shut();
  }

  /** Somebody calls something out, wherever they are. */
  call(id: string, text: Msg): void { const s = this.people.find((q) => q.who.id === id); if (s?.root.visible) this.barking = { s, text, t: STAY }; }

  /** Lights run ahead of you to where you should go, for a few seconds. */
  private lead: { x: number; y: number; z: number; t: number } | null = null;
  show(): Msg | null { const w = this.cast?.way?.(this) ?? null; if (!w) return null; this.lead = { x: w.x, y: w.y, z: w.z, t: 5 }; return w.text; }
  private leading(dt: number): void {
    const l = this.lead, p = this.run.player;
    if (!l || (l.t -= dt) <= 0) { this.lead = null; return; }
    const y = p.pos.y + p.box.h * 0.6, dx = l.x - p.pos.x, dy = l.y + 1 - y, dz = l.z - p.pos.z, d = Math.hypot(dx, dy, dz) || 1, far = Math.min(d, 17);
    if (Math.random() > dt * 34) return;
    const s = 12, q = Math.random();
    particles.add({ kind: this.run.level.paper ? P.INK : q < 0.4 ? P.SPARK : P.DOT, x: p.pos.x + dx / d * 1.2, y: y + dy / d * 1.2 + (Math.random() - 0.5) * 0.4, z: p.pos.z + dz / d * 1.2 + 0.4, vx: dx / d * s, vy: dy / d * s + (Math.random() - 0.5), vz: dz / d * s, life: far / s, size: this.run.level.paper ? 0.12 : 0.2, grow: 0.06, ...(this.run.level.paper ? { r: 0.45, g: 0.05, b: 0.02 } : { r: 1, g: 0.72, b: 0.25, add: true }), a: 0.95, lit: LIT.SELF, inT: 0.05, outT: 0.25 });
  }

  // --- what lies about ----------------------------------------------------------------------------------------------

  private there(f: Find): boolean { return !f.when || f.when(this); }
  private picture(f: Find): THREE.Object3D {
    const g = new THREE.Group();
    const o = f.item || f.shows ? heldMesh(this.run.host.renderer.sheet, (f.item ?? f.shows)!) : null;
    if (o) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(2); g.add(o); } else {
      // a little pouch
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshLambertMaterial({ color: 0xb5784a })), knot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.06, 0.16, 7), new THREE.MeshLambertMaterial({ color: 0xc94a34 }));
      bag.scale.y = 0.85; knot.position.y = 0.26; g.add(bag, knot);
    }
    g.visible = false;
    g.position.set(f.x, f.y, f.z);
    return g;
  }
  private look(q: Crew['finds'][0]): void {
    q.g.traverse((o) => { const w = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (w) { w.transparent = !q.seen; w.opacity = q.seen ? 1 : 0.3; w.depthWrite = q.seen; } });
  }
  private hunt(dt: number): void {
    const p = this.run.player;
    for (const q of this.finds) {
      const on = !q.got && this.there(q.f) && Math.abs(p.pos.x - q.f.x) < 40;
      if (on !== q.g.visible) { q.g.visible = on; if (on) this.look(q); }
      if (!on) continue;
      q.g.position.y = q.f.y + Math.sin(this.t * 2 + q.f.x) * 0.08;
      q.g.rotation.y = q.f.item || q.f.shows ? Math.sin(this.t * 0.9) * 0.6 : this.t * 0.7;
      if (q.seen && Math.random() < dt * 5) particles.add({ kind: P.PIXEL, x: q.f.x + (Math.random() - 0.5) * 0.9, y: q.f.y + Math.random() * 0.8, z: q.f.z + 0.2, vx: 0, vy: 0.7, vz: 0, life: 0.6, size: 0.05, grow: 0.02, r: 0.9, g: 0.765, b: 0.36, lit: LIT.SELF, outT: 0.3 });
      if (!q.seen || p.dead || Math.hypot(p.pos.x - q.f.x, p.pos.y + p.box.h / 2 - q.f.y, (p.pos.z - q.f.z) * 0.6) > 1.35) continue;
      q.got = true; q.g.visible = false;
      this.set(`got:${q.f.id}`);
      if (q.f.buttons) this.purse.spill(q.f.x, q.f.y, q.f.z, q.f.buttons, p.up);
      if (q.f.item) { this.run.host.give([{ id: q.f.item, count: 1 }]); this.run.ui.found(m(def(q.f.item).label), q.f.note ?? null); this.run.sfx('title', { vol: 0.8 }); }
      if (q.f.shows) { this.run.ui.found(m(def(q.f.shows).label), q.f.note ?? null); this.run.sfx('title', { vol: 0.8 }); }
      q.f.then?.(this);
      this.run.host.save();
    }
  }

  /** Somebody was beaten: what was in their pockets. */
  beaten(a: Actor): void {
    const big = a.kind.weight >= 0.7 || a.maxHp > 50, n = big ? 10 : 1 + (Math.random() < 0.35 ? 1 : 0);
    this.purse.spill(a.pos.x, a.my, a.pos.z, n, this.run.player.up);
  }

  // --- each frame ------------------------------------------------------------------------------------------------------

  update(dt: number, playing: boolean): void {
    this.t += dt; this.wait = Math.max(0, this.wait - dt);
    if (this.shown > 0 && --this.shown === 0) this.dismiss();
    this.purse.update(dt); this.fire.update(dt); this.shots.update(dt); this.again.update(dt); this.snow.update(dt);
    if (!this.cast) return;
    const p = this.run.player, bad = this.trouble();
    let first: Someone | null = null, d0 = 11;
    for (const s of this.people) {
      this.place(s, false);
      if (!s.root.visible) continue;
      const d = this.far(s);
      if (s.awake && s.who.follows?.(this)) this.follow(s, dt);
      s.hidden += ((bad && s.awake ? 1 : 0) - s.hidden) * (1 - Math.exp(-9 * dt));
      if (d < 46) s.update(dt, d < 14 ? p.pos : null, this);
      const o = this.off(s); if (s.awake && s.shown >= 1 && this.hears(s) && o < d0) { d0 = o; first = s; }
    }
    this.hunt(dt); this.leading(dt);
    if (playing && !p.dead) this.cast.tick?.(this, dt);
    this.ui.update(dt);
    if (this.with) {
      this.ui.over_(null, null);
      // (alone nothing moves while there is something to pick; with friends it does, and may carry you off)
      if (this.off(this.with) > FAR || bad || p.dead) this.end();
      return;
    }
    if (!playing || p.dead || this.run.view.moving) { this.ui.over_(null, null); return; }
    // a word as you come near: once a visit to each
    if (first && !bad && !this.barking && d0 < 8 && !this.barked.has(first)) {
      this.barked.set(first, this.t);
      const id = first.who.id, all = first.who.barks ?? [], l = all.find((q) => !q.again && !this.has(`b:${id}:${q.id}`) && (!q.when || q.when(this))) ?? this.turn(`b:${id}`, all);
      if (l) { if (!l.again) this.set(`b:${id}:${l.id}`); this.barking = { s: first, text: l.text[0], t: STAY }; l.then?.(this); }
    }
    if (this.barking && (this.barking.t -= dt) <= 0) this.barking = null;
    const close = !bad && this.free ? this.near() : null, b = this.barking;
    const how = !close ? 0 : touchUI() ? (p.onGround ? 1 : 0) : this.held ? 2 : this.meant(close) ? 3 : 4;
    if (b && (!close || close === b.s)) this.ui.over_(b.s, b.text, how); else this.ui.over_(close, null, how);
  }
  /** Hops along behind you. */
  private follow(s: Someone, dt: number): void {
    const p = this.run.player, side = this.run.view.away ? { x: Math.sin(p.yaw) * 1.5, z: -0.9 } : { x: Math.sin(p.yaw) * 1.4 + Math.cos(p.yaw) * 0.9, z: Math.cos(p.yaw) * 1.4 - Math.sin(p.yaw) * 0.9 };
    const tx = p.pos.x + side.x, ty = p.up > 0 ? p.pos.y : p.pos.y + p.box.h, tz = p.pos.z + side.z, d = Math.hypot(tx - s.pos.x, ty - s.pos.y, tz - s.pos.z);
    if (d > 20) { s.pos = { x: tx, y: ty, z: tz }; return; }
    const k = 1 - Math.exp(-(d > 4 ? 7 : 4) * dt), x = s.pos.x;
    s.pos.x += (tx - s.pos.x) * k; s.pos.y += (ty - s.pos.y) * k; s.pos.z += (tz - s.pos.z) * k;
    s.up = p.up;
    s.going = Math.abs(s.pos.x - x) / Math.max(dt, 0.001);
  }

  dispose(): void {
    this.end(); this.dismiss();
    this.ui.dispose(); this.purse.dispose(); this.shots.dispose(); this.again.dispose();
    for (const s of this.people) s.dispose();
    for (const q of this.finds) { q.g.removeFromParent(); q.g.traverse((o) => { const w = o as THREE.Mesh; w.geometry?.dispose(); (w.material as THREE.Material | undefined)?.dispose(); }); }
  }
}
