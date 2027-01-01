// Real servers, real sockets, the game's own NetClient, no browser: accounts,
// several worlds at once, simultaneous edits, container locks, sockets cut
// mid-play, a server killed and restarted, a world deleted while people are in
// it and brought back, world passwords, full worlds, a damaged world, limits,
// and what old clients and old servers are told.
//
//   node tests/e2e/net-protocol-test.mjs            the Node server
//   MP_BACKEND=worker node tests/e2e/net-protocol-test.mjs   the Worker, run locally by wrangler
//
// "Old" is commit OLD (default 7930f4e, one world and no passwords), unpacked
// from git into a temporary folder. State lives in temporary folders; nothing
// here ever talks to a server outside this machine.
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { build } = createRequire(import.meta.url)('esbuild');
const WORKER = process.env.MP_BACKEND === 'worker';
const PORT = +(process.env.PORT ?? (WORKER ? 8961 : 8951));
const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'net-proto-'));
const OLD = path.join(TMP, 'old');
fs.mkdirSync(OLD);
execSync(`git archive ${process.env.OLD ?? '7930f4e'} | tar -x -C ${OLD}`, { cwd: ROOT, shell: '/bin/bash' });
fs.symlinkSync(fs.realpathSync('node_modules'), path.join(OLD, 'node_modules'));

// the browser things NetClient touches
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.location = { protocol: 'http:', host: 'localhost', hostname: 'localhost', href: 'http://localhost/', search: '' };

const bundle = async (repo, entry, name) => {
  const outfile = path.join(TMP, name);
  await build({ entryPoints: [path.join(repo, entry)], outfile, bundle: true, platform: 'node', format: 'esm', logLevel: 'error', external: ['ws'] });
  return import(pathToFileURL(outfile).href);
};
fs.writeFileSync(path.join(TMP, 'both.ts'), `export * from '${ROOT}/src/net/NetClient.ts'; export * from '${ROOT}/src/net/servers.ts'; export { english } from '${ROOT}/src/i18n/msg.ts';`);
const now = await bundle(TMP, 'both.ts', 'now.mjs');
const was = await bundle(OLD, 'src/net/NetClient.ts', 'was.mjs');
const { cellHash } = await bundle(ROOT, 'src/net/pack.ts', 'pack.mjs');
if (!WORKER) for (const [repo, out] of [[ROOT, 'server-new.mjs'], [OLD, 'server-old.mjs']]) {
  // (inside the repository, so that `ws` resolves)
  await build({ entryPoints: [path.join(repo, 'server/server.ts')], outfile: path.join(OLD, out), bundle: true, platform: 'node', format: 'esm', external: ['ws'], logLevel: 'error' });
}

let failed = 0, passed = 0;
const check = (name, ok, info = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${info}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* not yet */ } await sleep(25); } return false; };

let proc = null;
async function start(which, data, more = {}) {
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: data, STATIC_DIR: data, SEED: 'proto', ADMIN_PASSWORD: 'boss-pass', ...more };
  proc = WORKER
    ? spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', data, '--var', 'SEED:proto', '--var', 'ADMIN_PASSWORD:boss-pass', ...Object.entries(more).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
      { cwd: which === 'old' ? OLD : ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    : spawn('node', [path.join(OLD, `server-${which}.mjs`)], { env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  proc.log = '';
  proc.stdout.on('data', (d) => { proc.log += d; }); proc.stderr.on('data', (d) => { proc.log += d; });
  if (!await until(async () => (await fetch(`http://127.0.0.1:${PORT}/status`)).ok, 60_000)) throw new Error(`server did not start:\n${proc.log.slice(-2000)}`);
}
/** `hard` = like a crash: no chance to save. */
async function stop(hard = false) {
  const p = proc, gone = new Promise((r) => p.once('exit', r));
  if (WORKER) process.kill(-p.pid, hard ? 'SIGKILL' : 'SIGINT'); else if (hard) p.kill('SIGKILL'); else p.send('shutdown');
  await Promise.race([gone, sleep(8000)]);
  await until(async () => { try { await fetch(`http://127.0.0.1:${PORT}/status`); return false; } catch { return true; } });
}

const ADDR = `ws://127.0.0.1:${PORT}`;
const pose = (x, z) => ({ x, y: 70, z, yaw: 0, pitch: 0, dim: 'overworld', view: 8, sneak: false, held: 0, swing: 0, dead: false, riding: false, sleeping: false, mode: 'survival' });
const save = (id, count) => ({ gameMode: 'survival', player: { x: 1, y: 70, z: 1, health: 20 }, inventory: { slots: [{ id, count }], selected: 0 }, dimension: 'overworld' });
const cell = (x, y, z, id, more = {}) => ({ d: 'overworld', k: `${x},${y},${z}`, id, ...more });
const chest = (x, z, ...slots) => cell(x, 70, z, B.CHEST, { be: { type: 'chest', slots } });
const { B, I } = await bundle(ROOT, 'src/engine/Blocks.ts', 'blocks.mjs');

/** Signed in as `name` (a new account the first time). */
const accounts = new Map();
async function account(name) {
  if (!accounts.has(name)) accounts.set(name, now.signIn(ADDR, name, `${name}-pw`, true).then((me) => ({ address: ADDR, name: me.name, token: me.token })));
  return accounts.get(name);
}
let first = '';
const worlds = async () => (await now.askWorlds(ADDR)).worlds;
const no = async (p) => { try { await p; return null; } catch (e) { return e; } };

/** A player: a NetClient and what it knows. */
class Player {
  cells = new Map(); got = []; states = []; pos = pose(0, 0); closed = null;
  constructor(net) {
    this.net = net;
    for (const c of net.welcome.cells) this.cells.set(c.k, c);
    net.follow(() => this.pos);
    net.onClose = (r, code) => { this.closed = { r: now.english(r), code }; };
    net.onState = (s) => this.states.push(s);
    net.onBack = (w, fresh) => { this.back = { w, fresh }; this.newer = net.waitingCells(w, fresh); };
    net.onRestart = () => { this.restarted = true; };
    net.listen((m) => {
      this.got.push(m);
      if (m.t === 'cells') for (const c of m.cells) if (m.from !== 0 || !this.newer?.has(`${c.d}|${c.k}`)) this.cells.set(c.k, c);
      if (m.t === 'synced') this.newer = null;
      if (m.t === 'flush') net.saveNow(this.save ?? save(1, 1));
    });
    this.timer = setInterval(() => net.tick(0), 50);
  }
  /** `world` = its id (the first world of the server when left out) */
  static async join(name, world, password) {
    const as = await account(name);
    world ??= first;
    return new Player(await now.NetClient.connect({ address: ADDR, world, name: as.name, token: as.token }, { password }));
  }
  edit(...cells) { for (const c of cells) this.cells.set(c.k, c); this.net.send({ t: 'cells', cells }); }
  last(t) { return this.got.filter((m) => m.t === t).pop(); }
  chat() { return this.got.flatMap((m) => (m.t === 'say' ? [now.english(m.m)] : m.t === 'chat' ? [m.text] : [])).join('\n'); }
  async open(k, req) { this.net.send({ t: 'container', op: 'open', d: 'overworld', k, req }); await until(() => this.got.some((m) => m.t === 'container' && m.req === req), 3000); return this.got.find((m) => m.t === 'container' && m.req === req); }
  async leave() { clearInterval(this.timer); this.net.close(); await sleep(120); }
}
const id = (p, k) => p.cells.get(k)?.id;

try {
  // === a new server ============================================================================
  const data = path.join(TMP, 'server-a');
  fs.mkdirSync(data);
  const few = { WORLDS_PER_PLAYER: '3', AWAY_MINUTES: '0' };
  await start('new', data, few);
  const l0 = await now.askWorlds(ADDR);
  first = l0.worlds[0].id;
  check('a new server has one world', l0.worlds.length === 1 && l0.worlds[0].name === 'Main World' && l0.worlds[0].players === 0, JSON.stringify(l0));
  check('its answer time is measured', l0.ms > 0 && l0.ms < 2000, String(l0.ms));
  check('the title screen can ask about a name', (await now.askName(ADDR, 'Ann')).need === 'new');
  check('a new name is only made once the player knows it is new', (await no(now.signIn(ADDR, 'Ann', 'Ann-pw', false)))?.code === 'new');
  const t0 = Date.now();
  let ann = await Player.join('Ann');
  console.log(`  signing up and joining took ${Date.now() - t0} ms`);
  let ben = await Player.join('Ben'), cat = await Player.join('Cat');
  check('a wrong password is refused', (await no(now.signIn(ADDR, 'Ben', 'nope', false)))?.message.startsWith('Wrong password'));
  check('no world without a sign-in', (await no(now.NetClient.connect({ address: ADDR, world: first, name: 'Ben', token: 'made-up' })))?.code === 'auth');
  check('new worlds get the newest land', ann.net.welcome.genV === 2 && ann.net.welcome.world === 'Main World');
  ann.pos = pose(1, 1); ben.pos = pose(3, 1); cat.pos = pose(2, 4);
  check('poses reach the others', await until(() => ben.got.some((m) => m.t === 's' && m.p?.some((p) => p[0] === ann.net.id))));
  check('the list says who is where', await until(async () => (await worlds())[0].who.sort().join() === 'Ann,Ben,Cat'), JSON.stringify(await worlds()));

  // three players, the same cells at once: everybody ends up with the same world
  for (let i = 0; i < 40; i++) {
    const k = [i % 5, 70, Math.floor(i / 5) % 4];
    ann.edit(cell(...k, B.STONE)); ben.edit(cell(...k, B.PLANKS)); cat.edit(cell(...k, B.DIRT));
    await sleep(5);
  }
  await sleep(600);
  const dan = await Player.join('Dan');
  await until(() => dan.last('synced'));
  const agree = [...dan.cells.keys()].filter((k) => [ann, ben, cat].every((p) => id(p, k) === id(dan, k))).length;
  check('simultaneous edits: all three and the server agree on every cell', agree === dan.cells.size && dan.cells.size === 20, `${agree}/${dan.cells.size}`);
  await dan.leave();

  // === a second world, at the same time ===========================================================
  const annAs = await account('Ann'), benAs = await account('Ben');
  const made = await now.createWorld(annAs, { title: '  Ann\u2019s   Castle ', mode: 'creative', seed: '42', password: 'open-up' });
  const castle = made.id;
  check('a player makes a world', made.worlds.find((w) => w.id === castle)?.name === 'Ann\u2019s Castle' && made.worlds.find((w) => w.id === castle).locked && !JSON.stringify(made).includes('open-up'), JSON.stringify(made));
  check('two worlds can\'t share a name', (await no(now.createWorld(benAs, { title: 'ann\u2019s castle', mode: 'survival' })))?.code === 'name');
  check('its password is asked for', (await no(Player.join('Eve', castle)))?.code === 'locked');
  check('...a wrong one refused', /not the password/.test((await no(Player.join('Eve', castle, 'guess')))?.message));
  const eve = await Player.join('Eve', castle, 'open-up');
  check('...and the right one lets in, to a world of its own', eve.net.welcome.seed === 42 && eve.net.welcome.mode === 'creative' && eve.net.welcome.cells.length === 0 && eve.net.welcome.players.length === 0 && !eve.net.welcome.admin);
  eve.pos = pose(1, 1);
  eve.edit(cell(7, 70, 7, B.STONE));
  const fay = await Player.join('Fay', castle, 'open-up'); fay.pos = pose(2, 2);
  await until(() => id(fay, '7,70,7'));
  check('players in one world share it', id(fay, '7,70,7') === B.STONE && fay.net.welcome.players.map((p) => p.name).join() === 'Eve');
  eve.net.send({ t: 'chat', text: 'hello castle' });
  await until(() => /hello castle/.test(fay.chat()));
  await sleep(200);
  check('...and nothing of it reaches the other world', !ann.cells.has('7,70,7') && !/castle/.test(ann.chat()) && /hello castle/.test(fay.chat()));
  check('the list counts each world', await until(async () => (await worlds()).map((w) => w.players).join() === '3,2'));
  // one player, two worlds: what they carry is apart
  ann.net.saveNow(save(I.DIAMOND, 5)); ann.save = save(I.DIAMOND, 5);
  let annC = await Player.join('Ann', castle);
  check('the creator needs no password and moderates there', annC.net.welcome.admin === true && annC.net.welcome.boss === false && annC.net.welcome.you === null);
  annC.pos = pose(2, 1); annC.save = save(I.COAL, 9); annC.net.saveNow(annC.save);
  check('...while still playing in the other', ann.net.state === 'online' && !ann.closed && ann.net.welcome.admin === false);
  annC.net.send({ t: 'chat', text: '/kick Fay' });
  check('a kick there is for there', await until(() => fay.closed?.code === 'kicked'));
  const fayMain = await Player.join('Fay');
  check('...the other world is open to them', fayMain.net.state === 'online'); await fayMain.leave();
  annC.net.send({ t: 'chat', text: '/time set noon' });
  await until(() => annC.last('time')?.dayTime === 0.25);
  await sleep(150);
  check('the clock is each world\'s own', Math.abs((ann.last('time')?.dayTime ?? ann.net.welcome.dayTime) - 0.25) > 0.05);

  // container locks over real sockets
  ann.edit(chest(2, 2, { id: I.DIAMOND, count: 5 }));
  const g1 = await ann.open('2,70,2', 1), g2 = await ben.open('2,70,2', 1);
  check('one editor at a time', g1.ok && !g2.ok && g2.owner === 'Ann');

  // === the line is cut mid-play ===============================================================
  const had = ann.cells.get('2,70,2');
  ann.net.drop();
  check('the client notices and says so', ann.net.state === 'reconnecting' && ann.states[0] === 'reconnecting');
  // it plays on: takes the diamonds out, builds
  const empty = chest(2, 2);
  ann.cells.set('2,70,2', empty);
  ann.net.send({ t: 'containerCommit', cell: empty, save: ann.save, b: cellHash(had) });
  ann.net.send({ t: 'container', op: 'close', d: 'overworld', k: '2,70,2' });
  ann.edit(cell(9, 70, 1, B.STONE));
  ben.edit(cell(9, 70, 2, B.PLANKS));
  const t1 = Date.now();
  check('it comes back by itself', await until(() => ann.net.state === 'online' && ann.back));
  console.log(`  back after ${Date.now() - t1} ms`);
  check('...as the same player, in the same session', ann.back.w.resumed && ann.back.w.name === 'Ann' && !ann.back.fresh);
  check('what was built meanwhile reaches the others', await until(() => id(ben, '9,70,1') === B.STONE));
  check('what the others built reaches the one who was away', await until(() => id(ann, '9,70,2') === B.PLANKS));
  check('the chest edit counts once', await until(() => ben.cells.get('2,70,2')?.be?.slots.length === 0));
  const g3 = await ben.open('2,70,2', 2);
  check('and the chest is free again', g3.ok);
  ann.net.drop(); ben.net.drop();
  check('both come back', await until(() => ann.net.state === 'online' && ben.net.state === 'online'));
  check('nobody was renamed or lost', (await (await fetch(`http://127.0.0.1:${PORT}/status`)).json()).worlds.find((w) => w.id === first).players.sort().join() === 'Ann,Ben,Cat');

  // === the server dies and comes back, with players in both worlds ================================
  ben.net.saveNow(save(I.DIAMOND, 7));
  await sleep(WORKER ? 11_000 : 16_000); // one save interval
  ben.edit(cell(12, 70, 1, B.STONE)); // after the last save: only the clients know
  ben.got = [];
  await sleep(200);
  await stop(true);
  check('everyone is waiting for it', await until(() => [ann, ben, cat, eve, annC].every((p) => p.net.state === 'reconnecting')));
  ben.edit(cell(12, 70, 2, B.PLANKS));
  await start('new', data, few);
  check('all are back after a crash and restart, in both worlds', await until(() => [ann, ben, cat, eve, annC].every((p) => p.net.state === 'online'), 40_000), JSON.stringify([ann, ben, cat, eve, annC].map((p) => [p.net.state, p.closed])));
  check('with a new session, playing on with what they had', ben.back?.fresh === true && !ben.restarted && !ben.closed);
  check('an edit the crash had swallowed is there again', await until(() => id(ann, '12,70,2') === B.PLANKS && id(ann, '12,70,1') === B.STONE));
  const gus = await Player.join('Gus'); await until(() => gus.last('synced'));
  check('and the server has it for whoever joins', id(gus, '12,70,1') === B.STONE && id(gus, '9,70,1') === B.STONE);
  check('the worlds were not mixed up', !gus.cells.has('7,70,7') && gus.net.welcome.seed !== 42);
  await gus.leave();

  // === someone signs in as you elsewhere =========================================================
  ben.save = save(I.DIAMOND, 21);
  const ben2 = await Player.join('Ben');
  check('the second device gets the latest things', ben2.net.welcome.you?.inventory.slots[0]?.count === 21, JSON.stringify(ben2.net.welcome.you));
  check('the first one is told and stays out', await until(() => ben.closed?.code === 'replaced') && ben.net.state !== 'reconnecting');
  ann.net.send({ t: 'ents', list: [{ n: `${ann.net.id}.1`, k: 'boat', d: 'overworld', x: 2, y: 63, z: 2, yw: 1, hp: 6 }] });
  check('a boat shows for the others', await until(() => ben2.got.some((m) => m.t === 's' && m.e?.some((e) => e.k === 'boat'))));

  // === settings, a password change and a deletion while people are inside ============================
  await now.editWorld(annAs, castle, { name: 'Castle', max: 2, password: 'new-word' });
  check('a new name reaches whoever is in there', await until(() => eve.net.welcome.world === 'Castle' && /now called Castle/.test(eve.chat())));
  check('...the new password whoever comes next, even known faces', (await no(Player.join('Fay', castle)))?.code === 'locked');
  const hal = await no(Player.join('Hal', castle, 'new-word'));
  check('a full world says so', hal?.code === 'full' && /full/.test(hal.message), String(hal));
  check('...and the others don\'t care', (await Player.join('Hal').then((p) => p.leave().then(() => 'in'), String)) === 'in');
  check('only its creator may delete it', (await no(now.deleteWorld(benAs, castle, 'Castle')))?.code === 'no');
  check('...after typing its name', (await no(now.deleteWorld(annAs, castle, 'Castl')))?.code === 'name');
  const gone = await now.deleteWorld(annAs, castle, 'castle');
  check('deleted: off the list, into the bin', !gone.worlds.some((w) => w.id === castle) && gone.bin[0]?.name === 'Castle');
  check('everyone in there is told why, and out', await until(() => eve.closed?.code === 'gone' && annC.closed?.code === 'gone') && /Castle was deleted by Ann/.test(eve.closed.r), JSON.stringify([eve.closed, annC.closed]));
  await sleep(400);
  check('nobody in the other world noticed', ann.net.state === 'online' && ben2.net.state === 'online' && cat.net.state === 'online' && !ann.closed);
  check('nobody gets in any more', (await no(Player.join('Eve', castle)))?.code === 'gone');
  check('only its creator can bring it back', (await no(now.restoreWorld(benAs, castle)))?.code === 'gone' && (await now.askMe(benAs)).bin.length === 0);
  await now.restoreWorld(annAs, castle);
  const eve2 = await Player.join('Eve', castle, 'new-word'); await until(() => eve2.last('synced'));
  check('restored with everything in it', id(eve2, '7,70,7') === B.STONE && eve2.net.welcome.seed === 42);
  annC = await Player.join('Ann', castle);
  check('...and what everyone carried there', annC.net.welcome.you?.inventory.slots[0]?.id === I.COAL);
  await eve2.leave(); await annC.leave();

  // === limits ===========================================================================================
  await now.createWorld(annAs, { title: 'Two', mode: 'survival' });
  const three = await now.createWorld(annAs, { title: 'Three', mode: 'survival' });
  check('so many worlds each', /already have 3/.test((await no(now.createWorld(annAs, { title: 'Four', mode: 'survival' })))?.message));
  check('bad names are refused', (await no(now.createWorld(benAs, { title: '\u200b\u202e ', mode: 'survival' })))?.code === 'name');

  // an admin of the server: everywhere
  ben2.net.send({ t: 'admin', pw: 'boss-pass' });
  check('the admin password makes an admin', await until(() => ben2.last('pwres')?.ok) && (await now.askMe(benAs)).admin === true);
  check('...who may delete anybody\'s world', !(await now.deleteWorld(benAs, three.id, 'Three')).worlds.some((w) => w.id === three.id));
  check('...for good, as far as its creator goes', (await no(now.restoreWorld(annAs, three.id)))?.code === 'gone');
  const spam = await Player.join('Spam', castle, 'new-word');
  ben2.net.send({ t: 'chat', text: '/serverban Spam adverts' });
  check('a ban from the server reaches every world', await until(() => spam.closed?.code === 'banned') && /adverts/.test(spam.closed.r), JSON.stringify(spam.closed));
  check('...and the door', (await no(now.signIn(ADDR, 'Spam', 'Spam-pw', false)))?.code === 'banned');
  cat.net.send({ t: 'passwd', old: 'Cat-pw', pw: 'better-pw' });
  check('changing the password works from inside a world', await until(() => cat.last('pwres')?.ok) && await until(async () => cat.net.to.token !== (await account('Cat')).token));
  cat.net.drop();
  check('...and reconnecting goes on with it', await until(() => cat.net.state === 'online'));
  check('the old sign-in is dead', (await no(now.askMe(await account('Cat'))))?.code === 'auth');

  for (const p of [ann, ben2, cat]) await p.leave();
  await sleep(300);
  await stop();
  await start('new', data, few);
  ann = await Player.join('Ann');
  check('accounts, worlds and sign-ins survive a restart', ann.net.name === 'Ann' && (await worlds()).map((w) => w.name).sort().join() === 'Castle,Main World,Two');
  ann.pos = pose(1, 1);
  check('the boat is still there', await until(() => ann.last('owner')?.s.k === 'boat', 6000));
  // claims over the wire
  ann.pos = pose(40, 40); await sleep(200);
  ann.net.send({ t: 'chat', text: '/claim 5' });
  await until(() => ann.last('info')?.claims?.length);
  ben = await Player.join('Ben'); ben.net.send({ t: 'chat', text: '/logout' }); await until(() => ben.last('info')?.boss === false); ben.pos = pose(43, 43);
  ben.edit(cell(41, 71, 41, B.TNT));
  check('claimed land refuses strangers', await until(() => ben.last('revert')?.ks[0] === '41,71,41'));
  check('an admin who logs out is none any more', !(await now.askMe(benAs)).admin);
  await ann.leave(); await ben.leave();

  // === one broken world ================================================================================
  if (!WORKER) {
    await sleep(1500); // (the world is put away when the last one has left)
    const file = path.join(data, 'worlds', `${castle}.json`), was2 = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, was2.slice(0, 200));
    const bad = await no(Player.join('Eve', castle, 'new-word'));
    check('a damaged world says so', bad?.code === 'broken', String(bad));
    check('...is not overwritten', fs.readFileSync(file, 'utf8').length === 200);
    const ok = await Player.join('Eve');
    check('...and the others play on', ok.net.state === 'online'); await ok.leave();
    fs.writeFileSync(file, was2);
    const fixed = await Player.join('Eve', castle);
    check('put right, it opens again', await until(() => id(fixed, '7,70,7') === B.STONE)); await fixed.leave();
  }

  // === worlds that are over, and players who fell asleep ===================================================
  await stop();
  const soon = { ...few, KEEP_DAYS: '0.00003', AWAY_MINUTES: '0.05' }; // (2.6 s, 3 s)
  await start('new', data, soon);
  const cave = (await now.createWorld(benAs, { title: 'Cave', mode: 'survival' })).id;
  const zed = await Player.join('Zed', cave); zed.edit(cell(1, 70, 1, B.STONE));
  if (WORKER) {
    zed.pos = pose(1, 1);
    check('standing still for too long leaves the world', await until(() => zed.closed?.code === 'away', 15_000) && /You did nothing/.test(zed.closed.r), JSON.stringify(zed.closed));
  } else await zed.leave();
  await sleep(1500);
  await now.deleteWorld(benAs, cave, 'Cave');
  check('a deleted world is there until its time is up', (await now.askMe(benAs)).bin.length === 1);
  if (WORKER) check('...then it is gone for good', await until(async () => (await now.askMe(benAs)).bin.length === 0, 20_000));
  else {
    const file = path.join(data, 'worlds', `${cave}.json`);
    check('...with its file', fs.existsSync(file));
    await sleep(3000); await stop(); await start('new', data, soon);
    check('...then it is gone for good, file and all', await until(async () => !fs.existsSync(file) && (await now.askMe(benAs)).bin.length === 0));
  }

  // === old clients and old servers ========================================================================
  const wrong = await no(was.NetClient.connect(ADDR, 'Ann'));
  check('an old client is told to reload', /Reload the page/.test(wrong?.message), String(wrong));
  await sleep(300);
  await stop();
  const live = path.join(TMP, 'server-old');
  fs.mkdirSync(live);
  await start('old', live);
  const older = await no(now.askWorlds(ADDR));
  check('an old server is recognised', older?.code === 'old' && /older version/.test(older.message), String(older));
  await stop();
  check('no server at all is something else', (await no(now.askWorlds(ADDR)))?.code === 'offline');
} catch (err) {
  failed++;
  console.log('FAIL', err.stack, proc?.log?.slice(-2500));
  try { if (WORKER) process.kill(-proc.pid, 'SIGKILL'); else proc.kill('SIGKILL'); } catch { /* gone */ }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${passed} passed, ${failed} failed (${WORKER ? 'worker' : 'node'})`);
process.exit(failed ? 1 : 0);
