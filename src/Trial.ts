// A world to try the paired abilities in: all four learnt, night, foes beside
// you, more when they are gone, short rests. Only in builds made for trying
// things out (VITE_TRY): …/#try=combos goes straight there. Nothing of it is saved.

import type { Abilities } from './abilities/Abilities';
import { ABILITY_IDS } from './abilities/ids';
import { I, isLiquid, isSolid } from './engine/Blocks';
import { CY } from './engine/Chunk';
import type { Entity, EntityManager, MobKind } from './engine/EntityManager';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { getLang, onLang } from './i18n';
import { touchUI } from './ui/TouchControls';
import './trial.css';

const NIGHT = 0.53, REST = 3, AGAIN = 2.5, FAR = 34;
const PACK: readonly MobKind[] = ['zombie', 'zombie', 'spider', 'zombie', 'zombie'];

interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; abilities: Abilities; setTime(t: number): void }

export class Trial {
  private foes: Entity[] = [];
  private t = 0.8;
  private box = document.createElement('div');
  private shown = '';
  private off: () => void;

  constructor(private h: Host) {
    const { player: p, entities, abilities: a } = h;
    entities.mobsEnabled = false; // only those from here
    p.inventory.slots[0] = { id: I.IRON_SWORD, count: 1 }; p.inventory.onChange?.();
    a.grant(); a.stay = true; a.pick('flip', 'rewind');
    this.box.className = 'try-card mc-panel'; h.root.append(this.box);
    this.off = onLang(() => { this.shown = ''; });
  }

  update(dt: number): void {
    const { player: p, abilities: a, entities } = this.h;
    this.h.setTime(NIGHT);
    for (const id of ABILITY_IDS) if (a.rest[id] > REST) a.rest[id] = a.restOf[id] = REST;
    // (whichever half was flicked at: the way back comes second, as the card says)
    if (a.chosen === 'rewind' && a.second && a.second !== 'shrink' && !a.on && !a.open) a.pick(a.second, 'rewind');
    // (blows are felt, but nobody dies here)
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2));
    this.foes = this.foes.filter((e) => {
      if (e.dead) return false;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < FAR) return true;
      e.dead = true; return false; // (left behind: new ones come)
    });
    if (this.foes.length < 3 && (this.t -= dt) <= 0) { this.t = AGAIN; this.come(); }
    this.tell();
  }

  /** A ring of them on the ground, a few steps away on all sides. */
  private come(): void {
    const { player: p, world: w, entities } = this.h, turn = Math.random() * 6.28;
    PACK.forEach((kind, i) => {
      for (let k = 0; k < 8; k++) {
        const u = turn + (i + k * 0.31) * 6.283 / PACK.length, r = 6 + (i % 3), x = Math.floor(p.pos.x + Math.cos(u) * r) + 0.5, z = Math.floor(p.pos.z + Math.sin(u) * r) + 0.5;
        let y = Math.min(CY - 2, Math.floor(p.pos.y) + 6);
        while (y > 1 && !isSolid(w.getBlock(Math.floor(x), y - 1, Math.floor(z)))) y--;
        if (y < 2 || Math.abs(y - p.pos.y) > 5 || isLiquid(w.getBlock(Math.floor(x), y, Math.floor(z))) || isSolid(w.getBlock(Math.floor(x), y + 1, Math.floor(z)))) continue;
        this.foes.push(entities.spawnMob(kind, x, y, z)); return;
      }
    });
  }

  private tell(): void {
    const a = this.h.abilities, pair = [a.chosen, a.second], on = pair.includes('flip') && pair.includes('rewind') ? 0 : pair.includes('brush') && pair.includes('rewind') ? 1 : -1, zh = getLang() === 'zh', touch = touchUI(), key = `${on}${zh}${touch}`;
    if (key === this.shown) return;
    this.shown = key;
    const lines = zh
      ? touch ? [['坠钟', '点能力按钮翻上天，再点一下砸下来'], ['墨刃', '点能力按钮，绕着怪跑一圈，再点一下'], ['', '换连招：按住能力按钮，往上滑是坠钟，往右上滑是墨刃']]
        : [['坠钟', '点一下 R 翻上天，再点一下砸下来'], ['墨刃', '点一下 R，绕着怪跑一圈，再点一下'], ['', '换连招：按住 R，鼠标往上甩是坠钟，往右上甩是墨刃']]
      : touch ? [['Falling Bell', 'Tap the ability button to fly up, tap again to slam'], ['Ink Blade', 'Tap it, run a circle round them, tap again'], ['', 'To change: hold it, slide up for the Bell, up and right for the Blade']]
        : [['Falling Bell', 'Tap R to fly up, tap again to slam'], ['Ink Blade', 'Tap R, run a circle round them, tap again'], ['', 'To change: hold R, flick up for the Bell, up and right for the Blade']];
    this.box.replaceChildren(...lines.map(([name, text], i) => {
      const d = document.createElement('div'), b = document.createElement('b');
      d.className = i === on ? 'on' : i === 2 ? 'how' : ''; b.textContent = name;
      d.append(...(name ? [b] : []), text);
      return d;
    }));
  }

  dispose(): void { this.off(); this.box.remove(); }
}
