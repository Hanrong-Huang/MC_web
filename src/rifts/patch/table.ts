// The clock on the table: it lies on its back with the glass off. From its foot
// you go over three great wheels to the face, seen from above. Worker-safe.

import type { RiftMap } from '../build';
import { CT } from '../clock/ids';
import { PB } from './ids';

/** middle of the face, and the height you walk at */
export const CX = 400.5, CZ = 400.5, TY = 60;
/** the face: how far one may go, and the inside of its rim */
export const FACE = 17;
/** The wheels on the way: middle, size, which way they turn; and three let into the face. */
export interface Wheel { x: number; z: number; r: number; d: 1 | -1; open: boolean }
export const WHEELS: Wheel[] = [
  { x: CX - 4, z: CZ + 51, r: 8, d: 1, open: true }, { x: CX + 5, z: CZ + 38.5, r: 8, d: -1, open: true }, { x: CX - 4, z: CZ + 26, r: 8, d: 1, open: true },
  ...[0, 1, 2].map((i): Wheel => { const a = i * 2.0944 + 0.52; return { x: CX + Math.cos(a) * 8.6, z: CZ + Math.sin(a) * 8.6, r: 4.6, d: i % 2 ? -1 : 1, open: false }; }),
];
/** Pairs of teeth standing on the face, a lane one block wide between them: middle, and whether the lane runs along x. */
export const TEETH: [number, number, boolean][] = [];
for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26, r = i % 2 ? 14 : 13; TEETH.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), Math.abs(Math.cos(a)) > 0.7]); }

export function table(m: RiftMap): void {
  const X = Math.floor(CX), Z = Math.floor(CZ);
  for (let x = -40; x <= 40; x++) for (let z = -36; z <= 84; z++) {
    const r = Math.hypot(x, z), put = (y: number, id: number): void => m.put(X + x, TY + y, Z + z, id);
    if (r < 23.5) { // the face
      const a = (Math.atan2(x, -z) / (Math.PI / 6) + 12) % 12, off = Math.abs(a - Math.round(a)) * Math.PI / 6 * r, big = Math.round(a) % 3 === 0;
      put(-2, CT.DIAL_DARK);
      put(-1, r > 21.6 ? CT.CASE : r > 18.6 ? CT.BRASS : r > 17.8 ? CT.BRASS_OLD : r > 14.4 && r < 17 && off < (big ? 1.1 : 0.55) ? CT.DIAL_DARK : r < 2.2 ? CT.BRASS : Math.abs(r - 5.4) < 0.55 ? CT.BRASS_OLD : CT.DIAL);
      if (r > 18.2 && r < 21 && !(Math.abs(x + 4) < 3 && z > 0) && !(Math.abs(x) < 2.5 && z < 0)) { put(0, CT.BRASS); if (r > 19) put(1, CT.BRASS_OLD); }
      continue;
    }
    // the case below it: a trough with the wheels in it, walls on both sides
    const in_ = Math.abs(x) <= 14 && z > 0 && z < 72;
    if (Math.abs(x) <= 16 && z > 0 && z <= 58) put(-10, CT.DIAL_DARK);
    if (in_ && z <= 58) { if (z % 5 === 0 && (x + 40) % 4 === 0) put(-9, CT.BRASS); put(-10, CT.DIAL_DARK); continue; }
    if (in_) { put(-1, z === 59 || Math.abs(x) === 14 ? CT.BRASS_OLD : CT.CASE); put(-2, CT.CASE); continue; }
    if (Math.abs(x) <= 16 && z > 0 && z < 74) { put(-1, CT.CASE); put(-2, CT.CASE); put(0, CT.CASE); put(1, z % 6 === 0 ? CT.LAMP : CT.CASE); continue; }
    // the table, and what lies about on it
    put(-2, PB.TABLE); put(-3, PB.TABLE);
  }
  // teeth
  for (const [x, z, along] of TEETH) for (const s of [-1, 1]) for (let q = -1; q <= 1; q++) m.put(X + x + (along ? q : s), TY, Z + z + (along ? s : q), CT.BRASS);
  // building blocks, pencils, a rubber: as they were left
  const box = (x: number, z: number, w: number, d: number, h: number, id: number): void => m.box(X + x, TY - 1, Z + z, X + x + w - 1, TY - 2 + h, Z + z + d - 1, id);
  box(27, -14, 6, 6, 6, PB.RED); box(28, -7, 5, 5, 5, PB.YELLOW); box(-34, 10, 6, 6, 6, PB.BLUE); box(-33, 11, 4, 4, 10, PB.GREEN); box(-32, -20, 5, 5, 5, PB.PLUM);
  box(20, 22, 3, 40, 2, PB.PENCIL); box(-22, 40, 3, 34, 2, PB.PENCIL); box(-26, 24, 5, 9, 4, PB.RUBBER); box(24, 66, 12, 9, 2, PB.PAPER); box(-36, -8, 9, 12, 1, PB.PAPER);
  // a shelf off the second wheel, for whoever looks round
  box(13, 36, 3, 4, 2, CT.BRASS_OLD); m.box(X + 14, TY, Z + 36, X + 16, TY + 1, Z + 39, 0); m.box(X + 13, TY - 1, Z + 36, X + 16, TY - 1, Z + 39, CT.BRASS);
  m.mark('treasure:3', X + 15.5, TY, Z + 38);
  m.mark('camp:table', CX, TY, CZ + 65, 0);
  m.mark('exit:2', CX, TY, CZ - 20.5);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = 11 + (i % 2) * 4.4; m.mark('foe:table', CX + Math.cos(a) * r, TY, CZ + Math.sin(a) * r); }
}
