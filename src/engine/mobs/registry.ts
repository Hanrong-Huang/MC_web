// Which model each kind wears, and the shared-template cache behind it.
import * as THREE from 'three';
import { Kit, Template, bake, instantiate, Joints, Built3 } from './rig';
import { Model, ModelMeta } from './parts';
import * as farm from './modelsFarm';
import * as folk from './modelsFolk';
import * as foe from './modelsHostile';
import * as sea from './modelsWater';
import * as wild from './modelsWild';
import { PET_MODELS } from '../pets/models';
import * as tide from '../nether/models';
import * as beast from './modelsBeasts';
import { LOOK } from '../../looks';
import * as kin from './modelsBeasts2';

const MODELS: Record<string, Model> = {
  pig: farm.pig, cow: farm.cow, sheep: farm.sheep, chicken: farm.chicken, rabbit: farm.rabbit,
  wolf: farm.wolf, cat: farm.cat, horse: farm.horse, bat: farm.bat,
  villager: folk.villager, zombie: folk.zombie, husk: folk.husk, drowned: folk.drowned,
  skeleton: foe.skeleton, stray: foe.stray, creeper: folk.creeper, spider: foe.spider, cave_spider: foe.cave_spider,
  phantom: foe.phantom, slime: foe.slime, gloomlure: foe.gloomlure, stone_guardian: foe.stone_guardian,
  cod: sea.cod, salmon: sea.salmon, tropical_fish: sea.tropical_fish, squid: sea.squid, glow_squid: sea.glow_squid,
  dolphin: sea.dolphin, turtle: sea.turtle, jellyfish: sea.jellyfish,
  fox: wild.fox, deer: wild.deer, panda: wild.panda, goat: wild.goat, polar_bear: wild.polar_bear,
  penguin: wild.penguin, duck: wild.duck, frog: wild.frog, hedgehog: wild.hedgehog, red_panda: wild.red_panda,
  parrot: wild.parrot, bee: wild.bee, capybara: wild.capybara, camel: wild.camel, shroomling: wild.shroomling,
  ...PET_MODELS,
  lampwick: tide.lampwick, shellcrab: tide.shellcrab, hornstove: tide.hornstove, charcoal_trader: tide.charcoal_trader,
  wavestrider: tide.wavestrider, bone_whale: tide.bone_whale, forge_guard: tide.forge_guard,
};

/** Which beast stands in for which of the first monsters. */
const BEASTS: Record<string, [string, Model]> = {
  zombie: ['shanxiao', beast.shanxiao], skeleton: ['yu', beast.yu], phantom: ['gudiao', beast.gudiao], slime: ['taisui', beast.taisui],
};
/** Drawn, and still to be agreed: shown only with `__moreBeasts` set. */
const DRAFTS: Record<string, [string, Model]> = {
  stray: ['fuzhu', kin.fuzhu], creeper: ['huodou', kin.huodou], spider: ['xiaoshao', kin.xiaoshao], cave_spider: ['biqian', kin.biqian], husk: ['hanba', kin.hanba], drowned: ['wuzhiqi', kin.wuzhiqi],
};

export interface Rigged {
  mesh: THREE.Group;
  joints: Joints;
  meta: ModelMeta;
  mats: THREE.MeshLambertMaterial[];
  faces: Built3['faces'];
}

const cache = new Map<string, { t: Template; meta: ModelMeta }>();

export function hasModel(kind: string): boolean { return kind in MODELS; }

/** Baby head scale for a kind (young things are mostly head). */
export function babyHead(kind: string): number | null {
  for (const [key, c] of cache) if (key.startsWith(`${kind}:`)) return c.meta.babyHead ?? 1.5;
  return null;
}

/** Stand up a rigged mob, or null when the kind has no such model. */
export function buildRigged(kind: string, variant: number): Rigged | null {
  const b0 = BEASTS[kind] ?? ((LOOK === 'new' || (globalThis as { __moreBeasts?: boolean }).__moreBeasts) ? DRAFTS[kind] : undefined);
  const model = b0?.[1] ?? MODELS[kind];
  if (!model) return null;
  const v = Number.isFinite(variant) ? Math.max(0, Math.min(63, Math.floor(variant))) : 0;
  const key = `${b0?.[0] ?? kind}:${v}`;
  let c = cache.get(key);
  if (!c) {
    const kit = new Kit();
    const meta = model(kit, v);
    c = { t: bake(kit, !!meta.angry), meta };
    cache.set(key, c);
  }
  const b = instantiate(c.t, c.meta.jelly);
  if (b0) b.joints.root.userData.beast = b0[0];
  return { mesh: b.group, joints: b.joints, meta: c.meta, mats: b.mats, faces: b.faces };
}

/** One mob of each material flavour (plain, cut-out, glowing, see-through):
 *  draw them once behind the loading screen so their shader programs are ready
 *  before the first animal walks into view. */
export function warmMobs(): THREE.Object3D[] {
  return ['fox', 'villager', 'drowned', 'slime', 'jellyfish'].map((k) => buildRigged(k, 0)!.mesh);
}
