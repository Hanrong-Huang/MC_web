// The baked effect sheet and the pool that plays it: files whole and small,
// names agree, nothing is left behind, settings are respected.
import fs from 'fs';
import zlib from 'zlib';
import * as THREE from 'three';
import { Effects, EFFECT_NAMES } from '../../src/engine/gfx/Effects';

let failed = 0;
const check = (n: string, ok: boolean, x: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${x !== '' ? ` (${JSON.stringify(x)})` : ''}`); if (!ok) failed++; };

const json = JSON.parse(fs.readFileSync('public/fx/effects.json', 'utf8')), png = fs.readFileSync('public/fx/effects.png');
check('every effect has its frames, and no others are in the file', Object.keys(json.effects).sort().join() === [...EFFECT_NAMES].sort().join());
check('small enough', png.length + fs.statSync('public/fx/effects.json').size < 300 * 1024, png.length);
check('the picture is one grey byte a pixel and fits any phone', png.readUInt32BE(16) === json.width && png.readUInt32BE(20) === json.height && json.height <= 2048 && png[24] === 8 && png[25] === 0);
const idat: Buffer[] = [];
for (let o = 8; o < png.length;) { const n = png.readUInt32BE(o); if (png.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + n)); o += n + 12; }
const raw = zlib.inflateSync(Buffer.concat(idat));
let bad = 0;
for (const e of Object.values(json.effects) as { pal: string; frames: number[] }[]) {
  const colours = Buffer.from(e.pal, 'base64').length / 8;
  if (colours > 255 || e.frames.length % 7) bad++;
  for (let i = 0; i < e.frames.length; i += 7) {
    const [x, y, w, h, , , ms] = e.frames.slice(i);
    if (x < 0 || y < 0 || x + w > json.width || y + h > json.height || ms <= 0) { bad++; continue; }
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (raw[(y + v) * (json.width + 1) + 1 + x + u] > colours) bad++;
  }
}
check('frames lie in the sheet and use their own colours', bad === 0, bad);

let less = false;
(globalThis as unknown as { matchMedia: unknown }).matchMedia = () => ({ get matches() { return less; } });
interface Inside { build(): void; use(j: unknown, t: THREE.Texture): void; clip: unknown[]; follow: unknown[]; geo: THREE.InstancedBufferGeometry }
const E = new Effects(), P = E as unknown as Inside, cam = new THREE.PerspectiveCamera();
check('nothing plays before the sheet is here', !E.play('hit', 0, 0, -4));
P.build(); P.use(json, new THREE.Texture());
const refs = (): number => P.clip.filter(Boolean).length + P.follow.filter(Boolean).length;
const run = (s: number): void => { for (let t = 0; t < s; t += 0.02) E.update(0.02, cam); };
E.update(0, cam);
for (const n of EFFECT_NAMES) { check(`${n} plays`, E.play(n, 1, 0, -5)); run(3.2); check(`${n} ends`, E.n === 0); }
check('too far away', !E.play('blast', 0, 0, -90));
E.play('hit', 0, 0, -4, { delay: 0.5 }); run(0.3); check('waits its turn', E.n === 1 && P.geo.instanceCount === 0); run(0.3); check('then shows', P.geo.instanceCount === 1);
E.clear(); E.play('runes', 0, 0, -4, { time: 5 }); run(4.6); check('lasts as long as asked', E.n === 1); run(0.6); check('and no longer', E.n === 0);
const boss = { x: 3, y: 0, z: -9 };
E.play('gather', 3, 1, -9, { follow: boss, time: 2 }); boss.x = 8; run(0.1);
check('moves along', Math.abs((P.geo.getAttribute('iPos') as THREE.InstancedBufferAttribute).getX(0) - 8) < 1e-4); run(2); check('and lets go', refs() === 0);
for (let i = 0; i < 200; i++) E.play('hit', i % 7, 0, -5);
check('no more than the pool holds', E.n === 64, E.n);
check('a big one still gets in', E.play('blast', 0, 0, -8) && E.n === 64);
run(4); check('all gone, nothing held', E.n === 0 && refs() === 0 && P.geo.instanceCount === 0);
E.level = 0; for (let i = 0; i < 50; i++) E.play('hit', 0, 0, -5); check('few at Low', E.n === 12, E.n); check('no rings at Low', !E.play('shock', 0, 0, -5));
E.clear(); E.level = 2; less = true;
check('less motion: no sweeps or waves', !E.play('sweep', 0, 0, -2) && !E.play('shock', 0, 0, -5));
E.play('blast', 0, 0, -8); E.update(0.001, cam); check('and no white flash', (E as unknown as { F: Float64Array }).F[14] === 3);
if (failed) process.exit(1);
