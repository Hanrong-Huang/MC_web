// What a client tells the others about the entities it simulates: a full state
// when something about one changes, just the position while it only moves, less
// often the farther away the nearest other player is, and nothing at all while
// nobody is near enough to see it. (EntityManager owns the entities; the
// server decides who hears about them, see server/relay.ts.)

import { INTEREST_SLACK, interestRadius, isShoal, isVehicle, pushMove, q, qa, updateGap } from './pack';
import { ENT_FLAGS, type EntState } from './protocol';

export interface Streamed {
  nid: string | null;
  kind: string;
  dead: boolean;
  remote: boolean;
  pos: { x: number; y: number; z: number };
  yaw: number;
}

interface Rec { key: string; ex: string; x: number; y: number; z: number; yw: number; at: number }

/** owner-only extras (trades, breeding timers) as far as they matter to the next owner */
function extrasKey(s: EntState): string {
  const ex = s.ex as { trades?: unknown[]; growT?: number; loveT?: number; breedCooldown?: number } | undefined;
  if (!ex) return '';
  const tens = (v: number | undefined): number => Math.ceil((v ?? 0) / 10);
  return JSON.stringify([ex.trades?.length ? ex.trades : 0, tens(ex.growT), tens(ex.loveT), tens(ex.breedCooldown)]);
}

export class EntityStream {
  private recs = new WeakMap<object, Rec>();

  /** Has the server heard of this one? */
  knows(e: Streamed): boolean { return this.recs.has(e); }
  /** Say everything about it again (it changed hands, or the session is new). */
  forget(e: Streamed): void { this.recs.delete(e); }

  /** One beat: what to send about `list`, given where the other players are. */
  beat(now: number, list: readonly Streamed[], others: readonly { x: number; z: number }[],
    state: (e: Streamed) => EntState): { full: EntState[]; moves: (string | number)[] } {
    const full: EntState[] = [], moves: (string | number)[] = [];
    for (const e of list) {
      if (e.dead || e.remote || !e.nid) continue;
      let near = Infinity;
      for (const o of others) near = Math.min(near, Math.hypot(o.x - e.pos.x, o.z - e.pos.z));
      const rec = this.recs.get(e);
      const vehicle = isVehicle(e.kind);
      const heard = near <= interestRadius(e.kind) + INTEREST_SLACK + 8;
      if (!rec && !heard && !vehicle) continue;
      const gap = heard ? updateGap(e.kind, near) : 2000;
      if (rec && now - rec.at < gap * 0.9) continue;
      const x = q(e.pos.x), y = q(e.pos.y), z = q(e.pos.z), yw = qa(e.yaw);
      const still = !!rec && x === rec.x && y === rec.y && z === rec.z && yw === rec.yw;
      const s = state(e);
      const ex = extrasKey(s);
      const key = this.keyOf(s);
      if (rec && rec.key === key && rec.ex === ex) {
        if (still) continue;
        pushMove(moves, e.nid, e.pos.x, e.pos.y, e.pos.z, e.yaw);
        rec.x = x; rec.y = y; rec.z = z; rec.yw = yw; rec.at = now;
        continue;
      }
      if (rec && rec.ex === ex) delete s.ex;
      full.push(s);
      this.recs.set(e, { key, ex, x, y, z, yw, at: now });
    }
    return { full, moves };
  }

  /** The state without what a move already says or the others work out themselves. */
  private keyOf(s: EntState): string {
    const { x: _x, y: _y, z: _z, yw: _yw, ex: _ex, ...rest } = s;
    if (s.k !== 'arrow') { delete rest.vx; delete rest.vy; delete rest.vz; }
    delete rest.ft; // a fuse burns at the same speed everywhere
    if (rest.f && isShoal(s.k)) { rest.f &= ~ENT_FLAGS.ground; if (!rest.f) delete rest.f; }
    return JSON.stringify(rest);
  }
}
