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
//
// Whatever a server says is a Text: the English source plus the values in it
// (i18n/msg.ts), and each game shows it in its player's language. Lines of the
// game itself (`say`) and what players type (`chat`, `whisper`) are different
// messages, so no player's words can pass for the server's or be translated.

import { m, type Msg, type Text } from '../i18n/msg';

/** Wire version. Both ends must match: a page that is older than the server is
 *  told to reload, and the title screen says so when a server is older. */
export const PROTOCOL = 8;
/** Terrain generator version of worlds a server creates from now on (keep in
 *  step with engine/genVersion.ts; tests/logic/net-core-test.ts checks). */
export const NEW_WORLD_GENV = 3;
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
  /** on a ceiling, or on the other face of a rift */
  over?: boolean;
  /** in a rift with you (told by their own game, never by the server): lying on the ground */
  fallen?: boolean;
  /** ... on the back of something that you have too: drawn there, wherever it is now */
  seat?: { x: number; y: number; z: number };
  /** how large they are (1: as ever) */
  size?: number;
  /** the rattan they wear, a bit for each piece, and 16 while it burns (engine/Rattan.ts) */
  worn?: number;
  /** mobs don't notice them (abilities/Unseen.ts) */
  unseen?: boolean;
  /** gone into a rift: this is where its gate stands, and nobody is to be seen here */
  rift?: boolean;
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

/** The name of a rift, as its home is stored under. */
export type LandId = string;

/** How many friends fit into one rift (server/rooms.ts). */
export const ROOM_MAX = 4;

/** What a name needs before it can sign in: `new` = nobody has it yet, `password`. */
export type NameState = 'new' | 'password' | 'bad';

/** Why the server ended a connection for good (the client must not reconnect,
 *  except for `full`). `gone` = the world was deleted, `away` = nothing done
 *  for too long, `broken` = this world can't be opened. */
export type EndCode = 'version' | 'full' | 'kicked' | 'banned' | 'replaced' | 'auth' | 'flood' | 'gone' | 'away' | 'broken';

// --- the server's worlds (HTTP: server/directory.ts, src/net/servers.ts) -----------------
// Accounts belong to a server and work in all its worlds; what a player carries,
// their home and their spot belong to a world. Joining: POST /join with the
// sign-in token gives a one-time ticket, and the socket (/ws?w=<world>&t=<ticket>)
// opens with it, so a world never has to take a client's word for who it is.

/** A world as anyone may see it in the list. */
export interface WorldCard {
  id: string;
  name: string;
  mode: NetMode;
  /** who made it ('' = it came with the server) */
  by: string;
  players: number;
  max: number;
  /** some of who is in there right now */
  who: string[];
  /** when somebody last played there (ms; 0 = never) */
  played: number;
  /** needs its password */
  locked?: true;
}
export interface ServerInfo {
  protocol: number;
  /** who may make worlds here */
  create: 'everyone' | 'admins';
  /** worlds one player can have, and the server */
  each: number;
  most: number;
  /** the most players one world can be set to */
  maxPlayers: number;
  /** days a deleted world can be restored */
  keepDays: number;
  /** where the rest of the Wi-Fi reaches it (only told to its own computer) */
  lan?: string;
}
/** GET /worlds */
export interface WorldList { server: ServerInfo; worlds: WorldCard[] }
/** A deleted world you can bring back; `until` = when it is gone for good. */
export interface BinnedWorld { id: string; name: string; by: string; until: number }
/** What went wrong with a request. */
export type ApiCode =
  /** the sign-in is missing or has run out / wrong or missing password / a new name (say `create` to make it) */
  | 'auth' | 'password' | 'new' | 'name'
  /** the world's own password is missing or wrong */
  | 'locked' | 'gone' | 'full' | 'limit' | 'banned' | 'no' | 'slow' | 'busy';
export interface ApiError { error: ApiCode; msg: Text }
/** POST /signin and /me */
export interface Me { name: string; token?: string; admin?: true; /** signed in with a temporary password */ temp?: true; bin: BinnedWorld[] }
/** POST /join */
export interface JoinTicket { ticket: string }
/** POST /create, /edit, /delete, /restore: the list as it is now */
export interface WorldsChanged extends WorldList { id: string; bin: BinnedWorld[] }

export const WORLD_NAME_MAX = 24;
/** A world's name as it is stored: no controls or marks that hide or turn text. */
export function cleanWorldName(raw: string): string {
  const s = String(raw).normalize('NFC').replace(/[\s\u00a0\u3000]+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\u115f\u1160\u3164\uffa0]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
  return [...s].slice(0, WORLD_NAME_MAX).join('').trim();
}
export function worldNameProblem(raw: string): Text | null {
  const s = cleanWorldName(raw);
  if (!s) return m('Give the world a name.');
  if (!/[\p{L}\p{N}]/u.test(s)) return m('A world name needs at least one letter or number.');
  return null;
}
/** Do two names read the same? (upper and lower case count as one) */
export const sameWorldName = (a: string, b: string): boolean => cleanWorldName(a).toLowerCase() === cleanWorldName(b).toLowerCase();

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
  /** how far they are in the rifts, and what they have from them (RiftsSave) */
  rifts?: unknown;
  /** trophies and gear from them: which were handed out, where the trophies stand (EchoSave) */
  echo?: unknown;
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
  /** the English source (see i18n): each player reads it in their own language */
  cause: string | Msg;
  /** knockback direction + strength */
  kx: number; kz: number; kb: number;
  /** upward launch (hoglin toss) */
  up?: number;
  effect?: { name: string; secs: number; amp: number };
  fire?: { secs: number; who: string | Msg };
  /** the attacker, so the victim's pets can retaliate */
  src?: string;
}

/** A one-off effect everyone nearby should see/hear. */
export type NetFx =
  | { k: 'boom'; x: number; y: number; z: number; power: number; cause: string }
  | { k: 'bolt'; x: number; y: number; z: number }
  /** an ability at work (src/abilities/Friends.ts knows them by `a`, with a few numbers each): passed on as it is */
  | { k: 'able'; a: string; x: number; y: number; z: number; v: number[] };

// --- client → server ------------------------------------------------------------
// Several messages can share one frame as a JSON array. Messages that must not
// get lost carry a sequence number `q`; the client keeps them until the server
// says they are stored (`ack`) and sends the rest again after a reconnect.
export type ClientMsg =
  | {
    t: 'hello'; v: number;
    /** the session to carry on with after a dropped connection, and the last cell change seen */
    sid?: string; since?: number;
  }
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
  /** through a rift's gate at (x, z): into the room of friends who are in there, or a new one
   *  (`only` = not a new one, `back` = the room this game was in before); out again; nobody new, please */
  | { t: 'rift'; op: 'in'; id: string; x: number; z: number; d: Dim; only?: boolean; back?: number }
  | { t: 'rift'; op: 'out' | 'shut' }
  /** by the map to a gate, or to a camp of a beaten rift: the next long hop is ours */
  | { t: 'rift'; op: 'trip' }
  /** something for the others in the same rift, or for one of them: passed on as it is */
  | { t: 'rm'; m: unknown[]; to?: number }
  /** the player's home behind a beaten rift: hand it over; and here is what changed in it (`whole`: this is all of it).
   *  `from`: the number it builds on (0: as it was handed over).
   *  The part with `rest` is the last one; it brings the player's things, and both count together (server/lands.ts). */
  | { t: 'land'; op: 'get'; id: LandId }
  | { t: 'land'; op: 'put'; id: LandId; n: number; whole?: true; from?: number; set?: Record<string, string>; gone?: string[]; rest?: string; save?: PlayerSave }
  /** leaving on purpose: don't keep the session waiting */
  | { t: 'bye' };

// --- server → client ------------------------------------------------------------
export type ServerMsg =
  | {
    t: 'welcome'; id: number; name: string; world: string; /** the world's id */ wid: string; seed: number; mode: NetMode;
    dayTime: number; cells: CellState[]; players: PlayerInfo[]; you: PlayerSave | null;
    weather?: NetWeather;
    /** terrain generator version */
    genV: number;
    /** the secret that resumes this very session */
    sid: string;
    /** this session carried on: `q` = the last numbered message that arrived */
    resumed?: boolean; q?: number;
    /** nobody played this character since the session named in `hello`: keep playing with what you have */
    same?: boolean;
    /** moderator here / admin of the whole server */
    admin?: boolean; boss?: boolean; warps?: string[]; claims?: Claim[];
    /** a temporary password from an admin: ask for a new one */
    newpw?: boolean;
  }
  /** the edit log after `welcome` is complete */
  | { t: 'synced' }
  /** everything up to `q` is stored */
  | { t: 'ack'; q: number }
  /** save now (someone signs in as you on another device) */
  | { t: 'flush' }
  /** poses [id, ...packPose], packed moves, full entity states, entities out of range */
  | { t: 's'; p?: number[][]; m?: (string | number)[]; e?: EntState[]; o?: string[] }
  /** your rights and the lists the command suggestions use */
  | { t: 'info'; admin?: boolean; boss?: boolean; world?: string; warps?: string[]; claims?: Claim[] }
  /** these cells of yours were refused and the server has no state for them: put the land back */
  | { t: 'revert'; d: Dim; ks: string[] }
  /** a refused container commit: your stored things, so nothing is doubled */
  | { t: 'restore'; save: PlayerSave }
  /** a new sign-in token (after changing the password) */
  | { t: 'tok'; tok: string }
  /** answer to `admin` / `passwd` */
  | { t: 'pwres'; for: 'admin' | 'passwd'; ok: boolean; msg: Text }
  /** a question with two answers, each a command (teleport requests) */
  | { t: 'ask'; id: string; text: Text; yes: string; no: string; secs: number }
  | { t: 'join'; id: number; name: string }
  | { t: 'leave'; id: number; name: string }
  /** a peer's edits (`from` = their id), or 0: the edit log, sent in batches after `welcome` */
  | { t: 'cells'; from: number; cells: CellState[]; s?: number }
  /** Result of a container edit-lease request. `cell` is the authoritative
   *  server snapshot, when that cell has already been edited. */
  | { t: 'container'; d: Dim; k: string; req: number; ok: boolean; owner?: string; cell?: CellState; why?: 'land' | 'far' }
  /** Live lease state, broadcast to every client. `owner: null` unlocks it. */
  | { t: 'containerLock'; d: Dim; k: string; owner: number | null }
  /** what a player typed */
  | { t: 'chat'; from: string; text: string }
  /** the same, between two players only: from `name` to you, or (`mine`) from you to them */
  | { t: 'whisper'; name: string; text: string; mine?: true }
  /** a line from the game itself */
  | { t: 'say'; m: Text }
  /** clock sync; `skip` = everyone slept, the night is over */
  | { t: 'time'; dayTime: number; skip?: boolean }
  | { t: 'sleepers'; n: number; total: number }
  | { t: 'weather'; kind: NetWeather }
  | { t: 'egone'; ids: string[]; why: GoneWhy }
  /** an entity changed hands (or a take was refused: `owner` is who keeps it) */
  | { t: 'owner'; id: string; owner: number; s: EntState }
  /** your pickup was granted: the item's state */
  | { t: 'picked'; id: string; s: EntState }
  | { t: 'phurt'; from: number; h: PlayerHit }
  | { t: 'fx'; from: number; fx: NetFx }
  /** who is in the rift with you, and who leads (n = 0: nobody was in there) */
  | { t: 'rift'; n: number; id: string; lead: number; who: { id: number; name: string; away?: true }[] }
  | { t: 'rm'; from: number; m: unknown[] }
  | { t: 'cmd'; a: NetAction }
  /** a home, in parts (the one with `rest` is the last), or there is none yet, or it can't be read; number `n` is stored; it was not taken */
  | { t: 'land'; op: 'is'; id: LandId; set?: Record<string, string>; rest?: string; none?: true; bad?: true }
  | { t: 'land'; op: 'ok'; id: LandId; n: number }
  | { t: 'land'; op: 'no'; id: LandId; n: number; why: 'big' | 'bad' | 'slow' }
  /** (for `version` the text is a plain string: an older page can show nothing else) */
  | { t: 'error'; msg: Text; code?: EndCode };

// --- words both ends put into their messages ------------------------------------

export const modeName = (mode: NetMode): Msg => (mode === 'creative' ? m('Creative') : m('Survival'));
export const dimName = (d: Dim): Msg => (d === 'nether' ? m('The Hearth') : m('Overworld'));
/** Whole coordinates, saying so when they are not in the Overworld. */
export function placeText(p: Place): Msg {
  const v = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) };
  return p.dim === 'overworld' ? m('{x}, {y}, {z}', v) : m('{x}, {y}, {z} ({dim})', { ...v, dim: dimName(p.dim) });
}
export function minutesText(n: number): Msg { return m(n === 1 ? '{n} minute' : '{n} minutes', { n }); }
/** How long ago (ms), in words. */
export function agoText(ms: number): Msg {
  const n = Math.floor(ms / 60_000);
  if (n < 1) return m('just now');
  if (n < 60) return m(n === 1 ? '{n} minute ago' : '{n} minutes ago', { n });
  const h = Math.floor(n / 60);
  if (h < 48) return m(h === 1 ? '{n} hour ago' : '{n} hours ago', { n: h });
  return m('{n} days ago', { n: Math.floor(h / 24) });
}

/** Chat / name hygiene shared by both ends. */
/** Names nobody can take (they would read like the game itself talking). */
const RESERVED = new Set(['server', 'system', 'admin', 'administrator', 'moderator', 'console', 'owner', 'you', 'everyone',
  'all', 'nobody', 'null', 'undefined', 'voxelcraft', 'harocraft']);
/** Why a name can't be used, or null when it is fine. */
export function nameProblem(raw: string): Text | null {
  const s = String(raw).normalize('NFC').trim();
  if (!s) return m('Type a name first.');
  if ([...s].length > 16) return m('That name is too long ({n} letters at most).', { n: 16 });
  if (!/^[\p{L}\p{N}_-]+$/u.test(s)) return m('Names can use letters, numbers, _ and - (no spaces).');
  if (/^[\x00-\x7f]*$/.test(s) && s.length < 2) return m('That name is too short.');
  if (!/[\p{L}\p{N}]/u.test(s)) return m('A name needs at least one letter or number.');
  if (RESERVED.has(s.toLowerCase())) return m('That name is reserved. Pick another one.');
  return null;
}
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 64;
export function passwordProblem(pw: string): Text | null {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return m('Use at least {n} characters for the password.', { n: PASSWORD_MIN });
  if (pw.length > PASSWORD_MAX) return m('That password is too long ({n} characters at most).', { n: PASSWORD_MAX });
  return null;
}
export function cleanChat(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // controls, and the marks that turn text around or hide in it
  return raw.replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').trim().slice(0, 256);
}
