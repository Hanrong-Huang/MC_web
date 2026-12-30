// The multiplayer world, independent of where it runs: the Node server
// (server/server.ts) and the Cloudflare Durable Object (worker/index.ts) both
// drive one of these. It holds the world's memory (seed, the latest state of
// every edited cell, each player's save by name, accounts, land claims, the
// day clock, who's asleep) and relays poses, cells and chat between
// connections. No Node or Workers APIs in here: sockets come in through the
// small Socket interface and persistence reads the per-key dirty sets.
//
//   validate.ts   what may be stored or passed on at all
//   accounts.ts   passwords and sign-in tokens
//   limits.ts     rate limits, wrong-password locks
//   relay.ts      who hears about which entity, how often
//   commands.ts   the chat commands
//   storage.ts    how a world is written down

import {
  PROTOCOL, NET_REV, NEW_WORLD_GENV, NET_DAY_LENGTH, cleanName, cleanChat, nameProblem, passwordProblem, isDim,
  ENT_FLAGS,
  type CellState, type Claim, type ClientMsg, type EndCode, type GoneWhy, type NameState, type Place, type ServerMsg, type Pose,
  type PlayerSave, type NetAction, type NetMode, type NetWeather, type EntState,
} from '../src/net/protocol';
import { cellHash, eachMove, isVehicle, unpackPose } from '../src/net/pack';
import { claimAt, mayEdit, sameName } from '../src/net/claims';
import { B } from '../src/engine/Blocks';
import { runCommand } from './commands';
import { checkPassword, checkToken, issueToken, randomId, sameSecret, setPassword, type Account } from './accounts';
import { Limits, PasswordGuard } from './limits';
import { Relay, View, type NetEnt } from './relay';
import {
  cellPos, cleanEnt, cleanFx, cleanHit, cleanPose, cleanSave, onlyUsed, validCell, validContainerCommit, validContainerRef, validLeasedCellUpdate,
} from './validate';

export type { Place } from '../src/net/protocol';

export interface Socket {
  send(data: string): void;
  close(): void;
  /** false once the socket has closed (sends are dropped) */
  readonly open: boolean;
  /** when the platform last answered a keep-alive by itself (ms) */
  lastPing?(): number;
}

export interface Ban { name: string; by: string; at: number; reason?: string; /** address that may not make new characters for a week */ ip?: string }
export interface Mute { by: string; until: number }

export interface WorldData {
  seed: number;
  /** terrain generator version (worlds from before it was stored are 1) */
  genV: number;
  mode: NetMode;
  dayTime: number;
  /** `${dim}|${x},${y},${z}` → latest state */
  cells: Map<string, CellState>;
  /** player name → their save */
  players: Map<string, PlayerSave>;
  /** player name → /sethome spot */
  homes: Map<string, Place>;
  /** world spawn set by an admin (/setspawn); unset = the seed's spawn */
  spawn?: Place;
  /** the seed's spawn, as seen from where the first new character appeared */
  seedSpawn?: Place;
  weather: NetWeather;
  /** seconds of the current weather left (the server rolls the next) */
  weatherLeft: number;
  /** player name → password hash and devices */
  accounts: Map<string, Account>;
  warps: Map<string, Place>;
  claims: Claim[];
  /** by lower-case name */
  bans: Map<string, Ban>;
  mutes: Map<string, Mute>;
  /** boats and minecarts: they stay where they were left */
  vehicles: Map<string, EntState>;
  /** the next connection id: never used twice, because entity ids start with it */
  nextId: number;
  /** a client that knows passwords has played here: older ones must reload */
  modern: boolean;
}

export interface CoreOptions {
  world: string;
  maxPlayers: number;
  /** `/login <password>` makes a player an admin for the session (unset = nobody can) */
  adminPassword?: string;
  log?: (line: string) => void;
  /** clock (tests) */
  now?: () => number;
}

export interface Conn {
  id: number;
  sock: Socket;
  ip: string;
  /** the client's NET_REV (1 = from before passwords) */
  rev: number;
  name: string;
  pose: Pose | null;
  poseV: number;
  view: View;
  sleeping: boolean;
  joined: boolean;
  /** logged in with the admin password (or /op'd) this session */
  admin: boolean;
  mode: NetMode;
  /** secret that resumes this session after a dropped connection */
  sid: string;
  /** the connection dropped at this time; the session waits for it to come back */
  away: number;
  /** ... for so long that the others were told and took over what it simulated */
  handed: boolean;
  /** this socket was handed to an earlier session */
  into?: Conn;
  /** signing in: the name asked for, and whether an answer is being checked */
  wants: string;
  busy: boolean;
  tempPw: boolean;
  since: number;
  seen: number;
  /** last numbered message handled / reported as stored */
  q: number;
  acked: number;
  limits: Limits;
  /** strikes against the frame limit */
  over: number;
  poseAt: number;
  /** a jump the server knows about (teleport, respawn) is fine until then */
  jumpUntil: number;
  pulls: number;
  pullAt: number;
  joinedAt: number;
  /** where they last died or teleported from (/back) */
  back?: Place;
  /** last whisper partner (/r) */
  whisper?: string;
  told: { [what: string]: number };
  /** waiting for a last save before someone else signs in with this name */
  onSave?: () => void;
}

const MAX_CELLS_PER_MSG = 8192;
/** entity updates only go to players within this many blocks (same dimension) */
const ENT_RELAY_RANGE = 160;
/** an owner this far from its entity hands it to a player ≥ HANDOFF_MARGIN closer */
const HANDOFF_DIST = 48;
const HANDOFF_MARGIN = 16;
const MAX_ENTS_PER_OWNER = 800;
/** an unattended boat or cart is woken by a player this close, and parked again beyond PARK_DIST */
const WAKE_DIST = 72;
const PARK_DIST = 128;
const MAX_VEHICLES = 500;
/** a dropped connection can carry on with its session for this long */
export const RESUME_MS = 45_000;
/** a drop shorter than this goes unnoticed by the others */
const BLIP_MS = 4000;
/** no word on where they are for this long: their game is in the background and simulates nothing */
const ASLEEP_MS = 6000;
/** connections from one address (a household, a school) */
const PER_ADDRESS = 16;
/** nothing at all heard for this long: the connection is dead */
export const DEAD_MS = 40_000;
const LEGACY_DEAD_MS = 5 * 60_000;
const SIGNIN_MS = 3 * 60_000;
const KICK_COOLDOWN = 60_000;
const BAN_IP_MS = 7 * 24 * 3600_000;
/** blocks from the player that count as their own doing */
const REACH = 14;
/** edits farther than any loaded chunk can't be real */
const FARTHEST = 600;
/** horizontal speed nobody reaches, plus the longest sudden hop (a warp pearl) */
const MAX_SPEED = 90;
const HOP = 90;

/** cells per outgoing message: ~60-200 bytes each, well under 1 MiB */
export const CELLS_PER_BATCH = 3000;

/** Seed from text the way the title screen does it (digits = that number, else a string hash). */
export function parseSeed(raw: string | undefined): number {
  if (!raw) return (Math.random() * 0x7fffffff) | 0;
  if (/^-?\d+$/.test(raw)) return parseInt(raw, 10) | 0;
  let seed = 0;
  for (const ch of raw) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  return seed;
}

export function newWorld(seed: number, mode: NetMode): WorldData {
  return {
    seed, genV: NEW_WORLD_GENV, mode, dayTime: 0.1, cells: new Map(), players: new Map(), homes: new Map(), weather: 'clear', weatherLeft: 300,
    accounts: new Map(), warps: new Map(), claims: [], bans: new Map(), mutes: new Map(), vehicles: new Map(), nextId: 1, modern: false,
  };
}

export class WorldCore {
  readonly conns = new Map<number, Conn>();
  /** One editor per chest/furnace. Clients commit each item change while the
   *  lease is held; close or disconnect releases it. */
  private readonly containerLocks = new Map<string, number>();
  private readonly clientContainer = new Map<number, string>();
  private skipTimer: ReturnType<typeof setTimeout> | null = null;
  private sinceSync = 0;
  private sinceClock = 0;
  private sinceRebalance = 0;
  /** networked entities (only boats and carts are kept: mobs respawn, drops are short-lived) */
  readonly relay = new Relay();
  get ents(): Map<string, NetEnt> { return this.relay.ents; }
  /** what changed since the adapter last persisted (it clears these through `stored`) */
  readonly dirtyCells = new Set<string>();
  readonly dirtyPlayers = new Set<string>();
  readonly dirtyAccounts = new Set<string>();
  readonly dirtyVehicles = new Set<string>();
  /** moved since they were last written (written when they come to rest or are left) */
  private readonly rolling = new Set<string>();
  dirtyMeta = false;
  /** counts cell changes, so a client that was away gets just what it missed */
  private cellSeq = 0;
  private readonly cellAt = new Map<string, { s: number; by: number; t: number }>();
  readonly guard = new PasswordGuard();
  private readonly kicked = new Map<string, number>();
  /** teleport requests: who is asked → who asks, until when */
  readonly requests = new Map<number, { from: number; until: number }[]>();

  constructor(readonly data: WorldData, readonly opts: CoreOptions) {
    for (const [id, s] of data.vehicles) this.relay.put(id, 0, s);
    // skip ahead: ids handed out just before a crash may not have been written down
    if (data.modern || data.players.size) data.nextId += 100;
  }

  now(): number { return this.opts.now?.() ?? Date.now(); }

  get dirty(): boolean {
    return this.dirtyMeta || this.dirtyCells.size > 0 || this.dirtyPlayers.size > 0 || this.dirtyAccounts.size > 0 || this.dirtyVehicles.size > 0;
  }

  /** The adapter wrote every dirty row down: tell the clients what is safe now. */
  stored(): void {
    this.dirtyMeta = false;
    this.dirtyCells.clear();
    this.dirtyPlayers.clear();
    this.dirtyAccounts.clear();
    this.dirtyVehicles.clear();
    for (const c of this.conns.values()) {
      if (c.joined && !c.away && c.q > c.acked) { c.acked = c.q; this.send(c, { t: 'ack', q: c.q }); }
    }
  }

  log(line: string): void { this.opts.log?.(line); }

  /** Everyone playing (a session whose connection just dropped still counts). */
  online(): Conn[] {
    return [...this.conns.values()].filter((c) => c.joined);
  }
  /** ... of those, the ones really connected right now. */
  private here(): Conn[] {
    return [...this.conns.values()].filter((c) => c.joined && !c.away);
  }

  // --- connections ---------------------------------------------------------------

  connect(sock: Socket, ip = '?'): Conn {
    const now = this.now();
    const c: Conn = {
      id: this.data.nextId++, sock, ip, rev: 1, name: '', pose: null, poseV: 0, view: new View(), sleeping: false, joined: false, admin: false,
      mode: this.data.mode, sid: '', away: 0, handed: false, wants: '', busy: false, tempPw: false, since: now, seen: now, q: 0, acked: 0, limits: new Limits(), over: 0,
      poseAt: 0, jumpUntil: 0, pulls: 0, pullAt: 0, joinedAt: 0, told: {},
    };
    this.conns.set(c.id, c);
    return c;
  }

  /** The socket of `c` closed. A session that didn't say goodbye waits a while
   *  for its client to come back. */
  disconnect(c: Conn): void {
    const s = c.into ?? c;
    if (c.into && s.sock !== c.sock) return; // an old socket of a session that moved on
    if (!this.conns.has(s.id)) return;
    if (!s.joined) { this.conns.delete(s.id); return; }
    if (s.away) return;
    if (s.rev < 2) { this.end(s); return; }
    // (most drops are over in a second: nobody else has to notice, see sweep)
    s.away = this.now();
    s.handed = false;
    s.sleeping = false;
    this.updateSleepers();
    s.onSave?.();
  }

  /** The session is over for good. */
  end(c: Conn, quiet = false): void {
    if (!this.conns.delete(c.id) || !c.joined) return;
    c.joined = false;
    this.releaseContainer(c.id);
    this.orphan(c, false);
    this.requests.delete(c.id);
    if (!c.handed) this.broadcast({ t: 'leave', id: c.id, name: c.name });
    if (!quiet) this.system(`${c.name} left the game`);
    const a = this.data.accounts.get(c.name);
    if (a) { a.seen = this.now(); this.dirtyAccounts.add(a.name); }
    this.updateSleepers();
    c.onSave?.();
  }

  /** Tell a client why it has to go, and close its connection. */
  refuse(c: Conn, code: EndCode, msg: string): void {
    this.send(c, { t: 'error', msg, code });
    c.sock.close();
    if (c.joined) this.end(c, code === 'replaced' || code === 'kicked' || code === 'banned'); else this.conns.delete(c.id);
  }

  private releaseContainer(clientId: number, expected?: string): void {
    const held = this.clientContainer.get(clientId);
    if (held && (expected === undefined || held === expected)) {
      if (this.containerLocks.get(held) === clientId) {
        this.containerLocks.delete(held);
        this.broadcastContainerLock(held, null);
      }
      this.clientContainer.delete(clientId);
    }
  }

  private broadcastContainerLock(key: string, owner: number | null, only?: Conn): void {
    const bar = key.indexOf('|');
    if (bar < 0) return;
    const msg: ServerMsg = {
      t: 'containerLock', d: key.slice(0, bar) as CellState['d'], k: key.slice(bar + 1), owner,
    };
    if (only) this.send(only, msg);
    else this.broadcast(msg);
  }

  send(c: Conn, msg: ServerMsg): void {
    if (c.sock.open) c.sock.send(JSON.stringify(msg));
  }

  broadcast(msg: ServerMsg, except?: Conn): void {
    const data = JSON.stringify(msg);
    for (const c of this.conns.values()) {
      if (c !== except && c.joined && c.sock.open) c.sock.send(data);
    }
  }

  /** A line from the game itself to one player. */
  say(c: Conn, text: string): void { this.send(c, { t: 'chat', from: null, text }); }

  system(text: string): void {
    this.broadcast({ t: 'chat', from: null, text });
    this.log(`[chat] * ${text}`);
  }

  // --- the clock (call about once a second) --------------------------------------

  tick(dt: number): void {
    const w = this.data, now = this.now();
    w.dayTime = (w.dayTime + dt / NET_DAY_LENGTH) % 1;
    this.sinceSync += dt;
    if (this.sinceSync >= 10) {
      this.sinceSync = 0;
      this.broadcast({ t: 'time', dayTime: w.dayTime });
    }
    // the clock and boats under way don't need writing more often than this
    this.sinceClock += dt;
    if (this.sinceClock >= 60) {
      this.sinceClock = 0;
      this.dirtyMeta = true;
      for (const id of this.rolling) this.dirtyVehicles.add(id);
      this.rolling.clear();
    }
    // weather is the server's: roll the next spell when this one runs out
    // (the same odds the single-player Weather uses)
    w.weatherLeft -= dt;
    if (w.weatherLeft <= 0) this.setWeather(this.rollWeather());
    this.sinceRebalance += dt;
    if (this.sinceRebalance >= 2) { this.sinceRebalance = 0; this.rebalance(); }
    this.sweep(now);
    this.relay.flush(this.here(), now, (c, m) => this.send(c as Conn, m));
  }

  /** Close connections that went silent, and sessions nobody came back to. */
  private sweep(now: number): void {
    for (const c of [...this.conns.values()]) {
      if (c.away) {
        if (now - c.away > RESUME_MS) this.end(c);
        else if (!c.handed && now - c.away > BLIP_MS) {
          c.handed = true;
          this.orphan(c, true);
          this.broadcast({ t: 'leave', id: c.id, name: c.name });
        }
        continue;
      }
      const heard = Math.max(c.seen, c.sock.lastPing?.() ?? 0);
      const quiet = now - heard > (c.joined && c.rev < 2 ? LEGACY_DEAD_MS : DEAD_MS);
      if (quiet || (!c.joined && now - c.since > SIGNIN_MS)) { c.sock.close(); this.disconnect(c); }
    }
  }

  // --- networked entities --------------------------------------------------------

  private dist2(c: Conn, s: EntState): number {
    const p = c.pose;
    if (!p || p.dim !== s.d) return Infinity;
    return Math.hypot(p.x - s.x, p.z - s.z);
  }

  /** Another player's pet or the mount someone is riding stays with its owner. */
  private protectedFrom(e: NetEnt, c: Conn): boolean {
    if (e.s.on && e.s.on !== c.name) return true;
    return !!((e.s.f ?? 0) & ENT_FLAGS.ridden) && e.owner !== c.id && e.owner !== 0;
  }

  /** Is their game running, not just their connection? */
  private running(c: Conn): boolean { return !c.away && (c.rev < 2 || this.now() - c.poseAt < ASLEEP_MS); }

  private nearestTo(s: EntState, except?: Conn): { c: Conn; d: number } | null {
    let best: { c: Conn; d: number } | null = null;
    for (const o of this.here()) {
      if (o === except || !this.running(o)) continue;
      const d = this.dist2(o, s);
      if (d < (best?.d ?? Infinity)) best = { c: o, d };
    }
    return best;
  }

  private setOwner(id: string, e: NetEnt, owner: Conn | null): void {
    const was = this.conns.get(e.owner);
    e.owner = owner?.id ?? 0;
    const now = this.now();
    for (const c of this.here()) {
      // whoever has it on screen, whoever had it, whoever gets it
      if (c.rev >= 2 && c !== was && c !== owner && !c.view.known.has(id)) continue;
      this.relay.told(c, id, c === owner, now);
      this.send(c, { t: 'owner', id, owner: e.owner, s: e.s });
    }
  }

  private drop(ids: string[], why: GoneWhy, except?: Conn): void {
    if (!ids.length) return;
    const hold = new Map<string, NetEnt>();
    for (const id of ids) {
      const e = this.ents.get(id);
      if (!e) continue;
      hold.set(id, e);
      this.relay.delete(id);
      this.forgetVehicle(id);
    }
    for (const c of this.here()) {
      if (c === except) continue;
      const mine = c.rev < 2 ? ids : ids.filter((id) => c.view.known.has(id) || hold.get(id)?.owner === c.id);
      for (const id of mine) c.view.known.delete(id);
      if (mine.length) this.send(c, { t: 'egone', ids: mine, why });
    }
  }

  private forgetVehicle(id: string): void {
    if (this.data.vehicles.delete(id)) this.dirtyVehicles.add(id);
    this.rolling.delete(id);
  }

  /** A player left: their pets go with them, boats and carts stay where they
   *  are, the rest pass to the nearest player in range. `waiting` = they may be
   *  back in a moment: what nobody else is near just waits. */
  private orphan(c: Conn, waiting: boolean): void {
    const gone: string[] = [];
    for (const [id, e] of this.ents) {
      if (e.owner !== c.id) continue;
      if (e.s.on === c.name) { if (!waiting) gone.push(id); continue; }
      const heir = this.nearestTo(e.s, c);
      if (isVehicle(e.s.k)) {
        if (e.s.f) e.s.f &= ~ENT_FLAGS.ridden;
        this.park(id, e, heir && heir.d < WAKE_DIST ? heir.c : null);
      } else if (heir && heir.d < ENT_RELAY_RANGE) this.setOwner(id, e, heir.c);
      else if (!waiting) gone.push(id);
    }
    this.drop(gone, 'despawn');
  }

  /** Leave a boat or cart with `next`, or with nobody: it stays put until
   *  someone comes near. */
  private park(id: string, e: NetEnt, next: Conn | null): void {
    e.s.vx = 0; e.s.vz = 0;
    this.setOwner(id, e, next);
    if (this.data.vehicles.has(id)) { this.dirtyVehicles.add(id); this.rolling.delete(id); }
  }

  /** Every 2 s: an entity its owner has walked away from goes to someone nearer. */
  private rebalance(): void {
    for (const [id, e] of this.ents) {
      const vehicle = isVehicle(e.s.k);
      const owner = this.conns.get(e.owner);
      if (!owner) {
        const best = this.nearestTo(e.s);
        if (best && best.d < WAKE_DIST) this.setOwner(id, e, best.c);
        continue;
      }
      if (owner.away && !owner.handed) continue; // back in a moment, most likely
      const ownerD = this.running(owner) ? this.dist2(owner, e.s) : Infinity;
      if (ownerD < HANDOFF_DIST) continue;
      const best = this.nearestTo(e.s, owner);
      if (best && best.d <= ownerD - HANDOFF_MARGIN && !this.protectedFrom(e, best.c) && best.d < ENT_RELAY_RANGE) this.setOwner(id, e, best.c);
      else if (vehicle && ownerD > PARK_DIST && !owner.away) this.park(id, e, null);
    }
  }

  private relayEnts(from: Conn, list: EntState[]): void {
    if (!list.length) return;
    for (const o of this.here()) {
      if (o === from || !o.pose || o.rev >= 2) continue;
      const near = list.filter((s) => this.dist2(o, s) < ENT_RELAY_RANGE);
      if (near.length) this.send(o, { t: 'ents', from: from.id, list: near });
    }
  }

  private rollWeather(): NetWeather {
    const r = Math.random();
    if (this.data.weather === 'clear') return r < 0.15 ? 'thunder' : 'rain';
    if (this.data.weather === 'rain' && r < 0.3) return 'thunder';
    return 'clear';
  }

  setWeather(kind: NetWeather, seconds?: number): void {
    const w = this.data;
    w.weather = kind;
    w.weatherLeft = seconds ?? (kind === 'clear' ? 100 + Math.random() * 160 : kind === 'rain' ? 80 + Math.random() * 120 : 50 + Math.random() * 70);
    this.dirtyMeta = true;
    this.broadcast({ t: 'weather', kind });
  }

  /** A joined player by name: exact (any case) first, then a unique prefix. */
  findPlayer(name: string): Conn | null {
    const on = this.online();
    const n = name.toLowerCase();
    const exact = on.find((c) => c.name.toLowerCase() === n);
    if (exact) return exact;
    const pre = on.filter((c) => c.name.toLowerCase().startsWith(n));
    return pre.length === 1 ? pre[0] : null;
  }

  /** The name a character is stored under: as typed if it exists, else one that
   *  only differs in upper and lower case. Null = nobody has it. */
  knownName(name: string): string | null {
    const { players, accounts } = this.data;
    if (players.has(name) || accounts.has(name)) return name;
    const n = name.toLowerCase();
    for (const k of accounts.keys()) if (k.toLowerCase() === n) return k;
    for (const k of players.keys()) if (k.toLowerCase() === n) return k;
    return null;
  }

  /** What someone needs to join as `raw` (also asked by the title screen while typing). */
  nameState(raw: string): { need: NameState; name: string; msg?: string } {
    if (!raw.trim()) return { need: 'bad', name: '', msg: nameProblem('')! };
    const known = this.knownName(cleanName(raw)) ?? this.knownName(cleanName(raw.normalize('NFC')));
    if (known) return { need: this.data.accounts.get(known)?.pw ? 'password' : 'claim', name: known };
    const msg = nameProblem(raw);
    return msg ? { need: 'bad', name: raw, msg } : { need: 'new', name: raw.normalize('NFC').trim() };
  }

  // --- sleeping: the night skips once everyone in the Overworld is in bed ------------

  private awakeCandidates(): Conn[] {
    return this.here().filter((c) => (c.pose?.dim ?? 'overworld') === 'overworld' && !c.pose?.dead && (!c.pose || this.running(c)));
  }

  private updateSleepers(): void {
    const overworld = this.awakeCandidates();
    const n = overworld.filter((c) => c.sleeping).length;
    this.broadcast({ t: 'sleepers', n, total: overworld.length });
    const allAsleep = overworld.length > 0 && n === overworld.length;
    if (allAsleep && !this.skipTimer) {
      // give the clients' fade-to-black a moment before the sun comes up
      this.skipTimer = setTimeout(() => {
        this.skipTimer = null;
        const still = this.awakeCandidates();
        if (still.length === 0 || still.some((c) => !c.sleeping)) return;
        this.data.dayTime = 0;
        this.dirtyMeta = true;
        for (const c of still) c.sleeping = false;
        this.broadcast({ t: 'time', dayTime: 0, skip: true });
        if (this.data.weather !== 'clear') this.setWeather('clear'); // vanilla: sleeping clears the storm
        this.system('Everyone slept — good morning!');
      }, 1500);
    } else if (!allAsleep && this.skipTimer) {
      clearTimeout(this.skipTimer);
      this.skipTimer = null;
    }
  }

  // --- joining ----------------------------------------------------------------------

  private hello(c: Conn, msg: Extract<ClientMsg, { t: 'hello' }>): void {
    if (msg.v !== PROTOCOL) {
      this.refuse(c, 'version', `Version mismatch (server ${PROTOCOL}, client ${msg.v}). Refresh the page.`);
      return;
    }
    c.rev = Number.isInteger(msg.rev) && msg.rev! > 1 ? msg.rev! : 1;
    if (c.rev < 2) { this.legacyHello(c, String(msg.name ?? '')); return; }

    // the same page, back after a dropped connection: carry on where it was
    if (typeof msg.sid === 'string' && msg.sid.length > 20) {
      for (const s of this.conns.values()) {
        if (s.joined && s.sid === msg.sid) { this.resume(s, c, Number.isInteger(msg.since) ? msg.since! : -1); return; }
      }
    }
    if (c.busy) return;
    if (c.ip !== '?' && [...this.conns.values()].filter((o) => o.ip === c.ip).length > PER_ADDRESS) {
      this.refuse(c, 'full', 'Too many connections from your network.');
      return;
    }
    const st = this.nameState(String(msg.name ?? ''));
    if (st.need === 'bad') { this.refuse(c, 'name', st.msg!); return; }
    c.wants = st.name;
    if (this.barred(c)) return;
    const a = this.data.accounts.get(st.name);
    if (a && typeof msg.tok === 'string') {
      c.busy = true;
      void checkToken(a, msg.tok, this.now()).then((ok) => {
        c.busy = false;
        if (c.joined || !this.conns.has(c.id)) return;
        if (ok) { this.dirtyAccounts.add(a.name); void this.admit(c, a, msg.tok!, msg.sid); }
        else this.send(c, { t: 'auth', need: 'password', name: st.name, err: 'Your saved sign-in has run out. Enter your password.' });
      });
      return;
    }
    this.send(c, { t: 'auth', need: st.need, name: st.name });
  }

  /** Banned, just kicked, or a new character from a banned address? */
  private barred(c: Conn): boolean {
    const now = this.now(), name = c.wants;
    const ban = this.data.bans.get(name.toLowerCase());
    if (ban) { this.refuse(c, 'banned', `You are banned from this server${ban.reason ? `: ${ban.reason}` : '.'}`); return true; }
    const until = this.kicked.get(name.toLowerCase()) ?? 0;
    if (until > now) { this.refuse(c, 'kicked', `You were kicked. You can come back in ${Math.ceil((until - now) / 1000)} seconds.`); return true; }
    if (!this.knownName(name)) {
      for (const b of this.data.bans.values()) {
        if (b.ip && b.ip === c.ip && now - b.at < BAN_IP_MS) { this.refuse(c, 'banned', 'New characters can\'t be made from here right now.'); return true; }
      }
    }
    return false;
  }

  /** The answer to `auth`: check the password, or set the first one. */
  private async signIn(c: Conn, pw: unknown): Promise<void> {
    if (c.busy || !c.wants) return;
    const now = this.now();
    const again = (err: string): void => this.send(c, { t: 'auth', need: this.nameState(c.wants).need, name: c.wants, err });
    if (typeof pw !== 'string' || !c.limits.secrets.take(now)) { again('Too many tries. Wait a few seconds.'); return; }
    const wait = this.guard.wait(c.wants, c.ip, now);
    if (wait) { again(`Too many wrong passwords. Try again in ${wait < 90 ? `${wait} seconds` : `${Math.ceil(wait / 60)} minutes`}.`); return; }
    const st = this.nameState(c.wants);
    if (st.need === 'bad') { this.refuse(c, 'name', st.msg!); return; }
    let a = this.data.accounts.get(st.name);
    c.busy = true;
    try {
      if (a?.pw) {
        if (!(await checkPassword(a, pw))) {
          const left = this.guard.wrong(st.name, c.ip, this.now());
          again(left > 0 ? `Wrong password. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Wrong password. This name is locked here for a while.');
          return;
        }
        this.guard.right(st.name, c.ip);
      } else {
        const bad = passwordProblem(pw);
        if (bad) { again(bad); return; }
        if (st.need === 'new' && !this.guard.mayCreate(c.ip, now)) { again('Too many new characters from here. Try again in a few minutes.'); return; }
        const fresh: Account = a ?? { name: st.name, created: now, seen: now };
        await setPassword(fresh, pw);
        // someone else may have taken the name while the hash was being made
        const other = this.data.accounts.get(this.knownName(st.name) ?? st.name);
        if (other?.pw && other !== fresh) { again('Someone else just took that name. Pick another one.'); return; }
        a = fresh;
        this.data.accounts.set(a.name, a);
        this.dirtyAccounts.add(a.name);
      }
    } finally { c.busy = false; }
    if (c.joined || !this.conns.has(c.id) || !c.sock.open) return;
    if (this.barred(c)) return;
    const tok = await issueToken(a, this.now());
    this.dirtyAccounts.add(a.name);
    await this.admit(c, a, tok);
  }

  /** Signed in as `a`: take the character over from wherever it was playing, then enter. */
  private async admit(c: Conn, a: Account, tok: string, sid?: string): Promise<void> {
    const other = this.online().find((o) => o !== c && o.name === a.name);
    if (other) {
      if (sid && !other.away) { this.refuse(c, 'replaced', `${a.name} is playing on another device.`); return; }
      if (!other.away) {
        // let it hand in what it has not saved yet
        this.send(other, { t: 'flush' });
        await new Promise<void>((done) => {
          const t = setTimeout(done, 900);
          other.onSave = () => { clearTimeout(t); done(); };
        });
        delete other.onSave;
      }
      if (other.joined) {
        this.send(other, { t: 'error', code: 'replaced', msg: 'You joined from another device, so this one was signed out.' });
        this.end(other, true);
        other.sock.close();
      }
      if (c.joined || !this.conns.has(c.id) || !c.sock.open) return;
    }
    if (this.online().length >= this.opts.maxPlayers) { this.refuse(c, 'full', 'The server is full.'); return; }
    a.seen = this.now();
    c.sid = randomId(18);
    const same = !!sid && a.by === sid; // nobody has played this character since that session
    a.by = c.sid;
    this.dirtyAccounts.add(a.name);
    this.enter(c, a.name, { tok, sid: c.sid, ...(a.pw?.temp ? { newpw: true } : {}), ...(same ? { same: true } : {}) }, !!other);
  }

  /** A client from before passwords. It may play until a newer one has joined;
   *  after that the world can hold things it can't show. */
  private legacyHello(c: Conn, raw: string): void {
    let name = cleanName(raw);
    c.wants = name;
    const known = this.knownName(name);
    if (this.data.modern || this.data.genV > 1 || (known && this.data.accounts.get(known)?.pw)) {
      this.refuse(c, 'version', 'The game has been updated. Reload the page to join (your things are safe).');
      return;
    }
    if (this.barred(c)) return;
    if (this.online().length >= this.opts.maxPlayers) { this.refuse(c, 'full', 'The server is full.'); return; }
    const taken = new Set(this.online().map((o) => o.name.toLowerCase()));
    if (taken.has(name.toLowerCase())) {
      let k = 2;
      while (taken.has(`${name}${k}`.toLowerCase())) k++;
      name = `${name}${k}`;
    }
    this.enter(c, name, {});
  }

  private welcome(c: Conn, extra: Partial<Extract<ServerMsg, { t: 'welcome' }>>): void {
    const w = this.data;
    this.send(c, {
      t: 'welcome', id: c.id, name: c.name, world: this.opts.world, seed: w.seed, mode: w.mode, dayTime: w.dayTime,
      cells: [], weather: w.weather,
      players: this.here().filter((o) => o !== c).map((o) => ({ id: o.id, name: o.name, pose: o.pose ?? undefined })),
      you: w.players.get(c.name) ?? null,
      rev: NET_REV, genV: w.genV,
      ...(c.rev >= 2 ? { admin: c.admin, warps: [...w.warps.keys()], claims: w.claims } : {}),
      ...extra,
    });
  }

  /** The edits a client is missing, in batches (hosted WebSockets cap a message at ~1 MiB). */
  private sendCells(c: Conn, since: number): void {
    let batch: CellState[] = [];
    const out = (): void => { if (batch.length) this.send(c, { t: 'cells', from: 0, cells: batch, s: this.cellSeq }); batch = []; };
    for (const [key, cell] of this.data.cells) {
      if (since >= 0 && (this.cellAt.get(key)?.s ?? 0) <= since) continue;
      batch.push(cell);
      if (batch.length >= CELLS_PER_BATCH) out();
    }
    out();
    // Locks are transient rather than persisted, but a joining client must
    // know about every lease before it can safely destroy a container.
    for (const [key, owner] of this.containerLocks) this.broadcastContainerLock(key, owner, c);
    if (c.rev >= 2) this.send(c, { t: 'synced' });
  }

  private enter(c: Conn, name: string, extra: Partial<Extract<ServerMsg, { t: 'welcome' }>>, quiet = false): void {
    const w = this.data, now = this.now();
    if (c.rev >= 2 && !w.modern) {
      w.modern = true;
      for (const o of this.online()) if (o.rev < 2) this.refuse(o, 'version', 'The game has been updated. Reload the page to keep playing.');
    }
    c.name = name;
    c.joined = true;
    c.joinedAt = now;
    c.jumpUntil = now + 30_000;
    c.mode = w.players.get(name)?.gameMode ?? w.mode;
    this.dirtyMeta = true; // (nextId moved on)
    this.welcome(c, extra);
    this.sendCells(c, -1);
    this.broadcast({ t: 'join', id: c.id, name }, c);
    if (!quiet) this.system(`${name} joined the game`);
  }

  /** The new connection `c` carries on with session `s`. */
  private resume(s: Conn, c: Conn, since: number): void {
    const old = s.sock;
    this.conns.delete(c.id);
    c.into = s;
    s.sock = c.sock;
    s.ip = c.ip;
    if (old !== c.sock) old.close();
    const now = this.now(), was = s.handed;
    s.away = 0;
    s.handed = false;
    s.seen = now;
    s.joinedAt = now;
    s.jumpUntil = now + 30_000;
    s.view = new View();
    this.welcome(s, { sid: s.sid, resumed: true, q: s.q });
    this.sendCells(s, since);
    if (was) this.broadcast({ t: 'join', id: s.id, name: s.name }, s);
  }

  // --- messages ---------------------------------------------------------------------

  message(from: Conn, raw: string): void {
    const c = from.into ?? from;
    if (from.into && c.sock !== from.sock) return;
    const now = this.now();
    c.seen = now;
    if (raw === 'ping') { if (c.sock.open) c.sock.send('pong'); return; }
    if (!c.limits.frames.take(now)) {
      if (++c.over > 400) this.refuse(c, 'flood', 'Your game sent far too much at once.');
      return;
    }
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return; }
    // (keep handling what is left in this frame only while the session is there)
    for (const m of (Array.isArray(data) ? data.slice(0, 64) : [data]) as ClientMsg[]) {
      if (!m || typeof m !== 'object') continue;
      if (!c.joined) {
        if (!this.conns.has(c.id)) return;
        if (m.t === 'hello') this.hello(c, m);
        else if (m.t === 'auth') void this.signIn(c, m.pw);
        if (c.into) return;
        continue;
      }
      this.handle(c, m, now);
      if (!c.joined) return;
    }
    this.relay.flush(this.here(), now, (v, msg) => this.send(v as Conn, msg));
  }

  private handle(c: Conn, msg: ClientMsg, now: number): void {
    const w = this.data;
    const seq = (msg as { q?: unknown }).q;
    if (Number.isInteger(seq)) {
      if ((seq as number) <= c.q) return; // sent again after a reconnect, but it had arrived
      c.q = seq as number;
    }
    switch (msg.t) {
      case 'pose': this.pose(c, cleanPose(msg.p), now); break;
      case 'p': this.pose(c, unpackPose(msg.p), now); break;
      case 'container': {
        if (!validContainerRef(msg.d, msg.k)) return;
        const key = `${msg.d}|${msg.k}`;
        if (msg.op === 'close') {
          this.releaseContainer(c.id, key);
          break;
        }
        if (msg.op !== 'open' || !Number.isInteger(msg.req) || msg.req < 1 || !c.limits.locks.take(now)) return;
        const reply = (ok: boolean, more: { owner?: string; why?: 'land' | 'far' } = {}): void => this.send(c, {
          t: 'container', d: msg.d, k: msg.k, req: msg.req, ok, ...more, ...(w.cells.get(key) ? { cell: w.cells.get(key)! } : {}),
        });
        const [x, y, z] = cellPos(msg.k);
        const land = this.landOf(c, msg.d, x, z);
        if (land) { reply(false, { owner: land.o, why: 'land' }); break; }
        if (c.rev >= 2 && c.pose && this.reachOf(c, msg.d, x, y, z) > REACH) { reply(false, { why: 'far' }); break; }
        const ownerId = this.containerLocks.get(key);
        if (ownerId !== undefined && ownerId !== c.id) {
          const owner = this.conns.get(ownerId);
          reply(false, owner?.name ? { owner: owner.name } : {});
          break;
        }
        if (ownerId === c.id && this.clientContainer.get(c.id) === key) { reply(true); break; }
        // A normal client can only display one container. Releasing an older
        // lease also prevents a stale/malicious client from reserving the map.
        this.releaseContainer(c.id);
        this.containerLocks.set(key, c.id);
        this.clientContainer.set(c.id, key);
        this.broadcastContainerLock(key, c.id);
        reply(true);
        break;
      }
      case 'cells': this.cells(c, msg.cells, now); break;
      case 'containerCommit': this.commit(c, msg, now); break;
      case 'chat': {
        const text = cleanChat(msg.text ?? '');
        if (!text) return;
        if (text.startsWith('/')) {
          if (!c.limits.commands.take(now)) { this.say(c, 'Slow down a little.'); return; }
          runCommand(this, c, text);
          return;
        }
        if (!this.mayTalk(c, now)) return;
        this.broadcast({ t: 'chat', from: c.name, text });
        this.log(`[chat] <${c.name}> ${text}`);
        break;
      }
      case 'save': {
        if (!c.limits.saves.take(now)) return;
        const s = cleanSave(msg.save, c.mode);
        if (s) {
          if (s.bad) this.log(`[save] ${c.name}: ${s.bad} impossible stack(s) mended`);
          this.keepSave(c, s.save);
        }
        c.onSave?.();
        break;
      }
      case 'ents': {
        if (!Array.isArray(msg.list)) return;
        let mine = 0;
        for (const e of this.ents.values()) if (e.owner === c.id) mine++;
        const ok: EntState[] = [];
        for (const raw of msg.list.slice(0, 600)) {
          const s = cleanEnt(raw);
          if (!s || !c.limits.ents.take(now)) continue;
          const cur = this.ents.get(s.n);
          // no longer theirs (a parked boat they still have, after a restart, is)
          if (cur && cur.owner !== c.id && !(cur.owner === 0 && this.dist2(c, cur.s) < WAKE_DIST)) continue;
          if (!cur && (mine >= MAX_ENTS_PER_OWNER || !c.limits.spawns.take(now))) continue;
          if (!cur) mine++;
          const e = this.relay.put(s.n, c.id, s);
          if (isVehicle(s.k)) this.keepVehicle(s.n, e.s, !cur);
          ok.push(s);
        }
        this.relayEnts(c, ok);
        break;
      }
      case 'mv':
        eachMove(msg.m, (id, x, y, z, yw) => {
          const e = this.ents.get(id);
          if (!e || e.owner !== c.id || !c.limits.ents.take(now)) return;
          this.relay.move(id, x, y, z, yw);
          if (isVehicle(e.s.k) && w.vehicles.has(id)) this.rolling.add(id);
        });
        break;
      case 'egone': {
        if (!Array.isArray(msg.ids)) return;
        const ids = msg.ids.slice(0, 1000).filter((id) => this.ents.get(id)?.owner === c.id);
        this.drop(ids, msg.why === 'die' || msg.why === 'pick' || msg.why === 'capture' ? msg.why : 'despawn', c);
        break;
      }
      case 'take': {
        const e = this.ents.get(msg.id);
        if (!e) { this.send(c, { t: 'egone', ids: [String(msg.id)], why: 'despawn' }); return; }
        if (e.owner === c.id) return;
        if (this.protectedFrom(e, c) || !c.limits.takes.take(now) || (c.rev >= 2 && this.dist2(c, e.s) > ENT_RELAY_RANGE)) {
          this.send(c, { t: 'owner', id: msg.id, owner: e.owner, s: e.s });
          return;
        }
        this.setOwner(msg.id, e, c);
        break;
      }
      case 'pick': {
        const e = this.ents.get(msg.id);
        if (!e || e.s.k !== 'drop') { this.send(c, { t: 'egone', ids: [String(msg.id)], why: 'pick' }); return; }
        if (c.rev >= 2 && this.dist2(c, e.s) > REACH) return;
        this.relay.delete(msg.id);
        c.view.known.delete(msg.id);
        this.send(c, { t: 'picked', id: msg.id, s: e.s });
        for (const o of this.here()) {
          if (o === c || (o.rev >= 2 && !o.view.known.delete(msg.id) && e.owner !== o.id)) continue;
          this.send(o, { t: 'egone', ids: [msg.id], why: 'pick' });
        }
        break;
      }
      case 'phurt': {
        const t = this.conns.get(msg.to), h = cleanHit(msg.h);
        if (!t?.joined || !h || !c.limits.hits.take(now)) return;
        if (c.rev >= 2 && c.pose && t.pose && (c.pose.dim !== t.pose.dim || Math.hypot(c.pose.x - t.pose.x, c.pose.z - t.pose.z) > ENT_RELAY_RANGE)) return;
        this.send(t, { t: 'phurt', from: c.id, h });
        break;
      }
      case 'fx': {
        const fx = cleanFx(msg.fx);
        if (!fx || !c.limits.fx.take(now)) return;
        for (const o of this.here()) {
          if (o === c || !o.pose || o.pose.dim !== c.pose?.dim) continue;
          if (Math.hypot(o.pose.x - fx.x, o.pose.z - fx.z) < 200) this.send(o, { t: 'fx', from: c.id, fx });
        }
        break;
      }
      case 'sleep': {
        // (the night skips below; sleeping players also let the weather clear)
        c.sleeping = !!msg.on;
        this.updateSleepers();
        break;
      }
      case 'admin': void this.becomeAdmin(c, msg.pw); break;
      case 'passwd': void this.changePassword(c, msg.old, msg.pw); break;
      case 'bye': c.sock.close(); this.end(c); break;
      default: break;
    }
  }

  // --- where a player is -----------------------------------------------------------------

  private pose(c: Conn, p: Pose | null, now: number): void {
    if (!p) return;
    p.mode = c.mode;
    const was = c.pose;
    if (was && c.rev >= 2 && !this.plausible(c, was, p, now)) return;
    if (was && p.dead && !was.dead) c.back = { x: was.x, y: was.y, z: was.z, dim: was.dim };
    if (!was && !this.data.seedSpawn && !this.data.players.has(c.name) && p.dim === 'overworld') {
      this.data.seedSpawn = { x: p.x, y: p.y, z: p.z, dim: p.dim };
      this.dirtyMeta = true;
    }
    c.pose = p;
    c.poseAt = now;
    this.relay.posed(c);
    if (this.data.modern === false) for (const o of this.here()) if (o !== c && o.rev < 2) this.send(o, { t: 'pose', id: c.id, p });
    if (was?.dim !== p.dim || was?.dead !== p.dead) this.updateSleepers();
  }

  /** Nobody moves this far this fast on their own: put them back. Portals,
   *  respawning and teleports the server knows about are fine. */
  private plausible(c: Conn, was: Pose, p: Pose, now: number): boolean {
    if (p.dim !== was.dim || p.dead || was.dead || c.admin || now < c.jumpUntil) {
      if (p.dim !== was.dim || was.dead) c.jumpUntil = Math.max(c.jumpUntil, now + 3000);
      return true;
    }
    const secs = Math.min(10, Math.max(0.1, (now - c.poseAt) / 1000));
    if (Math.hypot(p.x - was.x, p.z - was.z) <= HOP + MAX_SPEED * secs) return true;
    if (now - c.pullAt > 60_000) c.pulls = 0;
    if (now - c.pullAt < 1500) return false; // (still on the way back)
    c.pullAt = now;
    if (++c.pulls > 4) { c.jumpUntil = now + 3000; this.log(`[move] ${c.name} keeps jumping ahead`); return true; }
    this.send(c, { t: 'cmd', a: { do: 'teleport', x: was.x, y: was.y, z: was.z, dim: was.dim } });
    return false;
  }

  placeOf(c: Conn): Place | null {
    const p = c.pose;
    return p ? { x: p.x, y: p.y, z: p.z, dim: p.dim } : null;
  }

  /** Move a player (their game does it) and remember where from, for /back. */
  sendTo(c: Conn, a: Extract<NetAction, { do: 'teleport' | 'spawn' }>): void {
    const from = this.placeOf(c);
    if (from && !c.pose?.dead) c.back = from;
    c.jumpUntil = this.now() + 12_000;
    this.send(c, { t: 'cmd', a });
  }

  /** Distance from the player's eyes to a block. */
  private reachOf(c: Conn, d: string, x: number, y: number, z: number): number {
    const p = c.pose;
    if (!p || p.dim !== d) return Infinity;
    return Math.hypot(p.x - x - 0.5, p.y + 1.6 - y - 0.5, p.z - z - 0.5);
  }

  /** The claim that keeps `c` from changing things at (x, z), if any. */
  landOf(c: Conn, d: string, x: number, z: number): Claim | null {
    if (!this.data.claims.length || c.admin || !isDim(d)) return null;
    const claim = claimAt(this.data.claims, d, x, z);
    return claim && !mayEdit(claim, c.name) ? claim : null;
  }

  // --- the world's blocks ----------------------------------------------------------------

  /** Store a cell. True = someone else changed it moments ago: their change and
   *  this one may have crossed on the way, so the sender must hear the outcome too. */
  private setCell(key: string, cell: CellState, c: Conn, now: number): boolean {
    this.data.cells.set(key, cell);
    this.dirtyCells.add(key);
    const was = this.cellAt.get(key);
    this.cellAt.set(key, { s: ++this.cellSeq, by: c.id, t: now });
    return !!was && was.by !== c.id && now - was.t < 5000;
  }

  private cells(c: Conn, list: unknown, now: number): void {
    if (!Array.isArray(list)) return;
    const w = this.data;
    const accepted: CellState[] = [], corrections: CellState[] = [];
    const revert = new Map<CellState['d'], string[]>();
    // right after joining, edits made while the connection was down come in
    const catchUp = now - c.joinedAt < 20_000;
    for (const cell of list.slice(0, MAX_CELLS_PER_MSG)) {
      if (!validCell(cell)) continue;
      const key = `${cell.d}|${cell.k}`;
      const current = w.cells.get(key);
      const ownerId = this.containerLocks.get(key);
      let ok = ownerId === undefined || (ownerId === c.id && validLeasedCellUpdate(cell, current));
      if (ok && c.rev >= 2) {
        const [x, y, z] = cellPos(cell.k);
        const reach = this.reachOf(c, cell.d, x, y, z);
        if (this.landOf(c, cell.d, x, z)) {
          // visitors may use doors and buttons, and a flame may go out
          ok = onlyUsed(cell, current) || (cell.id === B.AIR && current?.id === B.FIRE);
        }
        if (ok && !catchUp && reach > FARTHEST) ok = false;
        if (ok && !(reach <= REACH ? c.limits.near : c.limits.far).take(now)) ok = false;
      }
      if (!ok) {
        // Destruction is an edit too. Clients learn leases and claims eagerly
        // and avoid producing speculative container drops; the server still
        // rejects a stale/racing writer (including the owner bypassing the
        // atomic commit path) rather than revoking the lease.
        if (current) corrections.push(current);
        else if (c.rev >= 2) { const ks = revert.get(cell.d) ?? []; ks.push(cell.k); revert.set(cell.d, ks); }
        continue;
      }
      if (this.setCell(key, cell, c, now) && c.rev >= 2) corrections.push(cell);
      accepted.push(cell);
    }
    if (accepted.length) this.broadcast({ t: 'cells', from: c.id, cells: accepted, s: this.cellSeq }, c);
    // Undo an optimistic local break/explosion that touched a container
    // another player currently has open, or land that isn't theirs.
    if (corrections.length) this.send(c, { t: 'cells', from: 0, cells: corrections });
    for (const [d, ks] of revert) this.send(c, { t: 'revert', d, ks });
  }

  private commit(c: Conn, msg: Extract<ClientMsg, { t: 'containerCommit' }>, now: number): void {
    const w = this.data, cell = msg.cell;
    if (!validCell(cell)) return;
    const key = `${cell.d}|${cell.k}`;
    const current = w.cells.get(key);
    const undo = (): void => {
      if (current) this.send(c, { t: 'cells', from: 0, cells: [current] });
      // the items must not be in the player's hands as well as in the chest
      const mine = w.players.get(c.name);
      if (c.rev >= 2 && mine) this.send(c, { t: 'restore', save: mine });
    };
    const leased = this.containerLocks.get(key) === c.id && this.clientContainer.get(c.id) === key;
    // sent again after a dropped connection: fine while the container is as it was
    const [x, , z] = cellPos(cell.k);
    const again = !leased && c.rev >= 2 && now - c.joinedAt < 20_000 && !this.containerLocks.has(key) && Number.isInteger(msg.b) && msg.b === cellHash(current) && !this.landOf(c, cell.d, x, z);
    if (!leased && !again) { undo(); return; }
    if (!c.limits.commits.take(now)) { undo(); return; }
    const save = cleanSave(msg.save, c.mode);
    if (!save || !validContainerCommit(cell, current, save.save)) { if (c.rev >= 2) undo(); return; }
    // One message and one synchronous core operation make the two halves
    // inseparable. Both persistence adapters later flush these dirty rows
    // together (the Worker adapter does so in a SQLite transaction).
    this.setCell(key, cell, c, now);
    this.keepSave(c, save.save);
    this.broadcast({ t: 'cells', from: c.id, cells: [cell], s: this.cellSeq }, c);
  }

  private keepSave(c: Conn, save: PlayerSave): void {
    this.data.players.set(c.name, save);
    this.dirtyPlayers.add(c.name);
  }

  private keepVehicle(id: string, s: EntState, fresh: boolean): void {
    const v = this.data.vehicles;
    if (!v.has(id)) {
      if (v.size >= MAX_VEHICLES) return;
      fresh = true;
    }
    v.set(id, s);
    if (fresh) this.dirtyVehicles.add(id); else this.rolling.add(id);
  }

  // --- people --------------------------------------------------------------------------------

  /** Chat allowed? (muted, or too fast) Tells them why not. */
  mayTalk(c: Conn, now = this.now()): boolean {
    const m = this.data.mutes.get(c.name.toLowerCase());
    if (m && m.until > now) {
      const mins = Math.ceil((m.until - now) / 60_000);
      this.say(c, `You are muted for ${mins} more minute${mins === 1 ? '' : 's'}.`);
      return false;
    }
    if (!c.limits.chat.take(now)) {
      if (now - (c.told.chat ?? 0) > 4000) { c.told.chat = now; this.say(c, 'Too many messages. Wait a moment.'); }
      return false;
    }
    return true;
  }

  kick(name: string, msg: string, code: 'kicked' | 'banned'): void {
    if (code === 'kicked') this.kicked.set(name.toLowerCase(), this.now() + KICK_COOLDOWN);
    for (const t of this.online()) if (sameName(t.name, name)) this.refuse(t, code, msg);
  }

  /** Tell everyone about new warps or claims, or one player about their rights. */
  info(what: 'warps' | 'claims' | 'admin', only?: Conn): void {
    for (const c of only ? [only] : this.here()) {
      if (c.rev < 2) continue;
      this.send(c, { t: 'info', ...(what === 'warps' ? { warps: [...this.data.warps.keys()] } : what === 'claims' ? { claims: this.data.claims } : { admin: c.admin }) });
    }
  }

  /** Someone changed their game mode: it sticks to the character. */
  setMode(c: Conn, mode: NetMode): void {
    c.mode = mode;
    const s = this.data.players.get(c.name);
    if (s) { this.data.players.set(c.name, { ...s, gameMode: mode }); this.dirtyPlayers.add(c.name); }
    this.send(c, { t: 'cmd', a: { do: 'gamemode', mode } });
  }

  setAdmin(c: Conn, on: boolean): void { c.admin = on; this.info('admin', c); }

  /** The admin password, typed into its own box (or after /login on an older client). */
  async becomeAdmin(c: Conn, pw: unknown): Promise<void> {
    const answer = (ok: boolean, msg: string): void => {
      if (c.rev >= 2) this.send(c, { t: 'pwres', for: 'admin', ok, msg }); else this.say(c, msg);
    };
    const want = this.opts.adminPassword, now = this.now();
    if (!want) { answer(false, 'This server has no admin password set.'); return; }
    if (c.admin) { answer(true, 'You are already an admin.'); return; }
    const wait = this.guard.wait('*admin*', c.ip, now);
    if (wait || !c.limits.secrets.take(now)) { answer(false, wait ? `Too many tries. Wait ${wait} seconds.` : 'Too many tries. Wait a few seconds.'); return; }
    if (typeof pw !== 'string' || !(await sameSecret(pw, want))) {
      this.guard.wrong('*admin*', c.ip, now);
      answer(false, 'Wrong password.');
      return;
    }
    this.guard.right('*admin*', c.ip);
    if (!c.joined) return;
    this.setAdmin(c, true);
    answer(true, 'You are now an admin. /help shows the admin commands.');
    this.log(`[admin] ${c.name} logged in`);
  }

  private async changePassword(c: Conn, old: unknown, pw: unknown): Promise<void> {
    const answer = (ok: boolean, msg: string): void => this.send(c, { t: 'pwres', for: 'passwd', ok, msg });
    const a = this.data.accounts.get(c.name), now = this.now();
    if (!a?.pw || typeof old !== 'string' || typeof pw !== 'string') { answer(false, 'That did not work.'); return; }
    const wait = this.guard.wait(a.name, c.ip, now);
    if (wait || !c.limits.secrets.take(now)) { answer(false, `Too many tries. Wait ${wait || 5} seconds.`); return; }
    const bad = passwordProblem(pw);
    if (bad) { answer(false, bad); return; }
    if (!(await checkPassword(a, old))) { this.guard.wrong(a.name, c.ip, now); answer(false, 'The current password is wrong.'); return; }
    await setPassword(a, pw); // (signs every other device out)
    const tok = await issueToken(a, this.now());
    this.dirtyAccounts.add(a.name);
    answer(true, 'Password changed. Other devices have to sign in again.');
    if (c.joined) this.send(c, { t: 'tok', tok });
    this.log(`[account] ${a.name} changed their password`);
  }

  status(): { world: string; players: string[]; protocol: number; rev: number } {
    return { world: this.opts.world, players: this.online().map((c) => c.name), protocol: PROTOCOL, rev: NET_REV };
  }
}
