// The Speed Test ("测速"): one fixed scene, one fixed way through it, drawn with
// one picture setting after another while the frames are counted, and a screen
// with the results that fits a phone, to take a picture of. The scene is a
// world of its own that is never saved or listed; the player's settings are
// lent to the test and handed back when it closes. Nothing leaves the device.
//
// Loaded on demand (app.ts). The game loop in main.ts calls in at four places:
// pose() before the player moves, before() and after() around the drawing, and
// frame() at the end; while `resting` it does nothing else.
//
// To add a setting to the test: Look and steps() in engine/BenchStats.ts, and
// Picture below, the one place that knows how the renderer is told.

import './ui/bench.css';
import { browserName, frameStats, halved, refreshRate, steps, type Can, type Look, type Step } from './engine/BenchStats';
import type { AudioEngine } from './engine/Audio';
import type { Entity, EntityManager, MobKind } from './engine/EntityManager';
import type { FramePacer } from './engine/FramePacer';
import type { Player } from './engine/Player';
import type { Renderer } from './engine/Renderer';
import type { World } from './engine/World';
import type { UiSettings } from './ui/HUD';
import { el, key, relabel, txt } from './ui/dom';
import { m, msg, onLang, put, t, tn, type Msg } from './i18n';

/** What the game hands over when the scene is loaded. */
export interface BenchWorld {
  renderer: Renderer; world: World; entities: EntityManager; player: Player;
  /** nothing left to generate, mesh or fade in */
  settled(): boolean;
  /** the camera is somewhere else now: no smoothing across */
  cut(): void;
  setTime(t: number): void;
}

// --- the scene ------------------------------------------------------------------------

/** Out of a wood onto a beach: leaves, flowers and shade at one end, a village
 *  and the sea at the other. */
export const SCENE = {
  seed: 31, time: 0.18,
  from: { x: 101.5, y: 67.4, z: -239.5, yaw: 0.1, pitch: -0.08 },
  to: { x: 86, y: 67.2, z: -239, yaw: 1.15, pitch: -0.1 },
  /** seconds from one end to the other; then back again */
  walk: 4,
  mobs: [
    ['sheep', 102, 68, -246], ['sheep', 104, 68, -249], ['cow', 101, 68, -252], ['cow', 104, 68, -254], ['pig', 99, 68, -251], ['horse', 98, 68, -254],
    ['chicken', 91, 67, -243], ['chicken', 89, 67, -244], ['pig', 84, 67, -244], ['villager', 90, 67, -252], ['villager', 88, 67, -256], ['villager', 82, 67, -249],
  ] as [MobKind, number, number, number][],
};

/** The parts of the renderer that not every build has. */
interface Newer {
  /** edge smoothing in the effects' target */
  smooth: boolean;
  /** the lighter versions of the effects for phones */
  phone: boolean;
  /** keep to a render scale; null = automatic */
  holdScale(s: number | null): void;
}

/** Sets the picture for a step, through the player's own settings where it can. */
class Picture {
  readonly can: Can;
  private readonly r: Renderer & Partial<Newer>;
  private readonly smooth: boolean | undefined;

  constructor(r: Renderer, private s: UiSettings & { materials?: boolean }, private world: World) {
    this.r = r;
    this.smooth = this.r.smooth;
    this.can = { materials: 'materials' in s, smooth: 'smooth' in r };
  }

  /** the lighter effects for phones are in use (null: this build has none) */
  get phone(): boolean | null { return this.r.phone ?? null; }

  set(k: Look): void {
    const s = this.s;
    // (gfx/Director passes these on in the next frame)
    s.shadows = k.shadows; s.post = k.post; s.view = this.world.viewDist = k.view; s.scale = k.scale;
    if (this.can.materials) s.materials = k.materials;
    if (this.can.smooth) this.r.smooth = k.smooth;
    this.r.holdScale?.(k.scale || null);
  }

  restore(): void {
    if (this.can.smooth) this.r.smooth = this.smooth;
    this.r.holdScale?.(null);
  }
}

// --- the test ----------------------------------------------------------------------------

interface Result {
  step: Step; fps: number; low: number; w: number; h: number;
  /** ms of the game's own code per frame */
  script: number;
  /** ms from the first drawing command until the GPU has finished the frame */
  gpu: number;
}
interface Minute { n: number; fps: number; low: number; w: number; h: number }

type Phase = 'refresh' | 'asking' | 'ready' | 'settle' | 'count' | 'gpu' | 'heat' | 'done';

const GPU_TIME = 1.5;      // seconds of each step spent timing the GPU
const HEAT_MINUTES = 10;
const READY_FRAMES = 15;   // frames in a row without a new shader before a step starts
const READY_MOST = 12;     // seconds it waits for that at most
const MOST_FRAMES = 240 * 62;

export class Bench {
  /** its place in the world list, never written */
  readonly slot = 'speed test';
  /** nothing to draw: the results are being read, or the screen is timed */
  resting = true;
  /** land is loaded around here, so nothing streams in along the way */
  readonly centre = { x: (SCENE.from.x + SCENE.to.x) / 2, z: (SCENE.from.z + SCENE.to.z) / 2 };

  private root: HTMLElement;
  private bar: HTMLElement;
  private label: HTMLElement;
  private fill: HTMLElement;
  private page: HTMLElement | null = null;
  private g: BenchWorld | null = null;
  private pic: Picture | null = null;
  private kept: UiSettings;
  private list: Step[] = [];
  private results: Result[] = [];
  private minutes: Minute[] = [];
  private at = 0;
  private phase: Phase = 'refresh';
  /** seconds in this phase, and along the path */
  private t = 0;
  private walked = 0;
  private gaps: number[] = [];
  private lastIdle = -1;
  private hz = 0;
  private times = new Float32Array(MOST_FRAMES);
  private n = 0;
  private script = 0;
  private gpu = 0;
  private gpuN = 0;
  private drawn = 0;
  private programs = -1;
  private steady = 0;
  private pixel = new Uint8Array(4);
  private herd: { e: Entity; x: number; y: number; z: number; yaw: number }[] = [];
  /** what stopped the test halfway */
  private trouble: Msg | null = null;
  private lock: { release(): Promise<void> } | null = null;
  private over = false;
  private unlang: () => void;

  /** `pace` shortens every step (tests); `leave` closes the test's world. */
  constructor(parent: HTMLElement, private audio: AudioEngine, private settings: UiSettings, private build: string,
    private leave: () => void, private pace = 1) {
    this.kept = { ...settings };
    // the same for everybody, except the particles a phone would have
    Object.assign(settings, { fov: 70, bob: false, fps: false, fancy: true, hints: false, biomes: false, pickups: false, subs: false, particles: matchMedia('(pointer: coarse)').matches ? 1 : 2 } satisfies Partial<UiSettings>);
    this.root = el('div', '', parent);
    this.root.id = 'bench';
    // it lies over everything and swallows every touch; keys stop here too
    for (const e of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'wheel', 'touchstart', 'touchmove', 'touchend', 'click', 'contextmenu']) {
      this.root.addEventListener(e, (ev) => ev.stopPropagation(), { passive: true });
    }
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKey, true);
    document.addEventListener('visibilitychange', this.onSight);
    parent.classList.add('benching');
    this.bar = el('div', 'bench-bar', this.root);
    this.label = el('span', 'bench-label', this.bar);
    const track = el('i', 'bench-track', this.bar);
    this.fill = el('i', '', track);
    key(this.bar, 'Stop', () => this.stop(), audio, 'bench-stop');
    put(this.label, 'Speed Test: getting ready…');
    this.unlang = onLang(() => { if (this.page) this.show(); });
  }

  /** The scene is loaded: start as soon as the screen has been timed. */
  attach(g: BenchWorld): void {
    this.g = g;
    this.pic = new Picture(g.renderer, this.settings, g.world);
    this.list = steps(this.pic.can, matchMedia('(pointer: coarse)').matches ? 10 : 12);
    g.entities.mobsEnabled = false; // only the animals below
    g.renderer.canvas.addEventListener('webglcontextlost', this.onLost);
    this.place(0);
  }

  /** Hand the player's settings back and take everything down. */
  end(): void {
    if (this.over) return;
    this.over = true;
    this.pic?.restore();
    const s = this.settings as unknown as Record<string, unknown>;
    for (const k of Object.keys(s)) if (!(k in this.kept)) delete s[k];
    Object.assign(this.settings, this.kept);
    this.sleepy();
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKey, true);
    document.removeEventListener('visibilitychange', this.onSight);
    this.g?.renderer.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.unlang();
    this.root.parentElement?.classList.remove('benching');
    this.root.remove();
  }

  // --- called by the game loop ----------------------------------------------------------

  /** A frame while resting: how quickly does this screen refresh? */
  idle(now: number): void {
    if (this.phase !== 'refresh' || !this.g) return;
    if (this.lastIdle >= 0) this.gaps.push(now - this.lastIdle);
    this.lastIdle = now;
    if (this.gaps.length < 50) return;
    this.hz = refreshRate(this.gaps.slice(10));
    this.gaps = [];
    this.lastIdle = -1;
    if (halved(this.hz)) this.askLowPower(); else this.start();
  }

  /** Before the player moves: put the camera on its way. */
  pose(dt: number): void {
    const walk = SCENE.walk;
    // the timing of the GPU sees the whole way too, only quicker
    if (this.phase === 'gpu') this.walked += dt / (GPU_TIME * this.pace) * walk;
    else if (this.phase === 'heat' || this.phase === 'count' || (this.phase === 'settle' && this.list[this.at].settle > walk)) this.walked += dt / this.pace;
    this.place(this.walked);
  }

  before(): void { this.drawn = performance.now(); }

  /** The frame's commands are out. For a while of each step, wait here until
   *  the GPU has carried them out: reading one pixel back can't answer sooner. */
  after(): void {
    if (this.phase !== 'gpu' || this.t < 0.15) return; // (the frames before may still be under way)
    const three = this.g!.renderer.three, gl = three.getContext();
    three.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
    this.gpu += performance.now() - this.drawn;
    this.gpuN++;
  }

  /** The frame is done. */
  frame(p: FramePacer): void {
    const g = this.g;
    if (!g || this.resting) return;
    // the page was away: this step starts over
    if (this.away) { this.away = false; if (this.phase !== 'heat') this.begin(this.at); return; }
    const dt = p.raw / 1000, step = this.list[this.at];
    this.t += dt;
    if (this.phase === 'ready') {
      const now = g.renderer.three.info.programs?.length ?? 0;
      this.steady = now === this.programs && g.settled() ? this.steady + 1 : 0;
      this.programs = now;
      if (this.steady >= READY_FRAMES || this.t > READY_MOST) this.go('settle');
    } else if (this.phase === 'settle') {
      if (this.t >= step.settle * this.pace) { this.go('count'); this.n = 0; this.script = 0; }
    } else if (this.phase === 'count') {
      this.add(p.raw);
      this.script += p.lastBusy;
      if (this.t >= step.count * this.pace) { this.go('gpu'); this.gpu = this.gpuN = 0; }
    } else if (this.phase === 'gpu') {
      if (this.t >= GPU_TIME * this.pace && this.gpuN > 0) this.finish(step);
    } else if (this.phase === 'heat') {
      this.add(p.raw);
      if (this.t >= 60 * this.pace) this.minute();
    }
    this.progress();
  }

  private add(ms: number): void { if (this.n < MOST_FRAMES) this.times[this.n++] = ms; }
  private go(p: Phase): void { this.phase = p; this.t = 0; }

  // --- the steps ------------------------------------------------------------------------------

  private start(): void {
    this.results = [];
    this.minutes = [];
    this.trouble = null;
    this.close();
    this.herdIn();
    void this.awake();
    this.begin(0);
  }

  private begin(i: number): void {
    this.at = i;
    this.resting = this.away = false;
    this.pic!.set(this.list[i].look);
    this.reset();
    this.programs = -1;
    this.steady = 0;
    this.go('ready');
    put(this.label, 'Speed Test {n}/{of}: {what}', { n: i + 1, of: this.list.length, what: this.list[i].name });
  }

  private finish(step: Step): void {
    const { width: w, height: h } = this.g!.renderer.canvas, f = frameStats(this.times, this.n);
    this.results.push({ step, fps: f.fps, low: f.low, w, h, script: this.script / Math.max(1, this.n), gpu: this.gpu / this.gpuN });
    if (this.at + 1 < this.list.length) this.begin(this.at + 1);
    else this.done();
  }

  private stop(): void {
    if (this.phase === 'heat') { if (this.n > 60) this.minute(false); this.done(); } else if (this.results.length) this.done();
    else this.leave();
  }

  private done(): void {
    this.go('done');
    this.resting = true;
    this.sleepy();
    this.show();
  }

  private progress(): void {
    let k: number;
    if (this.phase === 'heat') k = (this.minutes.length + this.t / (60 * this.pace)) / HEAT_MINUTES;
    else {
      const len = (s: Step): number => (s.settle + s.count + GPU_TIME) * this.pace;
      let all = 0, gone = 0;
      this.list.forEach((s, i) => { all += len(s); if (i < this.at) gone += len(s); });
      const s = this.list[this.at];
      gone += this.phase === 'settle' ? this.t : this.phase === 'count' ? s.settle * this.pace + this.t : this.phase === 'gpu' ? (s.settle + s.count) * this.pace + this.t : 0;
      k = gone / all;
    }
    // (in steps of a hundredth: the bar must not cost what is being measured)
    const x = Math.round(Math.min(1, k) * 100);
    if (x !== this.shown) { this.shown = x; this.fill.style.transform = `scaleX(${x / 100})`; }
  }
  private shown = -1;

  // --- a phone gets slower as it warms up -------------------------------------------------------

  private heat(): void {
    this.minutes = [];
    this.close();
    void this.awake();
    this.at = this.list.length - 1;
    this.pic!.set(this.list[this.at].look);
    this.reset();
    this.resting = false;
    this.n = 0;
    this.go('heat');
    put(this.label, 'Heat test, minute {n} of {of}', { n: 1, of: HEAT_MINUTES });
  }

  private minute(more = true): void {
    const { width: w, height: h } = this.g!.renderer.canvas, f = frameStats(this.times, this.n);
    this.minutes.push({ n: this.minutes.length + 1, fps: f.fps, low: f.low, w, h });
    this.n = 0; this.t = 0;
    if (!more) return;
    if (this.minutes.length >= HEAT_MINUTES) { this.done(); return; }
    put(this.label, 'Heat test, minute {n} of {of}. The last one: {fps} fps', { n: this.minutes.length + 1, of: HEAT_MINUTES, fps: Math.round(f.fps) });
  }

  // --- the scene -----------------------------------------------------------------------------------

  /** Everything where it was when the step before began. */
  private reset(): void {
    const g = this.g!;
    this.walked = 0;
    g.setTime(SCENE.time);
    for (const m of this.herd) {
      const e = m.e;
      e.pos.x = m.x; e.pos.y = m.y; e.pos.z = m.z;
      e.vel.x = e.vel.y = e.vel.z = 0;
      e.yaw = m.yaw;
      e.state = 'idle';
      e.stateTime = 1;
    }
    this.place(0);
    g.cut();
  }

  private place(s: number): void {
    const p = this.g!.player, a = SCENE.from, b = SCENE.to, u = s / SCENE.walk % 2, k = u > 1 ? 2 - u : u;
    p.pos.x = a.x + (b.x - a.x) * k; p.pos.y = a.y + (b.y - a.y) * k; p.pos.z = a.z + (b.z - a.z) * k;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.yaw = a.yaw + (b.yaw - a.yaw) * k; p.pitch = a.pitch + (b.pitch - a.pitch) * k;
    p.flying = true;
  }

  private herdIn(): void {
    if (this.herd.length) return;
    const g = this.g!;
    for (const [kind, x, y, z] of SCENE.mobs) {
      const e = g.entities.spawnMob(kind, x + 0.5, y, z + 0.5, 0);
      this.herd.push({ e, x: x + 0.5, y, z: z + 0.5, yaw: (x * 7 + z * 3) % 6 });
    }
  }

  // --- outside events ---------------------------------------------------------------------------------

  private onKey = (e: KeyboardEvent): void => {
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && e.code === 'Escape' && !e.repeat) { if (this.page) this.leave(); else this.stop(); }
  };

  /** (the screen's lock is given back whenever the page is hidden) */
  private onSight = (): void => { if (document.hidden) this.away = true; else if (!this.resting) void this.awake(); };
  private away = false;

  private onLost = (): void => {
    if (this.over) return;
    this.trouble = m('The browser stopped the 3D view during “{what}”. The device probably ran out of memory.', { what: this.list[this.at].name });
    this.done();
  };

  private async awake(): Promise<void> {
    if (this.lock) return;
    try {
      const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void>; addEventListener(t: 'release', f: () => void): void }> } };
      const l = await nav.wakeLock?.request('screen');
      if (!l) return;
      if (this.over || this.resting) { void l.release(); return; }
      this.lock = l;
      l.addEventListener('release', () => { if (this.lock === l) this.lock = null; });
    } catch { /* not here, or not now */ }
  }
  private sleepy(): void { void this.lock?.release().catch(() => { /* gone already */ }); this.lock = null; }

  // --- the pages ------------------------------------------------------------------------------------------

  private close(): void { this.page?.remove(); this.page = null; this.root.classList.remove('open'); }

  private open(cls: string): HTMLElement {
    this.close();
    this.root.classList.add('open');
    return this.page = el('div', `bench-page ${cls}`, this.root);
  }

  /** Half speed before anything is drawn: worth knowing before a minute is spent. */
  private askLowPower(): void {
    this.go('asking');
    const p = this.open('bench-ask'), box = el('div', 'mc-panel bench-box', p);
    txt('h2', 'panel-title', box, 'Speed Test');
    txt('p', 'bench-warn', box, LOW_POWER);
    const row = el('div', 'bench-keys', box);
    key(row, 'Check Again', () => { this.close(); this.go('refresh'); }, this.audio, 'go');
    key(row, 'Test Anyway', () => this.start(), this.audio);
    key(row, 'Back', () => this.leave(), this.audio);
  }

  private show(): void {
    if (this.phase === 'asking') { this.askLowPower(); return; }
    const p = this.open(''), hot = this.minutes.length > 0;
    const main = el('div', 'bench-main', p), side = el('div', 'bench-side', p);
    const head = el('div', 'bench-head', main);
    txt('h2', 'panel-title', head, hot ? 'Heat Test' : 'Speed Test');
    el('span', 'bench-date', head, stamp());
    if (hot) this.table(main, [m('Minute'), m('FPS'), m('1% low'), m('Resolution')], this.minutes.map((x) => ({ name: String(x.n), cells: [rate(x.fps), rate(x.low), `${x.w}×${x.h}`], slow: [x.fps < this.goal() * 0.95, x.low < this.goal() * 0.6, false] })), 'hot');
    else {
      this.table(main, [m('Setting'), m('FPS'), m('1% low'), m('Resolution'), m('Script'), m('Drawing')], this.results.map((r) => ({
        name: r.step.name, cells: [rate(r.fps), rate(r.low), `${r.w}×${r.h}`, ms(r.script), ms(r.gpu)],
        slow: [r.fps < this.goal() * 0.95, r.low < this.goal() * 0.6, false, r.script > FRAME, r.gpu > FRAME],
      })));
    }
    const facts = el('div', 'bench-facts', side);
    if (halved(this.hz)) txt('p', 'bench-warn', facts, LOW_POWER);
    if (this.trouble) txt('p', 'bench-warn', facts, this.trouble);
    if (!hot) txt('p', '', facts, KEY_TO_IT);
    for (const f of this.facts()) el('p', '', facts, f);
    const keys = el('div', 'bench-keys', side);
    const copy = key(keys, 'Copy as Text', () => void this.copy().then((ok) => {
      relabel(copy, ok ? 'Copied' : 'Could not copy');
      setTimeout(() => relabel(copy, 'Copy as Text'), 1500);
    }), this.audio);
    if (!this.trouble) {
      key(keys, 'Run Again', () => this.start(), this.audio);
      if (hot) key(keys, 'Results', () => { this.minutes = []; this.show(); }, this.audio);
      else if (this.results.length === this.list.length) key(keys, 'Heat Test (10 min)', () => this.heat(), this.audio);
    }
    key(keys, 'Back', () => this.leave(), this.audio, 'go');
  }

  /** what the frame rate is held against: sixty, or what the screen can do */
  private goal(): number { return halved(this.hz) ? this.hz : 60; }

  private table(parent: HTMLElement, heads: Msg[], rows: { name: string | Msg; cells: string[]; slow: boolean[] }[], cls = ''): void {
    const tb = el('div', `bench-table ${cls}`, parent);
    tb.setAttribute('role', 'table');
    const line = (c: string): HTMLElement => { const r = el('div', c, tb); r.setAttribute('role', 'row'); return r; };
    const h = line('bench-row head');
    for (const x of heads) txt('span', '', h, x);
    for (const r of rows) {
      const e = line('bench-row');
      if (typeof r.name === 'string') el('span', 'name', e, r.name); else txt('span', 'name', e, r.name);
      r.cells.forEach((c, i) => el('span', r.slow[i] ? 'slow' : '', e, c));
    }
  }

  /** The device, line by line. */
  private facts(): string[] {
    const r = this.g!.renderer, gl = r.three.getContext(), { browser, system } = browserName(navigator.userAgent);
    let gpu = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    } catch { /* a lost context answers nothing */ }
    const has = (x: string): string => { try { return gl.getExtension(x) ? t('yes##it has it') : t('no##it has it not'); } catch { return '?'; } };
    const phone = this.pic!.phone;
    return [
      t('Screen {w}×{h}, pixel ratio {r}, {hz} Hz', { w: innerWidth, h: innerHeight, r: Math.round(devicePixelRatio * 100) / 100, hz: this.hz || '?' }),
      t('Graphics: {gpu}', { gpu: gpu || '?' }),
      `EXT_color_buffer_float: ${has('EXT_color_buffer_float')}`,
      `EXT_color_buffer_half_float: ${has('EXT_color_buffer_half_float')}`,
      tn(navigator.hardwareConcurrency || 1, '{browser}, {system}, {n} core', '{browser}, {system}, {n} cores', { browser, system }),
      ...(phone === null ? [] : [t(phone ? 'Effects: phone version' : 'Effects: full version')]),
      t('Build {id}', { id: this.build || 'dev' }),
    ];
  }

  private text(): string {
    const out = [`${t('Speed Test')} ${stamp()}`];
    for (const r of this.results) out.push(`${msg(r.step.name)}: ${t('{fps} fps, 1% low {low}, {w}×{h}, script {script} ms, drawing {gpu} ms', { fps: rate(r.fps), low: rate(r.low), w: r.w, h: r.h, script: ms(r.script), gpu: ms(r.gpu) })}`);
    for (const x of this.minutes) out.push(t('Heat test, minute {n}: {fps} fps, 1% low {low}, {w}×{h}', { n: x.n, fps: rate(x.fps), low: rate(x.low), w: x.w, h: x.h }));
    if (halved(this.hz)) out.push(msg(LOW_POWER));
    if (this.trouble) out.push(msg(this.trouble));
    return [...out, ...this.facts()].join('\n');
  }

  private async copy(): Promise<boolean> {
    const text = this.text();
    try { await navigator.clipboard.writeText(text); return true; } catch { /* no permission, or plain http */ }
    const a = el('textarea', 'sr-only', this.root);
    a.value = text;
    a.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* nothing left to try */ }
    a.remove();
    return ok;
  }
}

const FRAME = 1000 / 60;
const LOW_POWER = m('This screen only refreshes 30 times a second. On an iPhone that is Low Power Mode: it holds the browser at 30 fps. Turn it off (Settings > Battery) and test again.');
const KEY_TO_IT = m('Script: the game’s own work for one frame. Drawing: from the first drawing command until the graphics chip is done. In ms; 60 fps needs both under 16.7.');
const rate = (v: number): string => String(Math.round(v));
const ms = (v: number): string => v.toFixed(1);
const stamp = (): string => { const d = new Date(), two = (n: number): string => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
