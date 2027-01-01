// One multiplayer world without a network: taking over a session, resuming,
// bans, kicks, mutes, teleport requests, warps, claims, rate limits,
// validation, what is stored, who hears about which entity, and the shared
// command table. (Accounts and the list of worlds: worlds-test.ts.)

import assert from 'node:assert/strict';
import { RESUME_MS, DEAD_MS, WorldCore, newWorld, type Conn, type CoreOptions, type Host, type Socket, type Who, type WorldData } from '../../server/core';
import { assemble, metaOf } from '../../server/storage';
import { Bucket, PasswordGuard, cleanIp } from '../../server/limits';
import { cleanEnt, cleanHit, cleanSave, validCell } from '../../server/validate';
import { B, I } from '../../src/engine/Blocks';
import { GEN_VERSION } from '../../src/engine/WorldGenerator';
import { CY } from '../../src/engine/Chunk';
import { COMMANDS, CATEGORIES, suggest, usageOf, visibleCommands } from '../../src/net/commands';
import { NEW_WORLD_GENV, PROTOCOL, nameProblem, type CellState, type EntState, type PlayerSave, type Pose, type ServerMsg } from '../../src/net/protocol';
import { findItem, readItem } from '../../src/net/items';
import { english, msg, setLang } from '../../src/i18n';
import { cellHash, packPose, pushMove, unpackPose } from '../../src/net/pack';

let clock = 1_000_000;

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
  constructor(readonly core: WorldCore, readonly name: string, ip = '1.1.1.1', who: Partial<Who> = {}) { this.c = core.connect(this.sock, { name, ...who }, ip); }
  send(...m: object[]): void { this.core.message(this.c, JSON.stringify(m.length === 1 ? m[0] : m)); }
  last<T extends ServerMsg['t']>(t: T): Msg<T> | undefined { return this.sock.got.filter((m) => m.t === t).pop() as Msg<T> | undefined; }
  all<T extends ServerMsg['t']>(t: T): Msg<T>[] { return this.sock.got.filter((m) => m.t === t) as Msg<T>[]; }
  /** all that shows in the chat, in English */
  chat(): string { return this.sock.got.flatMap((x) => (x.t === 'say' ? [english(x.m)] : x.t === 'chat' || x.t === 'whisper' ? [x.text] : [])).join('\n'); }
  clear(): void { this.sock.got = []; }
  async wait<T extends ServerMsg['t']>(t: T): Promise<Msg<T>> {
    for (let i = 0; i < 1500; i++) { const m = this.last(t); if (m) return m; await new Promise((r) => setTimeout(r, 2)); }
    throw new Error(`${this.name} never got ${t}: ${JSON.stringify(this.sock.got).slice(0, 400)}`);
  }
  hello(extra: object = {}): void { this.send({ t: 'hello', v: PROTOCOL, ...extra }); }
  pose(x: number, z: number, more: Partial<Pose> = {}): void { this.send({ t: 'p', p: packPose(at(x, z, more)) }); }
  say(text: string): void { clock += 1500; this.send({ t: 'chat', text }); }
  drop(): void { this.sock.open = false; this.core.disconnect(this.c); }
}
const at = (x: number, z: number, more: Partial<Pose> = {}): Pose => ({
  x, y: 70, z, yaw: 0, pitch: 0, dim: 'overworld', view: 8, sneak: false, held: 0, swing: 0, dead: false, riding: false, sleeping: false, mode: 'survival', ...more,
});
const calls: string[] = [];
const host: Host = {
  presence: (names) => { calls.push(`here ${names.join(',')}`); },
  passwd: async (name, old) => (old === 'right' ? { ok: true, msg: 'done', tok: 'new-token' } : { ok: false, msg: 'wrong' }),
  resetPassword: async (name) => (name === 'Nobody' ? null : 'kite-1234-moss-567'),
  admin: async (_n, pw) => (pw === 'boss-pass' ? { ok: true, msg: 'admin' } : { ok: false, msg: 'Wrong password.' }),
  adminOff: async (name) => { calls.push(`off ${name}`); },
  bar: async (name, by, reason, on) => { calls.push(`bar ${name} ${by} ${reason} ${on}`); return 'barred'; },
};
const makeCore = (data: WorldData = newWorld(7, 'survival'), more: Partial<CoreOptions> = {}): WorldCore =>
  new WorldCore(data, { id: 'w1', world: 't', maxPlayers: 8, host, now: () => clock, ...more });
async function join(core: WorldCore, name: string, ip?: string, who?: Partial<Who>): Promise<Peer> {
  const p = new Peer(core, name, ip, who);
  p.hello();
  await p.wait('welcome');
  return p;
}
const save = (id: number, count: number, more: object = {}): PlayerSave => ({
  gameMode: 'survival', player: { x: 1, y: 70, z: 1, health: 20 }, inventory: { slots: [{ id, count }], selected: 0 }, dimension: 'overworld', ...more,
});
const cell = (x: number, y: number, z: number, id: number, more: object = {}): CellState => ({ d: 'overworld', k: `${x},${y},${z}`, id, ...more });
const invOf = (s: PlayerSave | null | undefined): unknown => (s?.inventory as { slots: unknown[] }).slots[0];

// --- the table ---------------------------------------------------------------------------
// (version 3 is the rifts' ground, which shared worlds do without until rifts work there)
assert(NEW_WORLD_GENV <= GEN_VERSION, 'new servers must create worlds with a generator the client has');
assert.equal(CY, 160, 'validate.ts assumes this world height');

// a death cause travels as a text with values, so everyone reads it in their own language
const why = { t: 'Slain by {who}', v: { who: { t: 'a {mob}', v: { mob: { t: 'Zombie' } } } } };
assert.deepEqual(cleanHit({ dmg: 3, cause: why })!.cause, why);
assert.equal(cleanHit({ dmg: 3, cause: 'Blown up by TNT' })!.cause, 'Blown up by TNT');
assert.equal(cleanHit({ dmg: 3, cause: { t: 5 } })!.cause, '');
assert.equal(cleanHit({ dmg: 3, cause: { t: 'x'.repeat(200) } })!.cause, '');
assert.deepEqual(cleanHit({ dmg: 3, cause: { t: 'a', v: { ok: 1, __proto: 2, l: [1] } } })!.cause, { t: 'a', v: { ok: 1, l: '' } });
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
assert.equal(english(usageOf(COMMANDS.find((c) => c.name === 'give')!, true)), '/give <item> [count]');
assert.deepEqual(suggest('/give Alex 钻', { ...sd, label: (i) => (i.startsWith('diamond') ? `钻石${i.slice(7)}` : i) })!.list.map((x) => [x.text, english(x.note)]), [['diamond', '钻石'], ['diamond_pickaxe', '钻石_pickaxe']], 'items are found by their name in the player\'s language');
assert.equal(findItem('Iron Sword')?.name, 'iron_sword'); assert.equal(findItem('minecraft:iron-sword')?.name, 'iron_sword');
assert.equal(findItem('铁剑', (l) => (l === 'Iron Sword' ? '铁剑' : l))?.name, 'iron_sword'); assert.equal(findItem('铁剑'), null);
assert.deepEqual([readItem(['Iron', 'Sword', '3']), readItem(['7']), readItem([])], [{ item: 'Iron Sword', count: '3' }, { item: '7', count: undefined }, { item: '', count: undefined }]);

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

// --- the door ---------------------------------------------------------------------------------
{
  const core = makeCore(undefined, { maxPlayers: 2, awayMs: 10 * 60_000 });
  const a = new Peer(core, 'Alice');
  a.hello();
  const w = await a.wait('welcome');
  assert(w.sid && w.wid === 'w1' && w.genV === NEW_WORLD_GENV && w.you === null && !w.admin && !w.boss);
  assert.equal(calls.pop(), 'here Alice', 'the directory hears who is in here');
  const old = new Peer(core, 'Zed'); old.send({ t: 'hello', v: 5, name: 'Zed' });
  assert(old.last('error')!.code === 'version' && /Reload/.test(old.last('error')!.msg as string) && !old.sock.open);
  const b = await join(core, 'Bob');
  const c = new Peer(core, 'Cat'); c.hello();
  assert.equal((await c.wait('error')).code, 'full');
  const o = await join(core, 'Olga', '3.3.3.3', { owner: true });
  assert(o.last('welcome')!.admin && !o.last('welcome')!.boss, 'its creator always gets in, and moderates');
  // settings change while people play
  core.settings({ name: 'New name', mode: 'creative', max: 5 });
  assert.equal(b.last('info')!.world, 'New name'); assert.match(b.chat(), /now called New name/);
  await join(core, 'Cat'); assert.equal(core.data.mode, 'creative');
  // doing nothing for too long
  a.pose(0, 0); b.pose(0, 0); o.pose(0, 0);
  for (let i = 0; i < 25; i++) { clock += 30_000; a.pose(0, 0); b.pose(i / 10, 0); o.pose(0, 0); o.send({ t: 'chat', text: `hi${i}` }); core.tick(1); }
  assert.equal(a.last('error')!.code, 'away', 'standing still is not playing');
  assert(b.sock.open && o.sock.open, 'walking and talking are');
  assert.match(english(a.last('error')!.msg), /10 minutes/);
  // the world goes
  core.closeAll('gone', 'New name was deleted by Olga.');
  assert(b.last('error')!.code === 'gone' && !b.sock.open && !core.online().length);
  assert.equal(calls.pop(), 'here ');
}

// --- what belongs to the account goes to the directory; who may moderate whom ------------------------
{
  const core = makeCore();
  const olga = await join(core, 'Olga', '3.3.3.3', { owner: true }), al = await join(core, 'Al'), boss = await join(core, 'Boss', '2.2.2.2');
  al.send({ t: 'passwd', old: 'nope', pw: 'newer-pass' });
  assert.equal((await al.wait('pwres')).ok, false);
  al.clear(); clock += 6000; al.send({ t: 'passwd', old: 'right', pw: 'newer-pass' });
  assert.equal((await al.wait('tok')).tok, 'new-token');
  al.say('/password hunter3 hunter4'); assert.match(al.chat(), /private box/); assert(!al.chat().includes('hunter'));
  boss.say('/resetpw Al'); assert.match(boss.chat(), /admin command/);
  olga.say('/resetpw Al'); assert.match(olga.chat(), /admin command/, 'running one world is not running the server');
  boss.send({ t: 'admin', pw: 'nope' }); assert.equal((await boss.wait('pwres')).ok, false);
  boss.clear(); clock += 6000; boss.send({ t: 'admin', pw: 'boss-pass' });
  assert.equal((await boss.wait('pwres')).ok, true);
  assert(boss.last('info')!.admin && boss.last('info')!.boss);
  boss.clear(); boss.say('/resetpw Al'); await new Promise((r) => setTimeout(r, 5));
  assert.match(boss.chat(), /kite-1234/); assert(!al.chat().includes('kite') && !olga.chat().includes('kite'), 'only the admin sees it');
  boss.say('/serverban Al being loud'); await new Promise((r) => setTimeout(r, 5));
  assert.equal(calls.pop(), 'bar Al Boss being loud true');
  olga.say('/op Al');
  assert(al.last('info')!.admin && !al.last('info')!.boss);
  for (const cmd of ['/kick Olga', '/ban Olga', '/mute Olga', '/deop Olga', '/kick Boss']) al.say(cmd);
  assert(olga.sock.open && boss.sock.open && olga.c.admin && !core.data.bans.size && !core.data.mutes.size, 'nobody throws the creator or an admin out');
  olga.say('/kick Boss'); assert(boss.sock.open);
  al.say('/time set noon'); assert.equal(core.data.dayTime, 0.25);
  boss.say('/kick Olga'); assert.equal(olga.last('error')!.code, 'kicked');
  boss.say('/logout'); assert(!boss.c.admin); assert(calls.includes('off Boss'));
  assert.deepEqual([visibleCommands({ single: false, admin: true }).some((c) => c.name === 'serverban'), visibleCommands({ single: false, admin: true, boss: true }).some((c) => c.name === 'serverban')], [false, true]);
  // what is written down comes back the same
  al.pose(0, 0); al.say('/sethome');
  const back = assemble(JSON.parse(JSON.stringify(metaOf(core.data))), { cells: core.data.cells, players: core.data.players, people: core.data.people, vehicles: core.data.vehicles });
  assert.deepEqual(back, core.data);
}

// --- a world with no room for more changed blocks --------------------------------------------------------
{
  const core = makeCore(undefined, { maxCells: 3 });
  const a = await join(core, 'Ann'); a.pose(0, 0);
  a.send({ t: 'cells', cells: [cell(1, 70, 1, B.STONE), cell(1, 70, 2, B.STONE), cell(1, 70, 3, B.STONE), cell(1, 70, 4, B.STONE)] });
  assert(core.data.cells.size === 3 && a.last('revert')!.ks[0] === '1,70,4'); assert.match(a.chat(), /world is full/);
  a.send({ t: 'cells', cells: [cell(1, 70, 1, B.DIRT)] });
  assert.equal(core.data.cells.get('overworld|1,70,1')!.id, B.DIRT, 'what was changed before still can be');
}

// --- one character, two devices; dropped connections -------------------------------------------------
{
  const core = makeCore();
  const a = await join(core, 'Alice'), b = await join(core, 'Bob', '2.2.2.2');
  a.pose(0, 0); b.pose(5, 0);
  const first = a.last('welcome')!;
  // a second device: the first hands in its things, then is told
  const a2 = new Peer(core, 'Alice');
  a2.hello();
  await a.wait('flush');
  a.send({ t: 'save', save: save(I.DIAMOND, 11), q: 1 });
  const w2 = await a2.wait('welcome');
  assert.deepEqual(invOf(w2.you), { id: I.DIAMOND, count: 11 });
  assert.equal(a.last('error')!.code, 'replaced');
  assert.deepEqual(core.online().map((c) => c.name).sort(), ['Alice', 'Bob'], 'no "Alice2"');
  assert(!/Alice left/.test(b.chat()), 'no leave and join noise');
  // the old page wakes up and tries to come back by itself: it must not steal the character
  const ghost = new Peer(core, 'Alice');
  ghost.hello({ sid: first.sid });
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
  a3.hello({ sid: w2.sid, since: 1 });
  const w3 = a3.last('welcome')!;
  assert(w3.resumed && w3.id === id && w3.q === 2, 'the same session, and it says what had arrived');
  const missed = a3.all('cells').flatMap((m) => m.cells);
  assert.deepEqual(missed.map((c) => c.k), ['3,70,3'], 'only what changed meanwhile');
  assert(a3.last('synced') && core.data.cells.size === seen + 1);
  assert.equal(b.last('join')!.id, id);
  const thief = new Peer(core, 'Eve', '9.9.9.9'); thief.hello({ sid: w2.sid }); await thief.wait('welcome');
  assert(!thief.last('welcome')!.resumed && a3.sock.open, 'a session only goes on for its own player');
  thief.send({ t: 'bye' });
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
  a4.hello({ sid: w2.sid });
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
  const boss = await join(core, 'Boss', '1.1.1.1'), eve = await join(core, 'Eve', '6.6.6.6'), kim = await join(core, 'Kim', '6.6.6.6');
  core.setAdmin(boss.c, true);
  for (const p of [boss, eve, kim]) p.pose(0, 0);
  eve.say('/ban Boss'); assert.match(eve.chat(), /admin command/);
  boss.say('/mute eve 5');
  kim.clear(); eve.say('spam');
  assert.equal(kim.chat(), ''); assert.match(eve.chat(), /muted for another 5 minutes/);
  eve.say('/msg Kim hi'); assert.equal(kim.chat(), '', 'no whispering either');
  boss.say('/unmute Eve'); eve.say('sorry'); assert.match(kim.chat(), /sorry/);
  // chat flood
  kim.clear();
  for (let i = 0; i < 30; i++) eve.send({ t: 'chat', text: `x${i}` });
  assert(kim.all('chat').length <= 7, `${kim.all('chat').length} of 30 got through`);
  boss.say('/kick Eve being loud');
  assert.equal(eve.last('error')!.code, 'kicked');
  const e2 = new Peer(core, 'Eve', '6.6.6.6'); e2.hello();
  assert.match(english((await e2.wait('error')).msg), /come back in \d+ seconds/);
  clock += 61_000;
  const e3 = await join(core, 'Eve', '6.6.6.6');
  boss.say('/ban eve griefing');
  assert.match(english(e3.last('error')!.msg), /banned from this world by Boss: griefing/);
  const e4 = new Peer(core, 'EVE', '7.7.7.7'); e4.hello();
  assert.equal((await e4.wait('error')).code, 'banned');
  const e5 = new Peer(core, 'Evil', '6.6.6.6'); e5.hello();
  assert.match(english((await e5.wait('error')).msg), /New players/, 'no new name from the same address');
  assert(kim.sock.open, 'a friend at the same address keeps playing');
  boss.say('/unban Eve'); await join(core, 'Eve', '6.6.6.6');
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
  assert.match(english(ask.text), /Ann wants/); assert.equal(ask.yes, '/tpaccept Ann');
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
  assert(a.all('whisper').some((x) => x.name === 'Ben' && !x.mine && x.text === 'yo') && b.all('whisper').some((x) => x.name === 'Ann' && x.mine));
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

// --- every player reads the server in their own language; what players type stays as typed --------------------
{
  (globalThis as { document?: unknown }).document = { documentElement: {}, querySelectorAll: () => [] };
  const core = makeCore();
  /** the lines of the game itself, as a Chinese player reads them */
  const zh = (p: Peer): string[] => p.all('say').map((x) => msg(x.m));
  // names that are words of the game, a chat line and a reason that look like templates
  const boss = await join(core, 'Nether', '1.1.1.1', { boss: true }), eve = await join(core, 'online'), kim = await join(core, 'Kim');
  for (const [i, x] of [boss, eve, kim].entries()) x.pose(i, 0);
  await setLang('zh', false);
  assert.deepEqual(zh(boss), ['Nether 加入了游戏', 'online 加入了游戏', 'Kim 加入了游戏'], 'a name is never translated');
  for (const x of [boss, eve, kim]) x.clear();
  const odd = ['Seed: {seed}', 'Welcome home.', '{name} joined the game', '{n}'];
  for (const text of odd) eve.say(text);
  assert.deepEqual(kim.all('chat'), odd.map((text) => ({ t: 'chat', from: 'online', text })), 'typed lines arrive as typed, under their name');
  assert.equal(kim.all('say').length, 0);
  // no way to send a line of the game, or a text for others to translate
  eve.send({ t: 'say', m: 'You were banned from this server.' }, { t: 'chat', from: null, text: 'x' }, { t: 'chat', text: { t: 'Welcome home.' } }, { t: 'chat', text: { toString: 1, valueOf: 1 } },
    { t: 'whisper', name: 'Kim', text: 'x' }, { t: 'take', id: { toString: 1, valueOf: 1 } }, { t: 'pick', id: ['1.1'] }, { t: 'ask', id: '1', text: 'x', yes: '/x', no: '/x', secs: 9 });
  assert.deepEqual(kim.sock.got.filter((x) => x.t !== 's').slice(odd.length), [{ t: 'chat', from: 'online', text: 'x' }]);
  for (const x of [boss, eve, kim]) x.clear();
  eve.say('/msg Kim Welcome home. {n}');
  assert.deepEqual([kim.last('whisper'), eve.last('whisper')], [{ t: 'whisper', name: 'online', text: 'Welcome home. {n}' }, { t: 'whisper', name: 'Kim', text: 'Welcome home. {n}', mine: true }]);
  boss.say('/say Welcome home. {name}'); assert.equal(zh(kim).pop(), '[Nether] Welcome home. {name}');
  boss.say('/time set noon'); assert.equal(zh(kim).pop(), 'Nether 把时间设为正午'); assert.match(kim.chat(), /Nether set the time to noon$/);
  boss.say('/weather thunder'); assert.equal(zh(kim).pop(), 'Nether 把天气设为雷雨');
  boss.say('/gamemode creative Kim'); assert.equal(zh(kim).pop(), '你的游戏模式现在是创造。'); assert.match(kim.chat(), /Your game mode is now Creative\.$/);
  boss.say('/mute Kim 5'); assert.equal(zh(kim).pop(), 'Nether 禁言了你5分钟。'); boss.say('/unmute Kim');
  kim.say('/who'); assert.equal(zh(kim).pop(), '在线（3）：Nether*、online、Kim');
  boss.say('/who Kim'); assert.equal(zh(boss).pop(), 'Kim：在线、创造、在主世界的2, 70, 0。');
  boss.say('/give'); assert.equal(zh(boss).pop(), '用法：/give <玩家> <物品> [数量]'); assert.match(boss.chat(), /Usage: \/give <player> <item> \[count\]$/);
  boss.say('/give Kim Iron Sword 2');
  assert.deepEqual(kim.last('cmd')!.a, { do: 'give', item: 'iron_sword', count: 2, by: 'Nether' });
  assert.match(boss.chat(), /Gave 2 × Iron Sword to Kim\.$/);
  kim.clear(); boss.say('/give Kim {n} 2'); assert.equal(zh(boss).pop(), '没有叫“{n}”的物品。'); assert(!kim.last('cmd'));
  eve.say('/warp Welcome'); assert.equal(zh(eve).pop(), '没有叫“Welcome”的传送点。输入 /warps 查看列表。');
  boss.say('/kick online {name} Welcome home.');
  assert.equal(msg(eve.last('error')!.msg), '你被 Nether 踢出了：{name} Welcome home.');
  await setLang('en', false);
  assert.equal(msg(eve.last('error')!.msg), 'You were kicked by Nether: {name} Welcome home.');
}

// --- friends in a rift together ---------------------------------------------------------
{
  const core = makeCore();
  const [a, b, d, e, f] = [await join(core, 'Ada'), await join(core, 'Bo'), await join(core, 'Di'), await join(core, 'Ed'), await join(core, 'Flo')];
  const gate = { t: 'rift', op: 'in', id: 'city', x: 100, z: -40, d: 'overworld' }, who = (p: Peer): string => p.last('rift')!.who.map((x) => x.name + (x.away ? '?' : '')).join();
  a.pose(100, -40); b.pose(101, -40);
  core.relay.put('1.1', a.c.id, { n: '1.1', k: 'cow', d: 'overworld', x: 100, y: 70, z: -40, yw: 0 });
  a.send(gate); a.pose(100, -40, { rift: true });
  assert.deepEqual([a.last('rift')!.lead, who(a)], [a.c.id, 'Ada']);
  assert.equal(core.ents.get('1.1')!.owner, b.c.id, 'the cow outside goes to who is still there');
  b.send({ ...gate, x: 120 }); d.send({ ...gate, x: 400 }); e.send({ ...gate, id: 'ink' });
  assert.deepEqual([who(a), who(b), who(d), who(e)], ['Ada,Bo', 'Ada,Bo', 'Di', 'Ed'], 'the same gate, another place, another rift');
  // what they tell one another goes to the room and nowhere else
  for (const x of [a, b, d, e, f]) x.clear();
  a.send({ t: 'rm', m: ['p', 1, 2] }); b.send({ t: 'rm', m: ['x'], to: a.c.id }); f.send({ t: 'rm', m: ['x'] }); a.send({ t: 'rm', m: 'text' }); a.send({ t: 'rm', m: ['y'.repeat(20_000)] });
  assert.deepEqual(b.all('rm'), [{ t: 'rm', from: a.c.id, m: ['p', 1, 2] }]);
  assert.deepEqual(a.all('rm'), [{ t: 'rm', from: b.c.id, m: ['x'] }]);
  assert.equal(d.all('rm').length + e.all('rm').length + f.all('rm').length, 0);
  // the leader's line drops: the next one leads at once, and goes on leading when they are back
  a.drop(); assert.deepEqual([b.last('rift')!.lead, who(b)], [b.c.id, 'Bo,Ada?']);
  const again = new Peer(core, 'Ada'); again.hello({ sid: a.c.sid });
  assert.deepEqual([b.last('rift')!.lead, who(b), who(again)], [b.c.id, 'Bo,Ada', 'Bo,Ada']);
  // full at four; shut once its boss is beaten, but for whoever was in there
  f.send(gate); e.send(gate); d.send(gate);
  assert.deepEqual([who(f), who(d)], ['Bo,Ada,Flo,Ed', 'Di'], 'a fifth opens a room of their own');
  const n = b.last('rift')!.n;
  again.send({ t: 'rift', op: 'shut' }); f.send({ t: 'rift', op: 'out' }); f.send({ ...gate, only: true });
  assert.equal(f.last('rift')!.n, n, 'only the leader can shut it');
  b.send({ t: 'rift', op: 'shut' }); d.send({ t: 'rift', op: 'out' }); f.send({ t: 'rift', op: 'out' }); f.send({ ...gate, only: true });
  assert.deepEqual([f.last('rift')!.n, f.last('rift')!.who.length], [0, 0], 'nobody to join, and nothing opened');
  b.send({ t: 'rift', op: 'out' }); b.send({ ...gate, back: n }); assert.equal(b.last('rift')!.n, n);
  b.send({ t: 'bye' }); assert(!who(again).includes('Bo'));
}
// --- the homes behind the rifts ----------------------------------------------------------
{
  const disk = new Map<string, string>(); let writes = 0;
  const core = makeCore(newWorld(5, 'survival'), { land: (k: string) => disk.get(k) });
  // (an adapter: everything that changed is written down, homes and players together)
  const write = (): void => { for (const k of core.lands.dirty) disk.set(k, core.lands.text(k)!); writes++; core.stored(); };
  const a = await join(core, 'Ada'); a.pose(0, 0); a.clear();
  const rest = (x: object = {}): string => JSON.stringify({ v: 1, ...x }), blob = 'QUJD';
  const put = (m: object): void => { clock += 4000; a.send({ t: 'land', op: 'put', id: 'city', ...m }); };
  const lands = (): Msg<'land'>[] => a.all('land');
  a.send({ t: 'land', op: 'get', id: 'city' }); assert.deepEqual(lands(), [{ t: 'land', op: 'is', id: 'city', none: true }], 'none yet');
  // a few new chunks can't go onto a home that isn't there
  a.clear(); put({ n: 1, from: 0, set: { '0,0': blob }, rest: rest(), save: save(I.COAL, 1) }); assert.deepEqual(lands(), [{ t: 'land', op: 'no', id: 'city', n: 1, why: 'bad' }]); assert.equal(disk.size, 0);
  // in two parts: nothing counts before the last, and then the bag comes with it
  a.clear(); put({ n: 2, whole: true, set: { '0,0': blob } }); assert.equal(lands().length, 0);
  put({ n: 2, whole: true, set: { '1,0': blob }, rest: rest({ a: 1 }), save: save(I.COAL, 9) });
  assert.equal(lands().length, 0, 'not before it is on the disk'); write();
  assert.deepEqual(lands(), [{ t: 'land', op: 'ok', id: 'city', n: 2 }]); assert.equal(writes, 1);
  assert.deepEqual(JSON.parse(disk.get('Ada|city')!), { rest: rest({ a: 1 }), world: { '0,0': blob, '1,0': blob } });
  assert.deepEqual(invOf(core.data.players.get('Ada')), { id: I.COAL, count: 9 });
  // what is new goes onto it, and what is as the map again goes away
  a.clear(); put({ n: 3, from: 2, set: { '2,0': 'QUJE' }, gone: ['0,0'], rest: rest({ a: 2 }), save: save(I.COAL, 4) }); write();
  assert.deepEqual(JSON.parse(disk.get('Ada|city')!), { rest: rest({ a: 2 }), world: { '1,0': blob, '2,0': 'QUJE' } });
  // one that was cut from a home we never got is refused, bag and all
  a.clear(); put({ n: 9, from: 7, set: {}, rest: rest({ a: 3 }), save: save(I.COAL, 64) });
  assert.deepEqual([lands()[0], invOf(core.data.players.get('Ada'))], [{ t: 'land', op: 'no', id: 'city', n: 9, why: 'bad' }, { id: I.COAL, count: 4 }]);
  // nonsense and too much
  for (const [m, why] of [[{ set: { x: blob } }, 'bad'], [{ set: { '0,0': '<b>' } }, 'bad'], [{ set: [] }, 'bad'], [{ rest: 5 }, 'bad'], [{ rest: '[]' }, 'bad'], [{ set: { '0,0': 'A'.repeat(200_000) } }, 'big'], [{ rest: `{"a":"${'x'.repeat(270_000)}"}` }, 'big']] as const) {
    a.clear(); clock += 60_000; put({ n: 10, whole: true, rest: rest(), save: save(I.COAL, 64), ...m });
    assert.equal((lands()[0] as { why?: string } | undefined)?.why, why, JSON.stringify(m).slice(0, 80));
  }
  assert.deepEqual(invOf(core.data.players.get('Ada')), { id: I.COAL, count: 4 }, 'and the bag stayed as it was');
  // it is handed back in parts, to its owner alone, also by a server that was started again
  a.drop(); clock += RESUME_MS + 1000; write();
  const next = makeCore(newWorld(5, 'survival'), { land: (k: string) => disk.get(k) });
  const b = await join(next, 'Ada'), c = await join(next, 'Bob'); b.clear(); c.clear();
  b.send({ t: 'land', op: 'get', id: 'city' }); c.send({ t: 'land', op: 'get', id: 'city' });
  assert.deepEqual(b.last('land'), { t: 'land', op: 'is', id: 'city', set: { '1,0': blob, '2,0': 'QUJE' }, rest: rest({ a: 2 }) });
  assert.deepEqual(c.last('land'), { t: 'land', op: 'is', id: 'city', none: true });
  // one nobody can read is never written over by a few chunks, and the player is told
  disk.set('Bob|ink', '{"re'); c.clear(); c.send({ t: 'land', op: 'get', id: 'ink' }); assert.equal((c.last('land') as { bad?: boolean }).bad, true);
}

// --- abilities: what the others get to see ------------------------------------------------
{
  const tiny = at(3, 4, { over: true, unseen: true, size: 0.25 });
  assert.deepEqual([unpackPose(packPose(tiny))!.over, unpackPose(packPose(tiny))!.unseen, unpackPose(packPose(tiny))!.size], [true, true, 0.25]);
  assert.equal(packPose(at(3, 4)).length, 10, 'nothing more for everybody else');
  assert.equal(unpackPose([...packPose(at(3, 4)), 9999])!.size, 3); assert.equal(unpackPose([...packPose(at(3, 4)), 'x'])!.size, undefined);
  const core = makeCore(), a = await join(core, 'Ada'), b = await join(core, 'Bob'), far = await join(core, 'Cid');
  a.pose(0, 0); b.pose(20, 0); far.pose(500, 0); for (const x of [a, b, far]) x.clear();
  const fx = { k: 'able', a: 'ink', x: 0, y: 70, z: 0, v: [1, 0.5, 0, 8, 12] };
  a.send({ t: 'fx', fx }); assert.deepEqual(b.all('fx'), [{ t: 'fx', from: a.c.id, fx }]); assert.equal(far.all('fx').length + a.all('fx').length, 0);
  for (const bad of [{ a: 'x<' }, { v: ['1'] }, { v: Array(61).fill(0) }, { v: undefined }, { x: null }]) a.send({ t: 'fx', fx: { ...fx, ...bad } });
  assert.equal(b.all('fx').length, 1, 'nothing else passes');
}

// --- to a gate by the map ----------------------------------------------------------------
{
  const core = makeCore(), a = await join(core, 'Ada');
  const pulled = (): number => a.all('cmd').filter((m) => (m.a as { do: string }).do === 'teleport').length;
  a.pose(0, 0); clock += 31_000; a.pose(1, 0); clock += 200; a.pose(900, 0); assert.equal(pulled(), 1, 'a hop like that is not walked');
  clock += 2000; a.send({ t: 'rift', op: 'trip' }); a.pose(900, 0); assert.equal(pulled(), 1); assert.equal(core.placeOf(a.c)!.x, 900);
  clock += 13_000; a.pose(901, 0); clock += 200; a.send({ t: 'rift', op: 'trip' }); a.pose(0, 0); assert.equal(pulled(), 2, 'not twice in a row');
}
console.log('net core tests passed');
process.exit(0);
