// Fray, who lives on wool and came for the light: a grey moth the size of a hand.
// (To a bean, the size of a dog.)

import { share } from '../../../engine/ease';
import type { Face } from '../../../engine/mobs/rig';
import type { Model } from '../../../engine/mobs/parts';
import type { Someone } from '../../folk/Someone';

export const mothModel: Model = (k) => {
  const fur = { base: '#b9a88c', alt: '#a4927a', rate: 0.3, noise: 0.08 }, ruff = { base: '#e6dcc4', alt: '#d2c6aa', rate: 0.3, noise: 0.06 }, leg = '#5a4c3e';
  k.bone('root', null, 0, 0, 0).bone('body', 'root', 0, 6, 0);
  for (const s of [-1, 1]) for (const z of [-2.4, 0, 2.4]) k.box('root', s * 2.6, 0, z, 0.8, 5, 0.8, leg, undefined, { rot: [0, 0, s * 0.32] });
  k.box('body', 0, 3.6, 4, 5, 5, 8, fur, { t: (f: Face) => { for (let y = 1; y < f.h; y += 2) f.p('#8a785f', 0, y, f.w, 1); } });
  k.box('body', 0, 3.8, -2.2, 6.6, 6, 5, ruff);
  k.bone('head', 'body', 0, 7.4, -4.4);
  k.box('head', 0, 5.4, -6.4, 5.4, 5, 4, fur, { f: (f: Face) => { f.eyes('', (g) => { for (const x of [0, f.w - 2]) g.p('#1b1512', x, 1, 2, 3).p('#fff2cf', x, 1); }, (g) => { for (const x of [0, f.w - 2]) g.p('#8a785f', x, 2, 2, 1); }); f.p('#7a5a44', 2, f.h - 1, f.w - 4, 1); } });
  for (const [s, n] of [[-1, 'L'], [1, 'R']] as const) {
    k.bone(`feel${n}`, 'head', s * 1.4, 10.2, -7);
    k.box(`feel${n}`, s * 2.6, 10, -9, 0.6, 4.6, 0.6, '#8a785f', undefined, { rot: [-0.5, 0, -s * 0.4] }).box(`feel${n}`, s * 3.6, 13.4, -10.6, 2.6, 0.6, 0.6, '#8a785f');
    // wings: dusty, a round mark on each, a corner eaten
    const mark = (f: Face): void => { f.p('#93826a', 1, 1, f.w - 2, 1).p('#6d5c48', f.w >> 1, (f.h >> 1) - 1, 3, 3).p('#e8c888', (f.w >> 1) + 1, f.h >> 1); };
    k.bone(`wing${n}`, 'body', s * 2, 9, -1);
    k.box(`wing${n}`, s * 7, 9, 1.4, 10, 0.5, 8, { base: '#c9b99a', alt: '#b5a486', rate: 0.25, noise: 0.07 }, { t: mark, u: mark }).box(`wing${n}`, s * 5.4, 8.8, 7, 7, 0.5, 5, { base: '#a9977a', alt: '#97866b', rate: 0.25, noise: 0.07 });
  }
  return { legLen: 0.2 };
};

export function flutter(s: Someone, dt: number): void {
  const j = s.joints, k = share(10, dt), a = s.age, t = s.talk, h = s.hidden;
  const open = 0.25 + 0.22 * Math.sin(a * 1.3) + t * 0.35 * (0.5 + 0.5 * Math.sin(a * 16)) + (a % 7 < 0.7 ? 0.5 * Math.sin(a * 34) : 0);
  for (const [n, q] of [['L', -1], ['R', 1]] as const) { const w = j[`wing${n}`]; w.rotation.z += (q * open * (1 - h) - q * 0.75 * h - w.rotation.z) * Math.min(1, k * 2); j[`feel${n}`].rotation.x = Math.sin(a * 2.1 + q) * 0.12 + t * 0.15 * Math.sin(a * 9); }
  j.head.rotation.x += (Math.sin(a * 0.8) * 0.08 + 0.12 * Math.sin(a * 6) * t - j.head.rotation.x) * k; j.head.rotation.y = Math.sin(a * 0.5) * 0.25 * (1 - t);
  j.body.position.y = j.body.p0.y + Math.sin(a * 1.6) * 0.01 - h * 0.1;
}
