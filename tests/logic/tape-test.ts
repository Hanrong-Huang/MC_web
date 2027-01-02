// The tape in the sound thread (src/engine/audio/Tape.ts): what was heard comes
// back the other way round, the next time it goes on from there, and it slows
// down to nothing without a step.
import { CODE } from '../../src/engine/audio/Tape';

let bad = 0;
const check = (what: string, ok: boolean, more = ''): void => { console.log(ok ? 'ok  ' : 'FAIL', what, more); if (!ok) bad++; };
const SR = 48000;
type Proc = { port: { onmessage: (e: { data: unknown }) => void }; process(i: Float32Array[][], o: Float32Array[][]): boolean };
let make: (new (o: unknown) => Proc) | null = null;
class Base { port = { onmessage: null, postMessage: (m: string) => { said.push(m); } }; }
const said: string[] = [];
new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', CODE)(Base, (_: string, c: new (o: unknown) => Proc) => { make = c; }, SR);
const p = new make!({ processorOptions: { secs: 4 } });
let t = 0;
const tone = (i: number): number => { const s = i / SR; return Math.sin(6.2832 * (300 * s + 40 * Math.sin(s * 5) + 9 * Math.sin(s * 23))) * 0.5; }; // (never the same twice)
const run = (secs: number, sing = true): Float32Array => {
  const n = Math.round(secs * SR / 128), out = new Float32Array(n * 128);
  for (let b = 0; b < n; b++) { const i = new Float32Array(128); if (sing) for (let j = 0; j < 128; j++) i[j] = tone(t + j); const o = [new Float32Array(128), new Float32Array(128)]; p.process([[i, i]], [o]); out.set(o[0], b * 128); t += 128; }
  return out;
};
const same = (a: Float32Array, f: (k: number) => number, from: number, to: number): number => { let ab = 0, aa = 0, bb = 0; for (let k = from; k < to; k++) { const u = a[k], v = f(k); ab += u * v; aa += u * u; bb += v * v; } return ab / Math.sqrt(aa * bb + 1e-12); };
const best = (a: Float32Array, f: (k: number, s: number) => number, from: number, to: number, lo: number, hi: number): [number, number] => { let m = -1, at = 0; for (let s = lo; s < hi; s++) { const c = same(a, (k) => f(k, s), from, to); if (c > m) { m = c; at = s; } } return [m, at]; };
const step = (a: Float32Array): number => { let m = 0; for (let k = 1; k < a.length; k++) m = Math.max(m, Math.abs(a[k] - a[k - 1])); return m; };

const q = run(2);
check('it only listens while nothing turns', q.every((v) => v === 0));
const end = t;
p.port.onmessage({ data: { m: 'back', rate: 1 } });
const back = run(1, false), [like, off] = best(back, (k, s) => tone(end - k + s), 12000, 22000, 0, 4000);
check('what was heard comes backwards', like > 0.995, `${like.toFixed(4)}, ${(off / SR * 1000).toFixed(0)} ms behind`);
check('without a step at its start', step(back) < 0.06, step(back).toFixed(3));
p.port.onmessage({ data: { m: 'on' } });
const tail = run(0.5, false);
check('it lets go softly', step(tail) < 0.06 && Math.abs(tail[tail.length - 1]) < 1e-3);
p.port.onmessage({ data: { m: 'back', rate: 1 } });
run(0.5, false); const again = run(0.3, false), [l2] = best(again, (k, s) => tone(end - Math.round(SR * 1) + off - k + s), 3000, 12000, -6000, 6000);
check('the next time it goes on from there', l2 > 0.99, l2.toFixed(4));
run(2, false);
check('it says when it has run out, and is silent', said.includes('out') && run(0.1, false).every((v) => Math.abs(v) < 1e-3));
p.port.onmessage({ data: { m: 'on' } }); run(1.5);
const now = t;
p.port.onmessage({ data: { m: 'halt', secs: 1 } });
const halt = run(1.2);
check('time stops: it begins exactly where the sound is', same(halt, (k) => tone(now + k), 0, 240) > 0.998, same(halt, (k) => tone(now + k), 0, 240).toFixed(4));
check('and ends in nothing', halt.slice(-4800).every((v) => Math.abs(v) < 1e-3) && step(halt) < 0.06, step(halt).toFixed(3));
p.port.onmessage({ data: { m: 'go' } });
const go = run(0.6);
check('then it rushes off and is gone', go.some((v) => Math.abs(v) > 0.05) && Math.abs(go[go.length - 1]) < 2e-3);
process.exit(bad ? 1 : 0);
