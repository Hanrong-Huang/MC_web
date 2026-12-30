// Real servers, real sockets, the game's own NetClient, no browser: joining
// with passwords, simultaneous edits, container locks, sockets cut mid-play,
// a server killed and restarted, and every mix of old and new client and
// server, including an older world opened by the new server.
//
//   node tests/e2e/net-protocol-test.mjs            the Node server
//   MP_BACKEND=worker node tests/e2e/net-protocol-test.mjs   the Worker, run locally by wrangler
//
// "Old" is commit OLD (default 7930f4e, the last one before passwords),
// unpacked from git into a temporary folder. State lives in temporary folders;
// nothing here ever talks to a server outside this machine.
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
globalThis.location = { protocol: 'http:', host: 'localhost' };

const bundle = async (repo, entry, name) => {
  const outfile = path.join(TMP, name);
  await build({ entryPoints: [path.join(repo, entry)], outfile, bundle: true, platform: 'node', format: 'esm', logLevel: 'error', external: ['ws'] });
  return import(pathToFileURL(outfile).href);
};
const now = await bundle(ROOT, 'src/net/NetClient.ts', 'now.mjs');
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
async function start(which, data) {
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: data, STATIC_DIR: data, SEED: 'proto', ADMIN_PASSWORD: 'boss-pass' };
  proc = WORKER
    ? spawn('npx', ['wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', data, '--var', 'SEED:proto', '--var', 'ADMIN_PASSWORD:boss-pass'],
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

/** A player: a NetClient and what it knows. */
class Player {
  cells = new Map(); got = []; states = []; pos = pose(0, 0); closed = null;
  constructor(net) {
    this.net = net;
    for (const c of net.welcome.cells) this.cells.set(c.k, c);
    net.follow?.(() => this.pos);
    net.onClose = (r, code) => { this.closed = { r, code }; };
    if ('onState' in net) {
      net.onState = (s) => this.states.push(s);
      net.onBack = (w, fresh) => { this.back = { w, fresh }; this.newer = net.waitingCells(); };
      net.onRestart = () => { this.restarted = true; };
    }
    net.listen((m) => {
      this.got.push(m);
      if (m.t === 'cells') for (const c of m.cells) if (!this.newer?.has(`${c.d}|${c.k}`)) this.cells.set(c.k, c);
      if (m.t === 'synced') this.newer = null;
      if (m.t === 'flush') net.saveNow(this.save ?? save(1, 1));
    });
    this.timer = setInterval(() => net.tick?.(0), 50);
  }
  static async join(name, pw = `${name}-pw`, opts = {}) { return new Player(await now.NetClient.connect(ADDR, name, { password: pw, mayCreate: true, ...opts })); }
  static async old(name) { return new Player(await was.NetClient.connect(ADDR, name)); }
  edit(...cells) { for (const c of cells) this.cells.set(c.k, c); this.net.send({ t: 'cells', cells }); }
  last(t) { return this.got.filter((m) => m.t === t).pop(); }
  chat() { return this.got.filter((m) => m.t === 'chat').map((m) => m.text).join('\n'); }
  async open(k, req) { this.net.send({ t: 'container', op: 'open', d: 'overworld', k, req }); await until(() => this.got.some((m) => m.t === 'container' && m.req === req), 3000); return this.got.find((m) => m.t === 'container' && m.req === req); }
  async leave() { clearInterval(this.timer); this.net.close(); await sleep(120); }
}
const id = (p, k) => p.cells.get(k)?.id;

try {
  // === new client, new server =================================================================
  const data = path.join(TMP, 'world-a');
  fs.mkdirSync(data);
  await start('new', data);
  const say = await now.askName(ADDR, 'Ann');
  check('the title screen can ask about a name', say?.need === 'new');
  const e0 = await now.NetClient.connect(ADDR, 'Ann').catch((e) => e);
  check('a new name asks for a password first', e0 instanceof now.NeedsPassword && e0.need === 'new', String(e0));
  const e1 = await now.NetClient.connect(ADDR, 'Ann', { password: 'Ann-pw' }).catch((e) => e);
  check('...and is only made once the player knows it is new', e1 instanceof now.NeedsPassword && e1.need === 'new');
  const t0 = Date.now();
  let ann = await Player.join('Ann');
  console.log(`  joining as a new character took ${Date.now() - t0} ms`);
  let ben = await Player.join('Ben'), cat = await Player.join('Cat');
  check('a wrong password is refused', (await now.NetClient.connect(ADDR, 'Ben', { password: 'nope' }).catch((e) => e)).message.startsWith('Wrong password'));
  check('new worlds get the new land', ann.net.welcome.genV === 2);
  ann.pos = pose(1, 1); ben.pos = pose(3, 1); cat.pos = pose(2, 4);
  check('poses reach the others', await until(() => ben.got.some((m) => m.t === 's' && m.p?.some((p) => p[0] === ann.net.id))));

  // three players, the same cells at once: everybody ends up with the same world
  for (let i = 0; i < 40; i++) {
    const k = [i % 5, 70, Math.floor(i / 5) % 4];
    ann.edit(cell(...k, B.STONE)); ben.edit(cell(...k, B.PLANKS)); cat.edit(cell(...k, B.DIRT));
    await sleep(5);
  }
  await sleep(600);
  // (a client's own later edit can cross someone else's on the way: the server's last word wins on rejoining)
  const dan = await Player.join('Dan');
  await until(() => dan.last('synced'));
  const agree = [...dan.cells.keys()].filter((k) => [ann, ben, cat].filter((p) => id(p, k) === id(dan, k)).length >= 2).length;
  check('simultaneous edits: at least two of three agree with the server on every cell', agree === dan.cells.size && dan.cells.size === 20, `${agree}/${dan.cells.size}`);
  await dan.leave();

  // container locks over real sockets
  ann.edit(chest(2, 2, { id: I.DIAMOND, count: 5 }));
  const g1 = await ann.open('2,70,2', 1), g2 = await ben.open('2,70,2', 1);
  check('one editor at a time', g1.ok && !g2.ok && g2.owner === 'Ann');

  // === the line is cut mid-play ===============================================================
  ann.save = save(I.DIAMOND, 5);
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
  // cut twice more, quickly, from both ends
  ann.net.drop(); ben.net.drop();
  check('both come back', await until(() => ann.net.state === 'online' && ben.net.state === 'online'));
  check('nobody was renamed', (await (await fetch(`http://127.0.0.1:${PORT}/status`)).json()).players.sort().join() === 'Ann,Ben,Cat');

  // === the server dies and comes back ==========================================================
  ben.net.saveNow(save(I.DIAMOND, 7)); await sleep(100);
  await sleep(WORKER ? 6000 : 16_000); // one save interval
  ben.edit(cell(12, 70, 1, B.STONE)); // after the last save: only the clients know
  ben.got = [];
  await sleep(200);
  await stop(true);
  check('everyone is waiting for it', await until(() => [ann, ben, cat].every((p) => p.net.state === 'reconnecting')));
  ben.edit(cell(12, 70, 2, B.PLANKS));
  await start('new', data);
  check('all three are back after a crash and restart', await until(() => [ann, ben, cat].every((p) => p.net.state === 'online'), 30_000), JSON.stringify([ann, ben, cat].map((p) => p.net.state)));
  check('with a new session, playing on with what they had', ben.back?.fresh === true && !ben.restarted && !ben.closed);
  check('an edit the crash had swallowed is there again', await until(() => id(ann, '12,70,2') === B.PLANKS && id(ann, '12,70,1') === B.STONE));
  const eve = await Player.join('Eve'); await until(() => eve.last('synced'));
  check('and the server has it for whoever joins', id(eve, '12,70,1') === B.STONE && id(eve, '9,70,1') === B.STONE);
  await eve.leave();

  // === someone signs in as you elsewhere =========================================================
  ben.save = save(I.DIAMOND, 21);
  const ben2 = await Player.join('Ben');
  check('the second device gets the latest things', ben2.net.welcome.you?.inventory.slots[0]?.count === 21, JSON.stringify(ben2.net.welcome.you));
  check('the first one is told and stays out', await until(() => ben.closed?.code === 'replaced') && ben.net.state !== 'reconnecting');
  // boats
  ann.net.send({ t: 'ents', list: [{ n: `${ann.net.id}.1`, k: 'boat', d: 'overworld', x: 2, y: 63, z: 2, yw: 1, hp: 6 }] });
  check('a boat shows for the others', await until(() => ben2.got.some((m) => m.t === 's' && m.e?.some((e) => e.k === 'boat'))));
  const wrong = await Player.old('Ann').catch((e) => e);
  check('an old client is told to reload', wrong instanceof Error && /Reload the page/.test(wrong.message), String(wrong));
  for (const p of [ann, ben2, cat]) await p.leave();
  await sleep(300);
  await stop();
  await start('new', data);
  ann = await Player.join('Ann', undefined, { password: undefined });
  check('the device is remembered: no password needed', ann.net.name === 'Ann');
  ann.pos = pose(1, 1);
  check('the boat is still there after a restart', await until(() => ann.last('owner')?.s.k === 'boat', 6000));
  // /back, claims and bans over the wire
  ann.pos = pose(40, 40); await sleep(200);
  ann.net.send({ t: 'chat', text: '/claim 5' });
  await until(() => ann.last('info')?.claims?.length);
  cat = await Player.join('Cat'); cat.pos = pose(43, 43);
  cat.edit(cell(41, 71, 41, B.TNT));
  check('claimed land refuses strangers', await until(() => cat.last('revert')?.ks[0] === '41,71,41'));
  ann.net.send({ t: 'admin', pw: 'boss-pass' }); await until(() => ann.last('pwres'));
  ann.net.send({ t: 'chat', text: '/kick Cat' });
  check('a kick ends it: no reconnecting', await until(() => cat.closed?.code === 'kicked'));
  await ann.leave();
  await stop();

  // === an old server's world, old and new clients, then the update ==================================
  const live = path.join(TMP, 'world-b');
  fs.mkdirSync(live);
  await start('old', live);
  const o1 = await Player.old('Old Joe'), o2 = await Player.old('Mia');
  o1.edit(cell(5, 70, 5, B.STONE)); o2.edit(cell(5, 70, 6, B.PLANKS));
  o1.net.send({ t: 'save', save: save(I.DIAMOND, 33) }); o1.net.send({ t: 'pose', p: pose(4, 4) }); o1.net.send({ t: 'chat', text: '/sethome' });
  await until(() => /Home set/.test(o1.chat()));
  store.clear();
  const n1 = new Player(await now.NetClient.connect(ADDR, 'Newbie', { password: 'secret-word' }));
  check('new client, old server: joins, and knows it is an old one', !n1.net.modern && n1.net.welcome.genV === undefined);
  n1.pos = pose(6, 6);
  n1.edit(cell(5, 70, 7, B.DIRT));
  check('...edits and poses get through', await until(() => id(o1, '5,70,7') === B.DIRT && o1.got.some((m) => m.t === 'pose' && m.id === n1.net.id)));
  check('...and the password was never sent', !WORKER ? !proc.log.includes('secret-word') : true);
  n1.net.drop();
  n1.edit(cell(5, 70, 8, B.DIRT));
  check('...it reconnects there too', await until(() => n1.net.state === 'online', 20_000));
  check('...under its own name, with what it built', n1.net.name === 'Newbie' && await until(() => id(o1, '5,70,8') === B.DIRT));
  await n1.leave(); await o1.leave(); await o2.leave();
  await sleep(300);
  await stop();

  await start('new', live);
  const o3 = await Player.old('Mia');
  check('old client, new server, nobody updated yet: still works', o3.net.welcome.seed === n1.net.welcome.seed);
  await until(() => o3.cells.size >= 4);
  check('the whole world came along', id(o3, '5,70,5') === B.STONE && id(o3, '5,70,6') === B.PLANKS && id(o3, '5,70,8') === B.DIRT, JSON.stringify([...o3.cells.keys()]));
  const st = await now.askName(ADDR, 'old joe');
  check('an older character is waiting for its password', st?.need === 'claim' && st.name === 'Old Joe');
  const joe = await Player.join('Old Joe', 'my-word');
  check('its things are all there', joe.net.welcome.you?.inventory.slots[0]?.count === 33);
  check('the old world keeps its land (terrain version 1)', joe.net.welcome.genV === 1);
  joe.net.send({ t: 'chat', text: '/home' });
  check('its home too', await until(() => joe.last('cmd')?.a.do === 'teleport' && Math.round(joe.last('cmd').a.x) === 4));
  check('and from now on old clients must reload', await until(() => o3.closed !== null));
  await joe.leave(); await o3.leave();
  await stop();
  // going back to the old server, should that ever be needed
  await start('old', live);
  const o4 = await Player.old('Old Joe');
  await until(() => o4.cells.size >= 4);
  check('the old server can still open that world', o4.net.welcome.you?.inventory.slots[0]?.count === 33 && id(o4, '5,70,5') === B.STONE);
  await o4.leave(); await sleep(300);
  await stop();
  await start('new', live);
  const j2 = await now.NetClient.connect(ADDR, 'Old Joe', { password: 'my-word' }).catch((e) => e);
  if (WORKER) check('...and the passwords survived that round trip', j2 instanceof now.NetClient && j2.welcome.genV === 1, String(j2));
  else console.log(`  (Node: after a trip back to the old server the name asks again: ${j2.need ?? 'signed in'})`);
  if (j2 instanceof now.NetClient) j2.close();
  await stop();
} catch (err) {
  failed++;
  console.log('FAIL', err.stack, proc?.log?.slice(-1500));
  try { if (WORKER) process.kill(-proc.pid, 'SIGKILL'); else proc.kill('SIGKILL'); } catch { /* gone */ }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${passed} passed, ${failed} failed (${WORKER ? 'worker' : 'node'})`);
process.exit(failed ? 1 : 0);
