// The Inverted City with friends: which fights are on or won, which scales are
// weighed down, how the ray does. Whoever leads says so; the others tell them
// what they have come upon. (The creatures and the loads: together/Party.ts.)

import type { Kind } from '../run/Actors';
import type { Run } from '../run/Run';
import type { Told } from '../together/Band';
import type { Shared } from '../together/Party';
import { cask } from './barrels';
import { KINDS, type FoeId } from './foes';
import type { City, Fight } from './level';
import { heap, load } from './pull';
import type { RayTold } from './ray';

interface State { f: [Fight['state'], number, number, Fight['queue']][]; r: string[]; /** the court: not met, met (from which stage), beaten */ c: ['wait' | 'met' | 'won', number]; ray?: RayTold }

export class CityShare implements Shared {
  readonly kinds: Record<string, Kind> = { ...KINDS, load, heap };
  private said = '';
  private t = 0;
  private asked = 0;
  constructor(private city: City, private run: Run) {}

  /** (the ray is played by every game, and so are the barrels) */
  local(k: Kind): boolean { return k === cask || k.id === 'ray'; }

  tell(): State {
    const c = this.city, court = c.court;
    return {
      f: c.fights.map((f) => [f.state, f.wave, Math.round(f.took * 10) / 10, f.queue]),
      r: c.riddles.filter((r) => r.done).map((r) => r.plan.id),
      c: [court.state === 'wait' ? 'wait' : court.state === 'won' ? 'won' : 'met', court.from],
      ...(court.ray ? { ray: court.ray.tell() } : {}),
    };
  }

  take(raw: unknown): void {
    const s = raw as State, c = this.city;
    if (!s || !Array.isArray(s.f)) return;
    s.f.forEach(([state, wave, took, queue], i) => {
      const f = c.fights[i];
      if (!f) return;
      if (state === 'on' && f.state === 'wait') c.close(f, true);
      if (state === 'on' && f.state === 'on') { f.wave = wave; f.took = Math.max(f.took, took); f.queue = queue.filter((q) => (q.id as FoeId) in KINDS); }
      else if ((state === 'over' || state === 'done') && f.state === 'on') c.won(f);
      else if (state === 'done' && f.state === 'wait') f.state = 'done';
    });
    for (const r of c.riddles) if (s.r.includes(r.plan.id)) r.solve();
    if (s.c[0] !== 'wait' && c.court.state === 'wait' && s.c[0] === 'met') c.court.meet(s.c[1]);
    if (s.ray && c.court.ray) c.court.ray.take(s.ray, true);
  }

  /** You are at a fight that has not begun: whoever leads begins it. */
  near(n: number): void {
    if (this.asked > 0) return;
    this.asked = 0.4; this.run.party!.level('near', n);
  }

  hear(t: Told, _from: number): void {
    const c = this.city, lead = this.run.party!.leads, ray = c.court.ray;
    switch (t[0]) {
      case 's': if (!lead) this.take(t[1]); break;
      case 'near': { const f = c.fights.find((q) => q.n === t[1]); if (lead && f?.state === 'wait') c.close(f); break; }
      case 'calls': if (lead) c.pack.calls++; break;
      case 'rid': c.riddles.find((r) => r.plan.id === t[1])?.solve(); break;
      case 'cask': c.barrels.broken(t[1] as number); break;
      case 'toss': c.pack.tossed(t.slice(1) as Parameters<City['pack']['tossed']>[0]); break;
      case 'home': c.pack.sentHome(t[1] as string); break;
      case 'wave': c.pack.wave(...(t.slice(1) as [number, number, number, 1 | -1, number, number])); break;
      case 'meet': if (lead) c.court.meet(this.run.save.bag?.stage ?? 0); break;
      case 'ray': if (!lead) { if (!ray && c.court.state === 'wait') break; ray?.take(t[1] as RayTold, !!t[2]); } break;
      case 'rh': case 'rj': case 'rs': case 'rc': case 'rb': ray?.hear(t[0], (t[1] as number) ?? 0, (t[2] as number) ?? 0); break;
    }
  }

  update(dt: number): void {
    const party = this.run.party!;
    this.asked -= dt;
    // (back after the line was down: somebody else leads it now)
    const ray = this.city.court.ray;
    if (ray?.led && !party.leads) ray.led = false;
    if (!party.leads || !party.with || (this.t -= dt) > 0) return;
    this.t = 0.2;
    const s = this.tell(), key = JSON.stringify([s.f.map((f) => [f[0], f[1], f[3].length]), s.r, s.c]);
    delete s.ray; // (it speaks for itself)
    if (key === this.said && (this.again += 0.2) < 2) return;
    this.said = key; this.again = 0;
    party.level('s', s);
  }
  private again = 0;

  /** You lead now: what is still to come comes from you. */
  led(): void {
    const ray = this.city.court.ray;
    if (ray) ray.lead();
    for (const f of this.city.fights) if (f.state === 'on') f.next = 0.4;
  }
}
