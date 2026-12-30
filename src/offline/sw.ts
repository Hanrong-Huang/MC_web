// The service worker: after one visit the game opens and single player runs
// with no network. Compiled on its own by scripts/vite-platform.ts, which also
// writes the list of files (__SW__) into it; the page's side is offline.ts.
//
// How a version stays whole. Every build has its own cache, filled completely
// before the worker counts as installed, so a half-downloaded update never
// shows: the old set keeps serving. Code files carry a hash in their name, so
// one build can't pick up another's. A page still running an older build keeps
// that build's cache alive until it is gone.
//
//   the page itself   network first (2.5 s, then the stored one)
//   the build's files stored copy first
//   music samples     stored on first use; the page asks for the rest when idle
//   anything else     untouched: other sites, WebSockets, /status, downloads

interface Config {
  /** this build */
  build: string;
  /** when its commit was made (s), to tell a stale copy of the page from a newer one */
  time: number;
  /** every file of the build a player needs, relative to the worker; "./" is the page */
  shell: string[];
  /** the music samples and a name for that set, kept across builds */
  audio: string[];
  audioSet: string;
}
declare const __SW__: Config;

interface Ext extends Event { waitUntil(p: Promise<unknown>): void }
interface Fetching extends Ext { request: Request; respondWith(r: Promise<Response> | Response): void }
interface Msg extends Ext { data: unknown; ports: readonly MessagePort[] }
interface Client { url: string; postMessage(m: unknown, transfer?: Transferable[]): void }
interface Scope {
  registration: { scope: string; waiting: ServiceWorker | null; installing: ServiceWorker | null };
  clients: { claim(): Promise<void>; matchAll(o: { type: 'window'; includeUncontrolled: boolean }): Promise<Client[]> };
  skipWaiting(): Promise<void>;
  addEventListener(t: 'install' | 'activate', f: (e: Ext) => void): void;
  addEventListener(t: 'fetch', f: (e: Fetching) => void): void;
  addEventListener(t: 'message', f: (e: Msg) => void): void;
}

const sw = self as unknown as Scope;
const { build, time, shell, audio, audioSet } = __SW__;
const SCOPE = sw.registration.scope;
// one origin can hold several copies (and other projects): name ours by path
const MINE = `voxelcraft:${new URL(SCOPE).pathname}:`;
const SHELL = `${MINE}build:${build}`;
const AUDIO = `${MINE}audio:${audioSet}`;
const PAGE = SCOPE;
const PAGE_WAIT = 2500;

const url = (rel: string): string => new URL(rel, SCOPE).href;
const shellUrls = new Set(shell.map(url));
const audioUrls = new Set(audio.map(url));
/** file names with a content hash never change, so any stored copy is right */
const hashed = (u: string): boolean => u.startsWith(`${SCOPE}assets/`);

/** Which build a page's HTML belongs to (vite-platform.ts writes the tag). */
function pageBuild(html: string): { build: string; time: number } | null {
  const m = /<meta name="build" content="([^"@]+)@(\d+)"/.exec(html);
  return m ? { build: m[1], time: Number(m[2]) } : null;
}

async function ours(prefix: string): Promise<string[]> {
  return (await caches.keys()).filter((k) => k.startsWith(prefix));
}

/** A stored copy from this build, else (hashed names only) from another one. */
async function stored(u: string): Promise<Response | undefined> {
  const own = await (await caches.open(SHELL)).match(u, { ignoreVary: true });
  if (own || !hashed(u)) return own;
  for (const k of await ours(`${MINE}build:`)) {
    const hit = await (await caches.open(k)).match(u, { ignoreVary: true });
    if (hit) return hit;
  }
  return undefined;
}

// --- install -------------------------------------------------------------------------

/** The page for exactly this build. A CDN can still hold the previous one for
 *  a few minutes after a deploy; then ask past it, and give up if that fails
 *  (the browser tries the whole install again later). */
async function freshPage(): Promise<Response> {
  for (const u of [PAGE, `${PAGE}?build=${build}`]) {
    const res = await fetch(u, { cache: 'no-cache', credentials: 'same-origin' });
    if (!res.ok) continue;
    const html = await res.text();
    // rebuilt, so a redirect on the way doesn't make it unusable for a navigation
    if (pageBuild(html)?.build === build) return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  throw new Error('the page of this build is not out yet');
}

async function install(): Promise<void> {
  const had = await caches.has(SHELL);
  const cache = await caches.open(SHELL);
  try {
    const rest = shell.filter((f) => f !== './').map(url);
    let next = 0;
    // a few at a time: phones drop connections when asked for everything at once
    const lane = async (): Promise<void> => {
      while (next < rest.length) {
        const u = rest[next++];
        const kept = hashed(u) ? await stored(u) : undefined;
        if (kept) { if (!(await cache.match(u))) await cache.put(u, kept); continue; }
        const res = await fetch(u, { cache: hashed(u) ? 'default' : 'no-cache', credentials: 'same-origin' });
        if (!res.ok || res.redirected) throw new Error(`${res.status} ${u}`);
        await cache.put(u, res);
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
    await cache.put(PAGE, await freshPage()); // last: with it the set is complete
  } catch (err) {
    if (!had) await caches.delete(SHELL);
    throw err;
  }
}

// --- which builds are still in use ---------------------------------------------------------

/** Ask every open page which build it runs; null = one didn't say (asleep). */
async function buildsInUse(): Promise<Set<string> | null> {
  const pages = (await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(SCOPE));
  const answers = await Promise.all(pages.map((c) => new Promise<string | null>((done) => {
    const ch = new MessageChannel();
    const give = (v: string | null): void => { clearTimeout(t); ch.port1.close(); done(v); };
    const t = setTimeout(() => give(null), 3000);
    ch.port1.onmessage = (e: MessageEvent) => give(typeof e.data === 'string' ? e.data : null);
    c.postMessage({ type: 'which-build' }, [ch.port2]);
  })));
  return answers.includes(null) ? null : new Set(answers as string[]);
}

async function tidy(): Promise<void> {
  for (const k of await ours(`${MINE}audio:`)) if (k !== AUDIO) await caches.delete(k);
  const old = (await ours(`${MINE}build:`)).filter((k) => k !== SHELL);
  if (!old.length) return;
  const next = await nextBuild();
  const used = await buildsInUse();
  if (!used || next === null) return; // someone didn't answer: next time
  for (const k of old) {
    const b = k.slice(`${MINE}build:`.length);
    if (!used.has(b) && b !== next) await caches.delete(k);
  }
}

/** The build a newer worker is fetching or holding ready ('' = no such worker,
 *  null = it didn't say). */
async function nextBuild(): Promise<string | null> {
  const w = sw.registration.waiting ?? sw.registration.installing;
  if (!w) return '';
  return new Promise((done) => {
    const ch = new MessageChannel();
    const give = (v: string | null): void => { clearTimeout(t); ch.port1.close(); done(v); };
    const t = setTimeout(() => give(null), 3000);
    ch.port1.onmessage = (e: MessageEvent) => give(String(e.data).split('@')[0]);
    w.postMessage({ type: 'build' }, [ch.port2]);
  });
}

// --- music ---------------------------------------------------------------------------------

async function sample(req: Request): Promise<Response> {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(req.url, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) await cache.put(req.url, res.clone()).catch(() => { /* full: it plays anyway */ });
  return res;
}

/** Store whatever samples are missing, one after the other. */
let filling: Promise<number> | null = null;
function fillAudio(): Promise<number> {
  return (filling ??= (async () => {
    const cache = await caches.open(AUDIO);
    let missing = 0;
    for (const u of audioUrls) {
      if (await cache.match(u, { ignoreVary: true })) continue;
      try {
        const res = await fetch(u, { credentials: 'same-origin' });
        if (res.status !== 200) { missing++; continue; }
        await cache.put(u, res);
      } catch { missing = audioUrls.size; break; } // offline or full: another day
    }
    return missing;
  })().finally(() => { filling = null; }));
}

// --- serving ---------------------------------------------------------------------------------

async function page(req: Request): Promise<Response> {
  const kept = (): Promise<Response | undefined> => stored(PAGE);
  // `no-cache`: GitHub Pages lets browsers reuse the page for ten minutes, and
  // a new version should show up on the first reload
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' });
  net.catch(() => { /* handled below, or too late to matter */ });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((r) => { timer = setTimeout(() => r(null), PAGE_WAIT); });
  try {
    const res = await Promise.race([net, slow]);
    if (!res) return (await kept()) ?? await net;
    if (res.status >= 500 || res.status === 404) return (await kept()) ?? res;
    if (res.ok && time && /html/.test(res.headers.get('content-type') ?? '')) {
      // an old copy out of a CDN, whose files may be gone already?
      const at = pageBuild(await res.clone().text());
      if (at && at.time && at.time < time) return (await kept()) ?? res;
    }
    return res;
  } catch (err) {
    const k = await kept();
    if (k) return k;
    throw err;
  } finally { clearTimeout(timer); }
}

async function file(req: Request): Promise<Response> {
  return (await stored(req.url)) ?? fetch(req);
}

// --- events ------------------------------------------------------------------------------------

sw.addEventListener('install', (e) => e.waitUntil(install()));
sw.addEventListener('activate', (e) => {
  // the first visit counts too: take that page over so its samples get stored
  e.waitUntil(sw.clients.claim().then(() => { void tidy(); }));
});

sw.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE) || req.headers.has('range')) return;
  const bare = req.url.replace(/[?#].*$/, '');
  if (req.mode === 'navigate') {
    if (bare === SCOPE || bare === `${SCOPE}index.html`) e.respondWith(page(req));
    return;
  }
  if (audioUrls.has(bare)) e.respondWith(sample(req));
  else if (hashed(bare) || (shellUrls.has(bare) && bare !== SCOPE)) e.respondWith(file(req));
});

sw.addEventListener('message', (e) => {
  const m = e.data as { type?: string } | null;
  const reply = e.ports[0];
  if (m?.type === 'build') reply?.postMessage(`${build}@${time}`);
  else if (m?.type === 'apply') e.waitUntil(sw.skipWaiting());
  else if (m?.type === 'tidy') e.waitUntil(tidy());
  else if (m?.type === 'fill') e.waitUntil(fillAudio().then((missing) => reply?.postMessage(missing), () => reply?.postMessage(-1)));
});
