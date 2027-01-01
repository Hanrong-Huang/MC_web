// What the browser tells about the machine it runs on: hints, not measurements
// (AutoQuality measures).

export interface DeviceHints {
  /** a touch screen first: phones and tablets */
  coarse: boolean;
  cores: number;
  /** GB of memory; browsers cap or hide it, so a missing value is a guess */
  memory: number;
  /** pixels the picture would have at full scale (capped at 2x) */
  pixels: number;
}

export function deviceHints(): DeviceHints {
  let coarse = false;
  try { coarse = matchMedia('(pointer: coarse)').matches; } catch { /* old browser */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const r = Math.min(window.devicePixelRatio || 1, 2);
  return {
    coarse,
    cores: nav.hardwareConcurrency || 4,
    memory: nav.deviceMemory ?? (coarse ? 4 : 8),
    pixels: window.innerWidth * window.innerHeight * r * r,
  };
}

/** How many threads mesh chunks. A second one keeps a copy of every loaded
 *  chunk (about 20 MB), so only where there are cores and memory to spare. */
export function meshLanes(): number {
  const d = deviceHints();
  return d.cores >= 8 && d.memory >= 8 && !d.coarse ? 2 : 1;
}
