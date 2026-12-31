// A door with a paw on it: it opens for a pet from another rift. The mark on it
// glows when the right one is near. Opened, it stays open (the land remembers).

import * as THREE from 'three';
import { damp } from '../../engine/ease';
import { m, type Msg } from '../../i18n';
import type { Spot } from '../build';
import type { Cue } from '../run/Level';
import type { Run } from '../run/Run';
import { RIFT_PETS, type RiftId } from '../ids';

/** whose paw it takes in each rift */
export const PAWS: Partial<Record<RiftId, RiftId>> = { ink: 'city', clock: 'ink', giant: 'clock', city: 'giant' };
const NAMES: Record<string, Msg> = { eaves_ray: m('Eaves Ray'), ink_carp: m('Ink Carp'), cog_owl: m('Cog Owl'), fluffling: m('Fluffling'), blocklet: m('Blocklet') };

let print: THREE.CanvasTexture | null = null;
/** The print: a pad and four toes, in white on nothing. */
function paw(): THREE.CanvasTexture {
  if (print) return print;
  const rows = ['................', '................', '.....##..##.....', '....###..###....', '....###..###....', '.....##..##.....', '..##........##..', '.###..####..###.', '.###.######.###.', '..#.########.#..', '...##########...', '...##########...', '....###..###....', '................', '................', '................'];
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d')!; g.fillStyle = '#fff';
  rows.forEach((r, y) => { for (let x = 0; x < 16; x++) if (r[x] === '#') g.fillRect(x, y, 1, 1); });
  print = new THREE.CanvasTexture(c); print.magFilter = print.minFilter = THREE.NearestFilter; print.generateMipmaps = false;
  return print;
}

export class Paw {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private at: Spot | null = null;
  private cells: Spot[];
  private glow = 0;
  private t = 0;
  private open = false;
  readonly pet: string;
  constructor(private run: Run, readonly dress: THREE.Color = new THREE.Color(1.1, 0.85, 0.5)) {
    this.cells = run.map.all('paw');
    this.pet = RIFT_PETS[PAWS[run.id] ?? run.id];
    if (!this.cells.length) return;
    const n = this.cells.length, a = this.at = { x: 0, y: 0, z: 0 };
    for (const c of this.cells) { a.x += (c.x + 0.5) / n; a.y += (c.y + 0.5) / n; a.z += (c.z + 0.5) / n; }
    // the print is on both faces of the door, whichever way that looks
    const thin = Math.max(...this.cells.map((c) => c.x)) === Math.min(...this.cells.map((c) => c.x)) ? 'x' : 'z', flat = Math.max(...this.cells.map((c) => c.y)) === Math.min(...this.cells.map((c) => c.y)) && n > 2;
    const g = new THREE.PlaneGeometry(0.9, 0.9), mat = new THREE.MeshBasicMaterial({ map: paw(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.mesh = new THREE.Mesh(g, mat);
    const other = new THREE.Mesh(g, mat);
    for (const [o, s] of [[this.mesh, 0.52], [other, -0.52]] as const) { o.position.set(a.x + (thin === 'x' && !flat ? s : 0), a.y + (flat ? s : 0), a.z + (thin === 'z' && !flat ? s : 0)); if (flat) o.rotation.x = -Math.PI / 2; else if (thin === 'x') o.rotation.y = Math.PI / 2; o.renderOrder = 4; }
    this.pair = other;
    run.scene.add(this.mesh, other);
  }
  private pair: THREE.Mesh | null = null;

  /** How far the player is from it. */
  get far(): number { const a = this.at, p = this.run.player.pos; return a && !this.open ? Math.hypot(p.x - a.x, p.y + 0.9 - a.y, p.z - a.z) : 99; }

  update(dt: number): void {
    const a = this.at, mesh = this.mesh, run = this.run;
    if (!a || !mesh || this.open) return;
    const d = this.far;
    mesh.visible = this.pair!.visible = d < 48;
    if (d > 48) return;
    this.t += dt;
    const e = d < 9 ? run.host.entities.pets.along(this.pet, 1, 0, true) : null, near = !!e && Math.hypot(e.pos.x - a.x, e.pos.y - a.y, e.pos.z - a.z) < 9;
    this.glow = damp(this.glow, near ? 1 : 0, 3, dt);
    // (a mark painted on it, which gets warmer; no light of its own over the picture)
    mesh.material.color.copy(this.dress).multiplyScalar(0.62 + 0.38 * this.glow); mesh.material.opacity = 0.62 + 0.06 * Math.sin(this.t * 2) + 0.32 * this.glow;
    const w = run.world, c = this.cells[0];
    if (w.getChunk(Math.floor(c.x) >> 4, Math.floor(c.z) >> 4)?.ready && this.cells.every((q) => !w.isSolidAt(q.x, q.y, q.z))) { this.shut(); return; } // (opened before)
    if (!near || d > 4.2 || this.glow < 0.85) return;
    for (const q of this.cells) { w.setBlock(q.x, q.y, q.z, 0); run.host.entities.spawnBlockParticles(q.x, q.y, q.z, run.map.get(q.x, q.y, q.z), 14); }
    run.sfx('gate', { x: a.x, y: a.y, z: a.z }); run.sfx('camp', { x: a.x, y: a.y, z: a.z, vol: 0.6 });
    run.host.entities.spawnHearts(e!.pos.x, e!.pos.y + e!.box.h, e!.pos.z);
    run.host.toast(m('{pet} knows this door', { pet: NAMES[this.pet] }));
    this.shut();
    run.host.save();
  }
  private shut(): void { this.open = true; this.mesh?.removeFromParent(); this.pair?.removeFromParent(); }

  /** What to say in front of it. */
  cue(): Cue {
    const has = (): boolean => !!this.run.host.entities.pets.along(this.pet, 1, 0, true);
    return { id: 'paw', when: () => this.far < 5 && !has(), done: () => this.open, text: () => m('A paw mark. It opens for {pet}', { pet: NAMES[this.pet] }) };
  }
  dispose(): void { this.mesh?.removeFromParent(); this.pair?.removeFromParent(); this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); }
}
