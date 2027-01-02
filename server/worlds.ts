// The worlds of the Node server: one file each in DATA_DIR/worlds, opened when
// somebody comes in and put away again when the last player has left. Trouble
// in one world (a damaged file, a bug) ends that world for the moment and
// leaves the others alone.

import fs from 'node:fs';
import path from 'node:path';
import type { Text } from '../src/i18n/msg';
import type { CellState, EndCode, EntState, PlayerSave } from '../src/net/protocol';
import { WorldCore, newWorld, type Conn, type Host, type Person, type Socket, type Who, type WorldData } from './core';
import type { Account } from './accounts';
import type { DirStore, OpenWorld, WorldLink, WorldRow } from './directory';
import { assemble, metaOf, type Meta } from './storage';

interface WorldFile {
  meta: Meta;
  cells: Record<string, CellState>;
  players: Record<string, PlayerSave>;
  people: Record<string, Person>;
  vehicles: Record<string, EntState>;
}

/** Write a file so that a crash leaves the old one or the new one, never half. */
function writeSafely(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, text, { mode: 0o600 }); // (password hashes, addresses)
  fs.renameSync(`${file}.tmp`, file);
}

export class Worlds implements WorldLink {
  private open = new Map<string, WorldCore>();
  private saved = new Map<string, number>();

  constructor(private dir: string, private host: (id: string) => Host, private log: (line: string) => void) {}

  private file(id: string): string { return path.join(this.dir, `${id}.json`); }
  /** the players' homes of a world, one file each (`key`: player and rift, server/lands.ts) */
  private homes(id: string): string { return path.join(this.dir, `${id}.homes`); }
  private home(id: string, key: string): string { return path.join(this.homes(id), `${encodeURIComponent(key)}.json`); }
  private readHome(id: string, key: string): string | undefined {
    try { return fs.readFileSync(this.home(id, key), 'utf8'); } catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err; return undefined; }
  }

  private load(w: OpenWorld): WorldData {
    let text: string;
    try { text = fs.readFileSync(this.file(w.id), 'utf8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      return { ...newWorld(w.seed, w.mode), genV: w.genV };
    }
    // a file that is there but can't be read is never replaced by a new world
    const f = JSON.parse(text) as WorldFile;
    if (typeof f.meta?.seed !== 'number' || !f.cells || !f.players) throw new Error(`${this.file(w.id)} is not a world file`);
    return assemble(f.meta, {
      cells: new Map(Object.entries(f.cells)), players: new Map(Object.entries(f.players)),
      people: new Map(Object.entries(f.people)), vehicles: new Map(Object.entries(f.vehicles)),
    });
  }

  /** Let someone in; throws when the world can't be opened. */
  enter(w: OpenWorld, who: Who, sock: Socket, ip: string): { say: (text: string) => void; gone: () => void } {
    let core = this.open.get(w.id);
    if (!core) {
      core = new WorldCore(this.load(w), { id: w.id, world: w.name, maxPlayers: w.max, host: this.host(w.id), land: (key) => this.readHome(w.id, key), log: (l) => this.log(`${w.name}: ${l}`) });
      this.open.set(w.id, core);
    }
    core.settings(w);
    const at = core, c: Conn = at.connect(sock, who, ip);
    return {
      say: (text) => this.guard(w.id, at, () => at.message(c, text)),
      gone: () => this.guard(w.id, at, () => at.disconnect(c)),
    };
  }

  /** Run something in a world; if it breaks, only that world stops. */
  private guard(id: string, core: WorldCore, run: () => void): void {
    try { run(); } catch (err) {
      this.log(`[worlds] ${core.opts.world} stopped after an error: ${(err as Error).stack ?? String(err)}`);
      if (this.open.get(id) !== core) return;
      try { this.save(id); } catch (e) { this.log(`[worlds] and it could not be saved: ${String(e)}`); }
      this.open.delete(id);
      // (their games come back by themselves, to the world as it was saved)
      for (const c of core.conns.values()) c.sock.close();
    }
  }

  /** About once a second. */
  tick(dt: number): void {
    for (const [id, core] of [...this.open]) {
      this.guard(id, core, () => core.tick(dt));
      if (core.conns.size || this.open.get(id) !== core) continue;
      this.save(id); // the last one has left
      if (!core.dirty) this.open.delete(id);
    }
  }

  private save(id: string): void {
    const core = this.open.get(id);
    if (!core) return;
    if (core.dirty) {
      const w = core.data;
      const f: WorldFile = { meta: metaOf(w), cells: Object.fromEntries(w.cells), players: Object.fromEntries(w.players), people: Object.fromEntries(w.people), vehicles: Object.fromEntries(w.vehicles) };
      try {
        // (the homes first: should the machine stop in between, things are there twice rather than not at all)
        for (const k of core.lands.dirty) { const t = core.lands.text(k); if (t) writeSafely(this.home(id, k), t); }
        writeSafely(this.file(id), JSON.stringify(f));
      } catch (err) {
        this.log(`[worlds] ${core.opts.world} could not be saved: ${String(err)}`); // (tried again next time)
        return;
      }
    }
    core.stored();
    this.saved.set(id, Date.now());
  }

  /** Write down whatever has not been for `ms`. */
  saveAll(ms: number): void {
    for (const id of this.open.keys()) if (Date.now() - (this.saved.get(id) ?? 0) >= ms) this.save(id);
  }

  // --- what the directory asks ---

  async settings(w: OpenWorld): Promise<void> { this.open.get(w.id)?.settings(w); }
  async kick(id: string, name: string, msg: Text): Promise<void> { this.open.get(id)?.kick(name, msg, 'banned'); }
  async close(id: string, code: EndCode, msg: Text): Promise<void> {
    this.open.get(id)?.closeAll(code, msg);
    this.save(id);
    this.open.delete(id);
  }
  async purge(id: string): Promise<void> {
    this.open.delete(id);
    fs.rmSync(this.file(id), { force: true });
    fs.rmSync(this.homes(id), { force: true, recursive: true });
  }
}

/** The accounts and the list of worlds, in one file. */
export class FileStore implements DirStore {
  private accounts = new Map<string, Account>();
  private rows = new Map<string, WorldRow>();
  private notes = new Map<string, unknown>();
  private dirty = false;

  constructor(private path: string) {
    let text: string;
    try { text = fs.readFileSync(path, 'utf8'); } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      return;
    }
    const d = JSON.parse(text) as { accounts: Record<string, Account>; worlds: Record<string, WorldRow>; notes: Record<string, unknown> };
    if (!d.accounts || !d.worlds || !d.notes) throw new Error(`${path} is not a server file. Move it away to start a new server.`);
    this.accounts = new Map(Object.entries(d.accounts));
    this.rows = new Map(Object.entries(d.worlds));
    this.notes = new Map(Object.entries(d.notes));
  }

  account(key: string): Account | undefined { return this.accounts.get(key); }
  putAccount(key: string, a: Account): void { this.accounts.set(key, a); this.dirty = true; }
  worlds(): WorldRow[] { return [...this.rows.values()]; }
  putWorld(w: WorldRow): void { this.rows.set(w.id, w); this.dirty = true; }
  dropWorld(id: string): void { this.rows.delete(id); this.dirty = true; }
  note<T>(key: string): T | undefined { return this.notes.get(key) as T | undefined; }
  putNote(key: string, value: unknown): void { this.notes.set(key, value); this.dirty = true; }

  save(): void {
    if (!this.dirty) return;
    writeSafely(this.path, JSON.stringify({ accounts: Object.fromEntries(this.accounts), worlds: Object.fromEntries(this.rows), notes: Object.fromEntries(this.notes) }));
    this.dirty = false;
  }
}
