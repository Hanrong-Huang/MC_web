// A round of ground under the night sky, with a pond, and the ten that come at
// night one kind after the other: the first alone, then two at once. A menu goes
// to any of them. Only in builds made for trying things out (VITE_TRY):
// …/#try=beasts goes straight there. Nothing of it is saved, and nobody dies.

import { B, I, isSolid, mobLabel } from './engine/Blocks';
import type { Entity, EntityManager, MobKind } from './engine/EntityManager';
import { bindingFor, keyMsg } from './engine/Keybinds';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { m, onLang, put, t, type Msg } from './i18n';
import { el } from './ui/dom';
import { touchUI } from './ui/TouchControls';
import './trial.css';

const NIGHT = 0.7, FLOOR = 112, HALF = 21, POND = { x: 0, z: -13, r: 4.6 };
const WAY: readonly MobKind[] = ['zombie', 'skeleton', 'phantom', 'slime', 'creeper', 'husk', 'stray', 'spider', 'cave_spider', 'drowned'];
const PACK: readonly number[] = [I.IRON_SWORD, I.BOW, B.TORCH, I.IRON_PICK, I.IRON_AXE, I.IRON_SHOVEL];

interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; setTime(t: number): void }

export class BeastTrial {
  /** which of them it is at */
  at = 0;
  private second = false;
  private wait = 1.6;
  private foes: Entity[] = [];
  private done = new Set<number>();
  private menu: HTMLElement;
  private rows: HTMLButtonElement[] = [];
  private hint: HTMLElement;
  private big: HTMLElement | null = null;
  private off: () => void;
  private o = { x: 0, z: 0 };

  constructor(private h: Host, first = 0) {
    const { player: p, entities } = h, s = p.inventory.slots;
    entities.mobsEnabled = false; // only those from here
    PACK.forEach((id, i) => { s[i] = { id, count: id === B.TORCH ? 16 : 1 }; }); s[8] = { id: I.BAKED_POTATO, count: 8 }; s[9] = { id: I.ARROW, count: 64 };
    p.inventory.onChange?.();
    const hit = p.damage.bind(p); // blows are felt, but nobody dies here
    p.damage = (n, by, why) => hit(Math.min(n, Math.max(0.5, p.hp - 3)), by, why);
    this.o = { x: Math.floor(p.pos.x), z: Math.floor(p.pos.z) };
    this.ground(); this.home();
    this.hint = el('div', 'try-hint', h.root);
    this.menu = el('div', 'try-menu mc-panel hidden', h.root); put(el('h2', 'panel-title', this.menu), m('Who comes next?'));
    const list = el('div', 'try-list', this.menu);
    WAY.forEach((k, i) => {
      const b = el('button', 'btn try-row', list); b.type = 'button'; b.dataset.key = `Digit${(i + 1) % 10}`;
      el('kbd', '', b).textContent = String((i + 1) % 10); put(el('span', '', b), m(mobLabel(k)));
      b.addEventListener('click', () => { this.toggle(false); this.go(i); }); this.rows.push(b);
    });
    window.addEventListener('keydown', this.key, true);
    this.off = onLang(() => this.say());
    this.go(Math.min(WAY.length - 1, Math.max(0, first)));
  }

  // --- the ground -------------------------------------------------------------------------------

  /** Laid once, and mended before the next kind comes (some leave holes). */
  private ground(): void {
    const { world: w } = this.h, { x: X, z: Z } = this.o;
    const set = (x: number, y: number, z: number, id: number): void => { if (w.getBlock(x, y, z) !== id) w.setBlock(x, y, z, id); };
    for (let x = -HALF; x <= HALF; x++) for (let z = -HALF; z <= HALF; z++) {
      const d = Math.hypot(x, z); if (d > HALF) continue;
      const wet = Math.hypot(x - POND.x, z - POND.z) < POND.r;
      set(X + x, FLOOR - 1, Z + z, wet ? B.WATER : B.GRASS);
      set(X + x, FLOOR - 2, Z + z, wet ? B.WATER : B.DIRT);
      set(X + x, FLOOR - 3, Z + z, B.DIRT);
      for (let k = 0; k < 2; k++) { const y = FLOOR + k, there = w.getBlock(X + x, y, Z + z); if (d > HALF - 1) set(X + x, y, Z + z, B.STONE_BRICKS); else if (there !== B.AIR && there !== B.TORCH) set(X + x, y, Z + z, B.AIR); }
    }
  }
  private home(): void { const p = this.h.player; p.pos.x = this.o.x + 0.5; p.pos.y = FLOOR; p.pos.z = this.o.z + 6.5; p.vel.x = p.vel.y = p.vel.z = 0; p.yaw = 0; p.pitch = -0.02; p.clearFall(); }

  // --- who comes ------------------------------------------------------------------------------------

  private go(i: number): void {
    this.clear(); this.ground(); this.at = i; this.second = false; this.wait = 1.4;
    this.called(m(mobLabel(WAY[i]))); this.say();
  }

  update(dt: number): void {
    const { player: p } = this.h;
    this.h.setTime(NIGHT);
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, p.hp + dt * 0.8);
    if (p.pos.y < FLOOR - 8) this.home();
    const { x: X, z: Z } = this.o;
    this.foes = this.h.entities.entities.filter((e) => !e.dead && e.kind === WAY[this.at] && !e.tamed);
    for (const e of this.foes) if (e.pos.y < FLOOR - 8 || Math.hypot(e.pos.x - X, e.pos.z - Z) > HALF + 14) { e.pos.x = X + 0.5; e.pos.z = Z - 5.5; e.pos.y = FLOOR + (e.kind === 'phantom' ? 6 : 0); e.vel.x = e.vel.y = e.vel.z = 0; }
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.come(this.second ? 2 : 1); return; }
    if (this.foes.length) return;
    if (!this.second) { this.second = true; this.wait = 1.2; return; }
    this.done.add(this.at); this.go((this.at + 1) % WAY.length);
  }

  /** From the far side, where they are seen whole before they are near. */
  private come(n: number): void {
    const { player: p, world: w, entities } = this.h, { x: X, z: Z } = this.o, kind = WAY[this.at], far = kind === 'skeleton' || kind === 'stray' ? 9 : 11; // (an arrow doesn't carry further)
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0, y = FLOOR;
      if (kind === 'drowned') { x = X + 0.5 + (i ? 2 : 0); z = Z + POND.z + 0.5; y = FLOOR - 2; }
      else for (let k = 0; k < 24; k++) {
        const u = -p.yaw + (n > 1 ? (i - 0.5) * 0.9 : 0) + (k % 2 ? 1 : -1) * k * 0.13;
        x = Math.floor(p.pos.x + Math.sin(u) * far) + 0.5; z = Math.floor(p.pos.z - Math.cos(u) * far) + 0.5;
        if (Math.hypot(x - X, z - Z) < HALF - 3 && isSolid(w.getBlock(Math.floor(x), FLOOR - 1, Math.floor(z)))) break;
      }
      if (kind === 'phantom') y += 6;
      this.foes.push(kind === 'slime' ? entities.spawnMob(kind, x, y, z, 2) : entities.spawnMob(kind, x, y, z));
    }
  }
  private clear(): void { for (const e of this.h.entities.entities) if (WAY.includes(e.kind as MobKind) && !e.tamed) e.dead = true; this.foes = []; }

  // --- words and menu -------------------------------------------------------------------------------------

  private say(): void {
    this.rows.forEach((r, i) => r.classList.toggle('done', this.done.has(i)));
    this.hint.replaceChildren();
    const at = `${this.at + 1} / ${WAY.length}  ${t(mobLabel(WAY[this.at]))}`;
    if (!touchUI()) { const s = el('span', '', this.hint); put(s, '{at}   ({key}: choose)', { at, key: keyMsg(bindingFor('players')) }); return; }
    const b = el('button', 'btn', this.hint); b.type = 'button'; b.textContent = at;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.toggle(); });
  }
  toggle(open = this.menu.classList.contains('hidden')): void { this.say(); this.menu.classList.toggle('hidden', !open); }
  private key = (e: KeyboardEvent): void => {
    if (this.menu.classList.contains('hidden')) return;
    const b = this.rows.find((r) => r.dataset.key === e.code);
    if (b || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (b) b.click(); else this.toggle(false); }
  };
  private called(name: Msg): void {
    const d = el('div', 'try-name', this.h.root); put(d, name);
    this.big?.remove(); this.big = d;
    d.addEventListener('animationend', () => d.remove());
  }

  dispose(): void { this.off(); window.removeEventListener('keydown', this.key, true); this.menu.remove(); this.hint.remove(); this.big?.remove(); }
}
