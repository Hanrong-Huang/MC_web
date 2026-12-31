// The room as the run has it, for the home to start from. (A line of its own, so
// that build.ts, map.ts and home.ts don't need one another in a circle.)
import type { RiftMap } from '../build';
let base: RiftMap | null = null;
export const keepBase = (m: RiftMap): void => { base = m; };
export const riftMapOf = (): RiftMap => base!;
