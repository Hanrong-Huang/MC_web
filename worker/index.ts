// Multiplayer on Cloudflare Workers, on the free plan. Two kinds of Durable
// Object, each with its own SQLite storage:
//
//   Directory  one for the server: accounts and the list of worlds
//              (server/directory.ts). It answers the title screen and is
//              asleep, costing nothing, the rest of the time.
//   World      one per world, running the shared world core (server/core.ts),
//              the same logic the Node server runs. It is only created when
//              somebody first plays there, runs while somebody is in it and
//              then sleeps (the day clock pauses).
//
// The Worker in front lets nobody reach a world without a ticket from the
// directory, so a world never has to check who somebody is, and one world
// failing, full or deleted is no other world's business.
//
// The game client itself stays on GitHub Pages; players join with the server
// address wss://<this worker's host> (the Pages build can bake that in as the
// official server, see VITE_MP_SERVER).

import { DurableObject } from 'cloudflare:workers';
import { WorldCore, newWorld, type Conn, type Host, type Person, type Who, type WorldData } from '../server/core';
import { Directory, type DirStore, type OpenWorld, type WorldRow } from '../server/directory';
import { assemble, boxOf, metaOf, packBox, unpackBox, type Meta } from '../server/storage';
import { cleanIp } from '../server/limits';
import type { Account } from '../server/accounts';
import type { Text } from '../src/i18n/msg';
import type { ApiError, CellState, EndCode, EntState, PlayerSave } from '../src/net/protocol';
import { GAME } from '../src/brand';

export interface Env {
  DIRECTORY: DurableObjectNamespace<DirectoryRoom>;
  WORLD: DurableObjectNamespace<World>;
  /** the world a new server starts with */
  WORLD_NAME?: string;
  SEED?: string;
  MODE?: string;
  MAX_PLAYERS?: string;
  MAX_WORLDS?: string;
  WORLDS_PER_PLAYER?: string;
  MAX_OPEN_WORLDS?: string;
  /** everyone | admins */
  NEW_WORLDS?: string;
  /** minutes without doing anything before a player leaves the world (0 = never) */
  AWAY_MINUTES?: string;
  /** how long a deleted world can be brought back */
  KEEP_DAYS?: string;
  /** secret: `/login` with it makes a player an admin of the server (wrangler secret put ADMIN_PASSWORD) */
  ADMIN_PASSWORD?: string;
}

/** Changed blocks one world may hold: they all have to fit in a Durable Object's
 *  128 MB of memory, and go to everyone who joins. */
const MAX_CELLS = 150_000;
const FLUSH_SECS = 10;
const HEADERS = { 'access-control-allow-origin': '*', 'timing-allow-origin': '*', 'cache-control': 'no-store' };
const BUSY: ApiError = { error: 'busy', msg: 'The server can\'t answer right now. Its free daily allowance may be used up: it starts again at midnight UTC.' };

/** What can be asked of the directory. (Plain data, so it arrives as it was sent; the platform's own types give up on texts inside texts.) */
type Desk = Pick<DirectoryRoom, 'api' | 'redeem' | 'presence' | 'passwd' | 'resetPassword' | 'admin' | 'adminOff' | 'bar'>;
const directory = (env: Env): Desk => env.DIRECTORY.get(env.DIRECTORY.idFromName('directory')) as unknown as Desk;
const worldOf = (env: Env, id: string): DurableObjectStub<World> => env.WORLD.get(env.WORLD.idFromName(id));
const num = (v: string | undefined, or: number): number => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : or; };

/** Take the socket only to say why not (a page can't read why an upgrade failed). */
function turnAway(code: EndCode, msg: Text): Response {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: 'error', code, msg }));
  server.close(1000, 'bye');
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), ip = cleanIp(req.headers.get('CF-Connecting-IP'));
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket upgrade', { status: 426 });
      const id = url.searchParams.get('w'), ticket = url.searchParams.get('t');
      if (!id || !ticket) return turnAway('version', 'The game has been updated. Reload the page to join.');
      try {
        const r = await directory(env).redeem(ticket, id);
        if ('code' in r) return turnAway(r.code, r.msg);
        const headers = new Headers({ Upgrade: 'websocket', 'x-player': encodeURIComponent(JSON.stringify({ ...r, ip })) });
        return await worldOf(env, id).fetch('https://world/ws', { headers });
      } catch (err) {
        console.error('could not open a world', id, err);
        return turnAway('broken', 'This world can\'t be opened right now. Try again later, or pick another one.');
      }
    }
    try {
      const text = req.method === 'POST' ? await body(req) : '';
      const answer = text === null ? null : await directory(env).api(req.method, url.pathname, url.search, text, ip);
      if (answer) return new Response(answer, { headers: { ...HEADERS, 'content-type': 'application/json' } });
    } catch (err) {
      console.error('the directory failed', err);
      return Response.json(BUSY, { headers: HEADERS });
    }
    return new Response(
      `${GAME} multiplayer server.\n\nIn the game, choose Multiplayer, Servers, Add Server and enter:\n  wss://${url.host}\n`,
      { status: url.pathname === '/' ? 200 : 404, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } },
    );
  },
} satisfies ExportedHandler<Env>;

/** A request's text, or null when it is far too long to be ours. */
async function body(req: Request): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > 8192) return null;
  const text = await req.text();
  return text.length > 8192 ? null : text;
}

const table = (sql: SqlStorage, name: string): void => { sql.exec(`CREATE TABLE IF NOT EXISTS ${name} (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`); };
const keep = (sql: SqlStorage, name: string, k: string, v: unknown): void => { sql.exec(`INSERT OR REPLACE INTO ${name} (k, v) VALUES (?, ?)`, k, typeof v === 'string' ? v : JSON.stringify(v)); };
const get = <T>(sql: SqlStorage, name: string, k: string): T | undefined => {
  const row = sql.exec<{ v: string }>(`SELECT v FROM ${name} WHERE k = ?`, k).toArray()[0];
  return row ? JSON.parse(row.v) as T : undefined;
};

// --- the directory --------------------------------------------------------------------------

export class DirectoryRoom extends DurableObject<Env> {
  private dir: Directory;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    for (const t of ['accounts', 'worlds', 'notes']) table(sql, t);
    const store: DirStore = {
      // (looked up one by one: accounts can be many, and each row read counts)
      account: (key) => get<Account>(sql, 'accounts', key),
      putAccount: (key, a) => keep(sql, 'accounts', key, a),
      worlds: () => sql.exec<{ v: string }>('SELECT v FROM worlds').toArray().map((r) => JSON.parse(r.v) as WorldRow),
      putWorld: (w) => keep(sql, 'worlds', w.id, w),
      dropWorld: (id) => { sql.exec('DELETE FROM worlds WHERE k = ?', id); },
      note: (key) => get(sql, 'notes', key),
      putNote: (key, value) => keep(sql, 'notes', key, value),
    };
    const most = Math.max(1, num(env.MAX_WORLDS, 100));
    this.dir = new Directory(store, {
      settings: (w) => worldOf(env, w.id).settings(w),
      close: (id, code, msg) => worldOf(env, id).shut(code, msg),
      purge: (id) => worldOf(env, id).purge(),
      kick: (id, name, msg) => worldOf(env, id).kick(name, msg),
    }, {
      create: env.NEW_WORLDS === 'admins' ? 'admins' : 'everyone',
      each: num(env.WORLDS_PER_PLAYER, 3), most, maxPlayers: Math.max(1, num(env.MAX_PLAYERS, 16)), keepDays: num(env.KEEP_DAYS, 7), maxOpen: num(env.MAX_OPEN_WORLDS, 12),
      first: { name: env.WORLD_NAME ?? 'Main World', mode: env.MODE === 'creative' ? 'creative' : 'survival', ...(env.SEED ? { seed: env.SEED } : {}) },
      ...(env.ADMIN_PASSWORD ? { adminPassword: env.ADMIN_PASSWORD } : {}),
      log: (l) => console.log(l),
    });
  }

  async api(method: string, path: string, search: string, text: string, ip: string): Promise<string | null> {
    const r = await this.dir.api(method, path, new URLSearchParams(search), text, ip);
    if (path === '/delete' || path === '/restore') await this.wakeForPurge();
    return r && JSON.stringify(r);
  }

  redeem(ticket: string, world: string): ReturnType<Directory['redeem']> { return this.dir.redeem(ticket, world); }
  async presence(id: string, names: string[]): Promise<void> { this.dir.presence(id, names); }
  passwd(name: string, old: string, pw: string, ip: string): ReturnType<Host['passwd']> { return this.dir.passwd(name, old, pw, ip); }
  resetPassword(name: string): Promise<string | null> { return this.dir.resetPassword(name); }
  admin(name: string, pw: string, ip: string): ReturnType<Host['admin']> { return this.dir.admin(name, pw, ip); }
  adminOff(name: string): Promise<void> { return this.dir.adminOff(name); }
  bar(name: string, by: string, reason: string, on: boolean, ip?: string): ReturnType<Host['bar']> { return this.dir.bar(name, by, reason, on, ip); }

  /** Deleted worlds go for good when their time is up. */
  override async alarm(): Promise<void> {
    await this.dir.purge();
    await this.wakeForPurge(3600_000); // (one that could not be removed is tried again in an hour)
  }
  private async wakeForPurge(overdue = 0): Promise<void> {
    const at = this.dir.nextPurge(), now = Date.now();
    if (at !== null) await this.ctx.storage.setAlarm(at > now ? at : now + overdue);
  }
}

// --- one world ----------------------------------------------------------------------------------

/** What the Worker says about someone it let through. */
interface AtTheDoor { who: Who; world: OpenWorld; at: number; ip: string }

export class World extends DurableObject<Env> {
  private core: WorldCore | null = null;
  private clock: ReturnType<typeof setInterval> | null = null;
  private lastTick = Date.now();
  private sinceFlush = 0;
  private readonly sockets = new Map<WebSocket, Conn>();
  /** deleted or closed at this time: tickets from before are no good */
  private shutAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    // connections from before a restart have lost their session's memory: let
    // the clients come back by themselves
    for (const ws of ctx.getWebSockets()) { try { ws.close(1012, 'restarted'); } catch { /* gone */ } }
  }

  /** Read the world, or start it when nobody has been here before. */
  private load(w: OpenWorld): WorldCore {
    const sql = this.ctx.storage.sql;
    for (const t of ['meta', 'boxes', 'players', 'people', 'vehicles', 'lands']) table(sql, t);
    const rows = <T>(name: string): Map<string, T> => {
      const out = new Map<string, T>();
      for (const r of sql.exec<{ k: string; v: string }>(`SELECT k, v FROM ${name}`)) out.set(r.k, JSON.parse(r.v) as T);
      return out;
    };
    const m = get<Meta>(sql, 'meta', 'world');
    let data: WorldData;
    if (m) {
      const cells = new Map<string, CellState>();
      for (const r of sql.exec<{ k: string; v: string }>('SELECT k, v FROM boxes')) unpackBox(r.k, r.v, cells);
      data = assemble(m, { cells, players: rows<PlayerSave>('players'), people: rows<Person>('people'), vehicles: rows<EntState>('vehicles') });
    } else data = { ...newWorld(w.seed, w.mode), genV: w.genV };
    const away = num(this.env.AWAY_MINUTES, 20);
    const dir = directory(this.env), id = w.id;
    const core = new WorldCore(data, {
      id, world: w.name, maxPlayers: w.max, maxCells: MAX_CELLS,
      // (a home is read when its owner asks for it, not with the world)
      land: (key) => sql.exec<{ v: string }>('SELECT v FROM lands WHERE k = ?', key).toArray()[0]?.v, ...(away ? { awayMs: away * 60_000 } : {}),
      host: {
        presence: (names) => { this.ctx.waitUntil(dir.presence(id, names).catch((err: unknown) => console.error('presence', err))); },
        passwd: (name, old, pw, ip) => dir.passwd(name, old, pw, ip),
        resetPassword: (name) => dir.resetPassword(name),
        admin: (name, pw, ip) => dir.admin(name, pw, ip),
        adminOff: (name) => dir.adminOff(name),
        bar: (name, by, reason, on, ip) => dir.bar(name, by, reason, on, ip),
      },
    });
    if (!m) core.dirtyMeta = true;
    return core;
  }

  /** Write every dirty row in one transaction. */
  private flush(): void {
    const core = this.core, sql = this.ctx.storage.sql;
    if (!core) return;
    if (!core.dirty) { core.stored(); return; }
    const w = core.data;
    const save = (name: string, dirty: ReadonlySet<string>, from: Map<string, unknown>): void => {
      for (const k of dirty) {
        const v = from.get(k);
        if (v !== undefined) keep(sql, name, k, v); else sql.exec(`DELETE FROM ${name} WHERE k = ?`, k); // (a boat broken up)
      }
    };
    try {
      this.ctx.storage.transactionSync(() => {
        if (core.dirtyMeta) keep(sql, 'meta', 'world', metaOf(w));
        const boxes = new Set<string>();
        for (const k of core.dirtyCells) boxes.add(boxOf(k));
        for (const b of boxes) keep(sql, 'boxes', b, packBox(b, w.cells));
        save('players', core.dirtyPlayers, w.players);
        save('people', core.dirtyPeople, w.people);
        save('vehicles', core.dirtyVehicles, w.vehicles);
        for (const k of core.lands.dirty) { const v = core.lands.text(k); if (v) keep(sql, 'lands', k, v); }
      });
    } catch (err) {
      // (say the day's free writes are used up) nothing is lost while this
      // object lives: the rows stay dirty and the next flush tries again
      console.error('could not save the world', err);
      return;
    }
    core.stored();
  }

  /** The day clock + periodic flush run only while someone is connected (or
   *  just dropped out and may be right back); then the object can sleep. */
  private startClock(): void {
    if (this.clock) return;
    this.lastTick = Date.now();
    this.clock = setInterval(() => {
      const now = Date.now();
      const dt = (now - this.lastTick) / 1000;
      this.lastTick = now;
      this.core?.tick(dt);
      this.sinceFlush += dt;
      if (this.sinceFlush >= FLUSH_SECS) { this.sinceFlush = 0; this.flush(); }
      this.stopClockIfEmpty();
    }, 1000);
  }

  private stopClockIfEmpty(): void {
    if (this.core?.conns.size || !this.clock) return;
    clearInterval(this.clock);
    this.clock = null;
    this.flush();
  }

  /** A player with a ticket (only the Worker above can call this). */
  override async fetch(req: Request): Promise<Response> {
    const { who, world, at, ip } = JSON.parse(decodeURIComponent(req.headers.get('x-player') ?? '')) as AtTheDoor;
    if (at <= this.shutAt) return turnAway('gone', 'That world is not here any more.');
    const core = this.core ??= this.load(world);
    core.settings(world);
    const [client, server] = Object.values(new WebSocketPair());
    // (the hibernation API: keep-alives are answered by the platform, which
    // costs neither a request nor time in here)
    this.ctx.acceptWebSocket(server);
    let open = true;
    const c: Conn = core.connect({
      send: (d) => { try { server.send(d); } catch { open = false; } },
      close: () => { open = false; try { server.close(1000, 'bye'); } catch { /* already closed */ } },
      get open() { return open; },
      lastPing: () => this.ctx.getWebSocketAutoResponseTimestamp(server)?.getTime() ?? 0,
    }, who, ip);
    this.sockets.set(server, c);
    this.startClock();
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    const c = this.sockets.get(ws);
    if (!c || !this.core) { ws.close(1012, 'restarted'); return; }
    this.core.message(c, typeof data === 'string' ? data : new TextDecoder().decode(data));
  }

  override webSocketClose(ws: WebSocket): void { this.left(ws); }
  override webSocketError(ws: WebSocket): void { this.left(ws); }

  private left(ws: WebSocket): void {
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    const c = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!c || !this.core) return;
    this.core.disconnect(c);
    this.flush();
    this.stopClockIfEmpty();
  }

  // --- what the directory asks ---

  settings(w: OpenWorld): void { this.core?.settings(w); }
  kick(name: string, msg: Text): void { this.core?.kick(name, msg, 'banned'); }

  /** Everyone out. What is stored stays, in case the world is restored. */
  shut(code: EndCode, msg: Text): void {
    this.shutAt = Date.now();
    this.core?.closeAll(code, msg);
    this.sockets.clear();
    this.stopClockIfEmpty();
    this.flush();
    this.core = null;
  }

  async purge(): Promise<void> {
    this.shut('gone', 'This world was deleted.');
    await this.ctx.storage.deleteAll();
  }
}
