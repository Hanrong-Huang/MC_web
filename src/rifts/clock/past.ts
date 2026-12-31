// What the creatures did in the last seconds, so that it can be taken back: they
// go every step again, last one first. And the blows you landed on them: you are
// not in the tower's time, so your blows still hang where they fell. When a
// creature is drawn back past one, it lands again, and no armour helps, because
// it comes from a time before the armour was turned your way.

import type { Actor } from '../run/Actors';

/** seconds remembered, and how often */
const LONG = 8, GAP = 1 / 40;

interface Mark { w: number; x: number; y: number; z: number; yaw: number; state: string; t: number; walked: number; dir: number; up: 1 | -1 }
interface Blow { w: number; dmg: number; heavy: boolean }
interface Track { marks: Mark[]; blows: Blow[]; /** seconds it was taken back this time */ far: number; from: string }

export class Past {
  private all = new Map<Actor, Track>();

  private of(a: Actor): Track { let t = this.all.get(a); if (!t) this.all.set(a, t = { marks: [], blows: [], far: 0, from: 'idle' }); return t; }

  /** Time ran on: remember where everybody is. `w`: the tower's seconds. */
  note(list: Actor[], w: number): void {
    for (const a of list) {
      if (a.dead || a.kind.id === 'keeper') continue; // (nobody takes him back)
      const t = this.of(a), l = t.marks[t.marks.length - 1];
      if (l && w - l.w < GAP) continue;
      // (the oldest one is used again)
      const m = t.marks.length > LONG / GAP ? t.marks.shift()! : { w: 0, x: 0, y: 0, z: 0, yaw: 0, state: '', t: 0, walked: 0, dir: 1, up: 1 as const };
      m.w = w; m.x = a.pos.x; m.y = a.pos.y; m.z = a.pos.z; m.yaw = a.yaw; m.state = a.state; m.t = a.t; m.walked = a.walked; m.dir = a.n.dir ?? 1; m.up = a.up;
      t.marks.push(m);
    }
    for (const a of this.all.keys()) if (a.dead) this.all.delete(a);
  }

  /** You landed a blow. */
  blow(a: Actor, w: number, dmg: number, heavy: boolean): void { this.of(a).blows.push({ w, dmg, heavy }); }

  /** Time starts to run back. */
  begin(): void { for (const [a, t] of this.all) { t.far = 0; t.from = a.state; } }

  /** Everybody to where they were at `w`; `again` for each blow passed on the way. */
  back(list: Actor[], w: number, dt: number, again: (a: Actor, dmg: number, heavy: boolean) => void, mine: (a: Actor) => boolean = () => true): void {
    for (const a of list) {
      if (a.dead) continue;
      const t = this.all.get(a), l = t?.marks;
      if (!t || !l) continue;
      if (l.length) { if (mine(a)) this.put(a, t, l, w, dt); else while (l.length > 1 && l[l.length - 1].w > w) l.pop(); } // (a friend's game takes that one back)
      while (t.blows.length && t.blows[t.blows.length - 1].w > w) { const b = t.blows.pop()!; again(a, b.dmg, b.heavy); if (a.dead) break; }
    }
  }
  private put(a: Actor, t: Track, l: Mark[], w: number, dt: number): void {
    let last: Mark | null = null;
    while (l.length > 1 && l[l.length - 1].w > w) last = l.pop()!;
    const m = l[l.length - 1], k = last && last.w > m.w ? Math.max(0, Math.min(1, (w - m.w) / (last.w - m.w))) : 0;
    if (last || w < m.w) t.far += w < m.w ? 0 : dt;
    a.pos.x = m.x + (last ? (last.x - m.x) * k : 0); a.pos.y = m.y + (last ? (last.y - m.y) * k : 0); a.pos.z = m.z + (last ? (last.z - m.z) * k : 0);
    a.yaw = a.face = m.yaw; a.state = m.state; a.t = m.t; a.walked = m.walked; a.n.dir = m.dir;
    if (a.up !== m.up) a.turn(); // (in the last rift the way things fall goes by the hour)
    a.vel.x = a.vel.y = a.vel.z = 0; a.held = 0; a.stun = 0;
    if (last && k > 0) l.push(last); // (still between the two)
    if (l.length === 1 && w < m.w) m.w = w; // (as far back as it goes: from here on it is remembered again)
  }
  /** blows of the last `secs` that still hang in the air (0..) */
  hanging(a: Actor, w: number, secs: number): number { const t = this.all.get(a); let n = 0; if (t) for (let i = t.blows.length - 1; i >= 0 && t.blows[i].w > w - secs; i--) n++; return n; }
  /** how long it was taken back this time, and out of what */
  gone(a: Actor): { far: number; from: string } { const t = this.all.get(a); return { far: t?.far ?? 0, from: t?.from ?? 'idle' }; }
  clear(): void { this.all.clear(); }
}
