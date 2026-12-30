// The land of this rift (see build.ts). Not begun yet: the gate stays shut until OPEN has it.

import type { RiftMap } from '../build';

export function buildGiant(m: RiftMap): void { m.mark('start', 0.5, 48, 0.5); }
