// Multiplayer server for Node: serves the built game (dist/) over
// HTTP and runs one shared world (server/core.ts) over a WebSocket at /ws,
// saved as JSON in DATA_DIR. (worker/index.ts runs the same world core on
// Cloudflare instead.) See src/net/protocol.ts for the sync model.
//
//   npm run server                 # builds the client + server, then listens on :8080
//   PORT=9000 WORLD=castle npm run server
//
// Environment: PORT (8080), HOST (0.0.0.0), WORLD (world), SEED (random for a
// new world), MODE (survival | creative, for new players), DATA_DIR
// (server-data), STATIC_DIR (dist), MAX_PLAYERS (16), ADMIN_PASSWORD (for
// `/login`; a random one is made and printed at start when unset),
// TRUST_PROXY=1 (behind a tunnel or reverse proxy: take players' addresses from
// its headers, for bans and wrong-password locks).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { DEFAULT_PORT, type CellState, type EntState, type PlayerSave } from '../src/net/protocol';
import { randomBytes, webcrypto } from 'node:crypto';
import { GAME } from '../src/brand';
import { WorldCore, newWorld, parseSeed, type WorldData } from './core';
import { assemble, meta1, meta2, type Meta1, type Meta2 } from './storage';
import { cleanIp } from './limits';
import type { Account } from './accounts';

// (Node 18 has WebCrypto, but not as a global)
(globalThis as { crypto?: unknown }).crypto ??= webcrypto;

const PORT = Number(process.env.PORT ?? DEFAULT_PORT);
const HOST = process.env.HOST ?? '0.0.0.0';
const WORLD = (process.env.WORLD ?? 'world').replace(/[^a-z0-9_-]/gi, '_');
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'server-data');
const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? 'dist');
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS ?? 16);

// --- world file -------------------------------------------------------------------

/** Stays version 1: everything newer is optional and lives beside the old fields. */
interface WorldFile extends Meta1 {
  version: 1;
  cells: Record<string, CellState>;
  players: Record<string, PlayerSave>;
  more?: Meta2;
  accounts?: Record<string, Account>;
  vehicles?: Record<string, EntState>;
}

const worldPath = path.join(DATA_DIR, `${WORLD}.json`);

function loadWorld(): WorldData {
  let text: string;
  try { text = fs.readFileSync(worldPath, 'utf8'); } catch {
    return newWorld(parseSeed(process.env.SEED), process.env.MODE === 'creative' ? 'creative' : 'survival');
  }
  // a file that is there but can't be read is never replaced by a new world
  const w = JSON.parse(text) as WorldFile;
  if (typeof w.seed !== 'number' || !w.cells || !w.players) throw new Error(`${worldPath} is not a world file. Move it away to start a new world.`);
  if (!w.more) {
    // first start of this version with an older world: keep a copy as it was
    const copy = `${worldPath}.before-accounts`;
    if (!fs.existsSync(copy)) { fs.writeFileSync(copy, text); console.log(`Kept a copy of the older world file: ${copy}`); }
  }
  return assemble(w, w.more, {
    cells: new Map(Object.entries(w.cells)), players: new Map(Object.entries(w.players)),
    accounts: new Map(Object.entries(w.accounts ?? {})), vehicles: new Map(Object.entries(w.vehicles ?? {})),
  });
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || randomBytes(6).toString('base64url');
const core = new WorldCore(loadWorld(), { world: WORLD, maxPlayers: MAX_PLAYERS, adminPassword: ADMIN_PASSWORD, log: (l) => console.log(l) });

function saveWorld(force = false): void {
  if (!core.dirty && !force) { core.stored(); return; }
  const w = core.data;
  const file: WorldFile = {
    version: 1, ...meta1(w),
    cells: Object.fromEntries(w.cells), players: Object.fromEntries(w.players),
    more: meta2(w), accounts: Object.fromEntries(w.accounts), vehicles: Object.fromEntries(w.vehicles),
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${worldPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(file), { mode: 0o600 }); // (password hashes are in it)
  fs.renameSync(tmp, worldPath);
  core.stored();
}

// --- HTTP (static client) ---------------------------------------------------------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
};

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/status') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(core.status()));
    return;
  }
  if (url.pathname === '/name') {
    // the title screen asks while you type: is this a new name or somebody's?
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify(core.nameState((url.searchParams.get('n') ?? '').slice(0, 40))));
    return;
  }
  let rel: string;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(STATIC_DIR, rel);
  // stay inside STATIC_DIR (a bare prefix test would also admit a sibling like dist-server/)
  if (!file.startsWith(STATIC_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) {
      if (rel === '/index.html') {
        res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('The game client is not built yet: run `npm run build` (or use `npm run server`, which builds it).');
        return;
      }
      res.writeHead(404); res.end('Not found');
      return;
    }
    // files with a hash in their name never change; the page and sw.js must be
    // asked for anew every time, or players would keep an old version
    const cache = /[\\/]assets[\\/]/.test(rel) ? 'public, max-age=31536000, immutable' : /\.(html|js|webmanifest)$/.test(rel) ? 'no-cache' : 'public, max-age=3600';
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': cache });
    res.end(data);
  });
});

const TRUST_PROXY = process.env.TRUST_PROXY === '1';
function addressOf(req: http.IncomingMessage): string {
  const h = req.headers, via = h['cf-connecting-ip'] ?? h['x-forwarded-for'];
  return cleanIp((TRUST_PROXY && via ? String(via) : req.socket.remoteAddress) ?? '');
}

const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 2 * 1024 * 1024 });
wss.on('connection', (ws, req) => {
  const c = core.connect({
    send: (d) => ws.send(d),
    // a peer that is gone never answers the closing handshake: cut it after a moment
    close: () => { ws.close(); setTimeout(() => ws.terminate(), 2000).unref(); },
    get open() { return ws.readyState === WebSocket.OPEN; },
  }, addressOf(req));
  ws.on('message', (data) => core.message(c, data.toString()));
  ws.on('close', () => core.disconnect(c));
  ws.on('error', () => ws.close());
});

// --- clock + autosave -------------------------------------------------------------

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  core.tick((now - lastTick) / 1000);
  lastTick = now;
}, 1000);
// (clients keep what they changed until it is written, so this is what a crash can cost)
setInterval(() => saveWorld(), 15_000);

function shutdown(): void {
  saveWorld(true);
  console.log('World saved. Bye!');
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Windows has no SIGINT for child processes: a parent (the test harness) asks over IPC
process.on('message', (m) => { if (m === 'shutdown') shutdown(); });

httpServer.listen(PORT, HOST, () => {
  console.log(`${GAME} server — world "${WORLD}" (seed ${core.data.seed}, ${core.data.mode})`);
  console.log(`  play:   http://localhost:${PORT}/   (friends: http://<this machine's IP>:${PORT}/)`);
  console.log(`  data:   ${worldPath}`);
  console.log(`  admin:  type /login ${process.env.ADMIN_PASSWORD ? '<ADMIN_PASSWORD>' : ADMIN_PASSWORD} in chat`);
  if (!fs.existsSync(path.join(STATIC_DIR, 'index.html'))) console.log(`  note:   ${STATIC_DIR} has no index.html — run \`npm run build\` first`);
});
