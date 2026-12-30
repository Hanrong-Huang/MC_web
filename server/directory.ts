// The front desk of a server: its accounts and its list of worlds. The title
// screen talks to it over plain HTTP (`api`); a world hears from it who is at
// the door (`redeem`) and tells it who is inside (`presence`). It never touches
// what is in a world, so a world that fails can't take it down, or the others.
//
// Runs in the Node server (one object, one file) and in a small Durable Object
// of its own on Cloudflare. No Node or Workers APIs in here.

import { m, type Text } from '../src/i18n/msg';
import {
  PROTOCOL, NEW_WORLD_GENV, cleanWorldName, minutesText, nameProblem, passwordProblem, sameWorldName, worldNameProblem,
  type ApiCode, type ApiError, type BinnedWorld, type EndCode, type JoinTicket, type Me, type NameState, type NetMode, type ServerInfo,
  type WorldCard, type WorldList, type WorldsChanged,
} from '../src/net/protocol';
import { checkPassword, checkToken, digest, dropToken, hashPassword, issueToken, randomId, tempPassword, type Account, type Secret } from './accounts';
import { parseSeed, PRESENCE_MS, type Who } from './core';
import { Bucket, PasswordGuard } from './limits';

const DAY = 24 * 3600_000;
/** when the server has no room left, a world nobody has played for this long makes way */
const IDLE_DAYS = 60;
const NEVER_PLAYED_DAYS = 7;
/** worlds made from one address in a week, whoever made them */
const PER_ADDRESS = 10;
/** worlds one player can have made in a week, deleted ones included */
const PER_WEEK = 8;
const TICKET_MS = 60_000;
/** names a world remembers as having given its password */
const MAX_LET_IN = 200;

/** What the directory knows about a world. */
export interface WorldRow {
  id: string;
  name: string;
  mode: NetMode;
  seed: number;
  genV: number;
  /** its creator ('' = it came with the server) */
  by: string;
  made: number;
  played: number;
  max: number;
  pw?: Secret;
  /** players who gave the password once (lower case) */
  letIn?: string[];
  /** who is in there, as the world last said */
  who: string[];
  at: number;
  /** deleted: kept for `keepDays`. `boss` = by a server admin, so its creator can't undo it. */
  gone?: { at: number; by: string; boss?: true };
  /** a digest of the address it was made from (for the limits) */
  from?: string;
}

/** What a world needs to know to open, or to change while it is open. */
export interface OpenWorld { id: string; name: string; mode: NetMode; seed: number; genV: number; max: number }

export interface DirStore {
  /** by lower-case name */
  account(key: string): Account | undefined;
  putAccount(key: string, a: Account): void;
  worlds(): WorldRow[];
  putWorld(w: WorldRow): void;
  dropWorld(id: string): void;
  note<T>(key: string): T | undefined;
  putNote(key: string, value: unknown): void;
}

/** How the directory reaches a world that may be running. */
export interface WorldLink {
  settings(w: OpenWorld): Promise<void>;
  close(id: string, code: EndCode, msg: Text): Promise<void>;
  /** remove everything it stored */
  purge(id: string): Promise<void>;
  kick(id: string, name: string, msg: Text): Promise<void>;
}

export interface DirectoryOptions {
  adminPassword?: string;
  create: 'everyone' | 'admins';
  each: number;
  most: number;
  maxPlayers: number;
  /** a deleted world can be brought back for this long */
  keepDays: number;
  /** worlds that may be played at the same time (unset = any number) */
  maxOpen?: number;
  /** the world a new server starts with */
  first: { name: string; mode: NetMode; seed?: string };
  now?: () => number;
  log?: (line: string) => void;
}

type Body = Record<string, unknown>;
const oops = (error: ApiCode, msg: Text): ApiError => ({ error, msg });
const isError = (x: object): x is ApiError => 'error' in x;
const nameKey = (raw: unknown): string => String(raw ?? '').normalize('NFC').trim().slice(0, 40).toLowerCase();
const wait = (secs: number): Text => (secs < 90 ? m('{n} seconds', { n: secs }) : minutesText(Math.ceil(secs / 60)));
const locked = (secs: number): ApiError => oops('slow', m('Too many wrong passwords. Try again in {time}.', { time: wait(secs) }));
const nameTaken = (name: string): ApiError => oops('name', m('There is already a world called {name} here. Pick another name.', { name }));
const worldsText = (n: number): Text => m(n === 1 ? '{n} world' : '{n} worlds', { n });
const NO_ROOM = m('This server has no room for more worlds right now.');

export class Directory {
  private rows = new Map<string, WorldRow>();
  private tickets = new Map<string, { world: string; name: string; until: number }>();
  private guard = new PasswordGuard();
  private callers = new Map<string, Bucket>();
  private purging = new Set<string>();
  private adminDigest: Promise<string> | null = null;

  constructor(private store: DirStore, private link: WorldLink, readonly opts: DirectoryOptions) {
    for (const w of store.worlds()) this.rows.set(w.id, w);
    if (!store.note('started')) {
      // a new server starts with one world, so nobody faces an empty list
      const f = opts.first;
      this.put(this.fresh(cleanWorldName(f.name) || 'Main World', f.mode, parseSeed(f.seed), ''));
      store.putNote('started', this.now());
    }
  }

  private now(): number { return this.opts.now?.() ?? Date.now(); }
  private log(line: string): void { this.opts.log?.(line); }
  private put(w: WorldRow): void { this.rows.set(w.id, w); this.store.putWorld(w); }
  private fresh(name: string, mode: NetMode, seed: number, by: string): WorldRow {
    return { id: `w${randomId(9)}`, name, mode, seed, genV: NEW_WORLD_GENV, by, made: this.now(), played: 0, max: this.opts.maxPlayers, who: [], at: 0 };
  }
  private open(w: WorldRow): OpenWorld { return { id: w.id, name: w.name, mode: w.mode, seed: w.seed, genV: w.genV, max: w.max }; }
  private live(): WorldRow[] { return [...this.rows.values()].filter((w) => !w.gone); }
  /** Who is in a world (nobody, if it has not been heard from: it stopped without a word). */
  private inside(w: WorldRow): string[] { return this.now() - w.at < PRESENCE_MS * 2.5 ? w.who : []; }

  // --- over HTTP -------------------------------------------------------------------------

  /** Answer a request of the title screen; null = not one of ours. */
  async api(method: string, path: string, query: URLSearchParams, text: string, ip: string): Promise<object | null> {
    const run = method === 'GET' ? this.reads[path] : method === 'POST' ? this.writes[path] : undefined;
    if (!run) return null;
    if (!this.calls(ip)) return oops('slow', 'Too many requests. Wait a few seconds.');
    if (method === 'GET') return (run as (q: URLSearchParams) => object)(query);
    let body: Body;
    try { body = JSON.parse(text) as Body; } catch { return oops('no', 'That did not work.'); }
    if (!body || typeof body !== 'object') return oops('no', 'That did not work.');
    return (run as (b: Body, ip: string) => Promise<object>)(body, ip);
  }

  private calls(ip: string): boolean {
    let b = this.callers.get(ip);
    if (!b) { if (this.callers.size > 5000) this.callers.clear(); b = new Bucket(120, 3); this.callers.set(ip, b); }
    return b.take(this.now());
  }

  private readonly reads: Record<string, (q: URLSearchParams) => object> = {
    '/worlds': () => this.list(),
    '/status': () => this.status(),
    '/name': (q) => this.nameState(q.get('n') ?? ''),
  };
  private readonly writes: Record<string, (b: Body, ip: string) => Promise<object>> = {
    '/signin': (b, ip) => this.signIn(b, ip),
    '/signout': (b) => this.signOut(b),
    '/me': async (b) => { const a = await this.who(b); return isError(a) ? a : this.me(a); },
    '/join': (b, ip) => this.join(b, ip),
    '/create': (b, ip) => this.create(b, ip),
    '/edit': (b) => this.edit(b),
    '/delete': (b) => this.remove(b),
    '/restore': (b) => this.restore(b),
  };

  info(): ServerInfo {
    const o = this.opts;
    return { protocol: PROTOCOL, create: o.create, each: o.each, most: o.most, maxPlayers: o.maxPlayers, keepDays: o.keepDays };
  }

  list(): WorldList {
    const worlds = this.live().map((w): WorldCard => {
      const who = this.inside(w);
      return { id: w.id, name: w.name, mode: w.mode, by: w.by, players: who.length, max: w.max, who: who.slice(0, 12), played: w.played, ...(w.pw ? { locked: true as const } : {}) };
    });
    worlds.sort((a, b) => b.players - a.players || b.played - a.played || a.name.localeCompare(b.name));
    return { server: this.info(), worlds };
  }

  status(): { protocol: number; players: string[]; worlds: { id: string; name: string; players: string[] }[] } {
    const worlds = this.live().map((w) => ({ id: w.id, name: w.name, players: this.inside(w) }));
    return { protocol: PROTOCOL, players: worlds.flatMap((w) => w.players), worlds };
  }

  /** What someone needs to sign in as `raw` (asked while they type). */
  nameState(raw: string): { need: NameState; name: string; msg?: Text } {
    const a = this.store.account(nameKey(raw));
    if (a) return { need: 'password', name: a.name };
    const msg = nameProblem(raw);
    return msg ? { need: 'bad', name: raw.slice(0, 40), msg } : { need: 'new', name: raw.normalize('NFC').trim() };
  }

  // --- accounts --------------------------------------------------------------------------------

  private async isBoss(a: Account): Promise<boolean> {
    if (!this.opts.adminPassword || !a.admin) return false;
    return a.admin === await (this.adminDigest ??= digest(`admin:${this.opts.adminPassword}`));
  }

  private keep(a: Account): void { this.store.putAccount(nameKey(a.name), a); }

  private barred(a: Account): ApiError | null {
    return a.barred ? oops('banned', a.barred.reason ? m('You are banned from this server: {reason}', { reason: a.barred.reason }) : m('You are banned from this server.')) : null;
  }

  /** The account a request comes from, by its sign-in token. */
  private async who(b: Body): Promise<Account | ApiError> {
    const a = this.store.account(nameKey(b.name));
    const t = a ? await checkToken(a, b.token, this.now()) : { ok: false };
    if (!a || !t.ok) return oops('auth', 'Sign in again.');
    if (t.kept) this.keep(a);
    return this.barred(a) ?? a;
  }

  private async me(a: Account, token?: string): Promise<Me> {
    const boss = await this.isBoss(a);
    return { name: a.name, ...(token ? { token } : {}), ...(boss ? { admin: true as const } : {}), ...(a.temp ? { temp: true as const } : {}), bin: this.bin(a, boss) };
  }

  private async signIn(b: Body, ip: string): Promise<Me | ApiError> {
    const now = this.now(), key = nameKey(b.name), pw = b.password;
    let a = this.store.account(key);
    if (typeof pw !== 'string' || !pw) return a ? oops('password', m('Enter the password for {name}.', { name: a.name })) : oops('new', 'Choose a password for your new account.');
    const secs = this.guard.wait(key, ip, now);
    if (secs) return locked(secs);
    if (a) {
      const right = pw.length <= 200 && await checkPassword(a.pw, pw);
      if (!right) {
        const left = this.guard.wrong(key, ip, now);
        return oops('password', left > 0 ? m(left === 1 ? 'Wrong password. {n} try left.' : 'Wrong password. {n} tries left.', { n: left }) : m('Wrong password. This name is locked here for a while.'));
      }
      this.guard.right(key, ip);
      const no = this.barred(a);
      if (no) return no;
    } else {
      const bad = nameProblem(String(b.name ?? ''));
      if (bad) return oops('name', bad);
      if (b.create !== true) return oops('new', m('Nobody is called {name} here yet. Press again to create that account.', { name: String(b.name).trim() }));
      const weak = passwordProblem(pw);
      if (weak) return oops('new', weak);
      if ((this.store.note<{ ip: string; until: number }[]>('blocked') ?? []).some((x) => x.ip === ip && x.until > now)) return oops('banned', 'New accounts can\'t be made from your network right now.');
      if (!this.guard.mayCreate(ip, now)) return oops('slow', 'Too many new accounts from your network. Try again in a few minutes.');
      a = { name: String(b.name).normalize('NFC').trim(), created: now, pw: await hashPassword(pw), tokens: [] };
      // someone else may have taken the name while the hash was being made
      if (this.store.account(key)) return oops('name', 'Someone else just took that name. Pick another one.');
      this.keep(a);
      this.log(`[account] ${a.name} is new here`);
    }
    const token = await issueToken(a, this.now());
    this.keep(a);
    return this.me(a, token);
  }

  private async signOut(b: Body): Promise<object> {
    const a = await this.who(b);
    if (!isError(a)) { await dropToken(a, String(b.token)); this.keep(a); }
    return { ok: true };
  }

  // --- joining ---------------------------------------------------------------------------------

  private find(b: Body): WorldRow | ApiError {
    const w = this.rows.get(String(b.world ?? ''));
    return w && !w.gone ? w : oops('gone', 'That world is not here any more.');
  }

  private async join(b: Body, ip: string): Promise<JoinTicket | ApiError> {
    const a = await this.who(b);
    if (isError(a)) return a;
    const w = this.find(b);
    if (isError(w)) return w;
    const key = nameKey(a.name), boss = await this.isBoss(a);
    if (w.pw && !boss && w.by !== a.name && !w.letIn?.includes(key)) {
      if (typeof b.password !== 'string' || !b.password) return oops('locked', m('{world} needs a password.', { world: w.name }));
      const now = this.now(), lock = `world ${w.id}`;
      const secs = this.guard.wait(lock, ip, now);
      if (secs) return locked(secs);
      const pw = w.pw;
      if (b.password.length > 200 || !(await checkPassword(pw, b.password))) {
        this.guard.wrong(lock, ip, now);
        return oops('locked', 'That is not the password for this world.');
      }
      this.guard.right(lock, ip);
      const still = this.rows.get(w.id); // (it may have changed meanwhile)
      if (!still || still.gone || still.pw !== pw) return oops('gone', 'That world just changed. Try again.');
      this.put({ ...still, letIn: [...(still.letIn ?? []), key].slice(-MAX_LET_IN) });
    }
    const most = this.opts.maxOpen;
    if (most && !this.inside(w).length && this.live().filter((x) => this.inside(x).length).length >= most) {
      return oops('busy', 'Too many worlds are being played right now. Join one that has players, or try again later.');
    }
    const now = this.now();
    for (const [t, x] of this.tickets) if (x.until < now) this.tickets.delete(t);
    const ticket = randomId(24);
    this.tickets.set(ticket, { world: w.id, name: a.name, until: now + TICKET_MS });
    return { ticket };
  }

  /** Someone at a world's door with a ticket: who they are, or why not. Works once. */
  async redeem(ticket: string, world: string): Promise<{ who: Who; world: OpenWorld; at: number } | { code: EndCode; msg: Text }> {
    const t = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    if (!t || t.world !== world || t.until < this.now()) return { code: 'auth', msg: 'That took too long. Join again.' };
    const a = this.store.account(nameKey(t.name));
    if (!a || a.barred) return { code: 'banned', msg: 'You are banned from this server.' };
    const boss = await this.isBoss(a), w = this.rows.get(world);
    if (!w || w.gone) return { code: 'gone', msg: 'That world is not here any more.' };
    return {
      who: { name: a.name, ...(boss ? { boss } : {}), ...(w.by === a.name ? { owner: true } : {}), ...(a.temp ? { temp: true } : {}) },
      world: this.open(w), at: this.now(),
    };
  }

  // --- making, changing and deleting worlds ----------------------------------------------------------

  private changed(id: string, a: Account, boss: boolean): WorldsChanged { return { ...this.list(), id, bin: this.bin(a, boss) }; }

  private taken(name: string, but?: string): boolean { return this.live().some((w) => w.id !== but && sameWorldName(w.name, name)); }

  /** Room for one more? Asks before and after the slow part of making one. */
  private room(a: Account, boss: boolean, from: string): ApiError | null {
    const now = this.now(), all = [...this.rows.values()];
    const mine = all.filter((w) => w.by === a.name);
    if (!boss) {
      if (this.opts.create === 'admins') return oops('no', 'Only the admins of this server can make worlds.');
      if (mine.filter((w) => !w.gone).length >= this.opts.each) return oops('limit', m('You already have {worlds} here, the most one player can have. Delete one first.', { worlds: worldsText(this.opts.each) }));
      if (mine.filter((w) => now - w.made < 7 * DAY).length >= Math.max(PER_WEEK, this.opts.each)) return oops('limit', 'You have made a lot of worlds this week. Try again in a few days.');
      if (from && all.filter((w) => w.from === from && now - w.made < 7 * DAY).length >= Math.max(PER_ADDRESS, this.opts.each)) return oops('limit', 'Many worlds were made from your network this week. Try again in a few days.');
    }
    // (deleted worlds take up space too, until they are really gone)
    if (all.length < this.opts.most * 2 && this.live().length < this.opts.most) return null;
    const idle = this.live().filter((w) => w.by && !this.inside(w).length && now - (w.played || w.made) > (w.played ? IDLE_DAYS : NEVER_PLAYED_DAYS) * DAY)
      .sort((x, y) => (x.played || x.made) - (y.played || y.made))[0];
    if (!idle || all.length >= this.opts.most * 2) return oops('limit', NO_ROOM);
    this.put({ ...idle, gone: { at: now, by: '' }, who: [] });
    this.log(`[worlds] "${idle.name}" by ${idle.by} made way: nobody had played it for a long time`);
    return null;
  }

  private async create(b: Body, ip: string): Promise<WorldsChanged | ApiError> {
    const a = await this.who(b);
    if (isError(a)) return a;
    const boss = await this.isBoss(a);
    const from = ip && ip !== '?' ? (await digest(`from:${ip}`)).slice(0, 16) : '';
    const bad = worldNameProblem(String(b.title ?? ''));
    if (bad) return oops('name', bad);
    const name = cleanWorldName(String(b.title));
    const pw = b.password;
    if (pw !== undefined && (typeof pw !== 'string' || passwordProblem(pw))) return oops('locked', passwordProblem(String(pw)) ?? m('That password can\'t be used.'));
    if (this.taken(name)) return nameTaken(name);
    const secret = pw ? await hashPassword(pw) : undefined;
    if (this.taken(name)) return nameTaken(name);
    const full = this.room(a, boss, from);
    if (full) return full;
    const seed = String(b.seed ?? '').trim().slice(0, 64);
    const w: WorldRow = { ...this.fresh(name, b.mode === 'creative' ? 'creative' : 'survival', parseSeed(seed), a.name), ...(secret ? { pw: secret } : {}), ...(from ? { from } : {}) };
    this.put(w);
    this.log(`[worlds] ${a.name} made "${w.name}"`);
    return this.changed(w.id, a, boss);
  }

  /** The world a request is about, if its sender runs it. */
  private async mine(b: Body): Promise<{ a: Account; boss: boolean; w: WorldRow } | ApiError> {
    const a = await this.who(b);
    if (isError(a)) return a;
    const boss = await this.isBoss(a);
    const w = this.find(b);
    if (isError(w)) return w;
    return boss || (w.by && w.by === a.name) ? { a, boss, w } : oops('no', 'Only the player who made this world can do that.');
  }

  private async edit(b: Body): Promise<WorldsChanged | ApiError> {
    const r = await this.mine(b);
    if (isError(r)) return r;
    const set = (b.set && typeof b.set === 'object' ? b.set : {}) as Body;
    const next: Partial<WorldRow> = {};
    if (set.name !== undefined) {
      const bad = worldNameProblem(String(set.name));
      if (bad) return oops('name', bad);
      next.name = cleanWorldName(String(set.name));
      if (this.taken(next.name, r.w.id)) return nameTaken(next.name);
    }
    if (set.mode === 'survival' || set.mode === 'creative') next.mode = set.mode;
    if (set.max !== undefined) {
      if (!Number.isInteger(set.max) || (set.max as number) < 1 || (set.max as number) > this.opts.maxPlayers) return oops('no', m('Players: 1 to {n}.', { n: this.opts.maxPlayers }));
      next.max = set.max as number;
    }
    if (typeof set.password === 'string') {
      const weak = passwordProblem(set.password);
      if (weak) return oops('locked', weak);
      next.pw = await hashPassword(set.password);
    }
    const w = this.find(b); // (it may have changed while the hash was being made)
    if (isError(w)) return w;
    if (next.name && this.taken(next.name, w.id)) return nameTaken(next.name);
    const { pw: _pw, letIn: _in, ...open } = w;
    // a new password: everybody has to give it once more
    const row: WorldRow = set.password === null || next.pw ? { ...open, ...next } : { ...w, ...next };
    this.put(row);
    if (this.inside(row).length) await this.reach(() => this.link.settings(this.open(row)));
    return this.changed(row.id, r.a, r.boss);
  }

  private async remove(b: Body): Promise<WorldsChanged | ApiError> {
    const r = await this.mine(b);
    if (isError(r)) return r;
    if (typeof b.confirm !== 'string' || !sameWorldName(b.confirm, r.w.name)) return oops('name', 'That is not the name of the world.');
    const { a, boss, w } = r;
    this.put({ ...w, gone: { at: this.now(), by: a.name, ...(w.by !== a.name ? { boss: true as const } : {}) }, who: [] });
    this.log(`[worlds] ${a.name} deleted "${w.name}"`);
    await this.reach(() => this.link.close(w.id, 'gone', m('{world} was deleted by {name}.', { world: w.name, name: a.name })));
    return this.changed(w.id, a, boss);
  }

  private bin(a: Account, boss: boolean): BinnedWorld[] {
    return [...this.rows.values()].filter((w) => w.gone && !this.purging.has(w.id) && (boss || (w.by === a.name && !w.gone.boss)))
      .map((w) => ({ id: w.id, name: w.name, by: w.by, until: w.gone!.at + this.opts.keepDays * DAY })).sort((x, y) => y.until - x.until);
  }

  private async restore(b: Body): Promise<WorldsChanged | ApiError> {
    const a = await this.who(b);
    if (isError(a)) return a;
    const boss = await this.isBoss(a), w = this.rows.get(String(b.world ?? ''));
    if (!w?.gone || !this.bin(a, boss).some((x) => x.id === w.id)) return oops('gone', 'That world can\'t be brought back any more.');
    if (!boss && this.live().filter((x) => x.by === a.name).length >= this.opts.each) return oops('limit', m('You already have {worlds} here. Delete one first.', { worlds: worldsText(this.opts.each) }));
    if (this.live().length >= this.opts.most) return oops('limit', NO_ROOM);
    let name = w.name;
    for (let k = 2; this.taken(name); k++) name = `${[...w.name].slice(0, 19).join('')} (${k})`;
    const { gone: _gone, ...back } = w;
    // (counts as played now, so it isn't the first to make way again)
    this.put({ ...back, name, played: w.played ? this.now() : 0, made: w.played ? w.made : this.now() });
    this.log(`[worlds] ${a.name} restored "${name}"`);
    return this.changed(w.id, a, boss);
  }

  private async reach(call: () => Promise<void>): Promise<void> {
    try { await call(); } catch (err) { this.log(`[worlds] a world did not answer: ${String(err)}`); }
  }

  /** When the next deleted world is due to go for good (null = none). */
  nextPurge(): number | null {
    const all = [...this.rows.values()].filter((w) => w.gone).map((w) => w.gone!.at + this.opts.keepDays * DAY);
    return all.length ? Math.min(...all) : null;
  }

  /** Remove deleted worlds whose time is up. */
  async purge(): Promise<void> {
    const now = this.now();
    for (const w of [...this.rows.values()]) {
      if (!w.gone || w.gone.at + this.opts.keepDays * DAY > now || this.purging.has(w.id)) continue;
      this.purging.add(w.id);
      try {
        await this.link.purge(w.id);
        this.rows.delete(w.id);
        this.store.dropWorld(w.id);
        this.log(`[worlds] "${w.name}" is gone for good`);
      } catch (err) { this.log(`[worlds] could not remove "${w.name}": ${String(err)}`); }
      this.purging.delete(w.id);
    }
  }

  // --- what the worlds ask -----------------------------------------------------------------------------

  presence(id: string, names: string[]): void {
    const w = this.rows.get(id);
    if (!w || w.gone) return;
    const now = this.now();
    this.put({ ...w, played: names.length || w.who.length ? now : w.played, who: names.slice(0, 200), at: now });
  }

  async passwd(name: string, old: string, pw: string, ip: string): Promise<{ ok: boolean; msg: Text; tok?: string }> {
    const key = nameKey(name), a = this.store.account(key), now = this.now();
    if (!a) return { ok: false, msg: 'That did not work.' };
    const secs = this.guard.wait(key, ip, now);
    if (secs) return { ok: false, msg: m('Too many tries. Wait {time}.', { time: wait(secs) }) };
    const bad = passwordProblem(pw);
    if (bad) return { ok: false, msg: bad };
    if (!(await checkPassword(a.pw, old))) { this.guard.wrong(key, ip, now); return { ok: false, msg: 'The current password is wrong.' }; }
    a.pw = await hashPassword(pw);
    a.tokens = []; // (signs every other device out)
    delete a.temp;
    const tok = await issueToken(a, this.now());
    this.keep(a);
    this.log(`[account] ${a.name} changed their password`);
    return { ok: true, msg: 'Password changed. Other devices have to sign in again.', tok };
  }

  async resetPassword(name: string): Promise<string | null> {
    const a = this.store.account(nameKey(name));
    if (!a) return null;
    const pw = tempPassword();
    a.pw = await hashPassword(pw);
    a.tokens = [];
    a.temp = true;
    this.keep(a);
    return pw;
  }

  async admin(name: string, pw: string, ip: string): Promise<{ ok: boolean; msg: Text }> {
    const want = this.opts.adminPassword, now = this.now(), a = this.store.account(nameKey(name));
    if (!want || !a) return { ok: false, msg: 'This server has no admin password set.' };
    const secs = this.guard.wait('*admin*', ip, now);
    if (secs) return { ok: false, msg: m('Too many tries. Wait {time}.', { time: wait(secs) }) };
    const got = await digest(`admin:${pw}`);
    if (got !== await (this.adminDigest ??= digest(`admin:${want}`))) { this.guard.wrong('*admin*', ip, now); return { ok: false, msg: 'Wrong password.' }; }
    this.guard.right('*admin*', ip);
    a.admin = got;
    this.keep(a);
    return { ok: true, msg: 'You are now an admin of this server, in every world. /help shows the new commands; /logout ends it.' };
  }

  async adminOff(name: string): Promise<void> {
    const a = this.store.account(nameKey(name));
    if (a?.admin) { delete a.admin; this.keep(a); }
  }

  async bar(name: string, by: string, reason: string, on: boolean, ip?: string): Promise<Text> {
    const a = this.store.account(nameKey(name)), now = this.now();
    if (!a) return m('Nobody called "{name}" has an account here.', { name });
    if (!on) {
      if (!a.barred) return m('{name} is not banned from this server.', { name: a.name });
      delete a.barred;
      this.keep(a);
      return m('{name} can come back.', { name: a.name });
    }
    if (await this.isBoss(a)) return m('{name} is an admin of this server.', { name: a.name });
    a.barred = { by, at: now, ...(reason ? { reason } : {}) };
    a.tokens = [];
    this.keep(a);
    const list = (this.store.note<{ ip: string; until: number }[]>('blocked') ?? []).filter((x) => x.until > now);
    if (ip) this.store.putNote('blocked', [...list, { ip, until: now + 7 * DAY }].slice(-200));
    this.log(`[admin] ${by} banned ${a.name} from the server`);
    const msg = reason ? m('You were banned from this server by {name}: {reason}', { name: by, reason }) : m('You were banned from this server by {name}.', { name: by });
    for (const w of this.live()) if (this.inside(w).includes(a.name)) await this.reach(() => this.link.kick(w.id, a.name, msg));
    return m('{name} is banned from every world on this server.', { name: a.name });
  }
}
