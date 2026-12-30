// Wire protocol shared by the browser client (src/net/NetClient.ts) and the
// server (server/core.ts). Messages are JSON objects tagged by `t`.
// Pure data only — no DOM or Three.js — so the server can import it.
//
// Sync model: every client generates terrain from the shared seed and runs
// its own automata (water, fire, redstone, crops). What travels for blocks is
// the *cause*: the final state of every cell a player's actions touched
// (break / place / use / containers / their explosions). The server keeps the
// latest state of every edited cell and replays them to anyone who joins.
//
// Entities (mobs, animals, dropped items, arrows, TNT, minecarts) are shared
// by *ownership*: exactly one client simulates each (its AI, physics, health)
// and streams its state ~10 Hz; everyone else shows a smoothed puppet. The
// server keeps who owns what: whoever hits, feeds, rides or captures an
// entity takes it over on the spot; a player who walks away or leaves hands
// theirs to the nearest remaining player; pickups are granted by the server
// so an item can only be picked up once. Mobs hunt the nearest player, and
// damage to someone else's player travels as a `phurt`. Weather and the day
// clock are the server's.

/** Base wire version. It stays 5 so either end can meet an older one: an old
 *  server only accepts 5, and an old client only sends 5. */
export const PROTOCOL = 5;
/** What was added on top of the base version, announced as `rev` in hello and
 *  welcome (absent = 1). 2: passwords and sign-in tokens, resume, batched and
 *  packed traffic, claims, the shared command table, genV. A new client on an
 *  old server falls back to the plain version 5 messages. */
export const NET_REV = 2;
/** Terrain generator version of worlds a server creates from now on (keep in
 *  step with WorldGenerator.GEN_VERSION; tests/logic/net-core-test.ts checks). */
export const NEW_WORLD_GENV = 2;
/** Default port for `npm run server` (HTTP + WebSocket on /ws). */
export const DEFAULT_PORT = 8080;
/** Real seconds per in-game day (keep in step with main.ts DAY_LENGTH). */
export const NET_DAY_LENGTH = 1200;

/** Every dimension, in wire order (packed poses send the index): append only. */
export const DIMS = ['overworld', 'nether'] as const;
export type Dim = typeof DIMS[number];
export const isDim = (d: unknown): d is Dim => (DIMS as readonly unknown[]).includes(d);
export interface Place { x: number; y: number; z: number; dim: Dim }
export type NetMode = 'survival' | 'creative';

/** A door / trapdoor / gate state without the client-side swing animation. */
export interface NetDoor { facing: number; open: boolean; hingeRight: boolean; top?: boolean }

/** Everything that lives at one block position. Absent optional fields mean
 *  "no entry" (the receiver deletes any it has). */
export interface CellState {
  d: Dim;
  /** "x,y,z" — the same key World's state maps use */
  k: string;
  id: number;
  door?: NetDoor;
  torch?: number;
  /** World.bedFacings: bed/shaped-block meta (slab half, stair facing, …) */
  meta?: number;
  /** World.redstoneStates entry (lever / repeater / comparator / …) */
  rs?: Record<string, unknown>;
  piston?: number;
  /** chest / furnace contents (BlockEntity.serialize()) */
  be?: Record<string, unknown>;
  /** World.waterLevels / lavaLevels (absent = a source block) */
  water?: number;
  lava?: number;
}

/** Where a player is and what they look like doing it (sent ~12 Hz). */
export interface Pose {
  x: number; y: number; z: number;
  yaw: number; pitch: number;
  dim: Dim;
  /** Client chunk view radius, used to elect one simulator for loaded cells. */
  view?: number;
  sneak: boolean;
  /** item id in hand (0 = empty) */
  held: number;
  /** increments on every arm swing, so a missed packet can't eat one */
  swing: number;
  dead: boolean;
  riding: boolean;
  sleeping: boolean;
  /** survival | creative (mobs leave creative players alone) */
  mode?: NetMode;
}

export type NetWeather = 'clear' | 'rain' | 'thunder';

/** Something the server asks one client to do (the result of a command). */
export type NetAction =
  /** move there (switching dimension if needed); no y = the surface there */
  | { do: 'teleport'; x: number; y?: number; z: number; dim: Dim }
  /** go to the world spawn: the server's if an admin set one, else the seed's */
  | { do: 'spawn'; at?: { x: number; y: number; z: number } }
  | { do: 'gamemode'; mode: NetMode }
  /** an item by registry name (the client owns the item registry) */
  | { do: 'give'; item: string; count: number; by: string }
  | { do: 'heal' };

/** A protected column of land (whole height). `t` = the names its owner trusts. */
export interface Claim { id: number; o: string; d: Dim; x1: number; z1: number; x2: number; z2: number; t: string[] }

/** What a name needs before it can join: `new` = nobody has it yet, `claim` =
 *  an older character without a password (whoever joins sets one), `password`. */
export type NameState = 'new' | 'claim' | 'password' | 'bad';

/** Why the server ended a connection for good (the client must not reconnect). */
export type EndCode = 'version' | 'full' | 'kicked' | 'banned' | 'replaced' | 'auth' | 'flood' | 'name';

/** The per-player part of a save, kept by the server under the player's name. */
export interface PlayerSave {
  gameMode: NetMode;
  player: unknown;
  inventory: unknown;
  /** items held by a transient UI/projectile when this snapshot was taken */
  pendingItems?: unknown;
  dimension: Dim;
  spawn?: { x: number; y: number; z: number };
  advancements?: unknown;
  /** captured pets that follow this player */
  pets?: unknown;
}

export interface PlayerInfo { id: number; name: string; pose?: Pose }

/** A networked entity's state (see the sync model above). Compact on the
 *  wire: only `n k d x y z yw` always; the rest when relevant. */
export interface EntState {
  /** network id: `${owner client id}.${counter}` from whoever created it */
  n: string;
  /** EntityKind: a mob kind, 'drop', 'arrow', 'tnt' or 'minecart' */
  k: string;
  d: Dim;
  x: number; y: number; z: number;
  yw: number;
  /** velocity (arrows, fireballs, carts) */
  vx?: number; vy?: number; vz?: number;
  hp?: number;
  /** coat / outfit / size variant */
  v?: number;
  /** ENT_FLAGS bits */
  f?: number;
  /** AI state (drives the puppet's animation): idle | wander | flee | chase | fuse */
  st?: string;
  /** fuse seconds left (TNT, creepers) */
  ft?: number;
  /** attack-swing and hurt counters: a puppet plays one of each per increment */
  sw?: number;
  hc?: number;
  /** drop: item id, count, durability, captured mob, enchantments */
  i?: number; c?: number; du?: number; mob?: string; en?: Record<string, number>;
  /** tamed-by (player name) */
  on?: string;
  /** projectile: `${proj}|${owner}|${shooter}` */
  pj?: string;
  /** full-state extras the next owner needs (villager trades, breeding timers …) */
  ex?: Record<string, unknown>;
}

/** EntState.f bits */
export const ENT_FLAGS = {
  baby: 1, sheared: 2, tamed: 4, sitting: 8, saddled: 16, ridden: 32, burning: 64,
  angry: 128, cold: 256, stuck: 512, ground: 1024, armored: 2048,
} as const;

export type GoneWhy = 'die' | 'pick' | 'despawn' | 'capture';

/** Damage one client's mob (or blast) deals to another client's player. */
export interface PlayerHit {
  dmg: number;
  cause: string;
  /** knockback direction + strength */
  kx: number; kz: number; kb: number;
  /** upward launch (hoglin toss) */
  up?: number;
  effect?: { name: string; secs: number; amp: number };
  fire?: { secs: number; who: string };
  /** the attacker, so the victim's pets can retaliate */
  src?: string;
}

/** A one-off effect everyone nearby should see/hear. */
export type NetFx =
  | { k: 'boom'; x: number; y: number; z: number; power: number; cause: string }
  | { k: 'bolt'; x: number; y: number; z: number };

// --- client → server ------------------------------------------------------------
// Revision 2 sends several messages in one frame as a JSON array. Messages that
// must not get lost carry a sequence number `q`; the client keeps them until the
// server says they are stored (`ack`) and sends the rest again after a reconnect.
export type ClientMsg =
  | {
    t: 'hello'; v: number; name: string; rev?: number;
    /** sign-in token from an earlier `welcome` */
    tok?: string;
    /** the session to carry on with after a dropped connection, and the last cell change seen */
    sid?: string; since?: number;
  }
  /** answer to the server's `auth` */
  | { t: 'auth'; pw: string }
  | { t: 'pose'; p: Pose }
  /** a packed pose (packPose) */
  | { t: 'p'; p: number[] }
  /** packed moves of the sender's entities (packMoves) */
  | { t: 'mv'; m: (string | number)[] }
  /** become an admin / change your password: never through the chat */
  | { t: 'admin'; pw: string }
  | { t: 'passwd'; old: string; pw: string }
  | { t: 'cells'; cells: CellState[]; q?: number }
  /** Acquire/release the exclusive edit lease for a chest or furnace. */
  | { t: 'container'; op: 'open'; d: Dim; k: string; req: number }
  | { t: 'container'; op: 'close'; d: Dim; k: string; q?: number }
  /** Atomically commit both sides of a leased container transfer. `b` = hash of
   *  the cell it started from, so one sent again after a dropped connection
   *  only counts while nobody else has changed the container. */
  | { t: 'containerCommit'; cell: CellState; save: PlayerSave; b?: number; q?: number }
  | { t: 'chat'; text: string }
  | { t: 'save'; save: PlayerSave; q?: number }
  | { t: 'sleep'; on: boolean }
  /** states of entities the sender owns (new ones included) */
  | { t: 'ents'; list: EntState[] }
  /** the sender's entities are gone */
  | { t: 'egone'; ids: string[]; why: GoneWhy; q?: number }
  /** take over an entity (the sender is hitting / riding / using it) */
  | { t: 'take'; id: string }
  /** ask to pick up a dropped item (granted once, by the server) */
  | { t: 'pick'; id: string }
  | { t: 'phurt'; to: number; h: PlayerHit }
  | { t: 'fx'; fx: NetFx }
  /** leaving on purpose: don't keep the session waiting */
  | { t: 'bye' };

// --- server → client ------------------------------------------------------------
export type ServerMsg =
  | {
    t: 'welcome'; id: number; name: string; world: string; seed: number; mode: NetMode;
    dayTime: number; cells: CellState[]; players: PlayerInfo[]; you: PlayerSave | null;
    weather?: NetWeather;
    /** the server's NET_REV (absent = an older server) */
    rev?: number;
    /** terrain generator version (absent = 1) */
    genV?: number;
    /** sign-in token to keep, and the secret that resumes this very session */
    tok?: string; sid?: string;
    /** this session carried on: `q` = the last numbered message that arrived */
    resumed?: boolean; q?: number;
    /** nobody played this character since the session named in `hello`: keep playing with what you have */
    same?: boolean;
    admin?: boolean; warps?: string[]; claims?: Claim[];
    /** a temporary password from an admin: ask for a new one */
    newpw?: boolean;
  }
  /** who are you? (`err` = what was wrong with the last answer) */
  | { t: 'auth'; need: NameState; name: string; err?: string }
  /** the edit log after `welcome` is complete */
  | { t: 'synced' }
  /** everything up to `q` is stored */
  | { t: 'ack'; q: number }
  /** save now (someone signs in as you on another device) */
  | { t: 'flush' }
  /** poses [id, ...packPose], packed moves, full entity states, entities out of range */
  | { t: 's'; p?: number[][]; m?: (string | number)[]; e?: EntState[]; o?: string[] }
  /** your rights and the lists the command suggestions use */
  | { t: 'info'; admin?: boolean; warps?: string[]; claims?: Claim[] }
  /** these cells of yours were refused and the server has no state for them: put the land back */
  | { t: 'revert'; d: Dim; ks: string[] }
  /** a refused container commit: your stored things, so nothing is doubled */
  | { t: 'restore'; save: PlayerSave }
  /** a new sign-in token (after changing the password) */
  | { t: 'tok'; tok: string }
  /** answer to `admin` / `passwd` */
  | { t: 'pwres'; for: 'admin' | 'passwd'; ok: boolean; msg: string }
  /** a question with two answers, each a command (teleport requests) */
  | { t: 'ask'; id: string; text: string; yes: string; no: string; secs: number }
  | { t: 'join'; id: number; name: string }
  | { t: 'leave'; id: number; name: string }
  | { t: 'pose'; id: number; p: Pose }
  /** a peer's edits (`from` = their id), or 0: the edit log, sent in batches after `welcome` */
  | { t: 'cells'; from: number; cells: CellState[]; s?: number }
  /** Result of a container edit-lease request. `cell` is the authoritative
   *  server snapshot, when that cell has already been edited. */
  | { t: 'container'; d: Dim; k: string; req: number; ok: boolean; owner?: string; cell?: CellState; why?: 'land' | 'far' }
  /** Live lease state, broadcast to every client. `owner: null` unlocks it. */
  | { t: 'containerLock'; d: Dim; k: string; owner: number | null }
  | { t: 'chat'; from: string | null; text: string }
  /** clock sync; `skip` = everyone slept, the night is over */
  | { t: 'time'; dayTime: number; skip?: boolean }
  | { t: 'sleepers'; n: number; total: number }
  | { t: 'weather'; kind: NetWeather }
  | { t: 'ents'; from: number; list: EntState[] }
  | { t: 'egone'; ids: string[]; why: GoneWhy }
  /** an entity changed hands (or a take was refused: `owner` is who keeps it) */
  | { t: 'owner'; id: string; owner: number; s: EntState }
  /** your pickup was granted: the item's state */
  | { t: 'picked'; id: string; s: EntState }
  | { t: 'phurt'; from: number; h: PlayerHit }
  | { t: 'fx'; from: number; fx: NetFx }
  | { t: 'cmd'; a: NetAction }
  | { t: 'error'; msg: string; code?: EndCode };

/** Chat / name hygiene shared by both ends. */
export function cleanName(raw: string): string {
  const s = String(raw).replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().slice(0, 16);
  return s || 'Player';
}
/** Names nobody can take (they would read like the game itself talking). */
const RESERVED = new Set(['server', 'system', 'admin', 'administrator', 'moderator', 'console', 'owner', 'you', 'everyone',
  'all', 'nobody', 'null', 'undefined', 'voxelcraft', 'harocraft']);
/** Why a brand-new name can't be used, or null when it is fine. Characters
 *  that exist already keep whatever name they have. */
export function nameProblem(raw: string): string | null {
  const s = String(raw).normalize('NFC').trim();
  if (!s) return 'Type a name first.';
  if ([...s].length > 16) return 'That name is too long (16 letters at most).';
  if (!/^[\p{L}\p{N}_-]+$/u.test(s)) return 'Names can use letters, numbers, _ and - (no spaces).';
  if (/^[\x00-\x7f]*$/.test(s) && s.length < 2) return 'That name is too short.';
  if (!/[\p{L}\p{N}]/u.test(s)) return 'A name needs at least one letter or number.';
  if (RESERVED.has(s.toLowerCase())) return 'That name is reserved. Pick another one.';
  return null;
}
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 64;
export function passwordProblem(pw: string): string | null {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters for the password.`;
  if (pw.length > PASSWORD_MAX) return `That password is too long (${PASSWORD_MAX} characters at most).`;
  return null;
}
export function cleanChat(raw: string): string {
  // controls, and the marks that turn text around or hide in it
  return String(raw).replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').trim().slice(0, 256);
}
