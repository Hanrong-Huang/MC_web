// A picture of every creature, out of its own model. The rifts' creatures live
// in the rifts' code, which is fetched when their part of the page is looked at.

import type * as THREE from 'three';
import { bake, instantiate, Kit } from '../engine/mobs/rig';
import type { Model } from '../engine/mobs/parts';
import { buildRigged, hasModel } from '../engine/mobs/registry';
import { MobModels } from '../engine/MobModels';
import type { MobKind } from '../engine/EntityManager';
import type { RiftId } from '../rifts/ids';
import { draw, fromModel, type Look } from './render';

/** coats that look best on the page (0 otherwise), and other ways to stand */
const COAT: Record<string, number> = { sheep: 0, slime: 1, magma_cube: 1, rabbit: 0, parrot: 0, tropical_fish: 2, capybara: 1, bone_whale: 0, piglin: 2 };
const TURN: Record<string, [number, number]> = {
  cod: [1.2, 0.2], salmon: [1.2, 0.2], tropical_fish: [1.2, 0.15], dolphin: [1.05, 0.3], turtle: [0.8, 0.6], bat: [0.4, 0.1], phantom: [0.7, 0.7],
  spider: [0.75, 0.5], cave_spider: [0.75, 0.5], bone_whale: [0.9, 0.35], whale_calf: [0.8, 0.4], shellcrab: [0.6, 0.45], bee: [0.8, 0.3], polar_bear: [0.75, 0.25],
  'city:ray': [0.7, 0.62], 'ink:man': [1.25, 0.1], 'ink:lancer': [1.25, 0.1], 'ink:dragon': [0.95, 0.3], 'ink:crane': [0.8, 0.5], 'giant:cat': [0.8, 0.25],
  eaves_ray: [0.7, 0.6], ink_carp: [0.95, 0.3],
};

type Shelf = Record<string, Model>;
const RIFT_MODELS: Partial<Record<RiftId, () => Promise<Shelf>>> = {
  city: async () => { const [f, d, r] = await Promise.all([import('../rifts/city/foeModels'), import('../rifts/city/doors'), import('../rifts/city/rayModel')]); return { imp: f.impModel, guard: f.guardModel, bearer: f.bearerModel, house: f.houseModel, doors: d.doorsModel, ray: r.rayModel }; },
  ink: async () => { const f = await import('../rifts/ink/foeModels'); return { man: f.manModel, lancer: f.lancerModel, imp: f.impModel, crane: f.craneModel, carp: f.carpModel, seal: f.sealModel, faint: f.faintModel, brolly: f.brollyModel }; },
  clock: async () => { const [f, k] = await Promise.all([import('../rifts/clock/models'), import('../rifts/clock/keeperModel')]); return { guard: f.guardModel, bow: f.bowModel, beetle: f.beetleModel, cuckoo: f.cuckooModel, bell: f.bellModel, keeper: k.keeperModel }; },
  giant: async () => { const [f, c] = await Promise.all([import('../rifts/giant/foeModels'), import('../rifts/giant/catModel')]); return { beetle: f.beetleModel, soldier: f.soldierModel, top: f.topModel, major: f.majorModel, cat: c.catModel }; },
};
const shelves: Partial<Record<RiftId, Shelf>> = {};
/** Fetch the models of one rift; the pictures can be drawn once it is done. */
export async function fetchModels(rift: RiftId): Promise<void> { shelves[rift] ??= await RIFT_MODELS[rift]?.() ?? {}; }
export const haveModels = (rift: RiftId): boolean => !!shelves[rift];

let old: MobModels | null = null;
function body(id: string, coat: number): THREE.Object3D | null {
  const [rift, kind] = id.split(':');
  if (kind) {
    if (id === 'ink:dragon') return buildRigged('ink_carp', 2)!.mesh; // (in the scroll it is drawn, not built)
    const model = shelves[rift as RiftId]?.[kind];
    if (!model) return null;
    const kit = new Kit(), meta = model(kit, 0);
    return instantiate(bake(kit), meta.jelly).group;
  }
  if (hasModel(id)) return buildRigged(id, coat)!.mesh;
  return (old ??= new MobModels()).build(id as MobKind, coat).mesh;
}

/** The picture in its own colours, `size` dots square; null while its model isn't there. */
export function portrait(id: string, size: number, coat = COAT[id] ?? 0): HTMLCanvasElement | null {
  const b = body(id, coat);
  if (!b) return null;
  b.position.set(0, 0, 0);
  const [yaw, pitch] = TURN[id] ?? [0.62, 0.24], look: Look = { w: size, h: size, yaw: yaw + Math.PI, pitch, rim: 3 };
  return draw(fromModel(b), look);
}
