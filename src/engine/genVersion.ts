// On its own so the title screen can read it without the generator.

/** Terrain generator version. Unedited chunks are never saved, they are
 *  generated again from the seed, so a world keeps the version it was created
 *  with: anything that moves the ground, biomes or structures must be gated on
 *  its version. 1 = worlds from before the version existed; 2 = the wide
 *  world; 3 = the rifts: ruins round their gates, the stone ring beside the
 *  start, ground kept free for what a finished rift adds. A server
 *  says in its welcome which one its world has. */
export const GEN_VERSION = 3;
