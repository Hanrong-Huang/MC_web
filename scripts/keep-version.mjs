// Keeps one version playable for good:
//   node scripts/keep-version.mjs <built dir> <tag> "<title>" [--offline]
//
// Every kept version opens from the same web address as the others, so they
// would share one browser storage. This gives the built copy storage of its
// own, before any of the game runs: each name it stores under (worlds,
// settings, caches) gets the version's tag in front. An old version can't see,
// change or upgrade what a newer one keeps. It also plays alone, without any
// server. Its service worker goes too, unless --offline keeps it: that is for
// the old world (public/old), whose worker knows its own folder only.
//
// The game's own files are not touched, only index.html and the manifest of
// the built copy.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), offline = args.includes('--offline'), [dir, tag, title] = args.filter((a) => a !== '--offline');
if (!dir || !/^[\w.-]+$/.test(tag ?? '')) { console.error('node scripts/keep-version.mjs <built dir> <tag> "<title>" [--offline]'); process.exit(1); }

/** Runs in the page, first of all. */
function apart(mark, offline) {
  const own = (n) => mark + n;
  // localStorage and sessionStorage: the same object to the game, other names underneath
  for (const kind of ['localStorage', 'sessionStorage']) {
    let real = null;
    try { real = window[kind]; } catch { continue; } // storage blocked: the game copes with that itself
    const names = () => Object.keys(real).filter((k) => k.startsWith(mark)).map((k) => k.slice(mark.length));
    const api = {
      getItem: (k) => real.getItem(own(k)), setItem: (k, v) => real.setItem(own(k), v), removeItem: (k) => real.removeItem(own(k)),
      key: (i) => names()[i] ?? null, clear: () => names().forEach((k) => real.removeItem(own(k))),
    };
    const store = new Proxy({}, {
      get: (_, k) => (typeof k !== 'string' ? undefined : k === 'length' ? names().length : Object.hasOwn(api, k) ? api[k] : api.getItem(k) ?? undefined),
      set: (_, k, v) => { api.setItem(k, v); return true; },
      deleteProperty: (_, k) => { api.removeItem(k); return true; },
      has: (_, k) => Object.hasOwn(api, k) || api.getItem(k) !== null,
      ownKeys: () => names(),
      getOwnPropertyDescriptor: (_, k) => { const v = api.getItem(k); return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true }; },
    });
    Object.defineProperty(window, kind, { configurable: true, get: () => store });
    // (one thing is looked at once, never written: the language chosen in the newer game)
    const lang = 'harocraft.lang', chosen = kind === 'localStorage' && real.getItem(own(lang)) === null && real.getItem(lang);
    if (chosen) try { real.setItem(own(lang), chosen); } catch { /* full: it asks the browser */ }
  }
  // the worlds
  const P = window.IDBFactory && IDBFactory.prototype;
  if (P) {
    const { open, deleteDatabase, databases } = P;
    P.open = function (n, ...v) { return open.call(this, own(n), ...v); };
    P.deleteDatabase = function (n) { return deleteDatabase.call(this, own(n)); };
    if (databases) P.databases = async function () { return (await databases.call(this)).filter((d) => d.name.startsWith(mark)).map((d) => ({ ...d, name: d.name.slice(mark.length) })); };
  }
  const C = window.CacheStorage && CacheStorage.prototype;
  if (C) {
    const { open, has, delete: del, keys } = C;
    C.open = function (n) { return open.call(this, own(n)); };
    C.has = function (n) { return has.call(this, own(n)); };
    C.delete = function (n) { return del.call(this, own(n)); };
    C.keys = async function () { return (await keys.call(this)).filter((k) => k.startsWith(mark)).map((k) => k.slice(mark.length)); };
  }
  if (!offline) try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: () => undefined }); } catch { /* there is none */ }
  // alone: nothing leaves for another address
  const away = (u) => { try { return new URL(u instanceof Request ? u.url : u, location.href).origin !== location.origin; } catch { return true; } };
  const real = window.fetch;
  window.fetch = function (u, o) { return away(u) ? Promise.reject(new TypeError('This kept version plays offline only')) : real.call(window, u, o); };
  window.WebSocket = class { constructor() { throw new Error('This kept version plays offline only'); } };
}

const file = join(dir, 'index.html');
let html = readFileSync(file, 'utf8');
if (html.includes('data-kept=')) { console.error('this copy is kept already'); process.exit(1); }
const safe = String(title || tag).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
html = html
  .replace(/<head>/, () => `<head>\n    <script data-kept="${tag}">(${apart})(${JSON.stringify(`${tag}:`)}, ${offline})</script>`)
  .replace(/<title>[^<]*<\/title>/, () => `<title>${safe}</title>`)
  .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, (_, a) => a + safe);
writeFileSync(file, html);
const card = join(dir, 'manifest.webmanifest');
if (existsSync(card)) { const m = JSON.parse(readFileSync(card, 'utf8')); writeFileSync(card, JSON.stringify({ ...m, name: title || tag, short_name: title || tag }, null, 2)); }
if (!offline) rmSync(join(dir, 'sw.js'), { force: true });
console.log(`${dir}: kept as ${tag}`);
