// The ring at the feet of whatever a held orb is aimed at: how good the chance
// is, by colour, by how closed it is, and by its size, which shrinks as the
// creature weakens.

import * as THREE from 'three';
import { CAPTURABLE, isSolid } from '../Blocks';
import type { Entity } from '../EntityManager';
import type { Player } from '../Player';
import type { World } from '../World';
import { damp } from '../ease';
import { raging } from './catch';
import { catchChance, odds, rankOf } from './data';
import { isOrb } from './items';

interface RingHost { scene: THREE.Scene; world: World; player: Player | null; mobList: Entity[]; isPet(e: Entity): boolean; fullHp(e: Entity): number }

const REACH = 18;
/** grey, yellow, green, and the red of one that is raging */
const COLORS = [0xb4b8c0, 0xffd24a, 0x62e05a, 0xff5a3c];

/** Drawn on 40 pixels: broken into dashes, four arcs, a closed double ring, thorns. */
function art(kind: number): THREE.CanvasTexture {
  const S = 40, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i - S / 2 + 0.5, v = j - S / 2 + 0.5, r = Math.hypot(u, v), a = (Math.atan2(v, u) / (Math.PI * 2) + 1) % 1;
    let on = false;
    if (kind === 0) on = r > 16.5 && r < 18.6 && (a * 8) % 1 < 0.42;
    else if (kind === 1) on = r > 15.6 && r < 18.8 && Math.abs(((a * 4 + 0.5) % 1) - 0.5) > 0.1;
    else if (kind === 2) on = (r > 15.4 && r < 19) || (r > 11.6 && r < 13);
    else { const z = Math.abs(((a * 10) % 1) - 0.5) * 2; on = r > 13.5 + z * 4 && r < 15.6 + z * 4; }
    if (!on) continue;
    x.fillStyle = r > 18 || (kind === 2 && r < 13) ? 'rgba(255,255,255,0.75)' : '#ffffff';
    x.fillRect(i, j, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

export class CatchRing {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private maps: THREE.Texture[] = [];
  private t = 0;
  private size = 0;
  private spin = 0;
  target: Entity | null = null;
  /** 0 hard, 1 fair, 2 sure, 3 raging */
  state = 0;
  constructor(private h: RingHost) {}

  update(dt: number): void {
    const p = this.h.player, orb = p?.heldId?.(); // (a stand-in player in the tests has no hands)
    if (!p || p.dead || !isOrb(orb)) {
      if (this.target || this.mesh?.visible) { this.target = null; this.mesh!.visible = false; }
      return;
    }
    if ((this.t += dt) > 0.1) { this.t = 0; this.aim(p); }
    const e = this.target;
    if (!e || e.dead || e.held) { this.target = null; if (this.mesh) this.mesh.visible = false; return; }
    const health = Math.max(0, Math.min(1, e.hp / this.h.fullHp(e)));
    const state = raging(e) ? 3 : odds(catchChance(orb!, rankOf(e.kind as string), health));
    const mesh = this.mesh ??= this.make();
    if (!mesh.visible) { mesh.visible = true; this.size = 0; this.state = -1; }
    if (state !== this.state) { this.state = state; mesh.material.map = this.maps[state]; mesh.material.color.setHex(COLORS[state]); }
    this.size = damp(this.size, e.box.w * 0.9 + 0.55 + health * 1.5, 12, dt);
    this.spin += dt * (state === 3 ? 5 : state === 2 ? 0.5 : 1.1);
    let y = Math.floor(e.pos.y + 0.05);
    for (let i = 0; i < 8 && !isSolid(this.h.world.getBlock(Math.floor(e.pos.x), y - 1, Math.floor(e.pos.z))); i++) y--;
    if (e.onGround) y = e.pos.y; // (on a slab, in a dip of a path)
    mesh.position.set(e.pos.x, y + 0.04, e.pos.z);
    mesh.rotation.set(-Math.PI / 2, 0, this.spin);
    mesh.scale.setScalar(this.size);
  }

  /** The monster nearest the middle of the view, with nothing solid between. */
  private aim(p: Player): void {
    const d = p.aimDir(), ex = p.pos.x, ey = p.pos.y + p.eyeHeight(), ez = p.pos.z;
    let best: Entity | null = null, bestOff = Infinity;
    for (const e of this.h.mobList) {
      if (e.dead || !CAPTURABLE.has(e.kind) || this.h.isPet(e)) continue;
      const x = e.pos.x - ex, y = e.pos.y + e.box.h * 0.5 - ey, z = e.pos.z - ez;
      const along = x * d.x + y * d.y + z * d.z;
      if (along < 0.5 || along > REACH) continue;
      const off = Math.hypot(x - d.x * along, y - d.y * along, z - d.z * along) - (e.box.w + e.box.h) * 0.3;
      if (off > 0.5 + along * 0.06 || off >= bestOff) continue;
      const l = Math.hypot(x, y, z);
      if (this.h.world.raycast(ex, ey, ez, x / l, y / l, z / l, l - 0.4)) continue;
      best = e; bestOff = off;
    }
    this.target = best;
  }

  private make(): CatchRing['mesh'] & object {
    this.maps = [0, 1, 2, 3].map(art);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: this.maps[0], transparent: true, depthWrite: false, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false,
    }));
    mesh.renderOrder = 2;
    mesh.visible = false;
    this.h.scene.add(mesh);
    return mesh;
  }
}
