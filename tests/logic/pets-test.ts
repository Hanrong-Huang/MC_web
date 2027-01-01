// Catching and pets: the chances are those of the design's table, every pet of
// a level is equal, three walk with you and one of them may be a boss's young,
// a beaten one rests, and all of it survives a save, older ones included.
import { CAPTURABLE } from '../../src/engine/Blocks';
import { sceneOf } from '../../src/ui/cards/scenes';
import { SETS, TALES } from '../../src/ui/cards/tales';
import * as THREE from 'three';

const ctx = (): unknown => new Proxy({}, {
  get: (_t, k) => k === 'createImageData' || k === 'getImageData' ? (...a: number[]) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
    : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { /* */ } }) : () => undefined,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, style: {} }), createElementNS: () => ({ style: {} }) };

const { B, I, def, CAPTURABLE } = await import('../../src/engine/Blocks');
const { Inventory } = await import('../../src/engine/Inventory');
const D = await import('../../src/engine/pets/data');
const { GOLDEN_ORB, HEART_ORB, RIFT_ORB, RIFT_SHARD, orbRecipes } = await import('../../src/engine/pets/items');
const { EntityManager } = await import('../../src/engine/EntityManager');
const { cleanSave } = await import('../../server/validate');

let fails = 0;
const ok = (c: unknown, m: string): void => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };

// --- the table: at a fifth of the health
const pct = (orb: number, rank: 0 | 1 | 2, h = 0.2): number => Math.round(D.catchChance(orb, rank, h) * 100);
ok([0, 1, 2].map((r) => pct(RIFT_ORB, r as 0)).join() === '95,57,33', `a Rift Orb: ${[0, 1, 2].map((r) => pct(RIFT_ORB, r as 0)).join()}`);
ok([0, 1, 2].map((r) => pct(GOLDEN_ORB, r as 0)).join() === '100,85,50', `a golden one: ${[0, 1, 2].map((r) => pct(GOLDEN_ORB, r as 0)).join()}`);
ok([0, 1, 2].every((r) => [0.01, 0.5, 1].every((h) => pct(HEART_ORB, r as 0, h) === 100)), 'the best never fails');
const full = [0, 1, 2].map((r) => pct(RIFT_ORB, r as 0, 1));
ok(full.join() === '60,36,21', `at full health, the stronger the lower: ${full.join()}`);
ok([0, 1, 2].every((r) => { let last = 2; for (let h = 0; h <= 1; h += 0.05) { const c = D.catchChance(RIFT_ORB, r as 0, h); if (c > last || c < 0 || c > 1) return false; last = c; } return true; }), 'never easier with more health');
ok(D.odds(0.33) === 0 && D.odds(0.57) === 1 && D.odds(0.95) === 2, 'the ring has three states');
ok([GOLDEN_ORB, HEART_ORB, RIFT_SHARD].every((id) => def(id).label && def(id).stack > 1) && orbRecipes(I.GOLD_INGOT, I.DIAMOND).every((r) => r.out !== RIFT_SHARD), 'the new things are registered; a shard cannot be made');
ok([...CAPTURABLE].every((k) => D.playable(D.speciesFor(k))), 'whatever can be caught has a place on the page');
ok(D.LINES.every((s) => s.forms.length === 3 && s.forms[2].shards === 3 && s.forms[1].level === 10 && s.forms[2].level === 30), 'every line changes at 10 and at 30 for three shards');

// --- a flat world and someone in it
const world = {
  dimension: 'overworld', generator: { villageSpawns: [], biomeLabel: () => 'plains', temperatureAt: () => 0.6, seed: 1 }, bedFacings: new Map(), doorStates: new Map(), waterLevels: new Map(), redstoneStates: new Map(), blockEntities: new Map(),
  getBlock: (_x: number, y: number, _z: number): number => (y < 60 ? B.STONE : B.AIR), isSolidAt: (_x: number, y: number) => y < 60,
  getChunk: (cx: number): unknown => (Math.abs(cx) > 20 ? null : { ready: true, heightmap: new Uint8Array(256).fill(60) }), skyLight: () => 1, doorShape: () => null, anyTorchNear: () => false, raycast: () => null,
  fluidFlow: (_f: number, _x: number, _y: number, _z: number, o: THREE.Vector3) => { o.x = o.y = o.z = 0; }, setBlock: () => true, isTrapdoorOpen: () => false,
};
const audio = new Proxy({}, { get: () => () => undefined });
const Q = new THREE.Quaternion();
const make = () => {
  const inventory = new Inventory();
  const player = { pos: { x: 8, y: 60, z: 8 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, up: 1, onGround: true, dead: false, mode: 'survival', sneaking: false, gliding: false, heldId: () => 0, lookDir: () => ({ x: 0, y: 0, z: -1 }), aimDir: () => ({ x: 0, y: 0, z: -1 }), eyeHeight: () => 1.6, damage: () => false, applyKnockback() { /* */ }, riding: null, effects: new Map(), inventory };
  const em = new EntityManager(new THREE.Scene(), world as never, { sprite: () => null } as never, audio as never);
  em.setPlayer(player as never);
  const said: string[] = [];
  em.onToast = (x) => { said.push(typeof x === 'string' ? x : x.t); };
  const run = (s: number): void => { for (let t = 0; t < s; t += 0.05) em.update(0.05, t, Q); };
  return { em, player, said, run, pets: em.pets, inv: inventory };
};

// --- growing
let g = make();
const a = g.pets.add('zombie')!, b = g.pets.add('spider')!;
ok(a.lvl === 1 && a.hp === D.petHealth(a.sp, 1) && D.petHealth('zombie', 1) === 26 && D.petHealth('zombie', 30) === 50 && D.petHit('zombie', 1) === 3 && D.petHit('zombie', 30) === 6.5 && D.petHealth('no such', 30) === 40 && D.petHit('no such', 30) === 7, 'each species has its numbers, and there are some for one without');
ok(D.petHealth('fluffling', 30) > D.petHealth('spider', 30) && D.petHit('spider', 30) > D.petHit('fluffling', 30) && a.met?.d === 1, 'the cards\' species have their own, and remember the day');
let kills = 0;
while (a.lvl < 30 && kills < 5000) { g.pets.gain(a, D.xpOf(20)); kills++; }
ok(a.lvl === 30 && kills > 150 && kills < 400, `${kills} monsters from 1 to 30`);
g.pets.gain(a, 1e6);
ok(a.lvl === 30 && a.xp === 0, 'and no further');
ok(g.pets.add('nothing') === null && g.pets.add('cow') === null, 'nothing without a body, no cows');

// --- out: three, one of them from a boss
ok(!g.pets.callOut(a) && !g.pets.callOut(b), 'two called out');
g.run(1);
ok(g.pets.entity(a)?.pet === a && g.pets.entity(b)?.tamed, 'they stand beside you');
const r1 = g.pets.add('eaves_ray')!, r2 = g.pets.add('eaves_ray', 5)!, c = g.pets.add('creeper')!;
ok(!g.pets.callOut(r1) && /Three pets/.test(g.pets.callOut(c)!.t), 'a fourth stays in');
g.pets.callBack(a);
ok(/boss/.test(g.pets.callOut(r2)!.t) && !g.pets.callOut(c), 'only one boss pet');
g.run(1);
ok(g.em.petStatus().length === 3 && !g.pets.entity(a), 'the strip shows the three');

// --- fighting
const foe = g.em.spawnMob('zombie', 10, 60, 8);
g.em.hurt(foe, 100, 1, 0, g.player as never);
ok(b.xp > 0 && r1.xp === b.xp && a.xp === 0, 'those beside you learn from a fight, the rest does not');
const xp0 = b.xp, cow = g.em.spawnMob('cow', 10, 60, 8);
g.em.hurt(cow, 100, 1, 0, g.player as never);
ok(b.xp === xp0, 'a cow teaches nothing');
g.em.hurt(g.pets.entity(b)!, 1000, 1, 0);
ok(b.rest === D.REST && !b.out && g.pets.list.includes(b) && /resting/.test(g.pets.callOut(b)!.t), 'a beaten pet rests');
g.run(D.REST + 2);
ok(!b.rest && b.hp === D.petHealth(b.sp, b.lvl) && g.pets.callOut(b) === null, 'and is well again after five minutes');

// --- the ray's line
g.pets.callBack(r1);
const r = r2; g.pets.callOut(r); g.run(1);
while (r.lvl < 10) g.pets.gain(r, 20);
ok(r.form === 1 && g.pets.entity(r)?.variant === 1 && g.pets.nameOf(r) !== 'x', 'level 10: the second form comes by itself');
while (r.lvl < 30) g.pets.gain(r, 200);
ok(r.form === 1 && !g.pets.evolve(r), 'the last form waits for its shards');
g.pets.giveShards(4);
ok(g.pets.evolve(r) && r.form === 2 && g.inv.count(RIFT_SHARD) === 1 && g.pets.rideable(g.pets.entity(r)!), 'three shards, and it can be ridden');

// --- the cards: every creature that can be caught has one, with all that belongs on it
{
  const kinds = [...new Set([...CAPTURABLE].map((k) => D.speciesFor(k)))], cards = SETS.flatMap((q) => q.has);
  ok(new Set(cards).size === cards.length && kinds.every((k) => cards.includes(k)), 'each creature that can be caught has its card, once');
  ok(cards.every((k) => TALES[k] && TALES[k].say !== TALES[k].grown && TALES[k].tale.length < 270), 'a voice, a second line and a story for each');
  ok(cards.every((k) => D.speciesOf(k).forms.every((_, i) => !!sceneOf(k, i))), 'and a place for its portrait, in every form');
}
// --- saving
g.pets.rename(r, '  Tile  '); g.pets.entity(r)!.hp = 11; g.pets.entity(r)!.sitting = true;
g.em.hurt(g.pets.entity(c)!, 1000, 1, 0);
const saved = JSON.parse(JSON.stringify(g.em.savePets()));
const n = make(); n.em.loadPets(saved); n.run(1);
const back = n.pets.list.find((p) => p.name === 'Tile')!;
ok(n.pets.list.length === g.pets.list.length && back.lvl === 30 && back.form === 2 && back.out && n.pets.entity(back)?.sitting === true && Math.abs(n.pets.entity(back)!.hp - 11) < 1.1, 'level, form, name, health and place come back');
ok(n.pets.list.some((p) => p.sp === 'creeper' && p.rest! > 290), 'and so does what is left of a rest');
const mp = cleanSave({ gameMode: 'survival', player: { x: 0, y: 60, z: 0 }, inventory: { slots: [{ id: GOLDEN_ORB, count: 3 }] }, dimension: 'overworld', pets: saved }, null)!;
ok(mp.bad === 0 && JSON.stringify(mp.save.pets) === JSON.stringify(saved), 'a server keeps them as they are');
const junk = make();
junk.em.loadPets([{ kind: 'zombie', x: 0, y: 0, z: 0, hp: 1, sitting: false, pg: { sp: 'zombie', form: 9, lvl: 900, xp: -5, hp: NaN } }, { kind: 'zombie', x: 0, y: 0, z: 0, hp: 1, sitting: false, pg: { sp: 'dragon' } }, { kind: 'zombie', x: 0, y: 0, z: 0, hp: 1, sitting: false, pg: { sp: 5 } }] as never);
ok(junk.pets.list.length === 1 && junk.pets.list[0].lvl === 30 && junk.pets.list[0].form === 0 && junk.pets.list[0].hp === D.petHealth('zombie', 30), 'a damaged record is mended or left out');

// --- older saves: pets that ran loose, and orbs with something inside
const old = make();
old.em.loadPets([{ kind: 'skeleton', x: 6, y: 60, z: 6, hp: 9, sitting: false }, { kind: 'slime', x: 6, y: 60, z: 7, hp: 5, sitting: false, v: 2 }, { kind: 'fox', x: 9, y: 60, z: 9, hp: 8, sitting: false }]);
old.run(1);
ok(old.pets.list.length === 2 && old.pets.list.every((p) => p.out) && old.pets.entity(old.pets.list[1])?.variant === 2, 'pets from an older world are on the page, and out');
ok(old.em.entities.some((e) => e.kind === 'fox' && !e.pet && e.tamed), 'a tame fox stays what it was');
old.inv.slots[3] = { id: I.MOB_CATCHER_FILLED, count: 1, mob: 'blaze' };
old.pets.openOrbs(old.inv);
ok(!old.inv.slots[3] && old.pets.list.some((p) => p.sp === 'blaze' && !p.out), 'a filled orb becomes a pet');

// --- throwing
const t = make();
const zombie = t.em.spawnMob('zombie', 8, 60, 4);
t.em.update(0.05, 0, Q);
const orb = (id: number): void => { t.em.throwCatcher(8, 61.4, 7.6, 0, 0, -1, id, true); };
const flying = (): boolean => t.em.entities.some((e) => e.kind === 'catcher' && !e.dead);
t.pets.luck = () => 0.999;
orb(RIFT_ORB);
for (let i = 0; i < 20 && !zombie.held; i++) t.em.update(0.05, 0, Q);
ok(zombie.held && t.em.pendingCatcherItems().length === 1 && t.pets.list.length === 0, 'missed: it struggles inside, the orb is still yours');
for (let i = 0; i < 200 && flying(); i++) t.em.update(0.05, 0, Q);
ok(!zombie.dead && !zombie.held && zombie.mesh.scale.x === 1 && zombie.mesh.parent !== null && t.inv.count(RIFT_ORB) === 1, 'it breaks out and the orb is back in the bag');
t.pets.luck = () => 0;
zombie.pos.x = 8; zombie.pos.z = 4; zombie.calmAt = zombie.age + 1; t.inv.slots.fill(null);
orb(RIFT_ORB); t.em.update(0.05, 0, Q); for (let i = 0; i < 100 && flying(); i++) { zombie.calmAt = zombie.age + 1; t.em.update(0.05, 0, Q); }
ok(!zombie.dead && t.inv.count(RIFT_ORB) === 1 && t.said.some((s) => /raging/.test(s)), 'a raging one cannot be thrown at');
zombie.calmAt = 0; zombie.pos.x = 8; zombie.pos.z = 4; zombie.vel.x = zombie.vel.z = 0; t.inv.slots.fill(null);
orb(GOLDEN_ORB); for (let i = 0; i < 200 && (flying() || i < 5); i++) t.em.update(0.05, 0, Q);
ok(zombie.dead && t.pets.list.length === 1 && t.inv.count(GOLDEN_ORB) === 0 && !t.pets.list[0].out && t.pets.unseen === 1, 'held: a pet, the orb is used up, and it waits on the page');
t.inv.slots.fill(null);
t.em.throwCatcher(8, 61.4, 7.6, 0, 0, 1, RIFT_ORB, true); for (let i = 0; i < 300 && (flying() || i < 5); i++) t.em.update(0.05, 0, Q);
ok(t.inv.count(RIFT_ORB) === 1, 'thrown at nothing it comes back too');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
if (fails) process.exit(1);
