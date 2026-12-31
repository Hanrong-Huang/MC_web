// Frame pacing, the self-tuning picture settings, the camera rig and movement
// at different frame rates.
import * as THREE from 'three';
import { FramePacer } from '../../src/engine/FramePacer';
import { AutoQuality, LEVELS, startLevel, topLevel, type Quality } from '../../src/engine/AutoQuality';
import { Governor } from '../../src/engine/Governor';
import { CameraRig, noEvents, type RigInput } from '../../src/engine/CameraRig';
import { damp, share60, smooth, turnTo } from '../../src/engine/ease';
import { World } from '../../src/engine/World';
import { B } from '../../src/engine/Blocks';
import { Player } from '../../src/engine/Player';

let fails = 0;
const check = (name: string, ok: boolean, more: unknown = ''): void => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${String(more)}`}`); if (!ok) fails++; };
let seed = 11;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// --- pacing ---------------------------------------------------------------------------
for (const hz of [60, 90, 120]) {
  const p = new FramePacer(), T = 1000 / hz;
  let t = 1000, sum = 0, worst = 0, n = 0;
  p.reset(t);
  for (let i = 0; i < 1200; i++) {
    t += T;
    const dt = p.begin(t + (rnd() - 0.5) * 1.6) * 1000; // stamps up to 0.8 ms off
    if (i > 200) { worst = Math.max(worst, Math.abs(dt - T)); sum += dt; n++; }
  }
  check(`${hz} Hz: the screen's rate is found (${(1000 / p.refresh).toFixed(1)})`, Math.abs(p.refresh - T) < 0.2);
  check(`${hz} Hz: shaky stamps give even steps`, worst < T * 0.03, worst);
  check(`${hz} Hz: and the clock doesn't drift`, Math.abs(sum - n * T) < 3, sum - n * T);
}
{
  const p = new FramePacer();
  let t = 0; p.reset(t);
  for (let i = 0; i < 100; i++) { t += 1000 / 60; p.begin(t); }
  t += 2000 / 60;
  check('a dropped frame counts double', Math.abs(p.begin(t) - 2 / 60) < 1e-3);
  t += 30_000;
  const back = p.begin(t);
  check('coming back to the tab is one plain frame', p.returned && Math.abs(back - 1 / 60) < 1e-3, back);
  check('a stamp from the past is no time at all', p.begin(t - 5) === 0);
}

// --- picture settings -------------------------------------------------------------------
{
  const phone = { coarse: true, cores: 6, memory: 4, pixels: 1e6 }, pc = { coarse: false, cores: 8, memory: 8, pixels: 2e6 };
  check('a phone starts light, a desktop with everything on', startLevel(phone) === 1 && startLevel(pc) === 3 && topLevel(phone) < topLevel(pc));
  const make = (hints: typeof phone, kept: string | null = null, first = true): { q: AutoQuality; s: Quality; box: { v: string | null } } => {
    const s = { ...LEVELS[3] }, box = { v: kept };
    return { q: new AutoQuality(s, { get: () => box.v, set: (v) => { box.v = v; } }, first, hints), s, box };
  };
  const play = (q: AutoQuality, secs: number, ms: (level: number) => number, busy = 3, scale = 1): number[] => {
    const seen = [q.level];
    for (let t = 0; t < secs * 1000;) { const f = ms(q.level); t += f; if (q.tick(f, 1000 / 60, busy, scale)) seen.push(q.level); }
    return seen;
  };
  const a = make(pc);
  check('late frames bring it down until they stop', play(a.q, 200, (l) => (l > 1 ? 33.4 : 16.7), 14).join() === '3,2,1');
  check('... and it stays there', play(a.q, 600, (l) => (l > 1 ? 33.4 : 16.7), 6).join() === '1');
  check('... in the next session too', play(make(pc, a.box.v, false).q, 600, () => 16.7).join() === '1');
  const b = make(phone);
  check('room to spare brings it up once', play(b.q, 600, () => 16.7).join() === '1,2');
  const c = make(pc);
  check('late frames the render scale is still working on change nothing', play(c.q, 100, () => 25, 5, 0.9).join() === '3');
  const d = make(pc);
  d.s.view = 12;
  check('the player\'s own choice ends it', play(d.q, 300, () => 40, 15).join() === '3' && !d.q.active && d.s.view === 12);
  check('settings from before are left alone', !make(pc, null, false).q.active);
}

// --- render resolution: a made-up GPU whose time follows the pixels drawn, on a
// screen that shows a frame for whole refreshes only -------------------------------
{
  const T = 1000 / 60;
  /** seconds until frames stop coming late for good, share of late frames in the last minute, resizes, scale */
  const run = (gpu: (scale: number, t: number) => number, secs: number, start = 0.8, busy = 4, slowest = T): { settled: number; late: number; sizes: number; g: Governor } => {
    const g = new Governor(start, 0.5);
    let t = 0, last = 0, sizes = 0, late = 0, n = 0;
    while (t < secs * 1000) {
      const work = Math.max(gpu(g.scale, t / 1000), busy) * (0.94 + rnd() * 0.12), f = Math.max(slowest, Math.ceil(work / T) * T);
      t += f;
      if (f > slowest * 1.35) { last = t; if (t > (secs - 60) * 1000) late++; }
      if (t > (secs - 60) * 1000) n++;
      if (g.feed(f, slowest)) sizes++;
    }
    return { settled: last / 1000, late: late / n, sizes, g };
  };
  const a = run((s) => 3 + 26 * s * s, 300);
  check(`a phone that manages 75 %: smooth, and it stays so (${a.g.scale.toFixed(2)}, ${(a.late * 100).toFixed(1)} % late)`, a.late < 0.02 && a.g.scale >= 0.6, JSON.stringify(a));
  const first = run((s) => 3 + 26 * s * s, 2);
  check('... within two seconds', first.g.scale <= 0.7 && first.g.scale >= 0.55, first.g.scale);
  const heavy = run((s) => 4 + 60 * s * s, 1.5);
  check('three times too slow: at the bottom in a second and a half', heavy.g.scale === 0.5, heavy.g.scale);
  const fast = run((s) => 2 + 8 * s * s, 60);
  check('a fast one climbs to full sharpness', fast.g.scale === 1 && fast.late === 0, JSON.stringify(fast));
  const hot = run((s, t) => (3 + 14 * s * s) * (t > 200 ? 1.5 : 1), 900);
  check(`slowing down with heat: it follows, without hunting (${hot.sizes} sizes, ${(hot.late * 100).toFixed(1)} % late)`, hot.late < 0.02 && hot.sizes < 40, JSON.stringify(hot));
  const flat = run(() => 25, 120);
  check('when fewer pixels change nothing it keeps the picture sharp', flat.g.stuck && flat.g.scale === 0.8, JSON.stringify(flat));
  const cpu = run(() => 5, 60, 0.8, 25);
  check('a slow processor is not the resolution\'s fault: one look, then sharp again', cpu.g.stuck && cpu.g.scale === 0.8, JSON.stringify(cpu));
  const saver = run((s) => 3 + 14 * s * s, 120, 0.8, 4, T * 2);
  check('a screen held to thirty is content with thirty', saver.g.scale === 1 && !saver.g.stuck);
  const p = new FramePacer(); let t = 0; p.reset(0);
  for (let i = 0; i < 200; i++) p.begin(t += T);
  for (let i = 0; i < 200; i++) p.begin(t += T * 2);
  check('missing every other refresh doesn\'t pass for a slow screen', Math.abs(p.target - T) < 0.1 && p.refresh > 30, p.target);
}

// --- camera -----------------------------------------------------------------------------
{
  const at = (over: Partial<RigInput> = {}): RigInput => ({ x: 0, y: 10, z: 0, yaw: 0, pitch: 0, walk: 0, bob: true, shake: 0, shakeSize: 0, roll: 0, fov: 70, fovRate: 10, bed: null, ...over });
  const run = (hz: number, secs: number, first: () => ReturnType<typeof noEvents>, input: (t: number) => RigInput): number[] => {
    const cam = new THREE.PerspectiveCamera(70), rig = new CameraRig(cam);
    rig.update(1 / hz, input(0), noEvents());
    const out: number[] = [];
    for (let i = 1; i <= Math.round(secs * hz); i++) { rig.update(1 / hz, input(i / hz), i === 1 ? first() : noEvents()); if (i % (hz / 10) === 0) out.push(cam.position.y, cam.fov, cam.rotation.z); }
    return out;
  };
  for (const [name, ev, inp] of [
    ['a step up', () => ({ ...noEvents(), step: 0.5 }), (t: number) => at({ y: t > 0 ? 10.5 : 10 })],
    ['a landing', () => ({ ...noEvents(), land: 14 }), () => at()],
    ['a blow', () => ({ ...noEvents(), hurt: { yaw: 1.2, k: 0.8 } }), () => at()],
    ['sprinting', noEvents, (t: number) => at({ fov: t > 0 ? 80.5 : 70 })],
  ] as const) {
    const lo = run(30, 1, ev, inp), hi = run(120, 1, ev, inp);
    const off = Math.max(...lo.map((v, i) => Math.abs(v - hi[i])));
    check(`${name}: the same at 30 and 120 frames a second`, off < 0.02, off);
    check(`${name}: over within a second`, Math.abs(hi[hi.length - 3] - inp(1).y) < 0.01 && Math.abs(hi[hi.length - 1]) < 0.002);
  }
  const cam = new THREE.PerspectiveCamera(70), rig = new CameraRig(cam);
  rig.update(1 / 60, at(), noEvents());
  let last = cam.position.x, leap = 0;
  for (let i = 0; i < 60; i++) { rig.update(1 / 60, at({ x: 2 }), i ? noEvents() : { ...noEvents(), glide: true }); leap = Math.max(leap, Math.abs(cam.position.x - last)); last = cam.position.x; }
  check('mounting glides there', leap < 0.3 && Math.abs(last - 2) < 1e-6, leap);
  check('easing helpers', Math.abs(damp(damp(1, 0, 5, 0.1), 0, 5, 0.1) - damp(1, 0, 5, 0.2)) < 1e-9 && Math.abs(share60(16, 1 / 60) - 16 / 60) < 1e-9 && smooth(0.5) === 0.5 && Math.abs(turnTo(3, -3) - (Math.PI * 2 - 6)) < 1e-9);
}

// --- movement: a jump is a jump at any frame rate ---------------------------------------------
{
  const world = new World(1);
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) world.ensureChunk(x, z);
  for (let z = -14; z < 30; z++) for (let x = -14; x < 30; x++) for (let y = 99; y < 112; y++) world.setBlock(x, y, z, y === 99 ? B.STONE : B.AIR);
  const keys = new Set<string>();
  const input = { active: true, touchActive: false, moveAxis: null, aimNDC: null, aimOff: true, leftDown: false, rightDown: false, consumeMouse: () => [0, 0], held: (a: string) => keys.has(a), takeRightClick: () => false };
  const noop = new Proxy(function () { /* any call */ } as object, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => undefined }) as never;
  const jump = (hz: number): { top: number; far: number; time: number } => {
    const p = new Player();
    p.init(new Proxy({ world, input, isUIOpen: () => false } as object, { get: (t, k) => (k in t ? (t as never)[k] : noop) }) as never);
    p.pos = { x: 2.5, y: 100.001, z: 20.5 }; p.mode = 'survival';
    keys.clear(); keys.add('forward');
    for (let i = 0; i < hz; i++) p.update(1 / hz);
    const z0 = p.pos.z; keys.add('jump');
    let top = 0, t = 0; p.update(1 / hz); keys.delete('jump'); t += 1 / hz;
    while (!p.onGround && t < 3) { top = Math.max(top, p.pos.y - 100); p.update(1 / hz); t += 1 / hz; }
    return { top, far: z0 - p.pos.z, time: t };
  };
  const js = [20, 30, 60, 144].map(jump), tops = js.map((j) => j.top), fars = js.map((j) => j.far);
  check(`jump height at 20/30/60/144 fps: ${tops.map((v) => v.toFixed(2)).join(' ')}`, tops.every((v) => v > 1.2 && v < 1.27));
  check(`jump length: ${fars.map((v) => v.toFixed(2)).join(' ')}`, Math.max(...fars) - Math.min(...fars) < 0.35);
}
console.log(fails ? `\n${fails} FAILURES` : '\nall passed');
process.exit(fails ? 1 : 0);
