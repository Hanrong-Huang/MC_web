// Places to try the parts of the Nether's body in, each ill as it is found. Only in
// builds made for trying things out (VITE_TRY): …/#try=wood stands at the edge of
// the Bellows Wood, …/#try=cliff at the foot of the Updraught, …/#try=ear out on the
// Listening Flats. Nothing is saved.

import { I, isSolid } from './engine/Blocks';
import type { EntityManager, MobKind } from './engine/EntityManager';
import { lookoutIn, treesNear, type Lookout } from './engine/nether/bellows';
import { CLIFFS } from './engine/nether/cliffs';
import { EARS } from './engine/nether/flats';
import { N } from './engine/nether/ids';
import type { LandGen } from './engine/nether/LandGen';
import { type Ear, earIn, earView } from './engine/nether/listening';
import type { TideLand } from './engine/nether/TideLand';
import { cliffIn, gutter, type Cliff } from './engine/nether/updraught';
import { TREES } from './engine/nether/wood';
import type { Player } from './engine/Player';
import type { World } from './engine/World';
import { getLang, onLang } from './i18n';
import './trial.css';

const { abs, atan2, cos, floor, hypot, random, round, sin, PI } = Math;
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export type Part = 'wood' | 'cliff' | 'ear';
interface Host { root: HTMLElement; world: World; player: Player; entities: EntityManager; land: TideLand; go(x: number, y: number, z: number, dim: 'nether'): Promise<unknown> }
/** where you begin, and what you look at from there */
interface Start { x: number; y: number; z: number; ux: number; uz: number; pitch: number }
interface Kind {
  start(): Start;
  /** once you are there: what you are given */
  begin?(): void;
  /** three times a second */
  tick?(): void;
  /** the spot to go to next, while it is ill */
  goal(): { x: number; y: number; z: number } | null;
  /** the lines of the card: the first is the one that counts */
  lines(zh: boolean, way: string, far: number): string[];
}

export class TrialBody {
  private box = document.createElement('div');
  private shown = '';
  private off: () => void;
  private gone = false;
  private there = false;
  private t = 1;
  private kind: Kind;

  constructor(private h: Host, part: Part) {
    this.box.className = 'try-card mc-panel'; h.root.append(this.box);
    this.off = onLang(() => { this.shown = ''; });
    this.kind = { wood: () => this.wood(), cliff: () => this.cliff(), ear: () => this.ear() }[part]();
    const s = this.kind.start();
    void h.go(s.x + 0.5, s.y, s.z + 0.5, 'nether').then(() => {
      if (this.gone) return;
      h.player.yaw = atan2(-s.ux, -s.uz); h.player.pitch = s.pitch;
      h.world.tide?.set(1);
      this.kind.begin?.();
      this.there = true;
    });
  }
  private get g(): LandGen { return this.h.world.generator.nether as LandGen; }

  // --- the Bellows Wood ------------------------------------------------------------

  private wood(): Kind {
    const { land: { wood }, entities, player: p } = this.h;
    wood.load(undefined);
    return {
      // the lookout with the most trees before it
      start: () => {
        let best: Lookout | null = null, most = 0;
        for (let z = -7; z < 7; z++) for (let x = -7; x < 7; x++) {
          const l = lookoutIn(this.g, x, z);
          if (!l) continue;
          const n = treesNear(this.g, l.x + l.ux * 40, l.z + l.uz * 40, 40).reduce((s, t) => s + t.mouths.length, 0) - hypot(l.x, l.z) * 0.004;
          if (n > most) { most = n; best = l; }
        }
        return best ? { ...best, pitch: 0.16 } : { x: 0, y: 60, z: 0, ux: 1, uz: 0, pitch: 0 };
      },
      tick: () => { // two Lampwicks about you at least
        if (!wood.ill || random() > 0.2) return;
        let n = 0;
        for (const e of entities.entities) if ((e.kind as string) === 'lampwick' && !e.dead && !e.pet && hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 26) n++;
        if (n < 2) this.come('lampwick', 11, 2);
      },
      goal: () => wood.ill ? wood.nearest(p.pos.x, p.pos.z) : null,
      lines: (zh, way, far) => !wood.ill
        ? zh ? ['整片林子都喘过气来了', '站到地上的口子上，等它吸气', '想从头再来，刷新页面'] : ['The whole wood has its breath back', 'Stand on a mouth in the ground and wait for it to breathe in', 'Reload the page to start again']
        : zh ? [far < 3 ? '就在脚下这个口子' : `最近一个堵住的口子：${way} ${far} 格`, '引灯芯灵追过来，它要喷火时往旁边让一步', `一根枝一根枝地烧通。通了 ${wood.done} 棵树，还差 ${TREES - wood.done} 棵`]
          : [far < 3 ? 'This is the mouth' : `Nearest choked mouth: ${way} ${far} blocks`, 'Let a Lampwick follow you here, and step aside as it spits', `Burn it free, bough by bough. ${wood.done} trees done, ${TREES - wood.done} to go`],
    };
  }

  // --- the Updraught -----------------------------------------------------------------

  private cliff(): Kind {
    const { land: { cliffs }, player: p } = this.h;
    cliffs.load(undefined);
    return {
      // two cliffs near each other, and open flats before the first
      start: () => {
        const all: Cliff[] = [];
        for (let z = -13; z < 13; z++) for (let x = -13; x < 13; x++) { const c = cliffIn(this.g, x, z); if (c) all.push(c); }
        let best = all[0], most = -1e9;
        for (const c of all) {
          let next = 1e9;
          for (const o of all) if (o !== c) next = Math.min(next, hypot(o.x - c.x, o.z - c.z));
          let open = 0;
          for (let i = 6; i < 28; i += 2) { const [x, z] = gutter(c, i, 6), y = this.g.standAt(x, z, 29, 40); if (y > 29 && y < c.y + 1) open++; }
          const s = open * 6 + (c.top - c.y) * 0.5 - next * 0.4 - hypot(c.x, c.z) * 0.03;
          if (s > most) { most = s; best = c; }
        }
        for (const i of [27, 25, 23, 21, 18, 15]) for (const u of [6, -6, 9, -9, 4]) { const [x, z] = gutter(best, i, u), y = this.g.standAt(x, z, 29, 40); if (y > 29 && y < best.y + 2) return { x, y, z, ux: best.x - x, uz: best.z - z, pitch: 0.42 }; }
        return { x: best.x - best.dx * 9, y: best.y + 1, z: best.z - best.dz * 9, ux: best.dx, uz: best.dz, pitch: 0.42 };
      },
      begin: () => { const s = p.inventory.slots; s[0] = { id: N.CINDERSTONE, count: 48 }; s[1] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      goal: () => cliffs.cold && !cliffs.running ? cliffs.nearest(p.pos.x, p.pos.z) : null,
      lines: (zh, way, far) => {
        const left = this.h.world.tide?.untilRise ?? 0, high = (this.h.world.tide?.height ?? 0) > 0.02;
        return !cliffs.cold
          ? zh ? ['火一直爬到了崖顶', '贴着崖边的台阶往上走，看它一跳一跳地赶路', '想从头再来，刷新页面'] : ['The fire climbs all the way again', 'Walk up the ledges beside it and watch it beat', 'Reload the page to start again']
          : cliffs.running ? zh ? ['接上了，往上看'] : ['Joined. Look up']
            : zh ? [far < 5 ? '就是这儿，石槽断了' : `最近一处断开的石槽：${way} ${far} 格`, high ? '岩浆涨上来了，先上台阶，等它退下去' : `拿石头把两头接上。离涨潮还有 ${Math.ceil(left / 10) * 10} 秒`, `接好了 ${cliffs.done} 处，还差 ${CLIFFS - cliffs.done} 处`]
              : [far < 5 ? 'Here: the gutter is broken' : `Nearest broken gutter: ${way} ${far} blocks`, high ? 'The lava is in. Go up the ledges until it leaves' : `Lay stone from one end to the other. ${Math.ceil(left / 10) * 10} seconds to the tide`, `${cliffs.done} joined, ${CLIFFS - cliffs.done} to go`];
      },
    };
  }

  // --- the Listening Flats -----------------------------------------------------------

  private ear(): Kind {
    const { land: { flats }, player: p } = this.h;
    flats.load(undefined);
    return {
      // the ear with the widest floor before it and another not far off
      start: () => {
        const all: Ear[] = [];
        for (let z = -5; z < 5; z++) for (let x = -5; x < 5; x++) { const e = earIn(this.g, x, z); if (e?.pieces.length === 3) all.push(e); }
        let best = all[0], most = -1e9;
        for (const e of all) {
          const c = e.choir;
          let flat = 0, next = 1e9;
          for (let k = -8; k < 56; k += 8) for (const u of [-24, -12, 0, 12, 24]) { const y = this.g.standAt(c.x - e.dx * k - e.dz * u, c.z - e.dz * k + e.dx * u, 41, 60); if (y > 40 && abs(y - c.y) < 2) flat++; }
          for (const o of all) if (o !== e) next = Math.min(next, hypot(o.choir.x - c.x, o.choir.z - c.z));
          const s = flat - next * 0.05 - hypot(c.x, c.z) * 0.01;
          if (s > most) { most = s; best = e; }
        }
        const v = earView(this.g, best);
        return { ...v, ux: best.x - v.x, uz: best.z - v.z, pitch: 0.12 };
      },
      begin: () => { p.inventory.slots[0] = { id: I.IRON_PICK, count: 1 }; p.inventory.onChange?.(); },
      goal: () => flats.deaf && !flats.waking ? flats.nearest(p.pos.x, p.pos.z) : null,
      lines: (zh, way, far) => {
        if (!flats.deaf) return zh ? ['整片听原都听得见了', '走一走，跳一跳，看脚下的圈跑出去', '想从头再来，刷新页面'] : ['The flats can hear again', 'Walk, jump, and watch the rings run out', 'Reload the page to start again'];
        if (flats.waking) return zh ? ['声音正绕进耳螺里，抬头看'] : ['The sound winds into the shell. Look up'];
        const m = flats.nearest(p.pos.x, p.pos.z), left = m ? flats.gaps(m.e.choir) : 0, sum = zh ? `醒了 ${flats.done} 只耳朵，还差 ${EARS - flats.done} 只` : `${flats.done} awake, ${EARS - flats.done} to go`;
        if (!m) return [sum];
        if (m.what === 'gap') return zh ? [far < 3 ? '填进这个缺口' : `把它带回圈里：${way} ${far} 格`, '缺口后面的细柱子，还留着自己的颜色', sum] : [far < 3 ? 'Put it into this gap' : `Take it back to the circle: ${way} ${far} blocks`, 'The slim pillar behind each gap still shows its colour', sum];
        if (m.what === 'tune') return zh ? [far < 8 ? '听风吹一遍，再照着踩一遍' : `圈补齐了，回去踩曲子：${way} ${far} 格`, '哪块亮就记哪块，按顺序踩五下', sum] : [far < 8 ? 'Listen to the wind play it, then walk it' : `The circle is whole. Go back and walk the tune: ${way} ${far} blocks`, 'Remember which light up, and step on the five in turn', sum];
        return zh ? [far < 4 ? '敲敲这根，还响着' : `有块琉璃还在应声：${way} ${far} 格`, `风吹到缺的音，远处会亮一圈。敲下来带回去，还缺 ${left} 块`, sum] : [far < 4 ? 'Knock on this one: it still sounds' : `A piece still answers: ${way} ${far} blocks`, `When the wind comes to a missing note, a ring lights far off. Break it loose and bring it back: ${left} missing`, sum];
      },
    };
  }

  // --- every frame ---------------------------------------------------------------------

  update(dt: number): void {
    if (!this.there) return;
    const p = this.h.player;
    // (blows are felt, but nobody dies here)
    p.hunger = 20; if (!p.dead) p.hp = Math.min(20, Math.max(8, p.hp + dt * 1.2));
    if ((this.t -= dt) > 0) return;
    this.t = 0.3;
    this.kind.tick?.();
    this.tell();
  }

  /** One of a kind, some way off, `up` over the ground. */
  private come(kind: string, far: number, up: number): void {
    const { player: p, world: w, entities } = this.h, a = random() * PI * 2, d = far + random() * 5, x = floor(p.pos.x + cos(a) * d), z = floor(p.pos.z + sin(a) * d);
    let y = floor(p.pos.y) + 8;
    while (y > 41 && !isSolid(w.getBlock(x, y - 1, z))) y--;
    if (abs(y - p.pos.y) > 16 || y <= 41 || isSolid(w.getBlock(x, y + up, z))) return;
    entities.spawnMob(kind as MobKind, x + 0.5, y + up, z + 0.5);
  }

  private tell(): void {
    const p = this.h.player, m = this.kind.goal();
    // which way it is from where you look
    const turn = m ? atan2(p.pos.x - m.x - 0.5, p.pos.z - m.z - 0.5) - p.yaw : 0, way = ARROWS[((round(-turn / (PI / 4)) % 8) + 8) % 8], far = m ? round(hypot(m.x + 0.5 - p.pos.x, m.z + 0.5 - p.pos.z)) : 0;
    const lines = this.kind.lines(getLang() === 'zh', way, far), key = lines.join('|');
    if (key === this.shown) return;
    this.shown = key;
    this.box.replaceChildren(...lines.map((text, i) => { const d = document.createElement('div'); d.className = i === 0 ? 'on' : 'how'; d.textContent = text; return d; }));
  }

  dispose(): void { this.gone = true; this.off(); this.box.remove(); }
}
