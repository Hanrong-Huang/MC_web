// The pets' lines: every form's own limits, bags that never lose a thing, and
// the pet bed with its morning present.
import * as THREE from 'three';

const ctx = (): unknown => new Proxy({}, {
  get: (_t, k) => k === 'createImageData' || k === 'getImageData' ? (...a: number[]) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
    : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() { /* */ } }) : () => undefined,
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, style: {} }), createElementNS: () => ({ style: {} }) };

const { B, I, def, isSolid } = await import('../../src/engine/Blocks');
const { Inventory } = await import('../../src/engine/Inventory');
const D = await import('../../src/engine/pets/data');
const { PET_BED } = await import('../../src/engine/pets/items');
const { Fluff, stow } = await import('../../src/engine/pets/fluff');
const { isOre } = await import('../../src/engine/pets/owl');
const { EntityManager } = await import('../../src/engine/EntityManager');
const { cleanSave } = await import('../../server/validate');

let fails = 0;
const ok = (c: unknown, m: string): void => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };

// --- a flat world and someone in it
const newWorld = () => ({
  dimension: 'overworld', generator: { villageSpawns: [], biomeLabel: () => 'plains', temperatureAt: () => 0.6, seed: 1 }, bedFacings: new Map(), doorStates: new Map(), waterLevels: new Map(), redstoneStates: new Map(), blockEntities: new Map(),
  tide: null as unknown, at: new Map<string, number>(),
  getBlock(x: number, y: number, z: number): number { return this.at.get(`${x},${y},${z}`) ?? (y < 60 ? B.STONE : B.AIR); }, isSolidAt(x: number, y: number, z: number) { return isSolid(this.getBlock(x, y, z)); },
  getChunk: (cx: number): unknown => (Math.abs(cx) > 20 ? null : { ready: true, data: new Uint16Array(256 * 160), heightmap: new Uint8Array(256).fill(60) }), skyLight: () => 1, doorShape: () => null, anyTorchNear: () => false, raycast: () => null,
  fluidFlow: (_f: number, _x: number, _y: number, _z: number, o: THREE.Vector3) => { o.x = o.y = o.z = 0; }, setBlock(x: number, y: number, z: number, id: number) { this.at.set(`${x},${y},${z}`, id); return true; }, isTrapdoorOpen: () => false,
});
const audio = new Proxy({}, { get: () => () => undefined });
const Q = new THREE.Quaternion();
const make = () => {
  const world = newWorld();
  const inventory = new Inventory();
  const player = { pos: { x: 8, y: 60, z: 8 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, up: 1, onGround: true, dead: false, mode: 'survival', sneaking: false, gliding: false, heldId: () => 0, lookDir: () => ({ x: 0, y: 0, z: -1 }), aimDir: () => ({ x: 0, y: 0, z: -1 }), eyeHeight: () => 1.6, damage: () => false, applyKnockback() { /* */ }, clearFall() { /* */ }, riding: null, effects: new Map(), inventory };
  const em = new EntityManager(new THREE.Scene(), world as never, { sprite: () => null } as never, audio as never);
  em.setPlayer(player as never);
  const said: string[] = [];
  em.onToast = (x) => { said.push(typeof x === 'string' ? x : x.t); };
  const run = (s: number): void => { for (let t = 0; t < s; t += 0.05) em.update(0.05, t, Q); };
  return { em, world, player, said, run, pets: em.pets, inv: inventory };
};

type G = ReturnType<typeof make>;
/** one of a species, grown, called out and standing there */
const have = (g: G, sp: string, lvl: number, form = D.speciesOf(sp).forms.length < 3 ? 0 : lvl >= 30 ? 2 : lvl >= 10 ? 1 : 0) => { const p = g.pets.add(sp, lvl, { form })!; ok(!g.pets.callOut(p), `${sp} ${form} comes out`); g.run(0.7); return { p, e: g.pets.entity(p)! }; };
const kindsOf = (g: G, k: string) => g.em.entities.filter((e) => e.kind === k && !e.dead);

// --- every line has its three bodies, one size after another, all equally strong
for (const s of D.LINES) {
  const g = make();
  let w = 0;
  for (const f of [0, 1, 2]) {
    const { p, e } = have(g, s.id, [1, 10, 30][f]);
    ok(e && e.variant === f && e.box.w >= w && e.hp === D.petHealth(p.sp, p.lvl) && /^mob_catcher_filled_[a-z_]+$/.test(g.pets.icon(p)), `${s.id} ${f}: a body of its own size (${e.box.w})`);
    w = e.box.w; g.run(2);
    ok([e.pos.x, e.pos.y, e.pos.z].every(Number.isFinite) && Math.hypot(e.pos.x - 8, e.pos.z - 8) < 6, 'and it keeps by you');
    g.pets.callBack(p); g.run(0.5);
  }
}

// --- the carp
{
  const g = make();
  for (let x = 0; x < 20; x++) for (let z = 0; z < 20; z++) for (let y = 56; y < 60; y++) g.world.at.set(`${x},${y},${z}`, B.WATER);
  ok(!g.pets.carp.breathes(), 'no carp, no air');
  const c = g.pets.add('ink_carp')!; g.pets.callOut(c); g.run(0.7);
  ok(g.pets.carp.breathes(), 'beside it you breathe');
  g.player.pos.y = 59.95; g.player.vel.y = -1;
  ok(!g.pets.carp.bears(60.2), 'the young one bears nobody');
  c.form = 1; c.lvl = 10;
  ok(g.pets.carp.bears(60.2) && Math.abs(g.player.pos.y - 60.001) < 1e-6 && g.player.vel.y === 0, 'the leaping one makes the water a floor');
  g.player.sneaking = true; g.player.pos.y = 59.95; ok(!g.pets.carp.bears(60.2), 'sneak and you sink'); g.player.sneaking = false;
  g.player.pos.y = 58; ok(!g.pets.carp.bears(58.1), 'from below there is no floor');
  g.pets.entity(c)!.sitting = true; ok(!g.pets.carp.breathes(), 'told to stay it helps nobody');
}

// --- the smallest block
{
  const g = make(), c = g.pets.add('blocklet')!, p = g.player, b = g.pets.block; g.pets.callOut(c); g.run(0.7);
  const land = (): void => { p.onGround = true; p.pos.x = 8; p.pos.y = 60; p.pos.z = 8; p.vel.x = p.vel.y = p.vel.z = 0; g.run(0.1); p.onGround = false; };
  for (const y of [60, 61]) g.world.at.set(`8,${y},7`, B.STONE);
  land(); p.pos.z = 8.3; p.pos.y = 61.2; p.vel.y = 0.4;
  ok(!b.bears(61.1) && p.vel.y > 8, 'a wall two high: it slips under your feet and up you go');
  p.vel.y = 0.4; b.bears(61.1); ok(p.vel.y < 1, 'once a leap');
  g.world.at.set('8,62,7', B.STONE); land(); p.pos.z = 8.3; p.pos.y = 61.2; p.vel.y = 0.4; b.bears(61.1); ok(p.vel.y < 1, 'three high is too high');
  for (let z = 9; z < 16; z++) for (let y = 50; y < 60; y++) g.world.at.set(`8,${y},${z}`, B.AIR);
  const over = (): boolean => { land(); p.vel.z = 4; p.pos.z = 9.1; p.pos.y = 59.95; p.vel.y = -0.8; return b.bears(60); };
  ok(!over(), 'the young one is no bridge');
  c.form = 1; c.lvl = 10;
  ok(over() && p.pos.y === 60 && p.vel.y === 0, 'three of them are');
  p.pos.z = 11.5; p.pos.y = 59.9; p.vel.y = -1; ok(b.bears(60) && p.pos.y === 60, 'as long as they reach');
  p.pos.z = 12.4; p.pos.y = 59.9; p.vel.y = -1; ok(!b.bears(60), 'and no further');
  p.pos.z = 10; p.pos.y = 59.95; ok(!b.bears(60), 'one bridge until you stand on ground again');
  p.sneaking = true; ok(!over(), 'sneak and you drop'); p.sneaking = false;
  g.world.at.set('8,58,9', B.STONE); ok(!over(), 'a small step needs no bridge');
}

// --- the owl
{
  const g = make(); let t = 0.3; g.pets.clock = () => 4 + t;
  const { e } = have(g, 'cog_owl', 10);
  t = 0.48; g.run(0.3); g.run(3);
  ok(g.said.filter((s) => /night falls/.test(s)).length === 1, 'one call before nightfall');
  g.pets.clock = () => 5.48; g.run(0.3);
  ok(g.said.filter((s) => /night falls/.test(s)).length === 2, 'and again the next day');
  (g.world as { dimension: string }).dimension = 'nether';
  const tide = { untilRise: 200, round: 7, phase: 'low', level: 28, top: 28, left: 200 }; g.world.tide = tide;
  g.run(1); ok(!g.said.some((s) => /lava rises/.test(s)), 'no tide call too early');
  tide.untilRise = 55; g.run(2); ok(g.said.filter((s) => /lava rises/.test(s)).length === 1, 'one a minute before the tide');
  ok(e !== null, '');
  const h = make(); have(h, 'cog_owl', 30);
  ok(isOre(B.IRON_ORE) && isOre(B.DIAMOND_ORE) && !isOre(B.STONE), 'it knows ore from stone');
  h.world.at.set('12,57,8', B.IRON_ORE); h.world.at.set('8,50,8', B.DIAMOND_ORE);
  h.pets.owl.ask(h.pets.entity(h.pets.list[0])!); h.run(2);
  ok(h.said.some((s) => /hears \{ore\}/.test(s)), 'asked, it tells of the nearest');
  const n = h.said.length; h.pets.owl.ask(h.pets.entity(h.pets.list[0])!);
  ok(h.said.length === n + 1 && /catch its breath/.test(h.said[n]), 'then it has to catch its breath');
}

// --- bags
{
  const g = make(), { p, e } = have(g, 'fluffling', 10), b = g.pets.fluff.bag(p)!;
  ok(b.slots.length === 9 && g.pets.press(e, 0) === 'sit', 'nine places');
  b.slots[0] = { id: I.DIAMOND, count: 64 }; b.slots[4] = { id: I.IRON_SWORD, count: 1, dur: 17, ench: { sharpness: 2 } as never }; b.slots[8] = { id: B.STONE, count: 40 };
  const what = () => JSON.stringify(Fluff.save(p)), was = what();
  g.pets.callBack(p); g.run(1); ok(what() === was, 'called back');
  g.pets.callOut(p); g.run(1); g.em.hurt(g.pets.entity(p)!, 999, 1, 0); g.run(1); ok(!!p.rest && what() === was, 'beaten and resting');
  g.run(D.REST + 1); g.pets.callOut(p); g.run(1);
  (g.world as { dimension: string }).dimension = 'nether'; g.run(1); (g.world as { dimension: string }).dimension = 'overworld'; g.run(1); ok(what() === was, 'through a gate and back');
  g.player.dead = true; g.run(1); g.player.dead = false; ok(what() === was, 'when you die');
  const save = JSON.parse(JSON.stringify(g.em.savePets()));
  const mp = cleanSave({ gameMode: 'survival', player: { x: 0, y: 60, z: 0 }, inventory: { slots: [] }, dimension: 'overworld', pets: save }, null)!;
  ok(JSON.stringify(mp.save.pets) === JSON.stringify(save), 'a server keeps the bag too');
  const n = make(); n.em.loadPets(save); const q = n.pets.list[0];
  ok(JSON.stringify(Fluff.save(q)) === was && n.pets.fluff.bag(q)!.slots.length === 9, 'saved and loaded');
  p.lvl = 30; g.pets.giveShards(3); ok(g.pets.evolve(p) && g.pets.fluff.bag(p)!.slots.length === 27 && what() === was, '27 places after its last change, nothing moved');
  g.inv.slots.fill({ id: B.DIRT, count: 64 });
  ok(!g.pets.release(p) && g.pets.list.includes(p) && what() === was, 'it cannot be set free while its things have no room');
  g.inv.slots.fill(null, 0, 2);
  ok(!g.pets.release(p) && Fluff.used(p) === 1 && g.inv.slots.filter((s) => s && s.id !== B.DIRT).length === 2, 'what fits is handed over, the rest stays with it');
  g.inv.slots[5] = null; ok(g.pets.release(p) && g.inv.count(I.DIAMOND) === 64 && g.inv.count(B.STONE) === 40 && g.inv.slots.some((s) => s?.dur === 17 && s.ench), 'then it goes, and you have everything');
  const junk = Fluff.load([[2, { id: 99999, count: 3 }], [70, { id: I.DIAMOND, count: 900 }], 'x', [1, null], [3, { id: I.COAL, count: 2 }], [3, { id: I.APPLE, count: 1 }]]);
  ok(junk && junk.slots.filter((s) => s).length === 3 && junk.slots.find((s) => s?.id === I.DIAMOND)!.count === 64, 'a damaged bag keeps what is sound');
  const slots = [{ id: I.COAL, count: 60 }, null]; ok(stow(slots, { id: I.COAL, count: 10 }) === 0 && slots[0]!.count === 64 && slots[1]!.count === 6, 'stacks fill up first');
}

// --- fetching
{
  const g = make(); have(g, 'fluffling', 1);
  const d = g.em.spawnDrop(15, 60.5, 8, I.DIAMOND, 3); d.vel.x = d.vel.y = d.vel.z = 0;
  g.run(9);
  ok(d.dead ? g.inv.count(I.DIAMOND) === 3 : Math.hypot(d.pos.x - 8, d.pos.z - 8) < 3.2, `it brings what lies seven blocks off (${d.dead ? 'in the bag' : Math.hypot(d.pos.x - 8, d.pos.z - 8).toFixed(1)})`);
  const all = g.inv.count(I.DIAMOND) + kindsOf(g, 'drop').filter((o) => o.itemId === I.DIAMOND).reduce((a, o) => a + o.count, 0);
  ok(all === 3, 'and there are still three');
}

// --- the fox
{
  const g = make(), { e } = have(g, 'ash_fox', 1);
  let more = 0;
  for (let i = 0; i < 12; i++) {
    const z = g.em.spawnMob('skeleton', 10, 60, 8), n0 = g.em.entities.length; z.fought = true;
    g.em.hurt(z, 999, 1, 0, g.player as never);
    more += g.em.entities.slice(n0).filter((d) => d.kind === 'drop' && !d.dead).reduce((a, d) => a + d.count, 0);
    g.em.entities.filter((d) => d.kind === 'drop').forEach((d) => { d.dead = true; }); g.run(0.1);
  }
  ok(more >= 12, `never empty-handed (${more} from twelve)`);
  ok(!e.dead, '');
  const s = make(); have(s, 'ash_fox', 30);
  for (const [x, z] of [[9, 8], [7, 8]]) s.em.spawnMob('zombie', x, 60, z).state = 'chase';
  s.run(0.7); ok(s.pets.fox.hides() === null, 'two are not enough');
  s.em.spawnMob('zombie', 8, 60, 10).state = 'chase'; for (const m of s.em.entities) if (m.kind === 'zombie') m.state = 'chase';
  s.run(0.5); ok(s.pets.fox.hides() !== null && s.said.some((t) => /smoke/.test(t)), 'three: it hides you');
  ok((s.pets.fox.hides() as { damage(): boolean }).damage() === false, 'they strike at nothing');
  s.run(7); ok(s.pets.fox.hides() === null, 'for six seconds');
}

// --- the whale
{
  const g = make(); ok(!g.pets.whale.covers(), 'lava burns without one');
  const { e } = have(g, 'whale_calf', 1);
  ok(g.pets.whale.covers() && g.pets.whale.tows(), 'the calf holds you');
  let t = 0; while (g.pets.whale.covers() && t < 20) { g.run(0.5); t += 0.55; }
  ok(t > 4.5 && t < 7.5, `for about six seconds (${t.toFixed(1)})`);
  g.run(12); ok(g.pets.whale.covers(), 'and again after a rest');
  ok(!g.pets.rideable(e) && D.rankOf('whale_calf') === 1, 'the calf is not ridden; it is hard to catch');
}

// --- a monster's skills
{
  const g = make(), { e } = have(g, 'shellcrab', 15);
  const shot = () => { const a = g.em.spawnMob('skeleton', 30, 60, 8); a.dead = true; return { ...a, dead: false, owner: 'mob', proj: 'arrow', pos: { x: 8.6, y: 61, z: 8 }, vel: { x: -20, y: 0, z: 0 } } as never; };
  const s1 = shot() as { vel: { x: number }; owner: string };
  ok(g.pets.skills.blocks(s1 as never) && s1.vel.x > 0 && s1.owner === 'pet', 'the crab sends a shot back');
  ok(!g.pets.skills.blocks(shot()), 'one at a time');
  g.run(1.6); e.pet!.lvl = 14; ok(!g.pets.skills.blocks(shot()), 'and only from level 15');
  const l = make(), w = have(l, 'lampwick', 15);
  l.inv.slots[l.inv.selected] = { id: I.BEEF, count: 11 };
  ok(l.pets.pressLabel(w.e, I.BEEF) === 'Cook' && l.pets.pressLabel(w.e, B.IRON_ORE) !== 'Cook', 'it cooks food, not ore');
  l.pets.press(w.e, I.BEEF); ok(l.inv.count(I.COOKED_BEEF) === 8 && l.inv.count(I.BEEF) === 3, 'eight at a time, none lost');
  l.pets.press(w.e, I.BEEF); ok(l.inv.count(I.COOKED_BEEF) === 8, 'then it rests a moment');
}

// --- living at a bed
{
  const g = make(); let day = 3.2; g.pets.clock = () => day;
  g.world.at.set('10,60,8', PET_BED);
  const at = { x: 10, y: 60, z: 8, dim: 'overworld' }, kinds = ['cog_owl', 'zombie', 'spider', 'ink_carp', 'ash_fox', 'fluffling', 'eaves_ray', 'whale_calf'];
  const ps = kinds.map((k) => g.pets.add(k)!);
  ok(ps.every((p) => g.pets.settleAt(p, at) === null), 'eight move in');
  const nine = g.pets.add('creeper')!; ok(/Eight/.test(g.pets.settleAt(nine, at)!.t), 'a ninth has no room');
  g.run(2); ok(ps.every((p) => g.pets.entity(p)) && g.em.petStatus().length === 0, 'they are about, and not on the strip');
  g.run(20); ok(ps.every((p) => { const e = g.pets.entity(p)!; return Math.hypot(e.pos.x - 10.5, e.pos.z - 8.5) < 9 && e.pos.y > 59.9; }), 'and stay round the bed');
  g.em.hurt(g.pets.entity(ps[1])!, 999, 1, 0); ok(!g.pets.entity(ps[1])!.dead && g.pets.entity(ps[1])!.hp === 26, 'nothing hurts them there');
  const drops = () => kindsOf(g, 'drop').length, n0 = drops();
  g.run(3); ok(drops() === n0, 'no present on the day they move in');
  day = 4.1; g.run(12); ok(ps.filter((p) => p.gift === 4).length === 1 && g.said.filter((s) => /has something/.test(s)).length === 1, 'one present the next morning');
  g.run(12); ok(g.said.filter((s) => /has something/.test(s)).length === 1, 'and only one');
  day = 4.7; g.run(14); ok(ps.filter((p) => g.pets.entity(p)!.sitting).length >= 7, 'at night they sleep');
  g.player.pos.x = 48; const e0 = g.pets.entity(ps[0])!; day = 5.2; g.run(1); const x0 = e0.pos.x; g.run(5); ok(e0.pos.x === x0 && !e0.dead, 'you far off: they stand still');
  g.player.pos.x = 90; g.run(2); ok(ps.every((p) => !g.pets.entity(p)), 'further: they are not there at all');
  const n = make(); n.world.at.set('10,60,8', PET_BED); n.em.loadPets(JSON.parse(JSON.stringify(g.em.savePets()))); n.run(1);
  ok(n.pets.list.filter((p) => n.pets.atHome(p) && n.pets.entity(p)).length === 8 && n.pets.list.some((p) => p.gift === 4), 'home is saved');
  ok(n.pets.callOut(n.pets.list[0]) === null, 'one comes along'); n.run(1); ok(n.pets.along('cog_owl') !== null && n.em.petStatus().length === 1, 'from its bed to your side');
  n.pets.callBack(n.pets.list[0]); n.run(1); ok(n.pets.atHome(n.pets.list[0]) && n.pets.entity(n.pets.list[0]), 'and goes home again');
  n.world.at.delete('10,60,8'); n.run(8); ok(n.pets.list.length === 9 && n.pets.list.every((p) => !p.home && !n.pets.entity(p)), 'the bed broken: all back in their orbs, none lost');
}

// --- a rift
{
  const g = make(); (g.world as { dimension: string }).dimension = 'rift'; const p = g.pets.add('zombie')!;
  ok(/rift/.test(g.pets.refuse(p)!.t), 'they wait outside a rift');
  g.pets.riftOpen = () => true; ok(g.pets.refuse(p) === null, 'but come into a cleared one');
}

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
if (fails) process.exit(1);
