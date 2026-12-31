// A practice ground for the abilities: a meadow in the sky with a wall to climb,
// nothing learnt. They are handed out one after the other, each with its lessons
// (abilities/Course.ts), then foes come for free practice. A menu jumps to any
// step. Only in builds made for trying things out (VITE_TRY): …/#try=combos goes
// straight there. Nothing of it is saved.

import type { Abilities } from './abilities/Abilities';
import type { Course } from './abilities/Course';
import { ABILITIES, ABILITY_IDS, MOVES, idOf, type AbilityId, type Move } from './abilities/ids';
import { B, I, isLiquid, isSolid } from './engine/Blocks';
import type { Entity, EntityManager, MobKind } from './engine/EntityManager';
import { bindingFor, keyMsg } from './engine/Keybinds';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { m, onLang, put, type Msg } from './i18n';
import { el } from './ui/dom';
import { touchUI } from './ui/TouchControls';
import './trial.css';

const DAY = 0.09, DUSK = 0.515, REST = 3, FLOOR = 112, HALF = 19;
const PACK: readonly MobKind[] = ['zombie', 'zombie', 'spider', 'zombie', 'zombie'];

interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; abilities: Abilities; course: Course; setTime(t: number): void }
/** the whole way: each ability once, then what it makes with those before it */
interface Stop { name: Msg; a: AbilityId; q: Move | null }
const WAY: Stop[] = ABILITY_IDS.flatMap((a, i) => [{ name: ABILITIES[a].name, a, q: null }, ...ABILITY_IDS.slice(0, i).map((b) => MOVES.find((q) => q.ids.includes(a) && q.ids.includes(b))!).map((q) => ({ name: q.name, a, q }))]);

export class Trial {
  foes: Entity[] = [];
  private t = 0.8;
  private free = false;
  private time = DAY;
  private menu: HTMLElement;
  private rows: HTMLButtonElement[] = [];
  private hint: HTMLElement;
  private big: HTMLElement | null = null;
  private off: () => void;
  private at = { x: 0, z: 0 };

  constructor(private h: Host) {
    const { player: p, entities, abilities: a, course: c } = h;
    entities.mobsEnabled = false; // only those from here
    p.inventory.slots[0] = { id: I.IRON_SWORD, count: 1 }; p.inventory.onChange?.();
    this.build();
    c.auto = true; c.onDone = () => this.mark(); a.onPick.push(this.called);
    this.hint = el('div', 'try-hint', h.root);
    this.menu = el('div', 'try-menu mc-panel hidden', h.root); put(el('h2', 'panel-title', this.menu), m('Where to?'));
    const list = el('div', 'try-list', this.menu), row = (name: Msg, key: string, f: () => void): void => {
      const b = el('button', 'btn try-row', list); b.type = 'button'; b.dataset.key = key; el('kbd', '', b).textContent = key.replace(/Digit|Key/, ''); put(el('span', '', b), name);
      b.addEventListener('click', () => { this.toggle(false); f(); }); this.rows.push(b);
    };
    WAY.forEach((s, i) => row(s.name, `Digit${(i + 1) % 10}`, () => this.go(i)));
    row(m('Free practice with foes'), 'KeyF', () => this.go(WAY.length)); row(m('From the beginning'), 'KeyN', () => this.go(0));
    window.addEventListener('keydown', this.key, true);
    this.off = onLang(() => this.say()); this.say(); this.go(0);
  }

  // --- the ground ---------------------------------------------------------------------------

  private build(): void {
    const { world: w, player: p } = this.h, X = this.at.x = Math.floor(p.pos.x), Z = this.at.z = Math.floor(p.pos.z);
    for (let x = -HALF; x <= HALF; x++) for (let z = -HALF; z <= HALF; z++) {
      const d = Math.hypot(x, z); if (d > HALF) continue;
      w.setBlock(X + x, FLOOR - 1, Z + z, Math.abs(d - 12) < 0.6 ? B.COBBLE : B.GRASS); if (d < HALF - 2) w.setBlock(X + x, FLOOR - 2, Z + z, B.DIRT);
      if (d > HALF - 1) for (let k = 0; k < 2; k++) w.setBlock(X + x, FLOOR + k, Z + z, B.STONE_BRICKS);
    }
    // a wall with a roof that sticks out, for the gecko
    for (let x = -4; x <= 4; x++) { for (let y = 0; y < 5; y++) for (let k = 0; k < 2; k++) w.setBlock(X + x, FLOOR + y, Z - 10 - k, B.STONE_BRICKS); for (let k = -1; k < 3; k++) w.setBlock(X + x, FLOOR + 5, Z - 9 - k + 1, B.STONE_BRICKS); }
    this.h.course.wall = { x: X + 0.5, y: FLOOR, z: Z - 9, nx: 0, nz: 1, h: 5 };
    this.home();
  }
  private home(): void { const p = this.h.player; p.pos.x = this.at.x + 0.5; p.pos.y = FLOOR; p.pos.z = this.at.z + 4.5; p.vel.x = p.vel.y = p.vel.z = 0; p.yaw = 0; p.pitch = -0.05; p.clearFall(); }

  // --- the way ----------------------------------------------------------------------------------

  /** To a step of it, with everything before it learnt. */
  private go(i: number): void {
    const { abilities: a, course: c } = this.h; c.stop(); this.clear(); this.free = i >= WAY.length;
    const before = WAY.slice(0, i), now = WAY[i], have = ABILITY_IDS.filter((x) => before.some((s) => s.a === x) || now?.a === x);
    a.setUp(have, before.filter((s) => !s.q).map((s) => s.a), before.flatMap((s) => (s.q ? [idOf(s.q)] : [])));
    this.home(); this.mark();
    if (this.free) { a.pick('flip', 'rewind'); this.t = 1.6; this.called({ ...MOVES[0], name: m('Free practice') }); }
  }
  private mark(): void {
    const { abilities: a } = this.h, done = (s: Stop): boolean => (s.q ? a.known.has(idOf(s.q)) : a.used.includes(s.a));
    WAY.forEach((s, i) => this.rows[i]?.classList.toggle('done', done(s)));
  }

  update(dt: number): void {
    const { player: p, abilities: a, course: c, entities } = this.h;
    this.time += ((this.free ? DUSK : DAY) - this.time) * Math.min(1, dt * 0.9); this.h.setTime(this.time);
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2)); // (blows are felt, but nobody dies here)
    if (p.pos.y < FLOOR - 7 && !a.on) this.home();
    if (!this.free) {
      if (c.phase !== 'rest' || c.next()) return;
      const next = ABILITY_IDS.find((x) => !a.learnt().includes(x)); // the next one is handed out
      if (next) { if ((this.t -= dt) <= 0) { this.t = 0.6; a.grant(next); } } else { this.free = true; this.t = 2.5; this.called({ ...MOVES[0], name: m('Free practice') }); this.say(); }
      return;
    }
    for (const id of ABILITY_IDS) if (a.rest[id] > REST) a.rest[id] = a.restOf[id] = REST;
    this.foes = this.foes.filter((e) => { if (e.dead) return false; if (e.pos.y > FLOOR - 8) return true; e.dead = true; return false; });
    if (this.foes.length < 3 && (this.t -= dt) <= 0) { this.t = 2.5; this.come(); }
  }

  /** A ring of them, a few steps away on all sides. */
  private come(): void {
    const { player: p, world: w, entities } = this.h, turn = Math.random() * 6.28;
    PACK.forEach((kind, i) => {
      for (let k = 0; k < 12; k++) {
        const u = turn + (i + k * 0.31) * 6.283 / PACK.length, r = 6 + (i % 3), x = Math.floor(p.pos.x + Math.cos(u) * r) + 0.5, z = Math.floor(p.pos.z + Math.sin(u) * r) + 0.5;
        if (Math.hypot(x - this.at.x, z - this.at.z) > HALF - 3 || z < this.at.z - 7) continue;
        if (!isSolid(w.getBlock(Math.floor(x), FLOOR - 1, Math.floor(z))) || isLiquid(w.getBlock(Math.floor(x), FLOOR, Math.floor(z)))) continue;
        this.foes.push(entities.spawnMob(kind, x, FLOOR, z)); return;
      }
    });
  }
  private clear(): void { for (const e of this.foes) e.dead = true; this.foes = []; }

  // --- the menu -------------------------------------------------------------------------------------

  private say(): void { const t = touchUI(); this.hint.replaceChildren(); if (t) { const b = el('button', 'btn', this.hint); b.type = 'button'; put(b, m('Steps')); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.toggle(); }); } else put(this.hint, m('{key}: steps', { key: keyMsg(bindingFor('players')) })); }
  toggle(open = this.menu.classList.contains('hidden')): void { this.mark(); this.menu.classList.toggle('hidden', !open); }
  private key = (e: KeyboardEvent): void => {
    if (this.menu.classList.contains('hidden')) return;
    const b = this.rows.find((r) => r.dataset.key === e.code);
    if (b || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (b) b.click(); else this.toggle(false); }
  };

  /** What was picked, large for a moment. */
  private called = (q: { name: Msg }): void => {
    const d = el('div', 'try-name', this.h.root); put(d, q.name);
    this.big?.remove(); this.big = d;
    d.addEventListener('animationend', () => d.remove());
  };

  dispose(): void { this.off(); window.removeEventListener('keydown', this.key, true); this.menu.remove(); this.hint.remove(); this.big?.remove(); }
}
