// Two places to stand and watch animals mind their own business. Only in builds
// made for trying things out (VITE_TRY): …/#try=web is a meadow late in the
// day, …/#try=tide the glowmoss at low tide. Nothing of it is saved.

import { CY } from './engine/Chunk';
import { isLiquid, isSolid } from './engine/Blocks';
import type { EntityManager, MobKind } from './engine/EntityManager';
import type { LandGen } from './engine/nether/LandGen';
import { DRY_Y } from './engine/nether/ids';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { getLang, onLang } from './i18n';
import './trial.css';

const { floor, round, cos, sin, abs, random, PI } = Math;
/** a little before sunset, when they hunt most */
const EVENING = 0.44;

interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; setTime(t: number): void; go(x: number, y: number | undefined, z: number, dim: 'overworld' | 'nether'): Promise<unknown> }

export class TrialWeb {
  private box = document.createElement('div');
  private shown = '';
  private off: () => void;
  private there = false;
  private gone = false;
  /** who is still to come: kind, how many, how far off, how far to the side of where you looked */
  private cast: [string, number, number, number][] = [];
  private tries = 0;
  private look = 0;

  constructor(private h: Host, private kind: 'web' | 'tide') {
    this.box.className = 'try-card mc-panel'; h.root.append(this.box);
    this.off = onLang(() => { this.shown = ''; });
    const at = kind === 'web' ? this.meadow() : this.moss();
    void h.go(at[0] + 0.5, at[1], at[2] + 0.5, kind === 'web' ? 'overworld' : 'nether').then(() => { if (!this.gone) this.arrive(); });
  }

  /** Wide, level grass with nobody living on it. */
  private meadow(): [number, undefined, number] {
    const g = this.h.world.generator;
    for (let r = 0; r < 3000; r += 48) for (let i = 0, n = Math.max(1, round(r / 20)); i < n; i++) {
      const u = i / n * PI * 2, x = round(cos(u) * r), z = round(sin(u) * r), label = g.biomeLabel(x, z);
      if (label !== 'plains' && label !== 'meadow') continue;
      const y = g.heightAt(x, z);
      if (y < 67 || g.inVillage(x, z, 45)) continue;
      let ok = true;
      for (let k = 0; k < 24 && ok; k++) { const a = k * 0.785, d = 10 + floor(k / 8) * 12, X = round(x + cos(a) * d), Z = round(z + sin(a) * d), b = g.biomeLabel(X, Z), H = g.heightAt(X, Z); ok = (b === 'plains' || b === 'meadow') && H >= 65 && abs(H - y) <= 1 + d / 10; }
      if (ok) return [x, undefined, z];
    }
    return [0, undefined, 0];
  }
  private moss(): [number, number, number] {
    const g = this.h.world.generator.nether as LandGen;
    for (const least of [15, 12]) for (let r = 0; r < 1600; r += 24) for (let i = 0; i < 24; i++) {
      const x = round(cos(i * 0.2618) * r), z = round(sin(i * 0.2618) * r);
      if (g.placeAt(x, z) !== 'glowmoss') continue;
      const y = g.floorAt(x, z, 70);
      if (y < DRY_Y || y > 58) continue;
      let n = 0;
      for (let k = 0; k < 16; k++) { const X = round(x + cos(k * 0.39) * (8 + k % 3 * 6)), Z = round(z + sin(k * 0.39) * (8 + k % 3 * 6)); if (g.placeAt(X, Z) === 'glowmoss' && abs(g.floorAt(X, Z, 70) - y) < 4) n++; }
      if (n >= least) return [x, y, z];
    }
    return [0, DRY_Y + 4, 0];
  }

  /** The cast, already about their business when you look round. */
  private arrive(): void {
    const { entities, player: p, world: w } = this.h, web = entities.brain.web;
    for (const e of entities.entities) if (entities.isMob(e)) e.dead = true;
    if (this.kind === 'web') {
      this.h.setTime(EVENING);
      this.cast.push(['fox', 1, 24, -0.45], ['rabbit', 4, 15, 0.1], ['deer', 4, 25, 0.35], ['duck', 2, 20, 0.8]);
    } else {
      w.tide?.set(4);
      this.cast.push(['ash_fox', 1, 21, 0.4], ['shellcrab', 4, 17, 0]);
    }
    // the first one ends well for the fox, so that it is seen once; after that, the usual odds
    const odds = web.mayFeast.bind(web);
    web.mayFeast = () => { web.mayFeast = odds; return true; };
    this.look = p.yaw;
    this.there = true;
  }
  /** One of them `r` steps off, `turn` to one side of where you look. False: no room there; null: no land there yet. */
  private put(kind: string, r: number, turn: number): boolean | null {
    const { player: p, world: w, entities } = this.h, a = this.look + turn + (random() - 0.5) * 0.7, d = r + (random() - 0.5) * 7, x = floor(p.pos.x - sin(a) * d), z = floor(p.pos.z - cos(a) * d);
    if (!w.getChunk(x >> 4, z >> 4)?.ready) return null;
    let y = Math.min(CY - 2, floor(p.pos.y) + 8);
    while (y > 1 && !isSolid(w.getBlock(x, y - 1, z))) y--;
    if (abs(y - p.pos.y) > 8 || isLiquid(w.getBlock(x, y, z)) || isSolid(w.getBlock(x, y + 1, z))) return false;
    const e = entities.spawnMob(kind as MobKind, x + 0.5, y, z + 0.5, kind === 'fox' ? 0 : undefined);
    if (kind === 'ash_fox') e.mx.cool = 90; // (not after your pockets just now)
    return true;
  }

  update(dt: number): void {
    if (!this.there) return;
    const p = this.h.player;
    if (this.kind === 'web') this.h.setTime(EVENING);
    const c = this.cast[0];
    const put = c ? this.put(c[0], c[2], c[3]) : null;
    if (put !== null && (put ? --c[1] <= 0 : ++this.tries > 90)) { this.cast.shift(); this.tries = 0; }
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2));
    this.tell();
  }

  private tell(): void {
    const zh = getLang() === 'zh', key = String(zh);
    if (key === this.shown) return;
    this.shown = key;
    const lines = this.kind === 'web'
      ? zh ? ['站着别动，看草地那边：狐狸、兔子和鹿', '走近一只兔子，看看还有谁跟着跑', '狐狸叼着兔子的时候追上去，它会松口'] : ['Stand still and watch the grass: fox, rabbits, deer', 'Walk up to a rabbit and see who else runs', 'Catch up with a fox that has a rabbit, and it lets go']
      : zh ? ['站着别动，看苔地上的螃蟹和灰烬狐', '别走得太近，螃蟹会冲你来', '涨潮前半分钟，看它们往哪儿去'] : ['Stand still and watch the moss: crabs, and an ash fox', 'Keep your distance, or the crabs come for you', 'Half a minute before the tide, see where they all go'];
    this.box.replaceChildren(...lines.map((text, i) => { const d = document.createElement('div'); d.className = i === 0 ? 'on' : 'how'; d.textContent = text; return d; }));
  }

  dispose(): void { this.gone = true; this.off(); this.box.remove(); }
}
