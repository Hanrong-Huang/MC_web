// The things in the room that move: towers of bricks to push over, buttons that
// want weight, shutters, and moving air. What is where is in the map (room.ts);
// here is what they do.

import * as THREE from 'three';
import { m } from '../../i18n';
import { clamp01, easeOut, smooth } from '../../engine/ease';
import { LIT, P, particles } from '../../engine/gfx/Particles';
import type { Run } from '../run/Run';
import { G } from './blocks';
import { M, T, type Pad, type Room, type Shape, type Shutter, type Tower, type Wind } from './room';
import { thing } from './set';
import type { Size } from './size';

type Way = Tower['ways'][number];
const DIR: Record<Way, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** Which way the keys push the body, in the world (length 0..1). */
export function wish(run: Run, out: { x: number; z: number }): { x: number; z: number } {
  const i = run.host.input, p = run.player;
  let f = 0, s = 0;
  if (i.moveAxis) { f = i.moveAxis.y; s = i.moveAxis.x; } else { f = (i.held('forward') ? 1 : 0) - (i.held('back') ? 1 : 0); s = (i.held('right') ? 1 : 0) - (i.held('left') ? 1 : 0); }
  const shot = run.view.shot, yaw = shot ? run.view.yaw() : p.yaw;
  if (shot && shot.kind !== 'top') f = 0;
  out.x = -Math.sin(yaw) * f + Math.cos(yaw) * s; out.z = -Math.cos(yaw) * f - Math.sin(yaw) * s;
  return out;
}

export interface TowerThing { def: Tower; mesh: THREE.Mesh; state: 'stand' | 'fall' | 'down'; t: number; way: Way; lean: number; hit: Set<object> | null }
interface PadThing { def: Pad; mesh: THREE.Mesh; down: boolean; k: number }
interface ShutterThing { def: Shutter; mesh: THREE.Mesh; open: boolean; k: number }

const FALL = 0.62;

export class Props {
  readonly towers: TowerThing[] = [];
  readonly pads: PadThing[] = [];
  readonly shutters: ShutterThing[] = [];
  readonly winds: (Wind & { on: boolean; seen: number })[];
  /** leaned on something while too light to move it */
  weak = 0;
  /** pushed so far; the wind the player is in */
  pushed = 0;
  inWind: Wind | null = null;
  private w = { x: 0, z: 0 };
  private no = 0;

  constructor(private run: Run, room: Room, private size: Size, private on: { pad(id: string): void; fell(t: TowerThing, box: [number, number, number, number, number, number]): void; pushing(t: TowerThing): void }) {
    const r = run.host.renderer, add = (l: Shape[]): THREE.Mesh => { const m = thing(r, l); run.scene.add(m); return m; };
    for (const def of room.towers) this.towers.push({ def, mesh: add(def.look), state: 'stand', t: 0, way: def.ways[0], lean: 0, hit: null });
    for (const def of room.shutters) this.shutters.push({ def, mesh: add(def.look), open: false, k: 0 });
    for (const def of room.pads) {
      const w = def.x1 - def.x0, d = def.z1 - def.z0, look = (h: number, i: number, c: number, glow = 0): Shape => ({ form: 'box', x0: i, y0: 0, z0: i, x1: w - i, y1: h, z1: d - i, t: T.PLAIN, o: { c, glow, print: i ? M.SIGNS : undefined, sign: def.hard ? 38 : 36 }, n: 4, taper: 1 });
      const m = add([look(0.42, 0.35, def.c, 0.25)]), rim = add([look(0.16, 0, 0x5a5f68)]);
      m.position.set(def.x0, def.y, def.z0); rim.position.copy(m.position);
      rim.updateMatrix(); rim.matrixAutoUpdate = false;
      this.rims.push(rim);
      this.pads.push({ def, mesh: m, down: false, k: 0 });
    }
    this.winds = room.winds.map((d) => ({ ...d, on: true, seen: 0 }));
    for (const t of this.towers) this.stand(t);
    for (const s of this.shutters) this.slide(s);
  }
  private rims: THREE.Mesh[] = [];

  private set(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number): void {
    const w = this.run.world;
    for (let y = Math.round(y0); y < Math.round(y1); y++) for (let z = Math.round(z0); z < Math.round(z1); z++) for (let x = Math.round(x0); x < Math.round(x1); x++) w.setBlock(x, y, z, id);
  }

  // --- towers ------------------------------------------------------------------------------------

  tower(id: string): TowerThing { return this.towers.find((t) => t.def.id === id)!; }
  /** The room it takes up lying down: x0 y0 z0 x1 y1 z1. */
  lying(t: TowerThing, way = t.way): [number, number, number, number, number, number] {
    const d = t.def, h = d.y1 - d.y0, [dx, dz] = DIR[way], thick = dx ? d.x1 - d.x0 : d.z1 - d.z0;
    return dx ? [dx > 0 ? d.x1 : d.x0 - h, d.y0, d.z0, dx > 0 ? d.x1 + h : d.x0, d.y0 + thick, d.z1] : [d.x0, d.y0, dz > 0 ? d.z1 : d.z0 - h, d.x1, d.y0 + thick, dz > 0 ? d.z1 + h : d.z0];
  }
  private stand(t: TowerThing): void {
    const d = t.def;
    t.mesh.position.set((d.x0 + d.x1) / 2, d.y0, (d.z0 + d.z1) / 2);
    t.mesh.rotation.set(0, 0, 0);
  }
  /** Tip it by `u` (radians) over its edge on that side. */
  private tip(t: TowerThing, u: number): void {
    const d = t.def, [dx, dz] = DIR[t.way], cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, hx = (d.x1 - d.x0) / 2, hz = (d.z1 - d.z0) / 2, c = Math.cos(u), s = Math.sin(u), m = t.mesh;
    // turned about the edge: the middle of its foot goes round it
    if (dx) { m.rotation.set(0, 0, -dx * u); m.position.set(cx + dx * (hx - hx * c), d.y0 + hx * s, cz); } else { m.rotation.set(dz * u, 0, 0); m.position.set(cx, d.y0 + hz * s, cz + dz * (hz - hz * c)); }
  }
  /** `told`: a friend has pushed it. */
  push(t: TowerThing, way: Way, told = false): void {
    if (t.state !== 'stand') return;
    if (!told) this.run.party?.level('push', t.def.id, way);
    const d = t.def;
    t.state = 'fall'; t.t = 0; t.way = way; t.lean = 0; t.hit = new Set();
    if (!told) this.pushed++;
    this.set(d.x0, d.y0, d.z0, d.x1, d.y1, d.z1, 0);
    this.run.sfx('warnRoll', { x: t.mesh.position.x, y: d.y0 + 3, z: t.mesh.position.z, pitch: 7, vol: 0.5 });
    this.on.pushing(t);
  }
  /** It has fallen already, that way. */
  lay(t: TowerThing, way: Way): void {
    if (t.state === 'down') return;
    const d = t.def;
    if (t.state === 'stand') this.set(d.x0, d.y0, d.z0, d.x1, d.y1, d.z1, 0);
    t.way = way; t.state = 'down'; t.t = t.lean = 0; this.tip(t, Math.PI / 2);
    const b = this.lying(t); this.set(b[0], b[1], b[2], b[3], b[4], b[5], G.WOOD);
    this.on.fell(t, b);
  }
  private falls(t: TowerThing, dt: number): void {
    t.t += dt;
    const k = clamp01(t.t / FALL), run = this.run, b = this.lying(t);
    this.tip(t, Math.PI / 2 * k * k);
    // (nobody walks after it into the place where it will lie)
    const q = run.player.pos, v = run.player.vel, [wx, wz] = DIR[t.way], m = run.player.box.w / 2 + 0.05;
    if (q.y > b[1] - 0.6 && q.y < b[1] + 4) {
      if (wx && q.z > b[2] - m && q.z < b[5] + m && (q.x + wx * m - (wx > 0 ? b[0] : b[3])) * wx > 0 && (q.x - (wx > 0 ? b[0] : b[3])) * wx < 1.2) { q.x = (wx > 0 ? b[0] : b[3]) - wx * m; v.x = 0; }
      if (wz && q.x > b[0] - m && q.x < b[3] + m && (q.z + wz * m - (wz > 0 ? b[2] : b[5])) * wz > 0 && (q.z - (wz > 0 ? b[2] : b[5])) * wz < 1.2) { q.z = (wz > 0 ? b[2] : b[5]) - wz * m; v.z = 0; }
    }
    if (k < 1) return;
    t.state = 'down'; t.t = 0;
    this.set(b[0], b[1], b[2], b[3], b[4], b[5], G.WOOD);
    run.sfx('topple', { x: (b[0] + b[3]) / 2, y: b[1], z: (b[2] + b[5]) / 2 });
    run.shake(0.32, 0.18);
    for (let i = 0, n = particles.amount(30); i < n; i++) {
      const a = i / n, x = b[0] + (b[3] - b[0]) * Math.random(), z = b[2] + (b[5] - b[2]) * Math.random(), side = a < 0.5 ? 1 : -1, lx = b[3] - b[0] > b[5] - b[2];
      particles.add({ kind: P.PUFF, x: lx ? x : side > 0 ? b[3] : b[0], y: b[1] + 0.2, z: lx ? (side > 0 ? b[5] : b[2]) : z, vx: lx ? 0 : side * 3, vy: 0.7, vz: lx ? side * 3 : 0, life: 0.7, size: 0.3, grow: 0.9, r: 0.55, g: 0.55, b: 0.62, a: 0.45, drag: 3, inT: 0.02, outT: 0.5 });
    }
    // whoever is under it
    for (const a of run.actors.list) if (!a.dead && (!run.party || run.party.owns(a)) && a.pos.x > b[0] - 0.4 && a.pos.x < b[3] + 0.4 && a.pos.z > b[2] - 0.4 && a.pos.z < b[5] + 0.4 && a.pos.y < b[4]) run.actors.hit(a, { dmg: 22, x: (d3(b, 0)), z: d3(b, 2), push: 8, lift: 6, heavy: true, from: 'world' });
    const p = run.player.pos;
    if (p.x > b[0] - 0.2 && p.x < b[3] + 0.2 && p.z > b[2] - 0.2 && p.z < b[5] + 0.2 && p.y < b[4] - 0.2) run.strike(2, (b[0] + b[3]) / 2, (b[2] + b[5]) / 2, 5);
    this.on.fell(t, b);
  }
  /** The full-sized player leaning on one long enough sends it over. */
  private lean(dt: number): void {
    const run = this.run, p = run.player, w = wish(run, this.w), go = Math.hypot(w.x, w.z), hw = p.box.w / 2 + 0.12;
    let on = false;
    for (const t of this.towers) {
      if (t.state !== 'stand') continue;
      const d = t.def;
      let way: Way | null = null;
      if (go > 0.35 && !p.dead && p.pos.y > d.y0 - 0.6 && p.pos.y < d.y0 + 2.2) {
        const inX = p.pos.x > d.x0 - 0.1 && p.pos.x < d.x1 + 0.1, inZ = p.pos.z > d.z0 - 0.1 && p.pos.z < d.z1 + 0.1;
        if (inX && w.z < -0.3 && Math.abs(p.pos.z - d.z1 - hw) < 0.2) way = 'n';
        else if (inX && w.z > 0.3 && Math.abs(d.z0 - p.pos.z - hw) < 0.2) way = 's';
        else if (inZ && w.x < -0.3 && Math.abs(p.pos.x - d.x1 - hw) < 0.2) way = 'w';
        else if (inZ && w.x > 0.3 && Math.abs(d.x0 - p.pos.x - hw) < 0.2) way = 'e';
      }
      if (way && this.size.small) { on = true; if ((this.no -= dt) <= 0) { this.no = 1.1; this.weak++; run.sfx('flipDud', { vol: 0.5, pitch: 5 }); } way = null; }
      if (way && !d.ways.includes(way)) { on = true; if ((this.no -= dt) <= 0) { this.no = 1.1; this.wrong++; run.sfx('block', { x: t.mesh.position.x, y: d.y0 + 2, z: t.mesh.position.z, vol: 0.5, pitch: -5 }); run.shake(0.08, 0.03); run.ui.say(m('It won\'t go over that way. Try another side'), 1.8); } way = null; }
      if (way) {
        on = true;
        if (t.lean <= 0) run.party?.level('lean', d.id);
        if (t.lean <= 0) run.sfx('gate', { x: d.x0, y: d.y0, z: d.z0, vol: 0.4 });
        t.way = way; t.lean += dt;
        this.tip(t, 0.09 * easeOut(clamp01(t.lean / 0.42)) + Math.sin(t.lean * 40) * 0.008);
        if (t.lean > 0.42) this.push(t, way);
      } else if (t.lean > 0) { t.lean = Math.max(0, t.lean - dt * 2); this.tip(t, 0.09 * clamp01(t.lean / 0.42)); }
    }
    if (!on) this.no = Math.min(this.no, 0.25);
  }

  // --- buttons and shutters ------------------------------------------------------------------------

  isDown(id: string): boolean { return !!this.pads.find((q) => q.def.id === id)?.down; }
  /** A friend stood on it. */
  pressed(id: string): void { const q = this.pads.find((o) => o.def.id === id); if (q && !q.down) this.press(q, true); }
  private press(q: PadThing, told = false): void {
    const d = q.def;
    q.down = true;
    if (!told) this.run.party?.level('pad', d.id);
    this.run.sfx('hour', { x: (d.x0 + d.x1) / 2, y: d.y, z: (d.z0 + d.z1) / 2, pitch: 4, vol: 0.55 });
    if (!told) this.run.shake(0.15, 0.06);
    this.on.pad(q.def.id);
  }
  /** leant on something that can't fall that way */
  wrong = 0;
  /** stood on a stiff button to no avail */
  stiff = 0;
  /** Something heavy came down here from `far` up. */
  struck(x: number, y: number, z: number, far: number): void {
    if (far < 2.4) return;
    for (const q of this.pads) { const d = q.def; if (!q.down && x > d.x0 - 0.8 && x < d.x1 + 0.8 && z > d.z0 - 0.8 && z < d.z1 + 0.8 && Math.abs(y - d.y) < 0.7) this.press(q); }
  }
  private presses(dt: number): void {
    const p = this.run.player;
    for (const q of this.pads) {
      const d = q.def, over = !p.dead && p.pos.x > d.x0 && p.pos.x < d.x1 && p.pos.z > d.z0 && p.pos.z < d.z1 && p.pos.y < d.y + 0.4 && p.pos.y > d.y - 0.3;
      if (over && !q.down && this.size.small && p.onGround && (this.no -= dt) <= 0) { this.no = 1.4; this.weak++; this.run.sfx('flipDud', { vol: 0.5, pitch: 5 }); }
      if (over && d.hard && !q.down && !this.size.small && p.onGround && (this.no -= dt) <= 0) { this.no = 1.4; this.stiff++; this.run.sfx('flipDud', { vol: 0.5, pitch: 2 }); }
      if (over && !d.hard && !q.down && !this.size.small && p.onGround) this.press(q);
      q.k += ((q.down ? 1 : over && !this.size.small ? 0.35 : 0) - q.k) * (1 - Math.exp(-14 * dt));
      q.mesh.position.y = d.y - 0.3 * q.k;
    }
  }
  private slide(s: ShutterThing): void { const d = s.def, k = smooth(s.k); s.mesh.position.set(d.x0 + d.to[0] * k, d.y0 + d.to[1] * k, d.z0 + d.to[2] * k); }
  shut(id: string, shut: boolean, now = false): void {
    const s = this.shutters.find((q) => q.def.id === id);
    if (!s || s.open === !shut) { if (s && now) { s.k = shut ? 0 : 1; this.slide(s); } return; }
    s.open = !shut;
    const d = s.def;
    this.set(d.x0, d.y0, d.z0, d.x1, d.y1, d.z1, shut ? G.TIN : 0);
    if (now) { s.k = shut ? 0 : 1; this.slide(s); } else this.run.sfx('gate', { x: d.x0, y: d.y0, z: d.z0 });
  }

  // --- the air ------------------------------------------------------------------------------------------

  private blow(dt: number): void {
    const p = this.run.player, small = this.size.small;
    this.inWind = null;
    for (const w of this.winds) {
      if (!w.on) continue;
      const near = Math.abs(p.pos.x - (w.x0 + w.x1) / 2) + Math.abs(p.pos.z - (w.z0 + w.z1) / 2) < 46;
      if (near && Math.random() < dt * 26) {
        const l = Math.hypot(...w.v) || 1, up = Math.abs(w.v[1]) > 0.5 * l;
        particles.add({ kind: P.DOT, x: up ? w.x0 + Math.random() * (w.x1 - w.x0) : w.v[0] > 0 ? w.x0 : w.x1, y: up ? w.y0 + Math.random() * (w.y1 - w.y0) * 0.6 : w.y0 + Math.random() * (w.y1 - w.y0), z: w.z0 + Math.random() * (w.z1 - w.z0),
          vx: w.v[0], vy: w.v[1], vz: w.v[2], life: 1.1, size: 0.09, grow: 0.02, r: 1, g: 0.8, b: 0.55, a: 0.5, add: true, lit: LIT.SELF, inT: 0.2, outT: 0.5 });
      }
      if (near && w.id !== 'fan' && w.v[1] > 0 && Math.random() < dt * 9) particles.add({ kind: P.PUFF, x: (w.x0 + w.x1) / 2 + (Math.random() - 0.5) * 2, y: w.y0 + 0.6, z: (w.z0 + w.z1) / 2 + (Math.random() - 0.5) * 2, // steam: something that goes up
        vx: w.v[0] * 0.3, vy: w.v[1] * 0.55, vz: w.v[2] * 0.3, life: 1.8, size: 0.35, grow: 0.7, r: 0.95, g: 0.93, b: 0.9, a: 0.3, lit: LIT.SELF, inT: 0.3, outT: 1 });
      if (p.pos.x < w.x0 || p.pos.x > w.x1 || p.pos.z < w.z0 || p.pos.z > w.z1 || p.pos.y < w.y0 - 0.2 || p.pos.y > w.y1) continue;
      w.seen += dt;
      this.inWind = w;
      if (!small || p.dead) continue;
      const k = 1 - Math.exp(-5 * dt), top = clamp01((w.y1 - p.pos.y) / 2.5); // (it holds you up at the top, bobbing)
      const want = w.v[1] > 0 ? w.v[1] * top + (1 - top) * 1.2 * Math.sin(this.run.t * 2.4) : w.v[1];
      if (w.v[1]) { p.vel.y += (want - p.vel.y) * (1 - Math.exp(-7 * dt)) + 15.5 * dt; }
      p.vel.x += w.v[0] * k; p.vel.z += w.v[2] * k;
      p.clearFall();
    }
  }

  // --- all of it -----------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (dt > 0) { this.lean(dt); for (const t of this.towers) if (t.state === 'fall') this.falls(t, dt); this.blow(dt); }
    this.presses(dt);
    for (const s of this.shutters) { const to = s.open ? 1 : 0; if (s.k !== to) { s.k = to > s.k ? Math.min(1, s.k + dt * 1.6) : Math.max(0, s.k - dt * 3); this.slide(s); } }
  }
  /** As it was in the beginning (for the things of these names). */
  reset(what: (id: string) => boolean): void {
    for (const t of this.towers) if (what(t.def.id)) {
      const d = t.def;
      if (t.state === 'down') { const b = this.lying(t); this.set(b[0], b[1], b[2], b[3], b[4], b[5], 0); }
      if (t.state !== 'stand') this.set(d.x0, d.y0, d.z0, d.x1, d.y1, d.z1, G.WOOD);
      t.state = 'stand'; t.lean = t.t = 0; this.stand(t);
    }
    for (const q of this.pads) if (what(q.def.id)) q.down = false;
    for (const s of this.shutters) if (what(s.def.id)) this.shut(s.def.id, true, true);
  }
  dispose(): void { for (const m of [...this.towers.map((t) => t.mesh), ...this.shutters.map((s) => s.mesh), ...this.pads.map((p) => p.mesh), ...this.rims]) { this.run.scene.remove(m); m.geometry.dispose(); } }
}
const d3 = (b: number[], i: number): number => (b[i] + b[i + 3]) / 2;
