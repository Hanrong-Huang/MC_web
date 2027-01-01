// …/#try=hearth: a stone hearth with one stone missing, the stone and a Kindling in
// your hands. Only in builds made for trying things out (VITE_TRY); nothing is saved.

import { B } from './engine/Blocks';
import { N } from './engine/nether/ids';
import type { Player } from './engine/Player';
import type { World } from './engine/World';

export class TrialHearth {
  /** the fire's first cell */
  at = { x: 0, y: 0, z: 0 };

  constructor(h: { world: World; player: Player }) {
    const { world: w, player: p } = h, g = w.generator;
    const X = Math.floor(p.pos.x), Z = Math.floor(p.pos.z);
    // the levellest ground close by: eight wide and ten deep, the hearth at its far end
    let best = [X, Z], least = 1e9;
    for (let z = -20; z <= 20; z += 2) for (let x = -20; x <= 20; x += 2) {
      let lo = 1e9, hi = 0;
      for (let b = -2; b <= 8; b += 2) for (let a = -4; a <= 4; a += 2) { const y = g.heightAt(X + x + a, Z + z + b); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const s = (hi - lo) * 10 + Math.hypot(x, z) * 0.2 + (lo < 64 ? 1e3 : 0);
      if (s < least) { least = s; best = [X + x, Z + z]; }
    }
    const [hx, hz] = best, y = g.heightAt(hx, hz) + 1;
    for (let b = -2; b <= 8; b++) for (let a = -4; a <= 5; a++) {
      for (let k = 0; k < 9; k++) if (w.getBlock(hx + a, y + k, hz + b) !== B.AIR) w.setBlock(hx + a, y + k, hz + b, B.AIR);
      for (let k = 1; k < 4 && !w.isSolidAt(hx + a, y - k, hz + b); k++) w.setBlock(hx + a, y - k, hz + b, k === 1 ? B.GRASS : B.DIRT);
    }
    for (let a = -1; a <= 2; a++) for (let k = -1; k <= 3; k++) if (a === -1 || a === 2 || k === -1 || k === 3) w.setBlock(hx + a, y + k, hz, B.COBBLE);
    w.setBlock(hx + 2, y + 1, hz, B.AIR); // (this one is yours to put in)
    for (const a of [-2, 3]) w.setBlock(hx + a, y + 3, hz, B.COBBLE);
    this.at = { x: hx, y, z: hz };
    p.pos = { x: hx + 1, y: y + 0.01, z: hz + 6.5 }; p.vel = { x: 0, y: 0, z: 0 }; p.yaw = 0; p.pitch = -0.04;
    p.inventory.add(B.COBBLE, 4); p.inventory.add(N.KINDLING, 2);
    p.inventory.onChange();
  }
  update(): void { /* the game does the rest */ }
  dispose(): void { /* nothing of its own */ }
}
