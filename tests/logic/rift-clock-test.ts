// The Stopped Clocktower's map against its plan: ground where the plan has some,
// room to stand on it, nothing where the camera swings, and the marks in place.
//   npx esbuild tests/logic/rift-clock-test.ts --bundle --platform=node --format=esm --outfile=/tmp/rift-clock-test.mjs && node /tmp/rift-clock-test.mjs
import { isSolid } from '../../src/engine/Blocks';
import { riftMap } from '../../src/rifts/build';
import { CAMPS, FLOORS, floorAt, px, pz, R, ROUND, sOf, TOP } from '../../src/rifts/clock/plan';
import { Past } from '../../src/rifts/clock/past';
import { HALL, Plate, Shade, Weighed } from '../../src/rifts/clock/shade';
import { Dial, Time } from '../../src/rifts/clock/time';
import { Gate } from '../../src/rifts/clock/works';

let failed = 0;
const check = (name: string, ok: boolean, detail = ''): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failed++; };
const m = riftMap('clock'), at = (s: number, y: number, r = R): number => m.get(Math.floor(px(s, r)), Math.floor(y), Math.floor(pz(s, r)));

const holes: string[] = [], tight: string[] = [];
for (const f of FLOORS) for (let s = f.s0 + 0.8; s < f.s1 - 0.8; s += 0.5) {
  if ((f.y === 70 && [511, 528.5].some((g) => Math.abs(s - g) < 3.6))) continue;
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

// time: back is quicker than on, it costs sand, and a clock that was run back is where it was
const t = new Time(), d = new Dial(0, 5, 0);
for (let i = 0; i < 120; i++) { t.run(1 / 60, false, false); d.run(t.step); }
check('time runs on by itself', Math.abs(d.t - 2) < 0.05 && t.way === 1, `${d.t.toFixed(2)}`);
let n = 0; while (d.t > 0 && n++ < 600) { t.run(1 / 60, true, false); d.run(t.step); }
check('held, it runs back, and faster', d.t === 0 && n < 90 && t.way === -1, `${n} frames`);
check('that costs sand', t.sand < t.max - 1 && t.uses === 1, t.sand.toFixed(2));
for (let i = 0; i < 400; i++) t.run(1 / 60, true, false);
check('no sand, no going back', !t.back && t.flow > 0.9 && t.sand < 0.01 + t.max, `${t.sand.toFixed(2)}`);
t.run(1 / 60, false, false); for (let i = 0; i < 200; i++) t.run(1 / 60, false, false);
check('it comes back by itself', t.sand === t.max);
const max = t.max; let grains = 0; while (t.grain()) grains++;
check('grains make the glass larger, up to a point', t.max > max && grains === 9, `${grains} ${t.max}`);

// the past: a creature goes back the way it came, and what hit it hits it again
const a = { kind: { id: 'guard' }, dead: false, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, face: 0, state: 'idle', t: 0, walked: 0, held: 0, stun: 0, n: { dir: 1 } }, past = new Past();
let w = 0; const list = [a] as unknown as Parameters<Past['note']>[0];
for (let i = 0; i < 180; i++) { w += 1 / 60; a.pos.x = w * 2; if (i > 90) a.state = 'stab'; past.note(list, w); if (i === 100) past.blow(list[0], w, 7, false); }
past.begin(); let hits = 0; const w0 = w;
check('a blow hangs there', past.hanging(list[0], w, 3) === 1);
while (w > w0 - 2) { w -= 1 / 40; past.back(list, w, 1 / 60, (_a, dmg) => { hits += dmg; }); }
check('taken back, it is where it was', Math.abs(a.pos.x - w * 2) < 0.12 && a.state === 'idle', `${a.pos.x.toFixed(2)} ${(w * 2).toFixed(2)}`);
check('and the blow landed again, once', hits === 7 && past.hanging(list[0], w0, 9) === 0, `${hits}`);
// as far back as it goes, and on again: it is remembered from there, not from where it came up
past.back(list, w0 - 60, 1 / 60, () => {}); w = w0 - 60; a.pos.x = 50; for (let i = 0; i < 60; i++) { w += 1 / 60; a.pos.x = 50 + i; past.note(list, w); }
past.back(list, w - 0.5, 1 / 60, () => {}); check('after going back to the beginning it is remembered again', Math.abs(a.pos.x - 79) < 2, a.pos.x.toFixed(1));
// the Timekeeper is not taken back, but blows on him land again
const k = { ...a, kind: { id: 'keeper' }, pos: { x: 0, y: 0, z: 0 } }, his = new Past(), him = [k] as unknown as Parameters<Past['note']>[0]; let again = 0;
for (let i = 0; i < 60; i++) { k.pos.x = i; his.note(him, i / 60); if (i === 30) his.blow(him[0], 0.5, 5, false); }
his.back(him, 0.2, 1 / 60, (_a, dmg) => { again += dmg; }); check('he stays where he is, the blow lands again', k.pos.x === 59 && again === 5, `${k.pos.x} ${again}`);
// the hall of mirrors: you a moment ago walk back the way you came, and weigh something
const T2 = new Time(), sh = new Shade(); let s2 = 594, seenBack = true;
const walk = (to: number, secs: number): void => { const from = s2; for (let i = 0, k = Math.round(secs * 60); i < k; i++) { s2 = from + (to - from) * (i + 1) / k; T2.run(1 / 60, false, false); sh.update(T2, true, s2, HALL.y, 1 / 60); } };
walk(594, 1); walk(598.8, 1.2); walk(598.8, 0.5);
check('nobody but you while time runs on', !sh.weighs() && !sh.now);
const two = new Weighed([new Plate(594), new Plate(598.8)], new Gate(600.9, HALL.y)), one = new Weighed([new Plate(594)], new Gate(599, HALL.y)); let last = 999, when = -1;
two.update(1 / 60, [[s2, HALL.y, true]], s2); check('one of you: the door for two stays shut', !two.open && two.plates[1].down);
for (let i = 0; i < 150; i++) { T2.run(1 / 60, true, false); sh.update(T2, true, s2, HALL.y, 1 / 60); if (sh.now) { if (sh.now.s > last + 1e-6) seenBack = false; last = sh.now.s; } const by: [number, number, boolean][] = [[s2, HALL.y, true]]; if (sh.weighs()) by.push([sh.now!.s, sh.now!.y, true]); two.update(1 / 60, by, s2); one.update(1 / 60, by, 597); two.gate.update(1 / 60); one.gate.update(1 / 60); if (when < 0 && two.open) when = i; }
check('it walks back the way you came', seenBack && last < 594.5, last.toFixed(1));
check('the two of you open it, for good', two.open && when > 20 && when < 90, `${when} frames`);
for (let i = 0; i < 60; i++) { T2.run(1 / 60, false, false); sh.update(T2, true, s2, HALL.y, 1 / 60); two.update(1 / 60, [[s2, HALL.y, true]], s2); one.update(1 / 60, [[597, HALL.y, true]], 597); two.gate.update(1 / 60); one.gate.update(1 / 60); }
check('time runs on: it is gone, and a door nobody weighs down is shut', !sh.now && two.gate.k === 1 && one.gate.shut());
process.exit(failed ? 1 : 0);
