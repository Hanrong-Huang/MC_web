// The full-screen map: ground you have been over in its real colours, the rest
// as a grey sketch, with the start, your bed, the place you last died and the
// rifts' gates on it. Drag to move, wheel or two fingers to zoom. A gate that
// was beaten can be travelled to from its card, and one that was entered can be looked
// into (RiftLayer.ts). The right button, or a long press, puts up a flag; dots lead there (WayGuide.ts). The picture is made a few
// milliseconds at a time (mapData.ts), coarse first.

import type { AudioEngine } from '../engine/Audio';
import type { World } from '../engine/World';
import { bindingFor, normalizeCode } from '../engine/Keybinds';
import { m, put, putAttr, type Msg } from '../i18n';
import { gateIcon, ICON_H, ICON_W, type SignId } from '../rifts/gate/signs';
import type { GateMark } from '../rifts/gate/Gates';
import type { GateId } from '../rifts/places';
import { SHEETS } from './riftSheet';
import { ABILITIES, ABILITY_OF } from '../abilities/ids';
import { LINES } from '../engine/pets/data';
import { RIFT_NAMES, RIFT_PETS } from '../rifts/ids';
import type { RiftSave } from '../rifts/Rifts';
import { closeKey, el, key, tip, txt } from './dom';
import { Seen, TILE, Tiles, type MapDim, type Paint, type Tile } from './mapData';
import { flagPicture, type Flag } from './MapFlag';
import { RiftLayer, type LayerHost } from './RiftLayer';
import { touchUI } from './TouchControls';
import { drawWay } from './WayGuide';
import './worldmap.css';

type At = { x: number; y: number; z: number };
export interface MapHost {
  root: HTMLElement; world: World; audio: AudioEngine; paint: Paint;
  me(): { x: number; y: number; z: number; yaw: number; dim: MapDim };
  gates(dim: MapDim): GateMark[];
  rift(id: GateMark['id']): RiftSave | undefined;
  spots(): { spawn: At; bed: At | null; death: (At & { dim: MapDim }) | null; /** the old gate to the Nether */ old?: At };
  /** milliseconds a frame may spend on drawing */
  budget(): number;
  /** why the player can't travel right now, or null */
  wait(): Msg | null;
  travel(g: GateMark): void;
  /** the rifts' own sheets, and the one you are in now */
  layer: Omit<LayerHost, 'audio' | 'paint'>; inside(): GateId | null;
  /** a picture of the place behind a gate */
  picture(id: GateMark['id'], done: (c: HTMLCanvasElement) => void): void;
  /** the flag: read it, put it up, take it down */
  flag(): Flag | null; setFlag(f: Flag | null): void;
  /** the way there from where you are (its last point is the flag), and a number that changes with it */
  way(): { x: number; z: number }[]; wayNew(): number;
  /** the map went up or came down */
  onToggle(open: boolean): void;
}

const Z_MIN = 0.12, Z_MAX = 3;
interface Mark { key: string; x: number; y: number; z: number; el: HTMLButtonElement; w: number; h: number; gate?: GateMark; name: Msg }

/** small pictures for the ordinary places */
const PLACE: Record<'spawn' | 'bed' | 'death' | 'me', [string[], Record<string, string>]> = {
  spawn: [['..krrrk....', '..krrrrrk..', '..krrrrrrrk', '..krrrrrk..', '..krrrk....', '..kwk......', '..kwk......', '..kwk......', '..kwk......', '.kkwkk.....', '.kwwwk.....', '.kkkkk.....'], { k: '#1c1511', r: '#f5bd4f', w: '#f4ead4' }],
  bed: [['kkk.........', 'kwk.........', 'kwkkkkkkkkk.', 'kwwwkrrrrrkk', 'kwwwkrrrrrrk', 'kwwwkrrrrrrk', 'kbbbbbbbbbbk', 'kbkkkkkkkkbk', 'kkk......kkk'], { k: '#1c1511', w: '#f4ead4', r: '#e2574a', b: '#8a5a33' }],
  me: [['.....w.....', '....www....', '....www....', '...wwwww...', '...wwwww...', '..wwwwwww..', '..wwwwwww..', '.wwwwwwwww.', '.www...www.', 'ww.......ww'], { w: '#f4ead4' }],
  death: [['..kkkkkkk..', '.kwwwwwwwk.', 'kwwwwwwwwwk', 'kwkkwwwkkwk', 'kwkkwwwkkwk', 'kwwwwkwwwwk', '.kwwwwwwwk.', '..kwkwkwk..', '..kwkwkwk..', '..kkkkkkk..'], { k: '#1c1511', w: '#f0e9dc' }],
};
function picture(kind: keyof typeof PLACE, px: number): HTMLCanvasElement {
  const [rows, pal] = PLACE[kind], c = document.createElement('canvas');
  c.width = rows[0].length * px; c.height = rows.length * px;
  const x = c.getContext('2d')!;
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i * px, j * px, px, px); } }));
  return c;
}
const WINDS = [m('north'), m('northeast'), m('east'), m('southeast'), m('south'), m('southwest'), m('west'), m('northwest')];

const MEDAL: Record<number, Msg> = { 1: m('Bronze'), 2: m('Silver'), 3: m('Gold') };

export class WorldMap {
  readonly seen: Seen;
  private tiles: Tiles | null = null;
  private box: HTMLElement | null = null;
  private cv!: HTMLCanvasElement;
  private layer!: HTMLElement;
  private card!: HTMLElement;
  private where!: HTMLElement;
  private how!: HTMLElement;
  private wayAt = -1;
  private tabs: Partial<Record<MapDim, HTMLButtonElement>> = {};
  private marks: Mark[] = [];
  private dim: MapDim = 'overworld';
  /** middle of the view (blocks) and pixels per block */
  private x = 0; private z = 0; private zoom = 0.7;
  private w = 0; private h = 0; private dpr = 1;
  private dirty = true;
  private todo: [number, number, number][] = [];
  private todoKey = '';
  private stampT = 0;
  private sel: Mark | null = null;
  private pinned = false;
  private closeT = 0;
  private waitT = 0;
  private drawnAt = '';
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private off: (() => void)[] = [];
  private deep: RiftLayer | null = null;
  /** a long press on its way to becoming a flag */
  private press: { x: number; y: number; t: number } | null = null;
  private touch = false;
  /** the slowest piece of work since the map was opened, ms (for tests) */
  worst = 0;

  constructor(private host: MapHost) { this.seen = new Seen(host.world, host.paint); }

  get open(): boolean { return this.box !== null; }
  toggle(): void { if (this.open) this.close(); else this.show(); }

  show(): void {
    if (this.open) return;
    const h = this.host, me = h.me();
    h.audio.ui('open');
    this.seen.around(me.x, me.z);
    this.tiles ??= new Tiles(h.world.seed, h.world.generator.genV, this.seen, h.paint);
    this.tiles.stamp = this.seen.version;
    this.dim = me.dim; this.x = me.x; this.z = me.z; this.worst = 0;

    const box = this.box = el('div', 'world-map', h.root);
    box.setAttribute('role', 'dialog');
    putAttr(box, 'aria-label', 'Map');
    this.cv = el('canvas', 'wm-canvas', box);
    this.layer = el('div', 'wm-marks', box);
    const head = el('div', 'wm-head', box);
    const seg = el('div', 'mc-seg wm-tabs', head);
    this.tabs = {};
    for (const [d, name] of [['overworld', 'Overworld'], ['nether', 'The Hearth']] as const) {
      const b = put(el('button', 'seg-btn', seg), name);
      b.type = 'button';
      b.onclick = () => { if (this.dim !== d) { h.audio.ui('tab'); this.turn(d); } };
      this.tabs[d] = b;
    }
    const shut = closeKey(head, () => this.close());
    shut.classList.add('wm-close');
    const side = el('div', 'wm-side', box);
    const tool = (what: string, label: string, run: () => void): void => {
      const b = el('button', 'wm-tool', side);
      b.type = 'button'; b.appendChild(what === 'me' ? picture('me', 2) : el('span', '', undefined, what));
      tip(b, label);
      b.onclick = () => { h.audio.play('click'); run(); };
    };
    tool('+', 'Zoom in', () => this.scale(1.6, this.w / 2, this.h / 2));
    tool('−', 'Zoom out', () => this.scale(1 / 1.6, this.w / 2, this.h / 2));
    tool('me', 'Show where I am', () => this.home());
    const low = el('div', 'wm-low', box);
    this.how = el('div', 'wm-how', low);
    this.where = el('div', 'wm-where', low);
    this.card = el('div', 'mc-panel wm-card hidden', box);
    this.card.addEventListener('pointerenter', () => { this.closeT = 0; });
    this.card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.pinned) this.closeT = 0.25; });

    this.wire();
    this.measure();
    // far enough out to see the nearest gate as well as yourself
    const near = Math.min(...h.gates(this.dim).map((g) => Math.hypot(g.x - me.x, g.z - me.z)), 420);
    this.zoom = Math.max(0.3, Math.min(1.2, Math.min(this.w, this.h) / 2 / (near + 70)));
    this.turn(this.dim);
    h.onToggle(true);
    this.step(12);
    this.draw();
    const here = h.inside();
    if (here) this.look(here, null, true);
  }

  /** Into a rift's own sheet. `alone`: there is no way back to the big map (you are in it). */
  look(id: GateId, from: { x: number; y: number } | null, alone = false): void {
    if (!this.box || this.deep) return;
    this.select(null);
    const h = this.host;
    this.deep = new RiftLayer(this.box, { ...h.layer, audio: h.audio, paint: h.paint }, id, from, () => { this.deep = null; if (alone) this.close(); else this.dirty = true; }, alone, () => this.close());
  }

  close(): void {
    if (!this.box) return;
    this.host.audio.ui('close');
    for (const f of this.off) f();
    this.off = [];
    this.box.remove();
    this.box = null;
    this.marks = []; this.sel = null; this.todo = []; this.fingers.clear(); this.deep = null; this.press = null;
    this.host.onToggle(false);
  }

  /** Show one of the two worlds. */
  private turn(dim: MapDim): void {
    const me = this.host.me();
    if (dim !== this.dim) { // one step in the Nether is eight up here
      const k = dim === 'nether' ? 1 / 8 : 8;
      if (me.dim === dim) { this.x = me.x; this.z = me.z; } else { this.x = me.x * k; this.z = me.z * k; }
    }
    this.dim = dim;
    for (const d of ['overworld', 'nether'] as const) { this.tabs[d]!.classList.toggle('on', d === dim); this.tabs[d]!.setAttribute('aria-pressed', String(d === dim)); }
    this.select(null);
    this.layer.replaceChildren();
    this.marks = [];
    const { spawn, bed, death, old } = this.host.spots();
    if (dim === 'overworld') {
      this.place('spawn', spawn, m('Where you began'), picture('spawn', 2));
      if (bed) this.place('bed', bed, m('Where you wake up'), picture('bed', 2));
    }
    if (old && dim === 'overworld') { const c = gateIcon('nether', 'cleared', 2, false); c.style.width = `${ICON_W * 1.6}px`; c.style.height = `${ICON_H * 1.6}px`; this.place('old', old, m('The Old Hearth, the way down'), c); }
    if (death && death.dim === dim) this.place('death', death, m('Where you last died'), picture('death', 2));
    const f = this.host.flag();
    if (f && f.dim === dim && !this.isGoal(f)) this.place('flag', { x: f.x, y: 0, z: f.z }, m('Your flag'), flagPicture(2));
    for (const g of this.host.gates(dim)) {
      const pic = gateIcon(g.id as SignId, g.state, 2);
      pic.style.width = `${ICON_W * 1.6}px`; pic.style.height = `${ICON_H * 1.6}px`;
      this.place(g.id, g, g.state === 'unknown' ? m('Unknown rift') : m(RIFT_NAMES[g.id]), pic, g);
    }
    // a place that is the goal carries the flag itself
    if (f && f.dim === dim) for (const mk of this.marks) if (mk.key !== 'flag' && this.same(mk, f)) mk.el.appendChild(flagPicture(1)).className = 'wm-goal';
    const touch = touchUI();
    put(this.how, f && f.dim === dim ? (touch ? m('Press and hold another place to move the flag') : m('Right-click another place to move the flag')) : touch ? m('Press and hold a place to put your flag there') : m('Right-click a place to put your flag there'));
    this.dirty = true;
  }
  private same(at: At, f: Flag): boolean { return f.y !== undefined && Math.abs(at.x - f.x) < 1.5 && Math.abs(at.z - f.z) < 1.5; }
  /** Is the flag at one of the places that have a mark of their own? */
  private isGoal(f: Flag): boolean {
    const { spawn, bed, death, old } = this.host.spots();
    return (this.dim === 'overworld' && [spawn, bed, old].some((q) => !!q && this.same(q, f))) || (!!death && death.dim === this.dim && this.same(death, f)) || this.host.gates(this.dim).some((g) => this.same(g, f));
  }

  private place(k: string, at: At, name: Msg, pic: HTMLCanvasElement, gate?: GateMark): void {
    const b = el('button', `wm-mark${gate ? ` gate ${gate.state}` : ''}`, this.layer);
    b.type = 'button';
    putAttr(b, 'aria-label', name);
    el('i', 'wm-arrow', b);
    b.appendChild(pic);
    const mk: Mark = { key: k, x: at.x, y: at.y, z: at.z, el: b, w: 44, h: 48, gate, name };
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !this.pinned) { this.closeT = 0; this.select(mk); } });
    b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.pinned) this.closeT = 0.25; });
    b.addEventListener('pointerdown', (e) => { this.touch = e.pointerType !== 'mouse'; if (e.button === 2 && k !== 'flag') { e.preventDefault(); this.goal(mk); } });
    b.onclick = (e) => {
      this.host.audio.play('click');
      // the mouse has seen the card already: a click goes in
      if (gate && gate.id in SHEETS && gate.state !== 'unknown' && !this.touch && e.detail > 0 && !b.classList.contains('edge')) { this.enter(mk); return; }
      if (this.sel === mk && this.pinned) { this.select(null); return; }
      this.select(mk, true);
      if (b.classList.contains('edge')) this.go(mk.x, mk.z); // from the rim: bring it into view
    };
    this.marks.push(mk);
  }

  private enter(mk: Mark): void { const [x, y] = this.spot(mk); if (mk.gate && mk.gate.id in SHEETS) this.look(mk.gate.id as GateId, { x, y }); }

  /** Make a place the goal, or no longer. */
  private goal(mk: Mark, up = true): void {
    const h = this.host;
    h.setFlag(up ? { x: mk.x, z: mk.z, y: mk.y, dim: this.dim } : null);
    h.audio.play(up ? 'pop' : 'click', 0.7);
    this.turn(this.dim);
    const now = this.marks.find((q) => q.key === mk.key);
    if (now) this.select(now, true);
    this.draw();
  }

  /** Put the flag up here (there is only one), or take it down. */
  private plant(p: { x: number; y: number } | null): void {
    const h = this.host;
    h.setFlag(p && { x: Math.floor(this.x + (p.x - this.w / 2) / this.zoom) + 0.5, z: Math.floor(this.z + (p.y - this.h / 2) / this.zoom) + 0.5, dim: this.dim });
    h.audio.play(p ? 'pop' : 'click', 0.7);
    this.turn(this.dim);
    if (p) { const mk = this.marks.find((q) => q.key === 'flag'); if (mk) this.select(mk, true); }
    this.draw();
  }

  // --- its card ---------------------------------------------------------------------------

  private select(mk: Mark | null, pin = false): void {
    if (mk === this.sel && pin === this.pinned) return;
    this.sel?.el.classList.remove('sel');
    this.refresh = null;
    this.sel = mk; this.pinned = !!mk && pin; this.closeT = 0;
    const c = this.card;
    c.classList.toggle('hidden', !mk);
    if (!mk) return;
    mk.el.classList.add('sel');
    c.replaceChildren();
    c.classList.toggle('pic', !!mk.gate);
    if (mk.gate) {
      const pic = el('div', `wm-pic ${mk.gate.state}`, c);
      this.host.picture(mk.gate.id, (p) => { const a = document.createElement('canvas'); a.width = p.width; a.height = p.height; a.getContext('2d')!.drawImage(p, 0, 0); pic.prepend(a); });
      if (mk.gate.state === 'unknown') el('b', '', pic, '?');
    }
    const me = this.host.me(), g = mk.gate, near = me.dim === this.dim;
    const top = el('div', 'wm-card-top', c);
    txt('div', 'wm-name', top, mk.name);
    if (pin && !g) closeKey(top, () => this.select(null));
    const dist = Math.round(Math.hypot(mk.x - me.x, mk.z - me.z)), wind = WINDS[(Math.round(Math.atan2(mk.x - me.x, me.z - mk.z) / (Math.PI / 4)) + 8) % 8];
    const far = (): void => { if (near) put(el('div', 'wm-line', c), dist < 12 ? m('You are here') : m('{n} blocks to the {wind}', { n: dist, wind })); };
    const coords = (): void => { txt('div', 'wm-line', c, m('At {x}, {y}, {z}', { x: Math.floor(mk.x), y: Math.floor(mk.y), z: Math.floor(mk.z) })); };
    if (mk.key === 'flag') { txt('div', 'wm-line', c, m('At {x}, {z}', { x: Math.floor(mk.x), z: Math.floor(mk.z) })); far(); key(c, 'Take it down', () => this.plant(null), this.host.audio, 'wm-go'); } else if (!g) { coords(); far(); } else if (g.state === 'unknown') { txt('div', 'wm-line', c, 'Not explored yet'); far(); } else {
      const s = this.host.rift(g.id);
      if (g.state === 'entered') {
        txt('div', 'wm-line', c, m('Part {n} reached, {min} min so far', { n: (s?.part ?? 0) + 1, min: Math.max(1, Math.round((s?.time ?? 0) / 60)) }));
        far();
        txt('div', 'wm-line dim', c, 'Walk in to go on from your last camp');
        if (g.id in SHEETS) key(c, 'Look inside', () => this.enter(mk), this.host.audio, 'wm-go', 'search');
      } else {
        coords(); far();
        if (s?.cleared) txt('div', 'wm-line', c, m('Beaten in {min} min, {falls} falls', { min: Math.max(1, Math.round(s.cleared.time / 60)), falls: s.cleared.falls }));
        const able = ABILITY_OF[g.id];
        const won = el('div', 'wm-won', c), bit = (label: string, v: Msg): void => { const b = el('div', '', won); txt('span', 'dim', b, label); txt('b', '', b, v); };
        bit('Medal', MEDAL[s?.cleared?.medal ?? 1] ?? MEDAL[1]);
        if (able) bit('Ability', ABILITIES[able].name);
        bit('Pet', m(LINES.find((l) => l.id === RIFT_PETS[g.id])?.forms[0].name ?? '-'));
        const row = el('div', 'wm-two', c);
        const go = key(row, 'Teleport', () => { if (this.host.wait()) return; const to = g; this.close(); this.host.travel(to); }, this.host.audio, 'go wm-go');
        if (g.id in SHEETS) key(row, 'Look inside', () => this.enter(mk), this.host.audio, 'wm-go', 'search');
        const why = el('div', 'wm-line dim wm-why', c);
        this.refresh = () => { const w = this.host.wait(); go.disabled = !!w; why.classList.toggle('hidden', !w); if (w) put(why, w); };
        this.refresh();
      }
    }
    if (mk.key !== 'flag') {
      const f = this.host.flag(), is = !!f && f.dim === this.dim && this.same(mk, f);
      if (is || !near || dist >= 12) key(c, is ? 'Take the flag down' : 'Show me the way', () => this.goal(mk, !is), this.host.audio, `wm-go${g ? ' tight' : ''}`);
    }
    if (!near && (mk.key === 'flag' || this.host.flag()?.dim === this.dim && this.same(mk, this.host.flag()!))) txt('div', 'wm-line dim', c, 'The way shows once you are in that world');
    this.seat();
  }
  private refresh: (() => void) | null = null;

  /** The card goes beside its mark, or along the bottom of a narrow screen. */
  private seat(): void {
    const mk = this.sel, c = this.card;
    if (!mk) return;
    const sheet = this.w < 600;
    c.classList.toggle('sheet', sheet);
    if (sheet) { c.style.left = c.style.top = ''; return; }
    const [px, py] = this.spot(mk), cw = c.offsetWidth || 250, ch = c.offsetHeight || 120;
    const x = px + 32 + cw < this.w - 70 ? px + 32 : px - 32 - cw;
    c.style.left = `${Math.round(Math.max(8, Math.min(this.w - cw - 8, x)))}px`;
    c.style.top = `${Math.round(Math.max(60, Math.min(this.h - ch - 8, py - ch / 2)))}px`;
  }

  // --- moving about -----------------------------------------------------------------------------

  private go(x: number, z: number): void { this.x = x; this.z = z; this.dirty = true; this.seat(); }
  private home(): void { const me = this.host.me(); if (me.dim !== this.dim) this.turn(me.dim); this.select(null); this.go(me.x, me.z); }
  private scale(k: number, px: number, py: number): void {
    const z = Math.max(Z_MIN, Math.min(Z_MAX, this.zoom * k)), bx = this.x + (px - this.w / 2) / this.zoom, bz = this.z + (py - this.h / 2) / this.zoom;
    this.zoom = z;
    this.go(bx - (px - this.w / 2) / z, bz - (py - this.h / 2) / z);
  }

  private wire(): void {
    const cv = this.cv, on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions): void => cv.addEventListener(t, f, o);
    const local = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    on('pointerdown', (e) => {
      if (e.button === 2) { this.plant(local(e)); e.preventDefault(); return; }
      if (e.button > 0) return;
      this.fingers.set(e.pointerId, local(e));
      if (this.fingers.size === 1) this.moved = 0;
      this.press = e.pointerType !== 'mouse' && this.fingers.size === 1 ? { ...local(e), t: 0.55 } : null;
      try { cv.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      e.preventDefault();
    });
    on('pointermove', (e) => {
      const p = local(e), was = this.fingers.get(e.pointerId);
      if (e.pointerType === 'mouse') this.point(p);
      if (!was) return;
      if (this.fingers.size === 1) this.go(this.x - (p.x - was.x) / this.zoom, this.z - (p.y - was.y) / this.zoom);
      else {
        // two fingers: the spot between them stays under them
        const [a, b] = [...this.fingers.entries()].slice(0, 2), other = a[0] === e.pointerId ? b[1] : a[1];
        const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y);
        this.go(this.x - (p.x - was.x) / 2 / this.zoom, this.z - (p.y - was.y) / 2 / this.zoom);
        if (d0 > 8 && d1 > 8) this.scale(d1 / d0, (p.x + other.x) / 2, (p.y + other.y) / 2);
      }
      this.moved += Math.hypot(p.x - was.x, p.y - was.y);
      if (this.moved > 9) this.press = null;
      was.x = p.x; was.y = p.y;
    });
    const up = (e: PointerEvent): void => {
      const long = !!this.press && this.press.t <= 0;
      this.press = null;
      if (!this.fingers.delete(e.pointerId) || long) return;
      if (!this.fingers.size && this.moved < 8) this.select(null); // a tap on the open map
    };
    on('pointerup', up); on('pointercancel', up);
    this.box!.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const p = local(e); this.scale(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * 0.005), p.x, p.y); }, { passive: false });
    // the browser's own pinch on iPhones
    this.box!.addEventListener('gesturestart', (e) => e.preventDefault());
    // nothing here reaches the game under it
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'contextmenu'] as const) this.box!.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); });
    const keys = (e: KeyboardEvent): void => {
      const c = normalizeCode(e.code), pan = 90 / this.zoom;
      if (c === 'Tab' || c === 'Enter' || c === 'Space') return; // (moving between the marks)
      if (c === 'F2' || c === 'F11' || c === 'F12' || c === 'F5') return;
      e.stopPropagation();
      if (e.repeat && !c.startsWith('Arrow')) return;
      if (this.deep && c !== bindingFor('map')) { if (this.deep.key(c)) e.preventDefault(); return; }
      if (c === 'Escape' && this.sel) this.select(null);
      else if (c === 'Escape' || c === bindingFor('map')) this.close();
      else if (c === 'ArrowLeft' || c === 'KeyA') this.go(this.x - pan, this.z); else if (c === 'ArrowRight' || c === 'KeyD') this.go(this.x + pan, this.z);
      else if (c === 'ArrowUp' || c === 'KeyW') this.go(this.x, this.z - pan); else if (c === 'ArrowDown' || c === 'KeyS') this.go(this.x, this.z + pan);
      else if (c === 'Equal' || c === 'NumpadAdd') this.scale(1.4, this.w / 2, this.h / 2); else if (c === 'Minus' || c === 'NumpadSubtract') this.scale(1 / 1.4, this.w / 2, this.h / 2);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', keys, true);
    const size = (): void => { this.measure(); this.seat(); this.deep?.measure(); };
    window.addEventListener('resize', size);
    this.off.push(() => document.removeEventListener('keydown', keys, true), () => window.removeEventListener('resize', size));
  }

  /** The coordinates under the pointer. */
  private point(p: { x: number; y: number }): void {
    this.where.textContent = `${Math.floor(this.x + (p.x - this.w / 2) / this.zoom)}, ${Math.floor(this.z + (p.y - this.h / 2) / this.zoom)}`;
  }

  private measure(): void {
    const b = this.box!;
    this.w = b.clientWidth || window.innerWidth; this.h = b.clientHeight || window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.dirty = true;
  }

  // --- the picture --------------------------------------------------------------------------------

  /** While the map is up: a few milliseconds of drawing, and only if something changed. */
  update(dt: number): void {
    if (!this.box) return;
    if (this.deep) { this.deep.update(dt); return; } // (it covers everything)
    if (this.press && this.press.t > 0 && (this.press.t -= dt) <= 0) this.plant(this.press);
    if (this.closeT > 0 && (this.closeT -= dt) <= 0) this.select(null);
    if ((this.waitT -= dt) <= 0) { this.waitT = 0.25; if (this.sel?.gate?.state === 'cleared') this.refresh?.(); }
    if ((this.stampT -= dt) <= 0) { this.stampT = 2; this.tiles!.stamp = this.seen.version; this.todoKey = ''; }
    if (this.wayAt !== this.host.wayNew()) { this.wayAt = this.host.wayNew(); this.dirty = true; }
    const me = this.host.me(), at = `${Math.round(me.x)},${Math.round(me.z)},${me.yaw.toFixed(1)}`;
    if (at !== this.drawnAt) { this.drawnAt = at; this.dirty = true; }
    if (this.step(this.host.budget())) this.dirty = true;
    if (this.dirty) this.draw();
  }

  /** dots of this level are at least one screen pixel wide */
  private lod(): number { return Math.max(1, Math.min(6, Math.ceil(Math.log2(1 / (this.zoom * this.dpr)) - 0.01))); }

  private span(lod: number): [number, number, number, number] {
    const s = TILE << lod, hw = this.w / 2 / this.zoom, hh = this.h / 2 / this.zoom;
    return [Math.floor((this.x - hw) / s), Math.floor((this.z - hh) / s), Math.floor((this.x + hw) / s), Math.floor((this.z + hh) / s)];
  }

  /** Make tiles for `ms`: a rough picture of the whole view first, then from the middle out. */
  private step(ms: number): boolean {
    const t0 = performance.now(), until = t0 + ms, tiles = this.tiles!, fine = this.lod(), rough = Math.min(6, fine + 2);
    const k = `${this.dim}|${fine}|${this.span(fine).join()}|${tiles.stamp}`;
    if (k !== this.todoKey) {
      this.todoKey = k; this.todo = [];
      for (const lod of rough === fine ? [fine] : [fine, rough]) {
        const [x0, z0, x1, z1] = this.span(lod), s = TILE << lod, list: [number, number, number, number][] = [];
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const t = tiles.get(this.dim, lod, x, z);
          if (tiles.fresh(t) || (lod !== fine && t?.whole)) continue;
          list.push([lod, x, z, Math.hypot((x + 0.5) * s - this.x, (z + 0.5) * s - this.z)]);
        }
        list.sort((a, b) => b[3] - a[3]); // (taken from the end)
        for (const [l, x, z] of list) this.todo.push([l, x, z]);
      }
    }
    let did = false;
    while (this.todo.length) {
      const [lod, x, z] = this.todo[this.todo.length - 1];
      did = true;
      if (!tiles.work(this.dim, lod, x, z, until)) break;
      this.todo.pop();
      if (performance.now() > until) break;
    }
    this.worst = Math.max(this.worst, performance.now() - t0);
    return did;
  }
  /** Is everything in view drawn as finely as it gets? */
  get finished(): boolean { return this.todo.length === 0; }

  private spot(mk: Mark): [number, number] { return [this.w / 2 + (mk.x - this.x) * this.zoom, this.h / 2 + (mk.z - this.z) * this.zoom]; }

  private draw(): void {
    this.dirty = false;
    const c = this.cv.getContext('2d')!, d = this.dpr, tiles = this.tiles!, fine = this.lod();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = this.dim === 'nether' ? '#6b5f5c' : '#8d8a83';
    c.fillRect(0, 0, this.cv.width, this.cv.height);
    const X = (b: number): number => Math.round((this.w / 2 + (b - this.x) * this.zoom) * d), Y = (b: number): number => Math.round((this.h / 2 + (b - this.z) * this.zoom) * d);
    for (let lod = 6; lod >= fine; lod--) {
      const [x0, z0, x1, z1] = this.span(lod), s = TILE << lod;
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) continue;
      c.imageSmoothingEnabled = (1 << lod) * this.zoom * d < 1.6;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const t: Tile | undefined = tiles.get(this.dim, lod, x, z);
        if (!t || (!t.whole && t.row === 0)) continue;
        const a = X(x * s), b = Y(z * s);
        c.drawImage(t.canvas, a, b, X((x + 1) * s) - a, Y((z + 1) * s) - b);
      }
    }
    // you
    const me = this.host.me();
    if (me.dim === this.dim) {
      c.setTransform(d, 0, 0, d, 0, 0);
      const way = this.host.way();
      if (way.length > 1) drawWay(c, way.map((q) => ({ x: this.w / 2 + (q.x - this.x) * this.zoom, y: this.h / 2 + (q.z - this.z) * this.zoom })), 11, 2, 22);
      c.translate(this.w / 2 + (me.x - this.x) * this.zoom, this.h / 2 + (me.z - this.z) * this.zoom);
      c.rotate(-me.yaw);
      c.beginPath(); c.moveTo(0, -17); c.lineTo(7, 9); c.lineTo(0, 4); c.lineTo(-7, 9); c.closePath();
      c.fillStyle = '#fff'; c.strokeStyle = '#1c1511'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.fill();
    }
    // marks out of view wait at the rim, on the line to where they are
    const L = 30, T = 78, R = this.w - 30, B = this.h - 34, cx = this.w / 2, cy = this.h / 2;
    for (const mk of this.marks) {
      let [px, py] = this.spot(mk);
      if (mk.key === 'spawn') { px += 7; py -= 11; } else if (mk.key === 'flag') { px += 6; py -= 10; } // (the flag's foot marks the spot)
      const out = px < L || px > R || py < T || py > B;
      if (out) {
        const dx = px - cx, dy = py - cy, k = Math.min(dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : 9, dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : 9);
        px = cx + dx * k; py = cy + dy * k;
        mk.el.style.setProperty('--turn', `${Math.atan2(dy, dx)}rad`);
      }
      mk.el.classList.toggle('edge', out);
      mk.el.style.transform = `translate(${Math.round(px - mk.w / 2)}px, ${Math.round(py - mk.h / 2)}px)`;
    }
    this.seat();
  }

  dispose(): void { if (this.box) { for (const f of this.off) f(); this.box.remove(); this.box = null; } }
}
