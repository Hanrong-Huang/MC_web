// The giant's room as shapes: large painted boxes, drums, rods and balls (drawn
// by set.ts), and the unseen blocks that make them solid. Runs in the workers
// too, so there is nothing of the page or of three in here.
//
// One block is about four centimetres. x runs east, z south, FLOOR is where
// the soles are on the bare boards.

import type { RiftMap } from '../build';
import { G } from './blocks';

export const FLOOR = 40;

/** surfaces (layers of the painted texture, paint.ts) */
export const T = { PLAIN: 0, BOARDS: 1, GRAIN: 2, WEAVE: 3, KNIT: 4, CLOTH: 5, CARD: 6, PAPER: 7, TIN: 8, WICKER: 9, PAGES: 10, WALL: 11 } as const;
/** what is printed or woven on them (more layers) */
export const M = { NONE: -1, RUG: 12, QUILT: 13, STARS: 14, SIGNS: 15, SPINE: 16, PRINT: 17 } as const;
/** blocks from one end of a layer to the other */
export const SPAN: Record<number, number> = { [T.PLAIN]: 16, [T.BOARDS]: 16, [T.GRAIN]: 20, [T.WEAVE]: 8, [T.KNIT]: 10, [T.CLOTH]: 8, [T.CARD]: 14, [T.PAPER]: 12, [T.TIN]: 12, [T.WICKER]: 10, [T.PAGES]: 8, [T.WALL]: 16, [M.RUG]: 64, [M.QUILT]: 64, [M.STARS]: 32 };

export interface Look {
  /** tint (0xrrggbb) */
  c: number;
  /** a print over it, and which of its signs (SIGNS, SPINE, PRINT: laid over the whole face) */
  print?: number; sign?: number;
  /** light of its own, 0..1 */
  glow?: number;
  /** grain runs up and down (else along the longer side) */
  up?: boolean;
  /** not solid: only to be seen */
  air?: boolean;
  /** seen turned by this much about its middle (radians): about the upright, and tipped over along x and z */
  yaw?: number; rx?: number; rz?: number;
  /** faces left out, as a string of n s e w t b */
  skip?: string;
  /** what the feet hear (default by surface) */
  id?: number;
}
export interface Shape { form: 'box' | 'drum' | 'rodx' | 'rodz' | 'ball'; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; o: Look; /** sides of a drum or rod */ n: number; /** width at the top against the bottom */ taper: number }

/** Something that falls over when somebody of full size pushes it (or drives into it). */
export interface Tower { id: string; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; /** the ways it can fall */ ways: ('n' | 's' | 'e' | 'w')[]; look: Shape[] }
/** A button that wants weight on it. */
export interface Pad { id: string; x0: number; y: number; z0: number; x1: number; z1: number; c: number; /** only a fall from high up is heavy enough */ hard?: boolean }
/** Something shut that slides away. */
export interface Shutter { id: string; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; to: [number, number, number]; look: Shape[] }
/** Moving air: carries what weighs nothing. */
export interface Wind { id: string; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; v: [number, number, number] }

const FEET: Record<number, number> = { [T.WEAVE]: G.CLOTH, [T.KNIT]: G.CLOTH, [T.CLOTH]: G.CLOTH, [T.CARD]: G.PAPER, [T.PAPER]: G.PAPER, [T.PAGES]: G.PAPER, [T.TIN]: G.TIN };

/** A steady number 0..1 for a place. */
export const rnd = (x: number, y = 0, z = 0): number => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

export class Room {
  readonly shapes: Shape[] = [];
  readonly towers: Tower[] = [];
  readonly pads: Pad[] = [];
  readonly shutters: Shutter[] = [];
  readonly winds: Wind[] = [];
  constructor(readonly m: RiftMap) {}

  /** Unseen blocks from (x0, y0, z0) up to, not with, (x1, y1, z1). */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number = G.WOOD): this {
    const a = Math.round;
    if (a(x1) > a(x0) && a(y1) > a(y0) && a(z1) > a(z0)) this.m.box(a(x0), a(y0), a(z0), a(x1) - 1, a(y1) - 1, a(z1) - 1, id);
    return this;
  }
  /** Take them away again: a hole. */
  hole(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this { return this.fill(x0, y0, z0, x1, y1, z1, 0); }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, o: Look): this {
    this.shapes.push({ form: 'box', x0, y0, z0, x1, y1, z1, t, o, n: 4, taper: 1 });
    return o.air ? this : this.fill(x0, y0, z0, x1, y1, z1, o.id ?? FEET[t] ?? G.WOOD);
  }
  /** Something round standing up. */
  drum(x: number, z: number, r: number, y0: number, y1: number, t: number, o: Look, n = 12, taper = 1): this {
    this.shapes.push({ form: 'drum', x0: x - r, y0, z0: z - r, x1: x + r, y1, z1: z + r, t, o, n, taper });
    if (!o.air) for (let j = Math.floor(z - r); j < z + r; j++) for (let i = Math.floor(x - r); i < x + r; i++) if (Math.hypot(i + 0.5 - x, j + 0.5 - z) < r) this.fill(i, y0, j, i + 1, y1, j + 1, o.id ?? FEET[t] ?? G.WOOD);
    return this;
  }
  /** Something long and round lying down along x or z (pencils). */
  rod(along: 'x' | 'z', x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number, o: Look, n = 6): this {
    this.shapes.push({ form: along === 'x' ? 'rodx' : 'rodz', x0, y0, z0, x1, y1, z1, t, o, n, taper: 1 });
    return o.air ? this : this.fill(x0, y0, z0, x1, y1, z1, o.id ?? FEET[t] ?? G.WOOD);
  }
  ball(x: number, y: number, z: number, r: number, t: number, o: Look): this {
    this.shapes.push({ form: 'ball', x0: x - r, y0: y - r, z0: z - r, x1: x + r, y1: y + r, z1: z + r, t, o, n: 10, taper: 1 });
    if (!o.air) for (let k = Math.floor(y - r); k < y + r; k++) for (let j = Math.floor(z - r); j < z + r; j++) for (let i = Math.floor(x - r); i < x + r; i++) if (Math.hypot(i + 0.5 - x, k + 0.5 - y, j + 0.5 - z) < r) this.fill(i, k, j, i + 1, k + 1, j + 1, G.WOOD);
    return this;
  }

  /** What `draw` adds, kept apart (its shapes round their own middle at `at`). */
  private apart(at: [number, number, number], draw: () => void): Shape[] {
    const n = this.shapes.length;
    draw();
    const l = this.shapes.splice(n);
    for (const s of l) { s.x0 -= at[0]; s.x1 -= at[0]; s.y0 -= at[1]; s.y1 -= at[1]; s.z0 -= at[2]; s.z1 -= at[2]; }
    return l;
  }
  tower(id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ways: Tower['ways'], draw: () => void): this {
    this.fill(x0, y0, z0, x1, y1, z1, G.WOOD);
    this.towers.push({ id, x0, y0, z0, x1, y1, z1, ways, look: this.apart([(x0 + x1) / 2, y0, (z0 + z1) / 2], draw) });
    return this;
  }
  shutter(id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, to: [number, number, number], draw: () => void): this {
    this.fill(x0, y0, z0, x1, y1, z1, G.TIN);
    this.shutters.push({ id, x0, y0, z0, x1, y1, z1, to, look: this.apart([x0, y0, z0], draw) });
    return this;
  }
  pad(id: string, x0: number, y: number, z0: number, x1: number, z1: number, c = 0xc8432f, hard = false): this { this.pads.push({ id, x0, y, z0, x1, z1, c, hard }); return this; }
  wind(id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, v: [number, number, number]): this { this.winds.push({ id, x0, y0, z0, x1, y1, z1, v }); return this; }

  /** One of the child's building blocks, with a sign on its sides. */
  brick(x: number, y: number, z: number, s: number, c: number, sign = -1, h = s, o: Partial<Look> = {}): this {
    return this.box(x, y, z, x + s, y + h, z + s, T.PLAIN, { c, print: sign >= 0 ? M.SIGNS : undefined, sign, ...o });
  }
  /** A book standing up, its back to `side`. */
  book(x0: number, y0: number, z0: number, x1: number, h: number, z1: number, c: number, sign: number, o: Partial<Look> = {}): this {
    // boards all round, pages between them
    this.fill(x0, y0, z0, x1, y0 + h, z1, G.PAPER);
    const e = Math.min(0.35, (x1 - x0) * 0.16);
    this.box(x0, y0, z0, x0 + e, y0 + h, z1, T.CLOTH, { c, air: true, ...o }).box(x1 - e, y0, z0, x1, y0 + h, z1, T.CLOTH, { c, air: true, ...o });
    this.box(x0, y0, z1 - e, x1, y0 + h, z1, T.CLOTH, { c, air: true, print: M.SPINE, sign, skip: 'n', ...o });
    return this.box(x0 + e, y0, z0 + e * 0.6, x1 - e, y0 + h - 0.35, z1 - e, T.PAGES, { c: 0xe9dcc0, air: true, up: true, skip: 'ewsb' });
  }
  /** A book lying down, its back to the south. */
  flat(x0: number, y0: number, z0: number, x1: number, h: number, z1: number, c: number, sign: number): this {
    this.fill(x0, y0, z0, x1, y0 + h, z1, G.PAPER);
    const e = Math.min(0.3, h * 0.2);
    this.box(x0, y0, z0, x1, y0 + e, z1, T.CLOTH, { c, air: true }).box(x0, y0 + h - e, z0, x1, y0 + h, z1, T.CLOTH, { c, air: true, print: M.PRINT, sign });
    this.box(x0, y0, z1 - e, x1, y0 + h, z1, T.CLOTH, { c, air: true, skip: 'n' });
    return this.box(x0 + 0.3, y0 + e, z0 + 0.3, x1 - 0.3, y0 + h - e, z1 - e, T.PAGES, { c: 0xe9dcc0, air: true, skip: 'tbs' });
  }
}

const rooms = new WeakMap<RiftMap, Room>();
export const roomOf = (m: RiftMap): Room => rooms.get(m)!;
let last: Room | null = null;
export function newRoom(m: RiftMap): Room { const r = last = new Room(m); rooms.set(m, r); return r; }

/** what lies down for good once the room is the player's own, and which way */
export const LAID: [string, 'n' | 'e'][] = [['grille', 'e'], ['lane', 'n'], ['bridge', 'e']];
/** The room after the clear: its gates open, and what barred the way lying down (build.ts, HOMES). */
export function homeGiant(m: RiftMap): void {
  const r = last!, box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number): void => m.box(x0, y0, z0, x1 - 1, y1 - 1, z1 - 1, id);
  rooms.set(m, r);
  for (const s of r.shutters) box(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, 0);
  for (const [id, way] of LAID) {
    const t = r.towers.find((q) => q.id === id)!, h = t.y1 - t.y0;
    box(t.x0, t.y0, t.z0, t.x1, t.y1, t.z1, 0);
    if (way === 'e') box(t.x1, t.y0, t.z0, t.x1 + h, t.y0 + t.x1 - t.x0, t.z1, G.WOOD); else box(t.x0, t.y0, t.z0 - h, t.x1, t.y0 + t.z1 - t.z0, t.z0, G.WOOD);
  }
}
