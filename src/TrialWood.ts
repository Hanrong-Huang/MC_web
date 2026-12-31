// A place to try the Bellows Wood in, ill as it is found: you stand on the root at
// its edge, with Lampwicks about. Only in builds made for trying things out
// (VITE_TRY): …/#try=wood goes straight there. Nothing of it is saved.

import { isSolid } from './engine/Blocks';
import type { EntityManager, MobKind } from './engine/EntityManager';
import { lookoutIn, treesNear, type Lookout } from './engine/nether/bellows';
import type { LandGen } from './engine/nether/LandGen';
import { TREES, type Wood } from './engine/nether/wood';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { getLang, onLang } from './i18n';
import './trial.css';

const { abs, atan2, cos, floor, hypot, random, round, sin, PI } = Math;
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
/** never fewer of them about you than this */
const LAMPS = 2;

interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; wood: Wood; go(x: number, y: number, z: number, dim: 'nether'): Promise<unknown> }

export class TrialWood {
  private box = document.createElement('div');
  private shown = '';
  private off: () => void;
  private gone = false;
  private there = false;
  private t = 1;

  constructor(private h: Host) {
    this.box.className = 'try-card mc-panel'; h.root.append(this.box);
    this.off = onLang(() => { this.shown = ''; });
    h.wood.load(undefined);
    const l = this.edge();
    void h.go(l.x + 0.5, l.y, l.z + 0.5, 'nether').then(() => {
      if (this.gone) return;
      h.player.yaw = atan2(-l.ux, -l.uz); h.player.pitch = 0.16;
      h.world.tide?.set(1);
      this.there = true;
    });
  }

  /** The lookout with the most trees before it. */
  private edge(): Lookout {
    const g = this.h.world.generator.nether as LandGen;
    let best: Lookout | null = null, most = 0;
    for (let z = -7; z < 7; z++) for (let x = -7; x < 7; x++) {
      const l = lookoutIn(g, x, z);
      if (!l) continue;
      const n = treesNear(g, l.x + l.ux * 40, l.z + l.uz * 40, 40).reduce((s, t) => s + t.mouths.length, 0) - hypot(l.x, l.z) * 0.004;
      if (n > most) { most = n; best = l; }
    }
    return best ?? { x: 0, y: 60, z: 0, ux: 1, uz: 0, path: [] };
  }

  update(dt: number): void {
    if (!this.there) return;
    const { player: p, entities, wood } = this.h;
    // (blows are felt, but nobody dies here)
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2));
    if ((this.t -= dt) > 0) return;
    this.t = 0.3;
    if (wood.ill) {
      let n = 0;
      for (const e of entities.entities) if ((e.kind as string) === 'lampwick' && !e.dead && !e.pet && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 26) n++;
      if (n < LAMPS && random() < 0.2) this.lamp();
    }
    this.tell();
  }

  private lamp(): void {
    const { player: p, world: w, entities } = this.h, a = random() * PI * 2, d = 11 + random() * 5, x = floor(p.pos.x + cos(a) * d), z = floor(p.pos.z + sin(a) * d);
    let y = floor(p.pos.y) + 8;
    while (y > 41 && !isSolid(w.getBlock(x, y - 1, z))) y--;
    if (abs(y - p.pos.y) > 16 || y <= 41 || isSolid(w.getBlock(x, y + 2, z))) return;
    entities.spawnMob('lampwick' as MobKind, x + 0.5, y + 2, z + 0.5);
  }

  private tell(): void {
    const { wood, player: p } = this.h, zh = getLang() === 'zh', m = wood.ill ? wood.nearest(p.pos.x, p.pos.z) : null;
    // where the nearest choked mouth is, from where you look
    const turn = m ? atan2(p.pos.x - m.x - 0.5, p.pos.z - m.z - 0.5) - p.yaw : 0, way = ARROWS[((round(-turn / (PI / 4)) % 8) + 8) % 8], far = m ? round(hypot(m.x + 0.5 - p.pos.x, m.z + 0.5 - p.pos.z)) : 0;
    const key = `${zh}${wood.ill}${wood.done}${m ? way + far : ''}`;
    if (key === this.shown) return;
    this.shown = key;
    const near = !m ? '' : far < 3 ? (zh ? '就在脚下这个口子' : 'This is the mouth') : zh ? `最近一个堵住的口子：${way} ${far} 格` : `Nearest choked mouth: ${way} ${far} blocks`;
    const lines = wood.ill
      ? zh ? [near, '引灯芯灵追过来，它要喷火时往旁边让一步', `一根枝一根枝地烧通。通了 ${wood.done} 棵树，还差 ${TREES - wood.done} 棵`]
        : [near, 'Let a Lampwick follow you here, and step aside as it spits', `Burn it free, bough by bough. ${wood.done} trees done, ${TREES - wood.done} to go`]
      : zh ? ['整片林子都喘过气来了', '站到地上的口子上，等它吸气', '想从头再来，刷新页面'] : ['The whole wood has its breath back', 'Stand on a mouth in the ground and wait for it to breathe in', 'Reload the page to start again'];
    this.box.replaceChildren(...lines.map((text, i) => { const d = document.createElement('div'); d.className = i === 0 ? 'on' : 'how'; d.textContent = text; return d; }));
  }

  dispose(): void { this.gone = true; this.off(); this.box.remove(); }
}
