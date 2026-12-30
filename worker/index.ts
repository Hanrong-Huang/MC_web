// Multiplayer on Cloudflare Workers. The Worker routes /ws and
// /status to a single Durable Object (WorldRoom) that runs the shared world
// core (server/core.ts) — the same logic the Node server runs — and keeps it
// in the object's built-in SQLite storage: one row per edited cell, one per
// player save, plus the seed/mode/clock. Dirty rows are flushed every few
// seconds and whenever someone leaves. With nobody online the object goes to
// sleep (the day clock pauses) and reloads from storage on the next join.
//
// The game client itself stays on GitHub Pages; players join with
// Server Address = wss://<this worker's host> (the Pages build can bake that
// in as the default, see VITE_MP_SERVER).

import { DurableObject } from 'cloudflare:workers';
import { WorldCore, newWorld, parseSeed, type Conn, type WorldData } from '../server/core';
import { assemble, meta1, meta2, type Meta1, type Meta2 } from '../server/storage';
import { cleanIp } from '../server/limits';
import type { Account } from '../server/accounts';
import type { CellState, EntState, PlayerSave } from '../src/net/protocol';
import { GAME } from '../src/brand';

export interface Env {
  WORLD: DurableObjectNamespace<WorldRoom>;
  WORLD_NAME?: string;
  SEED?: string;
  MODE?: string;
  MAX_PLAYERS?: string;
  /** secret: `/login <ADMIN_PASSWORD>` makes a player an admin (wrangler secret put ADMIN_PASSWORD) */
  ADMIN_PASSWORD?: string;
}

const CORS = { 'access-control-allow-origin': '*' };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/ws' || url.pathname === '/status' || url.pathname === '/name') {
      const stub = env.WORLD.get(env.WORLD.idFromName(env.WORLD_NAME ?? 'world'));
      return stub.fetch(req);
    }
    return new Response(
      `${GAME} multiplayer server.\n\nIn the game's Multiplayer card, use Server Address:\n  wss://${url.host}\n`,
      { headers: { 'content-type': 'text/plain; charset=utf-8', ...CORS } },
    );
  },
} satisfies ExportedHandler<Env>;

type Row = Record<string, SqlStorageValue>;

export class WorldRoom extends DurableObject<Env> {
  private core!: WorldCore;
  private sql: SqlStorage;
  private clock: ReturnType<typeof setInterval> | null = null;
  private lastTick = Date.now();
  private sinceFlush = 0;
  private readonly sockets = new Map<WebSocket, Conn>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    // connections from before a restart have lost their session's memory: let
    // the clients come back and sign in again
    for (const ws of ctx.getWebSockets()) { try { ws.close(1012, 'restarted'); } catch { /* gone */ } }
    void ctx.blockConcurrencyWhile(async () => { this.load(); });
  }

  /** Tables are only ever added: a world from before a table simply has none of
   *  its rows, and older code finds everything it wrote where it left it. */
  private load(): void {
    const sql = this.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS cells (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS players (name TEXT PRIMARY KEY, v TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    sql.exec('CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    const metaOf = <T>(k: string): T | undefined => {
      const row = sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0] as Row | undefined;
      return row ? JSON.parse(String(row.v)) as T : undefined;
    };
    const rows = <T>(table: string, key: string): Map<string, T> => {
      const out = new Map<string, T>();
      for (const r of sql.exec(`SELECT ${key} AS k, v FROM ${table}`)) out.set(String(r.k), JSON.parse(String(r.v)) as T);
      return out;
    };
    const m = metaOf<Meta1>('world');
    const data: WorldData = m
      ? assemble(m, metaOf<Meta2>('world2'), {
        cells: rows<CellState>('cells', 'k'), players: rows<PlayerSave>('players', 'name'),
        accounts: rows<Account>('accounts', 'name'), vehicles: rows<EntState>('vehicles', 'id'),
      })
      : newWorld(parseSeed(this.env.SEED), this.env.MODE === 'creative' ? 'creative' : 'survival');
    this.core = new WorldCore(data, {
      world: this.env.WORLD_NAME ?? 'world',
      maxPlayers: Number(this.env.MAX_PLAYERS ?? 16) || 16,
      ...(this.env.ADMIN_PASSWORD ? { adminPassword: this.env.ADMIN_PASSWORD } : {}),
    });
    if (!m) { this.core.dirtyMeta = true; this.flush(); }
  }

  /** Write every dirty row in one transaction. */
  private flush(): void {
    const core = this.core, sql = this.sql;
    if (!core.dirty) { core.stored(); return; }
    const w = core.data;
    const put = (table: string, key: string, dirty: ReadonlySet<string>, from: Map<string, unknown>): void => {
      for (const k of dirty) {
        const v = from.get(k);
        if (v !== undefined) sql.exec(`INSERT OR REPLACE INTO ${table} (${key}, v) VALUES (?, ?)`, k, JSON.stringify(v));
        else if (table === 'vehicles') sql.exec('DELETE FROM vehicles WHERE id = ?', k); // broken up or sunk
      }
    };
    try { this.ctx.storage.transactionSync(() => {
      if (core.dirtyMeta) {
        sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', 'world', JSON.stringify(meta1(w)));
        sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', 'world2', JSON.stringify(meta2(w)));
      }
      put('cells', 'k', core.dirtyCells, w.cells);
      put('players', 'name', core.dirtyPlayers, w.players);
      put('accounts', 'name', core.dirtyAccounts, w.accounts);
      put('vehicles', 'id', core.dirtyVehicles, w.vehicles);
    }); } catch (err) {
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
      this.core.tick(dt);
      this.sinceFlush += dt;
      if (this.sinceFlush >= 5) { this.sinceFlush = 0; this.flush(); }
      this.stopClockIfEmpty();
    }, 1000);
  }

  private stopClockIfEmpty(): void {
    if (this.core.conns.size > 0 || !this.clock) return;
    clearInterval(this.clock);
    this.clock = null;
    this.flush();
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/status') return Response.json(this.core.status(), { headers: CORS });
    if (url.pathname === '/name') {
      // the title screen asks while you type: is this a new name or somebody's?
      return Response.json(this.core.nameState((url.searchParams.get('n') ?? '').slice(0, 40)), { headers: { ...CORS, 'cache-control': 'no-store' } });
    }
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket upgrade', { status: 426 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // (the hibernation API: keep-alives are answered by the platform, which
    // costs neither a request nor time in here)
    this.ctx.acceptWebSocket(server);
    let open = true;
    const c: Conn = this.core.connect({
      send: (d) => { try { server.send(d); } catch { open = false; } },
      close: () => { open = false; try { server.close(1000, 'bye'); } catch { /* already closed */ } },
      get open() { return open; },
      lastPing: () => this.ctx.getWebSocketAutoResponseTimestamp(server)?.getTime() ?? 0,
    }, cleanIp(req.headers.get('CF-Connecting-IP')));
    this.sockets.set(server, c);
    this.startClock();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    const c = this.sockets.get(ws);
    if (!c) { ws.close(1012, 'restarted'); return; }
    this.core.message(c, typeof data === 'string' ? data : new TextDecoder().decode(data));
  }

  webSocketClose(ws: WebSocket): void { this.gone(ws); }
  webSocketError(ws: WebSocket): void { this.gone(ws); }

  private gone(ws: WebSocket): void {
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    const c = this.sockets.get(ws);
    if (!c) return;
    this.sockets.delete(ws);
    this.core.disconnect(c);
    this.flush();
    this.stopClockIfEmpty();
  }
}
