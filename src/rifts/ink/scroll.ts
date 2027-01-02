// The painted scroll, laid out flat. It is read as a scroll is, from right to
// left: `u` counts blocks from its right end, y is height, and everything is
// three blocks deep. Nothing here may touch the page: the workers build the land
// from it, and the level reads the same sheet for its drawings and fights.
//
//   land    is there from the start (ink wash; colour is only for the eye)
//   piece   is a line drawing: nothing at all until ink reaches it
//   thick   is a piece the other way round: solid ink, until it is drawn out
//   group   creatures that come when you get as far as `u`
//   grow    what is only painted: bamboo, pines, reeds, hills (strokes.ts)

import { mulberry32 } from '../../engine/Noise';
import { G } from '../giant/blocks';
import { K } from './ids';

/** block x of the cell u = 0 */
export const X0 = 1339;
export const LEN = 1292;
/** the rows of blocks the picture is made of, and the line you walk along */
export const BACK = 7, FRONT = 9, WALK = 8.5;
/** lowest and highest row of the sheet */
export const LOW = 36, TALL = 124;
export const bx = (u: number): number => X0 - u;
/** the middle of a cell, in the world, and back */
export const wx = (u: number): number => X0 + 0.5 - u;
export const uOf = (x: number): number => X0 + 0.5 - x;

export type PieceKind = 'solid' | 'vine' | 'flow' | 'paper' | 'lamp' | 'raft' | 'spring' | 'peach' | 'cloud' | 'ink';
export interface Piece {
  id: number; kind: PieceKind; name: string;
  u0: number; u1: number; y0: number; y1: number;
  /** cells: u, y, block */
  cells: number[];
  /** seconds until it is a line again */
  fade: number;
  /** raft: where it goes; spring: how high it throws */
  to: number;
  /** raft: blocks a second */
  speed: number;
  /** paper that only burns when this group is beaten */
  lock: string;
  /** the camp it belongs behind (set by the sheet) */
  part: number;
}
export type FoeId = 'man' | 'lancer' | 'imp' | 'crane' | 'carp' | 'seal' | 'faint' | 'brolly';
export interface Group { id: string; u: number; u0: number; u1: number; part: number; y: number; waves: [FoeId, number, number, number?][][] }
export type GrowKind = 'bamboo' | 'pine' | 'reed' | 'rock' | 'lotus' | 'plum' | 'pavilion' | 'fall' | 'post' | 'grass' | 'curl' | 'arch' | 'boat' | 'willow' | 'arrow';
export interface Grow { kind: GrowKind; u: number; y: number; z: number; s: number; n: number }

/** what stands by the water: a wall with a round gate (and a window), a stone with holes */
export interface Yard { kind: 'wall' | 'rock' | 'gate'; u: number; y: number; z: number; w: number; h: number; moon: number; pane: number }

export class Sheet {
  readonly land = new Uint16Array(LEN * TALL);
  /** how thin the ink has become there: ground runs out into bare paper */
  readonly thin = new Uint8Array(LEN * TALL);
  readonly pieces: Piece[] = [];
  readonly groups: Group[] = [];
  readonly grows: Grow[] = [];
  readonly marks: [string, number, number][] = [];
  /** water, places where carp jump, shelters... */
  readonly spots: Record<string, number[][]> = {};
  readonly yard: Yard[] = [];
  part = 0;
  /** 0, or the painting's back: read from left to right, so what is laid out as u lies at `flip` - u */
  constructor(readonly flip = 0) {}
  /** cell of the sheet for a place along the way (counted from the section's beginning) */
  c(u: number): number { return this.flip ? this.flip - u - this.o : u + this.o; }
  /** where the section being laid out begins: everything below counts from here */
  private o = 0;
  private h = 48;
  private rnd = mulberry32(4711);
  next(du: number, dy: number): void { this.o += du; this.h += dy; }
  get end(): number { return this.o; }
  /** (these two count from the corner of the sheet) */
  at(u: number, y: number): number { return u < 0 || u >= LEN || y < LOW || y >= LOW + TALL ? 0 : this.land[u + (y - LOW) * LEN]; }
  private put(u: number, y: number, id: number): void { u = this.c(u); y += this.h; if (u >= 0 && u < LEN && y >= LOW && y < LOW + TALL) this.land[u + (y - LOW) * LEN] = id; }
  box(u0: number, u1: number, y0: number, y1: number, id: number): void { for (let y = y0; y <= y1; y++) for (let u = u0; u <= u1; u++) this.put(u, y, id); }

  /** Ground from u0 to u1 with its surface at y; `deep` blocks of it, ragged below. */
  ground(u0: number, u1: number, y: number, deep = 9, top: number = K.EARTH): void {
    for (let u = u0; u <= u1; u++) {
      const e = Math.min(u - u0, u1 - u) + 1, d = Math.min(deep, 2 + e * 1.7) + this.rnd() * 1.6 - 0.8;
      for (let k = 0; k < d; k++) { const v = this.at(this.c(u), y - 1 - k + this.h); this.put(u, y - 1 - k, k === 0 ? top : K.ROCK); if (!v && k > 0) this.thin[this.c(u) + (y - 1 - k + this.h - LOW) * LEN] = Math.min(255, 255 * k / Math.min(d, 8)); }
    }
  }
  /** A block of rock; `top` is what lies on it. */
  rock(u0: number, u1: number, y0: number, y1: number, top: number = K.ROCK): void { this.box(u0, u1, y0, y1, K.ROCK); if (top !== K.ROCK) this.box(u0, u1, y1, y1, top);
    // one that stands in the water or the mist has no foot either
    if (y0 <= -5) for (let k = 0; k < 6; k++) for (let u = u0; u <= u1; u++) { const y = y0 + k + this.h - LOW; if (y >= 0) this.thin[this.c(u) + y * LEN] = 255 - k * 42; }
  }

  private add(kind: PieceKind, u0: number, u1: number, y0: number, y1: number, o: Partial<Piece> & { block?: number } = {}): Piece {
    const cells: number[] = [], dy = this.h, a = this.c(u0), b = this.c(u1);
    if (o.cells) for (let i = 0; i < o.cells.length; i += 3) cells.push(this.c(o.cells[i]), o.cells[i + 1] + dy, o.cells[i + 2]);
    else if (o.block) for (let y = y0; y <= y1; y++) for (let u = u0; u <= u1; u++) cells.push(this.c(u), y + dy, o.block);
    const p: Piece = { id: this.pieces.length, kind, name: o.name ?? '', u0: Math.min(a, b), u1: Math.max(a, b), y0: y0 + dy, y1: y1 + dy, cells, fade: o.fade ?? 0, to: o.to ?? 0, speed: o.speed ?? 0, lock: o.lock ?? '', part: this.part };
    this.pieces.push(p);
    return p;
  }
  /** Something to stand on: `y` is where the soles go. Leave three blocks under it to walk through. */
  step(u0: number, u1: number, y: number, block: number = K.PLANK, o: Partial<Piece> = {}): Piece { return this.add('solid', u0, u1, y - 1, y - 1, { ...o, block }); }
  cloud(u0: number, u1: number, y: number, o: Partial<Piece> = {}): Piece {
    const cells: number[] = [], n = u1 - u0 + 1;
    for (let u = u0; u <= u1; u++) { cells.push(u, y - 1, K.CLOUD); if (n > 2 && u > u0 && u < u1) cells.push(u, y - 2, K.CLOUD); }
    return this.add('cloud', u0, u1, y - (n > 2 ? 2 : 1), y - 1, { ...o, cells });
  }
  /** a stair of blocks going up to the left */
  stair(u: number, y: number, n: number, block: number = K.STONE): Piece {
    const cells: number[] = [];
    for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) cells.push(u + i, y + k, block);
    return this.add('solid', u, u + n - 1, y, y + n - 1, { cells });
  }
  slab(u0: number, u1: number, y: number): Piece { return this.add('solid', u0, u1, y - 2, y - 1, { block: K.SLATE, name: 'slab' }); }
  vine(u: number, y0: number, y1: number, o: Partial<Piece> = {}): Piece { return this.add('vine', u, u, y0, y1, { ...o, block: K.VINE }); }
  /** a stream that runs up and takes you along: from y0 to a ledge at y1 */
  flow(u0: number, u1: number, y0: number, y1: number, o: Partial<Piece> = {}): Piece { return this.add('flow', u0, u1, y0, y1, o); }
  paper(u0: number, u1: number, y0: number, y1: number, o: Partial<Piece> = {}): void { for (let u = u0; u <= u1; u++) this.add('paper', u, u, y0, y1, { ...o, block: K.PAPER }); }
  /** burns the paper of the same name, or (named 'fire') whoever stands below */
  lamp(u: number, y: number, name: string): Piece { return this.add('lamp', u, u, y, y, { name, block: K.LANTERN }); }
  raft(u0: number, u1: number, y: number, to: number, speed: number, name = ''): Piece { return this.add('raft', u0, u1, y - 1, y - 1, { to: to + this.o, speed, name }); }
  /** bent bamboo: throws you `up` blocks when you step on it */
  spring(u: number, y: number, up: number): Piece { return this.add('spring', u, u + 2, y - 1, y - 1, { block: K.BAMBOO, to: up }); }
  /** ink so thick that it stands: there until somebody draws it out, and back after `secs` */
  thick(u0: number, u1: number, y0: number, y1: number, secs = 5, name = ''): Piece { return this.add('ink', u0, u1, y0, y1, { block: K.INK, fade: secs, name }); }
  /** in colour it blossoms, and its fruit heals */
  peach(u: number, y: number): Piece { return this.add('peach', u - 1, u + 1, y, y + 4, {}); }

  /** (its places are counted along the way, on the back too) */
  group(id: string, u: number, u0: number, u1: number, y: number, ...waves: Group['waves']): void {
    this.groups.push({ id, u: u + this.o, u0: u0 + this.o, u1: u1 + this.o, y: y + this.h, part: this.part, waves: waves.map((w) => w.map(([k, a, b, t]) => [k, a + this.o, b + this.h, t ?? 0])) });
  }
  grow(kind: GrowKind, u: number, y: number, z: number, s = 1, n = 0): void { this.grows.push({ kind, u: this.c(u), y: y + this.h, z, s, n: n || (this.rnd() * 1e6) | 0 }); }
  mark(name: string, u: number, y: number): void { this.marks.push([name, this.c(u), y + this.h]); }
  /** The ground between u0 and u1 becomes a bridge over a pool: what you walk on stays where it is. */
  pond(u0: number, u1: number, y: number): void { this.box(u0, u1, y - 16, y - 2, 0); this.box(u0, u1, y - 1, y - 1, K.STONE); this.spot('pond', u0, u1, y); }
  /** water you look down into from the way over it */
  clear(u0: number, u1: number, y: number, deep: number): void { this.spot('water', u0, u1, Math.floor(y) + 1); this.spot('clear', u0, u1, y); this.spots.clear[this.spots.clear.length - 1].push(deep); }
  wall(u: number, y: number, w: number, moon: number, pane = 0): void { this.yard.push({ kind: 'wall', u: this.c(u), y: y + this.h, z: 3.4, w, h: 6.1, moon, pane }); }
  /** the great gate over the road: painted behind it, so that it hides nobody */
  paifang(u: number, y: number): void { this.yard.push({ kind: 'gate', u: this.c(u), y: y + this.h, z: 4.8, w: 27, h: 22, moon: 0, pane: 0 }); }
  stone(u: number, y: number, z: number, w: number, h: number): void { this.yard.push({ kind: 'rock', u: this.c(u), y: y + this.h, z, w, h, moon: 0, pane: 0 }); }
  camp(name: string, u: number, y: number): void { this.part++; this.mark(name, u, y); }
  spot(name: string, u0: number, u1: number, y: number): void { (this.spots[name] ??= []).push([Math.min(this.c(u0), this.c(u1)), Math.max(this.c(u0), this.c(u1)), y + this.h]); }
}

/** a row of `n` marching from u on, close behind one another */
const row = (k: FoeId, n: number, u: number, y: number, t = 0, step = 1): [FoeId, number, number, number][] => Array.from({ length: n }, (_, i) => [k, u + i * step, y, t + i * 0.22]);

let made: Sheet | null = null;
/** which side is being walked: whatever draws or colours the scroll asks for the sheet of that side */
let side: Sheet | null = null;
export const turnTo = (s: Sheet | null): void => { side = s; };
export const sheet = (): Sheet => side ?? front();
/** the painting itself */
export function front(): Sheet {
  if (made) return made;
  const s = made = new Sheet();
  ferry(s); bamboo(s); falls(s); clouds(s); gate(s); court(s);
  if (s.end > LEN) throw new Error(`the scroll is ${s.end} long`);
  return s;
}

// --- 1 the ferry: colour the boat ---------------------------------------------------------------

function ferry(s: Sheet): void {
  s.ground(0, 14, 0, 10);
  s.mark('end', 3, 0); s.mark('start', 8, 0);
  s.grow('willow', 11, 0, 5.6, 1.2); s.grow('reed', 13, -1, 9.7, 1); s.grow('reed', 14, -2, 9.9, 0.8); s.grow('rock', 2, 0, 6.2, 1);
  // a wide river, and a boat that is only drawn
  s.raft(15, 20, 0, 34, 3.4, 'ferry');
  s.clear(15, 39, -2.2, 6.6);
  for (const [u, z] of [[23, 7], [26, 10], [29, 6], [31, 10.4], [36, 6.5]]) s.grow('lotus', u, -2, z, 0.8 + (u % 3) * 0.2);
  s.grow('boat', 27, -2, -14, 1.6);
  s.ground(40, 49, 0);
  s.grow('reed', 40, -1, 9.8, 1.1); s.grow('reed', 42, 0, 6, 1.3);
  s.stair(47, 0, 3);
  s.next(50, 3);
  // a paper wall under a rock: the lantern burns it
  s.ground(0, 20, 0);
  s.grow('pine', 3, 0, 5.4, 1.2); s.grow('grass', 5, 0, 9.6);
  s.rock(11, 14, 5, 12, K.EARTH); s.box(12, 13, 13, 13, K.EARTH);
  s.grow('pine', 12, 14, 7.5, 0.9);
  s.lamp(9, 3, 'screen'); s.paper(11, 12, 0, 4, { name: 'screen' });
  s.grow('grass', 18, 0, 9.6);
  // the bridge, two throws long, and the first three of them
  s.step(21, 27, 0, K.PLANK, { name: 'bridge' }); s.step(28, 36, 0, K.PLANK, { name: 'bridge' });
  s.grow('arch', 21, 0, 9.9, 16);
  s.spot('water', 21, 36, -9);
  s.ground(37, 50, 0);
  s.grow('plum', 40, 0, 5.8, 1.1); s.grow('grass', 45, 0, 9.6);
  s.group('first', 30, 37, 50, 0, row('man', 3, 46, 0, 0, 1.4));
  // across the reeds: somebody on the islands doesn't want you to
  s.next(51, 0);
  s.raft(1, 6, 0, 43, 3.6, 'reeds');
  s.clear(0, 50, -2.2, 6.6);
  s.ground(14, 17, -1, 4); s.ground(31, 34, -1, 4);
  for (const [u, z, k] of [[2, 9.8, 1.1], [12, 6, 1.4], [18, 9.9, 1.2], [23, 5.6, 1.5], [29, 6, 1.3], [35, 9.9, 1.1], [41, 6, 1.4], [48, 9.8, 1]]) s.grow('reed', u, -2, z, k);
  for (const [u, z] of [[9, 7], [21, 10], [26, 6.5], [39, 10.2]]) s.grow('lotus', u, -2, z, 0.9);
  s.group('reeds', 5, 0, 49, 0, [['crane', 20, 6], ['crane', 26, 7, 1.2]], [['crane', 38, 7], ['crane', 42, 6, 0.8]]);
  s.ground(50, 66, 0);
  s.group('landing', 48, 50, 66, 0, [...row('man', 4, 59, 0, 0, 1.6)], [['faint', 62, 0]]);
  s.grow('plum', 54, 0, 5.8, 1); s.grow('grass', 57, 0, 9.6);
  s.next(16, 0);
  // a spring that runs upwards
  s.rock(51, 54, -7, 8, K.EARTH);
  s.flow(49, 50, 0, 9, { name: 'spring' });
  s.next(51, 9);
  // a lantern out of reach: up the vine first
  s.ground(0, 22, 0, 12);
  s.vine(13, 0, 5); s.rock(14, 17, 3, 4, K.EARTH); s.lamp(16, 7, 'loft');
  s.rock(19, 21, 6, 14, K.EARTH); s.box(18, 18, 6, 14, K.ROCK); s.paper(19, 20, 0, 5, { name: 'loft' });
  s.grow('pine', 7, 0, 5, 1.1); s.grow('plum', 20, 15, 7.4, 0.8);
  s.ground(23, 44, 0, 12);
  s.grow('pavilion', 30, 0, 3, 1);
  // a wall that is nothing but ink, in a quiet place
  s.rock(36, 39, 6, 13, K.EARTH); s.thick(37, 38, 0, 5, 5, 'quiet'); s.grow('pine', 38, 14, 7.5, 0.8);
  // a street of paper walls. The first one's lantern hangs over a roof, the second one's over the wall behind you
  s.next(45, 0);
  s.ground(0, 65, 0, 11, K.STONE);
  s.vine(4, 0, 6); s.box(5, 14, 5, 5, K.TILE); s.box(6, 13, 4, 4, K.LACQUER);
  s.grow('post', 6, 0, 6.4, 4); s.grow('post', 13, 0, 6.4, 4);
  s.group('eaves', 1, 0, 15, 2, [['imp', 12, 6, 0.3], ...row('man', 2, 9, 6, 0.2), ...row('man', 2, 10, 0, 0.6)]);
  s.lamp(12, 10, 'street');
  s.box(17, 20, 6, 11, K.ROCK); s.box(16, 21, 11, 11, K.TILE); s.paper(18, 19, 0, 5, { name: 'street' });
  s.group('yard', 24, 21, 45, 0, [...row('man', 4, 33, 0)], [['brolly', 38, 0], ...row('man', 3, 36, 0, 0.4), ['man', 23, 0, 0.9]]);
  s.lamp(31, 4, 'fire'); s.grow('plum', 27, 0, 5.4, 1.1); s.grow('grass', 36, 0, 9.6);
  s.vine(22, 0, 12); s.lamp(20, 17, 'yard'); s.peach(40, 0);
  s.box(45, 48, 6, 12, K.ROCK); s.box(44, 49, 12, 12, K.TILE); s.paper(46, 47, 0, 5, { name: 'yard' });
  s.grow('pine', 51, 0, 5, 1); s.grow('bamboo', 60, 0, 4.6, 1); s.grow('bamboo', 63, 0, 6, 1.2);
  s.next(46, 0);
}

// --- 2 the bamboo: hold them, then sweep -----------------------------------------------------------

function bamboo(s: Sheet): void {
  const clump = (u: number, y: number, z: number, k: number): void => s.grow('bamboo', u, y, z, k), grass = (u: number, y: number): void => s.grow('grass', u, y, 9.6);
  s.camp('camp:bamboo', 8, 0);
  s.ground(21, 38, 0, 10);
  s.group('row', 22, 15, 38, 0, row('man', 5, 33, 0));
  for (const [u, z, k] of [[27.5, 3, 1.1], [30.5, 2.5, 1.3], [33, 5.5, 1.1], [36, 3.4, 1.4]]) clump(u, 0, z, k);
  grass(24, 0);
  s.pond(9, 26, 0); s.wall(13.5, 0, 14, 8.5, 3.6); s.stone(21.6, 0, 4.4, 2.5, 3.3); s.stone(20, 0, 5.4, 1.3, 1.4);
  s.ground(39, 41, 1); s.ground(42, 48, 2);
  clump(42, 2, 4.6, 1.2); clump(47, 2, 2, 1.5); grass(44, 2);
  // a gap for one stalk; then from both sides
  s.step(49, 54, 2, K.BAMBOO, { name: 'stalk' });
  s.ground(55, 76, 2, 10);
  s.group('both', 63, 55, 76, 2, [...row('man', 3, 71, 2), ...row('man', 2, 56, 2, 0.8)], [['imp', 73, 2], ...row('man', 3, 69, 2, 0.3), ['faint', 57, 2, 0.4]]);
  for (const [u, z, k] of [[57, 3.6, 1.3], [62, 5.4, 1], [67, 2.4, 1.5], [73, 4.8, 1.2]]) clump(u, 2, z, k);
  grass(60, 2); grass(70, 2);
  // tops of stalks, each higher than the last
  s.step(79, 81, 3, K.BAMBOO); s.step(84, 86, 4, K.BAMBOO); s.step(89, 91, 5, K.BAMBOO); s.step(94, 96, 6, K.BAMBOO);
  clump(82, -4, 5, 1.4); clump(88, -3, 3, 1.7); clump(93, -3, 5, 1.6);
  s.next(8, 0);
  s.ground(91, 108, 7, 11);
  s.peach(94, 7);
  s.group('imps', 94, 91, 108, 7, [['imp', 104, 7], ['imp', 102, 7, 0.5], ...row('man', 2, 105, 7, 0.8)]);
  clump(92, 7, 5, 1.1); clump(99, 7, 3, 1.4); grass(96, 7);
  s.next(91, 7);
  // under hanging lanterns: ink one, and paper people below it burn
  s.ground(18, 42, 0, 10);
  s.lamp(23, 4, 'fire'); s.lamp(30, 4, 'fire'); s.lamp(37, 4, 'fire');
  s.group('lanterns', 15, 18, 42, 0, [...row('man', 5, 28, 0), ['man', 19, 0, 1]], [...row('man', 3, 36, 0), ['brolly', 40, 0, 0.6], ...row('man', 2, 18, 0, 0.8)]);
  clump(20, 0, 3, 1.4); clump(27, 0, 5, 1.1); clump(34, 0, 2.4, 1.5); clump(40, 0, 4.4, 1.2); grass(32, 0);
  // a bent one throws you up
  s.rock(45, 48, -7, 7, K.EARTH); s.ground(43, 44, 0, 10); s.spring(40, 1, 9.5);
  s.next(45, 8);
  // (the middle of it is only ink: from under their feet, if you like)
  s.ground(0, 10, 0, 14); s.thick(11, 19, -2, -1, 6, 'floor'); s.ground(20, 26, 0, 14);
  s.group('spears', 5, 0, 26, 0, [['lancer', 16, 0], ...row('man', 3, 17, 0, 0.2, 0.8)], [['lancer', 18, 0], ['brolly', 15, 0, 0.3], ['imp', 21, 0, 0.5], ...row('man', 2, 13, 0, 0.7)]);
  s.spring(7, 1, 6.5); s.step(11, 15, 6, K.BAMBOO); s.peach(13, 6);
  clump(4, 0, 4.6, 1.1); clump(10, 0, 2.6, 1.4); clump(22, 0, 5, 1.2); grass(24, 0);
  // over the void on bent stalks
  s.spring(29, 0, 5); s.step(33, 37, 3, K.BAMBOO); s.spring(41, 1, 6); s.step(44, 48, 5, K.BAMBOO); s.step(51, 53, 4, K.BAMBOO); s.spring(57, 2, 6); s.step(60, 64, 6, K.BAMBOO);
  s.group('crane', 33, 28, 66, 4, [['crane', 44, 10], ['crane', 54, 11, 1.5]]);
  clump(33, -11, 4, 1.7); clump(40, -11, 2, 1.9); clump(49, -9, 4.5, 1.7); clump(60, -10, 3, 1.9);
  s.next(68, 4);
  // two floors: spears above, a crowd below, and a hole to drop on them through
  s.ground(0, 9, 0, 10); s.ground(10, 34, -5, 10);
  s.rock(10, 10, -5, -1, K.ROCK); s.step(13, 18, 0, K.BAMBOO); s.step(22, 27, 0, K.BAMBOO);
  s.group('floors', 4, 0, 34, -2, [...row('man', 5, 20, -5), ['imp', 25, -5, 0.4]], [...row('man', 3, 26, -5), ['faint', 31, -5, 0.4], ['brolly', 32, -5, 0.8], ['imp', 13, -5, 0.4]]);
  s.lamp(20, 1, 'fire');
  s.rock(35, 38, -12, 0, K.EARTH); s.vine(34, -5, 2);
  clump(3, 0, 4, 1.2); clump(16, -5, 3, 1.5); clump(29, -5, 5, 1.3); grass(24, -5);
  s.next(35, 1);
  // the walking seal
  s.ground(0, 30, 0, 12);
  s.group('stamp', 8, 2, 28, 0, [['seal', 20, 0, 0.3]], [...row('man', 3, 22, 0), ['man', 3, 0, 0.5], ['lancer', 26, 0, 0.8]]);
  s.rock(29, 32, 6, 14, K.EARTH); s.paper(29, 30, 0, 5, { lock: 'stamp' });
  clump(6, 0, 3, 1.2); clump(14, 0, 5.2, 1); clump(20, 0, 2, 1.4); grass(9, 0); grass(24, 0);
  s.next(29, 0);
}

// --- 3 the falls: upwards, and be quick --------------------------------------------------------------

function falls(s: Sheet): void {
  s.ground(0, 16, 0, 12);
  s.camp('camp:falls', 8, 0);
  s.grow('pavilion', 9, 0, 3, 0.9); s.grow('arrow', 13, 2.6, 6.5, 0.9);
  // the gorge: a floor below everything, rock on both sides
  // the pools: stones that don't stay, one hop after another
  const F = 9;
  s.next(17, 0);
  s.spot('water', 0, 40, -4);
  s.step(2, 4, 0, K.STONE, { fade: F, name: 'wet' }); s.step(7, 9, 1, K.STONE, { fade: F, name: 'wet' }); s.step(12, 14, 0, K.STONE, { fade: F, name: 'wet' });
  s.ground(17, 24, 1, 6); s.group('pool', 9, 17, 24, 1, [...row('man', 3, 21, 1), ['imp', 24, 1, 0.5]]);
  s.lamp(20, 5, 'fire'); s.peach(23, 1);
  s.step(27, 29, 1, K.STONE, { fade: F, name: 'wet' }); s.step(32, 34, 2, K.STONE, { fade: F, name: 'wet' }); s.step(37, 39, 1, K.STONE, { fade: F, name: 'wet' });
  s.group('pool-far', 26, 17, 48, 2, [['crane', 34, 8], ['crane', 40, 8, 1.3]]);
  s.grow('willow', 19, 1, 5.4, 1); s.grow('reed', 25, -3, 9.8, 1.2); s.grow('reed', 10, -4, 6, 1.4); s.grow('lotus', 5, -4, 10, 0.9); s.grow('lotus', 30, -4, 7, 1); s.grow('lotus', 36, -4, 10, 0.8);
  // behind paper a second lantern, and a vine to see over it
  s.ground(42, 60, 0, 12);
  s.vine(47, 0, 5); s.rock(48, 50, 3, 4, K.EARTH); s.lamp(50, 7, 'pools'); s.rock(53, 56, 6, 13, K.EARTH); s.box(52, 52, 6, 13, K.ROCK); s.paper(53, 54, 0, 5, { name: 'pools' });
  s.grow('pine', 44, 0, 5.2, 1);
  s.next(44, 0);
  const g = (u: number): number => u - 284;
  s.ground(g(300), g(330), 0, 12);
  for (let y = 10; y < 50; y++) { const w = Math.round(1.6 * Math.sin(y * 0.5) + 1.4 * Math.sin(y * 0.23 + 2)); s.box(g(288) + w, g(299), y, y, K.ROCK); }
  s.grow('fall', g(313), 50, 3, 50);
  // A: a vine up the first pillar
  // (up against the right hand rock: whoever falls down from E comes to stand on it, not in a shaft behind it)
  s.rock(g(322), g(330), 0, 9, K.EARTH); s.vine(g(321), 0, 10, { name: 'vine' });
  s.group('foot', g(304), g(301), g(320), 0, [...row('man', 3, g(314), 0), ['imp', g(319), 0, 0.8], ['brolly', g(318), 0, 0.5]]);
  // B: stones in the falling water, back to the right
  s.step(g(317), g(319), 11, K.STONE, { fade: F, name: 'wet' }); s.step(g(313), g(315), 12, K.STONE, { fade: F, name: 'wet' }); s.step(g(309), g(311), 13, K.STONE, { fade: F, name: 'wet' });
  s.rock(g(300), g(306), 9, 13, K.EARTH);
  s.group('birds', g(316), g(301), g(326), 14, [['crane', g(312), 20], ['crane', g(304), 21, 1.6]]);
  // C: up a stream to the right ledge
  s.peach(g(305), 14);
  s.flow(g(302), g(303), 14, 24, { name: 'spring' });
  s.box(g(294), g(299), 24, 29, 0); s.box(g(293), g(301), 20, 22, K.ROCK); s.box(g(293), g(301), 23, 23, K.EARTH);
  // D: stones and a bent bamboo to the needle in the middle
  s.step(g(304), g(306), 24, K.STONE, { fade: F + 4, name: 'wet' }); s.spring(g(309), 25, 7);
  s.rock(g(315), g(320), 26, 29, K.EARTH); s.box(g(316), g(319), 24, 25, K.ROCK); s.box(g(317), g(318), 22, 23, K.ROCK);
  s.group('needle', g(313), g(315), g(320), 30, [['lancer', g(320), 30], ['crane', g(318), 37, 0.8]]);
  s.grow('pine', g(319), 30, 6.6, 0.8);
  // E: two streams, one after the other, that don't run long
  s.flow(g(322), g(323), 28, 36, { fade: 12, name: 'wet' }); s.step(g(325), g(327), 36, K.STONE, { fade: F + 4, name: 'wet' }); s.flow(g(329), g(330), 35, 43, { fade: 12, name: 'wet' });
  s.rock(g(331), g(335), 0, 41, K.ROCK);
  s.next(g(331), 42);
  // the lip of the falls
  s.ground(0, 34, 0, 14);
  s.group('top', 3, 0, 24, 0, [...row('man', 2, 1, 0), ['lancer', 17, 0], ['faint', 19, 0, 0.4], ['faint', 2, 0, 1], ...row('man', 2, 21, 0, 0.8)]);
  s.lamp(14, 4, 'fire');
  s.grow('pine', 8, 0, 5.2, 1.3); s.grow('grass', 12, 0, 9.6); s.grow('plum', 28, 0, 5.6, 1);
  // the river above, with imps on every rock of it
  s.next(35, 0);
  s.raft(1, 6, 0, 45, 3.4, 'river');
  s.spot('water', 0, 52, -2);
  for (const u of [14, 26, 37]) s.ground(u, u + 3, -1, 4);
  for (const [u, z, k] of [[5, 9.8, 1.1], [13, 6, 1.4], [24, 9.9, 1.2], [34, 5.8, 1.4], [47, 9.8, 1.1]]) s.grow('reed', u, -2, z, k);
  for (const [u, z] of [[9, 7], [21, 10], [32, 6.5], [43, 10.2]]) s.grow('lotus', u, -2, z, 0.9);
  s.grow('boat', 30, -2, -13, 1.5);
  s.group('river', 3, 0, 50, 0, [['imp', 16, -1], ['imp', 28, -1, 0.6], ['crane', 34, 7, 2]]);
  // a cave: paper walls with somebody behind each. The wall burns, and so do they
  s.ground(52, 104, 0, 12);
  s.rock(62, 97, 6, 13, K.EARTH); s.box(64, 95, 14, 15, K.EARTH);
  s.grow('pine', 72, 16, 6.4, 1.1); s.grow('pine', 88, 16, 7.4, 0.8); s.grow('grass', 57, 0, 9.6);
  for (const [i, u] of [65, 77, 89].entries()) { s.lamp(u - 3, 4, `cave${i}`); s.paper(u, u + 1, 0, 5, { name: `cave${i}` }); if (i) s.thick(u - 4, u - 2, 3, 5, 5, 'case'); }
  s.group('cave-a', 55, 53, 76, 0, [...row('man', 4, 67, 0)]);
  s.group('cave-b', 69, 66, 88, 0, [...row('man', 3, 79, 0), ['faint', 83, 0, 0.3]]);
  s.group('cave-c', 81, 78, 104, 0, [...row('man', 4, 91, 0), ['brolly', 96, 0, 0.3], ['imp', 98, 0, 0.6]]);
  s.next(94, 0);
}

// --- 4 the sea of cloud: the rain is behind you ---------------------------------------------------------

function clouds(s: Sheet): void {
  const curls = (...v: [number, number, number, number][]): void => { for (const [u, y, z, k] of v) s.grow('curl', u, y, z, k); };
  const shelter = (u0: number, u1: number, y: number): void => { s.ground(u0, u1, y, 7, K.STONE); s.spot('shelter', u0, u1, y); s.grow('pavilion', (u0 + u1) / 2, y, 5, 0.8); };
  s.camp('camp:cloud', 5, 0);
  s.grow('arrow', 8, 2.4, 6.5, 0.9);
  // first stretch: only clouds
  for (const [a, b, d] of [[12, 17, 0], [20, 24, 1], [27, 32, 0], [35, 38, 1], [41, 46, 2], [49, 54, 1]]) s.cloud(a, b, d);
  s.group('sky-a', 26, 20, 54, 1, [['crane', 38, 7], ['crane', 44, 8, 1.2]]);
  curls([15, -7, 2, 1.4], [30, 6, -3, 1.6], [46, -6, 3, 1.2]);
  shelter(56, 63, 1);
  s.next(64, 1);
  // islands with somebody on them
  s.cloud(1, 5, 0); s.ground(8, 17, 0, 8); s.group('isle', 2, 8, 17, 0, row('man', 4, 12, 0, 0, 0.9)); s.thick(17, 17, 0, 3, 5);
  s.cloud(20, 22, 1); s.cloud(25, 28, 2); s.ground(30, 39, 2, 8); s.group('isle-b', 23, 30, 39, 2, [['faint', 35, 2], ...row('man', 2, 36, 2, 0.1)]); s.thick(39, 39, 2, 5, 5);
  s.cloud(42, 44, 1); s.cloud(47, 52, 0); s.peach(50, 0);
  curls([4, 7, -4, 1.7], [21, -7, 1, 1.4], [45, 8, -3, 1.3]);
  s.grow('pine', 14, 0, 5.4, 0.9); s.grow('pine', 33, 2, 5.4, 0.8);
  shelter(55, 62, 0);
  s.next(63, 0);
  // a cloud that is a boat: hold it against the cranes
  s.raft(1, 7, 0, 52, 4.2, 'cloud');
  s.group('deck', 9, 6, 50, 0, [['crane', 20, 6], ['crane', 26, 7, 1.4]], [['crane', 44, 7], ['crane', 40, 8, 0.6], ['crane', 48, 7, 1.6]]);
  curls([12, -6, 3, 1.5], [24, 8, -4, 1.7], [36, -7, 2, 1.4], [47, 7, -3, 1.5]);
  shelter(60, 67, 0);
  s.next(68, 0);
  // up on a bent bamboo, and over
  s.cloud(2, 5, 0); s.spring(8, 0, 6); s.cloud(12, 16, 4); s.cloud(19, 22, 4); s.cloud(25, 28, 3);
  s.group('sky-b', 10, 12, 40, 4, [['crane', 22, 10], ['imp', 27, 3, 0.4], ['crane', 30, 9, 1.8]]);
  s.ground(31, 40, 1, 8); s.group('isle-c', 26, 31, 40, 1, [...row('man', 3, 35, 1), ['brolly', 39, 1, 0.4]]);
  s.cloud(43, 46, 1); s.cloud(49, 52, 0); s.spring(55, 0, 5); s.cloud(59, 63, 4); s.cloud(66, 70, 3); s.cloud(73, 77, 2);
  s.group('sky-c', 57, 59, 80, 3, [['crane', 68, 9], ['crane', 74, 9, 0.9], ['imp', 76, 2, 0.6]]);
  curls([4, -7, 2, 1.6], [20, 12, -5, 1.6], [40, -6, 2, 1.3], [50, 7, -3, 1.5], [66, -5, 2, 1.5]);
  s.grow('pine', 35, 1, 5.6, 0.9);
  s.ground(80, 96, 0, 9); s.spot('shelter', 80, 92, 0); s.grow('pavilion', 82.5, 0, 4, 1);
  s.next(80, 0);
}

// --- 5 the dragon gate: up over their backs ---------------------------------------------------------------

function gate(s: Sheet): void {
  s.camp('camp:gate', 8, 0); s.wall(12.5, 0, 8, 4.5);
  s.grow('arrow', 17.5, 3.4, 6.5, 0.9);
  // the rapids: carp leap out of them, always at the same places
  const rapids = (u: number, y: number, n: number): void => { s.spot('water', u, u + n * 5, y - 5); for (let i = 0; i < n; i++) { s.spot('carp', u + 5 + i * 5, i, y + i); s.step(u + 1 + i * 5, u + 4 + i * 5, y + i, K.JADE, { fade: 5, name: 'pad' }); } };
  rapids(17, 1, 4);
  s.next(4, 0);
  s.rock(35, 37, -6, 3, K.STONE); s.ground(35, 50, 4, 10, K.STONE);
  s.group('bank', 37, 35, 50, 4, [['carp', 47, 4], ...row('man', 3, 44, 4, 0.3), ['carp', 36, 4, 1.4]]);
  s.peach(39, 4);
  s.next(51, 4);
  // back down and up again, further apart
  s.spot('water', 0, 26, -4);
  [[2, 0], [7, 1], [12, 2], [17, 3], [22, 4]].forEach(([u, y], i) => { s.spot('carp', u + 3, i, y); if (i % 2 === 0) s.step(u - 1, u + 2, y, K.JADE, { fade: 5, name: 'pad' }); else s.cloud(u - 1, u + 2, y, { fade: 5, name: 'pad' }); });
  s.rock(27, 31, -9, 3, K.STONE); s.ground(27, 53, 4, 14, K.STONE);
  s.next(27, 4);
  s.group('gate', 8, 3, 23, 0, [['brolly', 21, 0], ['faint', 4, 0, 0.4], ['imp', 19, 0, 0.6], ...row('man', 4, 14, 0, 0.8)],
    [['seal', 17, 0, 0.4], ['carp', 22, 0, 2], ['carp', 5, 0, 4]]);
  s.lamp(12, 4, 'fire');
  // the gate itself
  s.box(23, 24, 6, 8, G.PAPER); s.paifang(23.5, 0);
  s.paper(23, 24, 0, 5, { lock: 'gate' });
  s.next(27, 0);
  // beyond it the water still climbs
  s.spot('water', 0, 34, -5);
  [[2, 1], [7, 2], [12, 3], [17, 4], [22, 5], [27, 6]].forEach(([u, y], i) => { s.spot('carp', u + 3, i, y); if (i % 2) s.step(u - 1, u + 2, y, K.JADE, { fade: 5, name: 'pad' }); else s.cloud(u - 1, u + 2, y, { fade: 5, name: 'pad' }); });
  s.group('leapers', 4, 0, 32, 4, [['crane', 16, 10], ['crane', 24, 12, 1.4]]);
  s.rock(32, 36, -9, 5, K.STONE); s.ground(32, 72, 6, 14, K.STONE);
  s.next(32, 6);
  // the gallery: a crowd below, a roof to get away to, two lanterns
  s.vine(9, 0, 6); s.box(10, 28, 5, 5, K.TILE); s.box(11, 27, 4, 4, K.LACQUER);
  for (const u of [11, 19, 27]) s.grow('post', u, 0, 6.4, 4);
  s.peach(6, 0); s.peach(31, 0); s.lamp(15, 3, 'fire'); s.lamp(23, 3, 'fire');
  s.group('gallery', 8, 2, 33, 1, [['carp', 29, 0], ['lancer', 25, 0, 0.3], ...row('man', 4, 21, 0, 0.5), ['man', 3, 0, 0.8]], [['brolly', 27, 0], ['faint', 4, 0, 0.4], ['faint', 29, 0, 1.2], ['imp', 30, 0, 0.6], ...row('man', 3, 22, 0, 1)]);
  s.box(34, 37, 6, 12, K.ROCK); s.box(33, 38, 12, 12, K.TILE); s.paper(35, 36, 0, 5, { lock: 'gallery' });
  s.next(41, 0);
}

// --- and the dragon ---------------------------------------------------------------------------------------------

/** the court: its ends and its floor */
export const COURT = { u0: 0, u1: 0, y: 0 };
function court(s: Sheet): void {
  s.camp('camp:dragon', 4, 0);
  s.ground(0, 13, 0, 12, K.STONE);
  s.grow('pine', 7, 0, 5.2, 1);
  // seven slabs of ink stone it can drink the colour out of
  for (let i = 0; i < 7; i++) s.slab(14 + i * 5, 18 + i * 5, 0);
  // two standing stones, only drawn: something to stand behind, for a while
  for (const u of [22, 39]) s.step(u, u + 1, 1, K.JADE, { cells: [0, 1, 2, 3].flatMap((y) => [u, y, K.JADE, u + 1, y, K.JADE]), fade: 7, name: 'stele' });
  s.ground(49, 60, 0, 12, K.STONE);
  s.mark('eye', 31, 0);
  const [, u, y] = s.marks[s.marks.length - 1];
  COURT.u0 = u - 20; COURT.u1 = u + 20; COURT.y = y;
  s.next(61, 0);
}
