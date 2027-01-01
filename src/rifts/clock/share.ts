// The clocktower with friends. There is one time in the tower, and whoever holds
// the button turns it back for everybody; each spends sand of their own, and one
// can go on where the other's runs out. Every game runs the tower for itself:
// whoever turns it back (or leads) says from time to time how late it is, and the
// others come round to that. Fights and the Timekeeper go by whoever leads.
// (The creatures: together/Party.ts.)

import type { Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Told } from '../together/Band';
import type { Shared } from '../together/Party';
import { KINDS } from './foes';
import type { Fight } from './fight';
import type { KeeperTold } from './keeper';
import type { Clock } from './level';
import { RATE } from './time';

interface State { f: [Fight['state'], number, number][]; w: number[]; g: number; /** the face: not met, met (from which stage), beaten */ c: ['wait' | 'met' | 'won', number, number]; t: Hour; k?: KeeperTold }
/** when it was said, the tower's time and hour, and where its works are (null: they sleep) */
type Hour = [number, number, number, (number | null)[]];
const r2 = (v: number): number => Math.round(v * 100) / 100;

export class TowerShare implements Shared {
  readonly kinds: Record<string, Kind> = KINDS;
  readonly own = new Set(['plan', 'tok', 'due', 'dot', 'hit', 'ran', 'rung', 'bowl', 'seed', 'key', 'clang', 'mill', 'wall', 'idle']);
  /** friends who hold it just now */
  readonly by = new Set<number>();
  private said = ''; private again = 0; private t = 0; private hourT = 0; private last = 0;
  /** (what comes of something heard is not told once more) */
  private deaf = false;
  constructor(private tower: Clock, private run: Run) {}

  /** (every game plays the Timekeeper: keeper.ts) */
  local(k: Kind): boolean { return k.id === 'keeper'; }
  private say(...t: Told): void { if (!this.deaf) this.run.party?.level(...t); }

  // --- the time of the tower ----------------------------------------------------------------------

  get turning(): boolean { for (const id of this.by) { const f = this.run.party?.mates.get(id); if (f && !f.dead && !f.down && f.quiet < 3) return true; } return false; }
  /** You took hold of it, or let go. */
  turns(on: boolean): void { this.say('back', on ? 1 : 0, this.hour()); this.hourT = on ? 0.25 : 1.5; this.last = on ? 0 : 0.6; }
  private hour(): Hour { const t = this.tower.time; return [r2(this.run.party!.clock), r2(t.w), r2(t.h), this.tower.dials().map((d) => (d.awake ? r2(d.t) : null))]; }
  private heed(h: Hour, from: number): void {
    const t = this.tower.time, party = this.run.party!;
    if (!Array.isArray(h) || (t.own && party.me < from)) return;
    const late = Math.max(0, Math.min(0.4, party.clock - h[0])) * (this.by.has(from) ? -RATE : 1);
    t.heed(h[1] + late);
    if (Math.abs(h[2] - t.h) > 1) t.h = h[2];
    this.tower.dials().forEach((d, i) => { const q = h[3][i]; if (q !== null && q !== undefined) d.heed(q + late, true); });
  }
  /** One of its works woke up. */
  woke(i: number): void { this.say('woke', i); }
  gong(i: number): void { this.say('gong', i); }
  opened(i: number): void { this.say('open', i); }
  /** Time stands still, for all of them. */
  still(secs: number): void { this.say('still', secs); }

  // --- the state of things --------------------------------------------------------------------------

  tell(): State {
    const c = this.tower, k = c.face.keeper;
    return { f: c.fights.map((f) => [f.state, f.wave, Math.round(f.took * 10) / 10]), w: c.weighed.map((q) => (q.open ? 1 : 0)), g: c.gongs[2].rung ? 1 : 0,
      c: [c.face.state === 'wait' ? 'wait' : c.face.state === 'won' ? 'won' : 'met', c.face.from, c.face.brief ? 1 : 0], t: this.hour(), ...(k ? { k: k.tell() } : {}) };
  }
  take(raw: unknown): void {
    const s = raw as State, c = this.tower;
    if (!s || !Array.isArray(s.f)) return;
    this.deaf = true;
    s.f.forEach(([state, wave, took], i) => {
      const f = c.fights[i];
      if (!f) return;
      if (state === 'on' && f.state === 'wait') f.begin();
      if (state === 'on' && f.state === 'on') { f.wave = wave; f.took = Math.max(f.took, took); }
      else if (state === 'over' || state === 'done') f.finish();
    });
    s.w.forEach((on, i) => { if (on && !c.weighed[i].open) c.weighed[i].open = true; });
    if (s.g && !c.gongs[2].rung) c.gongs[2].strike();
    if (s.t && !this.by.size && !c.time.own) { if (Math.abs(s.t[1] - c.time.w) > 3) { c.time.w = s.t[1]; c.time.h = s.t[2]; c.dials().forEach((d, i) => { const q = s.t[3][i]; if (typeof q === 'number') { d.awake = true; d.t = q; } }); } }
    if (s.c[0] === 'met' && c.face.state === 'wait') c.face.meet(s.c[1], !!s.c[2]);
    if (s.k) c.face.keeper?.take(s.k);
    this.deaf = false;
  }

  hear(t: Told, from: number): void {
    const c = this.tower, lead = this.run.party!.leads, k = c.face.keeper, n = t.slice(1) as number[];
    this.deaf = true;
    switch (t[0]) {
      case 's': if (!lead) this.take(t[1]); break;
      case 'back': if (t[1]) this.by.add(from); else this.by.delete(from); this.heed(t[2] as Hour, from); break;
      case 'hour': this.heed(t[1] as Hour, from); break;
      case 'still': c.time.still = Math.max(c.time.still, n[0]); break;
      case 'woke': { const d = c.works[n[0]]?.dial; if (d) d.awake = true; break; }
      case 'gong': c.gongs[n[0]]?.strike(); break;
      case 'open': if (c.weighed[n[0]]) c.weighed[n[0]].open = true; break;
      case 'near': { const f = c.fights.find((q) => q.plan.s0 === t[1]); if (lead && f?.state === 'wait') f.close(); break; }
      case 'rise': c.fights.find((q) => q.plan.s0 === t[1])?.rises(t[2] as string, n[2], n[3], n[4]); break;
      case 'arrow': c.pack.fly(n[0], n[1], n[2] as 1 | -1, this.actor(t[4])); break;
      case 'bomb': { const a = this.actor(t[2]); if (a) c.pack.lob(a, n[0], true); break; }
      case 'wave': c.pack.wave(n[0], n[1], n[2], n[3], this.actor(t[5]), true); break;
      case 'meet': if (lead) c.face.meet(); break;
      case 'mercy': k?.arena.mercy(true); break;
      case 'k': if (!lead) k?.take(t[1] as KeeperTold); break;
      case 'kb': case 'kh': case 'kd': case 'kt': case 'ks': case 'kf': k?.hear(t); break;
    }
    this.deaf = false;
  }
  private actor(id: unknown): ReturnType<Run['actors']['add']> | null { return this.run.actors.list.find((a) => a.net?.id === id) ?? null; }

  update(dt: number): void {
    const party = this.run.party!, c = this.tower, t = c.time, k = c.face.keeper;
    for (const id of this.by) if (!party.mates.has(id)) this.by.delete(id);
    if (k && k.led !== party.leads) k.lead(party.leads);
    if (!party.with) return;
    // how late it is: from whoever turns it back; else, now and then, from whoever leads
    if ((this.hourT -= dt) <= 0 || (this.last > 0 && (this.last -= dt) <= 0)) {
      const mine = t.own || this.last < 0; this.last = 0; this.hourT = t.own ? 0.25 : 1.5; // (< 0: you have just let go, and it runs on again)
      if (mine || (!this.turning && party.leads)) this.say('hour', this.hour());
    }
    if ((this.shareT -= dt) <= 0) { this.shareT = 0.4; this.spread(); }
    if (!party.leads || (this.t -= dt) > 0) return;
    this.t = 0.2;
    const s = this.tell(), key = JSON.stringify([s.f.map((f) => [f[0], f[1]]), s.w, s.g, s.c]);
    if (key === this.said && (this.again += 0.2) < 2) return;
    this.said = key; this.again = 0; delete s.k; // (he is spoken of more often than that)
    party.level('s', s);
  }

  /** Somebody has joined you in a fight and nobody is after them: one of yours goes for them. */
  private spread(): void {
    const party = this.run.party!, f = this.tower.fights.find((q) => q.state === 'on'), l = this.run.actors.list.filter((a) => !a.dead && a.kind.speed && a.net);
    if (!f) return;
    for (const s of f.hunted()) {
      if (s.id === party.me || l.some((a) => a.net!.owner === s.id)) continue;
      const mine = l.filter((a) => a.net!.owner === party.me && a.kind.weight < 0.8), a = mine.find((q) => (q.state === 'idle' || q.state === 'close') && q.stun <= 0);
      if (mine.length > 1 && a) party.give(a, s.id);
    }
  }
  private shareT = 0;

  led(): void { for (const f of this.tower.fights) if (f.state === 'on') f.takes(); }
}
