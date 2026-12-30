// The servers a player knows (kept on this device: address, a name for it, and
// the sign-in there) and what can be asked of one over plain HTTP before any
// world is open: its worlds, an account, a ticket to join, making and deleting
// worlds. The other end is server/directory.ts.

import { m, msg, typed, type Text } from '../i18n';
import {
  DEFAULT_PORT, PROTOCOL,
  type ApiCode, type JoinTicket, type Me, type NameState, type NetMode, type ServerInfo, type WorldCard, type WorldList, type WorldsChanged,
} from './protocol';

// --- addresses ------------------------------------------------------------------------

/** Turn what a player typed into a WebSocket URL. Blank = the server this
 *  page was loaded from; "host", "host:port", "http(s)://…" and "ws(s)://…"
 *  all work, and /ws is appended when no path is given. */
export function serverUrl(input: string): string {
  let s = input.trim();
  if (!s) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }
  if (/^https?:\/\//i.test(s)) s = s.replace(/^http/i, 'ws');
  if (!/^wss?:\/\//i.test(s)) {
    // at home (an address, or a name without a dot) a server listens on its own
    // port without encryption; anything else is most likely a site
    const host = s.split(/[/:]/)[0];
    const home = /^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(host) || !host.includes('.') || /\.local$/i.test(host);
    const port = /:\d+(\/|$)/.test(s);
    if (home) s = `ws://${port || s.includes('/') ? s : `${s}:${DEFAULT_PORT}`}`;
    else s = `${port && location.protocol !== 'https:' ? 'ws' : 'wss'}://${s}`;
  }
  const u = new URL(s);
  if (!u.hostname) throw new Error('no host');
  if (u.pathname === '/' || u.pathname === '') u.pathname = '/ws';
  u.search = ''; u.hash = '';
  return u.toString();
}

/** The page address of one of a server's HTTP answers. */
export function httpUrl(address: string, path: string): string {
  const u = new URL(serverUrl(address));
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  const [at, query = ''] = path.split('?');
  u.pathname = u.pathname.replace(/\/ws$/, at);
  u.search = query;
  return u.toString();
}

/** An address as short as it can be shown. */
export function shortAddress(address: string): string {
  try { const u = new URL(serverUrl(address)); return u.host + (u.pathname === '/ws' ? '' : u.pathname.replace(/\/ws$/, '')); } catch { return address; }
}

/** A page served over https may not talk to a server without it. */
export function blockedByPage(address: string): boolean {
  try {
    const u = new URL(serverUrl(address));
    return location.protocol === 'https:' && u.protocol === 'ws:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  } catch { return false; }
}

// --- the list on this device ----------------------------------------------------------------

export interface KnownServer {
  /** as typed; '' = the server this page came from */
  address: string;
  label?: string;
  /** who the player is there, and the sign-in that saves the password */
  name?: string;
  token?: string;
}
interface Stored { list: KnownServer[]; last?: string }

const STORE = 'voxelcraft-servers';
/** sign-ins that are only good until the page closes */
const session = new Map<string, string>();
const idOf = (address: string): string => { try { return serverUrl(address); } catch { return address; } };
/** The server the site was built for (VITE_MP_SERVER), or else the one that served this page. */
export const HOME: string = import.meta.env?.VITE_MP_SERVER ?? '';
export const isHome = (address: string): boolean => idOf(address) === idOf(HOME);

function read(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Stored>;
    return { list: Array.isArray(s.list) ? s.list.filter((x) => typeof x?.address === 'string') : [], ...(typeof s.last === 'string' ? { last: s.last } : {}) };
  } catch { return { list: [] }; }
}
function write(s: Stored): void { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* storage blocked: good for this visit */ memory = s; } }
let memory: Stored | null = null;
const load = (): Stored => memory ?? read();

/** Every server to show: the home one first, then those the player added. */
export function knownServers(): KnownServer[] {
  const { list } = load();
  const home = list.find((s) => isHome(s.address)) ?? { address: HOME };
  return [home, ...list.filter((s) => !isHome(s.address))].map((s) => ({ ...s, ...(session.has(idOf(s.address)) ? { token: session.get(idOf(s.address)) } : {}) }));
}
export const knownServer = (address: string): KnownServer | undefined => knownServers().find((s) => idOf(s.address) === idOf(address));

/** Add a server, or change what is kept about it (undefined = forget that part). */
export function keepServer(address: string, more: Partial<Omit<KnownServer, 'address'>> = {}): KnownServer {
  const all = load(), id = idOf(address);
  let s = all.list.find((x) => idOf(x.address) === id);
  if (!s) { s = { address: address.trim() }; all.list.push(s); }
  Object.assign(s, more);
  for (const k of ['label', 'name', 'token'] as const) if (!s[k]) delete s[k];
  write(all);
  return s;
}
export function forgetServer(address: string): void {
  const all = load(), id = idOf(address);
  session.delete(id);
  write({ ...all, list: all.list.filter((x) => idOf(x.address) !== id) });
}
/** Remember who the player is on a server; without `stay` only until the page closes. */
export function keepSignIn(address: string, name: string, token: string | null, stay = true): void {
  const id = idOf(address);
  if (token && !stay) session.set(id, token); else session.delete(id);
  keepServer(address, { name, token: token && stay ? token : undefined });
}
/** A new token for the same sign-in (the password was changed). */
export function renewToken(address: string, token: string): void {
  if (session.has(idOf(address))) session.set(idOf(address), token); else keepServer(address, { token });
}
export const lastServer = (): string | undefined => load().last;
export function keepLast(address: string): void { write({ ...load(), last: address }); }

/** A link that leads friends to a server, or straight to one of its worlds.
 *  `lan` = where others reach this computer, when the page came from itself. */
export function shareLink(address: string, world?: string, lan?: string): string {
  const u = new URL(lan && !address && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? lan : location.href);
  u.search = ''; u.hash = '';
  // (the home server needs no address in it)
  if (address && !(HOME && isHome(address))) u.searchParams.set('server', address);
  if (world) u.searchParams.set('world', world);
  return u.toString();
}
export function linked(): { server?: string; world?: string } {
  const q = new URLSearchParams(location.search), server = q.get('server'), world = q.get('world');
  return { ...(server ? { server } : {}), ...(world ? { world } : {}) };
}

// --- asking a server ------------------------------------------------------------------------------

/** Something went wrong that the player should read: `says` is what, in any language. */
export class Said extends Error {
  constructor(readonly says: Text) { super(msg(says)); }
}
/** What to show for an error, whoever threw it. */
export const wordsOf = (err: unknown): Text => (err instanceof Said ? err.says : typed((err as Error | undefined)?.message || msg('That did not work.')));

/** The server said no; `code` says what about. */
export class ServerSays extends Said {
  constructor(readonly code: ApiCode | 'offline' | 'old' | 'newer' | 'mixed', says: Text) { super(says); }
}

const OFFLINE = m('You are offline. Multiplayer needs a connection; your own worlds play without one.');
export const UNREACHABLE = m('This server can\'t be reached right now.');
export const BAD_ADDRESS = m('That does not look like a server address.');

async function call<T extends object>(address: string, path: string, body?: object, ms = 12_000): Promise<T> {
  if (blockedByPage(address)) throw new ServerSays('mixed', m('This page is secure (https), so the browser won\'t let it reach a server without https. Open the server\'s own page instead.'));
  let url: string;
  try { url = httpUrl(address, path); } catch { throw new ServerSays('offline', BAD_ADDRESS); }
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
  let r: T & { error?: ApiCode; msg?: Text };
  try {
    // (sent as plain text, so that the browser doesn't ask for permission with a request of its own first)
    const res = await fetch(url, { signal: ac.signal, cache: 'no-store', ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
    r = await res.json() as typeof r;
  } catch {
    throw new ServerSays('offline', navigator.onLine === false ? OFFLINE : UNREACHABLE);
  } finally { clearTimeout(timer); }
  if (r?.error) throw new ServerSays(r.error, r.msg ?? m('That did not work.'));
  return r;
}

export interface ServerState extends WorldList { /** how long it takes to answer (ms) */ ms: number }

/** A server's worlds. Throws ServerSays: offline, too old, too new ... */
export async function askWorlds(address: string): Promise<ServerState> {
  const t = performance.now();
  let r: WorldList;
  try { r = await call<WorldList>(address, '/worlds', undefined, 8000); } catch (err) {
    if ((err as ServerSays).code !== 'offline') throw err;
    // there, but from before it had a list of worlds?
    const old = await call<{ protocol?: number }>(address, '/status', undefined, 5000).catch(() => null);
    throw typeof old?.protocol === 'number' ? tooOld() : err;
  }
  if (!Array.isArray(r?.worlds) || typeof r.server?.protocol !== 'number') throw new ServerSays('offline', m('There is no game server at this address.'));
  if (r.server.protocol < PROTOCOL) throw tooOld();
  if (r.server.protocol > PROTOCOL) throw new ServerSays('newer', m('This server runs a newer version of the game. Reload the page to update.'));
  let ms = performance.now() - t;
  // without the time it took to connect, where the browser tells
  const e = performance.getEntriesByName?.(httpUrl(address, '/worlds')).pop() as PerformanceResourceTiming | undefined;
  if (e && e.responseStart > e.requestStart && e.requestStart >= t) ms = e.responseStart - e.requestStart;
  performance.clearResourceTimings?.();
  return { ...r, ms: Math.max(1, Math.round(ms)) };
}
const tooOld = (): ServerSays => new ServerSays('old', m('This server runs an older version of the game. Whoever runs it has to update it first.'));

export const askName = (address: string, name: string): Promise<{ need: NameState; name: string; msg?: Text }> => call(address, `/name?n=${encodeURIComponent(name)}`);
export const signIn = (address: string, name: string, password: string, create: boolean): Promise<Me> => call(address, '/signin', { name, password, create });

type As = Pick<KnownServer, 'address' | 'name' | 'token'>;
const as = <T extends object>(s: As, path: string, more: object = {}): Promise<T> => call<T>(s.address, path, { name: s.name, token: s.token, ...more });
export const askMe = (s: As): Promise<Me> => as(s, '/me');
export const signOut = (s: As): Promise<object> => as(s, '/signout');
export const askTicket = (s: As, world: string, password?: string): Promise<JoinTicket> => as(s, '/join', { world, ...(password ? { password } : {}) });
export const createWorld = (s: As, w: { title: string; mode: NetMode; seed?: string; password?: string }): Promise<WorldsChanged> => as(s, '/create', w);
export const editWorld = (s: As, world: string, set: { name?: string; mode?: NetMode; max?: number; password?: string | null }): Promise<WorldsChanged> => as(s, '/edit', { world, set });
export const deleteWorld = (s: As, world: string, confirm: string): Promise<WorldsChanged> => as(s, '/delete', { world, confirm });
export const restoreWorld = (s: As, world: string): Promise<WorldsChanged> => as(s, '/restore', { world });

export type { ServerInfo, WorldCard };
