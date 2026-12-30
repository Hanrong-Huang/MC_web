// The bodies of the pets that have a line of their own, and how they move.

import type { Entity } from '../EntityManager';
import type { Joints } from '../mobs/rig';
import type { MobX } from '../mobs/state';
import type { Quad } from '../mobs/anim';
import type { Model } from '../mobs/parts';
import { ray, rayPose } from './rayModel';
import { carp, carpPose } from './carpModel';
import { owl, owlPose } from './owlModel';
import { fluff, fluffPose } from './fluffModel';
import { fox, foxPose } from './foxModel';
import { whale, whalePose } from './whaleModel';
import { block, blockPose } from './blockModel';
import { TIDE_POSES } from './tidePoses';

export const PET_MODELS: Record<string, Model> = { eaves_ray: ray, ink_carp: carp, cog_owl: owl, fluffling: fluff, ash_fox: fox, whale_calf: whale, blocklet: block };
export const PET_POSES: Record<string, (e: Entity, J: Joints, x: MobX, dt: number) => void> = { eaves_ray: rayPose, ink_carp: carpPose, cog_owl: owlPose, fluffling: fluffPose, ash_fox: foxPose, whale_calf: whalePose, blocklet: blockPose, ...TIDE_POSES };
/** Those that walk on four legs use the common gait (mobs/anim.ts), by form. */
export const PET_QUADS: Record<string, (Quad | undefined)[]> = {
  fluffling: [undefined, { drop: 4.6, graze: [-0.5, -0.2], tail: [0.25, 1.7, 'y'], sit: [0.6, 3], bob: 1.3 }, { drop: 10, graze: [-0.5, -0.2], a: 0.55, tail: [0.16, 1.7, 'y'], sit: [0.5, 6], bob: 1.4 }],
  blocklet: [undefined, undefined, { drop: 6, graze: [-0.5, -0.2], a: 0.6, tail: [0.2, 1.7, 'y'], sit: [0.5, 4], bob: 1.4 }],
  ash_fox: [{ drop: 4.4, graze: [-0.7, -0.3], a: 0.7, tail: [0.22, 2, 'y'], sit: [0.5, 2], bob: 1.3 }, { drop: 5.4, graze: [-0.7, -0.3], tail: [0.2, 1.8, 'y'], sit: [0.55, 3.4], bob: 1.3 }, { drop: 7, graze: [-0.7, -0.3], sit: [0.55, 4.4], bob: 1.3 }],
};
