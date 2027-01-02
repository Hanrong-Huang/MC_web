// The big koi as it is once it has left the paper: white, a cap and two saddles
// of vermilion, a few drops of ink. The same fish that kept you company in the
// river (its marks are those of FISH.KOI in garden.ts). Joints as the ink carp's,
// so that it swims the same way.

import type { Coat, Face } from '../../engine/mobs/rig';
import { blob, SIDES, type Model } from '../../engine/mobs/parts';

const MILK = '#e9e2d2', SHADE = '#c9c0ae', RED = '#c9281a', WARM = '#e0503a', INK = '#1d2026';

/** silk: white at the root, rays in it, gone in threads at the end */
function silk(f: Face, root: 'x' | 'y' = 'x'): void {
  const long = root === 'x' ? f.w : f.h, wide = root === 'x' ? f.h : f.w;
  for (let i = 0; i < long; i++) for (let j = 0; j < wide; j++) {
    const k = i / Math.max(1, long - 1), x = root === 'x' ? i : j, y = root === 'x' ? j : i;
    if (k > 0.62 + ((j * 7 + 3) % 5) * 0.09) f.clear(x, y); else f.p(k < 0.2 ? MILK : j & 1 ? SHADE : '#ddd5c4', x, y);
  }
}
const scales = (f: Face): void => { for (let x = 1; x < f.w; x += 2) for (let y = 2; y < f.h - 2; y += 2) f.p(SHADE, x + ((y >> 1) & 1), y, 1, 1); };

export const koi: Model = (k) => {
  const bw = 5.6, bh = 6, bd = 17, y = 3, mid = y + bh / 2, z0 = -bd / 2;
  const hide: Coat = { base: MILK, alt: '#dfd7c5', rate: 0.14, belly: '#f4eee0', bellyUp: 0.3, top: MILK, noise: 0.04 };
  k.bone('root', null, 0, y, 0).bone('body', 'root', 0, mid, 0);
  k.box('body', 0, y, 0, bw, bh, bd, hide, {
    s: (f) => { scales(f); blob(f, RED, f.w * 0.34, 1.2, f.w * 0.17, 2.6); blob(f, WARM, f.w * 0.34, 1, f.w * 0.08, 1); blob(f, RED, f.w * 0.78, 1, f.w * 0.13, 2.2); blob(f, INK, f.w * 0.52, 1.4, 1.1, 0.9); },
    t: (f) => { blob(f, RED, f.w * 0.5, f.h * 0.34, f.w * 0.6, f.h * 0.16); blob(f, RED, f.w * 0.5, f.h * 0.78, f.w * 0.6, f.h * 0.12); blob(f, INK, f.w * 0.28, f.h * 0.54, 1, 1.4); blob(f, INK, f.w * 0.75, f.h * 0.62, 0.8, 1); },
  });
  k.box('body', 0, y + 0.9, z0 + bd + 1.2, bw - 1.8, bh - 2, 3.2, hide, { s: scales });
  k.bone('head', 'body', 0, mid, z0 + 0.4);
  k.box('head', 0, y + 0.4, z0 - 1.5, bw - 0.6, bh - 0.9, 3.8, hide, { t: (f) => blob(f, RED, f.w * 0.5, f.h * 0.5, f.w * 0.34, f.h * 0.36), f: (f) => f.p('#e6c3b4', f.w / 2 - 1, f.h - 2, 2, 1) });
  k.box('head', 0, y + 1, z0 - 3.8, bw - 2.6, bh - 3, 1.6, hide, { f: (f) => f.p('#a5655a', 1, f.h - 1, f.w - 2, 1) });
  for (const [sx, S] of SIDES) {
    k.box('head', sx * (bw / 2 - 0.5), y + bh * 0.42, z0 - 2.3, 1.2, 1.8, 1.8, MILK, { s: (f) => { f.p(INK, 0, 0, f.w, f.h); f.p('#ffffff', 0, 0, 1, 1); } });
    k.bone(`whisk${S}`, 'head', sx * 1.6, y + 1.4, z0 - 4); k.box(`whisk${S}`, sx * 2.2, y + 0.9, z0 - 5.1, 0.4, 0.4, 2.6, SHADE, undefined, { rot: [0, sx * -0.5, 0], key: 'kwh' });
    k.bone(`fin${S}`, 'body', sx * bw / 2, y + 1.4, z0 + bd * 0.24, 0, 0, sx * -0.35);
    k.box(`fin${S}`, sx * (bw / 2 + 3.2), y + 1.3, z0 + bd * 0.24 + 1.4, 7, 0, 6, MILK, { t: (f) => silk(f), u: (f) => silk(f) }, { cut: true, key: `kpf${S}` });
  }
  k.bone('dorsal', 'body', 0, y + bh, 0);
  k.box('dorsal', 0, y + bh - 0.4, 0.6, 0, 3.4, bd * 0.55, MILK, { s: (f) => { for (let x = 0; x < f.w; x++) { const h = Math.round(f.h * (1 - x / f.w * 0.7)); f.clear(x, 0, 1, f.h - h); f.p(x & 1 ? MILK : SHADE, x, f.h - h, 1, h); } } }, { cut: true });
  const t0 = z0 + bd + 2.4, tl = 11;
  k.bone('tail', 'body', 0, mid, t0).bone('tail2', 'tail', 0, mid, t0 + 2);
  k.box('tail', 0, mid - 1.2, t0 + 1, 2, 2.4, 2.8, hide, { s: (f) => blob(f, RED, f.w * 0.5, 0.8, f.w * 0.5, 1) });
  for (const s of [-1, 1]) k.box('tail2', 0, mid - 2.8, t0 + 2 + tl / 2, 0, 5.6, tl, MILK, { s: (f) => silk(f) }, { cut: true, rot: [s * 0.42, 0, 0], at: [0, mid, t0 + 1.6], key: `ktf${s}` });
  k.box('tail2', 0, mid, t0 + 2 + tl * 0.42, 6, 0, tl * 0.8, MILK, { t: (f) => silk(f, 'y'), u: (f) => silk(f, 'y') }, { cut: true });
  return { legLen: 0.3 };
};
