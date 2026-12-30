// Shrink, as far as the main world goes: its time, its rest and when it may end.
// The body itself (collision, eyes, reach, how hard you hit) belongs to the
// engine (Player.resize).

import type { Player } from '../engine/Player';
import type { World } from '../engine/World';
import { BEAN, roomToGrow } from '../rifts/giant/size';

export const body: {
  /** Make the player small or full size again. False = no room to grow here (it is asked again a little later). */
  set: ((p: Player, small: boolean, w: World) => boolean) | null;
} = {
  set: (p, small, w) => {
    if (small) { p.resize(BEAN); return true; }
    if (p.size === 1) return true;
    const to = p.dead ? p.pos : roomToGrow(w, p.pos);
    if (!to) return false;
    p.pos.x = to.x; p.pos.y = to.y; p.pos.z = to.z;
    p.resize(1);
    return true;
  },
};
