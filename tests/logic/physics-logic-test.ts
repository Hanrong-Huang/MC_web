// Lightweight Node-side collision regressions. Bundle with esbuild, then run
// the resulting module under Node; no DOM, renderer, or browser is required.
import { B } from '../../src/engine/Blocks.ts';
import { canHopUp, moveEntity, overlapsAny, wayOut } from '../../src/engine/Physics.ts';
import type { World } from '../../src/engine/World.ts';

let failures = 0;
function check(name: string, cond: boolean): void {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  if (!cond) failures++;
}

function testWorld(cells: Array<[number, number, number, number]>, meta: Array<[number, number, number, number]> = []): World {
  const blocks = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  const bedFacings = new Map(meta.map(([x, y, z, value]) => [`${x},${y},${z}`, value]));
  return {
    getBlock: (x: number, y: number, z: number): number => blocks.get(`${x},${y},${z}`) ?? B.AIR,
    bedFacings,
    doorStates: new Map(),
    doorShape: (): null => null,
  } as unknown as World;
}

const playerBox = { w: 0.6, h: 1.8 };

// A sub-EPS overlap with the side of a tall wall must not turn that wall into
// ground during the following downward collision pass.
const wall = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.STONE], [1, 2, 0, B.STONE],
  [1, 3, 0, B.STONE], [1, 4, 0, B.STONE],
]);
const wallPos = { x: 0.70075, y: 1.001, z: 0.5 };
const wallVel = { x: 0, y: -0.1, z: 0 };
moveEntity(wall, wallPos, wallVel, 0.1, playerBox, false, true);
check('shallow wall overlap does not lift entity', wallPos.y < 1.01);

// Normal low-ledge stepping must remain intact.
const slab = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.COBBLE_SLAB],
]);
const slabPos = { x: 0.6, y: 1.001, z: 0.5 };
const slabVel = { x: 2, y: 0, z: 0 };
moveEntity(slab, slabPos, slabVel, 0.1, playerBox, false, true);
check('slab still steps to its top', Math.abs(slabPos.y - 1.501) < 1e-6 && slabPos.x > 0.6);

// A stair is two successive half-block ledges. Facing +x puts its raised half
// at x >= 1.5, so walking through the cell should climb both levels.
const stair = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.COBBLE_STAIRS],
], [[1, 1, 0, 3]]);
const stairPos = { x: 0.6, y: 1.001, z: 0.5 };
const stairVel = { x: 2, y: 0, z: 0 };
moveEntity(stair, stairPos, stairVel, 0.4, playerBox, false, true);
check('stair still climbs both half-block levels', Math.abs(stairPos.y - 2.001) < 1e-6);

const hopPos = { x: 0.6, y: 1.001, z: 0.5 };
const fullLedge = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.STONE],
]);
check('one-block ledge is a valid auto-jump target', canHopUp(fullLedge, hopPos, playerBox, 1, 0, 1.25));

const fence = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.OAK_FENCE],
]);
check('1.5-block fence is not an auto-jump target', !canHopUp(fence, hopPos, playerBox, 1, 0, 1.25));

const stackedWall = testWorld([
  [0, 0, 0, B.STONE],
  [1, 1, 0, B.STONE], [1, 2, 0, B.STONE],
]);
check('blocked headroom is not an auto-jump target', !canHopUp(stackedWall, hopPos, playerBox, 1, 0, 1.25));

// Being inside a block (a door shut on you, sand on your head, a piston) must
// never throw you out on its far side, let you walk further in, or drop you.
const floor: Array<[number, number, number, number]> = [];
for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) floor.push([x, 0, z, B.STONE]);
for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
  // half inside the block at 1,1..2,0, walking further in, then back out
  const w = testWorld([...floor, [1, 1, 0, B.STONE], [1, 2, 0, B.STONE]]);
  const pos = { x: 0.9, y: 1.001, z: 0.5 }, from = { ...pos };
  let jump = 0;
  for (let i = 0; i < 20; i++) {
    const v = { x: dx * 4, y: -1, z: dz * 4 }, was = { ...pos };
    moveEntity(w, pos, v, 1 / 30, playerBox, false, true);
    jump = Math.max(jump, Math.hypot(pos.x - was.x, pos.z - was.z));
  }
  check(`inside a wall, walking ${dx},${dz}: no leap`, jump < 0.4 && pos.y > 0.99);
  if (dx === 1) check('  and no deeper', pos.x <= from.x + 0.001);
  if (dx === -1) check('  and out again', !overlapsAny(w, pos, playerBox));
}
{
  const w = testWorld([...floor, [0, 1, 0, B.SAND]]);
  const pos = { x: 0.5, y: 1.001, z: 0.5 };
  moveEntity(w, pos, { x: 0, y: -1, z: 0 }, 1 / 30, playerBox, false, true);
  check('a block landing at the feet lifts you onto it', Math.abs(pos.y - 2) < 0.01);
  const low = testWorld([...floor, [0, 1, 0, B.SAND], [0, 3, 0, B.STONE]]);
  const p2 = { x: 0.6, y: 1.001, z: 0.5 };
  moveEntity(low, p2, { x: 0, y: -1, z: 0 }, 1 / 30, playerBox, false, true);
  check('  but not into the ceiling', p2.y < 1.1);
  const out = wayOut(low, p2, playerBox)!;
  check('  there the way out is to the side', !!out && !overlapsAny(low, out, playerBox) && Math.abs(out.y - p2.y) < 0.01 && Math.hypot(out.x - p2.x, out.z - p2.z) < 0.8);
  const shut: Array<[number, number, number, number]> = [];
  for (let x = -2; x <= 2; x++) for (let y = 0; y < 5; y++) for (let z = -2; z <= 2; z++) shut.push([x, y, z, B.STONE]);
  check('buried all round: no way out, and nothing moves', wayOut(testWorld(shut), { x: 0.5, y: 1.5, z: 0.5 }, playerBox) === null);
}

if (failures) process.exitCode = 1;
