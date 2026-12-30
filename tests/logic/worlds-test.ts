// A server's accounts and its list of worlds without a network: signing in,
// tickets, world passwords, making, changing, deleting and restoring worlds,
// who may do what, every limit, and how changed blocks are packed for storage.

import assert from 'node:assert/strict';
import { english, type Text } from '../../src/i18n/msg';
import { Directory, type DirStore, type DirectoryOptions, type WorldRow } from '../../server/directory';
import type { Account } from '../../server/accounts';
import { boxOf, packBox, unpackBox } from '../../server/storage';
import { PROTOCOL, cleanWorldName, worldNameProblem, type CellState, type Me, type WorldList, type WorldsChanged } from '../../src/net/protocol';
import { B } from '../../src/engine/Blocks';

const DAY = 24 * 3600_000, KEEP_DAYS = 7;
let clock = 1_800_000_000_000;

class Mem implements DirStore {
  a = new Map<string, string>(); w = new Map<string, string>(); n = new Map<string, unknown>();
  account(k: string): Account | undefined { const v = this.a.get(k); return v ? JSON.parse(v) as Account : undefined; }
  putAccount(k: string, a: Account): void { this.a.set(k, JSON.stringify(a)); }
  worlds(): WorldRow[] { return [...this.w.values()].map((v) => JSON.parse(v) as WorldRow); }
  putWorld(w: WorldRow): void { this.w.set(w.id, JSON.stringify(w)); }
  dropWorld(id: string): void { this.w.delete(id); }
  note<T>(k: string): T | undefined { return this.n.get(k) as T | undefined; }
  putNote(k: string, v: unknown): void { this.n.set(k, v); }
}
const calls: string[] = [];
let deaf = false;
const link = {
  settings: async (w: { id: string; name: string; max: number }) => { calls.push(`settings ${w.name} ${w.max}`); },
  close: async (_id: string, code: string, msg: Text) => { if (deaf) throw new Error('no answer'); calls.push(`close ${code} ${english(msg)}`); },
  purge: async (id: string) => { if (deaf) throw new Error('no answer'); calls.push(`purge ${id}`); },
  kick: async (_id: string, name: string) => { calls.push(`kick ${name}`); },
};
const make = (store = new Mem(), more: Partial<DirectoryOptions> = {}): Directory => new Directory(store, link, {
  adminPassword: 'boss-pass', create: 'everyone', each: 3, most: 100, maxPlayers: 16, keepDays: KEEP_DAYS, first: { name: 'Main World', mode: 'survival', seed: 'abc' }, now: () => clock, ...more,
});
type Any = Record<string, unknown> & { error?: string; msg?: Text };
const post = async <T = Any>(d: Directory, path: string, body: object, ip = '1.1.1.1'): Promise<T> => { clock += 1000; return await d.api('POST', path, new URLSearchParams(), JSON.stringify(body), ip) as T; };
const list = async (d: Directory): Promise<WorldList> => await d.api('GET', '/worlds', new URLSearchParams(), '', '9.9.9.9') as WorldList;
const signUp = async (d: Directory, name: string, ip = '1.1.1.1'): Promise<{ name: string; token: string }> => {
  const me = await post<Me & Any>(d, '/signin', { name, password: `${name}-pw`, create: true }, ip);
  assert(me.token, `${name}: ${english(me.msg ?? '')}`);
  return { name: me.name, token: me.token! };
};
const create = async (d: Directory, as: object, title: string, more: object = {}, ip?: string): Promise<WorldsChanged & Any> => post(d, '/create', { ...as, title, ...more }, ip);

// --- names -------------------------------------------------------------------------------
assert.equal(cleanWorldName('  My \u202e\u200bWorld\n\t 2 '), 'My World 2');
assert.equal(cleanWorldName('x'.repeat(60)).length, 24);
assert.equal([...cleanWorldName('世'.repeat(60))].length, 24);
assert(cleanWorldName(`a${'\u0301'.repeat(50)}`).length < 5, 'no towers of accents');
for (const bad of ['', '   ', '\u200b\u200b', '---', '\u3164']) assert(worldNameProblem(bad), JSON.stringify(bad));
for (const good of ['小明的世界', 'Ann\'s World!', '1']) assert.equal(worldNameProblem(good), null, good);

// --- a new server, accounts ------------------------------------------------------------------
{
  const store = new Mem(), d = make(store);
  const first = await list(d);
  assert.deepEqual([first.server.protocol, first.worlds.length, first.worlds[0].name, first.worlds[0].by, first.worlds[0].players], [PROTOCOL, 1, 'Main World', '', 0], 'nobody faces an empty list');
  assert(!JSON.stringify(first).includes('seed'), 'the list gives no seeds away');
  assert.equal(make(store).list().worlds.length, 1, 'only the first start makes it');
  assert.equal(await d.api('GET', '/nothing', new URLSearchParams(), '', 'x'), null);
  assert.equal((await d.api('POST', '/join', new URLSearchParams(), '{nonsense', 'x') as Any).error, 'no');

  assert.equal(d.nameState('Alice').need, 'new'); assert.equal(d.nameState('two words').need, 'bad');
  assert.equal((await post(d, '/signin', { name: 'Alice' })).error, 'new');
  assert.equal((await post(d, '/signin', { name: 'Alice', password: 'alice-pw' })).error, 'new', 'only made once the player knows it is new');
  assert.match(english((await post(d, '/signin', { name: 'Alice', password: 'abc', create: true })).msg!), /at least 4/);
  assert.equal((await post(d, '/signin', { name: 'two words', password: 'abcd', create: true })).error, 'name');
  const alice = await signUp(d, 'Alice');
  const kept = [...store.a.values()].join();
  assert(!kept.includes('Alice-pw') && !kept.includes(alice.token), 'neither the password nor the token is stored');
  assert.equal(d.nameState('ALICE').name, 'Alice', 'upper and lower case are the same person');
  // two devices take a new name at the same moment
  const both = await Promise.all([post(d, '/signin', { name: 'Twin', password: 'one-pw', create: true }), post(d, '/signin', { name: 'twin', password: 'two-pw', create: true })]);
  assert.equal(both.filter((r) => r.token).length, 1);
  // wrong passwords lock the name for that address only
  for (let i = 0; i < 5; i++) assert.equal((await post(d, '/signin', { name: 'alice', password: 'wrong' }, '6.6.6.6')).error, 'password');
  assert.equal((await post(d, '/signin', { name: 'alice', password: 'Alice-pw' }, '6.6.6.6')).error, 'slow', 'even the right one has to wait now');
  const second = await post<Me & Any>(d, '/signin', { name: 'alice', password: 'Alice-pw' });
  assert(second.token && second.name === 'Alice', 'the owner still gets in from home');
  // tokens
  assert.equal((await post(d, '/me', { ...alice, token: 'x'.repeat(43) })).error, 'auth');
  assert.equal((await post<Me>(d, '/me', alice)).name, 'Alice');
  assert.equal((await post(d, '/me', { name: 'Twin', token: alice.token })).error, 'auth', 'a token is only good for its own account');
  await post(d, '/signout', { name: 'Alice', token: second.token });
  assert.equal((await post(d, '/me', { name: 'Alice', token: second.token })).error, 'auth');
  const again = await d.passwd('Alice', 'Alice-pw', 'newer-pass', '1.1.1.1');
  assert(again.ok && again.tok);
  assert.equal((await post(d, '/me', alice)).error, 'auth', 'other devices are signed out');
  const temp = await d.resetPassword('alice');
  assert.equal((await post<Me>(d, '/signin', { name: 'Alice', password: temp })).temp, true);
  assert.equal(await d.resetPassword('nobody'), null);
}

// --- tickets and world passwords ---------------------------------------------------------------------
{
  const d = make(), ann = await signUp(d, 'Ann'), ben = await signUp(d, 'Ben', '2.2.2.2');
  const main = (await list(d)).worlds[0].id;
  assert.equal((await post(d, '/join', { world: main })).error, 'auth', 'no world without an account');
  const { ticket } = await post<{ ticket: string }>(d, '/join', { ...ann, world: main });
  assert.equal((await d.redeem(ticket, 'w-other') as Any).code, 'auth', 'a ticket is for one world');
  assert.equal((await d.redeem(ticket, main) as Any).code, 'auth', '... and is gone once used, even wrongly');
  const t2 = (await post<{ ticket: string }>(d, '/join', { ...ann, world: main })).ticket;
  assert.deepEqual((await d.redeem(t2, main) as { who: object }).who, { name: 'Ann' });
  assert('code' in await d.redeem(t2, main), 'once');
  const t3 = (await post<{ ticket: string }>(d, '/join', { ...ann, world: main })).ticket;
  clock += 61_000; assert('code' in await d.redeem(t3, main), 'and not for long');
  assert('code' in await d.redeem('made-up', main));

  const mine = await create(d, ann, 'Ann\'s Place', { mode: 'creative', password: 'open-up', seed: '42' });
  const w = mine.worlds.find((x) => x.id === mine.id)!;
  assert.deepEqual([w.name, w.mode, w.by, w.locked, w.players], ['Ann\'s Place', 'creative', 'Ann', true, 0]);
  assert(!JSON.stringify(mine).includes('hash') && !JSON.stringify(mine).includes('open-up'));
  const t4 = (await post<{ ticket: string }>(d, '/join', { ...ann, world: w.id })).ticket;
  const door = await d.redeem(t4, w.id) as { who: object; world: { seed: number } };
  assert.deepEqual([door.who, door.world.seed], [{ name: 'Ann', owner: true }, 42], 'its creator needs no password, and runs it');
  assert.equal((await post(d, '/join', { ...ben, world: w.id }, '2.2.2.2')).error, 'locked');
  assert.match(english((await post(d, '/join', { ...ben, world: w.id, password: 'guess' }, '2.2.2.2')).msg!), /not the password/);
  assert((await post(d, '/join', { ...ben, world: w.id, password: 'open-up' }, '2.2.2.2')).ticket);
  assert((await post(d, '/join', { ...ben, world: w.id }, '2.2.2.2')).ticket, 'once is enough');
  const cat = await signUp(d, 'Cat', '3.3.3.3');
  for (let i = 0; i < 5; i++) await post(d, '/join', { ...cat, world: w.id, password: `guess${i}` }, '3.3.3.3');
  assert.equal((await post(d, '/join', { ...cat, world: w.id, password: 'open-up' }, '3.3.3.3')).error, 'slow');
  assert((await post(d, '/join', { ...cat, world: main }, '3.3.3.3')).ticket, 'the other worlds stay open');
  // a new password counts for everybody but the creator; taking it away opens the door
  await post(d, '/edit', { ...ann, world: w.id, set: { password: 'changed-it' } });
  assert.equal((await post(d, '/join', { ...ben, world: w.id }, '2.2.2.2')).error, 'locked');
  const open = await post<WorldList>(d, '/edit', { ...ann, world: w.id, set: { password: null } });
  assert(!open.worlds.find((x) => x.id === w.id)!.locked && (await post(d, '/join', { ...ben, world: w.id }, '2.2.2.2')).ticket);
}

// --- who may change, delete and restore -------------------------------------------------------------------
{
  const store = new Mem(), d = make(store), ann = await signUp(d, 'Ann'), ben = await signUp(d, 'Ben', '2.2.2.2'), boss = await signUp(d, 'Boss', '4.4.4.4');
  const { id } = await create(d, ann, 'Castle'), main = d.list().worlds.find((w) => !w.by)!.id;
  assert.equal((await create(d, ben, ' castle ')).error, 'name', 'one name, one world');
  assert.equal((await post(d, '/edit', { ...ben, world: id, set: { name: 'Mine' } })).error, 'no');
  assert.equal((await post(d, '/delete', { ...ben, world: id, confirm: 'Castle' })).error, 'no');
  assert.equal((await post(d, '/edit', { ...ann, world: main, set: { name: 'Mine' } })).error, 'no', 'the server\'s own world belongs to its admins');
  d.presence(id, ['Ann', 'Ben']);
  assert.deepEqual(d.list().worlds[0].who, ['Ann', 'Ben']);
  assert.deepEqual(d.status().players, ['Ann', 'Ben']);
  await post(d, '/edit', { ...ann, world: id, set: { name: 'Keep', max: 4, mode: 'creative' } });
  assert.equal(calls.pop(), 'settings Keep 4', 'a world being played hears of it');
  for (const max of [0, 17, 2.5, '3']) assert((await post(d, '/edit', { ...ann, world: id, set: { max } })).error, String(max));
  assert.equal((await post(d, '/edit', { ...ann, world: id, set: { name: 'Main World' } })).error, 'name');
  assert.equal((await post(d, '/delete', { ...ann, world: id, confirm: 'Castle' })).error, 'name', 'its name has to be typed');
  // gone, with people inside; the world not answering doesn't matter
  deaf = true;
  const gone = await post<WorldsChanged>(d, '/delete', { ...ann, world: id, confirm: 'keep' });
  deaf = false;
  assert(!gone.worlds.some((w) => w.id === id) && gone.bin[0].name === 'Keep');
  d.presence(id, ['Ben']); assert.equal(d.status().players.length, 0, 'a late word from it changes nothing');
  assert.equal((await post(d, '/join', { ...ben, world: id })).error, 'gone');
  assert.equal((await post(d, '/restore', { ...ben, world: id })).error, 'gone', 'only the same people bring it back');
  assert.equal((await post<Me>(d, '/me', ben)).bin.length, 0);
  await create(d, ann, 'Keep');
  const back = await post<WorldsChanged>(d, '/restore', { ...ann, world: id });
  assert.deepEqual([back.worlds.find((w) => w.id === id)!.name, back.bin.length], ['Keep (2)', 0], 'under another name when its own is taken');
  // server admins: everywhere; what they delete only they restore
  assert.equal((await d.admin('Boss', 'nope', '4.4.4.4')).ok, false);
  assert((await d.admin('Boss', 'boss-pass', '4.4.4.4')).ok);
  assert((await post<Me>(d, '/me', boss)).admin);
  assert(!(await post(d, '/delete', { ...boss, world: id, confirm: 'Keep (2)' })).error);
  assert.match(calls.pop()!, /close gone Keep \(2\) was deleted by Boss/);
  assert.equal((await post(d, '/restore', { ...ann, world: id })).error, 'gone');
  assert(!(await post(d, '/restore', { ...boss, world: id })).error);
  assert(!(await make(store, { adminPassword: 'another' }).api('POST', '/me', new URLSearchParams(), JSON.stringify(boss), 'x') as Me).admin, 'a new admin password ends the old rights');
  await d.adminOff('Boss'); assert(!(await post<Me>(d, '/me', boss)).admin);
  await d.admin('Boss', 'boss-pass', '4.4.4.4');
  // after the days are over it is gone for good
  await post(d, '/delete', { ...ann, world: id, confirm: 'Keep (2)' });
  assert.equal(d.nextPurge(), clock + KEEP_DAYS * DAY);
  clock += KEEP_DAYS * DAY - 5000; await d.purge(); assert(store.w.has(id));
  clock += 10_000; deaf = true; await d.purge(); deaf = false;
  assert(store.w.has(id), 'kept until its things are really gone');
  await d.purge(); assert(!store.w.has(id) && calls.pop() === `purge ${id}`);
  assert.equal(d.nextPurge(), null);
  // out of the whole server
  d.presence(main, ['Ben']);
  assert.match(english(await d.bar('ben', 'Boss', 'spam', true, '2.2.2.2')), /every world/);
  assert.equal(calls.pop(), 'kick Ben');
  assert.equal((await post(d, '/me', ben)).error, 'auth');
  assert.match(english((await post(d, '/signin', { name: 'Ben', password: 'Ben-pw' }, '2.2.2.2')).msg!), /banned from this server: spam/);
  assert.equal((await post(d, '/signin', { name: 'Ben2', password: 'Ben-pw', create: true }, '2.2.2.2')).error, 'banned');
  await d.bar('Ben', 'Boss', '', false);
  assert((await post(d, '/signin', { name: 'Ben', password: 'Ben-pw' }, '2.2.2.2')).token);
  assert.match(english(await d.bar('Boss', 'Ann', '', true)), /is an admin/);
}

// --- limits ----------------------------------------------------------------------------------------------------
{
  const d = make(new Mem(), { most: 6, maxOpen: 2 }), ann = await signUp(d, 'Ann'), ben = await signUp(d, 'Ben', '2.2.2.2'), cat = await signUp(d, 'Cat', '3.3.3.3');
  const ids: string[] = [];
  for (const n of ['A1', 'A2', 'A3']) ids.push((await create(d, ann, n)).id);
  assert.match(english((await create(d, ann, 'A4')).msg!), /already have 3 worlds/);
  await post(d, '/delete', { ...ann, world: ids[0], confirm: 'A1' });
  await create(d, ann, 'A4');
  assert.equal((await post(d, '/restore', { ...ann, world: ids[0] })).error, 'limit');
  // two at once can't slip past the limit
  const race = await Promise.all([create(d, ben, 'B1', { password: 'abcd' }, '2.2.2.2'), create(d, ben, 'b1', { password: 'abcd' }, '2.2.2.2')]);
  assert.equal(race.filter((r) => !r.error).length, 1);
  await create(d, ben, 'B2', {}, '2.2.2.2');
  assert.match(english((await create(d, cat, 'C1', {}, '3.3.3.3')).msg!), /no room/);
  // a world nobody ever played makes way after a week, a played one after two months, the server's own never
  d.presence(ids[1], ['Ann']); d.presence(ids[1], []);
  clock += 8 * DAY;
  const c1 = await create(d, cat, 'C1', {}, '3.3.3.3');
  assert(!c1.error && c1.worlds.length === 6 && c1.worlds.some((w) => w.name === 'A2') && c1.worlds.some((w) => w.name === 'Main World'), english(c1.msg ?? ''));
  // only so many run at once
  d.presence(ids[1], ['Ann']); d.presence(c1.id, ['Cat']);
  const main = c1.worlds.find((w) => !w.by)!.id;
  assert.equal((await post(d, '/join', { ...ben, world: main })).error, 'busy');
  assert((await post(d, '/join', { ...ben, world: ids[1] })).ticket, 'the ones being played are open');
  clock += 13 * 60_000; // (no word from a world for a long time: it is not running)
  assert((await post(d, '/join', { ...ben, world: main })).ticket);

  // one address, many accounts; one account, many deletions
  const e = make(new Mem());
  let made = 0;
  for (let i = 0; i < 6; i++) { const u = await signUp(e, `Bot${i}`, '7.7.7.7'); for (let k = 0; k < 3; k++) if (!(await create(e, u, `W${i}${k}`, {}, '7.7.7.7')).error) made++; }
  assert.equal(made, 10, 'ten a week from one address');
  const u = await signUp(e, 'Churn', '8.8.8.8');
  let n = 0;
  for (; n < 20; n++) { const r = await create(e, u, `Z${n}`, {}, '8.8.8.8'); if (r.error) break; await post(e, '/delete', { ...u, world: r.id, confirm: `Z${n}` }, '8.8.8.8'); }
  assert.equal(n, 8);
  // requests
  let slow = 0;
  for (let i = 0; i < 400; i++) if ((await e.api('GET', '/worlds', new URLSearchParams(), '', '5.5.5.5') as Any).error === 'slow') slow++;
  assert(slow >= 270 && slow <= 290, String(slow));
  // only admins
  const f = make(new Mem(), { create: 'admins' }), g = await signUp(f, 'Gil');
  assert.equal((await create(f, g, 'G')).error, 'no');
  await f.admin('Gil', 'boss-pass', '1.1.1.1');
  assert(!(await create(f, g, 'G')).error);
}

// --- changed blocks in boxes ----------------------------------------------------------------------------------------
{
  const cells = new Map<string, CellState>();
  const add = (d: CellState['d'], x: number, y: number, z: number, more: object = {}): void => { cells.set(`${d}|${x},${y},${z}`, { d, k: `${x},${y},${z}`, id: B.STONE, ...more }); };
  add('overworld', 0, 0, 0); add('overworld', -1, 64, -17, { id: B.CHEST, be: { type: 'chest', slots: [{ id: 3, count: 2 }] } }); add('nether', 15, 15, 31, { meta: 3 }); add('overworld', 15, 159, 15, { id: B.AIR });
  const boxes = new Set([...cells.keys()].map(boxOf));
  assert(boxes.has('overworld|-1,4,-2') && boxes.size === 4);
  const back = new Map<string, CellState>();
  for (const b of boxes) unpackBox(b, packBox(b, cells), back);
  assert.deepEqual(new Map([...back].sort()), new Map([...cells].sort()));
}
console.log('worlds tests passed');
process.exit(0);
