// The Giant's Room: every place the level looks up is there with room to stand,
// the map stays small, and a body that changes size at random while it walks
// about is never left inside anything.
//   npx esbuild tests/logic/rift-giant-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-giant-test.mjs && node /tmp/rift-giant-test.mjs
import { moveEntity, overlapsAny } from '../../src/engine/Physics';
import type { World } from '../../src/engine/World';
import { riftMap } from '../../src/rifts/build';
import { roomOf } from '../../src/rifts/giant/room';
import { roomToGrow } from '../../src/rifts/giant/size';

let failed = 0;
const check = (name: string, ok: boolean, detail = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failed++; };

const m = riftMap('giant'), room = roomOf(m);
check('camps', ['start', 'camp:rug', 'camp:desk', 'camp:shelf', 'camp:nest', 'nest'].every((c) => m.all(c).length === 1));
check('fights have places', [1, 2, 3, 4, 5, 6].every((n) => m.all(`foe:${n}`).length >= 4 && m.all(`arena:${n}`).length === 1));
const bad: string[] = [];
for (const [name, spots] of m.marks) for (const s of spots) {
  if (name === 'gate') continue;
  const x = Math.floor(s.x), z = Math.floor(s.z), low = name === 'hide' || name === 'in';
  if (!m.get(x, s.y - 1, z) || m.get(x, s.y, z) || (!low && m.get(x, s.y + 1, z))) bad.push(`${name} ${s.x},${s.y},${s.z}`);
}
check('room to stand at every place', bad.length === 0, bad.join('; '));
check('small map', room.shapes.length < 1500, `${room.shapes.length} shapes`);

// the button that wants a fall: the tea's steam goes up right beside it, high enough, and nothing to climb on is
{
  const pad = room.pads.find((q) => q.hard)!, tea = room.winds.find((w) => w.id === 'tea')!, up = tea.y1 - pad.y;
  const mid = (pad.z0 + pad.z1) / 2;
  check('the tea lifts you over the stiff button', !!pad && pad.x0 - tea.x1 < 2 && mid > tea.z0 && mid < tea.z1 && up > 6 && tea.v[0] > 0, `${up} up, ${(pad.x0 - tea.x1).toFixed(1)} across`);
  check('only one button is stiff', room.pads.filter((q) => q.hard).length === 1);
}

// only what the physics asks of a world
const w = { getBlock: (x: number, y: number, z: number) => m.get(x, y, z), doorStates: m.doors, bedFacings: m.meta, doorShape: () => null } as unknown as World;
const FULL = { w: 0.6, h: 1.8 }, BEAN = { w: 0.24, h: 0.45, step: 0.2 };
let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let stuck = 0, grown = 0, refused = 0, changes = 0;
const starts = [...m.marks.entries()].filter(([n]) => /^(foe|camp|hide|start|safe|in|cog|nest|treasure)/.test(n)).flatMap(([, l]) => l);
for (let i = 0; i < 4000; i++) {
  const s = starts[i % starts.length], pos = { x: s.x, y: s.y + 0.001, z: s.z }, vel = { x: 0, y: 0, z: 0 };
  let box = BEAN, ground = true, small = true;
  for (let k = 0; k < 8; k++) {
    const u = rnd() * 6.283, v = 4 + rnd() * 5;
    if (ground && rnd() < 0.5) vel.y = 6 + rnd() * 3;
    for (let f = 0; f < 10; f++) { vel.x = Math.cos(u) * v; vel.z = Math.sin(u) * v; vel.y -= (small ? 15 : 32) / 30; ground = moveEntity(w, pos, vel, 1 / 30, box, false, ground).onGround; }
    changes++;
    if (small) { const to = roomToGrow(w, pos); if (to) { Object.assign(pos, to); box = FULL; small = false; grown++; } else refused++; } else { box = BEAN; small = true; }
    if (overlapsAny(w, pos, box)) stuck++;
  }
}
check('4000 walks, size changing: never inside anything', stuck === 0 && grown > 5000 && refused > 200, `${changes} changes, ${grown} grown, ${refused} refused, ${stuck} stuck`);
process.exit(failed ? 1 : 0);
