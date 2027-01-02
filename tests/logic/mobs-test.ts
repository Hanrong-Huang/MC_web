// Creatures: tables agree with each other, every model builds, swimmers stay
// in the water, network puppets survive unknown kinds and carry pastimes,
// and the server's rules accept the new items and captured mobs.
//   npx esbuild tests/logic/mobs-test.ts --bundle --platform=node --format=esm --outfile=/tmp/mobs-test.mjs && node /tmp/mobs-test.mjs
import * as THREE from 'three';

// a canvas that swallows paint, enough for the texture painters
const ctx = (): unknown => new Proxy({}, {
  get: (_t, k) => k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
    : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { /* */ } }) : () => undefined,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, style: {} }), createElementNS: () => ({ style: {} }) };

const { B, CAPTURABLE, def, hasDef, mobLabel, registryId } = await import('../../src/engine/Blocks');
const K = await import('../../src/engine/mobs/kinds');
const { buildRigged, hasModel } = await import('../../src/engine/mobs/registry');
const { MOB_OCCUPANTS } = await import('../../src/engine/mobs/sprites');
const { ORB_GLOW } = await import('../../src/engine/CatcherOrb');
const { EntityManager } = await import('../../src/engine/EntityManager');

let fails = 0;
const ok = (c: unknown, m: string): void => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };

// --- tables
ok(K.NEW_KINDS.every((k) => hasModel(k) && K.NEW_STATS[k] && mobLabel(k) !== k), 'every newcomer has a model, stats and a label');
ok(Object.values(K.LAND_TABLE).flat().every((h) => h[0] in K.NEW_STATS && h[2] <= h[3]), 'land table names real kinds');
ok(['ocean', 'deep_ocean', 'river', 'coral_reef', 'kelp_forest', 'swamp'].every((l) => [1, 4, 20].every((d) => [0.1, 0.5, 0.9].every((t) => K.waterHerds(l, d, t, false).every((h) => h[0] in K.NEW_STATS)))), 'water tables name real kinds');
ok(K.NEW_CAPTURABLE.every((k) => CAPTURABLE.has(k) && MOB_OCCUPANTS[k] && ORB_GLOW[k] !== undefined && (K.NEW_STATS[k].hostile || k === 'ash_fox' || k === 'whale_calf')), 'catchable newcomers are hostile (or the thieving fox and the whale calf) and have an orb face and glow');
ok([...K.COMPANIONS].every((k) => !CAPTURABLE.has(k)), 'companions are not orb-catchable');
ok(Object.values(K.NEW_LOOT).flat().every((l) => registryId(l![1] ?? l![0], -1) > 0 || registryId(l![0], -1) > 0), 'loot falls back to items that exist');
ok(hasDef(K.OAK_BOAT) && def(K.OAK_BOAT).stack === 1 && def(K.OAK_BOAT).name === 'oak_boat', 'the boat is registered where the server can see it');

// --- models
let bones = 0, bad = '';
for (const k of [...K.NEW_KINDS, 'pig', 'cow', 'sheep', 'chicken', 'rabbit', 'wolf', 'cat', 'horse', 'villager', 'zombie', 'skeleton', 'creeper', 'spider', 'bat', 'phantom']) {
  for (const v of [0, 1, 2, 5, 99, NaN]) {
    const r = buildRigged(k, v);
    if (!r || !r.joints.body) { bad += ` ${k}:${v}`; continue; }
    bones += Object.keys(r.joints).length;
    let draws = 0;
    r.mesh.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { draws++; const p = (o as THREE.SkinnedMesh).geometry.getAttribute('position').array; for (const n of p) if (!Number.isFinite(n)) bad += ` nan ${k}`; } });
    if (draws > 2) bad += ` draws ${k}`;
  }
}
ok(!bad, `every kind and coat builds in at most two draws${bad}`);
ok(buildRigged('no_such_mob', 0) === null, 'unknown kinds have no model');

// --- a pool: 24 x 24, water from y 50 to 62, stone below, sand around
const inPool = (x: number, z: number): boolean => x >= 0 && x < 24 && z >= 0 && z < 24;
const world = {
  dimension: 'overworld', generator: { villageSpawns: [], biomeLabel: () => 'ocean', temperatureAt: () => 0.6, seed: 1 },
  bedFacings: new Map(), doorStates: new Map(), waterLevels: new Map(), redstoneStates: new Map(),
  getBlock: (x: number, y: number, z: number): number => (y < 50 ? B.STONE : y < 63 ? (inPool(x, z) ? B.WATER : B.SAND) : B.AIR),
  isSolidAt(x: number, y: number, z: number): boolean { const id = this.getBlock(x, y, z); return id !== B.AIR && id !== B.WATER; },
  getChunk: (cx: number): unknown => (cx > 40 ? null : { ready: true, heightmap: new Uint8Array(256).fill(63) }), skyLight: () => 1, doorShape: () => null, anyTorchNear: () => false, raycast: () => null, fluidFlow: (_f: number, _x: number, _y: number, _z: number, o: THREE.Vector3) => { o.x = o.y = o.z = 0; }, setBlock: () => true, isTrapdoorOpen: () => false,
};
const audio = new Proxy({}, { get: () => () => undefined });
const player = { pos: { x: 12, y: 66, z: 40 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, dead: false, mode: 'creative', sneaking: false, heldId: () => 0, damage: () => false, applyKnockback() { /* */ }, riding: null, effects: new Map(), inventory: { armor: [] } };
const make = (): InstanceType<typeof EntityManager> => {
  const m = new EntityManager(new THREE.Scene(), world as never, { sprite: () => null, texture: null, rect: () => ({ u0: 0, u1: 1, v0: 0, v1: 1 }) } as never, audio as never);
  m.setPlayer(player as never); m.mobsEnabled = false;
  return m;
};
const em = make(), Q = new THREE.Quaternion();
const swimmers = ['cod', 'salmon', 'tropical_fish', 'squid', 'glow_squid', 'jellyfish'] as const;
for (const k of swimmers) for (let i = 0; i < 5; i++) em.spawnMob(k, 8 + Math.random() * 8, 53 + Math.random() * 7, 8 + Math.random() * 8);
let out = 0, nan = 0, travelled = 0;
const start = em.entities.map((e) => ({ ...e.pos }));
for (let i = 0; i < 20 * 120; i++) {
  em.update(0.05, i * 0.05, Q); em.tick(false);
  for (const e of em.entities) {
    if (!em.isMob(e)) continue;
    if (![e.pos.x, e.pos.y, e.pos.z, e.yaw, e.mx.pitch].every(Number.isFinite)) nan++;
    if (world.getBlock(Math.floor(e.pos.x), Math.floor(e.pos.y + e.box.h / 2), Math.floor(e.pos.z)) !== B.WATER) out++;
  }
}
em.entities.forEach((e, i) => { if (start[i]) travelled += Math.hypot(e.pos.x - start[i].x, e.pos.z - start[i].z); });
ok(out === 0 && nan === 0, `two minutes in a pool: nobody leaves the water (${out} out, ${nan} NaN)`);
ok(travelled > 20 && em.entities.filter((e) => em.isMob(e)).length === 30, 'and they do swim about');

// a beached fish flops, and dies if it can't get back
const cod = em.spawnMob('cod', 40, 63.2, 60);
for (let i = 0; i < 20 * 90 && !cod.dead; i++) { em.update(0.05, i, Q); em.tick(false); }
ok(cod.dead, 'a fish stranded far from water does not live');

// --- slimes split; boats float and steer
const s0 = make(), big = s0.spawnMob('slime', -20, 63, -20, 2);
s0.update(0.05, 0, Q); s0.hurt(big, 999, 1, 0);
ok(s0.entities.filter((e) => e.kind === 'slime' && !e.dead && e.variant === 1).length >= 2, 'a big slime splits into smaller ones');
const boat = s0.spawnBoat(12, 63.4, 20, 0);
for (let i = 0; i < 60; i++) s0.update(0.05, i, Q);
const rest = boat.pos.y;
ok(rest > 62.4 && rest < 62.9, `an empty boat floats at the waterline (${rest.toFixed(2)})`);
boat.ridden = true;
for (let i = 0; i < 40; i++) s0.rowBoat(boat, 0.05, 1, 0);
ok(boat.pos.z < 15 && Math.abs(boat.pos.x - 12) < 0.2, 'rowing drives it along its bow');
const y0 = boat.yaw;
for (let i = 0; i < 20; i++) s0.rowBoat(boat, 0.05, 1, 1);
ok(boat.yaw < y0 - 0.5, 'steering right swings the bow right');
ok(s0.saveBoats().length === 1 && s0.saveCarts().length === 0, 'boats are saved apart from minecarts');

// --- the network
const a = make(), b = make(), wire: { t: string; list?: never[] }[] = [];
a.net = { myId: 1, myName: 'A', send: (m) => { wire.push(JSON.parse(JSON.stringify(m))); } };
b.net = { myId: 2, myName: 'B', send: () => undefined };
const fox = a.spawnMob('fox', -5, 63, -5, 1); fox.mx.act = 'sit'; fox.mx.actT = 99; fox.stateTime = 99;
a.spawnMob('tropical_fish', 12, 55, 12, 3); a.spawnBoat(12, 62.7, 12, 1);
for (let i = 0; i < 5; i++) a.update(0.05, i, Q);
b.update(0.05, 0, Q);
for (const m of wire) if (m.t === 'ents') b.netApply(m.list!);
b.netApply([{ n: '1.999', k: 'some_future_mob', d: 'overworld', x: 0, y: 63, z: 0, yw: 0 }, { n: '1.998', k: 'cod', d: 'overworld', x: 12, y: 55, z: 12, yw: 0, v: 777, st: 'nonsense' }]);
for (let i = 0; i < 10; i++) b.update(0.05, i, Q);
const kinds = b.entities.map((e) => e.kind).sort().join();
ok(kinds === 'boat,cod,fox,tropical_fish', `puppets appear, an unknown kind is skipped (${kinds})`);
const pf = b.entities.find((e) => e.kind === 'fox')!;
ok(pf.mx.act === 'sit' && pf.variant === 1 && pf.state === 'idle', 'a pastime and a coat cross the wire');

// --- pets
const t = make(), fx = t.spawnMob('fox', 3, 64, 40, 2);
fx.tamed = true; fx.ownerName = 'player';
const saved = JSON.parse(JSON.stringify(t.savePets()));
const t2 = make(); t2.loadPets([...saved, { kind: 'nothing_known', x: 0, y: 0, z: 0, hp: 1, sitting: false }]);
ok(t2.entities.length === 1 && t2.entities[0].kind === 'fox' && t2.entities[0].variant === 2 && t2.isPet(t2.entities[0]), 'a befriended fox comes back from a save in its own coat');
ok(t2.entities[0].pet === null && t2.pets.list.length === 0, 'and it has no place on the pet page');


// --- kept animals: saved with their gear, parked where no chunk is, back when there is one
const k1 = make(), nag = k1.spawnMob('horse', 5, 64, 45, 1), cow = k1.spawnMob('cow', 6, 64, 46), wild = k1.spawnMob('sheep', 6, 64, 47), hound = k1.spawnMob('wolf', 7, 64, 46);
nag.tamed = true; nag.ownerName = 'player'; k1.interactMob(nag, registryId('saddle', 0)); nag.hp = 9;
hound.tamed = true; hound.ownerName = 'player'; hound.sitting = true;
ok(k1.interactMob(cow, registryId('wheat', 0)) === 'love' && cow.kept && !wild.kept, 'feeding an animal makes it yours to keep');
const snap = JSON.parse(JSON.stringify(k1.savePets())) as { kind: string; saddle?: boolean }[];
ok(snap.length === 3 && snap.find((s) => s.kind === 'horse')!.saddle === true, 'horse, wolf and fed cow are saved; the wild sheep is not');
const k2 = make(); k2.loadPets(snap as never); k2.update(0.05, 0, Q);
const nag2 = k2.entities.find((e) => e.kind === 'horse')!, hound2 = k2.entities.find((e) => e.kind === 'wolf')!;
ok(k2.entities.length === 3 && nag2.saddled && nag2.tamed && nag2.hp === 9 && nag2.variant === 1 && hound2.sitting, 'and come back with saddle, coat, health and stay order');
nag2.pos.x = 5000; const y5 = nag2.pos.y;
for (let i = 0; i < 20; i++) k2.update(0.05, i, Q);
ok(!k2.entities.includes(nag2) && k2.keeper.parked.length === 1 && Math.abs(k2.keeper.parked[0].y - y5) < 1, 'where no chunk is loaded it waits instead of falling out of the world');
ok(k2.savePets().length === 3, 'and is still in the save');
k2.keeper.parked[0].x = 5; for (let i = 0; i < 10; i++) k2.update(0.05, i, Q);
ok(k2.keeper.parked.length === 0 && k2.entities.some((e) => e.kind === 'horse' && e.saddled), 'then stands up again when its chunk is back');
// through a portal: the one at heel comes, the sitting one waits
const k3 = make(); k3.loadPets(snap as never); k3.update(0.05, 0, Q);
k3.entities.find((e) => e.kind === 'wolf')!.sitting = false; k3.spawnMob('zombie', 8, 64, 48);
(player as { onGround?: boolean }).onGround = true; (player as { flying?: boolean }).flying = false; player.pos = { x: 12, y: 63, z: 40 };
world.dimension = 'nether';
for (let i = 0; i < 20; i++) k3.update(0.05, i, Q);
ok(k3.entities.map((e) => e.kind).join() === 'wolf' && k3.keeper.parked.length === 2 && k3.keeper.parked.every((s) => !s.dim), `the wolf follows you to the Nether, horse and cow wait, the zombie stays behind (${k3.entities.map((e) => e.kind).join()})`);
world.dimension = 'overworld'; k3.entities[0].sitting = true;
for (let i = 0; i < 20; i++) k3.update(0.05, i, Q);
ok(k3.entities.map((e) => e.kind).sort().join() === 'cow,horse' && k3.keeper.parked[0].dim === 'nether', 'coming home alone, the wolf told to sit waits over there');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
