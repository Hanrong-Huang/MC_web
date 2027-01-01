// Your own page of the unfinished world. Four tiles in a row set its rules:
// which way is down, whether you see it through your own eyes or from the side,
// the hour, and colour or pencil. Stand still on one and it changes; what is
// chosen is kept.

import * as THREE from 'three';
import { clamp01, damp, reducedMotion, smooth } from '../../engine/ease';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import type { Mood } from '../audio';
import { INK_U } from '../ink/wash';
import type { Air } from '../run/Level';
import type { Run } from '../run/Run';
import { ROW, TILES, TOP } from './home';
import { NightSky } from './sky';
import { air, Stage } from './stage';
import { G } from './yard';

/** how long to stand on one, and how long until the hour moves on again */
const HOLD = 0.35, HOUR = 1.1;
/** (kept as numbers in the save) */
type Rule = 'side' | 'hour' | 'line';

const HOURS: { name: Msg; air: Air }[] = [
  { name: m('Morning'), air: air([0.86, 0.72, 0.62], [0.36, 0.52, 0.8], [0.9, 0.76, 0.62], [0.46, 0.43, 0.45], [0.6, 0.56, 0.56], [0.95, 0.68, 0.44], 70, 190, [-0.7, 0.34, 0.4]) },
  { name: m('Noon'), air: air([0.7, 0.8, 0.88], [0.2, 0.46, 0.86], [0.86, 0.8, 0.68], [0.5, 0.51, 0.54], [0.72, 0.74, 0.78], [0.95, 0.88, 0.74], 80, 200, [-0.3, 0.85, 0.35]) },
  { name: m('Evening'), air: air([0.72, 0.4, 0.3], [0.22, 0.2, 0.46], [0.86, 0.46, 0.26], [0.42, 0.33, 0.36], [0.5, 0.36, 0.36], [0.95, 0.45, 0.2], 70, 185, [0.75, 0.28, 0.35]) },
  { name: m('Night'), air: air([0.035, 0.05, 0.11], [0.012, 0.02, 0.06], [0.05, 0.06, 0.13], [0.17, 0.19, 0.29], [0.1, 0.13, 0.22], [0.2, 0.26, 0.42], 60, 170, [0.35, 0.8, -0.4]) },
];
/** the paper everything is drawn on, by the hour */
const SHEETS: Air[] = [1, 1.05, 0.9, 0.5].map((v, i) => {
  const p = [0.835 * v, 0.765 * v, (i === 3 ? 0.8 : 0.625) * v];
  return air(p, p.map((c) => c * 1.02), p, [0.52 * v, 0.5 * v, 0.46 * v], [v, 0.97 * v, 0.92 * v], [0.5 * v, 0.46 * v, 0.4 * v], 70, 190, [-0.35, 0.8, 0.4]);
});

/** The pictures over the tiles, 64 by 64 each: what the rule is now. */
type Pen = CanvasRenderingContext2D;
const INK = '#3a3128';
const arrow = (c: Pen, up: boolean): void => {
  c.save(); c.translate(32, 32); if (up) c.scale(1, -1);
  c.fillStyle = '#8f5fb0'; c.fillRect(-6, -20, 12, 22); c.beginPath(); c.moveTo(-17, 0); c.lineTo(17, 0); c.lineTo(0, 18); c.fill();
  c.fillStyle = INK; c.fillRect(-20, 21, 40, 4); c.restore();
};
const cube = (c: Pen, flat: boolean): void => {
  const face = (col: string, ...p: number[]): void => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
  if (flat) { face('#4d7fc4', 16, 16, 48, 16, 48, 48, 16, 48); face('#79a6e0', 20, 20, 44, 20, 44, 24, 20, 24); return; }
  face('#79a6e0', 32, 10, 52, 20, 32, 31, 12, 20); face('#4d7fc4', 12, 22, 31, 33, 31, 55, 12, 44); face('#345c99', 52, 22, 33, 33, 33, 55, 52, 44);
};
const sun = (c: Pen, n: number): void => {
  const disc = (x: number, y: number, r: number, col: string): void => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  if (n === 3) { disc(32, 32, 17, '#6f86b8'); disc(40, 26, 14, '#f3ead6'); return; }
  const y = n === 1 ? 30 : 40, col = n === 2 ? '#dd6a35' : '#e8ab2e';
  disc(32, y, 11, col); c.strokeStyle = col; c.lineWidth = 4;
  for (let i = 0; i < 8; i++) { const a = i * 0.785, s = Math.sin(a), k = Math.cos(a); c.beginPath(); c.moveTo(32 + k * 16, y + s * 16); c.lineTo(32 + k * 22, y + s * 22); c.stroke(); }
  if (n !== 1) { c.fillStyle = '#f3ead6'; c.fillRect(6, 44, 52, 16); c.fillStyle = INK; c.fillRect(8, 43, 48, 4); }
};
const house = (c: Pen, line: boolean): void => {
  const w = new Path2D('M16 30H48V54H16Z'), r = new Path2D('M10 31L32 11L54 31Z'), d = new Path2D('M27 40H37V54H27Z');
  if (line) { c.strokeStyle = INK; c.lineWidth = 2.5; for (const p of [w, r, d]) c.stroke(p); return; }
  c.fillStyle = '#6aa65b'; c.fill(w); c.fillStyle = '#c8473c'; c.fill(r); c.fillStyle = '#f0c24a'; c.fill(d);
};

const COLD = new THREE.Color(0xffffff), WARM = new THREE.Color(0xffe2a0);

export class Homeland extends Stage {
  override tune = 5;
  private now: Air = air([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], 60, 180);
  readonly air = this.now;
  private page: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private signs: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private stars: NightSky | null = null;
  private card: HTMLElement;
  private title: HTMLElement;
  private sub: HTMLElement;
  private shown = '';
  private seen = '';
  private on = -1;
  private t = 0;
  private armed = false; private stay = false;
  private used = false;
  /** how far the pencil has come: the radius that still has its colour */
  private hue = 200;
  private heard: Partial<Mood> = { colour: 1 };
  private readonly set: Record<Rule, number>;

  constructor(run: Run) {
    super(run);
    const bag = run.save.bag ??= {};
    this.set = { side: bag.side ? 1 : 0, hour: Math.min(3, Math.max(0, Math.floor(bag.hour ?? 0))), line: bag.line ? 1 : 0 };
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    this.page = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.magFilter = THREE.NearestFilter;
    TILES.forEach((x, i) => {
      for (const up of [1, -1] as const) {
        const g = new THREE.PlaneGeometry(1.9, 1.9), uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / 4);
        const s = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide }));
        s.position.set(x + 0.5, up > 0 ? G + 2.7 : TOP - 2.7, ROW - 1.3); s.rotation.z = up > 0 ? 0 : Math.PI;
        this.signs.push(s); run.scene.add(s);
      }
    });
    this.card = el('div', 'gate-card', run.host.root); this.card.setAttribute('role', 'status'); this.card.style.setProperty('--gate', '#ffd98a');
    this.title = el('div', 'gate-name', this.card); this.sub = el('div', 'gate-sub', this.card);
    this.cues = [{ id: 'h-tiles', when: () => run.t > 6 && this.on < 0 && Math.abs(run.player.pos.z - ROW) < 24, done: () => this.used, text: () => m('You make the rules here. Stand on one of the four tiles for a moment') }];
    this.hue = this.set.line ? -30 : 200;
    this.blend(1);
  }

  begin(): void {
    this.look(0);
    this.draw();
    if (this.set.side) this.view(0);
  }

  private view(secs: number): void {
    const v = this.run.view;
    v.flat = !!this.set.side; v.wide = 1;
    v.set(this.set.side ? { kind: 'side', yaw: 0, on: { x: TILES[0], z: ROW + 0.5 }, dist: 17, lift: 2.4, rise: 1.6, fov: 42, wide: 15, tall: 58 } : null, secs);
  }

  // --- the tiles ----------------------------------------------------------------------------

  private text(i: number): Msg {
    if (i === 0) return this.run.player.up > 0 ? m('Down Is Down') : m('Down Is Up');
    if (i === 1) return this.set.side ? m('Seen From the Side') : m('Through Your Own Eyes');
    if (i === 2) return HOURS[this.set.hour].name;
    return this.set.line ? m('Only Drawn') : m('In Colour');
  }

  private change(i: number): void {
    const run = this.run, s = this.set, bag = run.save.bag ??= {};
    this.used = true;
    if (i === 0) { this.stay = true; run.flip.ready = true; const up = run.player.up; if (run.flip.turn()) run.sfx(up > 0 ? 'flip' : 'flipBack'); return; }
    if (i === 1) { s.side = 1 - s.side; this.view(1.2); run.sfx('turnOn', { pitch: s.side * 5 }); }
    if (i === 2) { s.hour = (s.hour + 1) % 4; run.sfx('hour', { vol: 0.6 }); }
    if (i === 3) { s.line = 1 - s.line; run.sfx(s.line ? 'wash' : 'splash', { vol: 0.8 }); }
    bag.side = s.side; bag.hour = s.hour; bag.line = s.line;
    this.draw();
  }

  /** What is chosen, on the signs over the tiles. */
  private draw(): void {
    const c = this.page, up = this.run.player.up < 0, s = this.set, key = `${up}${s.side}${s.hour}${s.line}`;
    if (key === this.seen) return;
    this.seen = key;
    for (let i = 0; i < 4; i++) {
      c.save(); c.translate(i * 64, 0);
      c.fillStyle = INK; c.fillRect(0, 0, 64, 64); c.fillStyle = '#f3ead6'; c.fillRect(3, 3, 58, 58);
      if (i === 0) arrow(c, up); else if (i === 1) cube(c, !!s.side); else if (i === 2) sun(c, s.hour); else house(c, !!s.line);
      c.restore();
    }
    this.tex.needsUpdate = true;
  }

  private say(i: number): void {
    const key = i < 0 ? '' : `${i}${this.seen}`;
    if (key === this.shown) return;
    this.shown = key;
    this.card.classList.toggle('show', i >= 0);
    if (i < 0) return;
    put(this.title, this.text(i));
    put(this.sub, i === 2 ? m('Stay on the tile and time moves on') : m('Stand on the tile for a moment to change the rule'));
  }

  // --- each frame ------------------------------------------------------------------------------

  update(_dt: number, real: number): void {
    const run = this.run, p = run.player, open = run.host.playing() && !p.dead;
    let at = -1, near = -1;
    if (Math.abs(p.pos.z - ROW - 0.5) < 3.4 && (p.up > 0 ? p.pos.y < G + 3 : p.pos.y > TOP - 5)) for (let i = 0; i < 4; i++) {
      const dx = Math.abs(p.pos.x - TILES[i] - 0.5);
      if (dx < 2) near = i;
      if (dx < 1.3 && Math.abs(p.pos.z - ROW - 0.5) < 1.4 && p.onGround) at = i;
    }
    // (turned over you come down on the same tile: it waits until you have been off it)
    if (this.stay && p.onGround && at !== 0) this.stay = false;
    if (at !== this.on) { this.on = at; this.t = 0; this.armed = at >= 0 && !(at === 0 && this.stay); }
    // (running over one is no choice)
    if (at >= 0 && this.armed && open && !run.view.moving && Math.hypot(p.vel.x, p.vel.z) < 1.2) {
      this.t += real;
      if (this.t > HOLD) { this.change(at); this.armed = at === 2; this.t = at === 2 ? HOLD - HOUR : 0; }
    }
    this.draw();
    this.say(near);
    for (let i = 0; i < this.signs.length; i++) {
      const s = this.signs[i], lit = i >> 1 === near, b = lit && !reducedMotion() ? 1.08 + 0.04 * Math.sin(run.t * 5) : 1;
      s.scale.setScalar(damp(s.scale.x, b, 10, real)); s.material.color.copy(lit ? WARM : COLD);
    }
    this.blend(reducedMotion() ? 1 : 1 - Math.exp(-2.2 * real));
    this.look(real);
    this.stars?.update(real, run.host.renderer.camera.position);
  }

  /** The light goes over to the hour's own. */
  private blend(k: number): void {
    const a = this.now, l = smooth(clamp01(1 - (this.hue + 30) / 110)), h = HOURS[this.set.hour].air, s = SHEETS[this.set.hour];
    for (const n of ['fog', 'top', 'low', 'ambient', 'sky', 'key'] as const) { TMP.copy(h[n]).lerp(s[n], l); a[n].lerp(TMP, k); }
    a.dir.lerp(h.dir, k).normalize();
    a.near += (h.near - a.near) * k; a.far += (h.far - a.far) * k;
    const night = this.set.hour === 3 && !this.set.line;
    if (night && !this.stars) this.stars = new NightSky(this.run.scene, 150); else if (!night && this.stars) { this.stars.dispose(); this.stars = null; }
  }

  /** Colour or pencil: it spreads from the tile that was stood on. */
  private look(real: number): void {
    const u = INK_U.uInk.value, box = INK_U.uInkBox.value, to = this.set.line ? -30 : 200;
    if (this.hue !== to) this.hue = reducedMotion() ? to : to > this.hue ? Math.min(to, this.hue + real * 90) : Math.max(to, this.hue - real * (this.hue > 90 ? 400 : 75));
    box.set(TILES[3] + 0.5, ROW + 0.5, this.hue, 0);
    u.x = this.hue >= 200 ? 0 : 2;
  }

  override mood(): Partial<Mood> { return this.heard; }
  override bounds(): [number, number] { return [G - 14, TOP + 16]; }
  dispose(): void {
    const run = this.run;
    INK_U.uInk.value.set(0, 0, 0, 0); INK_U.uInkBox.value.set(0, 0, 0, 0);
    run.view.flat = false;
    for (const s of this.signs) { run.scene.remove(s); s.geometry.dispose(); s.material.dispose(); }
    this.tex.dispose(); this.stars?.dispose(); this.card.remove();
  }
}
const TMP = new THREE.Color();
