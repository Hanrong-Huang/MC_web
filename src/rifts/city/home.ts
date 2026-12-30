// The Inverted City once it is the player's own: what the run kept shut stands
// open. (Worker-safe, like map.ts.)

import type { RiftMap } from '../build';

export function homeCity(m: RiftMap): void {
  // the portcullis of the gatehouse is up for good
  const [a, b] = m.all('port');
  if (a && b) m.box(a.x, a.y, a.z, b.x, b.y, b.z, 0);
}
