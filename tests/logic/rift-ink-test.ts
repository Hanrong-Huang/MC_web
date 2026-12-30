// The ink rift's rule in numbers: what is thrown becomes real, what is drawn
// back is lines again, thick ink opens and closes, and none of it is lost when
// its place in the world was away at the time.
//   npx esbuild tests/logic/rift-ink-test.ts --bundle --platform=node --format=esm --loader:.css=empty --outfile=/tmp/rift-ink-test.mjs && node /tmp/rift-ink-test.mjs
import assert from 'node:assert/strict';
import { Pieces } from '../../src/rifts/ink/pieces';
import { sheet, wx } from '../../src/rifts/ink/scroll';

const cells = new Map<string, number>();
let away = false;
const world = { setBlock: (x: number, y: number, z: number, id: number): boolean => { if (away) return false; cells.set(`${x},${y},${z}`, id); return true; } };
const nothing = (): void => { /* */ };
const run = { world, player: { pos: { x: wx(418), y: 75, z: 8.5 }, onLadder: false }, sfx: nothing };
const scene = { strokes: { set: nothing }, setBoat: nothing, setFlow: nothing };
const colour = { fill: nothing, splash: nothing, wash: nothing };
const s = sheet();
const P = new Pieces(run as never, scene as never, colour as never);
const there = (l: (typeof P.all)[number]): boolean => { const c = l.p.cells; return !!cells.get(`${1339 - c[0]},${c[1]},8`); };

{ // a floor of thick ink whose chunk was away, and somebody starts again before it comes
  const floor = P.all.find((l) => l.p.kind === 'ink' && l.p.name === 'floor')!;
  away = true; P.reset(1, () => false); P.reset(1, () => false); away = false;
  assert.ok(floor.real); assert.ok(!there(floor));
  P.update(0.5, 0.5);
  assert.ok(there(floor), 'the floor looks real and is not');
  console.log('ok   what could not be put down comes later, also after starting again');

  P.drain(floor);
  assert.ok(!floor.real && !there(floor));
  P.ink(floor.p.u0 + 2, floor.p.y1, 5, 5);
  assert.ok(!floor.real, 'a throw closes no wall of ink');
  for (let t = 0; t < floor.p.fade + 1; t += 0.05) P.update(0.05, 0.05);
  assert.ok(floor.real && there(floor));
  P.drain(floor); P.inside = () => true;
  for (let t = 0; t < floor.p.fade + 3; t += 0.05) P.update(0.05, 0.05);
  assert.ok(!floor.real, 'it closed on somebody');
  P.inside = () => false; P.update(0.5, 0.5); assert.ok(floor.real);
  console.log('ok   thick ink opens, closes again, and never on anybody');
}
{ // a bridge: there, and lines again
  const step = P.all.find((l) => l.p.kind === 'solid' && l.p.part === 1 && !l.p.fade)!;
  assert.ok(!step.real); assert.ok(P.ink((step.p.u0 + step.p.u1) / 2, step.p.y1, 5, 4) > 0); assert.ok(step.real && there(step));
  assert.ok(Pieces.loose(step)); P.drain(step); assert.ok(!step.real && !there(step)); console.log('ok   a drawing takes its colour and gives it back');
}
{ // whatever shuts the way for good has a way to be opened
  for (const p of s.pieces) if (p.kind === 'paper' && !p.lock) assert.ok(s.pieces.some((q) => q.kind === 'lamp' && q.name === p.name), `no lantern for ${p.name}`);
  for (const p of s.pieces) if (p.kind === 'ink') assert.ok(p.fade > 3, 'closed again before you are through');
  // from the near edge of a bent stalk you come over to the next step
  const list = s.pieces.filter((p) => p.part === 1);
  for (const f of list) if (f.kind === 'spring') { const n = list.filter((q) => q.kind === 'solid' && q.u0 > f.u1 && q.y1 < f.y1 + f.to).sort((a, b) => a.u0 - b.u0)[0]; if (!n || n.u0 - f.u1 > 9) continue; const up = f.to, T = Math.sqrt(2 * up / 32) + Math.sqrt(2 * Math.max(0, up - (n.y1 - f.y1)) / 32), far = n.u0 - 0.3 - (f.u0 - 0.3); assert.ok(far < 5.6 * T + 0.6, `${f.u0} to ${n.u0}: ${far.toFixed(1)} blocks, ${(5.6 * T).toFixed(1)} in the air`); }
  console.log('ok   every wall has its lantern, every bent stalk reaches');
}
