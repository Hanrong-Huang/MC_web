// What the server lets into the shared world: every message a client sends is
// checked here for shape, size and sense before it is stored or passed on.
// The clients simulate the world, so this can't prove that something really
// happened; it keeps broken or absurd data away from everyone else's game.

import { B, I, CAPTURABLE, ENCHANTS, def, hasDef } from '../src/engine/Blocks';
import type { Msg, Vals } from '../src/i18n/msg';
import { isDim, type CellState, type EntState, type NetFx, type NetMode, type PlayerHit, type PlayerSave } from '../src/net/protocol';

/** world height (Chunk.CY) */
const CY = 160;
const EDGE = 30_000_000;

type ContainerKind = 'chest' | 'furnace';

const SLOT_KEYS = new Set(['id', 'count', 'dur', 'mob', 'ench']);
const FURNACE_KEYS = new Set([
  'type', 'input', 'fuel', 'output', 'burn', 'burnTotal', 'cook', 'pendingXp', 'pendingIron',
]);
const CHEST_SIZE = 27;
const MAX_FURNACE_BURN = 1000; // lava bucket, the longest registered fuel
const MAX_FURNACE_COOK = 10;
const MAX_FURNACE_XP = 128; // one full output stack at this game's maximum XP per smelt

function objectRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function containerKind(id: number): ContainerKind | null {
  if (id === B.CHEST || id === B.CHEST_LOOT || id === B.BARREL) return 'chest';
  if (id === B.FURNACE || id === B.FURNACE_LIT) return 'furnace';
  return null;
}

/** Strict wire validation keeps a malformed stack from reaching def() calls
 *  in the HUD/furnace after the cell is replayed to every client. */
export function validSlot(value: unknown): boolean {
  if (value === null) return true;
  if (!objectRecord(value) || Object.keys(value).some((key) => !SLOT_KEYS.has(key))) return false;
  const id = value.id;
  const count = value.count;
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= B.AIR || !hasDef(id)) return false;
  const item = def(id);
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > item.stack) return false;

  if (value.dur !== undefined) {
    if (!item.durability || typeof value.dur !== 'number' || !Number.isInteger(value.dur) ||
      value.dur < 1 || value.dur > item.durability) return false;
  }

  if (value.mob !== undefined) {
    if (id !== I.MOB_CATCHER_FILLED || typeof value.mob !== 'string' || !CAPTURABLE.has(value.mob)) return false;
  } else if (id === I.MOB_CATCHER_FILLED) return false;

  if (value.ench !== undefined) {
    if (!objectRecord(value.ench)) return false;
    const entries = Object.entries(value.ench);
    if (entries.length > ENCHANTS.length) return false;
    for (const [enchId, level] of entries) {
      const enchant = ENCHANTS.find((candidate) => candidate.id === enchId);
      if (!enchant || !enchant.fits(item) || typeof level !== 'number' || !Number.isInteger(level) ||
        level < 1 || level > enchant.max) return false;
    }
  }
  return true;
}

function validBlockEntity(be: unknown, kind: ContainerKind): boolean {
  if (!objectRecord(be)) return false;
  if (kind === 'chest') {
    if (Object.keys(be).some((key) => key !== 'type' && key !== 'slots') ||
      be.type !== 'chest' || !Array.isArray(be.slots) || be.slots.length > CHEST_SIZE) return false;
    return be.slots.every(validSlot);
  }

  if (Object.keys(be).some((key) => !FURNACE_KEYS.has(key)) || be.type !== 'furnace' ||
    !validSlot(be.input) || !validSlot(be.fuel) || !validSlot(be.output)) return false;
  const burn = be.burn;
  const burnTotal = be.burnTotal;
  const cook = be.cook;
  const pendingXp = be.pendingXp;
  const pendingIron = be.pendingIron;
  return typeof burn === 'number' && Number.isFinite(burn) && burn >= 0 && burn <= MAX_FURNACE_BURN &&
    typeof burnTotal === 'number' && Number.isFinite(burnTotal) && burnTotal >= 0 && burnTotal <= MAX_FURNACE_BURN &&
    burn <= burnTotal && typeof cook === 'number' && Number.isFinite(cook) && cook >= 0 && cook <= MAX_FURNACE_COOK &&
    (pendingXp === undefined || (typeof pendingXp === 'number' && Number.isInteger(pendingXp) &&
      pendingXp >= 0 && pendingXp <= MAX_FURNACE_XP)) &&
    (pendingIron === undefined || typeof pendingIron === 'boolean');
}

const CELL_KEYS = ['door', 'torch', 'meta', 'rs', 'piston', 'be', 'water', 'lava'] as const;
const KEY = /^(-?\d{1,8}),(-?\d{1,3}),(-?\d{1,8})$/;
const small = (v: unknown, max: number): boolean => v === undefined || (Number.isInteger(v) && (v as number) >= -1 && (v as number) <= max);

export function cellPos(k: string): [number, number, number] {
  const m = KEY.exec(k)!;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** A cell a client may store: a real block inside the world, with only the
 *  state fields the game knows, each of a sensible size. */
export function validCell(c: unknown): c is CellState {
  if (!objectRecord(c)) return false;
  const o = c as unknown as CellState;
  const m = typeof o.k === 'string' ? KEY.exec(o.k) : null;
  if (!isDim(o.d) || !m || Number(m[2]) < 0 || Number(m[2]) >= CY || !Number.isInteger(o.id)) return false;
  if (o.id !== B.AIR && !(hasDef(o.id) && def(o.id).block)) return false;
  for (const key of Object.keys(o)) {
    if (key !== 'd' && key !== 'k' && key !== 'id' && !(CELL_KEYS as readonly string[]).includes(key)) return false;
  }
  if (!small(o.torch, 8) || !small(o.meta, 4096) || !small(o.piston, 16) || !small(o.water, 16) || !small(o.lava, 16)) return false;
  if (o.door !== undefined && (!objectRecord(o.door) || !small(o.door.facing, 3) || typeof o.door.open !== 'boolean' || JSON.stringify(o.door).length > 120)) return false;
  if (o.rs !== undefined && (!objectRecord(o.rs) || JSON.stringify(o.rs).length > 400)) return false;
  if (o.be !== undefined) {
    const kind = containerKind(o.id);
    if (!kind || !validBlockEntity(o.be, kind)) return false;
  }
  return true;
}

/** Someone using a door, button, lever or plate: the same block, only its state moved. */
export function onlyUsed(cell: CellState, current: CellState | undefined): boolean {
  if (current && current.id !== cell.id) return false;
  if (cell.be !== undefined || (cell.door === undefined && cell.rs === undefined)) return false;
  const bare = (c: CellState): string => JSON.stringify([c.torch, c.meta, c.piston, c.water, c.lava]);
  return !current || bare(cell) === bare(current);
}

export function validContainerCommit(cell: CellState, current: CellState | undefined, save: unknown): save is PlayerSave {
  if (!objectRecord(save) || (save.gameMode !== 'survival' && save.gameMode !== 'creative') ||
    save.dimension !== cell.d || !objectRecord(save.player) || !objectRecord(save.inventory)) return false;

  // Destruction legitimately snapshots AIR with no block entity, but only
  // after this lease has established that the authoritative cell is a container.
  if (cell.id === B.AIR) return cell.be === undefined && !!current && containerKind(current.id) !== null;

  const nextKind = containerKind(cell.id);
  if (!nextKind || !cell.be || !validBlockEntity(cell.be, nextKind)) return false;
  if (!current) return true; // first baseline for an untouched generated container

  const currentKind = containerKind(current.id);
  if (!currentKind || currentKind !== nextKind) return false;
  // Chests can shed their generated-loot marker; barrels never turn into chests.
  if ((current.id === B.BARREL) !== (cell.id === B.BARREL)) return false;
  return true;
}

/** Progress updates from the lease owner may use the ordinary cell stream, but
 *  that stream must never destroy or replace the leased container. Inventory
 *  transfers and intentional destruction use containerCommit instead. */
export function validLeasedCellUpdate(cell: CellState, current: CellState | undefined): boolean {
  if (!current || !cell.be) return false;
  const currentKind = containerKind(current.id);
  const nextKind = containerKind(cell.id);
  if (!currentKind || currentKind !== nextKind) return false;
  if ((current.id === B.BARREL) !== (cell.id === B.BARREL)) return false;
  // Chests have no background state to advance. An identical flush after the
  // initial atomic baseline is harmless, but every actual inventory edit must
  // stay paired with the player's save in containerCommit.
  if (currentKind === 'chest') return JSON.stringify(cell) === JSON.stringify(current);
  if (current.be?.type !== 'furnace' || cell.be.type !== 'furnace') return false;
  // A leased furnace still animates burn/cook progress. Permit that ordinary
  // update only while all three item slots remain byte-for-byte unchanged.
  return JSON.stringify([cell.be.input, cell.be.fuel, cell.be.output]) ===
    JSON.stringify([current.be.input, current.be.fuel, current.be.output]);
}

export function validContainerRef(d: unknown, k: unknown): boolean {
  return isDim(d) && typeof k === 'string' && KEY.test(k);
}

// --- players -----------------------------------------------------------------------

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

const MAX_SAVE = 96 * 1024;
/** what somebody has done in the rifts (never their homes: those are too large for this) */
const MAX_ECHO = 8_000;
const MAX_RIFTS = 24 * 1024;

/** The stacks of a list, mended rather than thrown away: a count over the
 *  stack size comes down to it, impossible wear or enchantments go. Only things
 *  that don't exist at all are taken out. */
function cleanSlots(list: unknown, max: number): { slots: unknown[]; bad: number } {
  const out: unknown[] = [];
  let bad = 0;
  for (const s of Array.isArray(list) ? list.slice(0, max) : []) {
    if (s === null || s === undefined || validSlot(s)) { out.push(s ?? null); continue; }
    bad++;
    const id = objectRecord(s) ? s.id : 0;
    if (!objectRecord(s) || typeof id !== 'number' || !hasDef(id) || id <= B.AIR || !finite(s.count) || s.count < 1) { out.push(null); continue; }
    const d = def(id);
    const fixed = {
      id, count: Math.min(d.stack, Math.floor(s.count)),
      ...(finite(s.dur) && d.durability ? { dur: Math.max(1, Math.min(d.durability, Math.round(s.dur))) } : {}),
      ...(s.mob !== undefined ? { mob: s.mob } : {}),
    };
    const kept = { ...fixed, ench: s.ench };
    out.push(s.ench !== undefined && validSlot(kept) ? kept : validSlot(fixed) ? fixed : null);
  }
  return { slots: out, bad };
}

/** A player's save made safe to store and hand back. `mode` = what the server
 *  says they play (a client can't promote itself to creative). Null = not a save.
 *  A new part of PlayerSave has to be added here too, or it isn't kept. */
export function cleanSave(raw: unknown, mode: NetMode | null): { save: PlayerSave; bad: number } | null {
  if (!objectRecord(raw) || !objectRecord(raw.player) || !objectRecord(raw.inventory) || !isDim(raw.dimension)) return null;
  let text = '';
  try { text = JSON.stringify(raw); } catch { return null; }
  if (text.length > MAX_SAVE) return null;
  const p = raw.player;
  for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'health', 'hunger', 'saturation', 'absorb', 'xpLevel', 'xpProgress']) {
    if (p[k] !== undefined && !finite(p[k])) return null;
  }
  if ((finite(p.x) && Math.abs(p.x) > EDGE) || (finite(p.z) && Math.abs(p.z) > EDGE)) return null;
  const clamp = (k: string, lo: number, hi: number): Record<string, number> => (finite(p[k]) ? { [k]: Math.max(lo, Math.min(hi, p[k] as number)) } : {});
  const player = {
    ...p, ...clamp('health', 0, 20), ...clamp('hunger', 0, 20), ...clamp('saturation', 0, 20), ...clamp('absorb', 0, 40),
    ...clamp('xpLevel', 0, 10000), ...clamp('xpProgress', 0, 1),
    ...(p.effects !== undefined ? { effects: Array.isArray(p.effects) ? p.effects.filter(objectRecord).slice(0, 32) : [] } : {}),
  };
  const inv = raw.inventory;
  const slots = cleanSlots(inv.slots, 64), armor = cleanSlots(inv.armor, 8), pending = cleanSlots(raw.pendingItems, 128);
  const sp = raw.spawn;
  return {
    bad: slots.bad + armor.bad + pending.bad,
    save: {
      gameMode: mode ?? (raw.gameMode === 'creative' ? 'creative' : 'survival'),
      player,
      inventory: {
        slots: slots.slots,
        ...(inv.armor !== undefined ? { armor: armor.slots } : {}),
        ...(Number.isInteger(inv.selected) ? { selected: Math.max(0, Math.min(8, inv.selected as number)) } : {}),
      },
      ...(raw.pendingItems !== undefined ? { pendingItems: pending.slots.filter(Boolean) } : {}),
      dimension: raw.dimension,
      ...(objectRecord(sp) && finite(sp.x) && finite(sp.y) && finite(sp.z) ? { spawn: { x: sp.x, y: sp.y, z: sp.z } } : {}),
      ...(raw.advancements !== undefined ? { advancements: Array.isArray(raw.advancements) ? raw.advancements.slice(0, 400) : [] } : {}),
      // (pets keep every field they have: later versions add to them)
      ...(raw.pets !== undefined ? { pets: Array.isArray(raw.pets) ? raw.pets.filter((x) => objectRecord(x) && str(x.kind, 40)).slice(0, 48) : [] } : {}),
      ...(objectRecord(raw.rifts) && objectRecord(raw.rifts.known) && JSON.stringify(raw.rifts).length <= MAX_RIFTS ? { rifts: raw.rifts } : {}),
      ...(objectRecord(raw.echo) && JSON.stringify(raw.echo).length <= MAX_ECHO ? { echo: raw.echo } : {}),
    },
  };
}

// --- entities ------------------------------------------------------------------------

const KIND = /^[a-z][a-z0-9_]{1,31}$/;
const ENT_NUMS = ['vx', 'vy', 'vz', 'hp', 'v', 'f', 'ft', 'sw', 'hc', 'i', 'c', 'du'] as const;

/** An entity state with only the fields we know; null when it isn't usable. */
export function cleanEnt(raw: unknown): EntState | null {
  if (!objectRecord(raw)) return null;
  const o = raw;
  if (typeof o.n !== 'string' || !/^[a-z0-9.]{1,24}$/i.test(o.n) || typeof o.k !== 'string' || !KIND.test(o.k) || !isDim(o.d) ||
    !finite(o.x) || !finite(o.y) || !finite(o.z) || Math.abs(o.x) > EDGE || Math.abs(o.z) > EDGE || Math.abs(o.y) > 4000) return null;
  const s: EntState = { n: o.n, k: o.k, d: o.d, x: o.x, y: o.y, z: o.z, yw: finite(o.yw) ? o.yw : 0 };
  for (const key of ENT_NUMS) {
    const v = o[key];
    if (v === undefined) continue;
    if (!finite(v)) return null;
    s[key] = v;
  }
  if (o.st !== undefined) { if (!str(o.st, 24)) return null; s.st = o.st; }
  if (o.on !== undefined) { if (!str(o.on, 24)) return null; s.on = o.on; }
  if (o.pj !== undefined) { if (!str(o.pj, 60)) return null; s.pj = o.pj; }
  if (o.ex !== undefined) {
    if (!objectRecord(o.ex) || JSON.stringify(o.ex).length > 4000) return null;
    s.ex = o.ex;
  }
  if (o.k === 'drop') {
    const slot = { id: o.i, count: o.c ?? 1, ...(o.mob !== undefined ? { mob: o.mob } : {}), ...(o.en !== undefined ? { ench: o.en } : {}) };
    // (`du` is the reused damage field: 0 or absent = as new)
    if (!validSlot(slot) || (s.du !== undefined && (s.du < 0 || s.du > 10000))) return null;
    if (o.mob !== undefined) s.mob = o.mob as string;
    if (o.en !== undefined) s.en = o.en as Record<string, number>;
  }
  return s;
}

/** A text for another player: English, or a Msg whose values may be texts too. */
function cleanText(raw: unknown, depth = 0): string | Msg {
  if (str(raw, 80)) return raw;
  if (!objectRecord(raw) || !str(raw.t, 80) || depth > 2) return '';
  if (!objectRecord(raw.v)) return { t: raw.t };
  const v: Vals = {};
  for (const [k, x] of Object.entries(raw.v).slice(0, 4)) if (/^[a-z]\w{0,15}$/i.test(k)) v[k] = finite(x) ? x : cleanText(x, depth + 1);
  return { t: raw.t, v };
}

export function cleanHit(raw: unknown): PlayerHit | null {
  if (!objectRecord(raw) || !finite(raw.dmg)) return null;
  const num = (v: unknown, lim: number): number => (finite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
  const e = raw.effect, f = raw.fire;
  return {
    dmg: Math.max(0, Math.min(100, raw.dmg)), cause: cleanText(raw.cause),
    kx: num(raw.kx, 100), kz: num(raw.kz, 100), kb: num(raw.kb, 40),
    ...(raw.up !== undefined ? { up: num(raw.up, 20) } : {}),
    ...(objectRecord(e) && str(e.name, 24) ? { effect: { name: e.name, secs: Math.max(0, num(e.secs, 120)), amp: Math.max(0, num(e.amp, 4)) } } : {}),
    ...(objectRecord(f) ? { fire: { secs: Math.max(0, num(f.secs, 20)), who: cleanText(f.who) } } : {}),
    ...(str(raw.src, 24) ? { src: raw.src } : {}),
  };
}

export function cleanFx(raw: unknown): NetFx | null {
  if (!objectRecord(raw) || !finite(raw.x) || !finite(raw.y) || !finite(raw.z)) return null;
  const at = { x: raw.x, y: raw.y, z: raw.z };
  if (raw.k === 'bolt') return { k: 'bolt', ...at };
  if (raw.k === 'able' && typeof raw.a === 'string' && /^[a-z]{2,12}$/.test(raw.a) && Array.isArray(raw.v) && raw.v.length <= 60 && raw.v.every(finite)) return { k: 'able', a: raw.a, ...at, v: raw.v as number[] };
  if (raw.k === 'boom' && finite(raw.power)) return { k: 'boom', ...at, power: Math.max(0, Math.min(16, raw.power)), cause: str(raw.cause, 80) ? raw.cause : '' };
  return null;
}
