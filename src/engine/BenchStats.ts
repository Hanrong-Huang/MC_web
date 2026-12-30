// The Speed Test's figures and its list of settings, kept apart from the page
// and the 3D view so they can be tested on their own.

import { m, type Msg } from '../i18n/msg';

export interface FrameStats {
  /** frames shown per second, over the whole stretch */
  fps: number;
  /** the slowest hundredth of the frames, as a rate: what a stutter feels like */
  low: number;
  /** ms of the longest frame */
  worst: number;
}

/** Figures for the first `n` frame lengths (ms) in `ms`. The slowest hundredth
 *  is averaged, at least one frame of it. */
export function frameStats(ms: ArrayLike<number>, n = ms.length): FrameStats {
  if (n <= 0) return { fps: 0, low: 0, worst: 0 };
  const sorted = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) { sorted[i] = ms[i]; sum += ms[i]; }
  sorted.sort();
  const k = Math.max(1, Math.round(n / 100));
  let slow = 0;
  for (let i = n - k; i < n; i++) slow += sorted[i];
  return { fps: sum > 0 ? n * 1000 / sum : 0, low: slow > 0 ? k * 1000 / slow : 0, worst: sorted[n - 1] };
}

/** The screen's refresh rate from the gaps between idle frames (ms). */
export function refreshRate(gaps: readonly number[]): number {
  const s = gaps.filter((g) => g > 2 && g < 200).sort((a, b) => a - b);
  if (!s.length) return 0;
  const hz = 1000 / s[s.length >> 1];
  for (const k of [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240]) if (Math.abs(hz - k) < k * 0.05) return k;
  return Math.round(hz);
}

/** Capped at half speed: an iPhone in Low Power Mode, or a battery saver. */
export const halved = (hz: number): boolean => hz > 0 && hz < 40;

// --- what is tested -----------------------------------------------------------------

/** One way to draw the scene. */
export interface Look {
  shadows: 0 | 1 | 2;
  /** glow, colour grading, light shafts */
  post: boolean;
  /** relief and shine on surfaces */
  materials: boolean;
  /** edge smoothing in the effects' target */
  smooth: boolean;
  /** share of the full resolution; 0 = the automatic resolution decides */
  scale: number;
  /** chunks */
  view: number;
}
export interface Step {
  id: string; name: Msg; look: Look;
  /** seconds before counting starts, and seconds counted */
  settle: number; count: number;
}
/** What this build can switch. */
export interface Can { materials: boolean; smooth: boolean; /** this device smooths edges unless told otherwise */ smoothed: boolean }

const VIEW = 8;
const SETTLE = 1, COUNT = 4;

/** Everything the test runs through, without what this build doesn't have. */
export function steps(can: Can, farView: number): Step[] {
  const off: Look = { shadows: 0, post: false, materials: false, smooth: false, scale: 1, view: VIEW };
  const all: Look = { shadows: 2, post: true, materials: true, smooth: can.smoothed, scale: 1, view: VIEW };
  const step = (id: string, name: Msg, look: Look, settle = SETTLE, count = COUNT): Step => ({ id, name, look, settle, count });
  const list: (Step | false)[] = [
    step('off', m('Everything off'), off),
    step('shadows', m('Shadows only'), { ...off, shadows: 2 }),
    step('light', m('Light effects only'), { ...off, post: true, smooth: can.smoothed }),
    can.materials && step('detail', m('Surface detail only'), { ...off, materials: true }),
    step('all', m('All on'), all),
    can.smooth && step('edges', can.smoothed ? m('All on, no smoothing') : m('All on, smooth edges'), { ...all, smooth: !can.smoothed }),
    step('small', m('All on, 75% resolution'), { ...all, scale: 0.75 }),
    step('far', m('All on, far view'), { ...all, view: farView }),
    // (its first seconds go to finding the resolution)
    step('auto', m('All on, auto resolution'), { ...all, scale: 0 }, 6, 8),
  ];
  return list.filter((s): s is Step => !!s);
}

// --- the device -----------------------------------------------------------------------

/** "Safari 18.3" and "iOS 18.3" out of a user agent. */
export function browserName(ua: string): { browser: string; system: string } {
  const of = (r: RegExp): string => r.exec(ua)?.[1]?.replace(/_/g, '.') ?? '';
  let system = 'Linux';
  const ios = of(/(?:iPhone OS|CPU OS) ([\d_]+)/), android = of(/Android ([\d.]+)/), safari = of(/Version\/([\d.]+).*Safari/);
  // (Safari has the version of its iOS, which since 26 no longer moves in the "OS" part)
  if (ios) system = `iOS ${parseInt(safari) > parseInt(ios) ? safari : ios}`;
  else if (android) system = `Android ${android}`;
  else if (/Windows/.test(ua)) system = 'Windows';
  else if (/CrOS/.test(ua)) system = 'ChromeOS';
  else if (/Mac OS X/.test(ua)) system = 'macOS';
  const named: [string, RegExp][] = [
    ['Edge', /Edg(?:iOS|A)?\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Opera', /OPR\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ];
  for (const [name, r] of named) if (r.test(ua)) return { browser: `${name} ${of(r)}`, system };
  // on the Home Screen an iPhone leaves the browser's version out
  return { browser: safari ? `Safari ${safari}` : 'WebKit', system };
}
