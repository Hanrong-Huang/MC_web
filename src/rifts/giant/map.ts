// The Giant's Room (see build.ts): a child's bedroom on a rainy night, where you
// are the size of a mouse. What is where:
//   start, camp:...    camps            hide      where the cat puts you back
//   arena:n, foe:n     fights           treasure  yellow hearts
// Towers, buttons, shutters and winds are in the Room (room.ts).

import type { RiftMap } from '../build';
import { hall, rug, shell, yard } from './mapFloor';
import { desk } from './mapDesk';
import { inside, nest } from './mapCat';
import { shelf } from './mapShelf';
import { newRoom } from './room';

export function buildGiant(m: RiftMap): void {
  const r = newRoom(m);
  shell(r); hall(r); yard(r); rug(r); desk(r); shelf(r); nest(r); inside(r);
}
