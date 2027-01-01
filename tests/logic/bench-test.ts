// The Speed Test's figures, its list of settings, how it reads the device, and
// that its scene still is what it was picked for.
import assert from 'node:assert/strict';
import { browserName, frameStats, halved, refreshRate, steps } from '../../src/engine/BenchStats';
import { WorldGenerator } from '../../src/engine/WorldGenerator';

const near = (a: number, b: number, d = 0.01): void => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);

// average and 1% low
{
  const even = frameStats(new Array(240).fill(1000 / 60));
  near(even.fps, 60); near(even.low, 60);
  // the average is over time, not of the rates: 100 quick frames and 100 slow ones
  const half = frameStats([...new Array(100).fill(10), ...new Array(100).fill(30)]);
  near(half.fps, 50); near(half.low, 1000 / 30);
  // three frames of 300 are the slowest hundredth; their order doesn't matter
  const ms = new Array(300).fill(16);
  ms[5] = 50; ms[120] = 40; ms[299] = 60;
  const s = frameStats(ms);
  near(s.low, 3000 / 150); near(s.worst, 60); near(s.fps, 300_000 / (297 * 16 + 150));
  // a short stretch still has a slowest frame, and none at all is no crash
  near(frameStats([10, 20]).low, 50);
  assert.deepEqual(frameStats([]), { fps: 0, low: 0, worst: 0 });
  // only the first n count, and what came in is left as it was
  const buf = new Float32Array([20, 10, 999]);
  near(frameStats(buf, 2).fps, 2000 / 30, 0.05);
  assert.deepEqual([...buf], [20, 10, 999]);
}

// the screen
assert.equal(refreshRate(new Array(40).fill(16.7)), 60);
assert.equal(refreshRate([16, 17, 17, 16, 17, 17, 500, 33, 16, 17]), 60); // whole milliseconds, a pause, a late one
assert.equal(refreshRate(new Array(40).fill(33.3)), 30);
assert.equal(refreshRate(new Array(40).fill(8.3)), 120);
assert.equal(refreshRate([]), 0);
assert.ok(halved(30) && !halved(60) && !halved(0) && !halved(48));

// the list: only what a build can do, everything at a fixed resolution but the last
{
  const now = steps({ materials: false, smooth: false, smoothed: true }, 10), full = steps({ materials: true, smooth: true, smoothed: true }, 10);
  assert.deepEqual(now.map((s) => s.id), ['off', 'shadows', 'light', 'all', 'small', 'far', 'auto']);
  assert.deepEqual(full.map((s) => s.id), ['off', 'shadows', 'light', 'detail', 'all', 'edges', 'small', 'far', 'auto']);
  assert.ok(full.every((s) => (s.look.scale === 0) === (s.id === 'auto')));
  assert.equal(full.find((s) => s.id === 'far')!.look.view, 10);
  const time = full.reduce((n, s) => n + s.settle + s.count + 1.5, 0);
  assert.ok(time >= 60 && time <= 75, `${time} s`);
}

// user agents
const names = (ua: string): string => { const b = browserName(ua); return `${b.browser}, ${b.system}`; };
assert.equal(names('Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1'), 'Safari 18.3, iOS 18.3');
assert.equal(names('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'), 'Safari 26.1, iOS 26.1');
assert.equal(names('Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'), 'WebKit, iOS 18.3');
assert.equal(names('Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'), 'Chrome 131, iOS 18.3');
assert.equal(names('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 'Edge 131, Windows');
assert.equal(names('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'), 'Chrome 131, Android 14');

// the scene: a village on a wooded shore (a change of the terrain may move it; then pick another, see SCENE in Bench.ts)
{
  const g = new WorldGenerator(31, 2);
  let sea = 0, wood = 0;
  for (let z = -290; z <= -235; z += 5) for (let x = 40; x <= 130; x += 5) { if (g.heightAt(x, z) < 62) sea++; if (/forest/.test(g.biomeLabel(x, z))) wood++; }
  assert.ok(sea > 30, `sea ${sea}`);
  assert.ok(wood > 60, `wood ${wood}`);
  assert.ok(g.inVillage(82, -249, 4), 'no village');
  for (let x = 86; x <= 101; x++) assert.ok(Math.abs(g.heightAt(x, -239) - 66.5) <= 1, `the way is at ${g.heightAt(x, -239)}`);
}
console.log('bench: ok');
