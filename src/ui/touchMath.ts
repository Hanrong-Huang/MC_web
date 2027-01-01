// The arithmetic behind the touch controls, kept free of the DOM so it can be
// tested in Node: the stick, look smoothing and acceleration, gyro aiming, and
// where every on-screen control goes for a given screen.

import type { ControlSettings } from '../engine/ControlsSettings';

// --- stick ------------------------------------------------------------------------

/** stick dead zone, as a fraction of its throw */
export const DEAD = 0.16;
/** how far (in throws) the thumb must travel up to reach the run-lock mark */
export const LOCK_REACH = 2.5;

export interface StickState {
  /** analog strafe (right +) and forward, each -1..1; null inside the dead zone */
  axis: { x: number; y: number } | null;
  /** pushed to the rim, mostly forward */
  sprint: boolean;
  /** pushed on past the rim to the run-lock mark */
  lock: boolean;
}

/** Thumb travel (screen px, y down) on a stick with throw `r`. */
export function stickState(dx: number, dy: number, r: number): StickState {
  const reach = Math.hypot(dx, dy) / r;
  const m = Math.min(1, reach);
  if (m < DEAD) return { axis: null, sprint: false, lock: false };
  const k = Math.hypot(dx, dy) || 1;
  // rescale past the dead zone so a light push still creeps
  const s = Math.min(1, (m - DEAD) / (1 - DEAD));
  const forward = -dy > Math.abs(dx) * 0.9;
  return {
    axis: { x: dx / k * s, y: -dy / k * s },
    sprint: reach > 0.94 && forward,
    lock: reach >= LOCK_REACH && -dy > Math.abs(dx) * 1.6,
  };
}

// --- look -------------------------------------------------------------------------

/** Turns raw finger travel into camera travel: quick flicks go a little
 *  further, and the motion is spread over a few milliseconds so uneven touch
 *  sampling (60 Hz fingers on a 90/120 Hz screen) doesn't judder. */
export class LookFilter {
  private px = 0;
  private py = 0;
  private t = -1;

  /** `t` in ms. Returns what to apply right away when smoothing is off. */
  push(dx: number, dy: number, t: number, accel: number): void {
    const dt = this.t < 0 ? 16 : Math.max(4, Math.min(60, t - this.t));
    this.t = t;
    const speed = Math.hypot(dx, dy) / dt * 1000; // px per second
    const gain = 1 + accel * 1.2 * Math.max(0, Math.min(1, (speed - 350) / 1600));
    this.px += dx * gain;
    this.py += dy * gain;
  }

  /** Camera travel for a frame of `dt` seconds; `smooth` 0 releases it all. */
  take(dt: number, smooth: number): [number, number] {
    if (!this.px && !this.py) return [0, 0];
    const tau = smooth * 0.07;
    const k = tau < 0.002 ? 1 : 1 - Math.exp(-dt / tau);
    let x = this.px * k, y = this.py * k;
    if (Math.hypot(this.px - x, this.py - y) < 0.05) { x = this.px; y = this.py; }
    this.px -= x; this.py -= y;
    return [x, y];
  }

  clear(): void { this.px = 0; this.py = 0; this.t = -1; }
}

// --- gyro -------------------------------------------------------------------------

type Quat = [number, number, number, number]; // x y z w

/** Device attitude from DeviceOrientation angles (degrees; intrinsic Z-X'-Y''). */
export function attitude(alpha: number, beta: number, gamma: number): Quat {
  const h = Math.PI / 360;
  const [cx, cy, cz] = [Math.cos(beta * h), Math.cos(gamma * h), Math.cos(alpha * h)];
  const [sx, sy, sz] = [Math.sin(beta * h), Math.sin(gamma * h), Math.sin(alpha * h)];
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

/** How far the view should turn (radians; yaw + = left, pitch + = up) between
 *  two device attitudes, for a screen turned `angle` degrees. Working from the
 *  attitude rather than rotation rates avoids the browsers' disagreement about
 *  which axis is which. */
export function gyroTurn(a: Quat, b: Quat, angle: number): { yaw: number; pitch: number } {
  // a⁻¹·b: the turn as seen by the device itself
  const [ax, ay, az, aw] = [-a[0], -a[1], -a[2], a[3]];
  let x = aw * b[0] + ax * b[3] + ay * b[2] - az * b[1];
  let y = aw * b[1] - ax * b[2] + ay * b[3] + az * b[0];
  const z = aw * b[2] + ax * b[1] - ay * b[0] + az * b[3];
  const w = aw * b[3] - ax * b[0] - ay * b[1] - az * b[2];
  const s = Math.hypot(x, y, z);
  const k = s < 1e-6 ? 2 : 2 * Math.atan2(s, Math.abs(w)) / s * Math.sign(w || 1);
  x *= k; y *= k;
  const c = Math.cos(angle * Math.PI / 180), n = Math.sin(angle * Math.PI / 180);
  return { pitch: c * x - n * y, yaw: n * x + c * y };
}

// --- layout -----------------------------------------------------------------------

export type ControlId = 'stick' | 'dpad' | 'jump' | 'sneak' | 'attack' | 'use' | 'swap' | 'ctx' | 'bar';

/** A control the player moved: its centre as an offset from the nearest
 *  corner (so it stays put when the browser's bars come and go) and its scale.
 *  Saved for the right-handed layout; left-handed play mirrors it. */
export interface Placed { h: 'l' | 'r'; v: 't' | 'b'; x: number; y: number; s: number }
export type TouchLayout = Partial<Record<ControlId, Placed>>;

export interface Screen { w: number; h: number; safe: { l: number; r: number; t: number; b: number } }
export interface Spot { cx: number; cy: number; w: number; h: number; s: number }

type LayoutSettings = Pick<ControlSettings, 'touchSize' | 'leftHanded' | 'actionButtons' | 'attack' | 'touchScheme' | 'swapButton'>;

/** What fights stand on buttons of their own: R at home, and in a rift the dodge, the rift's right button and the great one. */
export type ExtraId = 'power' | 'dodge' | 'craft' | 'great';
interface Place { h: 'l' | 'r'; v: 't' | 'b'; x: number; y: number; w: number; hh: number }
/** THE table of a phone held sideways: every button's centre in px from its safe
 *  corner, and its size. Jump has the corner, is the largest and never moves. Without an
 *  Attack button Sneak (in a fight the dodge) lies to its left, what you can do over it,
 *  the great one on top: 16 px or more apart, clear of the hotbar and of what stands on
 *  it. Everything else (tablets,
 *  held upright, left-handed, small screens, Button Size, what the player moved) is
 *  worked out from this. */
export const PLACES: Record<ControlId | ExtraId, Place> = {
  stick: { h: 'l', v: 'b', x: 82, y: 84, w: 116, hh: 116 },
  dpad: { h: 'l', v: 'b', x: 88, y: 88, w: 144, hh: 144 },
  jump: { h: 'r', v: 'b', x: 58, y: 72, w: 76, hh: 76 },
  sneak: { h: 'r', v: 'b', x: 144, y: 92, w: 56, hh: 56 },
  dodge: { h: 'r', v: 'b', x: 142, y: 92, w: 60, hh: 60 }, // (the same button: held down it sneaks)
  swap: { h: 'r', v: 'b', x: 144, y: 160, w: 48, hh: 48 },
  power: { h: 'r', v: 'b', x: 58, y: 157, w: 62, hh: 62 },
  craft: { h: 'r', v: 'b', x: 58, y: 157, w: 62, hh: 62 },
  great: { h: 'r', v: 'b', x: 58, y: 246, w: 58, hh: 58 }, // (well away: no slip sets it off)
  attack: { h: 'r', v: 'b', x: 148, y: 100, w: 72, hh: 72 },
  use: { h: 'r', v: 'b', x: 58, y: 158, w: 64, hh: 64 },
  ctx: { h: 'r', v: 'b', x: 62, y: 150, w: 96, hh: 48 },
  bar: { h: 'l', v: 't', x: 118, y: 28, w: 220, hh: 44 },
};
type At = Partial<Record<ControlId | ExtraId, Partial<Place>>>;
/** With an Attack button: it lies where the thumb rests, beside Jump, and each of the two has one right over
 *  it. At home Sneak over Jump and Swap over Attack; in a rift what follows them in a fight, the flip over
 *  Jump and the dodge over Attack. Over those, further out, is the strong one: R at home, in a rift the great one. */
const ROUND: At = {
  sneak: { x: 58, y: 156, w: 60, hh: 60 }, swap: { x: 148, y: 178, w: 52, hh: 52 }, craft: { x: 58, y: 157 }, dodge: { x: 148, y: 182 },
  power: { x: 58, y: 244 }, great: { x: 58, y: 244 }, ctx: { x: 153, y: 243 },
};
/** Attack on the left, Use over it: Swap makes room. */
const BOTH: At = { ...ROUND, use: { x: 148, y: 182, w: 60, hh: 60 }, swap: { x: 224, y: 180 }, ctx: { x: 153, y: 252 } };
const USE: At = { power: { x: 58, y: 237 }, ctx: { x: 153, y: 234 } };
/** The mob button where a fight's buttons are up. */
const TALK: [Partial<Place>, Partial<Place>] = [{ x: 153, y: 254 }, { x: 153, y: 257 }];

/** Is there an Attack button now? (`fight`: inside a rift) */
export const attackShown = (set: Pick<ControlSettings, 'attack'>, fight: boolean): boolean => set.attack === 'always' || (fight && set.attack === 'rifts');

/** Is a control on screen with these settings? */
export function controlShown(id: ControlId, set: LayoutSettings, fight = false): boolean {
  if (fight && (id === 'sneak' || id === 'swap' || id === 'use')) return false; // (a dodge held down sneaks; nothing is built in there)
  if (id === 'stick') return set.touchScheme === 'joystick';
  if (id === 'dpad') return set.touchScheme === 'dpad';
  if (id === 'attack') return attackShown(set, fight);
  if (id === 'use') return set.actionButtons;
  if (id === 'swap') return set.swapButton;
  return true;
}

/** Where a control's centre goes and how big it is, clamped to the screen. */
export function placeControl(id: ControlId | ExtraId, scr: Screen, set: LayoutSettings, layout: TouchLayout, size?: { w: number; h: number }, fight = id === 'dodge' || id === 'craft' || id === 'great'): Spot {
  const own: Placed | undefined = layout[id as ControlId], hit = attackShown(set, fight), use = set.actionButtons && !fight;
  const d: Place = { ...PLACES[id], ...(hit ? use ? BOTH : ROUND : use ? USE : {})[id], ...(fight && id === 'ctx' ? TALK[+hit] : {}), ...(use && hit && id === 'swap' && scr.h > scr.w ? { x: 148, y: 322 } : {}) };
  // tablets get bigger buttons, spaced to match; the Button Size option scales both
  // (a narrow phone: the thumb's buttons draw together a little, so that the hotbar keeps its size)
  const room = scr.w - scr.safe.l - scr.safe.r, tight = own || d.h !== 'r' ? 1 : Math.max(0.84, Math.min(1, scr.w > scr.h ? room / 730 : set.touchScheme === 'dpad' ? room / 430 : 1));
  const base = (Math.min(scr.w, scr.h) >= 600 ? 1.2 : 1) * (id === 'bar' ? 1 : set.touchSize) * tight;
  const s = (own?.s ?? 1) * (id === 'bar' ? set.touchSize : 1), least = tight < 1 ? 48 * Math.min(1, set.touchSize) : 0;
  const w = (size?.w ?? Math.max(d.w * (id === 'bar' ? 1 : base), least)) * s, h = (size?.h ?? Math.max(d.hh * (id === 'bar' ? 1 : base), least)) * s;
  // held upright, the hotbar spans the bottom: lift the thumb controls over it
  const lift = scr.h > scr.w && (own?.v ?? d.v) === 'b' && !own ? 84 : 0;
  const a = own ?? { h: d.h, v: d.v, x: d.x * base, y: d.y * base };
  let cx = a.h === 'l' ? scr.safe.l + a.x : scr.w - scr.safe.r - a.x;
  let cy = a.v === 't' ? scr.safe.t + a.y : scr.h - scr.safe.b - a.y - lift;
  // the toolbar and the mob button hug their side whatever their width
  if (!own && id === 'bar') { cx = scr.safe.l + 8 + w / 2; cy = scr.safe.t + 6 + h / 2; }
  if (!own && id === 'ctx') cx = scr.w - scr.safe.r - (d.x - d.w / 2) * base - w / 2;
  if (set.leftHanded && id !== 'bar') cx = scr.w - cx + (scr.safe.l - scr.safe.r);
  // (left-handed on a very low screen it would reach the toolbar: past its end, then)
  if (!own && id === 'ctx' && set.leftHanded && scr.w > scr.h && cy - h / 2 < scr.safe.t + 54 * set.touchSize) cx = Math.max(cx, scr.safe.l + 264 * set.touchSize + w / 2);
  cx = Math.max(scr.safe.l + w / 2 + 2, Math.min(scr.w - scr.safe.r - w / 2 - 2, cx));
  cy = Math.max(scr.safe.t + h / 2 + 2, Math.min(scr.h - scr.safe.b - h / 2 - 2, cy));
  return { cx, cy, w, h, s };
}

/** The hotbar and what stands on it, on touch at scale 1: px from the middle of
 *  the screen and up from 5 px over its bottom edge (l, r, low, high). */
const BOTTOM: readonly (readonly [number, number, number, number])[] = [
  [-212, 212, -4, 54],   // the slots
  [216, 272, -3, 53],    // the bag
  [-208, 208, 55, 67],   // experience
  [-208, -42, 72, 110],  // hearts, armor
  [42, 208, 72, 110],    // hunger, air
];
/** The largest scale up to `want` at which the hotbar and its bars keep clear of
 *  the thumb controls. (Something of the player's own put right on it: as it was.) */
export function fitBottom(want: number, scr: Screen, set: LayoutSettings, layout: TouchLayout, dodge = false): number {
  const spots = IDS.filter((id) => id !== 'bar' && id !== 'ctx' && controlShown(id, set, dodge)).map((id) => {
    const p = placeControl(id, scr, set, layout), round = id === 'stick' ? 14 : 0; // (the corners of a round thing are free)
    return { ...p, w: p.w - round, h: p.h - round, round };
  });
  if (dodge) spots.push({ ...placeControl('dodge', scr, set, {}), round: 0 });
  const floor = scr.h - scr.safe.b - 5, mid = scr.w / 2;
  const clear = (k: number, ring: boolean): boolean => BOTTOM.every(([l, r, lo, hi]) => mid + r * k < scr.w && spots.every((p) => {
    const x = Math.max(mid + l * k - p.cx, p.cx - mid - r * k), y = Math.max(floor - hi * k - p.cy, p.cy - floor + lo * k);
    return x >= p.w / 2 || y >= p.h / 2 || (ring && !!p.round && Math.hypot(Math.max(0, x), Math.max(0, y)) >= (p.w + p.round) / 2);
  }));
  // (the stick is round: where nothing else fits, the bag may stand in its corner)
  for (const ring of [false, true]) for (let k = want; k >= 0.6; k -= 0.01) if (clear(k, ring)) return k;
  return want;
}

/** The buttons a fight adds (and Attack, if it is up), each at its place in the table, or at the nearest to it
 *  where it covers nothing, wherever the player put the others. The gap closes only where a screen is full. */
export function placeExtras(which: readonly ExtraId[], scr: Screen, set: LayoutSettings, layout: TouchLayout): Partial<Record<ExtraId | 'attack', Spot>> {
  const dodge = which.includes('dodge'), bar = fitBottom(1, scr, set, layout, dodge); // (nor the hotbar and what stands on it)
  const attack = attackShown(set, dodge) && !layout.attack;
  const floor = scr.h - scr.safe.b - 5, mid = scr.w / 2;
  // (at home the mob button moves up over what stands on Jump: Badge.ts)
  const taken = IDS.filter((id) => controlShown(id, set, dodge) && !(attack && id === 'attack') && (id !== 'ctx' || dodge || !!layout.ctx || set.actionButtons || attack)).map((id) => ({ ...placeControl(id, scr, set, layout, id === 'bar' ? { w: 5 * 44 + 20, h: 44 } : undefined, dodge), round: id === 'stick', wide: id === 'ctx' || id === 'bar' }));
  const free = (x: number, y: number, w: number, gap: number): boolean => x - w / 2 >= scr.safe.l + 4 && x + w / 2 <= scr.w - scr.safe.r - 4 && y - w / 2 >= scr.safe.t + 4 && y + w / 2 <= scr.h - scr.safe.b - 4 &&
    BOTTOM.every(([l, r, lo, hi]) => mid + r * bar <= x - w / 2 || mid + l * bar >= x + w / 2 || floor - lo * bar <= y - w / 2 || floor - hi * bar >= y + w / 2) &&
    taken.every((t) => (t.round ? Math.hypot(t.cx - x, t.cy - y) >= (t.w + w) / 2 + gap : Math.abs(t.cx - x) >= (t.w + w) / 2 + (t.wide ? 8 : gap) - 0.5 || Math.abs(t.cy - y) >= (t.h + w) / 2 + (t.wide ? 8 : gap) - 0.5));
  const out: Partial<Record<ExtraId | 'attack', Spot>> = {};
  for (const id of attack ? ['attack' as const, ...which] : which) {
    const p = placeControl(id, scr, set, {}, undefined, dodge);
    let best = { x: p.cx, y: p.cy, w: p.w }, d = Infinity;
    // (rather higher or lower than far over the picture, and rather a little smaller than far from its place)
    if (free(p.cx, p.cy, p.w, 12)) d = 0;
    else look: for (const far of [40 * 40, 215 * 215]) { d = Infinity; for (const k of [p.w, Math.max(48, p.w * 0.9), Math.max(48, p.w * 0.8), 48]) for (const gap of [16, 12, 10, 8]) {
      for (let dy = -400; dy <= 400; dy += 4) for (let dx = -400; dx <= 400; dx += 4) { const c = dx * dx * 1.3 + dy * dy; if (c < d && free(p.cx + dx, p.cy + dy, k, gap)) { d = c; best = { x: p.cx + dx, y: p.cy + dy, w: k }; } }
      if (d < far) break look;
    } }
    const s: Spot = { cx: best.x, cy: best.y, w: best.w, h: best.w, s: 1 };
    taken.push({ ...s, round: false, wide: false }); out[id] = s;
  }
  return out;
}

/** Record a control dropped with its centre at (cx, cy). */
export function dropControl(id: ControlId, cx: number, cy: number, s: number, scr: Screen, leftHanded: boolean): Placed {
  if (leftHanded && id !== 'bar') cx = scr.w - cx + (scr.safe.l - scr.safe.r);
  const h = cx < scr.w / 2 ? 'l' : 'r', v = cy < scr.h / 2 ? 't' : 'b';
  return {
    h, v, s: Math.max(0.6, Math.min(1.8, s)),
    x: Math.round(h === 'l' ? cx - scr.safe.l : scr.w - scr.safe.r - cx),
    y: Math.round(v === 't' ? cy - scr.safe.t : scr.h - scr.safe.b - cy),
  };
}

const LAYOUT_KEY = 'voxelcraft-touch-layout';
const IDS: ControlId[] = ['stick', 'dpad', 'jump', 'sneak', 'attack', 'use', 'swap', 'ctx', 'bar'];
let cached: TouchLayout | null = null;
const listeners = new Set<() => void>();

/** Keep only well-formed entries (the file could be hand-edited or from a newer version). */
export function cleanLayout(raw: unknown): TouchLayout {
  const out: TouchLayout = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of IDS) {
    const p = (raw as Record<string, Partial<Placed> | undefined>)[id];
    if (!p || (p.h !== 'l' && p.h !== 'r') || (p.v !== 't' && p.v !== 'b')) continue;
    if (![p.x, p.y, p.s].every((n) => typeof n === 'number' && isFinite(n))) continue;
    out[id] = { h: p.h, v: p.v, x: p.x!, y: p.y!, s: Math.max(0.6, Math.min(1.8, p.s!)) };
  }
  return out;
}

export function getTouchLayout(): TouchLayout {
  if (!cached) {
    try { cached = cleanLayout(JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}')); } catch { cached = {}; }
  }
  return cached;
}

export function setTouchLayout(l: TouchLayout): void {
  cached = cleanLayout(l);
  try {
    if (Object.keys(cached).length) localStorage.setItem(LAYOUT_KEY, JSON.stringify(cached));
    else localStorage.removeItem(LAYOUT_KEY);
  } catch { /* storage blocked */ }
  for (const fn of [...listeners]) fn();
}

export function onTouchLayout(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

let probe: HTMLElement | null = null;
/** The screen and its safe area (notch, home bar), read through CSS env(). */
export function readScreen(): Screen {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(probe);
  }
  const c = getComputedStyle(probe);
  const n = (v: string): number => parseFloat(v) || 0;
  return {
    w: window.innerWidth, h: window.innerHeight,
    safe: { l: n(c.paddingLeft), r: n(c.paddingRight), t: n(c.paddingTop), b: n(c.paddingBottom) },
  };
}
