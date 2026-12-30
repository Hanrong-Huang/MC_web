// Who hears about which entity, and how often. The core keeps every shared
// entity's latest state here; each player only gets the ones near them (fewer
// updates the farther away), packed into one message per beat.

import { INTEREST_SLACK, interestRadius, packPose, pushMove, updateGap } from '../src/net/pack';
import type { EntState, Pose, ServerMsg } from '../src/net/protocol';

/** A shared entity: who simulates it (0 = nobody right now) and its latest state. */
export interface NetEnt { owner: number; s: EntState; /** version of the last full / moving change */ fv: number; mv: number }

/** What one player has been told. */
export class View {
  /** entity → version and time of the last update sent */
  known = new Map<string, { v: number; t: number }>();
  /** changed, but it was too soon to say so again */
  pending = new Set<string>();
  poses = new Map<number, { v: number; t: number }>();
  scanAt = 0;
}

export interface Viewer {
  id: number;
  rev: number;
  pose: Pose | null;
  poseV: number;
  view: View;
}

const BEAT = 45;
const SCAN = 500;
/** other players farther than this only need a rough position */
const POSE_NEAR = 160;
const POSE_SLOW = 1000;

export class Relay {
  readonly ents = new Map<string, NetEnt>();
  private ver = 1;
  private changed = new Set<string>();
  private posesChanged = false;
  private last = 0;

  /** Store a full state (or the changed part of one). */
  put(id: string, owner: number, s: EntState): NetEnt {
    const v = ++this.ver;
    const cur = this.ents.get(id);
    const e: NetEnt = { owner, s: cur ? { ...cur.s, ...s } : s, fv: v, mv: v };
    // a flag that went away isn't in the new state: it must not live on in the old one
    if (cur) for (const k of ['f', 'st', 'ft', 'on'] as const) if (s[k] === undefined) delete e.s[k];
    this.ents.set(id, e);
    this.changed.add(id);
    return e;
  }

  move(id: string, x: number, y: number, z: number, yw: number): void {
    const e = this.ents.get(id);
    if (!e) return;
    e.s.x = x; e.s.y = y; e.s.z = z; e.s.yw = yw;
    e.mv = ++this.ver;
    this.changed.add(id);
  }

  delete(id: string): void { this.ents.delete(id); }

  posed(c: Viewer): void { c.poseV = ++this.ver; this.posesChanged = true; }

  /** `c` just learned (or now simulates) this entity through another message. */
  told(c: Viewer, id: string, mine: boolean, now: number): void {
    if (mine) { c.view.known.delete(id); c.view.pending.delete(id); } else c.view.known.set(id, { v: ++this.ver, t: now });
  }

  /** Send everyone what they should know by now. Called on every message and
   *  every second; works in beats of ~50 ms. */
  flush(viewers: readonly Viewer[], now: number, send: (c: Viewer, msg: ServerMsg) => void, force = false): void {
    if (!force && now - this.last < BEAT) return;
    this.last = now;
    const changed = this.changed;
    this.changed = new Set();
    const poses = this.posesChanged;
    this.posesChanged = false;
    let slow = false;
    for (const c of viewers) {
      if (c.rev < 2) continue;
      const msg: Extract<ServerMsg, { t: 's' }> = { t: 's' };
      const v = c.view, me = c.pose;
      if (poses || v.poses.size < viewers.length - 1) {
        const list: number[][] = [];
        for (const o of viewers) {
          if (o === c || !o.pose) continue;
          const k = v.poses.get(o.id);
          if (k && k.v >= o.poseV) continue;
          const near = !!me && me.dim === o.pose.dim && Math.hypot(me.x - o.pose.x, me.z - o.pose.z) < POSE_NEAR;
          if (k && !near && now - k.t < POSE_SLOW) { slow = true; continue; }
          v.poses.set(o.id, { v: o.poseV, t: now });
          list.push([o.id, ...packPose(o.pose)]);
        }
        if (list.length) msg.p = list;
      }
      if (me) this.entsFor(c, me, changed, now, msg);
      if (msg.p || msg.m || msg.e || msg.o) send(c, msg);
    }
    if (slow) this.posesChanged = true;
  }

  private entsFor(c: Viewer, me: Pose, changed: ReadonlySet<string>, now: number, msg: Extract<ServerMsg, { t: 's' }>): void {
    const v = c.view;
    const full: EntState[] = [], moves: (string | number)[] = [], out: string[] = [];
    const visit = (id: string): void => {
      const e = this.ents.get(id);
      const k = v.known.get(id);
      if (!e) { if (k) { v.known.delete(id); out.push(id); } return; }
      if (e.owner === c.id) return;
      const d = e.s.d === me.dim ? Math.hypot(me.x - e.s.x, me.z - e.s.z) : Infinity;
      const r = interestRadius(e.s.k);
      if (!k) {
        if (d > r) return;
        v.known.set(id, { v: this.ver, t: now });
        full.push(e.s);
        return;
      }
      if (d > r + INTEREST_SLACK) { v.known.delete(id); v.pending.delete(id); out.push(id); return; }
      if (e.fv <= k.v && e.mv <= k.v) return;
      if (e.fv <= k.v && now - k.t < updateGap(e.s.k, d) * 0.8) { v.pending.add(id); return; }
      if (e.fv > k.v) full.push(e.s); else pushMove(moves, id, e.s.x, e.s.y, e.s.z, e.s.yw);
      k.v = this.ver; k.t = now;
    };
    const waiting = v.pending;
    v.pending = new Set();
    for (const id of waiting) if (!changed.has(id)) visit(id);
    for (const id of changed) visit(id);
    if (now - v.scanAt >= SCAN) {
      // things that came into range (or left it) because the player moved
      v.scanAt = now;
      for (const id of v.known.keys()) if (!this.ents.has(id)) visit(id);
      for (const id of this.ents.keys()) visit(id);
    }
    if (full.length) msg.e = full;
    if (moves.length) msg.m = moves;
    if (out.length) msg.o = out;
  }
}
