// The way from the title into a world. The title's evening sky stays; the hills
// go down, and the ground around the place where you will stand rises piece by
// piece into a small island. How much of it is there is how far the loading is.
// Then the view goes down to it and into the world, in one movement that the
// game's own camera ends (engine/arrival). Saving and leaving shows the title's
// picture with one line, and the title comes up over it.

import type { Atlas } from '../engine/Textures';
import { ARRIVE, type Arrival, type Pose } from '../engine/arrival';
import { clamp01, damp, smooth, smoother, turnTo } from '../engine/ease';
import { Island, dissolve, type Land } from './Island';
import { TitleBackdrop } from './TitleBackdrop';
import { touchUI } from './TouchControls';
import { m, put, type Msg } from '../i18n';

const TIPS = [
  m('Punch a tree to get wood, then craft planks and a crafting table.'),
  m('Sleep in a bed at night to skip to morning and set your spawn.'),
  m('Torches keep monsters from spawning nearby.'),
  m('Carry a compass to see the minimap; a clock tells the time.'),
  m('Give a wolf a bone to tame it.'),
  m('Weaken a monster, then throw a Rift Orb at it to keep it as a pet.'),
  m('Sprinting drains hunger faster.'),
  m('The recipe book lays out the crafting grid for you. Green recipes are ready.'),
  m('Water cancels fall damage. Jump in!'),
  m('A ring of any stone, two wide and three high inside, and a Kindling: that is a way down.'),
];
const KEY_TIPS = [
  m('Hold Shift while clicking a slot to quick-move the whole stack.'),
  m('Hover a slot and press 1-9 to swap it with that hotbar slot.'),
  m('Drag a held stack over several slots to share it out.'),
  m('Press F3 for coordinates, F1 to hide the HUD, F2 for a screenshot.'),
  m('Press L for the Almanac, H for every key.'),
];
const TOUCH_TIPS = [
  m('Push the stick up to the lock and let go to keep running.'),
  m('Tap a stack twice to send it across, hold it to take half.'),
  m('Hold a hotbar slot and let go to throw an item.'),
  m('Move and resize the buttons in Settings, Touch, Edit Layout.'),
  m('Hold a crafting result to make as many as you can.'),
];
/** how long one tip stays */
const TIP_MS = 5200;
/** (in `k`) where the sky and then the island give way to the world, and where the game must be drawing by */
const SKY = [2.6, 1.75], GROUND = [2.1, 1.3], BEHIND = 2.9;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

export class LoadingScreen {
  /** what is up: a world on its way in, or one being put away */
  mode: 'world' | 'save' | null = null;
  private sky: TitleBackdrop;
  private cv = document.createElement('canvas');
  private island: Island;
  private box = document.createElement('div');
  private title: HTMLElement | null = null;
  private bar: HTMLElement | null = null;
  private tips: ReturnType<typeof setInterval> | null = null;
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private reduced = false;
  private target = 0;
  private shown = 0;
  private eye = { x: 0, y: 64, z: 0 };
  private ground = 64;
  private yaw = 0;
  /** the way round the island it is being looked at from, and the one it turns to */
  private round = 0;
  private aim: number | null = null;
  private way: Arrival | null = null;
  private fov = 70;
  private pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, k: 0 };
  /** without the flight: when the screen began to go */
  private going = 0;
  private behind: (() => void) | null = null;
  private gone: (() => void) | null = null;

  constructor(atlas: Atlas) {
    this.sky = new TitleBackdrop(atlas);
    this.sky.canvas.className = 'load-sky pix';
    this.cv.className = 'load-sky pix';
    this.cv.setAttribute('aria-hidden', 'true');
    this.box.className = 'load-box';
    this.island = new Island(atlas);
    try { this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* old browser */ }
  }

  mount(parent: HTMLElement, title: string | Msg, mode: 'world' | 'save'): void {
    if (this.mode === mode && this.title && !this.way && !this.going) { put(this.title, title); return; }
    this.gone = null;
    this.unmount();
    this.mode = mode;
    this.target = this.shown = 0; this.way = null; this.going = 0; this.aim = null;
    this.island.reset();
    parent.append(this.sky.canvas, this.cv, this.box);
    const box = this.box;
    box.innerHTML = '';
    box.className = `load-box ${mode}`;
    this.title = el('div', 'load-title', box);
    put(this.title, title);
    this.bar = el('div', 'load-line', box);
    if (mode === 'world') {
      this.bar.setAttribute('role', 'progressbar'); this.bar.setAttribute('aria-valuemin', '0'); this.bar.setAttribute('aria-valuemax', '100');
      const tip = el('div', 'load-tip', box), all = [...TIPS, ...(touchUI() ? TOUCH_TIPS : KEY_TIPS)];
      let i = Math.floor(Math.random() * all.length);
      const next = (): void => { tip.classList.remove('in'); void tip.offsetWidth; put(tip, all[i++ % all.length]); tip.classList.add('in'); };
      next();
      this.tips = setInterval(next, TIP_MS);
    } else this.bar.classList.add('busy');
    this.t0 = this.last = performance.now();
    const frame = (now: number): void => { this.raf = requestAnimationFrame(frame); this.draw(now); };
    this.raf = requestAnimationFrame(frame);
    this.draw(this.t0);
  }

  unmount(): void {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.tips) { clearInterval(this.tips); this.tips = null; }
    this.sky.canvas.remove(); this.cv.remove(); this.box.remove();
    this.island.reset();
    this.mode = null; this.title = null; this.way = null; this.going = 0;
    const b = this.behind, g = this.gone; this.behind = this.gone = null; b?.(); g?.();
  }

  /** The ground to show: the player's eyes, where they look, and the world around them. */
  setLand(eye: { x: number; y: number; z: number }, ground: number, yaw: number, fov: number, land: Land): void {
    this.eye = { ...eye }; this.ground = ground; this.yaw = yaw; this.fov = fov;
    this.round = yaw + 1.5;
    this.island.setLand(eye.x, ground, eye.z, yaw, land);
  }
  /** The side the view will go down from: come round to it in good time. */
  face(yaw: number): void { this.aim = yaw; }

  /** gen / mesh: the share of the ground that is made, and that is ready to be drawn. */
  setProgress(gen: number, mesh: number): void { this.target = Math.max(this.target, Math.min(0.97, gen * 0.6 + mesh * 0.4)); }

  /** The world is ready. Resolves as soon as it has to be drawn behind this screen;
   *  `gone` is called once nothing of the screen is left. */
  finish(way: Arrival | null, gone: () => void): Promise<void> {
    const now = performance.now();
    this.target = 1;
    this.island.poll(now, true);
    this.box.classList.add('out');
    this.gone = gone;
    if (way && !this.reduced && this.island.any) {
      way.far = this.far();
      way.side = turnTo(0, this.round - way.yaw);
      way.settle();
      this.way = way; way.now(now);
    } else this.going = now;
    return new Promise((done) => { this.behind = done; });
  }

  /** The screen for saving goes, over the title that is up behind it by now. */
  leave(gone: () => void): void { this.box.classList.add('out'); this.gone = gone; this.going = performance.now(); }

  /** How far out the island fits the picture, in the path's own measure. */
  private far(): number {
    const wide = Math.max(0.3, innerWidth / Math.max(1, innerHeight));
    return 3.75 * Math.tan(35 * Math.PI / 180) / Math.tan(this.fov * Math.PI / 360) * Math.max(1, 1.25 / wide);
  }

  private draw(now: number): void {
    // (30 a second is plenty while the world is being made; the flight gets them all)
    const dt = (now - this.last) / 1000;
    if (!this.way && !this.going && now > this.t0 && dt < 0.03) return;
    this.last = now;
    const t = (now - this.t0) / 1000, way = this.way, far = this.far();
    let k = far, sky = 0, land = 0;
    if (way) {
      const s = way.now(now);
      k = way.k(s);
      way.at(k, this.pose);
      const q = (r: number[]): number => clamp01((r[0] - k) / (r[0] - r[1]));
      sky = q(SKY); land = q(GROUND);
      if (k <= BEHIND || s >= ARRIVE) { const b = this.behind; this.behind = null; b?.(); }
    } else {
      if (this.going) { sky = land = clamp01((now - this.going - 60) / 380); const b = this.behind; this.behind = null; b?.(); }
      if (this.aim !== null) this.round += turnTo(this.round, this.aim) * (1 - Math.exp(-1.6 * dt));
      else if (!this.reduced) this.round += dt * 0.09;
      const y = this.round;
      this.pose = { x: this.eye.x + Math.sin(y) * 8 * far, y: this.eye.y + 7 * far, z: this.eye.z + Math.cos(y) * 8 * far, yaw: y, pitch: -0.72, k: far };
    }
    // the hills sink out of the way; on the flight down they go on sinking
    this.sky.lift = this.mode === 'save' ? 0 : (this.reduced ? 1 : smoother(t / 1.1)) + (way ? 1 - k / far : 0);
    this.sky.draw(now);
    dissolve(this.sky.canvas, sky);
    if (this.mode === 'world') {
      this.shown = this.target === 1 ? Math.min(1, this.shown + dt * 2.4) : damp(this.shown, this.target, 3.2, dt);
      const pct = Math.round(this.shown * 100);
      if (this.bar) { this.bar.style.setProperty('--p', String(this.shown)); this.bar.setAttribute('aria-valuenow', String(pct)); }
      const cv = this.cv, W = this.sky.canvas.width, H = this.sky.canvas.height;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      this.island.poll(now);
      // it hangs a little above the middle, and comes into it on the way down
      this.island.draw(cv, this.pose, this.fov, (0.12 - 0.17 * clamp01((this.island.high - 9) / 20)) * smooth((k - 2.6) / (far - 2.6)), this.shown, way ? smooth((far - k) / (far - 2)) : 0, now, this.reduced);
      dissolve(cv, land);
    }
    if (sky >= 1 && land >= 1) { const g = this.gone; this.gone = null; g?.(); }
  }
}
