// Run-length chunk compression + promise-wrapped IndexedDB save-slot store.
// (localStorage is deliberately not used: its ~5MB cap is too small for worlds.)

import { t } from '../i18n';
import { RIFT_IDS } from '../rifts/ids';
import { landWhole, looksWhole } from './SaveCheck';

/** `ench`: enchantments on the stack ({ sharpness: 3 }); absent on plain items. */
export interface SlotData { id: number; count: number; dur?: number; mob?: string; ench?: Record<string, number> }
export type MaybeSlot = SlotData | null;

export interface FurnaceSave {
  type?: 'furnace';
  input: MaybeSlot; fuel: MaybeSlot; output: MaybeSlot;
  burn: number; burnTotal: number; cook: number;
  /** Rewards wait in the furnace until a real player removes smelted output. */
  pendingXp?: number;
  pendingIron?: boolean;
}

export interface ChestSave {
  type: 'chest';
  slots: MaybeSlot[];
}

export type BlockEntitySave = FurnaceSave | ChestSave;

/** A single-player item entity. Optional motion/lifetime fields keep imported
 *  or older hand-written saves compatible while current saves retain them. */
export interface GroundDropSave extends SlotData {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  age?: number;
  dim?: 'overworld' | 'nether';
}

export interface PlayerSave {
  x: number; y: number; z: number;
  pitch: number; yaw: number;
  health: number; hunger: number;
  flying: boolean;
  /** hidden hunger buffer (absent in older saves) */
  saturation?: number;
  /** golden Absorption hearts left */
  absorb?: number;
  /** active status effects: id, level (0 = I), seconds left, full duration */
  effects?: { id: string; amp: number; t: number; total: number }[];
  /** experience: whole levels + progress (0..1) toward the next (absent in older saves) */
  xpLevel?: number;
  xpProgress?: number;
  /** where the player last died, for the recovery compass */
  lastDeath?: { x: number; y: number; z: number; dim: 'overworld' | 'nether' };
}

/** One rift's land as the player left it: only what differs from its map. */
export interface LandSave {
  v: 1;
  /** how many chunks `world` holds (a copy cut short gives itself away) */
  n: number;
  world: Record<string, Uint8Array>;
  blockEntities: Record<string, BlockEntitySave>;
  doors: Record<string, { facing: number; open: boolean; hingeRight: boolean; top?: boolean }>;
  torches: Record<string, number>; beds: Record<string, number>;
  water: Record<string, number>; lava: Record<string, number>;
  redstonePower: Record<string, number>;
  redstoneStates: Record<string, { active: boolean; ticksLeft?: number; facing?: number }>;
  pistonFacings: Record<string, number>;
  drops?: GroundDropSave[];
  carts?: { x: number; y: number; z: number }[];
  boats?: { x: number; y: number; z: number; yaw: number }[];
  campfires?: { k: string; items: number[]; t: number[] }[];
  /** where you wake up in it */
  bed?: { x: number; y: number; z: number };
}

/** SaveState.version written today */
export const SAVE_VERSION = 2;

export interface SaveState {
  version: number;
  seed: number;
  /** WorldGenerator version the terrain was made with (absent = 1) */
  genV?: number;
  gameMode: 'survival' | 'creative';
  player: PlayerSave;
  inventory: { slots: MaybeSlot[]; selected: number; armor?: MaybeSlot[] };
  /** Items temporarily held by an open UI or a non-persistent catcher entity
   *  when the snapshot was taken. They are returned to inventory on load. */
  pendingItems?: SlotData[];
  dimension?: 'overworld' | 'nether';
  /** chunk key "cx,cz" -> RLE bytes */
  world: Record<string, Uint8Array>;
  blockEntities: Record<string, BlockEntitySave>;
  doors?: Record<string, { facing: number; open: boolean; hingeRight: boolean; top?: boolean }>;
  torches?: Record<string, number>;
  beds?: Record<string, number>;
  water?: Record<string, number>;
  lava?: Record<string, number>;
  /** fluid level scheme: 2 = vanilla (8 = falling, lava 2/4/6); absent = older saves */
  fluidV?: number;
  redstonePower?: Record<string, number>;
  redstoneStates?: Record<string, { active: boolean; ticksLeft?: number; facing?: number }>;
  pistonFacings?: Record<string, number>;
  
  worldNether?: Record<string, Uint8Array>;
  blockEntitiesNether?: Record<string, BlockEntitySave>;
  doorsNether?: Record<string, { facing: number; open: boolean; hingeRight: boolean; top?: boolean }>;
  torchesNether?: Record<string, number>;
  bedsNether?: Record<string, number>;
  waterNether?: Record<string, number>;
  lavaNether?: Record<string, number>;
  redstonePowerNether?: Record<string, number>;
  redstoneStatesNether?: Record<string, { active: boolean; ticksLeft?: number; facing?: number }>;
  pistonFacingsNether?: Record<string, number>;
  
  environment: { dayTime: number };
  /** queued/known village dwelling spots so villagers repopulate after reload */
  villageSpawns?: { x: number; y: number; z: number }[];
  /** bed spawn point, if set */
  spawn?: { x: number; y: number; z: number };
  /** tame, fed and bred creatures (other wild mobs are not persisted) */
  pets?: import('./mobs/keep').PetSave[];
  /** single-player ground item entities; multiplayer drops live on the server */
  drops?: GroundDropSave[];
  /** placed minecarts (each remembers its dimension) */
  carts?: { x: number; y: number; z: number; dim: string }[];
  /** placed boats, kept apart so an older client skips them */
  boats?: { x: number; y: number; z: number; yaw: number; dim: string }[];
  /** unlocked advancement ids */
  advancements?: string[];
  /** burning fires: "dimension|x,y,z" + seconds of burn left */
  fires?: { k: string; t: number }[];
  /** food cooking on campfires: "dimension|x,y,z" -> up to 4 raw items + seconds cooked */
  campfires?: { k: string; items: number[]; t: number[] }[];
  /** Nether pass: remembered portals per dimension, the respawn-anchor spawn */
  nether?: import('./NetherController').NetherSave;
  /** rifts entered and cleared (src/rifts) */
  rifts?: import('../rifts/Rifts').RiftsSave;
  /** what beaten rifts changed in this world, and the trophies (src/echoes) */
  echo?: import('../echoes/Echoes').EchoSave;
  /** the lands behind the gates that are the player's own (src/rifts/home), by
   *  rift. Each is stored by itself: a save carries only those that changed,
   *  a load brings all of them. */
  lands?: Record<string, LandSave>;
  /** ground the player has been over (ui/mapData.ts) */
  seen?: import('../ui/mapData').SeenSave;
  /** what the book holds: creatures met, places found, pieces of the story (src/almanac) */
  book?: import('../almanac/Notebook').NotebookSave;
  /** single-player /sethome spot */
  home?: { x: number; y: number; z: number; dim: 'overworld' | 'nether' };
  lastPlayed: number;
}

// --- RLE codec ---------------------------------------------------------------
// v2 (current): a 3-byte header [0, 0, 2], then [count u16 LE, blockId u16 LE]
// runs. v1 (legacy, from before block ids could pass 255): headerless
// [count u16 LE, blockId u8] runs. A v1 run never has a zero count, so the
// leading zero pair tells the two apart per chunk and old saves load unchanged.

const RLE_V2 = 2;

export function rleEncode(data: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const n = data.length;
  // grown on demand: a typical chunk is a few hundred runs
  let out = new Uint8Array(2048);
  let o = 0;
  out[o++] = 0; out[o++] = 0; out[o++] = RLE_V2;
  let i = 0;
  while (i < n) {
    const id = data[i];
    let run = 1;
    while (i + run < n && data[i + run] === id && run < 0xffff) run++;
    if (o + 4 > out.length) { const g = new Uint8Array(out.length * 2); g.set(out); out = g; }
    out[o++] = run & 0xff; out[o++] = run >> 8;
    out[o++] = id & 0xff; out[o++] = (id >> 8) & 0xff;
    i += run;
  }
  return out.slice(0, o);
}

/** True for a chunk blob written by the old u8-id codec. */
export function rleIsLegacy(buf: Uint8Array): boolean {
  return !(buf.length >= 3 && buf[0] === 0 && buf[1] === 0 && buf[2] === RLE_V2);
}

export function rleDecode(buf: Uint8Array, outLen: number): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array(outLen);
  let o = 0;
  if (rleIsLegacy(buf)) {
    for (let i = 0; i + 3 <= buf.length; i += 3) {
      const run = buf[i] | (buf[i + 1] << 8);
      const id = buf[i + 2];
      if (id !== 0) out.fill(id, o, Math.min(outLen, o + run));
      o += run;
      if (o >= outLen) break;
    }
    return out;
  }
  for (let i = 3; i + 4 <= buf.length; i += 4) {
    const run = buf[i] | (buf[i + 1] << 8);
    const id = buf[i + 2] | (buf[i + 3] << 8);
    if (id !== 0) out.fill(id, o, Math.min(outLen, o + run));
    o += run;
    if (o >= outLen) break;
  }
  return out;
}

/** The old v1 encoder (ids truncated to u8): only for tests that fabricate legacy saves. */
export function rleEncodeLegacy(data: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const id = data[i];
    let run = 1;
    while (i + run < data.length && data[i + run] === id && run < 0xffff) run++;
    out.push(run & 0xff, (run >> 8) & 0xff, id & 0xff);
    i += run;
  }
  return new Uint8Array(out);
}

// --- World file export / import ----------------------------------------------
// A SaveState holds binary RLE chunk blobs (Uint8Array) which JSON can't carry,
// so the per-dimension chunk maps are base64-encoded into a portable .json file
// that can be downloaded and re-imported on another machine/server.

// (named after the game's first title; files of every version carry it)
const WORLD_FILE_FORMAT = 'voxelcraft-world';
const WORLDS_FILE_FORMAT = 'voxelcraft-worlds';

export function u8ToB64(u: Uint8Array): string {
  let s = '';
  const CH = 0x8000; // chunk the String.fromCharCode args to avoid arg-count limits
  for (let i = 0; i < u.length; i += CH) {
    s += String.fromCharCode(...u.subarray(i, i + CH));
  }
  return btoa(s);
}
export function b64ToU8(b: string): Uint8Array {
  const s = atob(b);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function encodeChunks(rec?: Record<string, Uint8Array>): Record<string, string> | undefined {
  if (!rec) return undefined;
  const out: Record<string, string> = {};
  for (const k in rec) out[k] = u8ToB64(rec[k]);
  return out;
}
function decodeChunks(rec?: Record<string, string>): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  if (rec) for (const k in rec) { try { out[k] = b64ToU8(rec[k]); } catch { /* one bad chunk: it grows back from the seed */ } }
  return out;
}

/** The title-card extras that travel with a world (play time, day, picture). */
export type FileMeta = Record<string, unknown>;
export interface WorldFile { slot: string; state: SaveState; meta?: FileMeta }

function envelope({ slot, state, meta }: WorldFile): string {
  return JSON.stringify({
    format: WORLD_FILE_FORMAT,
    fileVersion: 1,
    slot,
    ...(meta ? { meta } : {}),
    state: {
      ...state,
      world: encodeChunks(state.world),
      worldNether: encodeChunks(state.worldNether),
      ...(state.lands ? { lands: Object.fromEntries(Object.entries(state.lands).map(([id, l]) => [id, { ...l, world: encodeChunks(l.world) }])) } : {}),
    },
  });
}

/** Serialize a saved world to a downloadable Blob (JSON with base64 chunks). */
export function exportWorld(slot: string, state: SaveState, meta?: FileMeta): Blob {
  return new Blob([envelope({ slot, state, meta })], { type: 'application/json' });
}

/** Several worlds in one file: a list of single-world envelopes. Give it the
 *  worlds one by one (they are read from storage as it goes), so a phone never
 *  holds them all at once. */
export class WorldsFile {
  private parts: BlobPart[] = [];
  count = 0;
  add(w: WorldFile): void {
    this.parts.push(new Blob([this.count++ ? ',\n' : '', envelope(w)]));
  }
  blob(): Blob {
    return new Blob([`{"format":"${WORLDS_FILE_FORMAT}","fileVersion":1,"worlds":[\n`, ...this.parts, '\n]}'], { type: 'application/json' });
  }
}

/** Parse a world file: one world, or everything "Export All" wrote. */
export function importWorlds(text: string): WorldFile[] {
  type Env = {
    format?: string; slot?: string; meta?: FileMeta; worlds?: unknown[];
    state?: SaveState & { world?: Record<string, string>; worldNether?: Record<string, string> };
  };
  let env: Env | null = null;
  try { env = JSON.parse(text) as Env; } catch { /* not JSON, or cut short */ }
  const all = env?.format === WORLDS_FILE_FORMAT && Array.isArray(env.worlds) ? env.worlds as Env[] : env?.format === WORLD_FILE_FORMAT ? [env] : null;
  if (!all) throw new Error('Not a world file');
  const out: WorldFile[] = [];
  for (const e of all) {
    const s = e?.state;
    if (!s || typeof s !== 'object') continue;
    out.push({
      slot: typeof e.slot === 'string' && e.slot ? e.slot : t('Imported World'),
      state: {
        ...(s as unknown as SaveState),
        world: decodeChunks(s.world as unknown as Record<string, string>),
        worldNether: s.worldNether ? decodeChunks(s.worldNether as unknown as Record<string, string>) : undefined,
        ...(s.lands && typeof s.lands === 'object' ? { lands: Object.fromEntries(Object.entries(s.lands).map(([id, l]) => {
          const world = decodeChunks(l?.world as unknown as Record<string, string>);
          return [id, { ...l, world, n: Object.keys(world).length }];
        })) } : {}),
      },
      ...(e.meta && typeof e.meta === 'object' ? { meta: e.meta } : {}),
    });
  }
  if (!out.length) throw new Error('Not a world file');
  return out;
}

/** The first world of a file. */
export function importWorld(text: string): WorldFile { return importWorlds(text)[0]; }

// --- IndexedDB ---------------------------------------------------------------
//
// Four stores, the first three keyed by world name:
//   saves   the current save
//   prev    one earlier good copy (the world as it last opened fine, then
//           renewed every BACKUP_EVERY of play), for "Restore"
//   info    the few facts the title screen lists, so it never has to read
//           whole worlds
//   lands   the lands behind the rifts, one record each (world, rift) and an
//           earlier good copy beside it: written only when it changed
// A save and its bookkeeping are one transaction: a tab killed halfway leaves
// the old save exactly as it was.

const DB_NAME = 'voxelcraft';
const SAVES = 'saves', PREV = 'prev', INFO = 'info', LANDS = 'lands';
const STORES = [SAVES, PREV, INFO, LANDS];
const landKey = (slot: string, id: string, old = false): string => `${slot}\u0000${id}${old ? '\u0000prev' : ''}`;
const BACKUP_EVERY = 20 * 60_000;
const OPEN_WAIT = 8000;

export interface SaveSummary {
  slot: string;
  lastPlayed: number;
  gameMode: string;
  seed: number;
  /** the save can't be read or opened */
  damaged?: boolean;
  /** when the backup copy was played last (absent = there is none) */
  backup?: number;
}
interface Info { lastPlayed: number; gameMode: string; seed: number; damaged?: boolean; backup?: number }

/** Why storage failed, in terms a player can act on. */
export type StorageTrouble =
  | 'full'      // the device or the browser's share of it is full
  | 'blocked'   // no storage for this page (private window, blocked cookies)
  | 'othertab'  // an old tab holds the storage open
  | 'other';
export class SaveError extends Error {
  constructor(readonly kind: StorageTrouble, cause?: unknown) { super(`storage: ${kind}${cause ? ` (${String(cause)})` : ''}`); }
}
const troubleOf = (err: unknown): StorageTrouble => {
  if (err instanceof SaveError) return err.kind;
  const name = (err as { name?: string } | null)?.name ?? '';
  if (name === 'QuotaExceededError') return 'full';
  if (name === 'SecurityError' || name === 'NotAllowedError' || name === 'InvalidStateError') return 'blocked';
  return 'other';
};
const infoOf = (s: Partial<SaveState> | null | undefined): Info => ({
  lastPlayed: Number(s?.lastPlayed) || 0, gameMode: s?.gameMode === 'creative' ? 'creative' : 'survival', seed: Number(s?.seed) || 0,
});

export class SaveDB {
  private db: IDBDatabase | null = null;
  private opening: Promise<IDBDatabase> | null = null;
  /** the open world: the last state written, when its backup was renewed and
   *  how old that copy is */
  private last = new Map<string, { state: SaveState; backedUp: number; backup?: number }>();

  /** when the earlier copy of a land was renewed */
  private landKept = new Map<string, number>();

  private open(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);
    // without a version: whatever is there, also when a newer game made it
    return (this.opening ??= this.connect().then((db) => (STORES.every((s) => db.objectStoreNames.contains(s)) ? db : (db.close(), this.connect(db.version + 1)))).then((db) => {
      this.db = db;
      const drop = (): void => { if (this.db === db) this.db = null; };
      db.onversionchange = () => { db.close(); drop(); }; // never stand in a newer tab's way
      db.onclose = drop;                                   // the browser cut it (memory, cleared data)
      return db;
    }).finally(() => { this.opening = null; }));
  }

  private connect(version?: number): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined' || !indexedDB) { reject(new SaveError('blocked')); return; }
      let req: IDBOpenDBRequest;
      try { req = indexedDB.open(DB_NAME, version); } catch (err) { reject(new SaveError('blocked', err)); return; }
      let held = false, late = false;
      const timer = setTimeout(() => { late = true; reject(new SaveError(held ? 'othertab' : 'other', 'no answer')); }, OPEN_WAIT);
      req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
      req.onblocked = () => { held = true; };
      req.onsuccess = () => { clearTimeout(timer); if (late) req.result.close(); else resolve(req.result); };
      req.onerror = () => { clearTimeout(timer); reject(new SaveError(troubleOf(req.error) === 'full' ? 'full' : 'blocked', req.error)); };
    });
  }

  /** Run one transaction; `work` gets it and leaves its answer in the box.
   *  With the database already open this starts at once, in the same task: a
   *  page that is being closed has no later. */
  private run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction, box: { value: T }) => void, first: T): Promise<T> {
    const go = (db: IDBDatabase): Promise<T> => new Promise((resolve, reject) => {
      const box = { value: first };
      // "strict": on the disk, not only on its way there, when we say saved
      const tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
      tx.oncomplete = () => resolve(box.value);
      tx.onabort = () => reject(tx.error ?? new Error('aborted'));
      try { work(tx, box); } catch (err) { try { tx.abort(); } catch { /* already over */ } reject(err); }
    });
    const fail = (err: unknown): never => { throw err instanceof SaveError ? err : new SaveError(troubleOf(err), err); };
    const again = (): Promise<T> => this.open().then(go).catch(fail);
    if (!this.db) return again();
    let p: Promise<T>;
    try { p = go(this.db); } catch (err) { p = Promise.reject(err); }
    return p.catch((err: unknown) => {
      // a connection the browser dropped behind our back: once more on a new one
      const name = (err as { name?: string } | null)?.name;
      if (name !== 'InvalidStateError' && name !== 'UnknownError') return fail(err);
      try { this.db?.close(); } catch { /* gone */ }
      this.db = null;
      return again();
    });
  }

  /** The world was closed: let go of its state. */
  release(): void { this.last.clear(); this.landKept.clear(); }

  /** Write a world. When space runs out the backup copies make way (this
   *  world's first): the answer says so with `backupLost`. `quick` is for a
   *  page on its way out: everything is handed over in one go. */
  async save(slot: string, full: SaveState, opts: { quick?: boolean } = {}): Promise<{ backupLost: boolean }> {
    const { lands, ...rest } = full, state: SaveState = rest;
    const kept = this.last.get(slot);
    const renew = !opts.quick && kept && Date.now() - kept.backedUp > BACKUP_EVERY && looksWhole(kept.state) ? kept.state : null;
    const write = (give: 'none' | 'own' | 'all'): Promise<number | undefined> => this.run<number | undefined>(STORES, 'readwrite', (tx, box) => {
      const info = tx.objectStore(INFO), prev = tx.objectStore(PREV);
      if (give === 'own') prev.delete(slot);
      if (give === 'all') prev.clear();
      if (renew && give === 'none') prev.put(renew, slot);
      tx.objectStore(SAVES).put(state, slot);
      // (the same transaction: a chest in a rift and your pockets never disagree)
      if (give !== 'none') this.dropOldLands(tx, slot);
      for (const id in lands) this.putLand(tx, slot, id, lands[id], !opts.quick && give === 'none');
      const note = (backup?: number): void => {
        box.value = backup;
        info.put({ ...infoOf(state), ...(backup ? { backup } : {}) } satisfies Info, slot);
      };
      if (give !== 'none') note();
      else if (renew) note(renew.lastPlayed);
      else if (opts.quick) { note(kept?.backup); tx.commit?.(); } // no waiting for answers
      else {
        const old = info.get(slot);
        old.onsuccess = () => note((old.result as Info | undefined)?.backup);
      }
    }, undefined);
    let backupLost = false;
    let backup: number | undefined;
    try { backup = await write('none'); } catch (err) {
      if (troubleOf(err) !== 'full') throw err;
      backupLost = true;
      try { await write('own'); } catch (e2) {
        if (troubleOf(e2) !== 'full') throw e2;
        await write('all');
      }
    }
    this.last.set(slot, { state, backedUp: renew || !kept ? Date.now() : kept.backedUp, ...(backup ? { backup } : {}) });
    return { backupLost };
  }

  /** Write one land; the copy that was there becomes the earlier one, the first
   *  time in a visit to this world and then every so often. */
  private putLand(tx: IDBTransaction, slot: string, id: string, land: LandSave, renew: boolean): void {
    const st = tx.objectStore(LANDS), k = landKey(slot, id);
    if (!renew || Date.now() - (this.landKept.get(k) ?? 0) < BACKUP_EVERY) { st.put(land, k); return; }
    this.landKept.set(k, Date.now());
    const was = st.get(k);
    was.onsuccess = () => { if (landWhole(was.result)) st.put(was.result, landKey(slot, id, true)); st.put(land, k); };
    was.onerror = (e) => { e.preventDefault(); e.stopPropagation(); st.put(land, k); };
  }
  private dropOldLands(tx: IDBTransaction, slot: string): void {
    for (const id of RIFT_IDS) tx.objectStore(LANDS).delete(landKey(slot, id, true));
  }

  /** Keep `state` (just opened without trouble) as the world's backup copy. */
  async keepBackup(slot: string, full: SaveState): Promise<void> {
    const { lands: _, ...rest } = full, state: SaveState = rest; // (a land keeps a copy of its own)
    if (!looksWhole(state)) return;
    await this.run<null>([PREV, INFO], 'readwrite', (tx) => {
      const info = tx.objectStore(INFO), old = info.get(slot);
      old.onsuccess = () => {
        if ((old.result as Info | undefined)?.backup === state.lastPlayed) return; // that very copy is there
        tx.objectStore(PREV).put(state, slot);
        info.put({ ...infoOf(state), ...(old.result as Info | undefined), damaged: undefined, backup: state.lastPlayed } satisfies Info, slot);
      };
    }, null);
    this.last.set(slot, { state, backedUp: Date.now(), backup: state.lastPlayed });
  }

  /** Go back to the backup copy. The two change places, so going back again
   *  undoes it; a damaged save is dropped instead. */
  async restore(slot: string): Promise<boolean> {
    this.last.delete(slot);
    return this.run<boolean>(STORES, 'readwrite', (tx, box) => {
      const saves = tx.objectStore(SAVES), prev = tx.objectStore(PREV), info = tx.objectStore(INFO);
      const was = info.get(slot), copy = prev.get(slot);
      copy.onsuccess = () => {
        const good = copy.result as SaveState | undefined;
        if (!good) return;
        box.value = true;
        const put = (current?: SaveState): void => {
          saves.put(good, slot);
          if (current) prev.put(current, slot); else prev.delete(slot);
          info.put({ ...infoOf(good), ...(current ? { backup: current.lastPlayed } : {}) } satisfies Info, slot);
        };
        if ((was.result as Info | undefined)?.damaged) { put(); return; }
        const cur = saves.get(slot);
        cur.onsuccess = () => put(looksWhole(cur.result) ? cur.result as SaveState : undefined);
        cur.onerror = (e) => { e.preventDefault(); e.stopPropagation(); put(); }; // unreadable: that's why we are here
      };
    }, false);
  }

  /** Remember that a world wouldn't open, so the list can say so. */
  async markDamaged(slot: string): Promise<void> {
    await this.run<null>([INFO], 'readwrite', (tx) => {
      const info = tx.objectStore(INFO), old = info.get(slot);
      old.onsuccess = () => { info.put({ ...infoOf(null), ...(old.result as Info | undefined), damaged: true } satisfies Info, slot); };
    }, null);
  }

  load(slot: string, from: 'saves' | 'prev' = SAVES): Promise<SaveState | null> {
    return this.run<SaveState | null>([from, LANDS], 'readonly', (tx, box) => {
      const req = tx.objectStore(from).get(slot);
      req.onsuccess = () => {
        const s = box.value = (req.result as SaveState | undefined) ?? null;
        if (s && typeof s === 'object') this.readLands(tx, slot, s);
      };
    }, null);
  }

  /** Add the lands to a world just read: each as it was last written, or, where
   *  that can't be read, the copy before it. */
  private readLands(tx: IDBTransaction, slot: string, into: SaveState): void {
    const st = tx.objectStore(LANDS);
    const take = (id: string, old: boolean): void => {
      const q = st.get(landKey(slot, id, old));
      const no = (): void => { if (!old) take(id, true); };
      q.onsuccess = () => {
        if (landWhole(q.result)) (into.lands ??= {})[id] = q.result as LandSave;
        else if (q.result !== undefined) { console.warn(`The land of ${id} is damaged; taking the copy before it`); no(); }
      };
      q.onerror = (e) => { e.preventDefault(); e.stopPropagation(); no(); };
    };
    for (const id of RIFT_IDS) take(id, false);
  }

  async delete(slot: string): Promise<void> {
    this.last.delete(slot);
    await this.run<null>(STORES, 'readwrite', (tx) => {
      for (const s of STORES) tx.objectStore(s).delete(slot);
      for (const id of RIFT_IDS) tx.objectStore(LANDS).delete(landKey(slot, id));
      this.dropOldLands(tx, slot);
    }, null);
  }

  async list(): Promise<SaveSummary[]> {
    const got = await this.run<{ keys: string[]; info: Map<string, Info> }>([SAVES, INFO], 'readonly', (tx, box) => {
      const keys = tx.objectStore(SAVES).getAllKeys();
      keys.onsuccess = () => { box.value.keys = keys.result.map(String); };
      const names = tx.objectStore(INFO).getAllKeys(), rows = tx.objectStore(INFO).getAll();
      rows.onsuccess = () => { names.result.forEach((k, i) => box.value.info.set(String(k), rows.result[i] as Info)); };
    }, { keys: [], info: new Map() });
    const out: SaveSummary[] = [];
    for (const slot of got.keys) {
      let info = got.info.get(slot);
      if (!info) {
        // from before there was an info store: read the world once and note it
        let s: SaveState | null = null;
        try { s = await this.load(slot); } catch { /* unreadable */ }
        info = { ...infoOf(s), ...(typeof s?.seed === 'number' ? {} : { damaged: true }) };
        const row = info;
        await this.run<null>([INFO], 'readwrite', (tx) => { tx.objectStore(INFO).put(row, slot); }, null).catch(() => { /* next time */ });
      }
      out.push({ slot, lastPlayed: info.lastPlayed, gameMode: info.gameMode, seed: info.seed, ...(info.damaged ? { damaged: true } : {}), ...(info.backup ? { backup: info.backup } : {}) });
    }
    return out;
  }
}
