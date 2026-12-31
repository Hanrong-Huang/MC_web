// Blows: early clicks are kept, a held button goes on, cows are spared (src/engine/Strike.ts)
import { Strike, RAISE } from '../../src/engine/Strike';
import { I, attackCooldown } from '../../src/engine/Blocks';

let bad = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${ok ? '' : JSON.stringify(x)}`); };
const foe = { kind: 'zombie', dead: false, stopT: 0, pos: { x: 0, y: 0, z: -2 }, box: { w: 0.6, h: 1.9 } }, cow = { ...foe, kind: 'cow' };
let held: number = I.IRON_SWORD;
let there: typeof foe | null = foe, blows = 0;
const cd = attackCooldown(I.IRON_SWORD);
const p = {
  pos: { x: 0, y: 0, z: 0 }, view: { step: 0, land: 0, hurt: null, glide: false } as { hit?: number }, attackTimer: 10, riding: null, sprinting: false, target: null, wall: 9, walled: (_: unknown, dist: number) => p.wall < dist,
  heldId: () => held, attackCharge: () => Math.max(0, Math.min(1, p.attackTimer / attackCooldown(held))), eyeHeight: () => 1.6, aimDir: () => ({ x: 0, y: 0, z: -1 }),
  onLeftClick: () => { if (s.early()) return; const charge = p.attackCharge(); p.attackTimer = 0; const hit = s.aim(p.aimDir()); if (!hit) { s.missed(); return; } s.met(); s.landed(hit.entity, charge, false, p.aimDir()); blows++; last = charge; },
};
let last = 0;
const ent = { raycastMobs: (...a: unknown[]) => (there && (!a[8] || (a[8] as (e: unknown) => boolean)(there)) ? { entity: there, dist: 1.7 } : null), isFoe: (e: { kind: string }) => e.kind === 'zombie' };
const s = new Strike(p as never, ent as never);
const run = (secs: number, down = false): void => { for (let t = 0; t < secs; t += 1 / 60) { p.attackTimer += 1 / 60; s.update(1 / 60, down, true); } };

p.onLeftClick(); check('a ready blow lands at once', blows === 1 && last === 1);
check('what is hit stands still for a blink', foe.stopT > 0 && foe.stopT < 0.12, foe.stopT);
check('the view answers', (p.view.hit ?? 0) > 0);
run(0.05); p.onLeftClick(); check('far too early: not yet', blows === 1 && p.attackTimer > 0);
run(cd - 0.1); check('still not', blows === 1); run(0.15); check('and then it comes, at full strength', blows === 2 && last === 1, [blows, last]);
run(2); check('once', blows === 2, blows);
run(cd * 3.5, true); check('held down it goes on', blows >= 5 && last === 1, blows);
there = cow; run(2); const b0 = blows; p.onLeftClick(); run(cd * 4, true); check('but not at a cow', blows === b0 + 1, blows - b0); check('and the ground is left alone meanwhile', s.fighting); run(0.05); check('until the button is let go', !s.fighting);
there = null; run(2); p.onLeftClick(); check('a blow at the air is soon ready again', cd - p.attackTimer < 0.3 && cd - p.attackTimer > 0.2, p.attackTimer);
// --- what the review found
const axe = I.IRON_AXE, cdA = attackCooldown(axe), wolf = { ...foe, kind: 'wolf' };
held = axe; there = foe; run(3); p.onLeftClick(); run(0.2); there = null; p.onLeftClick();
check('a swing at the air takes nothing off an axe\'s wait', Math.abs(cdA - 0.2 - (cdA - p.attackTimer)) < 0.03, cdA - p.attackTimer);
there = foe; run(3); p.onLeftClick(); run(0.3); p.onLeftClick(); foe.dead = true; there = wolf; let b1 = blows; run(3); check('its foe gone, the waiting blow spares the wolf behind it', blows === b1, blows - b1); foe.dead = false;
there = foe; run(3); p.onLeftClick(); run(0.3); p.onLeftClick(); foe.pos = { x: 5, y: 0, z: 0 }; there = wolf; b1 = blows; run(3); check('and when it has walked off', blows === b1); foe.pos = { x: 0, y: 0, z: -2 };
const dig = (secs: number): void => { for (let t = 0; t < secs; t += 1 / 60) { p.attackTimer += 1 / 60; s.update(1 / 60, true, true, true); } };
run(3); there = null; p.onLeftClick(); dig(0.5); there = foe; b1 = blows; dig(3); check('digging stays digging when a foe walks by', blows === b1 && s.digging && !s.fighting, blows - b1);
run(0.1); p.onLeftClick(); check('a new press is for the foe', blows === b1 + 1 && s.fighting);
run(0.4); p.onLeftClick(); b1 = blows; s.drop(); run(3); check('a pause forgets the waiting blow', blows === b1);
p.onLeftClick(); run(0.3); p.onLeftClick(); b1 = blows; for (let i = 0; i < 90; i++) { p.attackTimer += 1 / 60; s.update(1 / 60, true, false); } check('a raised shield holds the arm back', blows === b1); run(0.1);
run(3); p.onLeftClick(); const before = cdA - p.attackTimer; held = I.IRON_SWORD; s.changed(before); held = axe; s.changed(attackCooldown(I.IRON_SWORD) - p.attackTimer); check('swapping to and fro saves nothing', cdA - p.attackTimer >= cdA - 0.01, cdA - p.attackTimer);
run(3); s.changed(-1); check('a new weapon is soon up', Math.abs(cdA - p.attackTimer - RAISE) < 0.01); b1 = blows; p.onLeftClick(); check('and a click right after it', blows === b1); run(RAISE + 0.05); check('isn\'t lost', blows === b1 + 1 && last === 1, blows - b1);
held = axe; there = wolf; run(3); p.onLeftClick(); run(0.3); p.wall = 1; p.onLeftClick(); p.wall = 9; b1 = blows; run(3); check('a press on a block in front of a pet is not kept for the pet', blows === b1, blows - b1);
there = foe; run(3); p.onLeftClick(); run(0.3); p.onLeftClick(); p.wall = 1; p.target = { dist: 1 } as never; b1 = blows; run(3); check('nor does a waiting blow go through a wall', blows === b1, blows - b1); p.wall = 9; p.target = null;
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
