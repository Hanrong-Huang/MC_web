// How the ill parts of the land lead you through what they need: a line that says
// what to do and how much of it is done, bits of light that drift the way it lies,
// the outline of the spot itself the first time. Only who gets no nearer for a while,
// or asks with the key for tips, is shown the way outright: lights along the ground
// and a mark with the distance. The parts (wood.ts, cliffs.ts, flats.ts) say what is
// next; once one of a kind is done, they are left to find the others more on their own.

import * as THREE from 'three';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import { hudStack } from '../../ui/hudStack';
import { touchUI } from '../../ui/TouchControls';
import { WayGuide } from '../../ui/WayGuide';
import { CX, CZ } from '../Chunk';
import { LIT, P, particles } from '../gfx/Particles';
import { bindingFor, keyMsg } from '../Keybinds';
import type { Place } from './ids';
import type { LandGen } from './LandGen';
import type { LandHost } from './TideLand';

const { abs, atan2, cos, floor, hypot, max, min, random, round, sin, PI } = Math;
type V3 = { x: number; y: number; z: number };

/** what an ill part wants done now */
export interface Lead {
  /** changes when it is something else to do */
  id: string;
  text: Msg;
  /** more about it, while it matters (the tide, what you lack) */
  note?: Msg;
  /** where; null when there is nothing to walk to */
  at: V3 | null;
  /** so near is there */
  near: number;
  /** how many are well again, in words */
  count: Msg; done: number;
  /** not now (the lava is over it): nobody is shown the way */
  wait?: boolean;
  /** what there is to see: an arrow at the edge of the picture turns you to it */
  look?: V3;
  /** cells to be drawn round */
  cells?: V3[];
  /** only on this side of them, when it matters which */
  side?: [number, number];
}
export interface Part {
  place: Place;
  /** what is wrong here, said once, on the first way in */
  first: string; bit: number;
  /** colour of its lights */
  hue: [number, number, number];
  /** said when all of it is well, and the full count */
  last: Msg; full: Msg;
  /** it is worth the whole way, however far */
  afar?: boolean;
  lead(p: V3): Lead | null;
}

/** seconds without getting nearer until the way is shown; the same once one is done */
const LOST = 24, LATER = 45;
/** how long it is shown, how long a new line stays large */
const SHOW = 20, FRESH = 6;
/** how long it is said that a place is well, and how long before the next ill one is brought up */
const PRAISE = 9, REST = 16;

export class BodyGuide {
  private line: HTMLElement; private words: HTMLElement; private count: HTMLElement; private note: HTMLElement;
  private mark: HTMLElement; private far: HTMLElement;
  private way: WayGuide;
  private cur: Part | null = null;
  private lead: Lead | null = null;
  private lookT = 0; private leaveT = 0; private fresh = 0;
  private best = Infinity; private still = 0; private show = 0; private driftT = 0;
  private noted: Msg | undefined; private counted = '';
  private box: THREE.Mesh; private boxed = ''; private t = 0;
  private praise = 0; private rest = 0;
  private v = new THREE.Vector3();

  constructor(private h: LandHost, private root: HTMLElement, private g: LandGen, private parts: Part[], private say: (bit: number, text: string) => void) {
    this.line = el('div', 'body-goal hidden', hudStack(root, 'side'));
    this.line.setAttribute('role', 'status');
    el('i', '', this.line);
    const col = el('div', 'body-col', this.line), row = el('div', 'body-row', col);
    this.words = el('span', '', row); this.count = el('b', '', row);
    this.note = el('div', 'body-note', col);
    this.mark = el('div', 'body-way', root);
    el('i', '', this.mark); this.far = el('b', '', this.mark);
    const w = h.world;
    this.way = new WayGuide({ getBlock: (x, y, z) => w.getBlock(x, y, z), loaded: (x, z) => !!w.getChunk(floor(x / CX), floor(z / CZ))?.ready }, () => null);
    this.box = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true }));
    this.box.visible = false; this.box.frustumCulled = false; this.box.renderOrder = 5;
    h.renderer.scene.add(this.box);
  }

  /** What is asked for now (tests). */
  get now(): Lead | null { return this.lead; }
  get showing(): boolean { return this.show > 0; }

  /** Take this part up first, wherever you are. */
  begin(place: Place): void { this.cur = this.parts.find((q) => q.place === place) ?? null; this.leaveT = -120; }

  /** Is it this place that you are about? */
  about(place: Place): boolean { return this.cur?.place === place && !!this.lead; }
  /** Are you at the very spot where something is to be done, or is it just getting well? */
  busy(): boolean {
    const l = this.lead, me = this.h.player.pos;
    return this.praise > 0 || !!l && (l.id === 'up' || !!l.at && hypot(l.at.x - me.x, l.at.z - me.z) < 20);
  }

  /** The key for tips: show me the way. False when nothing is wanted here. */
  ask(): boolean {
    if (!this.lead) { // (nothing is wrong just here: to the nearest place where something is)
      const me = this.h.player.pos;
      if (this.h.world.dimension !== 'nether') return false;
      let to: Part | null = null, bd = 260;
      for (const q of this.parts) { const at = q.lead(me)?.at, d = at ? hypot(at.x - me.x, at.z - me.z) : 1e9; if (d < bd) { bd = d; to = q; } }
      if (!to) return false;
      this.rest = 0;
      this.cur = to; this.leaveT = -120; this.look(me);
      if (!this.lead) return false;
    }
    this.kick();
    if (this.lead.at && !this.lead.wait) this.lost();
    return true;
  }
  private lost(): void { this.show = SHOW; this.way.ask(SHOW); this.still = 0; }
  private kick(): void { this.fresh = FRESH; this.line.classList.remove('fresh'); void this.line.offsetWidth; this.line.classList.add('fresh'); }

  /** `on`: playing, in the Nether, with nothing over the picture. */
  update(dt: number, on: boolean): void {
    const p = this.h.player, me = p.pos;
    this.t += dt;
    this.line.style.visibility = on ? '' : 'hidden';
    if (!on || p.dead) { this.mark.classList.remove('show'); this.box.visible = false; if (this.h.world.dimension !== 'nether') this.drop(); return; }
    if (this.rest > 0) { this.rest -= dt; if (this.praise > 0 && (this.praise -= dt) <= 0) { this.praise = 0; this.drop(); this.lookT = 0; } }
    if ((this.lookT -= dt) <= 0) { this.lookT = 0.25; this.look(me); }
    if (this.fresh > 0 && (this.fresh -= dt) <= 0) this.line.classList.remove('fresh');
    const l = this.lead, at = l?.at ?? null, d = at ? hypot(at.x + 0.5 - me.x, (at.y - me.y) * 0.5, at.z + 0.5 - me.z) : 0;
    if (l?.wait) { this.show = 0; this.still = 0; this.best = Infinity; }
    else if (at && d > l!.near) {
      if (d < this.best - 3) { this.best = d; this.still = 0; } else this.still += dt;
      if (this.still > (l!.done ? LATER : LOST)) this.lost();
      if ((this.driftT -= dt) <= 0) { this.driftT = l!.done ? 0.7 : 0.22; this.drift(me, at); }
    } else { this.still = 0; if (at) this.best = 0; }
    this.way.frame(dt, { x: me.x, y: me.y, z: me.z, aloft: p.flying || !!p.gliding, boat: false }, at && this.show > 0 ? this.flag(at) : null, 'nether', true);
    if (this.show > 0) this.show -= dt;
    this.point(at, d, l?.near ?? 0);
    this.outline(l, d);
  }

  private spot: V3 & { dim: 'nether' } | null = null;
  private flag(at: V3): V3 & { dim: 'nether' } { const s = this.spot; return s && s.x === at.x + 0.5 && s.z === at.z + 0.5 ? s : (this.spot = { x: at.x + 0.5, y: at.y, z: at.z + 0.5, dim: 'nether' }); }

  private drop(): void { this.cur = null; this.lead = null; this.line.classList.add('hidden'); this.show = 0; }

  private look(me: V3): void {
    const place = this.g.placeAt(me.x, me.z), here = this.parts.find((q) => q.place === place) ?? null, own = here?.lead(me) ?? null;
    let part = this.cur, lead = part ? part.lead(me) : null;
    // (all of it is well: that is said, and then there is a rest)
    if (part && !lead && this.lead && !this.praise) { this.praise = PRAISE; this.rest = PRAISE + REST; }
    if (part && this.praise > 0) lead = { id: 'well', text: part.last, at: null, near: 0, done: 1, count: part.full };
    const far = lead?.at ? hypot(lead.at.x - me.x, lead.at.z - me.z) : lead ? 0 : 1e9;
    // (what you are about stays, also over a border or a detour; only well away from it something else takes its place)
    this.leaveT = part && here !== part ? this.leaveT + 0.25 : min(0, this.leaveT);
    if (!lead || (own && here !== part && !part?.afar && this.leaveT > 4 && far > 40) || !part?.afar && ((this.leaveT > 30 && far > 60) || far > 170)) { part = own ? here : null; lead = own; this.leaveT = 0; }
    if (part !== this.cur && this.rest > 0) { part = null; lead = null; }
    if (part && part === here && own) this.say(part.bit, part.first);
    const was = this.lead;
    this.cur = part; this.lead = lead;
    this.line.classList.toggle('hidden', !lead);
    if (!lead || !part) { this.show = 0; return; }
    if (lead.id !== was?.id) {
      put(this.words, lead.text); this.kick(); this.best = Infinity; this.still = 0; this.show = 0;
      this.line.style.setProperty('--hue', `rgb(${part.hue.map((c) => round(c * 255)).join(' ')})`);
    }
    if (JSON.stringify(lead.count) !== this.counted) { this.counted = JSON.stringify(lead.count); put(this.count, lead.count); }
    // under it: what matters now, or (until the first is done) how to ask
    const note = lead.note ?? (lead.at && !lead.wait && hypot(lead.at.x - me.x, lead.at.z - me.z) > (lead.done ? 26 : lead.near + 3) ? touchUI() ? m('The lamp button shows the way') : m('{key} shows the way', { key: keyMsg(bindingFor('tip')) }) : undefined);
    if (JSON.stringify(note) !== JSON.stringify(this.noted)) { this.noted = note; if (note) put(this.note, note); this.note.classList.toggle('hidden', !note); }
  }

  /** Bits of light that go where it lies. */
  private drift(me: V3, at: V3): void {
    if (!particles.room(0.5)) return;
    const a = atan2(at.z + 0.5 - me.z, at.x + 0.5 - me.x), off = a + (random() - 0.5) * 2.2, d = 3 + random() * 8, [r, g, b] = this.cur!.hue, v = 2.4 + random() * 1.6;
    particles.add({ kind: random() < 0.4 ? P.SPARK : P.DOT, x: me.x + cos(off) * d, y: me.y + 0.5 + random() * 2.4, z: me.z + sin(off) * d, vx: cos(a) * v, vy: 0.12 + (random() - 0.5) * 0.3, vz: sin(a) * v, life: 2.6, size: 0.12 + random() * 0.08, r, g, b, add: true, a: 0.85, lit: LIT.SELF, inT: 0.4, outT: 0.9 });
  }

  /** The mark on the place while the way is shown, at the edge of the picture when it is out of sight. */
  private point(at: V3 | null, d: number, near: number): void {
    const see = this.lead?.look;
    if (see) at = see;
    const on = !!see || !!at && (this.show > 0 && d > max(near, 3) || !this.lead!.done && !!this.lead!.cells && d > 3 && d < 12); // (the first time, the spot itself is marked)
    this.mark.classList.toggle('show', on);
    if (!on || !at) return;
    // (a little ahead on the way there, not through the rock)
    const q = !see && d > 16 ? this.way.ahead(this.h.player.pos, 7) : null;
    const w = this.root.clientWidth, h = this.root.clientHeight, cam = this.h.renderer.camera, v = q ? this.v.set(q.x, q.y + 1.2, q.z) : this.v.set(at.x + 0.5, at.y + 1.2, at.z + 0.5);
    v.applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > -0.1;
    if (behind) v.z = -0.1;
    v.applyMatrix4(cam.projectionMatrix);
    let { x, y } = v;
    if (behind) { x = (x < 0 ? -1 : 1) * 9; y = max(-3, min(3, y)); }
    const mx = 1 - 72 / w, my = max(0.3, 1 - 190 / h), k = max(abs(x) / mx, abs(y) / my), out = k > 1;
    if (out) { x /= k; y /= k; }
    else if (see || q) this.mark.classList.remove('show'); // (in view: the lights and the thing itself do)
    this.mark.classList.toggle('out', out);
    this.mark.style.transform = `translate(${((x + 1) / 2 * w).toFixed(1)}px, ${((1 - y) / 2 * h).toFixed(1)}px)`;
    this.mark.style.setProperty('--turn', `${out ? (atan2(x * w, y * h) * 180 / PI).toFixed(0) : 0}deg`);
    const t = q || see ? '' : String(round(d)); // (how far it is, on the place itself only)
    if (this.far.textContent !== t) this.far.textContent = t;
  }

  /** Thin lines round what is to be filled or lit. */
  private outline(l: Lead | null, d: number): void {
    const cells = l && d < 16 ? l.cells : undefined, key = cells ? cells.map((c) => `${c.x},${c.y},${c.z}`).join(' ') : '';
    this.box.visible = !!cells?.length;
    if (!cells?.length) return;
    if (key !== this.boxed) {
      this.boxed = key;
      // a frame along every edge, two flat strips each, and a breath of light on the faces
      const at: number[] = [], col: number[] = [], W = 0.05, e = 0.015, quad = (p: number[][], k: number): void => { for (const q of [0, 1, 2, 0, 2, 3]) { at.push(...p[q]); col.push(k, k, k); } };
      for (const c of cells) {
        const lo = [c.x - e, c.y - e, c.z - e], hi = [c.x + 1 + e, c.y + 1 + e, c.z + 1 + e];
        for (let ax = 0; ax < 3; ax++) for (const end of [lo[ax], hi[ax]]) {
          if (l!.side && !(ax === 0 && l!.side[0] === (end === hi[0] ? 1 : -1)) && !(ax === 2 && l!.side[1] === (end === hi[2] ? 1 : -1))) continue;
          const u = (ax + 1) % 3, v = (ax + 2) % 3, P3 = (a: number, b: number): number[] => { const r = [0, 0, 0]; r[ax] = end; r[u] = a; r[v] = b; return r; };
          quad([P3(lo[u], lo[v]), P3(hi[u], lo[v]), P3(hi[u], hi[v]), P3(lo[u], hi[v])], 0.1);
          for (const [a0, b0, a1, b1] of [[lo[u], lo[v], hi[u], lo[v] + W], [lo[u], hi[v] - W, hi[u], hi[v]], [lo[u], lo[v] + W, lo[u] + W, hi[v] - W], [hi[u] - W, lo[v] + W, hi[u], hi[v] - W]]) quad([P3(a0, b0), P3(a1, b0), P3(a1, b1), P3(a0, b1)], 1);
        }
      }
      this.box.geometry.dispose();
      this.box.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    }
    const mat = this.box.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.3 + 0.12 * sin(this.t * 3.2);
    mat.color.setRGB(...this.cur!.hue);
  }

  dispose(): void { this.line.remove(); this.mark.remove(); this.h.renderer.scene.remove(this.box); this.box.geometry.dispose(); (this.box.material as THREE.Material).dispose(); }
}
