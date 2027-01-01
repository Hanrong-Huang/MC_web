// Every picture of the book, drawn once when it is first wanted and kept.

import type { Atlas } from '../engine/Textures';
import { RIFT_IDS, type RiftId } from '../rifts/ids';
import type { Stage } from './Notebook';
import { fetchModels, haveModels, portrait } from './creatures';
import { toned } from './render';
import { scene } from './scenes';
import { DRAWINGS, PIECE_H, PIECE_W } from './art/pieces';
import { ROOM, ROOM_H, ROOM_W } from './art/room';
import { paint } from './art/paint';
import { PIECES, type Chapter } from './data';
import { COLS, ROWS, pieceOf } from './story';

export const FACE = 64, VIEW_W = 112, VIEW_H = 72;
const kept = new Map<string, HTMLCanvasElement>();
const keep = (k: string, make: () => HTMLCanvasElement | null): HTMLCanvasElement | null => {
  let c = kept.get(k) ?? null;
  if (!c && (c = make())) kept.set(k, c);
  return c;
};
const riftOf = (id: string): RiftId | null => { const r = id.split(':')[0] as RiftId; return id.includes(':') && RIFT_IDS.includes(r) ? r : null; };

/** Is what this picture is made from here? If not it is sent for. */
export function ready(id: string, then: () => void): boolean {
  const r = riftOf(id);
  if (!r || haveModels(r) || id === 'ink:dragon') return true;
  void fetchModels(r).then(then, () => { /* offline: the cell stays empty */ });
  return false;
}
/** A creature as it is known: a shadow, a sketch, or in its colours. */
export function creature(id: string, stage: Stage, coat?: number): HTMLCanvasElement | null {
  const full = (): HTMLCanvasElement | null => keep(`c${id}/${coat ?? ''}`, () => portrait(id, FACE, coat));
  if (stage === 3) return full();
  return keep(`c${id}/${coat ?? ''}/${stage === 2 ? 'sketch' : 'shadow'}`, () => { const f = full(); return f && toned(f, stage === 2 ? 'sketch' : 'shadow'); });
}
export function place(id: string, found: boolean, atlas: Atlas): HTMLCanvasElement | null {
  const full = (): HTMLCanvasElement | null => keep(`l${id}`, () => scene(id, atlas, VIEW_W, VIEW_H));
  return found ? full() : keep(`l${id}/shadow`, () => { const f = full(); return f && toned(f, 'shadow'); });
}
export function drawing(piece: string): HTMLCanvasElement | null {
  const [c, n] = piece.split(':');
  return keep(`s${piece}`, () => paint(DRAWINGS[c as Chapter][Number(n) - 1], PIECE_W, PIECE_H));
}

const TW = ROOM_W / COLS, TH = ROOM_H / ROWS;
/** The large picture as far as it is known; the rest is empty paper. */
export function room(has: (piece: string) => boolean, into: HTMLCanvasElement): void {
  const full = keep('room', () => paint(ROOM, ROOM_W, ROOM_H))!, c = into.getContext('2d')!;
  into.width = ROOM_W; into.height = ROOM_H;
  c.drawImage(full, 0, 0);
  for (const id of PIECES) {
    if (has(id)) continue;
    const [x, y] = pieceOf(id).at;
    c.fillStyle = (x + y) & 1 ? '#d8cba9' : '#dfd3b4';
    c.fillRect(x * TW, y * TH, TW, TH);
    c.fillStyle = '#c4b591';
    for (let i = 0; i < 26; i++) c.fillRect(x * TW + (i * 37 + y * 11) % TW, y * TH + (i * 23 + x * 7) % TH, 1, 1);
    c.fillRect(x * TW, y * TH, TW, 1); c.fillRect(x * TW, y * TH, 1, TH);
  }
}
