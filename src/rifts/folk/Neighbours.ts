// People of the finished rifts who have moved out into the world. Each stands by
// the stone of their rift in the ring near the start, has a word for whoever comes
// by, and does one thing for buttons that nobody else out here does. The talking
// looks as it does in a rift (TalkUI); here there is no run, so this is its own.

import { m, type Msg } from '../../i18n';
import { B, def } from '../../engine/Blocks';
import { touchUI } from '../../ui/TouchControls';
import { landing, standsAt } from '../gate/landing';
import { DX, DZ, GATE_IDS, riftPlaces, type GateId } from '../places';
import type { Rifts } from '../Rifts';
import type { Run } from '../run/Run';
import type { Cast, Good, Here, Person, Stand } from './cast';
import { MOVERS, OUT_THERE } from './moving';
import { Someone } from './Someone';
import { TalkUI, type Choice } from './TalkUI';

const NEAR = 4.2, FAR = 7.5, SIGHT = 56, STAY = 5;
const CASTS: Record<GateId, () => Promise<Cast>> = {
  ink: () => import('../ink/folk').then((q) => q.inkCast), clock: () => import('../clock/folk').then((q) => q.clockCast),
  city: () => import('../city/folk').then((q) => q.cityCast), giant: () => import('../giant/folk').then((q) => q.giantCast),
};
const pic = (rows: string[], pal: Record<string, string>) => (c: CanvasRenderingContext2D): void => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const q = pal[r[x]]; if (q) { c.fillStyle = q; c.fillRect(x, y, 1, 1); } } });

/** What they say out here: a first word, others in turn, and what they do. `can` null: yes, else why not. */
interface Outside { hello: Msg[]; words: Msg[]; calls: Msg[]; good: Good & { can?(h: Here): Msg | null; done: Msg } }
const worn = (h: Here): { id: number; dur?: number } | null => { const v = h.run.player.inventory, s = v.slots[v.selected]; return s && def(s.id).durability && s.dur !== undefined && s.dur < def(s.id).durability! ? s : null; };
const LIFE: Record<GateId, Outside> = {
  ink: {
    hello: [m('Nobody drew this. Hm. No edges.'), m('I won\'t touch anything. Your tools, though. Bring them when they wear out.')],
    words: [m('Checked the sky for tears. None. I\'ll check again tomorrow.'), m('Walked all the way round a tree this morning. It does have a back.')],
    calls: [m('If the wind picks up, grab me. I\'m paper.'), m('Walked a mile. Sat down. Walked back.')],
    good: { id: 'mend', name: m('Mending'), line: m('Makes what you\'re holding as good as new'), price: 12, can: (h) => (worn(h) ? null : m('Which one? Hold it up.')), take: (h) => { const s = worn(h); if (s) delete s.dur; }, done: m('Done. You won\'t find the join.'),
      draw: pic(['................', '..........bbb...', '.........bwwb...', '........bwwb....', '.......bwwb.....', '......bwwb......', '.....bwwb.......', '....bkkb........', '...bkkb.........', '..bkkb..........', '..bbb..tttttt...', '......tt....tt..', '.....t........t.', '......tt....tt..', '........tttt....', '................'], { b: '#3a3f4d', w: '#e8dfc9', k: '#5d7fa8', t: '#b48a52' }) },
  },
  clock: {
    hello: [m('Good evening. Or is it morning? Give me a second.'), m('The sun goes round by itself out here. Nobody winds it, I asked. If you want it up a bit sooner, tell me.')],
    words: [m('I set my watch by the cockerels. They\'re all fast.'), m('Somebody said hello to me. Yesterday, I think. I\'d better say hello back.')],
    calls: [m('Ah, there you are. No, there. You moved.'), m('It\'s going to be a lovely day. Oh, it is one.')],
    good: { id: 'dawn', name: m('An early sunrise'), line: m('Gives the sun a push and ends the night'), price: 10, can: (h) => (h.run.host.night?.() === false ? m('It\'s daytime. Come back when it\'s dark. Or have you just been?') : null), take: (h) => { h.run.host.morning?.(); }, done: m('Up it comes. I pushed it a moment ago.'),
      draw: pic(['................', '................', '.......yy.......', '...y...yy...y...', '....y......y....', '......yyyy......', '.....yoooov.....', '.yy.yoooooov.yy.', '....yoooooov....', 'kkkkkkkkkkkkkkkk', '................', '..kkkkkkkkkkkk..', '................', '....kkkkkkkk....', '................', '................'], { y: '#f0c860', o: '#f2a24a', v: '#d87a3a', k: '#4a5470' }) },
  },
  city: {
    hello: [m('Hey! Down th... no, you\'re right here! We\'re all on one street!'), m('It gets really dark here! Good job I brought my lamps.')],
    words: [m('I dropped my hat, and it fell down, and it stayed there. That\'s it! It just stays there!'), m('Your sky\'s always up. I keep checking.')],
    calls: [m('This bit needs a lamp. Mind if I...? There!'), m('I still hold on to things when I walk. You never know.')],
    good: { id: 'lamps', item: B.PAPER_LANTERN, count: 4, line: m('From Eave, on the other street'), price: 8, done: m('Hang them up high! Then both sides get some light.') },
  },
  giant: {
    hello: [m('It\'s ever so big, and nobody dusts. I measured the grass. It\'s much too long, it\'ll catch on your trousers.'), m('It gets cold out here at night. Come here, let me put something on you.')],
    words: [m('A sheep came by. All that wool, and not one button. I had to sit down.'), m('Room to stretch all eight at last.')],
    calls: [m('Stand up straight, dear.'), m('Mind the thread. It goes round the tree and back again.')],
    good: { id: 'vest', name: m('A Quilted Waistcoat'), line: m('Four yellow hearts, used up before your own'), price: 14, take: (h) => { h.run.player.addEffect('absorption', 300, 1); }, done: m('Arms up. There. Now go and get it filthy, I know you will.'),
      draw: pic(['................', '..rrr......rrr..', '..rryr....ryrr..', '..ryyrrrrrryyr..', '..rbbrggggrbbr..', '...bbrggggrbb...', '...yyrbbbbryy...', '...yyrbbbbryy...', '...ggryyyyrgg...', '...ggryyyyrgg...', '...bbrrrrrrbb...', '...bbrggggrbb...', '...rrrrrrrrrr...', '................', '................', '................'], { r: '#8c3a2c', y: '#e8b84a', b: '#4f7fae', g: '#6a9a68' }) },
  },
};

interface Lodger { rift: GateId; who: Person; s: Someone; at: Stand | null; look: number }

export class Neighbours {
  private list: Lodger[] = [];
  private coming = new Set<GateId>();
  private ui: TalkUI | null = null;
  private with: Lodger | null = null;
  private lines: Msg[] = [];
  private i = 0;
  private after: (() => void) | null = null;
  private last: Msg | null = null;
  private open = false;
  private wait = 0;
  private tick = 0;
  private bark: { who: Lodger; text: Msg; t: number } | null = null;
  private met = new Set<GateId>();
  private gone = false;

  constructor(private rifts: Rifts) {}
  private get host(): Rifts['host'] { return this.rifts.host; }

  // --- who is here ---------------------------------------------------------------------------------------

  private notes(id: GateId): Record<string, number> { return this.rifts.progress(id)?.folk ?? {}; }
  private moved(id: GateId): boolean { return !!this.notes(id)[OUT_THERE(MOVERS[id])]; }
  /** What their lines may ask about, without a run. */
  private here(id: GateId): Here {
    const n = this.notes(id);
    return { run: { host: this.host, player: this.host.player, view: { away: false }, home: true } as unknown as Run, home: true, part: 0, clues: 0, has: (f) => !!n[f], count: (f) => n[f] ?? 0, set: (f, v = 1) => { n[f] = v; } };
  }
  /** Now and then: who has moved, are you near enough, and is there still room where they stand? */
  private census(): void {
    const w = this.host.world, p = this.host.player.pos, out = w.dimension === 'overworld' ? GATE_IDS.filter((id) => this.moved(id)) : [];
    const ring = out.length ? riftPlaces(w.generator).ring : null, near = !!ring && Math.hypot(ring.x - p.x, ring.z - p.z) < SIGHT;
    for (const l of [...this.list]) if (!near || !out.includes(l.rift)) this.away(l);
    if (!near) return;
    for (const id of out) {
      const l = this.list.find((q) => q.rift === id);
      if (l) { if (l !== this.with && (!l.at || !standsAt(w, l.at.x, l.at.y, l.at.z))) this.settle(l); continue; }
      if (this.coming.has(id)) continue;
      this.coming.add(id);
      void CASTS[id]().then((c) => {
        this.coming.delete(id);
        const who = c.people.find((q) => q.id === MOVERS[id]);
        if (!who || this.gone || this.rifts.inside || this.list.some((q) => q.rift === id)) return;
        // (out here everybody has their feet on the ground)
        const me: Person = { ...who, across: undefined, asleep: false }, s = new Someone(me, this.host.renderer.scene), n: Lodger = { rift: id, who: me, s, at: null, look: 0 };
        s.dress(true, true);
        this.list.push(n); this.settle(n);
      }).catch(() => { this.coming.delete(id); });
    }
  }
  private settle(l: Lodger): void {
    const w = this.host.world, r = riftPlaces(w.generator).ring, q = r.stones.find((s) => s.id === l.rift)!, x = q.x + 0.5 + DX[q.dir] * 1.6 + DZ[q.dir] * 1.8, z = q.z + 0.5 + DZ[q.dir] * 1.6 - DX[q.dir] * 1.8;
    if (!w.getChunk(Math.floor(x / 16), Math.floor(z / 16))) { l.at = null; l.s.root.visible = false; return; }
    const at = landing(w, { x, y: q.y, z, yaw: 0 });
    l.at = at ? { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(at.x - r.x - 0.5, at.z - r.z - 0.5) } : null;
    l.s.root.visible = !!at;
    if (l.at) l.s.put(l.at);
  }
  private away(l: Lodger): void { if (this.with === l) this.end(); if (this.bark?.who === l) this.bark = null; l.s.dispose(); this.list.splice(this.list.indexOf(l), 1); if (!this.list.length) this.ui?.over_(null, null); }

  // --- talking ----------------------------------------------------------------------------------------------

  private far(l: Lodger): number { const p = this.host.player.pos; return Math.hypot(l.s.pos.x - p.x, l.s.pos.y - p.y, l.s.pos.z - p.z); }
  private near(): Lodger | null { let best = NEAR, who: Lodger | null = null; for (const l of this.list) if (l.at) { const d = this.far(l); if (d < best) { best = d; who = l; } } return who; }
  private aimed(l: Lodger): boolean {
    const p = this.host.player, d = p.aimDir(), x = l.s.pos.x - p.pos.x, z = l.s.pos.z - p.pos.z, dy = l.s.pos.y + l.who.tall * 0.55 - p.pos.y - p.eyeHeight(), t = Math.max(0, x * d.x + dy * d.y + z * d.z);
    return Math.hypot(x - d.x * t, z - d.z * t) < 0.7 && Math.abs(dy - d.y * t) < 0.5 + l.who.tall * 0.5;
  }
  /** On a phone nobody has a word for you while something is at your throat (with a mouse it takes aim, so there it stays yours). */
  private trouble(): boolean {
    if (!touchUI()) return false;
    const n = this.host.entities, p = this.host.player.pos;
    return n.entities.some((e) => !e.dead && Math.hypot(e.pos.x - p.x, e.pos.y - p.y, e.pos.z - p.z) < 8 && n.hostile(e) && !n.isPet(e));
  }
  /** The use button: true when somebody took it. */
  use(): boolean {
    if (this.with) { this.next(); return true; }
    if (this.wait > 0) return this.list.length > 0;
    const l = this.near();
    if (!l || this.host.player.dead || this.host.player.isRiding() || !(touchUI() ? this.ui?.touched(l.s) : this.aimed(l)) || this.trouble()) return false; // (a finger has to be on them)
    this.talk(l);
    return true;
  }
  private talk(l: Lodger): void {
    const h = this.here(l.rift), o = LIFE[l.rift], first = !h.has('s:out');
    this.with = l; l.s.talking = true; this.bark = null; this.last = null;
    this.ui!.open(l.who.name);
    if (first) h.set('s:out');
    const n = h.count('n:out'); if (!first) h.set('n:out', n + 1);
    this.speak(first ? o.hello : [o.words[n % o.words.length]], () => this.ask());
  }
  private speak(text: Msg[], after: () => void): void { this.lines = text; this.i = 0; this.after = after; this.last = text[0]; this.ui!.say(text[0]); }
  private next(): void {
    if (!this.with || this.ui!.asking || !this.ui!.finish()) return;
    if (++this.i < this.lines.length) { this.last = this.lines[this.i]; this.ui!.say(this.last); return; }
    const f = this.after; this.after = null; f?.();
  }
  private ask(): void {
    const l = this.with; if (!l) return;
    this.curtain(true);
    const c: Choice[] = [
      { label: m('Could you help me with something?'), wares: true, pick: () => this.wares(l) },
      { label: m('You can go home if you like'), pick: () => { this.curtain(false); this.ui!.open(l.who.name); this.speak([m('All right. You know where to find me.')], () => { this.here(l.rift).set(OUT_THERE(l.who.id), 0); this.end(); this.host.save(); this.tick = 0; }); } },
      { label: m('Goodbye'), back: true, pick: () => this.end() },
    ];
    this.ui!.ask(l.who.name, this.last, c);
  }
  private wares(l: Lodger): void {
    const g = LIFE[l.rift].good, h = this.here(l.rift), host = this.host;
    this.curtain(true);
    // (and whatever of their own there is only one of, if you haven't got it yet)
    const own = (l.who.goods ?? []).filter((q) => q.item && q.once && !h.has(`had:${q.id}`) && (!q.when || q.when(h)));
    this.ui!.shop(l.who.name, [g, ...own], this.rifts.purse, () => false, (q) => {
      const say = (t: Msg): void => { this.curtain(false); this.ui!.open(l.who.name); this.speak([t], () => this.ask()); }, no = q === g ? g.can?.(h) ?? null : null;
      if (no) { say(no); return; }
      if (this.rifts.purse < q.price) { host.audio.play('fail'); host.toast(m('You need {n} more buttons', { n: q.price - this.rifts.purse })); return; }
      this.rifts.purse -= q.price;
      if (q !== g) h.set(`had:${q.id}`);
      if (q.item) { host.give([{ id: q.item, count: q.count ?? 1 }]); host.toast(m('{item} is in your bag', { item: m(def(q.item).label) })); }
      q.take?.(h);
      host.audio.play('level'); host.save();
      if (q === g) say(g.done); else this.wares(l);
    }, () => this.ask());
  }
  private curtain(on: boolean): void { if (on !== this.open) { this.open = on; this.host.panel(on); } if (!on) this.ui!.close(); }
  private end(): void {
    if (!this.with) return;
    this.with.s.talking = false; this.with = null; this.after = null; this.wait = 0.35;
    this.curtain(false); this.ui!.shut();
  }

  // --- each frame ----------------------------------------------------------------------------------------------

  update(dt: number): void {
    if ((this.tick -= dt) <= 0) { this.tick = 1; this.census(); }
    if (!this.list.length) return;
    this.ui ??= new TalkUI({ host: this.host } as unknown as Run, () => this.next(), (s) => {
      const l = this.near(), p = this.host.player;
      if (l?.s === s && !this.with && this.wait <= 0 && !p.dead && !p.isRiding() && this.host.playing() && !this.trouble()) this.talk(l);
    });
    this.wait = Math.max(0, this.wait - dt);
    const p = this.host.player, playing = this.host.playing(); let first: Lodger | null = null, d0 = 9;
    for (const l of this.list) {
      if (!l.at) continue;
      const d = this.far(l);
      l.s.update(dt, d < 12 ? p.pos : null, this.here(l.rift));
      if (d < d0) { d0 = d; first = l; }
    }
    this.ui.update(dt);
    if (this.with) { this.ui.over_(null, null); if (p.dead || this.far(this.with) > FAR) this.end(); return; }
    if (!playing || p.dead) { this.ui.over_(null, null); return; }
    if (first && !this.bark && !this.met.has(first.rift)) { this.met.add(first.rift); const c = LIFE[first.rift].calls; this.bark = { who: first, text: c[(Math.random() * c.length) | 0], t: STAY }; }
    if (!first) this.met.clear();
    if (this.bark && (this.bark.t -= dt) <= 0) this.bark = null;
    const n = this.near(), how = !n || this.trouble() ? 0 : touchUI() ? 1 : this.aimed(n) ? 3 : 4, b = this.bark;
    if (b && (!n || n === b.who)) this.ui.over_(b.who.s, b.text, how); else this.ui.over_(how ? n!.s : null, null, how);
  }
  dispose(): void { this.gone = true; this.end(); for (const l of [...this.list]) this.away(l); this.ui?.dispose(); this.ui = null; }
}
