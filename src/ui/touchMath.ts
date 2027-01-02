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
type Any = ControlId | ExtraId;
/** What has a place of its own on the other side and at the top: centres from the safe corner, and sizes. */
const ASIDE = {
  stick: { h: 'l', v: 'b', x: 82, y: 84, w: 116, hh: 116 },
  dpad: { h: 'l', v: 'b', x: 88, y: 88, w: 144, hh: 144 },
  bar: { h: 'l', v: 't', x: 118, y: 28, w: 220, hh: 44 },
} as const;
/** THE block under the right thumb, on every screen: one grid from the safe corner. In the outer column Attack
 *  right over Jump, equally large, so the thumb only slides up and down; beside each, level with it, what goes with it:
 *  Swap (in a rift the dodge) beside Attack, Sneak (in a rift its ability) beside Jump. Over those the strong one, where
 *  no slide ends; beyond them what you can do with a mob. Only its scale ever changes. The hotbar and what stands on it
 *  make room for it, never the other way round. */
const BIG = 72, MID = 58, TOP = 54, GAP = 12, EDGE = 12, LOW = 8;
/** column and row of a button of the block, and which of the sizes it has */
function cell(id: Any, hit: boolean, use: boolean): [number, number, number] | null {
  switch (id) {
    case 'jump': return [0, 0, BIG];
    case 'attack': return [0, 1, BIG];
    case 'sneak': case 'craft': return [1, 0, MID];
    case 'dodge': return [1, 1, MID];
    case 'use': return hit ? [1, 1, MID] : [0, 1, BIG];
    case 'swap': return hit && use ? [1, 2, TOP] : [1, 1, MID];
    case 'power': case 'great': return [hit && use ? 2 : 1, 2, TOP];
    default: return null;
  }
}
/** The stick is as large as Button Size asks for, and leaves the larger part of the screen to the rest. */
const stickScale = (scr: Screen, set: LayoutSettings): number => Math.min((Math.min(scr.w, scr.h) >= 600 ? 1.2 : 1) * set.touchSize, (scr.w - scr.safe.l - scr.safe.r) * (scr.w > scr.h ? 0.3 : 0.5) / 140);
/** How large the block is drawn: bigger on tablets, as large as Button Size asks for, and no larger than lets it
 *  stand under the map with the hotbar beside it. */
function blockScale(scr: Screen, set: LayoutSettings): number {
  const wide = scr.w > scr.h, want = (Math.min(scr.w, scr.h) >= 600 ? 1.2 : 1) * set.touchSize;
  const room = scr.w - scr.safe.l - scr.safe.r, pad = (set.touchScheme === 'dpad' ? 160 : 140) * stickScale(scr, set);
  const high = (scr.h - scr.safe.t - scr.safe.b - 70) / (LOW + 1.5 * BIG + MID / 2 + TOP + 2 * GAP), broad = EDGE + BIG + GAP + MID;
  return Math.min(want, wide ? Math.min(high, Math.max(0.84, (room - pad - 300) / broad)) : (room - pad - 8) / broad);
}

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
export function placeControl(id: Any, scr: Screen, set: LayoutSettings, layout: TouchLayout, size?: { w: number; h: number }, fight = id === 'dodge' || id === 'craft' || id === 'great'): Spot {
  const own: Placed | undefined = layout[id as ControlId], hit = attackShown(set, fight), use = set.actionButtons && !fight;
  const k = blockScale(scr, set), base = (Math.min(scr.w, scr.h) >= 600 ? 1.2 : 1) * set.touchSize, of = id === 'stick' || id === 'dpad' ? stickScale(scr, set) : base, at = cell(id, hit, use);
  const side = id === 'stick' || id === 'dpad' || id === 'bar' ? ASIDE[id] : null, s = (own?.s ?? 1) * (id === 'bar' ? set.touchSize : 1);
  // (nothing to press is under 48 px, unless smaller buttons were asked for)
  const px = (v: number): number => Math.max(v * k, 48 * Math.min(1, set.touchSize)), gap = GAP * Math.min(1, k);
  const col = (c: number): number => EDGE + (c === 0 ? px(BIG) / 2 : px(BIG) + gap + px(MID) / 2 + (c - 1) * (px(MID) + gap));
  const row = (r: number): number => LOW + px(BIG) / 2 + (r === 0 ? 0 : px(BIG) + gap + (r === 1 ? 0 : px(MID) / 2 + gap + px(TOP) / 2));
  const w = (size?.w ?? (side ? side.w * (id === 'bar' ? 1 : own ? base : of) : id === 'ctx' ? 96 * (own ? base : k) : own ? at![2] * base : px(at![2]))) * s;
  const h = (size?.h ?? (side ? side.hh * (id === 'bar' ? 1 : own ? base : of) : id === 'ctx' ? own ? 48 * base : px(48) : own ? at![2] * base : px(at![2]))) * s;
  // held upright, the hotbar spans the bottom: lift the thumb controls over it
  const lift = scr.h > scr.w && (own?.v ?? side?.v ?? 'b') === 'b' && !own ? 124 : 0;
  // (the mob button beyond the block, level with the strong one and well over the bag; held upright, where the stick is near, over it)
  const up = scr.h > scr.w;
  const a = own ?? (side ? { h: side.h, v: side.v, x: side.x * of, y: side.y * of }
    : { h: 'r', v: 'b', x: at ? col(at[0]) : (up ? EDGE : col(2) - px(MID) / 2) + w / 2, y: at ? row(at[1]) : up ? row(2) + px(TOP) / 2 + gap + h / 2 : row(2) });
  let cx = a.h === 'l' ? scr.safe.l + a.x : scr.w - scr.safe.r - a.x;
  let cy = a.v === 't' ? scr.safe.t + a.y : scr.h - scr.safe.b - a.y - lift;
  // the toolbar hugs its corner whatever its width
  if (!own && id === 'bar') { cx = scr.safe.l + 8 + w / 2; cy = scr.safe.t + 6 + h / 2; }
  if (set.leftHanded && id !== 'bar') cx = scr.w - cx + (scr.safe.l - scr.safe.r);
  // (left-handed on a very low screen it would reach the toolbar: past its end, then)
  if (!own && id === 'ctx' && set.leftHanded && scr.w > scr.h && cy - h / 2 < scr.safe.t + 54 * set.touchSize) cx = Math.max(cx, scr.safe.l + 264 * set.touchSize + w / 2);
  cx = Math.max(scr.safe.l + w / 2 + 2, Math.min(scr.w - scr.safe.r - w / 2 - 2, cx));
  cy = Math.max(scr.safe.t + h / 2 + 2, Math.min(scr.h - scr.safe.b - h / 2 - 2, cy));
  return { cx, cy, w, h, s };
}

/** The belt, what stands on it, and the bag, on touch at scale 1: px from its middle and up from 5 px over the
 *  screen's bottom edge (l, r, low, high), and the air each needs to a thumb's control. Mirrored for left-handers:
 *  what is only looked at stands away from the buttons, the bag at the end toward them, well clear of them. */
export const beltParts = (leftHanded: boolean): [number, number, number, number, number][] => ([
  [-222, 222, -1, 55, 8],    // nine slots
  [-222, 222, 55, 72, 8],    // experience
  [-208, 64, 72, 128, 8],    // health, armour, food, breath
  [162, 222, 72, 128, 25],   // the bag
] as [number, number, number, number, number][]).map(([l, r, lo, hi, air]) => (leftHanded ? [-r, -l, lo, hi, air] : [l, r, lo, hi, air]));
/** Where the belt goes: as large as it can be up to `want`, and as near the middle, clear of the thumbs'
 *  controls. (Something of the player's own put right on it: as it was.) */
export function placeBelt(want: number, scr: Screen, set: LayoutSettings, layout: TouchLayout, fight = false): { k: number; x: number } {
  const spots = IDS.filter((id) => id !== 'bar' && id !== 'ctx' && controlShown(id, set, fight)).map((id) => ({ ...placeControl(id, scr, set, layout, undefined, fight), round: id === 'stick' }));
  if (fight) for (const id of ['craft', 'dodge'] as const) spots.push({ ...placeControl(id, scr, set, {}), round: false });
  const floor = scr.h - scr.safe.b - 5, mid = scr.w / 2;
  const parts = beltParts(set.leftHanded), clear = (k: number, m: number): boolean => parts.every(([l, r, lo, hi, air]) => m + l * k >= Math.min(scr.safe.l + 4, mid - 1) && m + r * k <= scr.w - scr.safe.r - 4 && spots.every((p) => {
    const x = Math.max(m + l * k - p.cx, p.cx - m - r * k, 0), y = Math.max(floor - hi * k - p.cy, p.cy - floor + lo * k, 0);
    return p.round ? Math.hypot(x, y) >= p.w / 2 + 4 : x >= p.w / 2 + air || y >= p.h / 2 + (air > 8 ? air : 4);
  }));
  for (let k = want; k >= 0.56; k -= 0.01) for (let d = 0; d <= (scr.w > scr.h ? 150 : 0); d += 2) for (const x of d ? [-d, d] : [0]) if (clear(k, mid + x)) return { k, x };
  if (Object.keys(layout).length || scr.h > scr.w) return { k: want, x: 0 };
  // (a tiny screen and big buttons: small, and right beside Attack)
  const edge = Math.min(...spots.filter((p) => !p.round && p.cx > mid === !set.leftHanded).map((p) => (p.cx - mid) * (set.leftHanded ? -1 : 1) - p.w / 2)), x = (edge - 25 - 222 * 0.56) * (set.leftHanded ? -1 : 1);
  return { k: 0.56, x: Math.round(x) };
}

/** The buttons a fight adds (and Attack, if it is up): each at its place in the block. Only where the player has put
 *  something else there, at the nearest to it where it covers nothing. */
export function placeExtras(which: readonly ExtraId[], scr: Screen, set: LayoutSettings, layout: TouchLayout): Partial<Record<ExtraId | 'attack', Spot>> {
  const dodge = which.includes('dodge'), attack = attackShown(set, dodge) && !layout.attack, out: Partial<Record<ExtraId | 'attack', Spot>> = {};
  const list: readonly (ExtraId | 'attack')[] = attack ? ['attack', ...which] : which;
  if (!Object.keys(layout).some((id) => id !== 'bar' && controlShown(id as ControlId, set, dodge))) { for (const id of list) out[id] = placeControl(id, scr, set, {}, undefined, dodge); return out; }
  const belt = placeBelt(1, scr, set, layout, dodge), floor = scr.h - scr.safe.b - 5, mid = scr.w / 2 + belt.x;
  // (at home the mob button moves up over what stands on Jump: Badge.ts)
  const taken = IDS.filter((id) => controlShown(id, set, dodge) && !(attack && id === 'attack') && (id !== 'ctx' || dodge || !!layout.ctx || set.actionButtons || attack)).map((id) => ({ ...placeControl(id, scr, set, layout, id === 'bar' ? { w: 5 * 44 + 20, h: 44 } : undefined, dodge), round: id === 'stick', wide: id === 'ctx' || id === 'bar' }));
  const free = (x: number, y: number, w: number, gap: number): boolean => x - w / 2 >= scr.safe.l + 4 && x + w / 2 <= scr.w - scr.safe.r - 4 && y - w / 2 >= scr.safe.t + 4 && y + w / 2 <= scr.h - scr.safe.b - 4 &&
    beltParts(set.leftHanded).every(([l, r, lo, hi]) => mid + r * belt.k <= x - w / 2 || mid + l * belt.k >= x + w / 2 || floor - lo * belt.k <= y - w / 2 || floor - hi * belt.k >= y + w / 2) &&
    taken.every((t) => (t.round ? Math.hypot(t.cx - x, t.cy - y) >= (t.w + w) / 2 + gap : Math.abs(t.cx - x) >= (t.w + w) / 2 + (t.wide ? 8 : gap) - 0.5 || Math.abs(t.cy - y) >= (t.h + w) / 2 + (t.wide ? 8 : gap) - 0.5));
  for (const id of list) {
    const p = placeControl(id, scr, set, {}, undefined, dodge);
    let best = { x: p.cx, y: p.cy, w: p.w }, d = Infinity;
    // (rather higher or lower than far over the picture, and rather a little smaller than far from its place)
    if (free(p.cx, p.cy, p.w, 8)) d = 0;
    else look: for (const far of [40 * 40, 215 * 215]) { d = Infinity; for (const k of [p.w, Math.max(48, p.w * 0.9), Math.max(48, p.w * 0.8), 48]) for (const gap of [12, 10, 8]) {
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

const LAYOUT_KEY = 'harocraft-touch-layout';
/** Buttons moved before they stood on one grid: kept, and brought back in the layout editor when asked for. */
const LAYOUT_BEFORE = 'voxelcraft-touch-layout';
export function layoutBefore(): TouchLayout | null {
  try { const l = cleanLayout(JSON.parse(localStorage.getItem(LAYOUT_BEFORE) ?? '{}')); return Object.keys(l).length ? l : null; } catch { return null; }
}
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
/** The screen and its safe area (notch, home bar), as the style sheet has them from env(). */
export function readScreen(): Screen {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;' +
      'padding:var(--st,0px) var(--sr,0px) var(--sb,0px) var(--sl,0px)';
    document.body.appendChild(probe);
  }
  const c = getComputedStyle(probe);
  const n = (v: string): number => parseFloat(v) || 0;
  return {
    w: window.innerWidth, h: window.innerHeight,
    safe: { l: n(c.paddingLeft), r: n(c.paddingRight), t: n(c.paddingTop), b: n(c.paddingBottom) },
  };
}
