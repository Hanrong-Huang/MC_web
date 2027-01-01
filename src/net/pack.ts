// Compact forms of the messages that travel many times a second: a player's
// pose as a short list of whole numbers, and entity moves as one flat list.
// Shared by the client and the server.

import { DIMS, type CellState, type Dim, type EntState, type Pose } from './protocol';

const TURN = Math.PI * 2;
/** positions travel in 1/64 blocks, angles in 1/256 turns */
export const POS = 64;
export const q = (v: number): number => Math.round(v * POS);
export const qa = (a: number): number => ((Math.round(a / TURN * 256) % 256) + 256) % 256;
export const unqa = (n: number): number => (n > 128 ? n - 256 : n) / 256 * TURN;

const F = { sneak: 1, dead: 2, riding: 4, sleeping: 8, creative: 16, rift: 32, over: 64, unseen: 128 } as const;

/** [x, y, z, yaw, pitch, flags, held, swing, dimension, view], then, where there is more to say, the size in hundredths and what they wear */
export function packPose(p: Pose): number[] {
  const f = (p.sneak ? F.sneak : 0) | (p.dead ? F.dead : 0) | (p.riding ? F.riding : 0) | (p.sleeping ? F.sleeping : 0) |
    (p.mode === 'creative' ? F.creative : 0) | (p.rift ? F.rift : 0) | (p.over ? F.over : 0) | (p.unseen ? F.unseen : 0);
  return [q(p.x), q(p.y), q(p.z), qa(p.yaw), Math.round(p.pitch * 100), f, p.held, p.swing, DIMS.indexOf(p.dim), p.view ?? 8, ...(p.worn || (p.size !== undefined && p.size !== 1) ? [Math.round((p.size ?? 1) * 100)] : []), ...(p.worn ? [p.worn] : [])];
}

/** The pose a packed one stands for, or null when it isn't one. */
export function unpackPose(a: unknown): Pose | null {
  if (!Array.isArray(a) || a.length < 10) return null;
  for (let i = 0; i < 10; i++) if (!Number.isInteger(a[i])) return null;
  const [x, y, z, yaw, pitch, f, held, swing, d, view] = a as number[];
  const size: unknown = a[10], worn: unknown = a[11];
  const dim = DIMS[d] as Dim | undefined;
  if (!dim) return null;
  return {
    x: x / POS, y: y / POS, z: z / POS, yaw: unqa(yaw), pitch: pitch / 100, dim, view,
    sneak: !!(f & F.sneak), dead: !!(f & F.dead), riding: !!(f & F.riding), sleeping: !!(f & F.sleeping),
    mode: f & F.creative ? 'creative' : 'survival', held, swing, ...(f & F.rift ? { rift: true } : {}), ...(f & F.over ? { over: true } : {}), ...(f & F.unseen ? { unseen: true } : {}),
    ...(Number.isInteger(worn) ? { worn: (worn as number) & 31 } : {}),
    ...(Number.isInteger(size) ? { size: Math.min(3, Math.max(0.1, (size as number) / 100)) } : {}),
  };
}

/** One move is five entries: network id, x, y, z, yaw. */
export function pushMove(out: (string | number)[], n: string, x: number, y: number, z: number, yw: number): void {
  out.push(n, q(x), q(y), q(z), qa(yw));
}
export function eachMove(m: unknown, fn: (n: string, x: number, y: number, z: number, yw: number) => void): void {
  if (!Array.isArray(m)) return;
  for (let i = 0; i + 4 < m.length; i += 5) {
    const n: unknown = m[i], x: unknown = m[i + 1], y: unknown = m[i + 2], z: unknown = m[i + 3], yw: unknown = m[i + 4];
    if (typeof n !== 'string' || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !Number.isInteger(yw)) continue;
    fn(n, x as number / POS, y as number / POS, z as number / POS, unqa(yw as number));
  }
}

/** Water creatures drift in schools: many of them, slow, and hard to see from afar. */
const SHOAL = new Set(['cod', 'salmon', 'tropical_fish', 'squid', 'glow_squid', 'jellyfish']);
export const isShoal = (kind: string): boolean => SHOAL.has(kind);

/** How far (blocks) a player hears about an entity of this kind. */
export function interestRadius(kind: string): number {
  if (SHOAL.has(kind)) return 48;
  if (kind === 'drop') return 56;
  if (kind === 'arrow' || kind === 'tnt' || kind === 'minecart' || kind === 'boat') return 144;
  return 96;
}
/** Extra distance before one already shown is dropped again. */
export const INTEREST_SLACK = 16;

/** Shortest gap (ms) between two updates of one entity for a player this far away. */
export function updateGap(kind: string, dist: number): number {
  if (kind === 'arrow') return 0;
  const base = dist < 24 ? 100 : dist < 48 ? 200 : dist < 80 ? 350 : 500;
  return SHOAL.has(kind) ? Math.max(300, base * 1.5) : base;
}

export const isVehicle = (kind: string): boolean => kind === 'minecart' || kind === 'boat';

/** Small checksum of a cell's state (0 = no state). */
export function cellHash(c: CellState | undefined): number {
  if (!c) return 0;
  const s = JSON.stringify(c);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) || 1;
}

/** An entity's position fields merged into its last known state. */
export function moved(s: EntState, x: number, y: number, z: number, yw: number): EntState {
  s.x = x; s.y = y; s.z = z; s.yw = yw;
  return s;
}
