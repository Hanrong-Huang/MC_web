// Time takes hold, or lets go, and you hear it: what sounded in the last seconds
// runs backwards for as long as time does. Only what you do is heard as always.

import type { Run } from '../run/Run';

/** `way`: how time runs from now on, `was`: how it did. */
export function turned(run: Run, way: -1 | 0 | 1, was: number): number {
  if (way < 0 && was >= 0) { if (!run.audio.wind('back')) run.sfx('turnBack', { vol: 0.6 }); }
  else if (way >= 0 && was < 0) { if (!run.audio.wind('on')) { if (way > 0) run.sfx('turnOn', { vol: 0.5 }); } else run.sfx('still', { vol: 0.5 }); }
  else if (way > 0 && was <= 0) run.sfx('turnOn', { vol: 0.5 });
  return way;
}
