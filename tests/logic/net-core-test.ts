// The multiplayer core without a network: accounts and tokens, taking over a
// session, resuming, bans, kicks, mutes, teleport requests, warps, claims,
// rate limits, validation, what is stored and how an older world loads, who
// hears about which entity, and the shared command table.

import assert from 'node:assert/strict';
import { RESUME_MS, DEAD_MS, WorldCore, newWorld, type Conn, type Socket, type WorldData } from '../../server/core';
import { assemble, meta1, meta2 } from '../../server/storage';
import { Bucket, PasswordGuard, cleanIp } from '../../server/limits';
import { cleanEnt, cleanSave, validCell } from '../../server/validate';
import { B, I } from '../../src/engine/Blocks';
import { GEN_VERSION } from '../../src/engine/WorldGenerator';
import { CY } from '../../src/engine/Chunk';
import { COMMANDS, CATEGORIES, suggest, usageOf, visibleCommands } from '../../src/net/commands';
import { NEW_WORLD_GENV, NET_REV, PROTOCOL, nameProblem, type CellState, type EntState, type PlayerSave, type Pose, type ServerMsg } from '../../src/net/protocol';
import { cellHash, packPose, pushMove, unpackPose } from '../../src/net/pack';

let clock = 1_000_000;
const PW = 'hunter22';

class Sock implements Socket {
  open = true;
  got: ServerMsg[] = [];
  raw = 0;
  send(d: string): void { this.raw += d.length; if (d !== 'pong') this.got.push(JSON.parse(d) as ServerMsg); }
  close(): void { this.open = false; }
}
type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;

class Peer {
  sock = new Sock();
  c: Conn;
  constructor(readonly core: WorldCore, readonly name: string, ip = '1.1.1.1') { this.c = core.connect(this.sock, ip); }
  send(...m: object[]): void { this.core.message(this.c, JSON.stringify(m.length === 1 ? m[0] : m)); }
  last<T extends ServerMsg['t']>(t: T): Msg<T> | undefined { return this.sock.got.filter((m) => m.t === t).pop() as Msg<T> | undefined; }
  all<T extends ServerMsg['t']>(t: T): Msg<T>[] { return this.sock.got.filter((m) => m.t === t) as Msg<T>[]; }
  chat(): string { return this.all('chat').map((m) => m.text).join('\n'); }
  clear(): void { this.sock.got = []; }
  async wait<T extends ServerMsg['t']>(t: T): Promise<Msg<T>> {
    for (let i = 0; i < 1500; i++) { const m = this.last(t); if (m) return m; await new Promise((r) => setTimeout(r, 2)); }
    throw new Error(`${this.name} never got ${t}: ${JSON.stringify(this.sock.got).slice(0, 400)}`);
  }
  hello(extra: object = {}): void { this.send({ t: 'hello', v: PROTOCOL, rev: NET_REV, name: this.name, ...extra }); }
  pose(x: number, z: number, more: Partial<Pose> = {}): void { this.send({ t: 'p', p: packPose(at(x, z, more)) }); }
  say(text: string): void { clock += 1500; this.send({ t: 'chat', text }); }
  drop(): void { this.sock.open = false; this.core.disconnect(this.c); }
}
const at = (x: number, z: number, more: Partial<Pose> = {}): Pose => ({
  x, y: 70, z, yaw: 0, pitch: 0, dim: 'overworld', view: 8, sneak: false, held: 0, swing: 0, dead: false, riding: false, sleeping: false, mode: 'survival', ...more,
});
const makeCore = (data: WorldData = newWorld(7, 'survival'), maxPlayers = 8): WorldCore =>
  new WorldCore(data, { world: 't', maxPlayers, adminPassword: 'boss-pass', now: () => clock });
async function join(core: WorldCore, name: string, pw = PW, ip?: string): Promise<Peer> {
  const p = new Peer(core, name, ip);
  p.hello();
  await p.wait('auth');
  p.send({ t: 'auth', pw });
  await p.wait('welcome');
  return p;
}
const save = (id: number, count: number, more: object = {}): PlayerSave => ({
  gameMode: 'survival', player: { x: 1, y: 70, z: 1, health: 20 }, inventory: { slots: [{ id, count }], selected: 0 }, dimension: 'overworld', ...more,
});
const cell = (x: number, y: number, z: number, id: number, more: object = {}): CellState => ({ d: 'overworld', k: `${x},${y},${z}`, id, ...more });
const invOf = (s: PlayerSave | null | undefined): unknown => (s?.inventory as { slots: unknown[] }).slots[0];

// --- the table ---------------------------------------------------------------------------
assert.equal(NEW_WORLD_GENV, GEN_VERSION, 'new servers must create worlds with the generator the client has');
assert.equal(CY, 160, 'validate.ts assumes this world height');
const names = COMMANDS.flatMap((c) => [c.name, ...(c.aliases ?? [])]);
assert.equal(new Set(names).size, names.length, 'no command name or alias twice');
assert(COMMANDS.every((c) => CATEGORIES.includes(c.cat)));
assert(!visibleCommands({ single: false, admin: false }).some((c) => c.name === 'ban'));
assert(visibleCommands({ single: true, admin: true }).some((c) => c.name === 'give') && !visibleCommands({ single: true, admin: true }).some((c) => c.name === 'tpa'));
const sd = { scope: { single: false, admin: true }, players: ['Alex', 'Big Joe'], warps: ['shop'], items: () => ['diamond', 'diamond_pickaxe', 'coal'] };
assert.deepEqual(suggest('/tpa', sd)!.list.map((s) => s.text), ['tpa', 'tpaccept']);
assert.deepEqual(suggest('/tpa b', sd)!.list.map((s) => s.text), ['"Big Joe"'], 'a name with a space is quoted');
assert.deepEqual(suggest('/give "Big Joe" dia', sd)!.list.map((s) => s.text), ['diamond', 'diamond_pickaxe']);
assert.equal(suggest('/give "Big Joe" dia', sd)!.head, '/give "Big Joe" ');
assert.deepEqual(suggest('/warp ', sd)!.list.map((s) => s.text), ['shop']);
assert.equal(suggest('/give Alex coal 3', sd)!.arg, 2);
assert.equal(suggest('hello', sd), null);
assert.deepEqual(suggest('/ban', { ...sd, scope: { single: false, admin: false } })!.list, []);
assert.equal(usageOf(COMMANDS.find((c) => c.name === 'give')!, true), '/give <item> [count]');

// --- names, limits, addresses -------------------------------------------------------------
for (const bad of ['', ' ', 'a', 'Server', 'two words', 'x'.repeat(17), '<b>', '--']) assert(nameProblem(bad), `"${bad}" should be refused`);
for (const good of ['Alex', '小明', '李', 'a_b-c', 'Zoë']) assert.equal(nameProblem(good), null, good);
const bucket = new Bucket(2, 1);
assert(bucket.take(1000) && bucket.take(1000) && !bucket.take(1000) && bucket.take(2100));
const guard = new PasswordGuard();
for (let i = 0; i < 5; i++) guard.wrong('Al', 'x', 0);
assert(guard.wait('al', 'x', 1) > 0 && guard.wait('Al', 'y', 1) === 0, 'locked for that name and address only');
assert.equal(guard.wait('Al', 'x', 31_000), 0);
assert.equal(cleanIp('::ffff:10.0.0.7'), '10.0.0.7');
assert.equal(cleanIp('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), cleanIp('2001:db8:1:2::1'), 'one household shares an IPv6 /64');

// --- validators ------------------------------------------------------------------------------
assert(validCell(cell(1, 70, 1, 638)) === validCell(cell(1, 70, 1, 638)));
assert(validCell(cell(1, 70, 1, B.STONE)) && !validCell(cell(1, 200, 1, B.STONE)) && !validCell(cell(1, 70, 1, 4000)) && !validCell(cell(1, 70, 1, I.IRON_PICK)));
assert(!validCell(cell(1, 70, 1, B.STONE, { evil: 1 })) && !validCell(cell(1, 70, 1, B.STONE, { rs: { a: 'x'.repeat(500) } })));
assert(!validCell({ ...cell(1, 70, 1, B.STONE), d: 'moon' }));
const s1 = cleanSave({ ...save(I.DIAMOND, 900), gameMode: 'creative', junk: 1 }, 'survival')!;
assert.deepEqual([s1.save.gameMode, invOf(s1.save), s1.bad, 'junk' in s1.save], ['survival', { id: I.DIAMOND, count: 64 }, 1, false], 'counts come down, creative is not self-service');
assert.equal(invOf(cleanSave(save(3999, 1), null)!.save), null);
assert.equal(cleanSave({ ...save(1, 1), pets: ['x'.repeat(200_000)] }, null), null, 'too big');
assert.equal(cleanSave({ inventory: {}, dimension: 'overworld' }, null), null);
assert(cleanEnt({ n: '1.1', k: 'boat', d: 'overworld', x: 1, y: 1, z: 1, yw: 0 }) && cleanEnt({ n: '1.1', k: 'tropical_fish', d: 'nether', x: 1, y: 1, z: 1 }));
assert(!cleanEnt({ n: '1.1', k: 'drop', d: 'overworld', x: 1, y: 1, z: 1, i: I.DIAMOND, c: 5000 }) && !cleanEnt({ n: '1.1', k: 'cow', d: 'overworld', x: NaN, y: 1, z: 1 }));
assert.deepEqual(unpackPose(packPose(at(-10.5, 3.25, { dead: true, dim: 'nether', held: 5, swing: 3 })))!.dim, 'nether');
assert.equal(unpackPose([1, 2, 3]), null);

// --- accounts -----------------------------------------------------------------------------------
{
  const core = makeCore();
  const a = new Peer(core, 'Alice');
  a.hello();
  const q = await a.wait('auth');
  assert.equal(q.need, 'new');
  a.send({ t: 'auth', pw: 'abc' });
  assert.match((await a.wait('auth')).err ?? '', /at least 4/);
  a.send({ t: 'auth', pw: PW });
  const w = await a.wait('welcome');
  assert(w.tok && w.sid && w.genV === GEN_VERSION && w.you === null && w.rev === NET_REV);
  const stored = JSON.stringify([...core.data.accounts.values()]);
  assert(!stored.includes(PW) && !stored.includes(w.tok!), 'neither the password nor the token is stored');
  a.send({ t: 'save', save: save(I.DIAMOND, 3), q: 1 });
  a.send({ t: 'bye' });
  assert.equal(core.online().length, 0);

  // wrong password, then a lock for this name + address
  const m = new Peer(core, 'alice', '6.6.6.6');
  m.hello();
  assert.equal((await m.wait('auth')).name, 'Alice', 'upper and lower case are the same person');
  for (let i = 0; i < 5; i++) { m.clear(); clock += 6000; m.send({ t: 'auth', pw: 'wrong' }); assert.match((await m.wait('auth')).err!, /Wrong password/); }
  m.clear(); clock += 6000; m.send({ t: 'auth', pw: PW });
  assert.match((await m.wait('auth')).err!, /Too many wrong/, 'even the right one has to wait now');
  const home = await join(core, 'Alice', PW, '1.1.1.1');
  assert.deepEqual(invOf(home.last('welcome')!.you), { id: I.DIAMOND, count: 3 }, 'the owner still gets in from home');
  home.send({ t: 'bye' });

  // the token signs in without a password; a made-up one doesn't
  const b = new Peer(core, 'Alice');
  b.hello({ tok: w.tok });
  assert.equal((await b.wait('welcome')).name, 'Alice');
  b.send({ t: 'bye' });
  const f = new Peer(core, 'Alice');
  f.hello({ tok: 'x'.repeat(43) });
  assert.equal((await f.wait('auth')).need, 'password');
  f.drop();

  // changing the password signs other devices out
  const c = await join(core, 'Alice');
  c.send({ t: 'passwd', old: 'nope', pw: 'newer-pass' });
  assert.equal((await c.wait('pwres')).ok, false);
  c.clear(); clock += 6000;
  c.send({ t: 'passwd', old: PW, pw: 'newer-pass' });
  assert.equal((await c.wait('pwres')).ok, true);
  const tok = (await c.wait('tok')).tok;
  c.send({ t: 'bye' });
  const d = new Peer(core, 'Alice'); d.hello({ tok: w.tok });
  assert.equal((await d.wait('auth')).need, 'password', 'the old token is dead');
  d.drop();
  const e = new Peer(core, 'Alice'); e.hello({ tok });
  await e.wait('welcome');
  // chat never shows a password line
  clock += 5000; e.say('/password hunter3 hunter4');
  assert.match(e.chat(), /private box/);
  assert(!e.chat().includes('hunter'));
  // /resetpw by an admin
  const boss = await join(core, 'Boss', 'bosspass1', '2.2.2.2');
  boss.say('/resetpw Alice');
  assert.match(boss.chat(), /admin command/);
  boss.send({ t: 'admin', pw: 'nope' });
  assert.equal((await boss.wait('pwres')).ok, false);
  boss.clear(); clock += 6000;
  boss.send({ t: 'admin', pw: 'boss-pass' });
  assert.equal((await boss.wait('pwres')).ok, true);
  assert.equal((await boss.wait('info')).admin, true);
  boss.clear(); boss.say('/resetpw Alice');
  for (let i = 0; i < 500 && !/Temporary/.test(boss.chat()); i++) await new Promise((r) => setTimeout(r, 2));
  const temp = /: (\S+-\S+)/.exec(boss.chat())![1];
  assert(!e.chat().includes(temp), 'only the admin sees it');
  e.send({ t: 'bye' });
  const g = await join(core, 'Alice', temp);
  assert.equal(g.last('welcome')!.newpw, true, 'asked for a new one');
}

// --- characters from before passwords; clients from before them ------------------------------------
{
  const old: WorldData = assemble({ seed: 5, mode: 'survival', dayTime: 0.3, homes: { Old: { x: 1, y: 2, z: 3, dim: 'overworld' } } }, undefined, {
    cells: new Map([['overworld|0,70,0', cell(0, 70, 0, B.STONE)]]), players: new Map([['Old Joe', save(I.DIAMOND, 7)]]), accounts: new Map(), vehicles: new Map(),
  });
  assert.equal(old.genV, 1, 'a world without a version keeps its land');
  const core = makeCore(old);
  assert.equal(core.nameState('old joe').need, 'claim');
  const legacy = new Peer(core, 'Old Joe');
  legacy.send({ t: 'hello', v: PROTOCOL, name: 'Old Joe' });
  const w = legacy.last('welcome')!;
  assert.deepEqual(invOf(w.you), { id: I.DIAMOND, count: 7 }, 'an old client still gets in until a new one has joined');
  const l2 = new Peer(core, 'Old Joe'); l2.send({ t: 'hello', v: PROTOCOL, name: 'Old Joe' });
  assert.equal(l2.last('welcome')!.name, 'Old Joe2');
  // old clients still see each other
  legacy.send({ t: 'pose', p: at(0, 0) }); l2.send({ t: 'pose', p: at(3, 0) });
  assert.equal(legacy.all('pose').length, 1);
  legacy.send({ t: 'ents', list: [{ n: '9.1', k: 'cow', d: 'overworld', x: 1, y: 70, z: 1, yw: 0, hp: 5 }] });
  assert.equal(l2.last('ents')!.list[0].k, 'cow');
  const joe = new Peer(core, 'old joe'); joe.hello();
  assert.equal((await joe.wait('auth')).need, 'claim');
  joe.send({ t: 'auth', pw: PW });
  const jw = await joe.wait('welcome');
  assert.equal(jw.name, 'Old Joe');
  assert.deepEqual([jw.genV, invOf(jw.you)], [1, { id: I.DIAMOND, count: 7 }]);
  assert(!legacy.sock.open && !l2.sock.open && l2.last('error')!.msg.includes('Reload'), 'old clients are told to reload once the new game is in');
  const l3 = new Peer(core, 'Zed'); l3.send({ t: 'hello', v: PROTOCOL, name: 'Zed' });
  assert(l3.last('error')!.msg.includes('Reload') && !l3.sock.open);
  const future = new Peer(core, 'Zed'); future.send({ t: 'hello', v: 6, name: 'Zed' });
  assert.equal(future.last('error')!.code, 'version');
  // what is written down comes back the same
  joe.pose(0, 0); joe.say('/sethome');
  const back = assemble(meta1(core.data), JSON.parse(JSON.stringify(meta2(core.data))), { cells: core.data.cells, players: core.data.players, accounts: core.data.accounts, vehicles: core.data.vehicles });
  assert.deepEqual({ ...back, nextId: 0 }, { ...core.data, nextId: 0 });
  assert(back.modern && back.homes.has('Old'));
}

// --- one character, two devices; dropped connections -------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Alice'), b = await join(core, 'Bob', PW, '2.2.2.2');
  a.pose(0, 0); b.pose(5, 0);
  const first = a.last('welcome')!;
  // a second device: the first hands in its things, then is told
  const a2 = new Peer(core, 'Alice');
  a2.hello(); await a2.wait('auth'); a2.send({ t: 'auth', pw: PW });
  await a.wait('flush');
  a.send({ t: 'save', save: save(I.DIAMOND, 11), q: 1 });
  const w2 = await a2.wait('welcome');
  assert.deepEqual(invOf(w2.you), { id: I.DIAMOND, count: 11 });
  assert.equal(a.last('error')!.code, 'replaced');
  assert.deepEqual(core.online().map((c) => c.name).sort(), ['Alice', 'Bob'], 'no "Alice2"');
  assert(!/Alice left/.test(b.chat()), 'no leave and join noise');
  // the old page wakes up and tries to come back by itself: it must not steal the character
  const ghost = new Peer(core, 'Alice');
  ghost.hello({ tok: first.tok, sid: first.sid });
  assert.equal((await ghost.wait('error')).code, 'replaced');

  // a dropped line: the session waits, others see the player go, chests stay locked
  a2.pose(0, 0);
  a2.send({ t: 'cells', cells: [cell(1, 70, 0, B.CHEST, { be: { type: 'chest', slots: [{ id: I.DIAMOND, count: 5 }] } })], q: 2 });
  a2.send({ t: 'container', op: 'open', d: 'overworld', k: '1,70,0', req: 1 });
  assert(a2.last('container')!.ok);
  const id = a2.c.id, seen = core.data.cells.size;
  b.clear(); a2.drop(); clock += 2000; core.message(b.c, 'ping'); core.tick(1);
  assert(!b.last('leave'), 'a hiccup goes unnoticed');
  clock += 3000; core.tick(1);
  assert.equal(b.last('leave')!.id, id);
  assert(!/left the game/.test(b.chat()));
  b.pose(1, 0);
  b.send({ t: 'container', op: 'open', d: 'overworld', k: '1,70,0', req: 1 });
  assert.equal(b.last('container')!.ok, false, 'still in use while they may be back');
  b.send({ t: 'cells', cells: [cell(3, 70, 3, B.STONE)], q: 1 });
  clock += 2000;
  const a3 = new Peer(core, 'Alice', '9.9.9.9');
  a3.hello({ tok: w2.tok, sid: w2.sid, since: 1 });
  const w3 = a3.last('welcome')!;
  assert(w3.resumed && w3.id === id && w3.q === 2, 'the same session, no password, and it says what had arrived');
  const missed = a3.all('cells').flatMap((m) => m.cells);
  assert.deepEqual(missed.map((c) => c.k), ['3,70,3'], 'only what changed meanwhile');
  assert(a3.last('synced') && core.data.cells.size === seen + 1);
  assert.equal(b.last('join')!.id, id);
  // the commit that was lost on the way is sent again and counts once
  const emptied = cell(1, 70, 0, B.CHEST, { be: { type: 'chest', slots: [] } });
  const again = { t: 'containerCommit', cell: emptied, save: save(I.DIAMOND, 16), q: 3, b: 0 };
  a3.send(again); a3.send(again);
  assert.deepEqual(core.data.cells.get('overworld|1,70,0'), emptied);
  assert.deepEqual(invOf(core.data.players.get('Alice')), { id: I.DIAMOND, count: 16 });
  // stored → acknowledged
  core.stored();
  assert.equal(a3.last('ack')!.q, 3);

  // gone for longer than the session waits
  a3.drop(); clock += RESUME_MS + 1000; core.message(b.c, 'ping'); core.tick(1);
  assert.match(b.chat(), /Alice left the game/);
  // nobody else played the character: the page carries on with what it has
  const a4 = new Peer(core, 'Alice');
  a4.hello({ tok: w2.tok, sid: w2.sid });
  const w4 = await a4.wait('welcome');
  assert(!w4.resumed && w4.same === true);
  // container edits made meanwhile: fine while the chest is as it was ...
  const full = cell(1, 70, 0, B.CHEST, { be: { type: 'chest', slots: [{ id: I.DIAMOND, count: 2 }] } });
  a4.send({ t: 'containerCommit', cell: full, save: save(I.DIAMOND, 14), q: 9, b: cellHash(emptied) });
  assert.deepEqual(core.data.cells.get('overworld|1,70,0'), full);
  // ... but not when someone changed it: the chest and the player's things are put back
  a4.send({ t: 'containerCommit', cell: emptied, save: save(I.DIAMOND, 99), q: 10, b: cellHash(emptied) });
  assert.deepEqual(invOf(a4.last('restore')!.save), { id: I.DIAMOND, count: 14 });
  assert.deepEqual(core.data.cells.get('overworld|1,70,0'), full);

  // a connection that went silent is noticed; pings keep one alive
  b.clear();
  for (let t = 0; t < DEAD_MS + 5000; t += 10_000) { clock += 10_000; core.message(a4.c, 'ping'); core.tick(1); }
  assert(a4.sock.open && !b.sock.open, 'Bob never answered');
}

// --- moderation -----------------------------------------------------------------------------------------
{
  const core = makeCore();
  const boss = await join(core, 'Boss', PW, '1.1.1.1'), eve = await join(core, 'Eve', PW, '6.6.6.6'), kim = await join(core, 'Kim', PW, '6.6.6.6');
  core.setAdmin(boss.c, true);
  for (const p of [boss, eve, kim]) p.pose(0, 0);
  eve.say('/ban Boss'); assert.match(eve.chat(), /admin command/);
  boss.say('/mute eve 5');
  kim.clear(); eve.say('spam');
  assert.equal(kim.chat(), ''); assert.match(eve.chat(), /muted for 5 more/);
  eve.say('/msg Kim hi'); assert.equal(kim.chat(), '', 'no whispering either');
  boss.say('/unmute Eve'); eve.say('sorry'); assert.match(kim.chat(), /sorry/);
  // chat flood
  kim.clear();
  for (let i = 0; i < 30; i++) eve.send({ t: 'chat', text: `x${i}` });
  assert(kim.all('chat').length <= 7, `${kim.all('chat').length} of 30 got through`);
  boss.say('/kick Eve being loud');
  assert.equal(eve.last('error')!.code, 'kicked');
  const e2 = new Peer(core, 'Eve', '6.6.6.6'); e2.hello();
  assert.match((await e2.wait('error')).msg, /come back in \d+ seconds/);
  clock += 61_000;
  const e3 = await join(core, 'Eve', PW, '6.6.6.6');
  boss.say('/ban eve griefing');
  assert.match(e3.last('error')!.msg, /banned by Boss: griefing/);
  const e4 = new Peer(core, 'EVE', '7.7.7.7'); e4.hello();
  assert.equal((await e4.wait('error')).code, 'banned');
  const e5 = new Peer(core, 'Evil', '6.6.6.6'); e5.hello();
  assert.match((await e5.wait('error')).msg, /New characters/, 'no new name from the same address');
  assert(kim.sock.open, 'a friend at the same address keeps playing');
  boss.say('/unban Eve'); await join(core, 'Eve', PW, '6.6.6.6');
  boss.say('/gamemode creative Kim');
  kim.send({ t: 'save', save: save(1, 1) });
  assert.equal(core.data.players.get('Kim')!.gameMode, 'creative', 'the server decides the mode');
}

// --- travel --------------------------------------------------------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Ann'), b = await join(core, 'Ben'), c = await join(core, 'Cat');
  a.pose(0, 0); b.pose(100, 0); c.pose(50, 50);
  a.say('/tp Ben'); assert.match(a.chat(), /Ask with \/tpa/);
  a.say('/tpa Ben');
  const ask = b.last('ask')!;
  assert.match(ask.text, /Ann wants/); assert.equal(ask.yes, '/tpaccept Ann');
  c.say('/tpaccept Ann'); assert.match(c.chat(), /has not asked/);
  a.clear(); b.say('/tpaccept');
  const go = a.last('cmd')!.a;
  assert(go.do === 'teleport' && Math.round(go.x) === 100);
  a.pose(100, 0); a.clear(); a.say('/back');
  const back = a.last('cmd')!.a;
  assert(back.do === 'teleport' && Math.round(back.x) === 0, '/back after a teleport');
  a.pose(0, 0);
  a.pose(3, 3, { dead: true }); a.pose(20, 20); a.clear(); a.say('/back');
  assert.equal(Math.round((a.last('cmd')!.a as { x: number }).x), 0, '/back to where you died');
  a.say('/tpa Ben'); b.say('/tpdeny'); assert.match(a.chat(), /Ben said no/);
  a.say('/tpa Ben'); clock += 61_000; b.clear(); b.say('/tpaccept'); assert.match(b.chat(), /Nobody is asking/);
  c.say('/setwarp shop'); assert.match(c.chat(), /admin/);
  core.setAdmin(c.c, true); c.pose(50, 50); c.say('/setwarp shop');
  assert.deepEqual(a.last('info')!.warps, ['shop']);
  a.clear(); a.say('/warp SHOP'); assert.equal(Math.round((a.last('cmd')!.a as { x: number }).x), 50);
  a.say('/msg Ben hey'); b.clear(); b.say('/r yo');
  assert(a.all('chat').some((m) => m.from === 'Ben → you' && m.text === 'yo'));
  // jumping across the world without a teleport is undone
  clock += 60_000; b.pose(100, 0); b.clear(); clock += 1000; b.pose(5000, 0);
  assert(b.last('cmd')?.a.do === 'teleport' && Math.round(b.c.pose!.x) === 100);
  clock += 2000; b.pose(130, 0); assert.equal(Math.round(b.c.pose!.x), 130);
}

// --- land --------------------------------------------------------------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Ann'), b = await join(core, 'Ben'), boss = await join(core, 'Boss');
  a.pose(200, 200); b.pose(205, 200); boss.pose(200, 210);
  core.data.seedSpawn = { x: 0, y: 70, z: 0, dim: 'overworld' };
  a.say('/claim 8');
  assert.equal(b.last('info')!.claims!.length, 1);
  b.say('/claim'); assert.match(b.chat(), /Too close to Ann/);
  b.clear();
  b.send({ t: 'cells', cells: [cell(205, 70, 200, B.TNT)] });
  assert(!core.data.cells.has('overworld|205,70,200') && b.last('revert')!.ks[0] === '205,70,200', 'refused, and told to put the land back');
  a.send({ t: 'cells', cells: [cell(204, 70, 200, B.DOOR_LOWER, { door: { facing: 0, open: false, hingeRight: false } }), cell(203, 70, 200, B.CHEST), cell(202, 70, 200, B.FIRE)] });
  b.send({ t: 'cells', cells: [cell(204, 70, 200, B.DOOR_LOWER, { door: { facing: 0, open: true, hingeRight: false } }), cell(202, 70, 200, B.AIR)] });
  assert.equal(core.data.cells.get('overworld|204,70,200')!.door!.open, true, 'visitors open doors');
  assert.equal(core.data.cells.get('overworld|202,70,200')!.id, B.AIR, 'and a flame may go out');
  b.send({ t: 'cells', cells: [cell(204, 70, 200, B.AIR)] });
  assert.equal(b.last('cells')!.cells[0].id, B.DOOR_LOWER);
  b.send({ t: 'container', op: 'open', d: 'overworld', k: '203,70,200', req: 1 });
  assert.deepEqual([b.last('container')!.ok, b.last('container')!.why, b.last('container')!.owner], [false, 'land', 'Ann']);
  a.say('/trust ben');
  b.send({ t: 'container', op: 'open', d: 'overworld', k: '203,70,200', req: 2 });
  assert(b.last('container')!.ok);
  b.send({ t: 'cells', cells: [cell(205, 70, 200, B.STONE)] });
  assert.equal(core.data.cells.get('overworld|205,70,200')!.id, B.STONE, 'trusted friends build');
  a.say('/untrust Ben'); b.clear(); b.send({ t: 'cells', cells: [cell(205, 70, 200, B.AIR)] });
  assert.equal(b.last('cells')!.cells[0].id, B.STONE);
  // limits
  clock += 60_000; core.message(a.c, 'ping');
  for (const x of [300, 400, 500]) { a.c.jumpUntil = clock + 1000; a.pose(x, 0); a.say('/claim 5'); }
  assert.equal(core.data.claims.length, 3); assert.match(a.chat(), /the most anyone can have/);
  b.c.jumpUntil = clock + 1000; b.pose(5, 5); b.clear(); b.say('/claim'); assert.match(b.chat(), /world spawn/);
  b.c.jumpUntil = clock + 1000; b.pose(300, 0); b.say('/unclaim'); assert.match(b.chat(), /Ann's land/);
  core.setAdmin(boss.c, true); boss.pose(300, 0); boss.say('/unclaim'); assert.equal(core.data.claims.length, 2);
}

// --- edits: distance and rate ---------------------------------------------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Ann');
  clock += 30_000; core.message(a.c, 'ping'); a.pose(0, 0);
  a.send({ t: 'cells', cells: [cell(2000, 70, 0, B.STONE)] });
  assert(!core.data.cells.size, 'nobody edits two kilometres away');
  const many = Array.from({ length: 8000 }, (_, i) => cell(60 + (i % 100), 60 + Math.floor(i / 10000), Math.floor(i / 100), B.AIR));
  a.send({ t: 'cells', cells: many });
  assert(core.data.cells.size >= 5900 && core.data.cells.size < 6400, `a chain of TNT is fine, endless far edits are not (${core.data.cells.size})`);
  a.send({ t: 'container', op: 'open', d: 'overworld', k: '60,60,0', req: 1 });
  assert.equal(a.last('container')!.why, 'far');
}

// --- who hears about which entity; boats stay ----------------------------------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Ann'), b = await join(core, 'Ben');
  a.pose(0, 0); b.pose(20, 0);
  const ent = (n: string, k: string, x: number, more: object = {}): EntState => ({ n, k, d: 'overworld', x, y: 70, z: 0, yw: 0, ...more });
  const beat = (): void => { clock += 100; core.message(a.c, 'ping'); core.message(b.c, 'ping'); a.send({ t: 'mv', m: [] }); };
  a.send({ t: 'ents', list: [ent('1.1', 'cow', 5, { hp: 10 }), ent('1.2', 'cod', 0, { hp: 3 }), ent('1.3', 'cow', -90), ent('1.4', 'boat', 2, { hp: 6, f: 32 })] });
  beat();
  const seen = (p: Peer): string[] => p.all('s').flatMap((m) => m.e ?? []).map((e) => e.n);
  assert.deepEqual(seen(b).sort(), ['1.1', '1.2', '1.4'], 'the far cow is not Ben\'s business');
  assert.equal(a.all('s').flatMap((m) => m.e ?? []).length, 0, 'nor are your own');
  // moves: short, and fewer for the fish
  b.clear();
  for (let i = 0; i < 20; i++) { const m: (string | number)[] = []; pushMove(m, '1.1', 5 + i / 10, 70, 0, 0); pushMove(m, '1.2', i / 10, 70, 0, 0); clock += 100; a.send({ t: 'mv', m }); }
  const n = (id: string): number => b.all('s').flatMap((m) => m.m ?? []).filter((x) => x === id).length;
  assert(n('1.1') >= 18 && n('1.2') <= 8 && n('1.2') >= 5, `cow ${n('1.1')}, fish ${n('1.2')} of 20`);
  // Ben walks off: told once that they are gone
  b.clear(); clock += 5000; b.c.jumpUntil = clock + 10_000; b.pose(300, 0); beat(); clock += 600; beat();
  assert.deepEqual(b.all('s').flatMap((m) => m.o ?? []).sort(), ['1.1', '1.2', '1.4']);
  // and back
  b.clear(); b.pose(20, 0); clock += 600; beat();
  assert(seen(b).includes('1.1'));
  // Ben takes the cow over; Ann may not move it any more
  b.send({ t: 'take', id: '1.1' });
  assert.equal(a.last('owner')!.owner, b.c.id);
  const m: (string | number)[] = []; pushMove(m, '1.1', 99, 70, 0, 0); a.send({ t: 'mv', m });
  assert(core.ents.get('1.1')!.s.x < 50);
  b.send({ t: 'take', id: '1.4' });
  assert.equal(core.ents.get('1.4')!.owner, a.c.id, 'not out from under the rider');
  // drops: once
  a.send({ t: 'ents', list: [ent('1.9', 'drop', 1, { i: I.DIAMOND, c: 2 })] }); beat();
  b.c.jumpUntil = clock + 1000; b.pose(2, 0);
  b.clear(); b.send({ t: 'pick', id: '1.9' }); a.send({ t: 'pick', id: '1.9' });
  assert(b.last('picked')!.s.c === 2 && !a.last('picked'));
  // everyone leaves: the boat stays, and is there for whoever comes next (after a restart too)
  a.send({ t: 'bye' }); b.send({ t: 'bye' });
  assert.deepEqual([...core.data.vehicles.keys()], ['1.4']);
  assert(core.dirtyVehicles.has('1.4') && !core.ents.has('1.1'));
  const next = makeCore({ ...core.data, vehicles: new Map(core.data.vehicles) });
  const c = await join(next, 'Cat'); c.pose(10, 0); next.tick(2);
  assert.equal(c.last('owner')!.owner, c.c.id); assert.equal(c.last('owner')!.s.k, 'boat');
  // someone who still has it after a restart carries on with it from where it is
  next.ents.get('1.4')!.owner = 0;
  c.send({ t: 'ents', list: [ent('1.4', 'boat', 12, { hp: 6 })] });
  assert.deepEqual([next.ents.get('1.4')!.owner, next.data.vehicles.get('1.4')!.x], [c.c.id, 12]);
  c.send({ t: 'egone', ids: ['1.4'], why: 'despawn' });
  assert(!next.data.vehicles.size && next.dirtyVehicles.has('1.4'), 'broken up for good');
  // parked again when its keeper walks away
  c.send({ t: 'ents', list: [ent('8.1', 'boat', 10)] }); c.c.jumpUntil = clock + 9000; c.pose(400, 0); next.tick(2);
  assert.equal(next.ents.get('8.1')!.owner, 0);
}
console.log('net core tests passed');
process.exit(0);
