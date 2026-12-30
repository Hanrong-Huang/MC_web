// The Stopped Clocktower's map against its plan: ground where the plan has some,
// room to stand on it, nothing where the camera swings, and the marks in place.
//   npx esbuild tests/logic/rift-clock-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-clock-test.mjs && node /tmp/rift-clock-test.mjs
import { isSolid } from '../../src/engine/Blocks';
import { riftMap } from '../../src/rifts/build';
import { CAMPS, FLOORS, floorAt, px, pz, R, ROUND, sOf, TOP, WHEELS, WHEEL_W } from '../../src/rifts/clock/plan';
import { Dial, Time } from '../../src/rifts/clock/time';

let failed = 0;
const check = (name: string, ok: boolean, detail = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failed++; };
const m = riftMap('clock'), at = (s: number, y: number, r = R): number => m.get(Math.floor(px(s, r)), Math.floor(y), Math.floor(pz(s, r)));

const holes: string[] = [], tight: string[] = [];
for (const f of FLOORS) for (let s = f.s0 + 0.8; s < f.s1 - 0.8; s += 0.5) {
  if (WHEELS.some((w) => w[1] === f.y && Math.abs(s - w[0]) < WHEEL_W + 0.8) || (f.y === 70 && [511, 528.5].some((g) => Math.abs(s - g) < 3.6))) continue;
  const y = floorAt(s, f.y + (f.rise ?? 0) / 2);
  if (!isSolid(at(s, y - 0.6))) holes.push(`${s.toFixed(1)},${y}`);
  for (const r of [R - 0.3, R, R + 0.3]) for (const h of f.rise ? [1.4, 2.4] : [0.6, 1.4, 2.4]) if (isSolid(at(s, y + h, r))) tight.push(`${s.toFixed(1)},${y + h}`);
}
check('ground all along the way', holes.length === 0, holes.slice(0, 6).join(' '));
check('room for the player on it, and a jump', tight.length === 0, [...new Set(tight)].slice(0, 6).join(' '));
let inside = 0;
for (let x = -23; x < 23; x++) for (let z = -23; z < 23; z++) if (Math.hypot(x + 0.5, z + 0.5) < 22.5) for (let y = 4; y < TOP - 3; y++) if (m.get(x, y, z)) inside++;
check('nothing where the camera swings', inside === 0, `${inside}`);
check('camps on the way, each higher than the last', CAMPS.every(([n, s, y], i) => m.all(n).length === 1 && Math.abs(floorAt(s, y) - y) < 0.01 && (!i || (y > CAMPS[i - 1][2] && s > CAMPS[i - 1][1]))));
let open = 0;
for (let x = -18; x < 18; x++) for (let z = -18; z < 18; z++) if (Math.hypot(x + 0.5, z + 0.5) < 18 && (!isSolid(m.get(x, TOP - 1, z)) || m.get(x, TOP, z))) open++;
check('the great face is whole and flat', open === 0, `${open}`);
check('round and back', [3, 170, 400, 693].every((s) => Math.abs(sOf(px(s), pz(s), s + 9) - s) < 1e-6 && Math.abs(sOf(px(s), pz(s), s + ROUND) - s - ROUND) < 1e-6));

// steps undo themselves exactly, past the ends of a clock too
const d = new Dial(3, 6, 4, 0, 40, 0, 9), t = new Time();
let s = 20;
for (let i = 0; i < 400; i++) { const n = 20 + Math.sin(i * 1.7) * 60; d.walk(s, n); t.walk(n - s, 0.016); s = n; }
d.walk(s, 20); t.walk(20 - s, 0.016);
check('a hundred ways there and back leave the clocks as they were', Math.abs(d.t - 4) < 1e-9 && Math.abs(t.h - 3) < 1e-9, `${d.t} ${t.h}`);
process.exit(failed ? 1 : 0);
