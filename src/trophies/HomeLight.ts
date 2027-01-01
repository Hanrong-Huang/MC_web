// The light all five trophies open together: a seam beside the unpainted block
// that leads straight into any beaten rift. Step in, pick one, and come back
// out where you stood.

import { el, key, txt } from '../ui/dom';
import { isSolid } from '../engine/Blocks';
import { reducedMotion } from '../engine/ease';
import { m, putAttr } from '../i18n';
import { GateFX, K } from '../rifts/gate/GateFX';
import { css, gateIcon, LIGHT } from '../rifts/gate/signs';
import { RIFT_IDS, RIFT_NAMES, type RiftId } from '../rifts/ids';
import type { TrophyHost } from './Trophies';
import { gathered, type Placed } from './data';
import './trophies.css';

export class HomeLight {
  private fx: GateFX | null = null;
  private card = -1;
  private at: { x: number; y: number; z: number } | null = null;
  private key = '';
  private t = 0;
  private armed = false;
  private time = 0;
  private shut: (() => void) | null = null;
  constructor(private h: TrophyHost) {}

  get open(): boolean { return !!this.at; }
  private known(): RiftId[] { return RIFT_IDS.filter((r) => this.h.rifts?.progress(r)?.cleared); }

  /** The trophies were looked at: is it time for the light, and where does it stand? */
  look(list: readonly Placed[], dim: string): void {
    const here = dim === 'overworld' || dim === 'nether' ? gathered(list.filter((p) => p.dim === dim)) : null, p = this.h.player.pos;
    const b = here && Math.hypot(here.x - p.x, here.z - p.z) < 60 ? here : null, k = b ? `${b.x},${b.y},${b.z}` : '';
    if (k === this.key && (!b || this.at)) return;
    this.key = k; this.at = b ? this.room(b, list) : null; this.armed = false; this.t = 0;
    if (!this.at) { this.fx?.hide(); return; }
    const fx = this.fx ??= new GateFX(this.h.scene), a = this.at;
    fx.begin();
    fx.add(K.FLOOR, a.x, a.y + 0.03, a.z, 6, 0, 0, LIGHT.patch, 0.45);
    fx.add(K.HALO, a.x, a.y - 0.4, a.z, 4.4, 4, 0, LIGHT.patch, 0.3);
    this.card = fx.add(K.SEAM, a.x, a.y - 0.05, a.z, 2.6, 2.9, 0, LIGHT.patch, 0.85, 0.6, 'patch');
    fx.done();
  }
  /** Two or three steps from the block, on a floor with air over it. */
  private room(b: Placed, list: readonly Placed[]): { x: number; y: number; z: number } | null {
    const w = this.h.world, clear = (x: number, y: number, z: number): boolean => !isSolid(w.getBlock(x, y, z)) && !isSolid(w.getBlock(x, y + 1, z)) && !isSolid(w.getBlock(x, y + 2, z)) && isSolid(w.getBlock(x, y - 1, z));
    const taken = (x: number, z: number): boolean => list.some((p) => Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) < 2 && Math.abs(p.y - b.y) < 5);
    for (const r of [3, 2, 4, 5, 6]) for (let i = 0; i < 8; i++) for (const dy of [0, -1, 1, -2]) {
      const x = b.x + Math.round(Math.cos(i * Math.PI / 4) * r), z = b.z + Math.round(Math.sin(i * Math.PI / 4) * r), y = b.y + dy;
      if (!taken(x, z) && clear(x, y, z) && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => !isSolid(w.getBlock(x + dx, y, z + dz)) && !isSolid(w.getBlock(x + dx, y + 1, z + dz))).length >= 3) return { x: x + 0.5, y, z: z + 0.5 };
    }
    return null;
  }

  update(dt: number): void {
    const a = this.at, { player: p, renderer } = this.h;
    if (!a || !this.fx) return;
    this.time += dt;
    this.fx.frame(reducedMotion() ? this.time * 0.35 : this.time, renderer.camera, renderer.canvas.clientHeight);
    const d = Math.hypot(p.pos.x - a.x, p.pos.z - a.z), inside = d < 0.7 && Math.abs(p.pos.y - a.y) < 1.6;
    if (d > 1.6) this.armed = true;
    this.t = inside && this.armed && this.h.playing() && !p.dead ? this.t + dt : 0;
    this.fx.open(this.card, 0.8 + Math.min(1, this.t / 0.35) * 0.7);
    if (this.t > 0.35) { this.t = 0; this.armed = false; this.ask(); }
  }

  /** Which one? */
  private ask(): void {
    const { root, audio, rifts, player } = this.h, ids = this.known();
    if (!rifts || !ids.length || this.shut) return;
    this.h.panel(true);
    const ov = el('div', 'overlay', root), panel = el('div', 'mc-panel home-light', ov);
    ov.id = 'home-light';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    putAttr(panel, 'aria-label', 'A Light of Your Own');
    txt('h2', 'panel-title', panel, 'A Light of Your Own');
    const list = el('div', 'home-light-list', panel), at = { ...player.pos, yaw: player.yaw + Math.PI, pitch: 0, dim: this.h.world.dimension };
    const back = this.at!; // (you come out a step before it)
    at.x = back.x + Math.sin(player.yaw) * 1.8; at.z = back.z + Math.cos(player.yaw) * 1.8; at.y = back.y;
    if (isSolid(this.h.world.getBlock(Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)))) { at.x = back.x; at.z = back.z; }
    const shut = this.shut = (): void => { document.removeEventListener('keydown', onKey, true); ov.remove(); this.shut = null; this.h.panel(false); };
    for (const id of ids) {
      const b = el('button', 'home-light-pick', list);
      b.type = 'button';
      b.style.setProperty('--gate', css(LIGHT[id]));
      b.append(gateIcon(id, 'cleared', 2));
      txt('span', '', b, m(RIFT_NAMES[id]));
      b.onclick = () => { audio.play('click'); shut(); void rifts.enter(id, at); };
    }
    key(el('div', 'menu-row', panel), 'Back', shut, audio);
    const onKey = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); shut(); } };
    document.addEventListener('keydown', onKey, true);
    (list.firstChild as HTMLElement).focus({ preventScroll: true });
  }

  dispose(): void { this.shut?.(); this.fx?.dispose(); this.fx = null; this.at = null; }
}
