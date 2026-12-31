// One multiplayer world, independent of where it runs: the Node server
// (server/server.ts) and the Cloudflare Durable Objects (worker/index.ts) both
// drive one of these per world. It holds the world's memory (seed, the latest
// state of every edited cell, each player's save by name, land claims, the day
// clock, who's asleep) and relays poses, cells and chat between connections.
// Who a player is has been checked before their connection gets here
// (directory.ts); what concerns their account goes back there through Host.
// No Node or Workers APIs in here: sockets come in through the small Socket
// interface and persistence reads the per-key dirty sets.
//
//   directory.ts  the server's accounts and its list of worlds
//   validate.ts   what may be stored or passed on at all
//   limits.ts     rate limits, wrong-password locks
//   relay.ts      who hears about which entity, how often
//   rooms.ts      friends in a rift together
//   commands.ts   the chat commands
//   storage.ts    how a world is written down

import { english, m, type Text } from '../src/i18n/msg';
import {
  PROTOCOL, NEW_WORLD_GENV, NET_DAY_LENGTH, cleanChat, isDim,
  ENT_FLAGS, minutesText,
  type CellState, type Claim, type ClientMsg, type EndCode, type GoneWhy, type Place, type ServerMsg, type Pose,
  type PlayerSave, type NetAction, type NetMode, type NetWeather, type EntState,
} from '../src/net/protocol';
import { cellHash, eachMove, isVehicle, unpackPose } from '../src/net/pack';
import { claimAt, mayEdit, sameName } from '../src/net/claims';
import { B } from '../src/engine/Blocks';
import { runCommand } from './commands';
import { randomId } from './accounts';
import { LAND_ID, Lands } from './lands';
import { Limits } from './limits';
import { Relay, View, type NetEnt } from './relay';
import { Rooms } from './rooms';
import {
  cellPos, cleanEnt, cleanFx, cleanHit, cleanSave, onlyUsed, validCell, validContainerCommit, validContainerRef, validLeasedCellUpdate,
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

/** Someone who has played in a world. */
export interface Person { seen: number; /** the session that played the character last */ by?: string }

/** Who a connection belongs to, as the directory found (never the client's word). */
export interface Who {
  name: string;
  /** admin of the whole server */
  boss?: boolean;
  /** made this world: its moderator */
  owner?: boolean;
  /** signed in with a temporary password */
  temp?: boolean;
}

/** What a world asks the rest of the server. */
export interface Host {
  /** who is in here now (called whenever that changes, and every few minutes) */
  presence(names: string[]): void;
  passwd(name: string, old: string, pw: string, ip: string): Promise<{ ok: boolean; msg: Text; tok?: string }>;
  /** a temporary password for someone who forgot theirs (null = no such account) */
  resetPassword(name: string): Promise<string | null>;
  /** the server's admin password; `off` gives the rights up again */
  admin(name: string, pw: string, ip: string): Promise<{ ok: boolean; msg: Text }>;
  adminOff(name: string): Promise<void>;
  /** keep an account out of every world here, or let it back in; answers with what to say */
  bar(name: string, by: string, reason: string, on: boolean, ip?: string): Promise<Text>;
}

export interface WorldData {
  seed: number;
  /** terrain generator version: a world keeps the one it was made with */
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
  /** player name → when they were here */
  people: Map<string, Person>;
  warps: Map<string, Place>;
  claims: Claim[];
  /** by lower-case name */
  bans: Map<string, Ban>;
  mutes: Map<string, Mute>;
  /** boats and minecarts: they stay where they were left */
  vehicles: Map<string, EntState>;
  /** the next connection id: never used twice, because entity ids start with it */
  nextId: number;
}

export interface CoreOptions {
  id: string;
  /** (name, players and mode can change while the world runs) */
  world: string;
  maxPlayers: number;
  host: Host;
  /** changed blocks this world may hold (unset = no limit) */
  maxCells?: number;
  /** a stored home of a player (server/lands.ts), or undefined; throws when it can't be read */
  land?: (key: string) => string | undefined;
  /** leave the world after this long without doing anything (ms; unset = never) */
  awayMs?: number;
  log?: (line: string) => void;
  /** clock (tests) */
  now?: () => number;
}

export interface Conn {
  id: number;
  sock: Socket;
  ip: string;
  name: string;
  who: Who;
  pose: Pose | null;
  poseV: number;
  view: View;
  sleeping: boolean;
  joined: boolean;
  /** may moderate this world: its creator, a server admin, or /op'd for this session */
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
  /** waiting for their other device to hand in its things */
  busy: boolean;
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
  /** when they last went to a gate by the map */
  tripAt: number;
  pulls: number;
  pullAt: number;
  joinedAt: number;
  /** when they last did anything (standing still doesn't count) */
  actedAt: number;
  /** where they last died or teleported from (/back) */
  back?: Place;
  /** last whisper partner (/r) */
  whisper?: string;
  told: { [what: string]: number };
  /** waiting for a last save before they carry on from another device */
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
const PER_ADDRESS = 24;
/** nothing at all heard for this long: the connection is dead */
export const DEAD_MS = 40_000;
/** a connection that never says hello */
const HELLO_MS = 20_000;
/** how often the directory hears who is here even when nobody comes or goes */
export const PRESENCE_MS = 5 * 60_000;
const KICK_COOLDOWN = 60_000;
const BAN_IP_MS = 7 * 24 * 3600_000;
/** blocks from the player that count as their own doing */
const REACH = 14;
/** edits farther than any loaded chunk can't be real */
const FARTHEST = 600;
/** horizontal speed nobody reaches, plus the longest sudden hop (a warp pearl) */
const MAX_SPEED = 90;
const HOP = 90;
/** between two trips to a gate by the map (their game waits 30 s) */
const TRIP_REST = 25_000;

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
    people: new Map(), warps: new Map(), claims: [], bans: new Map(), mutes: new Map(), vehicles: new Map(), nextId: 1,
  };
}

export class WorldCore {
  readonly conns = new Map<number, Conn>();
  /** who is in a rift with whom */
  readonly rooms = new Rooms<Conn>((c, m) => this.send(c, m));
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
  readonly dirtyPeople = new Set<string>();
  readonly dirtyVehicles = new Set<string>();
  /** the players' homes behind the rifts */
  readonly lands: Lands;
  /** moved since they were last written (written when they come to rest or are left) */
  private readonly rolling = new Set<string>();
  dirtyMeta = false;
  /** counts cell changes, so a client that was away gets just what it missed */
  private cellSeq = 0;
  private readonly cellAt = new Map<string, { s: number; by: number; t: number }>();
  private readonly kicked = new Map<string, number>();
  /** teleport requests: who is asked → who asks, until when */
  readonly requests = new Map<number, { from: number; until: number }[]>();

  constructor(readonly data: WorldData, readonly opts: CoreOptions) {
    this.lands = new Lands((key) => opts.land?.(key));
    for (const [id, s] of data.vehicles) this.relay.put(id, 0, s);
    // skip ahead: ids handed out just before a crash may not have been written down
    if (data.nextId > 1) data.nextId += 100;
  }

  now(): number { return this.opts.now?.() ?? Date.now(); }

  get dirty(): boolean {
    return this.dirtyMeta || this.dirtyCells.size > 0 || this.dirtyPlayers.size > 0 || this.dirtyPeople.size > 0 || this.dirtyVehicles.size > 0 || this.lands.dirty.size > 0;
  }

  /** The adapter wrote every dirty row down: tell the clients what is safe now. */
  stored(): void {
    this.dirtyMeta = false;
    this.dirtyCells.clear();
    this.dirtyPlayers.clear();
    this.dirtyPeople.clear();
    this.dirtyVehicles.clear();
    this.lands.stored((name) => this.online().some((c) => c.name === name), (id, land, n) => { const c = this.conns.get(id); if (c) this.send(c, { t: 'land', op: 'ok', id: land, n }); });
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

  /** A socket for someone the directory let in. */
  connect(sock: Socket, who: Who, ip = '?'): Conn {
    const now = this.now();
    const c: Conn = {
      id: this.data.nextId++, sock, ip, who, name: who.name, pose: null, poseV: 0, view: new View(), sleeping: false, joined: false, admin: !!(who.boss || who.owner),
      mode: this.data.mode, sid: '', away: 0, handed: false, busy: false, since: now, seen: now, q: 0, acked: 0, limits: new Limits(), over: 0,
      poseAt: 0, jumpUntil: 0, tripAt: 0, pulls: 0, pullAt: 0, joinedAt: 0, actedAt: now, told: {},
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
    // (most drops are over in a second: nobody else has to notice, see sweep)
    s.away = this.now();
    s.handed = false;
    s.sleeping = false;
    this.rooms.changed(s);
    this.updateSleepers();
    s.onSave?.();
  }

  /** The session is over for good. */
  end(c: Conn, quiet = false): void {
    this.lands.gone(c.id);
    if (!this.conns.delete(c.id) || !c.joined) return;
    c.joined = false;
    this.releaseContainer(c.id);
    this.rooms.leave(c);
    this.orphan(c, false);
    this.requests.delete(c.id);
    if (!c.handed) this.broadcast({ t: 'leave', id: c.id, name: c.name });
    if (!quiet) this.system(m('{name} left the game', { name: c.name }));
    const p = this.data.people.get(c.name);
    if (p) { p.seen = this.now(); this.dirtyPeople.add(c.name); }
    this.updateSleepers();
    c.onSave?.();
    this.present();
  }

  private presentAt = 0;
  /** Tell the directory who is here. */
  private present(): void { this.presentAt = this.now(); this.opts.host.presence(this.online().map((c) => c.name)); }

  /** Everyone out (the world is deleted or closed). */
  closeAll(code: EndCode, msg: Text): void { for (const c of [...this.conns.values()]) this.refuse(c, code, msg, true); }

  /** Tell a client why it has to go, and close its connection. */
  refuse(c: Conn, code: EndCode, msg: Text, quiet = code === 'replaced' || code === 'kicked' || code === 'banned'): void {
    this.send(c, { t: 'error', msg, code });
    c.sock.close();
    if (c.joined) this.end(c, quiet); else this.conns.delete(c.id);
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

  /** A line from the game itself to one player. (What players typed goes in as a value, never as the text.) */
  say(c: Conn, text: Text): void { this.send(c, { t: 'say', m: text }); }

  /** ... and to everyone. */
  system(text: Text): void {
    this.broadcast({ t: 'say', m: text });
    this.log(`[chat] * ${english(text)}`);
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
    if (now - this.presentAt >= PRESENCE_MS && this.online().length) this.present();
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
      if (now - heard > DEAD_MS || (!c.joined && !c.busy && now - c.since > HELLO_MS)) { c.sock.close(); this.disconnect(c); continue; }
      const away = this.opts.awayMs;
      if (away && c.joined && now - c.actedAt > away) {
        this.refuse(c, 'away', m('You did nothing for {time}, so you left the world. Everything is saved.', { time: minutesText(Math.round(away / 60_000)) }));
      }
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
  private running(c: Conn): boolean { return !c.away && !c.pose?.rift && this.now() - c.poseAt < ASLEEP_MS; }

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
      if (c !== was && c !== owner && !c.view.known.has(id)) continue;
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
      const mine = ids.filter((id) => c.view.known.has(id) || hold.get(id)?.owner === c.id);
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
      if (e.s.on === c.name) { if (!waiting || c.pose?.rift) gone.push(id); continue; } // (into a rift they go along)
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

  /** The name of someone who has played here, however it is typed. Null = nobody. */
  knownName(name: string): string | null {
    if (this.data.people.has(name)) return name;
    const n = name.toLowerCase();
    for (const k of this.data.people.keys()) if (k.toLowerCase() === n) return k;
    return null;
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
        this.system('Everyone slept. Good morning!');
      }, 1500);
    } else if (!allAsleep && this.skipTimer) {
      clearTimeout(this.skipTimer);
      this.skipTimer = null;
    }
  }

  // --- joining ----------------------------------------------------------------------

  private hello(c: Conn, msg: Extract<ClientMsg, { t: 'hello' }>): void {
    if (msg.v !== PROTOCOL) { this.refuse(c, 'version', 'The game has been updated. Reload the page to join.'); return; }
    if (c.busy) return;
    // the same page, back after a dropped connection: carry on where it was
    const sid = typeof msg.sid === 'string' && msg.sid.length > 20 ? msg.sid : undefined;
    if (sid) {
      for (const s of this.conns.values()) {
        if (s.joined && s.sid === sid && s.name === c.name) { this.resume(s, c, Number.isInteger(msg.since) ? msg.since! : -1); return; }
      }
    }
    if (c.ip !== '?' && [...this.conns.values()].filter((o) => o.ip === c.ip).length > PER_ADDRESS) {
      this.refuse(c, 'full', 'Too many connections from your network.');
      return;
    }
    if (this.barred(c)) return;
    this.admit(c, sid).catch((err) => {
      this.log(`[join] ${String(err)}`);
      this.refuse(c, 'broken', 'This world can\'t be opened right now. The other worlds are fine.');
    });
  }

  /** Banned, just kicked, or someone new from a banned address? */
  private barred(c: Conn): boolean {
    if (c.who.boss || c.who.owner) return false;
    const now = this.now(), name = c.name.toLowerCase();
    const ban = this.data.bans.get(name);
    if (ban) { this.refuse(c, 'banned', ban.reason ? m('You are banned from this world: {reason}', { reason: ban.reason }) : m('You are banned from this world.')); return true; }
    const until = this.kicked.get(name) ?? 0;
    if (until > now) { this.refuse(c, 'kicked', m('You were kicked. You can come back in {n} seconds.', { n: Math.ceil((until - now) / 1000) })); return true; }
    if (!this.data.people.has(c.name)) {
      for (const b of this.data.bans.values()) {
        if (b.ip && b.ip === c.ip && now - b.at < BAN_IP_MS) { this.refuse(c, 'banned', 'New players can\'t join from your network right now.'); return true; }
      }
    }
    return false;
  }

  /** Take the character over from wherever it was playing, then enter. */
  private async admit(c: Conn, sid?: string): Promise<void> {
    c.busy = true;
    const other = this.online().find((o) => o !== c && o.name === c.name);
    if (other) {
      if (sid && !other.away) { this.refuse(c, 'replaced', m('{name} is playing on another device.', { name: c.name })); return; }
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
    if (this.online().length >= this.opts.maxPlayers && !c.who.boss && !c.who.owner) { this.refuse(c, 'full', m('This world is full ({n} players).', { n: this.opts.maxPlayers })); return; }
    const p = this.data.people.get(c.name);
    c.sid = randomId(18);
    const same = !!sid && p?.by === sid; // nobody has played this character since that session
    this.data.people.set(c.name, { seen: this.now(), by: c.sid });
    this.dirtyPeople.add(c.name);
    this.enter(c, same, !!other);
  }

  private welcome(c: Conn, extra: Partial<Extract<ServerMsg, { t: 'welcome' }>>): void {
    const w = this.data;
    this.send(c, {
      t: 'welcome', id: c.id, name: c.name, world: this.opts.world, wid: this.opts.id, sid: c.sid, seed: w.seed, mode: w.mode, dayTime: w.dayTime,
      cells: [], weather: w.weather,
      players: this.here().filter((o) => o !== c).map((o) => ({ id: o.id, name: o.name, pose: o.pose ?? undefined })),
      you: w.players.get(c.name) ?? null,
      genV: w.genV, admin: c.admin, boss: !!c.who.boss, warps: [...w.warps.keys()], claims: w.claims,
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
    this.send(c, { t: 'synced' });
  }

  private enter(c: Conn, same: boolean, quiet: boolean): void {
    const w = this.data, now = this.now(), name = c.name;
    c.busy = false;
    c.joined = true;
    c.joinedAt = now;
    c.actedAt = now;
    c.jumpUntil = now + 30_000;
    c.mode = w.players.get(name)?.gameMode ?? w.mode;
    this.dirtyMeta = true; // (nextId moved on)
    this.welcome(c, { ...(c.who.temp ? { newpw: true } : {}), ...(same ? { same: true } : {}) });
    this.sendCells(c, -1);
    this.broadcast({ t: 'join', id: c.id, name }, c);
    if (!quiet) this.system(m('{name} joined the game', { name }));
    this.present();
  }

  /** The new connection `c` carries on with session `s`. */
  private resume(s: Conn, c: Conn, since: number): void {
    const old = s.sock;
    this.conns.delete(c.id);
    c.into = s;
    s.sock = c.sock;
    s.ip = c.ip;
    if (s.who.boss && !c.who.boss) s.admin = !!c.who.owner; // (rights given up or lapsed meanwhile)
    if (c.who.boss || c.who.owner) s.admin = true;
    s.who = c.who;
    if (old !== c.sock) old.close();
    const now = this.now(), was = s.handed;
    s.away = 0;
    s.handed = false;
    s.seen = now;
    s.joinedAt = now;
    s.jumpUntil = now + 30_000;
    s.view = new View();
    this.welcome(s, { resumed: true, q: s.q });
    this.sendCells(s, since);
    if (was) this.broadcast({ t: 'join', id: s.id, name: s.name }, s);
    this.rooms.changed(s);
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
    if (msg.t !== 'p' && msg.t !== 'mv' && msg.t !== 'ents' && msg.t !== 'save' && msg.t !== 'egone') c.actedAt = now;
    const seq = (msg as { q?: unknown }).q;
    if (Number.isInteger(seq)) {
      if ((seq as number) <= c.q) return; // sent again after a reconnect, but it had arrived
      c.q = seq as number;
    }
    switch (msg.t) {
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
        if (c.pose && this.reachOf(c, msg.d, x, y, z) > REACH) { reply(false, { why: 'far' }); break; }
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
        const text = cleanChat(msg.text);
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
      case 'land': this.land(c, msg, now); break;
      case 'ents': {
        if (!Array.isArray(msg.list)) return;
        let mine = 0;
        for (const e of this.ents.values()) if (e.owner === c.id) mine++;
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
        }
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
        if (typeof msg.id !== 'string') return;
        const e = this.ents.get(msg.id);
        if (!e) { this.send(c, { t: 'egone', ids: [msg.id], why: 'despawn' }); return; }
        if (e.owner === c.id) return;
        if (this.protectedFrom(e, c) || !c.limits.takes.take(now) || this.dist2(c, e.s) > ENT_RELAY_RANGE) {
          this.send(c, { t: 'owner', id: msg.id, owner: e.owner, s: e.s });
          return;
        }
        this.setOwner(msg.id, e, c);
        break;
      }
      case 'pick': {
        if (typeof msg.id !== 'string') return;
        const e = this.ents.get(msg.id);
        if (!e || e.s.k !== 'drop') { this.send(c, { t: 'egone', ids: [msg.id], why: 'pick' }); return; }
        if (this.dist2(c, e.s) > REACH) return;
        this.relay.delete(msg.id);
        c.view.known.delete(msg.id);
        this.send(c, { t: 'picked', id: msg.id, s: e.s });
        for (const o of this.here()) {
          if (o === c || (!o.view.known.delete(msg.id) && e.owner !== o.id)) continue;
          this.send(o, { t: 'egone', ids: [msg.id], why: 'pick' });
        }
        break;
      }
      case 'phurt': {
        const t = this.conns.get(msg.to), h = cleanHit(msg.h);
        if (!t?.joined || !h || !c.limits.hits.take(now)) return;
        if (c.pose && t.pose && (c.pose.dim !== t.pose.dim || Math.hypot(c.pose.x - t.pose.x, c.pose.z - t.pose.z) > ENT_RELAY_RANGE)) return;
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
      case 'rift':
        if (!c.limits.commands.take(now)) return;
        if (msg.op === 'in') this.rooms.enter(c, msg); else if (msg.op === 'out') this.rooms.leave(c); else if (msg.op === 'shut') this.rooms.shut(c); else if (msg.op === 'trip') this.trip(c, now);
        break;
      case 'rm':
        if (Array.isArray(msg.m) && c.limits.rift.take(now, JSON.stringify(msg.m).length)) this.rooms.pass(c, msg.m, msg.to);
        break;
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
    if (was && !this.plausible(c, was, p, now)) return;
    if (!was || was.x !== p.x || was.y !== p.y || was.z !== p.z || was.yaw !== p.yaw || was.pitch !== p.pitch || was.swing !== p.swing || was.held !== p.held) c.actedAt = now;
    if (was && p.dead && !was.dead) c.back = { x: was.x, y: was.y, z: was.z, dim: was.dim };
    if (!was && !this.data.seedSpawn && !this.data.players.has(c.name) && p.dim === 'overworld') {
      this.data.seedSpawn = { x: p.x, y: p.y, z: p.z, dim: p.dim };
      this.dirtyMeta = true;
    }
    c.pose = p;
    c.poseAt = now;
    this.relay.posed(c);
    if (p.rift && !was?.rift) this.orphan(c, true); // (what they looked after out here goes to whoever is near)
    if (was?.dim !== p.dim || was?.dead !== p.dead || was?.rift !== p.rift) this.updateSleepers();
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

  /** By the map to one of the gates: their game goes there by itself, with a breather between two such trips. */
  private trip(c: Conn, now: number): void {
    if (now - c.tripAt < TRIP_REST || c.pose?.dead) return;
    c.tripAt = now;
    c.back = this.placeOf(c) ?? c.back;
    c.jumpUntil = Math.max(c.jumpUntil, now + 12_000);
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
      if (ok && !current && this.isFull(c, now)) ok = false;
      if (ok) {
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
        else { const ks = revert.get(cell.d) ?? []; ks.push(cell.k); revert.set(cell.d, ks); }
        continue;
      }
      if (this.setCell(key, cell, c, now)) corrections.push(cell);
      accepted.push(cell);
    }
    if (accepted.length) this.broadcast({ t: 'cells', from: c.id, cells: accepted, s: this.cellSeq }, c);
    // Undo an optimistic local break/explosion that touched a container
    // another player currently has open, or land that isn't theirs.
    if (corrections.length) this.send(c, { t: 'cells', from: 0, cells: corrections });
    for (const [d, ks] of revert) this.send(c, { t: 'revert', d, ks });
  }

  /** No room for another changed block? (what was changed before still can be) */
  private isFull(c: Conn, now: number): boolean {
    const most = this.opts.maxCells;
    if (!most || this.data.cells.size < most) return false;
    if (now - (c.told.full ?? -1e9) > 20_000) {
      c.told.full = now;
      this.say(c, 'This world is full: it can\'t remember any more changed blocks. You can still change what players have built or dug here before.');
    }
    return true;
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
      if (mine) this.send(c, { t: 'restore', save: mine });
    };
    const leased = this.containerLocks.get(key) === c.id && this.clientContainer.get(c.id) === key;
    // sent again after a dropped connection: fine while the container is as it was
    const [x, , z] = cellPos(cell.k);
    const again = !leased && now - c.joinedAt < 20_000 && !this.containerLocks.has(key) && Number.isInteger(msg.b) && msg.b === cellHash(current) && !this.landOf(c, cell.d, x, z);
    if (!leased && !again) { undo(); return; }
    if (!c.limits.commits.take(now)) { undo(); return; }
    const save = cleanSave(msg.save, c.mode);
    if (!save || !validContainerCommit(cell, current, save.save)) { undo(); return; }
    // One message and one synchronous core operation make the two halves
    // inseparable. Both persistence adapters later flush these dirty rows
    // together (the Worker adapter does so in a SQLite transaction).
    this.setCell(key, cell, c, now);
    this.keepSave(c, save.save);
    this.broadcast({ t: 'cells', from: c.id, cells: [cell], s: this.cellSeq }, c);
  }

  /** The player's home behind a rift: hand it over, or take in what changed together with their things. */
  private land(c: Conn, msg: Extract<ClientMsg, { t: 'land' }>, now: number): void {
    if (typeof msg.id !== 'string' || !LAND_ID.test(msg.id)) return;
    if (msg.op === 'get') { if (c.limits.commands.take(now)) for (const m of this.lands.tell(c.name, msg.id)) this.send(c, m); return; }
    if (msg.op !== 'put') return;
    const no = (why: 'big' | 'bad' | 'slow'): void => this.send(c, { t: 'land', op: 'no', id: msg.id, n: msg.n, why });
    if (!c.limits.lands.take(now, JSON.stringify(msg.set ?? '').length + String(msg.rest ?? '').length)) { this.lands.gone(c.id); no('slow'); return; }
    const got = this.lands.take(c.id, c.name, msg);
    if (!got) return;
    if ('no' in got) { this.log(`[home] ${c.name}: ${msg.id} was not taken (${got.no})`); no(got.no); return; }
    const save = cleanSave(msg.save, c.mode);
    if (!save) { no('bad'); return; }
    got.keep();
    this.keepSave(c, save.save);
    c.onSave?.();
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
    const mute = this.data.mutes.get(c.name.toLowerCase());
    if (mute && mute.until > now) {
      this.say(c, m('You are muted for another {time}.', { time: minutesText(Math.ceil((mute.until - now) / 60_000)) }));
      return false;
    }
    if (!c.limits.chat.take(now)) {
      if (now - (c.told.chat ?? 0) > 4000) { c.told.chat = now; this.say(c, 'Too many messages. Wait a moment.'); }
      return false;
    }
    return true;
  }

  kick(name: string, msg: Text, code: 'kicked' | 'banned'): void {
    if (code === 'kicked') this.kicked.set(name.toLowerCase(), this.now() + KICK_COOLDOWN);
    for (const t of this.online()) if (sameName(t.name, name)) this.refuse(t, code, msg);
  }

  /** Tell everyone about new warps or claims, or one player about their rights. */
  info(what: 'warps' | 'claims' | 'admin', only?: Conn): void {
    for (const c of only ? [only] : this.here()) {
      this.send(c, { t: 'info', ...(what === 'warps' ? { warps: [...this.data.warps.keys()] } : what === 'claims' ? { claims: this.data.claims } : { admin: c.admin, boss: !!c.who.boss }) });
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

  /** The server's admin password, typed into its own box. */
  async becomeAdmin(c: Conn, pw: unknown): Promise<void> {
    const answer = (ok: boolean, msg: Text): void => this.send(c, { t: 'pwres', for: 'admin', ok, msg });
    if (c.who.boss) { answer(true, 'You are already an admin of this server.'); return; }
    if (typeof pw !== 'string' || !c.limits.secrets.take(this.now())) { answer(false, 'Too many tries. Wait a few seconds.'); return; }
    const r = await this.ask(this.opts.host.admin(c.name, pw.slice(0, 200), c.ip));
    if (r.ok && c.joined) {
      c.who = { ...c.who, boss: true };
      this.setAdmin(c, true);
      this.log(`[admin] ${c.name} logged in`);
    }
    answer(r.ok, r.msg);
  }

  private async changePassword(c: Conn, old: unknown, pw: unknown): Promise<void> {
    const answer = (ok: boolean, msg: Text): void => this.send(c, { t: 'pwres', for: 'passwd', ok, msg });
    if (typeof old !== 'string' || typeof pw !== 'string') { answer(false, 'That did not work.'); return; }
    if (!c.limits.secrets.take(this.now())) { answer(false, 'Too many tries. Wait a few seconds.'); return; }
    const r: { ok: boolean; msg: Text; tok?: string } = await this.ask(this.opts.host.passwd(c.name, old.slice(0, 200), pw.slice(0, 200), c.ip));
    if (r.ok) c.who = { ...c.who, temp: false };
    answer(r.ok, r.msg);
    if (r.tok && c.joined) this.send(c, { t: 'tok', tok: r.tok });
  }

  private async ask<T extends { ok: boolean; msg: Text }>(q: Promise<T>): Promise<T | { ok: false; msg: Text }> {
    try { return await q; } catch (err) { this.log(`[server] ${String(err)}`); return { ok: false, msg: 'The server is busy. Try again in a moment.' }; }
  }

  /** Its creator changed the world's settings. */
  settings(s: { name: string; mode: NetMode; max: number }): void {
    if (s.name !== this.opts.world) {
      this.opts.world = s.name;
      this.broadcast({ t: 'info', world: s.name });
      this.system(m('This world is now called {name}', { name: s.name }));
    }
    this.opts.maxPlayers = s.max;
    if (s.mode !== this.data.mode) { this.data.mode = s.mode; this.dirtyMeta = true; }
  }
}
