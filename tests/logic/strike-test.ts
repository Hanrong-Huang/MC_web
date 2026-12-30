// Blows: early clicks are kept, a held button goes on, cows are spared (src/engine/Strike.ts)
import { Strike, EARLY } from '../../src/engine/Strike';
import { I, attackCooldown } from '../../src/engine/Blocks';

let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${ok ? '' : JSON.stringify(x)}`); };
const foe = { kind: 'zombie', dead: false, stopT: 0, pos: { x: 0, y: 0, z: -2 }, box: { w: 0.6, h: 1.9 } }, cow = { ...foe, kind: 'cow' };
let there: typeof foe | null = foe, blows = 0;
const cd = attackCooldown(I.IRON_SWORD);
const p = {
  pos: { x: 0, y: 0, z: 0 }, view: { step: 0, land: 0, hurt: null, glide: false } as { hit?: number }, attackTimer: 10, riding: null, sprinting: false, target: null,
  heldId: () => I.IRON_SWORD, attackCharge: () => Math.min(1, p.attackTimer / cd), eyeHeight: () => 1.6, aimDir: () => ({ x: 0, y: 0, z: -1 }),
  onLeftClick: () => { if (s.early()) return; const charge = p.attackCharge(); p.attackTimer = 0; const hit = s.aim(p.aimDir()); if (!hit) { s.missed(); return; } s.landed(hit.entity, charge, false, p.aimDir()); blows++; last = charge; },
};
let last = 0;
const ent = { raycastMobs: (...a: unknown[]) => (there && (!a[8] || (a[8] as (e: unknown) => boolean)(there)) ? { entity: there, dist: 1.7 } : null), isFoe: (e: { kind: string }) => e.kind === 'zombie' };
const s = new Strike(p as never, ent as never);
const run = (secs: number, down = false): void => { for (let t = 0; t < secs; t += 1 / 60) { p.attackTimer += 1 / 60; s.update(1 / 60, down, true); } };

p.onLeftClick(); check('a ready blow lands at once', blows === 1 && last === 1);
check('what is hit stands still for a blink', foe.stopT > 0 && foe.stopT < 0.12, foe.stopT);
check('the view answers', (p.view.hit ?? 0) > 0);
run(0.05); p.onLeftClick(); check('far too early: nothing is wasted', blows === 1 && p.attackTimer > 0);
run(cd - EARLY); p.onLeftClick(); check('a little early: not yet', blows === 1); run(EARLY); check('and then it comes, at full strength', blows === 2 && last === 1, [blows, last]);
run(2); check('once', blows === 2, blows);
run(cd * 3.5, true); check('held down it goes on', blows >= 5 && last === 1, blows);
there = cow; run(2); const b0 = blows; p.onLeftClick(); run(cd * 4, true); check('but not at a cow', blows === b0 + 1, blows - b0); check('and the ground is left alone meanwhile', s.fighting); run(0.05); check('until the button is let go', !s.fighting);
there = null; run(2); p.onLeftClick(); check('a blow at the air is soon ready again', cd - p.attackTimer < 0.3 && cd - p.attackTimer > 0.2, p.attackTimer);
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
