// A chunk's 16-high sections and how each one connects its six faces: can you
// get from one face to another through cells that aren't opaque? The culler
// walks these to tell which sections could be seen from the camera at all
// (closed-off caves, the rock under your feet and the far side of a hill can't).

import { CX, CZ, CY } from './Chunk';
import { OPAQUE_LUT } from './Blocks';

export const SECTIONS = CY / 16;
/** face order as in the mesher: +x -x +y -y +z -z */
export const ALL_FACES = 63;

const SEEN = new Uint8Array(4096);
const STACK = new Uint16Array(4096);

/** Per section six bytes, one per face: the faces reachable from it (as bits). */
export function sectionGraph(data: Uint16Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(SECTIONS * 6);
  for (let s = 0; s < SECTIONS; s++) {
    const base = s << 12;
    let solid = 0;
    for (let i = 0; i < 4096; i++) { const o = OPAQUE_LUT[data[base | i]]; SEEN[i] = o; solid += o; }
    if (solid === 0) { out.fill(ALL_FACES, s * 6, s * 6 + 6); continue; }
    if (solid === 4096) continue;
    for (let i = 0; i < 4096; i++) {
      const x0 = i & 15, z0 = (i >> 4) & 15, y0 = i >> 8;
      // every opening that joins two faces shows on a face
      if (SEEN[i] || (x0 > 0 && x0 < CX - 1 && z0 > 0 && z0 < CZ - 1 && y0 > 0 && y0 < 15)) continue;
      let faces = 0, n = 0;
      SEEN[i] = 1; STACK[n++] = i;
      while (n > 0) {
        const c = STACK[--n], x = c & 15, z = (c >> 4) & 15, y = c >> 8;
        if (x === 15) faces |= 1; else if (!SEEN[c + 1]) { SEEN[c + 1] = 1; STACK[n++] = c + 1; }
        if (x === 0) faces |= 2; else if (!SEEN[c - 1]) { SEEN[c - 1] = 1; STACK[n++] = c - 1; }
        if (y === 15) faces |= 4; else if (!SEEN[c + 256]) { SEEN[c + 256] = 1; STACK[n++] = c + 256; }
        if (y === 0) faces |= 8; else if (!SEEN[c - 256]) { SEEN[c - 256] = 1; STACK[n++] = c - 256; }
        if (z === 15) faces |= 16; else if (!SEEN[c + 16]) { SEEN[c + 16] = 1; STACK[n++] = c + 16; }
        if (z === 0) faces |= 32; else if (!SEEN[c - 16]) { SEEN[c - 16] = 1; STACK[n++] = c - 16; }
      }
      for (let f = 0; f < 6; f++) if (faces & (1 << f)) out[s * 6 + f] |= faces;
    }
  }
  return out;
}
