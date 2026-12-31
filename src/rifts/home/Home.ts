// A beaten rift, now a place of your own. What is particular to it: the gate
// back to the world, a second light beside it that opens the rift afresh for
// another go (with a small panel in front), and the bed you wake up in. The
// land itself is Rifts.ts's business (packed by land.ts).

import { isSolid } from '../../engine/Blocks';
import { reducedMotion } from '../../engine/ease';
import { m, put, type Msg } from '../../i18n';
import { el } from '../../ui/dom';
import type { Spot } from '../build';
import { GateFX, K } from '../gate/GateFX';
import { LIGHT, css } from '../gate/signs';
import { hasDeep } from '../build';
import { DEEP_NAMES, RIFT_NAMES, type RiftId } from '../ids';
import type { Run } from '../run/Run';
import { showAgain } from './AgainPanel';

const HOLD = 0.35, NEAR = 7;
type Which = 'out' | 'again' | 'deep';

/** the light of each: the world's, another go, the other side */
const COLOUR = (id: RiftId): Record<Which, number> => ({ out: LIGHT[id], again: 0xff8a5a, deep: 0x7fa6e8 });

export class Home {
  private fx: GateFX;
  private card: HTMLElement;
  private name: HTMLElement;
  private sub: HTMLElement;
  private seams: Partial<Record<Which, number>> = {};
  /** middle of each light, at the height you stand at */
  readonly out: Spot;
  readonly again: Spot;
  /** ... and of the way through to the other side, somewhere farther off */
  readonly deep: Spot | null;
  private t = 0;
  private time = 0;
  private armed = false;
  private shown: Which | null = null;
  private shut: (() => void) | null = null;

  constructor(private run: Run) {
    const map = run.map, s = map.at('start'), root = run.host.root;
    const back = s.yaw ?? 0, bx = Math.sin(back), bz = Math.cos(back); // (you arrive with the gate behind you)
    this.out = map.all('gate')[0] ?? map.all('out')[0] ?? this.clear(s.x + bx * 5, s.y, s.z + bz * 5) ?? s;
    this.again = map.all('again')[0] ?? this.beside(s, bx, bz);
    this.deep = hasDeep(run.id) ? map.all('deep')[0] ?? null : null;
    this.fx = new GateFX(run.scene);
    this.card = el('div', 'gate-card', root);
    this.card.setAttribute('role', 'status');
    this.name = el('div', 'gate-name', this.card);
    this.sub = el('div', 'gate-sub', this.card);
    this.draw();
  }

  /** Room for a light: three wide, four high, a floor under it. */
  private clear(x: number, y: number, z: number): Spot | null {
    const m = this.run.map, fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!isSolid(m.get(fx + dx, fy - 1, fz + dz))) return null;
      for (let h = 0; h < 4; h++) if (m.get(fx + dx, fy + h, fz + dz) !== 0) return null;
    }
    return { x: fx + 0.5, y: fy, z: fz + 0.5 };
  }
  /** The nearest free ground to one side of the way in, a few steps off. */
  private beside(s: Spot, bx: number, bz: number): Spot {
    for (const back of [3, 2, 4, 1, 5, 0, -2, -4]) for (const side of [5, -5, 6, -6, 4, -4, 7, -7, 8, -8]) {
      const c = this.clear(s.x + bx * back + bz * side, s.y, s.z + bz * back - bx * side);
      if (c) return c;
    }
    return { x: s.x + bz * 3, y: s.y, z: s.z - bx * 3 };
  }

  private draw(): void {
    const fx = this.fx, id = this.run.id, own = this.run.map.all('gate').length > 0;
    fx.begin();
    for (const w of ['out', 'again', 'deep'] as const) {
      const p = this[w], c = COLOUR(id)[w];
      if (!p) continue;
      if (w === 'out' && own) continue; // (the rift draws its own)
      fx.add(K.FLOOR, p.x, p.y + 0.03, p.z, 7, 0, 0, c, 0.5);
      fx.add(K.HALO, p.x, p.y - 0.7, p.z, 5, 5, 0, c, 0.5);
      this.seams[w] = fx.add(K.SEAM, p.x, p.y - 0.05, p.z, 3.8, 4.1, 0, c, 0.95, 1, id);
      fx.add(K.SIGN, p.x, p.y + 3.5, p.z, 0.9, 0.9, 0, c, 0.95, 1, id, 26);
    }
    fx.done();
  }

  /** Before the first step in it. */
  open(): void { this.t = 0; this.armed = false; }

  // --- waking up -------------------------------------------------------------------

  /** A bed was used: from now on you wake up beside it. True when it is a new one. */
  setBed(x: number, y: number, z: number): boolean {
    const old = this.run.rifts.bed;
    this.run.rifts.bed = { x, y, z };
    return !old || old.x !== x || old.y !== y || old.z !== z;
  }
  /** Where to stand up again: on the bed while there is one with room over it, else at the way in. */
  wake(): Spot {
    const b = this.run.rifts.bed, w = this.run.world, s = this.run.map.at('start');
    if (b) {
      const x = Math.floor(b.x), y = Math.floor(b.y), z = Math.floor(b.z);
      w.ensureChunk(x >> 4, z >> 4);
      if (this.run.rifts.isBed(w.getBlock(x, y - 1, z)) && !isSolid(w.getBlock(x, y, z)) && !isSolid(w.getBlock(x, y + 1, z))) return { ...b, yaw: s.yaw };
      this.run.rifts.bed = undefined;
      this.run.host.toast('Your bed here is gone or blocked, so you woke up at the gate');
    }
    // (built over since: beside it, or on top of whatever is there)
    w.ensureChunk(Math.floor(s.x) >> 4, Math.floor(s.z) >> 4);
    for (let h = 0; h < 12; h++) {
      const x = Math.floor(s.x), y = Math.floor(s.y) + h, z = Math.floor(s.z);
      if (!isSolid(w.getBlock(x, y, z)) && !isSolid(w.getBlock(x, y + 1, z))) return { ...s, y };
    }
    return s;
  }

  // --- each frame --------------------------------------------------------------------

  update(dt: number, playing: boolean): void {
    const p = this.run.player, r = this.run.host.renderer;
    this.time += dt;
    this.fx.frame(reducedMotion() ? this.time * 0.35 : this.time, r.camera, r.canvas.clientHeight);
    const far = (s: Spot): number => Math.hypot(p.pos.x - s.x, p.pos.z - s.z, (p.pos.y - s.y) * 0.8);
    const a = far(this.out), b = far(this.again), e = this.deep ? far(this.deep) : Infinity, d = Math.min(a, b, e), w: Which = d === a ? 'out' : d === b ? 'again' : 'deep';
    if (d > 2) this.armed = true;
    if (!playing) { this.t = 0; return; }
    this.say(d < NEAR ? w : null);
    const inside = d < 1.05 && p.up > 0;
    if (inside && this.t > 0) { const k = Math.exp(-dt * 14); p.vel.x *= k; p.vel.z *= k; }
    this.t = inside && this.armed ? this.t + dt : 0;
    this.fx.open(this.seams[w] ?? -1, 1 + Math.min(1, this.t / HOLD) * 0.7);
    if (this.t < HOLD) return;
    this.t = 0; this.armed = false;
    if (w === 'out') void this.run.rifts.leave(); else if (w === 'deep') void this.run.rifts.deep(this.run.id); else this.panel();
  }

  /** The panel in front of another go. */
  private panel(): void {
    const { host, rifts, id, base } = this.run;
    host.panel(true);
    this.shut = showAgain(host.root, host.audio, {
      id, save: base,
      start: (hard, over) => { this.shut = null; host.panel(false); void rifts.again(id, hard, over); },
      close: () => { this.shut = null; host.panel(false); },
    });
  }

  private say(w: Which | null): void {
    if (w === this.shown) return;
    this.shown = w;
    this.card.classList.toggle('show', !!w);
    if (!w) return;
    const id = this.run.id, k = this.run.base.deep;
    const line: Msg = w === 'deep' ? (k?.cleared ? m('Step in to go through once more') : k?.part ? m('Step in to go on where you were') : m('There is another side to this place. Step through')) : w === 'out' ? m('Step in to go back to your world') : this.run.base.again ? m('Step in to go on with your new run') : m('Step in to take it on again. What you built stays as it is');
    put(this.name, w === 'deep' ? DEEP_NAMES[id]! : w === 'out' ? RIFT_NAMES[id] : m('Another Run'));
    put(this.sub, line);
    this.card.style.setProperty('--gate', css(COLOUR(id)[w]));
  }

  dispose(): void { this.shut?.(); this.fx.dispose(); this.card.remove(); }
}
