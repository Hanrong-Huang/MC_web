// The service worker (src/offline/sw.ts) in a pretend browser: caches, clients,
// the install / waiting / active life cycle, and a site that can be offline,
// slow, half-deployed or out of space. Run it from the repository root.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const root = process.cwd();
const esbuild = createRequire(path.join(root, 'package.json'))('esbuild') as typeof import('esbuild');
const source = fs.readFileSync(path.join(root, 'src/offline/sw.ts'), 'utf8');
const SPEED = 40; // the worker's timeouts run this much faster

// --- the site ----------------------------------------------------------------------

interface Build { id: string; time: number; files: Record<string, string>; sw: string }
const AUDIO = ['audio/piano/C4.mp3', 'audio/piano/A4.mp3', 'audio/harp/D4.mp3'];

function makeBuild(id: string, time: number, code: string): Build {
  const files: Record<string, string> = {
    './': `<html><head><meta name="build" content="${id}@${time}" /></head>${code}</html>`,
    [`assets/index-${code}.js`]: `js ${code}`, 'assets/three-same.js': 'three', [`assets/worker-${code}.js`]: `worker ${code}`,
    'manifest.webmanifest': `manifest ${id}`, 'icons/icon.png': 'icon',
  };
  for (const a of AUDIO) files[a] = `mp3 ${a}`;
  const config = { build: id, time, shell: Object.keys(files).filter((f) => !f.startsWith('audio/')), audio: AUDIO, audioSet: 'a1' };
  const sw = esbuild.transformSync(source, { loader: 'ts', format: 'iife', target: 'es2020', minify: true, define: { __SW__: JSON.stringify(config) } }).code;
  return { id, time, files, sw };
}

class Site {
  online = true;
  delay = 0;
  broken = new Set<string>();       // paths answering 500
  stalePage: Build | null = null;    // the CDN's old copy of the page
  log: string[] = [];
  constructor(public base: string, public build: Build) {}
  fetch = async (input: string | { url: string }): Promise<Response> => {
    const u = typeof input === 'string' ? input : input.url;
    this.log.push(u);
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
    if (!this.online) throw new TypeError('Failed to fetch');
    const bare = u.replace(/[?#].*$/, '');
    const rel = bare === this.base || bare === `${this.base}index.html` ? './' : bare.slice(this.base.length);
    if (this.broken.has(rel)) return new Response('no', { status: 500 });
    const from = rel === './' && this.stalePage && !u.includes('?') ? this.stalePage : this.build;
    const body = from.files[rel];
    if (body === undefined) return new Response('missing', { status: 404 });
    return new Response(body, { status: 200, headers: { 'content-type': rel === './' ? 'text/html; charset=utf-8' : 'text/plain' } });
  };
}

// --- the browser ----------------------------------------------------------------------

class FakeCache {
  m = new Map<string, Response>();
  constructor(private store: FakeCaches) {}
  async match(r: string | { url: string }): Promise<Response | undefined> { return this.m.get(typeof r === 'string' ? r : r.url)?.clone(); }
  async put(r: string | { url: string }, res: Response): Promise<void> {
    if (this.store.room <= 0) throw new DOMException('full', 'QuotaExceededError');
    this.store.room--;
    this.m.set(typeof r === 'string' ? r : r.url, res);
  }
}
class FakeCaches {
  all = new Map<string, FakeCache>();
  room = Infinity;
  async keys(): Promise<string[]> { return [...this.all.keys()]; }
  async has(k: string): Promise<boolean> { return this.all.has(k); }
  async open(k: string): Promise<FakeCache> { let c = this.all.get(k); if (!c) this.all.set(k, c = new FakeCache(this)); return c; }
  async delete(k: string): Promise<boolean> { return this.all.delete(k); }
}

interface Page { url: string; build: string; asleep?: boolean }
class Worker_ {
  on: Record<string, (e: unknown) => void> = {};
  constructor(public b: Browser, public build: Build) {
    const self = {
      registration: b.reg,
      clients: { claim: async () => { b.controlled = true; }, matchAll: async () => b.pages.map((p) => ({ url: p.url, postMessage: (_m: unknown, t: MessagePort[]) => { if (!p.asleep) t[0].postMessage(p.build); } })) },
      skipWaiting: async () => { await b.activateWaiting(); },
      addEventListener: (t: string, f: (e: unknown) => void) => { this.on[t] = f; },
    };
    vm.runInNewContext(build.sw, {
      self, caches: b.caches, fetch: b.site.fetch, URL, Response, Headers, MessageChannel, console,
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms / SPEED), clearTimeout,
    });
  }
  async fire(type: string, extra: object = {}): Promise<unknown> {
    let out: Promise<unknown> = Promise.resolve(), answered = false;
    const waits: Promise<unknown>[] = [];
    this.on[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => { answered = true; out = Promise.resolve(p); }, ...extra });
    await Promise.all(waits);
    return answered ? out : undefined;
  }
  postMessage(data: unknown, ports: MessagePort[] = []): Promise<unknown> { return this.fire('message', { data, ports }); }
}

class Browser {
  caches = new FakeCaches();
  pages: Page[] = [];
  active: Worker_ | null = null;
  controlled = false;
  reg: { scope: string; waiting: Worker_ | null; installing: Worker_ | null };
  constructor(public site: Site) { this.reg = { scope: site.base, waiting: null, installing: null }; }
  /** register() / update(): fetch sw.js, install it when it is new. */
  async update(): Promise<'same' | 'installed' | 'failed' | 'offline'> {
    if (!this.site.online) return 'offline';
    const b = this.site.build;
    if (b.sw === (this.reg.waiting ?? this.active)?.build.sw) return 'same';
    const w = new Worker_(this, b);
    this.reg.installing = w;
    try { await w.fire('install'); } catch { this.reg.installing = null; return 'failed'; }
    this.reg.installing = null;
    this.reg.waiting = w;
    if (!this.active) await this.activateWaiting();
    return 'installed';
  }
  async activateWaiting(): Promise<void> {
    if (!this.reg.waiting) return;
    this.active = this.reg.waiting; this.reg.waiting = null;
    await this.active.fire('activate');
    await settle();
  }
  request(rel: string, o: { mode?: string; method?: string; headers?: Record<string, string>; abs?: boolean } = {}): Promise<Response | undefined> {
    const url = o.abs ? rel : this.site.base + rel;
    return this.active!.fire('fetch', { request: { url, mode: o.mode ?? 'no-cors', method: o.method ?? 'GET', headers: new Headers(o.headers) } }) as Promise<Response | undefined>;
  }
  async open(rel = ''): Promise<string> { const r = await this.request(rel, { mode: 'navigate' }); return r!.text(); }
}
const settle = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));
const text = async (r: Promise<Response | undefined>): Promise<string | undefined> => (await r)?.text();
const shells = async (b: Browser): Promise<string[]> => (await b.caches.keys()).filter((k) => k.includes(':build:')).map((k) => k.split(':build:')[1]).sort();

let n = 0;
async function test(name: string, f: () => Promise<void>): Promise<void> { await f(); n++; console.log(`ok   ${name}`); }

const v1 = makeBuild('b1', 1000, 'AAA'), v2 = makeBuild('b2', 2000, 'BBB');
const PAGES = 'https://someone.github.io/MC_web/';

for (const base of [PAGES, 'http://localhost:8080/', 'https://example.com/a/b/']) {
  await test(`first visit, then offline (${base})`, async () => {
    const site = new Site(base, v1), b = new Browser(site);
    assert.equal(await b.update(), 'installed');
    assert.ok(b.controlled, 'the first page is taken over');
    site.online = false;
    assert.match(await b.open(), /AAA/);
    assert.match(await b.open('index.html'), /AAA/);
    assert.match(await b.open('?server=wss://x.example'), /AAA/);
    assert.equal(await text(b.request('assets/index-AAA.js')), 'js AAA');
    assert.equal(await text(b.request('assets/worker-AAA.js')), 'worker AAA');
    assert.equal(await text(b.request('manifest.webmanifest')), 'manifest b1');
  });
}

await test('leaves other traffic alone', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.log = [];
  assert.equal(await b.request('https://other.example/x.js', { abs: true }), undefined);
  assert.equal(await b.request('https://someone.github.io/other/', { abs: true, mode: 'navigate' }), undefined);
  assert.equal(await b.request('status'), undefined);
  assert.equal(await b.request('status', { mode: 'navigate' }), undefined);
  assert.equal(await b.request('assets/index-AAA.js', { method: 'POST' }), undefined);
  assert.equal(await b.request(AUDIO[0], { headers: { range: 'bytes=0-1' } }), undefined);
  assert.equal(await b.request('screenshot.jpeg'), undefined);
  assert.equal(await b.request('sw.js'), undefined);
  assert.deepEqual(site.log, []);
});

await test('other projects on the same origin keep their caches', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.caches.open('voxelcraft:/other/:build:zzz'); await b.caches.open('blog-v3');
  await b.update(); site.build = v2; await b.update(); await b.activateWaiting();
  const k = await b.caches.keys();
  assert.ok(k.includes('voxelcraft:/other/:build:zzz') && k.includes('blog-v3'));
});

await test('the old world in old/ and the game around it never mix', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site), old = new Site(`${PAGES}old/`, makeBuild('o1', 500, 'OLD')), o = new Browser(old);
  o.caches = b.caches;
  await b.update(); site.log = [];
  // the game's worker lets everything of the folder pass
  for (const [u, mode] of [['old/', 'navigate'], ['old/index.html', 'navigate'], ['old/assets/index-OLD.js', 'no-cors'], [`old/${AUDIO[0]}`, 'no-cors'], ['old/manifest.webmanifest', 'no-cors']]) assert.equal(await b.request(u, { mode }), undefined, u);
  assert.deepEqual(site.log, []);
  await o.update(); site.build = v2; await b.update(); await b.activateWaiting(); await settle();
  site.online = old.online = false;
  assert.match(await b.open(), /BBB/); assert.match(await o.open(), /OLD/); assert.match(await o.open('index.html'), /OLD/);
  assert.equal(await text(o.request('assets/index-OLD.js')), 'js OLD');
  // the way back is a page the game's own worker answers, not the old one's
  assert.equal(await o.request(`${PAGES}index.html`, { abs: true, mode: 'navigate' }), undefined); assert.match(await b.open('index.html'), /BBB/);
});

await test('music: stored on first use, the rest on request, played offline', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  assert.equal(await text(b.request(AUDIO[0])), `mp3 ${AUDIO[0]}`);
  const ch = new MessageChannel();
  const said = new Promise((r) => { ch.port1.onmessage = (e) => { ch.port1.close(); r(e.data); }; });
  await b.active!.postMessage({ type: 'fill' }, [ch.port2 as unknown as MessagePort]);
  assert.equal(await said, 0, 'nothing missing');
  site.online = false;
  for (const a of AUDIO) assert.equal(await text(b.request(a)), `mp3 ${a}`);
});

await test('music plays even when storage is full', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  b.caches.room = 0;
  assert.equal(await text(b.request(AUDIO[0])), `mp3 ${AUDIO[0]}`);
  await b.active!.postMessage({ type: 'fill' });
});

await test('update while a page is open: old files stay until that page is gone', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  b.pages = [{ url: PAGES, build: 'b1' }];
  site.build = v2;
  assert.equal(await b.update(), 'installed');
  assert.ok(b.reg.waiting && b.active!.build === v1, 'the new one waits');
  assert.equal(await text(b.request('assets/worker-AAA.js')), 'worker AAA');
  assert.deepEqual(await shells(b), ['b1', 'b2']);
  // the old worker tidying up must not throw away what the new one just stored
  await b.active!.postMessage({ type: 'tidy' });
  assert.deepEqual(await shells(b), ['b1', 'b2']);
  // applied from another tab: this page keeps finding its own files (the site no longer has them)
  await b.reg.waiting!.postMessage({ type: 'apply' });
  assert.equal(b.active!.build, v2);
  assert.equal(await text(b.request('assets/worker-AAA.js')), 'worker AAA');
  assert.deepEqual(await shells(b), ['b1', 'b2']);
  // a sleeping tab doesn't answer: nothing is thrown away on a guess
  b.pages = [{ url: PAGES, build: 'b1', asleep: true }];
  await b.active!.postMessage({ type: 'tidy' });
  assert.deepEqual(await shells(b), ['b1', 'b2']);
  // reloaded: the old set goes
  b.pages = [{ url: PAGES, build: 'b2' }];
  await b.active!.postMessage({ type: 'tidy' });
  assert.deepEqual(await shells(b), ['b2']);
  site.online = false;
  assert.match(await b.open(), /BBB/);
  assert.equal(await text(b.request('assets/index-BBB.js')), 'js BBB');
});

await test('an update reuses the files that did not change, music included', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update(); await b.active!.postMessage({ type: 'fill' });
  site.build = v2; site.log = [];
  await b.update(); await b.activateWaiting();
  assert.ok(!site.log.some((u) => /three-same|audio/.test(u)), site.log.join());
  site.online = false;
  assert.equal(await text(b.request('assets/three-same.js')), 'three');
  assert.equal(await text(b.request(AUDIO[2])), `mp3 ${AUDIO[2]}`);
});

await test('a half-failed update changes nothing, and the next try succeeds', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.build = v2; site.broken.add('assets/worker-BBB.js');
  assert.equal(await b.update(), 'failed');
  assert.deepEqual(await shells(b), ['b1']);
  site.online = false;
  assert.match(await b.open(), /AAA/);
  assert.equal(await text(b.request('assets/index-AAA.js')), 'js AAA');
  site.online = true; site.broken.clear();
  assert.equal(await b.update(), 'installed');
});

await test('no room for the update: the old version stays whole', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.build = v2; b.caches.room = 2;
  assert.equal(await b.update(), 'failed');
  assert.deepEqual(await shells(b), ['b1']);
  site.online = false;
  assert.match(await b.open(), /AAA/);
});

await test('no room on the first visit: the game still runs online', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  b.caches.room = 1;
  assert.equal(await b.update(), 'failed');
  assert.deepEqual(await shells(b), []);
});

await test('the CDN still has the old page: asks past it, and never mixes', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.build = v2; site.stalePage = v1;
  assert.equal(await b.update(), 'installed');
  await b.activateWaiting();
  assert.match(await b.open(), /BBB/, 'a stale page is not shown once the newer one is stored');
  site.online = false;
  assert.match(await b.open(), /BBB/);
});

await test('a newer page than the worker is shown at once', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.build = v2; // deployed, but the worker hasn't checked yet
  assert.match(await b.open(), /BBB/);
  assert.equal(await text(b.request('assets/index-BBB.js')), 'js BBB');
});

await test('a slow network falls back to the stored page; a failing one too', async () => {
  const site = new Site(PAGES, v1), b = new Browser(site);
  await b.update();
  site.delay = 400;
  const t = Date.now();
  assert.match(await b.open(), /AAA/);
  assert.ok(Date.now() - t < 300, 'did not wait for the network');
  site.delay = 0; site.broken.add('./');
  assert.match(await b.open(), /AAA/);
});

// --- the page's side (src/offline/offline.ts) ------------------------------------------
type Side = { adopt(): Promise<boolean>; start(): Promise<void>; restart(): void; state: string; updateReady: boolean; idle: () => boolean };
const pageCode = esbuild.buildSync({ entryPoints: [path.join(root, 'src/offline/offline.ts')], bundle: true, write: false, format: 'cjs', define: { 'import.meta.env': '{"PROD":true,"BASE_URL":"./"}' } }).outputFiles[0].text;

/** A page of build `mine`, with workers of the given "build@time". */
function openPage(mine: string, w: { active?: string; waiting?: string }, session = new Map<string, string>(), secure = true): { side: Side; log: string[] } {
  const log: string[] = [], heard = new Map<string, () => void>();
  const worker = (id: string): object => ({ state: 'installed', addEventListener() {}, postMessage(m: { type: string }, ports?: MessagePort[]) { log.push(`${id.split('@')[0]}:${m.type}`); if (m.type === 'build') ports![0].postMessage(id); if (m.type === 'apply') heard.get('controllerchange')?.(); } });
  const reg = { active: w.active ? worker(w.active) : null, waiting: w.waiting ? worker(w.waiting) : null, installing: null, addEventListener() {}, update: async () => {} };
  const container = { getRegistration: async () => (w.active ? reg : undefined), register: async (u: string) => { log.push(`register ${u}`); reg.active ??= worker(`${mine}`) as never; return reg; }, ready: Promise.resolve(reg), startMessages() {}, addEventListener: (t: string, f: () => void) => { heard.set(t, f); } };
  const module = { exports: {} as { offline: Side } };
  vm.runInNewContext(pageCode, {
    module, exports: module.exports, console, MessageChannel, Promise, Date, setInterval: () => 0, clearTimeout, setTimeout: (f: () => void, ms: number) => (ms >= 3000 ? 0 : setTimeout(f, ms)),
    navigator: { serviceWorker: container, onLine: true }, window: { isSecureContext: secure },
    document: { querySelector: () => ({ getAttribute: () => mine }), addEventListener() {}, hidden: false },
    location: { reload: () => log.push('reload') }, sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => { session.set(k, v); } },
  });
  return { side: module.exports.offline, log };
}

await test('page: a complete newer version goes live on load, once', async () => {
  const session = new Map<string, string>();
  const a = openPage('b1@1000', { active: 'b1@1000', waiting: 'b2@2000' }, session);
  assert.equal(await a.side.adopt(), true);
  assert.deepEqual(a.log, ['b2:build', 'b2:apply', 'reload']);
  const b = openPage('b1@1000', { active: 'b1@1000', waiting: 'b2@2000' }, session);
  assert.equal(await b.side.adopt(), false, 'no reload loop when it did not take');
  assert.ok(!b.log.includes('reload'));
});

await test('page: already the new version, or nothing waiting: no reload', async () => {
  const a = openPage('b2@2000', { active: 'b1@1000', waiting: 'b2@2000' });
  assert.equal(await a.side.adopt(), false);
  assert.deepEqual(a.log, ['b2:build', 'b2:apply']);
  assert.equal(await openPage('b1@1000', { active: 'b1@1000' }).side.adopt(), false);
  assert.equal(await openPage('b3@3000', { active: 'b1@1000', waiting: 'b2@2000' }).side.adopt(), false, 'never back to an older one');
});

await test('page: the note shows for a newer version only, and nothing restarts by itself', async () => {
  const ready = async (mine: string, w: { active?: string; waiting?: string }): Promise<boolean> => {
    const p = openPage(mine, w); await p.side.start(); await settle();
    assert.equal(p.side.state, 'ready'); assert.ok(!p.log.includes('reload'));
    return p.side.updateReady;
  };
  assert.equal(await ready('b1@1000', { active: 'b1@1000', waiting: 'b2@2000' }), true);
  assert.equal(await ready('b1@1000', { active: 'b2@2000' }), true, 'another tab switched');
  assert.equal(await ready('b1@1000', { active: 'b1@1000' }), false);
  assert.equal(await ready('b3@3000', { active: 'b2@2000' }), false);
  assert.equal(await ready('b1@1000', {}), false, 'the first visit');
});

await test('page: over plain http there is no worker', async () => {
  const p = openPage('b1@1000', {}, new Map(), false);
  await p.side.start();
  assert.equal(p.side.state, 'off'); assert.deepEqual(p.log, []);
});

console.log(`offline: ${n} checks passed`);
process.exit(0);
