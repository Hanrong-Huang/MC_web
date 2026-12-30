// The drawing that was turned round half way: one land below, one above, both on
// the same long sheet. Laid out with the scroll's own tools (ink/scroll.ts), so
// everything about it is as there: right to left, `u` from the right end, three
// blocks deep, drawings that are only lines until ink reaches them. New is the
// sky: its ground hangs ten blocks over the lower one and is walked on from
// below. No page, no three: the workers build it too.

import { K } from '../ink/ids';
import { LEN, LOW, Sheet, TALL, type FoeId, type Group, type GrowKind } from '../ink/scroll';

/** soles on the lower land, and on the sky */
export const LOWER = 48, UPPER = 58;
const S = 10;

type Row = [FoeId, number, number, number?];
/** `n` of a kind from u on: on the ground (y 0) or on the sky */
const row = (k: FoeId, n: number, u: number, y: number, t = 0, step = 1.5): Row[] => Array.from({ length: n }, (_, i) => [k, u + i * step, y, t + i * 0.25]);

let made: Sheet | null = null;
export function page(): Sheet {
  if (made) return made;
  const s = made = new Sheet();
  /** land in the sky from u0 to u1: its face at y, ragged above */
  const sky = (u0: number, u1: number, y = S, deep = 8): void => {
    for (let u = u0; u <= u1; u++) {
      const e = Math.min(u - u0, u1 - u) + 1, d = Math.round(Math.min(deep, 2 + e * 1.5) + ((u * 7919) % 5) * 0.3 - 0.6);
      for (let k = 0; k < d; k++) { s.box(u, u, y + k, y + k, k === 0 ? K.STONE : K.ROCK); if (k > 0) s.thin[u + s.end + (LOWER + y + k - LOW) * LEN] = Math.min(255, 255 * k / Math.min(d, 7)); }
    }
  };
  /** a drawing to stand on, up there: a bridge seen from below */
  const under = (u0: number, u1: number, y = S, block: number = K.PLANK, fade = 0): void => { s.step(u0, u1, y + 1, block, { name: 'under', fade }); };
  /** what grows down from the sky */
  const hang = (k: GrowKind, u: number, y: number, z: number, z1 = 1): void => s.grow(k, u, y, z, -z1);
  const group = (id: string, u: number, u0: number, u1: number, y: number, ...w: Row[][]): void => s.group(id, u, u0, u1, y, ...(w as Group['waves']));

  // --- the way in: a bridge to colour, as on any scroll ------------------------------------------
  s.ground(0, 16, 0); sky(0, 9, S + 2);
  s.mark('start', 8, 0);
  s.grow('willow', 12, 0, 5.4, 1.1); s.grow('grass', 5, 0, 9.6); hang('pine', 4, S + 2, 5.6);
  s.step(17, 25, 0, K.PLANK, { name: 'bridge' });
  s.spot('water', 16, 60, -7);
  s.ground(26, 37, 0); s.grow('plum', 28, 0, 5.6, 1);
  // ... and one that is drawn on the sky
  sky(27, 31, S, 6); hang('grass', 29, S, 9.6);
  under(32, 38); under(39, 47);
  hang('willow', 36, S + 2, 5.2, 0.9);

  // --- folk on both lands --------------------------------------------------------------------------
  s.ground(48, 76, 0); sky(50, 78);
  s.grow('pavilion', 62, 0, 3, 1); hang('pavilion', 56, S, 2.6, 0.9); hang('pine', 70, S, 5.2); s.grow('grass', 53, 0, 9.6); s.grow('reed', 74, 0, 9.8, 0.8);
  group('folk', 52, 48, 76, 4, [...row('man', 3, 64, 0), ...row('man', 2, 60, S, 0.5)], [['imp', 57, S, 0.2], ['imp', 72, S, 0.6], ...row('man', 3, 68, 0, 0.3), ['man', 50, 0, 0.8]],
    [...row('man', 4, 62, S), ['lancer', 71, 0, 0.3], ['lancer', 51, 0, 0.8], ['imp', 73, S, 1]]);

  // --- stepping stones, by turns below and above; the colour runs off them again --------------------
  under(79, 85, S, K.BAMBOO, 8);
  s.step(87, 93, 0, K.BAMBOO, { fade: 8 });
  under(95, 101, S, K.BAMBOO, 8);
  s.step(102, 107, 0, K.BAMBOO, { fade: 8 });
  s.grow('bamboo', 84, -12, 4, 1.5); s.grow('bamboo', 97, -12, 3, 1.7); hang('bamboo', 90, S + 9, 4);
  group('stones', 90, 80, 106, 5, [['crane', 103, 6]]);

  // --- a wall of paper, and its lantern up a chimney in the sky ----------------------------------------
  s.ground(108, 128, 0); sky(107, 111); sky(116, 128);
  s.box(111, 111, S, S + 11, K.ROCK); s.box(116, 116, S, S + 11, K.ROCK); s.box(111, 116, S + 10, S + 11, K.ROCK);
  s.lamp(114, S + 7, 'chimney');
  s.box(121, 122, 5, S - 1, K.ROCK); s.box(120, 123, 5, 5, K.TILE); s.paper(121, 122, 0, 4, { name: 'chimney' });
  s.peach(126, 0); hang('grass', 109, S, 9.6); s.grow('rock', 113, 0, 6, 1);

  // --- a street with two sides ------------------------------------------------------------------------------
  s.ground(129, 158, 0); sky(129, 157);
  s.grow('pine', 133, 0, 5, 1.1); hang('pavilion', 145, S, 2.4, 1); s.grow('pavilion', 152, 0, 2.6, 0.9); hang('plum', 137, S, 5.4, 1); s.grow('grass', 141, 0, 9.6);
  group('street', 130, 129, 157, 4, [['lancer', 144, 0], ...row('man', 3, 147, 0, 0.3), ['imp', 141, S, 0.2], ['imp', 149, S, 0.6]],
    [...row('man', 4, 142, S, 0.1), ['lancer', 152, 0, 0.4], ['crane', 146, 5, 0.8], ['crane', 136, 5, 1.2]],
    [['carp', 151, 0], ['carp', 134, S, 0.5], ...row('man', 3, 143, 0, 0.6), ...row('man', 2, 140, S, 0.9), ['imp', 154, S, 1.2]]);

  // --- a boat on the river in the sky ----------------------------------------------------------------------------
  s.spot('water', 158, 212, S + 2);
  s.raft(159, 164, S + 1, 201, 3.6, 'ferry');
  s.ground(178, 186, 0, 5); s.grow('rock', 180, 0, 6.4, 1); s.spot('low', 182, 182, 0); // (four hearts, for whoever gets off)
  s.grow('boat', 172, -8, -14, 1.6); s.grow('curl', 195, -5, 4, 1);
  group('river', 163, 158, 208, 5, [['crane', 178, 5], ['crane', 184, 4, 1]], [['crane', 196, 5], ['crane', 203, 4, 0.8], ['crane', 190, 3, 1.6]], [['crane', 206, 5], ['crane', 198, 3, 0.6], ['crane', 208, 2, 1.2]]);

  // --- up a shaft: turn over, walk to the edge, turn back: each time five higher -----------------------------------
  s.ground(210, 226, 0); s.box(227, 229, -8, 15, K.ROCK);
  s.grow('grass', 214, 0, 9.6);
  const slab = (u0: number, u1: number, y: number): void => { s.step(u0, u1, y, K.SLATE, { name: 'shaft' }); };
  s.box(207, 219, S, S, K.STONE); s.box(208, 219, S + 1, S + 1, K.ROCK); // (the first of them is there)
  slab(221, 226, 6); slab(221, 226, 16); slab(213, 219, 21);
  group('shaft', 222, 210, 230, 12, [['crane', 216, 13, 1]], [['crane', 222, 14], ['crane', 215, 22, 1]]);

  // --- the last of the drawing -----------------------------------------------------------------------------------------
  s.ground(230, 262, 16); sky(234, 262, S + 16);
  s.grow('pine', 239, 16, 5, 1.2); hang('willow', 247, S + 17, 5, 1); s.grow('pavilion', 256, 16, 2.6, 1); hang('pavilion', 240, S + 16, 2.6, 0.9);
  group('last', 233, 231, 259, 20, [...row('man', 3, 246, 16), ...row('man', 3, 243, S + 16, 0.5), ['imp', 254, S + 16, 0.8]],
    [['lancer', 236, 16], ['lancer', 252, 16, 0.4], ['crane', 244, 21, 0.6], ['crane', 250, 22, 1], ['imp', 238, S + 16, 0.3], ...row('man', 2, 246, 16, 1)],
    [...row('man', 4, 240, S + 16), ...row('man', 4, 248, 16, 0.6), ['imp', 256, S + 16, 1.4]],
    [['carp', 249, 16], ...row('man', 3, 253, 16, 0.4), ...row('man', 3, 238, S + 16, 0.7), ['carp', 240, 16, 1]]);
  s.mark('exit:0', 258, 16);
  s.next(262, 0);
  return s;
}
export { LEN, LOW, TALL };
