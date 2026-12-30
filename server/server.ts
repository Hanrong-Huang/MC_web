// Multiplayer server for Node: serves the built game (dist/) over HTTP and
// runs its worlds (server/core.ts) over a WebSocket at /ws. The accounts and
// the list of worlds (server/directory.ts) are in DATA_DIR/server.json, each
// world in a file of its own in DATA_DIR/worlds. (worker/index.ts runs the same
// two on Cloudflare instead.) See src/net/protocol.ts for the sync model.
//
//   npm run server                 # builds the client + server, then listens on :8080
//   PORT=9000 npm run server
//
// Environment: PORT (8080), HOST (0.0.0.0), DATA_DIR (server-data), STATIC_DIR
// (dist), ADMIN_PASSWORD (for `/login`; a random one is made and printed at
// start when unset), MAX_PLAYERS (16, per world), MAX_WORLDS (100),
// WORLDS_PER_PLAYER (20), NEW_WORLDS (everyone | admins: who may make worlds),
// KEEP_DAYS (7: a deleted world can be brought back that long),
// TRUST_PROXY=1 (behind a tunnel or reverse proxy: take players' addresses from
// its headers, for bans and wrong-password locks). The world a new server
// starts with: WORLD_NAME (Main World), MODE (survival | creative), SEED (random).

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, webcrypto } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type { Text } from '../src/i18n/msg';
import { DEFAULT_PORT, type EndCode, type ServerInfo } from '../src/net/protocol';
import { GAME } from '../src/brand';
import type { Host, Socket } from './core';
import { Directory } from './directory';
import { FileStore, Worlds } from './worlds';
import { cleanIp } from './limits';

// (Node 18 has WebCrypto, but not as a global)
(globalThis as { crypto?: unknown }).crypto ??= webcrypto;

const num = (v: string | undefined, or: number): number => { const n = Number(v); return v && Number.isFinite(n) && n > 0 ? Math.floor(n) : or; };
const PORT = Number(process.env.PORT ?? DEFAULT_PORT);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'server-data');
const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? 'dist');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || randomBytes(6).toString('base64url');
const log = (line: string): void => console.log(line);

const store = new FileStore(path.join(DATA_DIR, 'server.json'));
const hostOf = (id: string): Host => ({
  presence: (names) => dir.presence(id, names),
  passwd: (name, old, pw, ip) => dir.passwd(name, old, pw, ip),
  resetPassword: (name) => dir.resetPassword(name),
  admin: (name, pw, ip) => dir.admin(name, pw, ip),
  adminOff: (name) => dir.adminOff(name),
  bar: (name, by, reason, on, ip) => dir.bar(name, by, reason, on, ip),
});
const worlds = new Worlds(path.join(DATA_DIR, 'worlds'), hostOf, log);
const dir: Directory = new Directory(store, worlds, {
  adminPassword: ADMIN_PASSWORD, create: process.env.NEW_WORLDS === 'admins' ? 'admins' : 'everyone',
  each: num(process.env.WORLDS_PER_PLAYER, 20), most: num(process.env.MAX_WORLDS, 100), maxPlayers: num(process.env.MAX_PLAYERS, 16),
  keepDays: Number(process.env.KEEP_DAYS) || 7,
  first: { name: process.env.WORLD_NAME ?? 'Main World', mode: process.env.MODE === 'creative' ? 'creative' : 'survival', ...(process.env.SEED ? { seed: process.env.SEED } : {}) },
  log,
});
store.save();

// --- HTTP (static client) ---------------------------------------------------------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
};

/** What the title screen asks: the worlds here, signing in, joining, making worlds ... */
async function answer(req: http.IncomingMessage, res: http.ServerResponse, url: URL): Promise<void> {
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'timing-allow-origin': '*', 'cache-control': 'no-store' };
  try {
    let text = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      text += part as string;
      if (text.length > 8192) { res.writeHead(413, headers); res.end(); req.destroy(); return; }
    }
    const r = await dir.api(req.method ?? 'GET', url.pathname, url.searchParams, text, addressOf(req));
    if (r && 'server' in r && /^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for'] && !req.headers['cf-connecting-ip']) {
      const lan = HOST === '0.0.0.0' || HOST === '::' ? lanAddresses()[0] : undefined;
      if (lan) (r.server as ServerInfo).lan = `http://${lan}:${PORT}/`;
    }
    res.writeHead(r ? 200 : 404, headers);
    res.end(JSON.stringify(r ?? { error: 'no', msg: 'Not found' }));
  } catch (err) {
    log(`[server] ${(err as Error).stack ?? String(err)}`);
    if (!res.headersSent) res.writeHead(200, headers);
    res.end(JSON.stringify({ error: 'busy', msg: 'The server could not do that. Try again in a moment.' }));
  }
}

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (req.method === 'POST' || ['/worlds', '/status', '/name'].includes(url.pathname)) { void answer(req, res, url); return; }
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
  const sock: Socket = {
    send: (d) => ws.send(d),
    // a peer that is gone never answers the closing handshake: cut it after a moment
    close: () => { ws.close(); setTimeout(() => ws.terminate(), 2000).unref(); },
    get open() { return ws.readyState === WebSocket.OPEN; },
  };
  const turnAway = (code: EndCode, msg: Text): void => { ws.send(JSON.stringify({ t: 'error', code, msg })); sock.close(); };
  ws.on('error', () => ws.close());
  const q = new URL(req.url ?? '/', 'http://x').searchParams, id = q.get('w'), ticket = q.get('t');
  if (!id || !ticket) { turnAway('version', 'The game has been updated. Reload the page to join.'); return; }
  // (what they say while the ticket is checked waits)
  const early: string[] = [];
  let say = (text: string): void => { if (early.length < 50) early.push(text); };
  let gone = (): void => {};
  ws.on('message', (data) => say(data.toString()));
  ws.on('close', () => gone());
  void dir.redeem(ticket, id).then((r) => {
    if (!sock.open) return;
    if ('code' in r) { turnAway(r.code, r.msg); return; }
    try {
      const c = worlds.enter(r.world, r.who, sock, addressOf(req));
      say = c.say;
      gone = c.gone;
    } catch (err) {
      log(`[worlds] ${r.world.name} can't be opened: ${String(err)}`);
      turnAway('broken', 'This world can\'t be opened right now. The other worlds are fine.');
      return;
    }
    for (const text of early.splice(0)) say(text);
  });
});

// --- clock + autosave -------------------------------------------------------------

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  worlds.tick((now - lastTick) / 1000);
  lastTick = now;
  // (clients keep what they changed until it is written, so this is what a crash can cost)
  worlds.saveAll(15_000);
  try { store.save(); } catch (err) { log(`[server] server.json could not be saved: ${String(err)}`); }
}, 1000);
void dir.purge();
setInterval(() => void dir.purge(), 60_000);

function shutdown(): void {
  worlds.saveAll(0);
  store.save();
  console.log('Worlds saved. Bye!');
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Windows has no SIGINT for child processes: a parent (the test harness) asks over IPC
process.on('message', (m) => { if (m === 'shutdown') shutdown(); });

/** This machine's addresses on the local network, the likeliest first. */
function lanAddresses(): string[] {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })));
  const rank = (a: { name: string; ip: string }): number => (/docker|veth|vbox|virtualbox|vmware|vmnet|hyper-v|wsl|tailscale|zerotier|tun|tap|utun/i.test(a.name) ? 10 : 0)
    + (a.ip.startsWith('192.168.') ? 0 : a.ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.ip) ? 2 : a.ip.startsWith('169.254.') ? 9 : 3);
  return all.sort((a, b) => rank(a) - rank(b)).map((a) => a.ip);
}

httpServer.listen(PORT, HOST, () => {
  const list = dir.list().worlds, port = PORT === 80 ? '' : `:${PORT}`;
  const lan = HOST === '0.0.0.0' || HOST === '::' ? lanAddresses() : [];
  console.log(`${GAME} server: ${list.length} world${list.length === 1 ? '' : 's'} (${list.slice(0, 5).map((w) => w.name).join(', ')}${list.length > 5 ? ', ...' : ''})`);
  console.log(`  you:      http://localhost${port}/`);
  if (lan.length) console.log(`  friends:  http://${lan[0]}${port}/   on the same Wi-Fi, in any browser${lan.length > 1 ? `   (or: ${lan.slice(1, 4).map((ip) => `http://${ip}${port}/`).join('  ')})` : ''}`);
  console.log(`  data:     ${DATA_DIR}`);
  console.log(`  admin:    type /login in the chat; the password is ${process.env.ADMIN_PASSWORD ? 'your ADMIN_PASSWORD' : ADMIN_PASSWORD}`);
  if (!fs.existsSync(path.join(STATIC_DIR, 'index.html'))) console.log(`  note:     ${STATIC_DIR} has no index.html: run \`npm run build\` first`);
});
