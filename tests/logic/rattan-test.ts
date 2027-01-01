// Rattan armour: between leather and copper, woven from vines, good against what flies, bad against fire; what others see of it travels with the pose.
import { B, I, def, repairMaterial, enchantsFor, CREATIVE_ITEMS } from '../../src/engine/Blocks';
import { matchRecipe } from '../../src/engine/Inventory';
import { wideDrops } from '../../src/engine/WideWorld';
import { CANE, RATTAN, canes, isFire, isShot, wornBits } from '../../src/engine/Rattan';
import { packPose, unpackPose } from '../../src/net/pack';
import type { Pose } from '../../src/net/protocol';

let failed = 0;
const check = (name: string, ok: boolean, info: unknown = ''): void => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(info)}`}`); };
const suit = (ids: number[]): { id: number; count: number }[] => ids.map((id) => ({ id, count: 1 }));
const points = (ids: number[]): number => ids.reduce((n, id) => n + def(id).armor!.points, 0);

const leather = [I.LEATHER_HELMET, I.LEATHER_CHEST, I.LEATHER_LEGS, I.LEATHER_BOOTS], copper = [I.COPPER_HELMET, I.COPPER_CHEST, I.COPPER_LEGS, I.COPPER_BOOTS];
check('between leather and copper', points(leather) < points(RATTAN) && points(RATTAN) < points(copper), [points(leather), points(RATTAN), points(copper)]);
check('slot by slot', RATTAN.every((id, i) => def(id).armor!.slot === i));
const V = B.VINES;
for (const [out, w, grid] of [[I.RATTAN_HELMET, 3, [V, V, V, V, 0, V, 0, 0, 0]], [I.RATTAN_CHEST, 3, [V, 0, V, V, V, V, V, V, V]], [I.RATTAN_LEGS, 3, [V, V, V, V, 0, V, V, 0, V]], [I.RATTAN_BOOTS, 3, [0, 0, 0, V, 0, V, V, 0, V]]] as [number, number, number[]][])
  check(`woven from vines: ${def(out).name}`, matchRecipe(grid.map((id) => (id ? { id, count: 1 } : null)), w)?.id === out);
check('mended with vines, can be enchanted, in the creative bag', RATTAN.every((id) => repairMaterial(id) === V && enchantsFor(id).some((e) => e.id === 'protection') && CREATIVE_ITEMS.includes(id)));
{ let n = 0; for (let i = 0; i < 1000; i++) if (wideDrops(B.JUNGLE_LEAVES, false, () => i / 1000)?.some(([id]) => id === V)) n++; check('vines in the crown of a jungle tree', n > 40 && n < 150, n); }

check('pieces are counted where they belong', canes(suit(RATTAN)) === 4 && canes([null, ...suit([I.RATTAN_CHEST]), null, null]) === 1 && canes(suit(leather)) === 0);
check('a third less from arrows, half as much again from fire', Math.abs(4 * CANE.shot - 1 / 3) < 1e-9 && 4 * CANE.fire === 0.5);
const hot = ['Went up in flames', 'Went for a dip in the lava', 'Burned to death', 'Burnt to a crisp whilst fighting {who}', 'Burned by {who}', 'Stood on hot coals', 'Walked into a campfire', 'Fireballed by {who}'];
check('what fire is', hot.every((c) => isFire(c)) && !isFire('Shot by {who}') && !isFire('Slain by {who}', 'zombie') && isFire('Slain by {who}', 'magma_cube') && isFire(undefined, 'lampwick') && !isFire('Drowned##death'));
check('what flies', isShot('Shot by {who}') && !isShot('Slain by {who}') && !isShot(undefined));

const pose: Pose = { x: 1.5, y: 64, z: -3.25, yaw: 1, pitch: 0.2, dim: 'overworld', view: 8, sneak: false, held: 0, swing: 3, dead: false, riding: false, sleeping: false, mode: 'survival' };
check('worn bits', wornBits(suit(RATTAN), false) === 15 && wornBits(suit(RATTAN), true) === 31 && wornBits(suit(leather), true) === 0);
check('travels with the pose', unpackPose(packPose({ ...pose, worn: 31 }))?.worn === 31 && unpackPose(packPose({ ...pose, worn: 5, size: 0.5 }))?.size === 0.5 && unpackPose(packPose({ ...pose, worn: 5, size: 0.5 }))?.worn === 5);
check('nothing worn costs nothing', packPose(pose).length === 10 && unpackPose(packPose(pose))?.worn === undefined);

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
