// Shrink, as far as the main world goes: its time, its rest and when it may end.
// The body itself (collision, eyes, reach, how hard you hit) belongs to the
// engine; whoever makes the player's size changeable fills in `body` and the
// ability appears by itself for those who learnt it.

import type { Player } from '../engine/Player';

export const body: {
  /** Make the player small or full size again. False = no room to grow here (it is asked again a little later). */
  set: ((p: Player, small: boolean) => boolean) | null;
} = { set: null };
