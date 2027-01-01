// Looking into a rift from the map: its own sheet (riftSheet.ts) opens out of the
// gate's mark and fills the screen. What was walked is drawn, the rest is blank.
// Drag to move, wheel or two fingers to zoom. Once the rift is beaten, its gate
// and every camp can be travelled to from here. It lives inside the big map.

import type { AudioEngine } from '../engine/Audio';
import { m, put, putAttr, type Msg } from '../i18n';
import type { GateId } from '../rifts/places';
import { riftMap } from '../rifts/build';
import { RIFT_NAMES } from '../rifts/ids';
import type { RiftSave } from '../rifts/Rifts';
import { closeKey, el, key, tip, txt } from './dom';
import type { Paint } from './mapData';
import { onSheet, sheet, SHEETS, type Walked } from './riftSheet';

export interface LayerHost {
  audio: AudioEngine; paint: Paint; walked: Walked;
  /** how far you have come; `beaten`: this is another run through a beaten one */
  rift(id: GateId): (RiftSave & { beaten?: boolean }) | undefined;
  /** you, if you are in this rift */
  inside(id: GateId): { x: number; y: number; z: number; up: number; yaw: number } | null;
  wait(): Msg | null;
  /** to the gate, or to camp `i` of a beaten rift */
  go(id: GateId, camp: number | null): void;
}
interface Pin { x: number; y: number; el: HTMLButtonElement; camp: number; name: string }

export class RiftLayer {
  private box: HTMLElement;
  private cv: HTMLCanvasElement;
  private pins: Pin[] = [];
  private pic: HTMLCanvasElement;
  private card: HTMLElement;
  private sel: Pin | null = null;
  private x = 0; private y = 0; private zoom = 1; private least = 0.1;
  private w = 1; private h = 1; private dpr = 1;
  private dirty = true;
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private waitT = 0;
  private going = 0;
  private refresh: (() => void) | null = null;

  /** `from`: where on the screen it opens (the gate's mark); `back`: the map it came from, if there is one */
  constructor(parent: HTMLElement, private host: LayerHost, readonly id: GateId, from: { x: number; y: number } | null, private back: () => void, alone: boolean, private shut: () => void) {
    const k = SHEETS[id], s = host.rift(id), done = !!s?.cleared, me = host.inside(id), last = done ? k.camps.length - 1 : Math.min(s?.part ?? 0, k.camps.length - 1);
    if (!host.walked.has(id)) host.walked.way(id, last);
    if (me) host.walked.see(id, me.x, me.y, me.z, me.up);
    this.pic = sheet(id, done, host.walked, host.paint);
    const box = this.box = el('div', `rift-sheet ${id}`, parent);
    box.style.background = k.back; box.style.setProperty('--ink', k.ink);
    this.cv = el('canvas', 'wm-canvas', box);
    const layer = el('div', 'wm-marks', box);
    const head = el('div', 'rs-head', box);
    if (!alone) { const b = key(head, 'Map', () => this.leave(), host.audio, 'rs-back', 'map'); tip(b, 'Back to the map'); }
    const name = el('div', 'rs-title', head);
    txt('div', 'rs-name', name, m(RIFT_NAMES[id]));
    put(el('div', 'rs-state', name), done ? m('Beaten') : m('Part {n} of {max}', { n: last + 1, max: k.camps.length }));
    if (done && !me) key(head, 'To the gate', () => this.travel(null), host.audio, 'go rs-gate');
    closeKey(head, () => this.shut()).classList.add('wm-close');
    this.card = el('div', 'mc-panel wm-card hidden', box);

    const land = riftMap(id);
    k.camps.slice(0, last + 1).forEach((c, i) => {
      const at = land.all(c.mark)[0], p = at && onSheet(id, at);
      if (!p) return;
      const b = el('button', `rs-pin${!done && i === last ? ' now' : ''}`, layer); b.type = 'button';
      el('i', '', b); txt('span', '', b, c.name);
      const pin: Pin = { x: (p[0] + 0.5) * k.K, y: (p[1] + 0.5) * k.K, el: b, camp: i, name: c.name };
      b.onclick = () => { host.audio.play('click'); this.select(this.sel === pin ? null : pin); };
      this.pins.push(pin);
    });
    this.measure();
    // as large as its height allows, at the furthest camp (or where you are)
    const at = this.spot() ?? this.pins[this.pins.length - 1] ?? { x: this.pic.width / 2, y: this.pic.height / 2 }, wide = this.pic.width / this.pic.height > this.w / this.h * 1.3;
    this.least = Math.min(this.w / this.pic.width, this.h / this.pic.height) * 0.92;
    this.zoom = wide ? Math.max(this.least, (this.h - 96) / this.pic.height * 0.92) : Math.max(this.least, Math.min((this.h - 80) / this.pic.height, (this.w - 40) / this.pic.width));
    // (and leaning to the side you came from)
    const from1 = this.pins[this.pins.length - 2], lean = me || !from1 ? 0 : Math.max(-0.3, Math.min(0.3, (from1.x - at.x) / 2 * this.zoom / this.w)) * this.w / this.zoom;
    this.x = wide ? at.x + lean : this.pic.width / 2; this.y = wide ? this.pic.height / 2 : this.pic.height / 2 - 26 / this.zoom;
    this.hold();
    this.wire();
    if (from) { box.style.setProperty('--ox', `${from.x}px`); box.style.setProperty('--oy', `${from.y}px`); box.classList.add('opening'); }
    this.draw();
    host.audio.ui('open');
  }

  /** where you stand on the sheet, in its pixels */
  private spot(): { x: number; y: number } | null {
    const me = this.host.inside(this.id), k = SHEETS[this.id], p = me && onSheet(this.id, me);
    return p ? { x: (p[0] + 0.5) * k.K, y: (p[1] + 0.5) * k.K } : null;
  }

  // --- its camps ---------------------------------------------------------------------------

  private select(p: Pin | null): void {
    this.sel?.el.classList.remove('sel');
    this.sel = p; this.refresh = null;
    const c = this.card; c.classList.toggle('hidden', !p); c.replaceChildren();
    if (!p) return;
    p.el.classList.add('sel');
    txt('div', 'wm-name', el('div', 'wm-card-top', c), p.name);
    const s = this.host.rift(this.id);
    if (!s?.cleared) { txt('div', 'wm-line dim', c, s?.beaten ? 'On a run you walk. In your home there you can teleport' : p.camp === (s?.part ?? 0) ? 'You start here when you walk in' : 'Reached. Once the rift is beaten you can travel here'); this.seat(); return; }
    const go = key(c, 'Teleport', () => this.travel(p.camp), this.host.audio, 'go wm-go'), why = el('div', 'wm-line dim wm-why', c);
    this.refresh = () => { const w = this.host.wait(); go.disabled = !!w; why.classList.toggle('hidden', !w); if (w) put(why, w); };
    this.refresh(); this.seat();
  }
  private travel(camp: number | null): void {
    const w = this.host.wait();
    if (w) { put(this.box.querySelector('.rs-state')!, w); return; }
    const { host, id } = this; this.shut(); host.go(id, camp);
  }
  private seat(): void {
    const p = this.sel, c = this.card;
    if (!p) return;
    const sheetLike = this.w < 600; c.classList.toggle('sheet', sheetLike);
    if (sheetLike) { c.style.left = c.style.top = ''; return; }
    const [px, py] = this.on(p), cw = c.offsetWidth || 230, ch = c.offsetHeight || 100;
    c.style.left = `${Math.round(Math.max(8, Math.min(this.w - cw - 8, px - cw / 2)))}px`;
    c.style.top = `${Math.round(py + 34 + ch < this.h ? py + 34 : py - ch - 30)}px`;
  }

  // --- moving about ------------------------------------------------------------------------

  private on(p: { x: number; y: number }): [number, number] { return [this.w / 2 + (p.x - this.x) * this.zoom, this.h / 2 + (p.y - this.y) * this.zoom]; }
  /** the sheet never leaves the screen */
  private hold(): void {
    const hw = this.w / 2 / this.zoom, hh = this.h / 2 / this.zoom, clamp = (v: number, half: number, size: number, pad: number): number => (half * 2 >= size ? size / 2 : Math.max(half - pad, Math.min(size - half + pad, v)));
    this.x = clamp(this.x, hw, this.pic.width, 60 / this.zoom); this.y = clamp(this.y, hh, this.pic.height, 90 / this.zoom);
    this.dirty = true;
  }
  private scale(k: number, px: number, py: number): void {
    const z = Math.max(this.least, Math.min(5, this.zoom * k)), bx = this.x + (px - this.w / 2) / this.zoom, by = this.y + (py - this.h / 2) / this.zoom;
    this.zoom = z; this.x = bx - (px - this.w / 2) / z; this.y = by - (py - this.h / 2) / z;
    this.hold();
  }
  private wire(): void {
    const cv = this.cv, local = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const r = this.box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => { if (e.button > 0) return; this.fingers.set(e.pointerId, local(e)); if (this.fingers.size === 1) this.moved = 0; try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ } e.preventDefault(); e.stopPropagation(); });
    cv.addEventListener('pointermove', (e) => {
      const p = local(e), was = this.fingers.get(e.pointerId);
      if (!was) return;
      e.stopPropagation();
      const two = this.fingers.size > 1, half = two ? 2 : 1;
      this.x -= (p.x - was.x) / half / this.zoom; this.y -= (p.y - was.y) / half / this.zoom;
      if (two) { const o = [...this.fingers.entries()].find(([i]) => i !== e.pointerId)![1], d0 = Math.hypot(was.x - o.x, was.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y); if (d0 > 8 && d1 > 8) this.scale(d1 / d0, (p.x + o.x) / 2, (p.y + o.y) / 2); }
      this.hold();
      this.moved += Math.hypot(p.x - was.x, p.y - was.y); was.x = p.x; was.y = p.y;
    });
    const up = (e: PointerEvent): void => { if (this.fingers.delete(e.pointerId) && !this.fingers.size && this.moved < 8) this.select(null); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    this.box.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const p = local(e); this.scale(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * 0.005), p.x, p.y); }, { passive: false });
  }
  /** A key while it is up; true when it was for this. */
  key(c: string): boolean {
    const pan = 90 / this.zoom;
    if (c === 'Escape') { if (this.sel) this.select(null); else this.leave(); return true; }
    if (c === 'ArrowLeft' || c === 'KeyA') this.x -= pan; else if (c === 'ArrowRight' || c === 'KeyD') this.x += pan;
    else if (c === 'ArrowUp' || c === 'KeyW') this.y -= pan; else if (c === 'ArrowDown' || c === 'KeyS') this.y += pan;
    else if (c === 'Equal' || c === 'NumpadAdd') this.scale(1.4, this.w / 2, this.h / 2); else if (c === 'Minus' || c === 'NumpadSubtract') this.scale(1 / 1.4, this.w / 2, this.h / 2);
    else return false;
    this.hold();
    return true;
  }
  /** Back into the mark it came from. */
  private leave(): void {
    if (this.going) return;
    this.host.audio.ui('close');
    this.box.classList.remove('opening'); this.box.classList.add('closing');
    this.going = 0.3;
  }

  measure(): void {
    const b = this.box;
    this.w = b.clientWidth || window.innerWidth; this.h = b.clientHeight || window.innerHeight; this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.dirty = true;
  }
  /** Every frame; false once it has closed. */
  update(dt: number): boolean {
    if (this.going && (this.going -= dt) <= 0) { this.dispose(); this.back(); return false; }
    if ((this.waitT -= dt) <= 0) { this.waitT = 0.25; this.refresh?.(); }
    if (this.dirty) this.draw();
    return true;
  }
  private draw(): void {
    this.dirty = false;
    const c = this.cv.getContext('2d')!, d = this.dpr, z = this.zoom * d;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = SHEETS[this.id].back; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.imageSmoothingEnabled = z < 1.5; c.imageSmoothingQuality = 'high';
    c.setTransform(z, 0, 0, z, this.cv.width / 2 - this.x * z, this.cv.height / 2 - this.y * z);
    c.drawImage(this.pic, 0, 0);
    // (the sheet has no edges: it runs out into what is behind it)
    const { width: W, height: H } = this.pic, E = Math.min(W, H) * 0.09, back = SHEETS[this.id].back;
    for (const [x, y, w, h, x0, y0, x1, y1] of [[-1, -1, W + 2, E, 0, 0, 0, E], [-1, H - E, W + 2, E + 1, 0, H, 0, H - E], [-1, -1, E, H + 2, 0, 0, E, 0], [W - E, -1, E + 1, H + 2, W, 0, W - E, 0]]) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, back); g.addColorStop(1, `${back}00`); c.fillStyle = g; c.fillRect(x, y, w, h);
    }
    const me = this.spot();
    if (me) {
      const [px, py] = this.on(me);
      c.setTransform(d, 0, 0, d, px * d, py * d);
      c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fillStyle = '#fff'; c.strokeStyle = '#1c1511'; c.lineWidth = 3; c.stroke(); c.fill();
      c.beginPath(); c.arc(0, 0, 3.6, 0, 7); c.fillStyle = '#e2574a'; c.fill();
    }
    for (const p of this.pins) { const [px, py] = this.on(p); p.el.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`; }
    this.seat();
  }
  dispose(): void { this.box.remove(); }
}
