// Touch controls without a browser: stick zones, look filter, gyro axes, the
// button layout (defaults, moved, mirrored, on every screen size) and the
// generated pixel font file. Bundle with esbuild and run in Node.
import {
  stickState, LookFilter, LOCK_REACH, attitude, gyroTurn, placeControl, placeExtras, dropControl, controlShown, beltParts, placeBelt, cleanLayout,
  ControlId, Screen, Spot, TouchLayout,
} from '../../src/ui/touchMath';
import { buildPixelFont } from '../../src/ui/PixelFont';
import { textWidth } from '../../src/ui/Pixel';

let failed = 0;
const check = (name: string, ok: boolean, extra = ''): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`);
  if (!ok) failed++;
};
const near = (a: number, b: number, e = 1e-3): boolean => Math.abs(a - b) < e;

// --- stick
check('inside the dead zone nothing moves', stickState(4, -4, 50).axis === null);
const creep = stickState(0, -14, 50).axis!;
check('a light push creeps', creep.y > 0 && creep.y < 0.3, creep.y.toFixed(2));
const full = stickState(0, -50, 50);
check('the rim is full speed and sprints', near(full.axis!.y, 1) && full.sprint && !full.lock);
check('past the rim the speed stays 1', near(Math.hypot(stickState(80, -80, 50).axis!.x, stickState(80, -80, 50).axis!.y), 1));
check('sideways and back never sprint', !stickState(60, 0, 50).sprint && !stickState(0, 60, 50).sprint);
check('the run lock needs a long push straight up', stickState(0, -50 * LOCK_REACH, 50).lock && !stickState(-100, -100, 50).lock && !stickState(0, -100, 50).lock);

// --- look filter: whatever goes in comes out, only later
for (const smooth of [0, 0.3, 1]) {
  const f = new LookFilter();
  let out = 0, frames = 0;
  for (let i = 0; i < 10; i++) { f.push(2, 0, i * 16, 0); out += f.take(1 / 60, smooth)[0]; }
  while (frames++ < 120) out += f.take(1 / 60, smooth)[0];
  check(`smoothing ${smooth} loses no travel`, near(out, 20, 0.01), out.toFixed(3));
}
{
  const f = new LookFilter();
  f.push(5, 0, 0, 0);
  check('smoothing 0 is immediate', f.take(1 / 60, 0)[0] === 5);
  const slow = new LookFilter(), quick = new LookFilter();
  slow.push(1, 0, 0, 1); slow.push(1, 0, 16, 1);
  quick.push(40, 0, 0, 1); quick.push(40, 0, 16, 1);
  check('slow drags are linear, flicks go further', near(slow.take(1, 0)[0], 2) && quick.take(1, 0)[0] > 100);
  f.push(9, 9, 5, 0); f.clear();
  check('clear drops what was pending', f.take(1, 0)[0] === 0);
}

// --- gyro: a phone held upright in landscape (screen turned 90°), camera at the horizon
{
  // landscape, facing the player: beta 0, gamma -90
  const base = attitude(30, 0, -89), d = 2;
  const rad = Math.PI / 180;
  const left = gyroTurn(base, attitude(30 + d, 0, -89), 90);
  check('turning the phone left turns the view left', left.yaw > 0.9 * d * rad && Math.abs(left.pitch) < 0.2 * d * rad, JSON.stringify(left));
  const up = gyroTurn(base, attitude(30, 0, -89 - d), 90);
  const down = gyroTurn(base, attitude(30, 0, -89 + d), 90);
  check('tilting is pitch, and opposite ways differ', Math.abs(up.pitch) > 0.9 * d * rad && Math.sign(up.pitch) !== Math.sign(down.pitch) && Math.abs(up.yaw) < 0.2 * d * rad, JSON.stringify([up, down]));
  // tilting the screen's top towards the player looks up: in portrait that is beta going up
  const p = gyroTurn(attitude(0, 80, 0), attitude(0, 80 + d, 0), 0);
  check('portrait: raising beta looks up', near(p.pitch, d * rad, 1e-4) && near(p.yaw, 0, 1e-4), JSON.stringify(p));
  const same = gyroTurn(base, base, 90);
  check('no motion, no turn', near(same.yaw, 0) && near(same.pitch, 0));
}

// --- layout
const base = { touchSize: 1, leftHanded: false, attack: 'always' as 'rifts' | 'always' | 'never', actionButtons: false, swapButton: true, touchScheme: 'joystick' as const };
const IDS: ControlId[] = ['stick', 'dpad', 'jump', 'sneak', 'attack', 'use', 'swap', 'ctx', 'bar'];
const phone = (w: number, h: number, l = 0, r = 0, b = 0): Screen => ({ w, h, safe: { l, r, t: 0, b } });
const hit = (a: Spot, b: Spot): boolean => Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 - 1 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 - 1;
const SCREENS: [string, Screen][] = [
  ['844×390', phone(844, 390)], ['844×390 notch', phone(844, 390, 47, 47, 21)], ['667×375', phone(667, 375)],
  ['812×292', phone(812, 292)], ['1180×820', phone(1180, 820)], ['390×844 upright', phone(390, 844, 0, 0, 34)],
];
for (const [name, scr] of SCREENS) {
  for (const set of [base, { ...base, actionButtons: true }, { ...base, actionButtons: true, attack: 'rifts' as const }, { ...base, attack: 'rifts' as const }, { ...base, attack: 'never' as const }, { ...base, leftHanded: true }, { ...base, touchScheme: 'dpad' as const, touchSize: 1.15 }]) {
    const label = `${name}${set.actionButtons ? ' +attack/use' : ''}${set.attack === 'always' ? '' : ` attack ${set.attack}`}${set.leftHanded ? ' left-handed' : ''}${set.touchScheme === 'dpad' ? ' d-pad 115%' : ''}`;
    const shown = IDS.filter((id) => controlShown(id, set));
    const spots = shown.map((id) => [id, placeControl(id, scr, set, {}, id === 'bar' ? { w: 5 * 44 + 20, h: 44 } : undefined)] as const);
    const fight = IDS.filter((id) => controlShown(id, set, true) && id !== 'attack').map((id) => [id, placeControl(id, scr, set, {}, id === 'bar' ? { w: 5 * 44 + 20, h: 44 } : undefined, true)] as const);
    const off = spots.filter(([, p]) => p.cx - p.w / 2 < scr.safe.l || p.cx + p.w / 2 > scr.w - scr.safe.r || p.cy - p.h / 2 < 0 || p.cy + p.h / 2 > scr.h - scr.safe.b).map(([id]) => id);
    const clash: string[] = [];
    spots.forEach(([a, p], i) => spots.slice(i + 1).forEach(([b, q]) => { if (hit(p, q)) clash.push(`${a}×${b}`); }));
    check(`${label}: on screen, nothing overlaps`, !off.length && !clash.length, [...off, ...clash].join(' '));
    { // the rifts' two buttons
      const r = placeExtras(['dodge', 'craft', 'great'], scr, set, {}), two: [string, Spot][] = [['craft', r.craft!], ['dodge', r.dodge!], ['great', r.great!], ...(r.attack ? [['attack', r.attack] as [string, Spot]] : [])], bad: string[] = [];
      two.forEach(([a, p], i) => [...fight.filter(([b]) => b !== 'sneak' && b !== 'swap'), ...two.slice(i + 1)].forEach(([b, q]) => { const box = b === 'ctx' || b === 'bar' || b === 'dpad'; if (box ? hit(p, q) : Math.hypot(p.cx - q.cx, p.cy - q.cy) < (p.w + q.w) / 2) bad.push(`${a}×${b}`); }));
      const j = placeControl('jump', scr, set, {}), far = two.map(([, p]) => Math.round(Math.hypot(p.cx - j.cx, p.cy - j.cy)));
      check(`${label}: ability and dodge cover nothing and are near the thumb`, !bad.length && Math.max(far[0], far[1], far[2] - 60) < 215 * set.touchSize * (Math.min(scr.w, scr.h) >= 600 ? 1.35 : 1) && two.every(([, p]) => p.cx - p.w / 2 >= 0 && p.cx + p.w / 2 <= scr.w && p.cy - p.h / 2 >= 0), `${bad.join(' ')} ${far.join(',')} at ${two.map(([, p]) => `${p.cx.toFixed(0)},${p.cy.toFixed(0)}`).join(' ')}`);
    }
    if (Math.min(scr.w, scr.h) < 600 && scr.w > scr.h && !set.actionButtons && set.touchScheme === 'joystick') { // room for a thumb
      const r = placeExtras(['dodge', 'craft', 'great'], scr, set, {}), h = placeExtras(['power'], scr, set, {});
      const air = (l: [string, Spot][]): number => Math.min(...l.flatMap(([, p], i) => l.slice(i + 1).map(([, q]) => Math.max(Math.abs(p.cx - q.cx) - (p.w + q.w) / 2, Math.abs(p.cy - q.cy) - (p.h + q.h) / 2))));
      const round = (f: boolean): [string, Spot][] => (f ? fight : spots).filter(([id]) => id !== 'stick' && id !== 'bar' && (f || (id !== 'ctx' && id !== 'attack'))) as [string, Spot][];
      const a = air([...round(true), ...Object.entries(r)]), b = air([...round(false), ...Object.entries(h)]), least = scr.h < 300 ? 8 : 10, all = [...round(true), ...Object.entries(r), ...round(false), ...Object.entries(h)];
      check(`${label}: ${least} px of air between the thumb's buttons, none under 48`, a >= least - 0.5 && b >= least - 0.5 && all.every(([, p]) => Math.min(p.w, p.h) >= 47.9), `in a fight ${a.toFixed(1)}, at home ${b.toFixed(1)}; ${all.filter(([, p]) => Math.min(p.w, p.h) < 47.9).map(([id]) => id)}`);
    }
    const small = spots.filter(([, p]) => Math.min(p.w, p.h) < 40).map(([id]) => id);
    check(`${label}: targets are 40px or more`, !small.length, small.join(' '));
    const k = [0.8, 1, 1.25].map((v) => placeBelt(v, scr, set, {}).k);
    check(`${label}: the hotbar keeps a readable size beside them`, k.every((v, i) => v >= 0.56 && v <= [0.8, 1, 1.25][i]) && k[2] >= k[0] - 0.011, k.map((v) => v.toFixed(2)).join(' '));
  }
}
for (const [name, scr] of SCREENS) for (const leftHanded of [false, true]) { // Jump and Attack stay, and so does what is reached over them
  const set = { ...base, leftHanded }, h = placeExtras(['power'], scr, set, {}), r = placeExtras(['dodge', 'craft', 'great'], scr, set, {}), sneak = placeControl('sneak', scr, set, {}), swap = placeControl('swap', scr, set, {}), jump = placeControl('jump', scr, set, {});
  const same = (a: Spot, b: Spot): boolean => near(a.cx, b.cx, 0.6) && near(a.cy, b.cy, 0.6) && near(a.w, b.w, 0.6);
  const by = (a: Spot, b: Spot): boolean => near(a.cx, b.cx, 1) && near(a.cy, b.cy, 6);
  check(`${name}${leftHanded ? ' left-handed' : ''}: the same places at home and in a rift, Attack right over Jump and as large`, same(h.attack!, r.attack!) && by(sneak, r.craft!) && by(swap, r.dodge!) && (scr.h < 300 || by(h.power!, r.great!)) && same(jump, placeControl('jump', scr, set, {}, undefined, true)) && near(h.attack!.w, jump.w) && near(h.attack!.cx, jump.cx) && near(sneak.w, swap.w) && near(sneak.cx, swap.cx) && near(sneak.cy, jump.cy) && near(swap.cy, h.attack!.cy) && near(h.power!.cx, sneak.cx) && [sneak, h.power!, r.great!].every((p) => p.w < jump.w), JSON.stringify([h.attack, r.attack, sneak, r.craft, swap, r.dodge, h.power, r.great].map((p) => [p!.cx, p!.cy, p!.w].map(Math.round))));
}
// big buttons on small screens, and the jump button dragged to the top: still nothing covered
for (const [name, scr] of [['568×320', phone(568, 320)], ['640×300', phone(640, 300)], ['667×375', phone(667, 375)], ['844×390', phone(844, 390, 47, 47, 21)]] as [string, Screen][]) {
  for (const touchSize of [1, 1.3, 1.5]) for (const actionButtons of [false, true]) for (const leftHanded of [false, true]) for (const top of [false, true]) {
    const set = { ...base, touchSize, actionButtons, leftHanded }, layout: TouchLayout = top ? { jump: dropControl('jump', scr.w - 70, 50, 1, scr, false) } : {};
    const r = placeExtras(['dodge', 'craft', 'great'], scr, set, layout), two: [string, Spot][] = [['craft', r.craft!], ['dodge', r.dodge!], ['great', r.great!], ['attack', r.attack!]], bad: string[] = [];
    const spots = IDS.filter((id) => controlShown(id, set, true) && id !== 'attack').map((id) => [id, placeControl(id, scr, set, layout, id === 'bar' ? { w: 5 * 44 + 20, h: 44 } : undefined, true)] as [string, Spot]);
    two.forEach(([a, p], i) => [...spots.filter(([b]) => b !== 'sneak' && b !== 'swap'), ...two.slice(i + 1)].forEach(([b, q]) => { const box = b === 'ctx' || b === 'bar' || b === 'dpad'; if (box ? hit(p, q) : Math.hypot(p.cx - q.cx, p.cy - q.cy) < (p.w + q.w) / 2) bad.push(`${a}×${b}`); }));
    const off = two.filter(([, p]) => p.cx - p.w / 2 < 0 || p.cx + p.w / 2 > scr.w || p.cy - p.h / 2 < 0 || p.cy + p.h / 2 > scr.h).map(([a]) => a);
    if (bad.length || off.length || two.some(([, p]) => p.w < 44)) check(`${name} at ${touchSize * 100}%${actionButtons ? ' +attack/use' : ''}${leftHanded ? ' left-handed' : ''}${top ? ' jump on top' : ''}: ability and dodge are free`, false, [...bad, ...off].join(' ') + ' ' + two.map(([, p]) => `${p.cx.toFixed(0)},${p.cy.toFixed(0)},${p.w.toFixed(0)}`).join(' '));
  }
}
check('small screens, big buttons: looked at', true);
{
  const scr = phone(844, 390);
  const own: TouchLayout = { jump: dropControl('jump', 600, 200, 1.4, scr, false) };
  const p = placeControl('jump', scr, base, own);
  check('a dropped button stays where it was put', near(p.cx, 600, 1) && near(p.cy, 200, 1) && near(p.w, 72 * 1.4, 1));
  const q = placeControl('jump', phone(844, 330), base, own);
  check('…and keeps its distance to its corner when the bars take height', near(330 - q.cy, 390 - p.cy, 1));
  const m = placeControl('jump', scr, { ...base, leftHanded: true }, own);
  check('left-handed mirrors it', near(m.cx, 844 - 600, 1));
  const back = dropControl('jump', m.cx, m.cy, 1.4, scr, true);
  check('dropping in the mirrored layout round-trips', back.x === own.jump!.x && back.h === own.jump!.h);
  const far = placeControl('jump', phone(400, 300), base, { jump: { h: 'l', v: 't', x: 9999, y: -50, s: 1 } });
  check('a layout from another screen is pulled back on screen', far.cx <= 400 - 31 && far.cy >= 31);
  check('damaged saves are ignored', Object.keys(cleanLayout({ jump: { h: 'x' }, use: 3, sneak: { h: 'l', v: 'b', x: 1, y: 2, s: 99 } })).join() === 'sneak' && cleanLayout(null) !== null);
}

// --- the font file
{
  const f = buildPixelFont(), v = new DataView(f.buffer);
  const tables = new Map<string, [number, number]>();
  for (let i = 0; i < v.getUint16(4); i++) {
    const o = 12 + i * 16;
    tables.set(String.fromCharCode(...f.slice(o, o + 4)), [v.getUint32(o + 8), v.getUint32(o + 12)]);
  }
  check('font has every required table inside the file', ['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'].every((t) => {
    const e = tables.get(t); return !!e && e[0] % 4 === 0 && e[0] + e[1] <= f.length;
  }));
  const [cm] = tables.get('cmap')!, sub = cm + v.getUint32(cm + 8), n = v.getUint16(sub + 6) / 2;
  const glyphOf = (c: number): number => {
    for (let i = 0; i < n; i++) {
      const end = v.getUint16(sub + 14 + i * 2), start = v.getUint16(sub + 16 + n * 2 + i * 2);
      if (c <= end) return c >= start ? (c + v.getUint16(sub + 16 + n * 4 + i * 2)) & 0xffff : 0;
    }
    return 0;
  };
  const [hm] = tables.get('hmtx')!;
  const width = (s: string): number => [...s].reduce((w, c) => w + v.getUint16(hm + glyphOf(c.charCodeAt(0)) * 4), 0) / 128 - 1;
  const samples = ['Harocraft', 'Save and Quit', '0123456789%', 'Zz(…)✕→'];
  check('cmap and widths agree with the bitmap font', samples.every((s) => width(s) === textWidth(s)), samples.map((s) => `${width(s)}/${textWidth(s)}`).join(' '));
  check('unknown characters fall through to the next font', glyphOf('世'.charCodeAt(0)) === 0);
}

// real phones, with the browser's bars and the notch beside them: the block is one grid, and the belt and what stands on it cover nothing
for (const [name, w, h, side, b] of [['an iPhone in the browser', 812, 321, 50, 21], ['…from the home screen', 812, 375, 50, 21], ['a small one', 667, 331, 0, 0], ['a large one', 932, 376, 59, 21], ['…from the home screen', 932, 430, 59, 21], ['an Android', 915, 412, 0, 0], ['…in the browser', 800, 300, 24, 0], ['upright', 375, 635, 0, 0]] as [string, number, number, number, number][]) for (const leftHanded of [false, true]) for (const fight of [false, true]) {
  const scr = phone(w, h, side, side, b), set = { ...base, leftHanded }, belt = placeBelt(w > h ? 0.9 : Math.min(0.84, (w - 10) / 430), scr, set, {}, fight), mid = w / 2 + belt.x, low = h - b - 5;
  const all = { ...Object.fromEntries((['stick', 'jump', 'sneak', 'swap', 'ctx', 'bar'] as const).filter((id) => controlShown(id, set, fight)).map((id) => [id, placeControl(id, scr, set, {}, id === 'bar' ? { w: 240, h: 44 } : undefined, fight)])), ...placeExtras(fight ? ['dodge', 'craft', 'great'] : ['power'], scr, set, {}) } as Record<string, Spot>;
  if (w > h) { const m = 84; all.map = { cx: w - side - 8 - m / 2, cy: 8 + m / 2, w: m, h: m, s: 1 }; } // (the little map: style.css)
  const box = beltParts(leftHanded).map(([l, r, lo, hi, air]) => ({ air, cx: mid + (l + r) / 2 * belt.k, cy: low - (lo + hi) / 2 * belt.k, w: (r - l) * belt.k, h: (hi - lo) * belt.k })), list = Object.entries(all), bad: string[] = [];
  const gap = (p: { cx: number; cy: number; w: number; h: number }, q: typeof p): [number, number] => [Math.abs(p.cx - q.cx) - (p.w + q.w) / 2, Math.abs(p.cy - q.cy) - (p.h + q.h) / 2];
  list.forEach(([a, p], i) => { list.slice(i + 1).forEach(([c, q]) => { if (Math.max(...gap(p, q)) < 6) bad.push(`${a}×${c}`); });
    box.forEach((q, n) => { const [x, y] = gap({ ...p, w: 0, h: 0 }, q); if (a === 'stick' ? Math.hypot(Math.max(0, x), Math.max(0, y)) < p.w / 2 + 3 : Math.max(...gap(p, q)) < (q.air > 8 ? 23.5 : 3)) bad.push(`${a}×belt${n}`); }); });
  const J = all.jump, A = all.attack, low1 = fight ? all.craft : all.sneak, high1 = fight ? all.dodge : all.swap, top = fight ? all.great : all.power;
  const grid = near(J.cx, A.cx) && near(J.w, A.w) && A.cy < J.cy && near(low1.cy, J.cy) && near(high1.cy, A.cy) && near(low1.cx, high1.cx) && near(low1.w, high1.w) && near(top.cx, low1.cx) && near(J.cx, placeControl('jump', scr, set, {}, undefined, !fight).cx);
  check(`${name} ${w}×${h}${leftHanded ? ' left-handed' : ''}${fight ? ' in a rift' : ''}: one grid, nothing under anything`, grid && !bad.length && belt.k > 0.6, `${bad.join(' ')} belt ${belt.k.toFixed(2)} ${JSON.stringify(grid ? '' : all)}`);
}

// the thumb slides between Jump and Attack; what goes with each is no further than it rolls
{
  const scr = { w: 852, h: 393, safe: { l: 59, r: 59, t: 0, b: 21 } }, x = placeExtras(['dodge', 'craft', 'great'], scr, base, {}), jump = placeControl('jump', scr, base, {}), sneak = placeControl('sneak', scr, base, {}), swap = placeControl('swap', scr, base, {});
  const beside = (a: { cx: number; cy: number; w: number }, b: { cx: number; cy: number; w: number }): boolean => Math.abs(a.cy - b.cy) < 1 && b.cx - a.cx >= (a.w + b.w) / 2 + 10 && b.cx - a.cx < 92;
  check('Attack over Jump; the flip and Sneak beside Jump, the dodge and Swap beside Attack', x.attack!.cy < jump.cy && beside(x.craft!, jump) && beside(x.dodge!, x.attack!) && beside(sneak, jump) && beside(swap, x.attack!));
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
