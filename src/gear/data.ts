// The numbers of the four pieces of gear, one from each rift. Each has one
// thing it does in a fight, in the main world and in the rifts alike.

import { E } from '../echoes/ids';
import type { RiftId } from '../rifts/ids';

export const GEAR_OF: Partial<Record<RiftId, number>> = { city: E.TILE_BOOTS, ink: E.STRAW_CLOAK, clock: E.POCKET_WATCH, giant: E.PIN_LANCE };

/** Tile-soled boots: a fall of `from` blocks breaks into a ring that throws whoever
 *  is in it (2 to 8 damage by the height); your own harm is halved. */
export const SOLES = { from: 4, reach: 3.2, most: 8, own: 0.5, /** in a rift: how much wider your slams land */ slam: 1.25 };
/** Straw cloak: being hit splashes ink; what is close goes at two fifths for two seconds. */
export const CLOAK = { reach: 4, secs: 2, rest: 5, pace: 0.4, /** colour the ink rain can't wash off, blocks to each side */ dry: 5 };
/** Pocket watch: held for a moment, it stops what is close for three seconds. Big ones shake it off sooner. */
export const WATCH = { hold: 0.35, reach: 8, secs: 3, big: 1.2, rest: 30 };
/** Pin lance: how much further than a blade it gets, and how much slower it is in the rifts. */
export const LANCE = { more: 1.5, slow: 1.25 };

/** What landing costs, with the boots on or with the tile lantern near. */
export const landing = (dmg: number, boots: boolean, soft: boolean): number => (soft ? 0 : boots ? Math.floor(dmg * SOLES.own) : dmg);
/** What the ring does to whoever is in it. */
export const ring = (fall: number): number => (fall < SOLES.from ? 0 : Math.min(SOLES.most, Math.round(1 + fall * 0.4)));
