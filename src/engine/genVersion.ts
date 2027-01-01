// On its own so the title screen can read it without the generator.

/** Terrain generator version. Unedited chunks are never saved, they are
 *  generated again from the seed, so a world keeps the version it was created
 *  with: anything that moves the ground, biomes or structures must be gated on
 *  `genV >= 2`. 1 = worlds from before the version existed. A server
 *  says in its welcome which one its world has. */
export const GEN_VERSION = 2;
