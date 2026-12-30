// Keeping worlds safe beyond the save itself: asking the browser not to clear
// them when space runs low, and a reminder to export now and then.

import type { WorldMeta } from '../ui/HUD';

const KEY = 'voxelcraft-export';
const REMIND_AFTER = 4 * 3600;        // seconds played since the last export
const SNOOZE = 3 * 86_400_000;        // "Later": not before three more days
export type Kept = 'safe' | 'unasked' | 'unknown';

/** Has the browser promised to keep the worlds? */
export async function keptState(): Promise<Kept> {
  try {
    const s = navigator.storage;
    if (!s?.persisted) return 'unknown';
    return (await s.persisted()) ? 'safe' : 'unasked';
  } catch { return 'unknown'; }
}

/** Ask it to. Chrome, Edge and Safari decide by themselves; Firefox shows the
 *  player a question, so there it is only asked at the menu (`atMenu`). */
export async function askToKeep(atMenu: boolean): Promise<Kept> {
  const now = await keptState();
  if (now !== 'unasked' || (!atMenu && /firefox/i.test(navigator.userAgent))) return now;
  try { return (await navigator.storage.persist()) ? 'safe' : 'unasked'; } catch { return now; }
}

/** Bytes the game has stored here, and how many it may use. */
export async function spaceUsed(): Promise<{ used: number; of: number } | null> {
  try {
    const e = await navigator.storage.estimate();
    return e.usage !== undefined && e.quota ? { used: e.usage, of: e.quota } : null;
  } catch { return null; }
}

// --- the export reminder ------------------------------------------------------------

interface Ledger { played: Record<string, number>; at?: number; later?: number }
function read(): Ledger {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Ledger>;
    return { played: l.played && typeof l.played === 'object' ? l.played : {}, ...(l.at ? { at: l.at } : {}), ...(l.later ? { later: l.later } : {}) };
  } catch { return { played: {} }; }
}
function write(l: Ledger): void { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* storage blocked */ } }

type Metas = Record<string, WorldMeta>;

/** These worlds were just exported. */
export function noteExport(slots: string[], metas: Metas, now = Date.now()): void {
  const l = read();
  for (const s of slots) l.played[s] = metas[s]?.playSec ?? 0;
  l.at = now;
  delete l.later;
  write(l);
}

export function lastExport(): number | null { return read().at ?? null; }

/** Seconds played in the worlds here since each was last exported. */
export function playedSinceExport(slots: string[], metas: Metas): number {
  const l = read();
  // a world deleted and made again under the same name has played less than noted
  return slots.reduce((sum, s) => { const p = metas[s]?.playSec ?? 0, was = l.played[s] ?? 0; return sum + (p >= was ? p - was : p); }, 0);
}

/** Hours played without a copy when it is time to say so, else 0. */
export function reminderDue(slots: string[], metas: Metas, now = Date.now()): number {
  if (now < (read().later ?? 0)) return 0;
  const sec = playedSinceExport(slots, metas);
  return sec >= REMIND_AFTER ? Math.floor(sec / 3600) : 0;
}

export function remindLater(now = Date.now()): void { write({ ...read(), later: now + SNOOZE }); }
