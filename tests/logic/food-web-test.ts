// The food web: a fox takes a wild rabbit now and then and nobody else's, an
// alarm goes from the rabbit to the deer to the ducks and then rests, nothing
// is left behind but a tuft of fur, and in the tide lands the fox waits for the
// crab to fall on its back.
import * as THREE from 'three';

const ctx = (): unknown => new Proxy({}, {
  get: (_t, k) => k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
    : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { /* */ } }) : () => undefined,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, style: {} }), createElementNS: () => ({ style: {} }) };

const { B } = await import('../../src/engine/Blocks');
const { N } = await import('../../src/engine/nether/ids');
const { Tide, TIDE_LOW, TIDE_WARN } = await import('../../src/engine/nether/tide');
const { EntityManager } = await import('../../src/engine/EntityManager');
const { FEWEST, THOUGHTS } = await import('../../src/engine/mobs/web/Web');

// (chance decides who gets away: the same chances every time)
const { mulberry32 } = await import('../../src/engine/Noise');
Math.random = mulberry32(Number(process.argv[2] ?? 7));

let fails = 0;
const ok = (c: unknown, m: string): void => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };
type EM = InstanceType<typeof EntityManager>;
type Ent = EM['entities'][number];

// a wide meadow at y 64 (or a field of glowmoss), with whatever is put on it
const put = new Map<string, number>();
let torch: { x: number; z: number } | null = null, nether = false;
const tide = new Tide();
const world = {
  get dimension() { return nether ? 'nether' : 'overworld'; }, get tide() { return nether ? tide : null; }, isTide: () => false, split: null,
  generator: { villageSpawns: [], biomeLabel: () => 'plains', temperatureAt: () => 0.5, seed: 1, nether: { standAt: () => 64, floorAt: () => 64, placeAt: () => 'glowmoss' } },
  bedFacings: new Map(), doorStates: new Map(), waterLevels: new Map(), redstoneStates: new Map(),
  getBlock: (x: number, y: number, z: number): number => put.get(`${x},${y},${z}`) ?? (y < 63 ? B.STONE : y === 63 ? (nether ? N.GLOWMOSS : B.GRASS) : B.AIR),
  isSolidAt(x: number, y: number, z: number): boolean { const id = this.getBlock(x, y, z); return id !== B.AIR && id !== B.WATER; },
  getChunk: (): unknown => ({ ready: true, heightmap: new Uint8Array(256).fill(64) }), skyLight: () => 1, doorShape: () => null,
  anyTorchNear: (x: number, _y: number, z: number, r: number) => !!torch && Math.hypot(torch.x - x, torch.z - z) <= r,
  raycast: () => null, fluidFlow: (_f: number, _x: number, _y: number, _z: number, o: THREE.Vector3) => { o.x = o.y = o.z = 0; }, setBlock: () => true, isTrapdoorOpen: () => false,
};
const audio = new Proxy({}, { get: () => () => undefined });
const player = { pos: { x: 0, y: 64, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, dead: false, mode: 'creative', sneaking: false, heldId: () => 0, damage: () => false, applyKnockback() { /* */ }, riding: null, effects: new Map(), inventory: { armor: [], slots: [] } };
const Q = new THREE.Quaternion();
const make = (): EM => {
  put.clear(); torch = null; nether = false; player.pos.x = 0; player.pos.z = 0; player.mode = 'creative';
  const m = new EntityManager(new THREE.Scene(), world as never, { sprite: () => null, texture: null, rect: () => ({ u0: 0, u1: 1, v0: 0, v1: 1 }) } as never, audio as never);
  m.setPlayer(player as never); m.mobsEnabled = false;
  return m;
};
let clock = 0;
const run = (m: EM, secs: number, each?: () => boolean | void): boolean => {
  for (let i = 0; i < secs * 20; i++) { clock += 0.05; if (nether) tide.advance(0.05); m.update(0.05, clock, Q); m.tick(false); if (each?.()) return true; }
  return false;
};
const lucky = (m: EM, yes: boolean): void => { m.brain.web.mayFeast = () => yes; };
const meadow = (m: EM, n = 4): { fox: Ent; rabbits: Ent[] } => {
  const rabbits = Array.from({ length: n }, (_, i) => m.spawnMob('rabbit', 14 + i * 2, 64, 14 - i * 2));
  return { fox: m.spawnMob('fox', 26, 64, 26, 0), rabbits };
};

{ // --- a catch
  const m = make(), { fox, rabbits } = meadow(m), seen: string[] = [];
  let killed = 0; m.onKill = () => { killed++; };
  lucky(m, true);
  m.brain.web.onScene = (s) => { seen.push(s); };
  const got = run(m, 90, () => seen.includes('catch'));
  ok(got, `a hungry fox trails, stalks, rushes and catches (${seen.slice(0, 6).join(' ')})`);
  const r = rabbits.find((e) => e.held)!;
  ok(r && Math.hypot(r.pos.x - fox.pos.x, r.pos.z - fox.pos.z) < 1.2 && !r.dead, 'the rabbit hangs from its jaws');
  run(m, 20);
  ok(r?.dead && rabbits.filter((e) => !e.dead).length === 3, 'carried off and gone; the others live');
  ok(killed === 0 && !m.entities.some((e) => e.kind === 'drop'), 'nothing dropped, nothing counted as yours');
  ok(fox.mx.fed > m.brain.web.now + 400, 'a fed fox rests');
  seen.length = 0; run(m, 120);
  ok(!seen.includes('rush'), 'and hunts no more for now');
}
{ // --- a miss, and the usual odds
  const m = make(), { rabbits } = meadow(m), seen: string[] = [];
  lucky(m, false);
  m.brain.web.onScene = (s) => { seen.push(s); };
  run(m, 240);
  ok(seen.filter((s) => s === 'miss').length >= 1 && !seen.includes('catch') && !rabbits.some((e) => e.held), `most hunts end in nothing (${seen.filter((s) => s === 'miss').length} misses in 4 min)`);
  const w = make().brain.web; let n = 0; for (let i = 0; i < 4000; i++) if (w.mayFeast()) n++;
  ok(n > 850 && n < 1150, `one in four is lucky (${(n / 40).toFixed(1)}%)`);
  w.feasted(); let k = 0; for (let i = 0; i < 400; i++) if (w.mayFeast()) k++;
  ok(k === 0, 'never two catches within five minutes');
}
{ // --- never these
  const kinds: [string, (e: Ent) => void][] = [
    ['tamed', (e) => { e.tamed = true; e.ownerName = 'player'; }], ['kept', (e) => { e.kept = true; }], ['a baby', (e) => { e.baby = true; e.growT = 999; }], ['lent', (e) => { e.lent = true; }], ['somebody else\'s', (e) => { e.remote = true; }],
  ];
  for (const [name, mark] of kinds) { const m = make(), { rabbits } = meadow(m); rabbits.forEach(mark); ok(rabbits.every((e) => !m.brain.web.fair(e)), `${name}: left alone`); }
  const m = make(), { rabbits } = meadow(m), web = m.brain.web, r = rabbits[0]; run(m, 0.1);
  ok(web.fair(r), 'a wild one in the open is fair game');
  torch = { x: r.pos.x + 4, z: r.pos.z }; ok(!web.fair(r), 'not by lamplight'); torch = null;
  const v = m.spawnMob('villager', r.pos.x + 12, 64, r.pos.z); run(m, 0.05); ok(!web.fair(r), 'not in a village'); v.dead = true; run(m, 0.05);
  const X = Math.floor(r.pos.x), Z = Math.floor(r.pos.z);
  for (let i = -4; i <= 4; i++) for (const [x, z] of [[X + i, Z - 4], [X + i, Z + 4], [X - 4, Z + i], [X + 4, Z + i]]) put.set(`${x},64,${z}`, B.OAK_FENCE);
  ok(web.penned(r) && !web.fair(r), 'not inside a fence');
  put.delete(`${X + 4},64,${Z}`); ok(!web.penned(r), 'an open gate is no fence');
  const m2 = make(), seen: string[] = []; meadow(m2, FEWEST - 1); lucky(m2, true); m2.brain.web.onScene = (s) => { seen.push(s); }; run(m2, 90);
  ok(!seen.includes('trail'), 'the last few of a kind are not hunted');
}
{ // --- scared off it lets go
  const m = make(), { fox } = meadow(m); lucky(m, true);
  run(m, 90, () => m.entities.some((e) => e.held));
  const r = m.entities.find((e) => e.held)!;
  player.pos.x = fox.pos.x + 1.5; player.pos.z = fox.pos.z;
  run(m, 0.2); player.pos.x = 0; player.pos.z = 0; run(m, 3);
  ok(r && !r.held && !r.dead && Math.hypot(r.pos.x - fox.pos.x, r.pos.z - fox.pos.z) > 1.5, 'walk up to a fox with its catch and the rabbit runs free');
}
{ // --- the alarm
  const m = make(), rabbits = [0, 1, 2].map((i) => m.spawnMob('rabbit', 16 + i * 2, 64, 0)), deer = [0, 1, 2].map((i) => m.spawnMob('deer', 28, 64, i * 3)), ducks = [0, 1].map((i) => m.spawnMob('duck', 38, 64, i * 2)), far = m.spawnMob('deer', 80, 64, 0);
  for (const e of [...deer, ...ducks, far]) e.stateTime = 99;
  run(m, 0.1);
  const at = new Map<Ent, number>(), t0 = m.brain.web.now; let alarms = 0;
  m.brain.web.onScene = (s) => { if (s === 'alarm') alarms++; };
  m.brain.web.alarm(rabbits[0], 10, 0);
  run(m, 6, () => { for (const e of [...rabbits, ...deer, ...ducks, far]) if (e.state === 'flee' && !at.has(e)) at.set(e, m.brain.web.now - t0); });
  const first = (l: Ent[]): number => Math.min(...l.map((e) => at.get(e) ?? 99));
  ok(first(rabbits.slice(1)) < first(deer) && first(deer) < first(ducks) && first(ducks) < 4, `rabbits, then deer, then ducks (${[rabbits.slice(1), deer, ducks].map((l) => first(l).toFixed(1)).join(', ')} s)`);
  ok(deer.every((e) => at.has(e)) && !at.has(far), 'the whole herd goes, and no farther');
  m.brain.web.alarm(rabbits[1], 10, 0); ok(alarms === 1, 'then it is quiet for a while');
  run(m, 21); m.brain.web.alarm(rabbits[1], 10, 0); ok(alarms === 2, 'and can start again');
}
{ // --- it stays cheap, and copes with somebody taking over
  const m = make(); for (let i = 0; i < 40; i++) { m.spawnMob('fox', 20 + i % 8 * 2, 64, 20 + Math.floor(i / 8) * 2, 0); m.spawnMob('rabbit', -10 - i % 8, 64, 20 + Math.floor(i / 8)); }
  const web = m.brain.web, spend = web.spend.bind(web); let n = 0; web.spend = (k = 1) => { const y = spend(k); if (y) n += k; return y; };
  run(m, 10); ok(n <= THOUGHTS * 10.5, `forty foxes think ${(n / 10).toFixed(1)} times a second at most ${THOUGHTS}`);
  const m2 = make(); meadow(m2); lucky(m2, true); run(m2, 90, () => m2.entities.some((e) => e.held));
  const r = m2.entities.find((e) => e.held)!; r.remote = true; run(m2, 1);
  ok(!r.held && !m2.brain.web.hunts.some((h) => h.prey === r), 'an animal another player took over is let go');
}
{ // --- the tide lands
  const field = (): { m: EM; fox: Ent; crabs: Ent[]; seen: string[] } => {
    const m = make(); nether = true; tide.set(1);
    const crabs = [0, 1, 2, 3].map((i) => m.spawnMob('shellcrab', 16 + i * 5, 64, 10 - i * 3)), fox = m.spawnMob('ash_fox', 20, 64, 24), seen: string[] = [];
    fox.mx.cool = 999; m.brain.web.onScene = (s) => { seen.push(s); };
    return { m, fox, crabs, seen };
  };
  const a = field(); lucky(a.m, true);
  run(a.m, 60, () => a.seen.includes('crab'));
  ok(a.seen.includes('graze') && ['watch', 'duel', 'flip', 'crab'].every((s) => a.seen.includes(s)), `crabs graze; the fox waits, one leaps, falls and is taken (${a.seen.filter((s) => s !== 'graze').join(' ')})`);
  const c = a.crabs.find((e) => e.held); run(a.m, 14);
  ok(c?.dead && !a.m.entities.some((e) => e.kind === 'drop'), 'dragged off, nothing left lying');
  const b = field(); lucky(b.m, false); run(b.m, 140);
  ok(b.seen.includes('escape') && !b.seen.includes('crab'), 'more often the crab is up again in time');
  const d = field(); lucky(d.m, true); tide.set(TIDE_LOW - TIDE_WARN - 20); run(d.m, 45);
  ok(!d.seen.includes('watch') && d.seen.includes('truce'), 'nobody hunts when the sea is about to come');
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
