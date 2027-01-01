// Gameplay status overlays that sit on top of the main HUD: golden Absorption
// hearts, active status-effect badges with countdowns, the attack-recharge
// meter under the crosshair, and the spyglass scope vignette. Everything is
// procedural canvas pixel art; the elements are self-positioned so the main
// HUD layout doesn't need to know about them.

import { setStyle } from './frameDom';
import { hudStack } from './hudStack';
import { getLang, m, msg, type Msg } from '../i18n';
import { drawHeart } from '../engine/Textures';
import type { EffectId } from '../engine/Player';

export interface StatusView {
  visible: boolean;
  survival: boolean;
  absorb: number;
  armor: number;
  effects: { id: EffectId; amp: number; t: number; total: number }[];
  /** 0..1 swing recharge; the meter only shows while recharging */
  attackCharge: number;
  scoping: boolean;
  /** player is burning: flames lick up the bottom of the view */
  onFire: boolean;
}

const ROMAN = ['', ' II', ' III', ' IV', ' V'];
const EFFECT_NAMES: Record<EffectId, Msg> = {
  regeneration: m('Regeneration'), absorption: m('Absorption'), resistance: m('Resistance'),
  fire_resistance: m('Fire Resistance'), hunger: m('Hunger'),
  speed: m('Speed'), night_vision: m('Night Vision'), water_breathing: m('Water Breathing'),
  strength: m('Strength'), jump_boost: m('Jump Boost'), wither: m('Wither'),
  poison: m('Poison'), slowness: m('Slowness'),
};
/** badge accent per effect (vanilla potion colours) */
const EFFECT_COLORS: Record<EffectId, string> = {
  regeneration: '#cd5cab', absorption: '#2552a5', resistance: '#99453a',
  fire_resistance: '#e49a3a', hunger: '#587653',
  speed: '#7cafc6', night_vision: '#4a4af0', water_breathing: '#2e5299', strength: '#b8322a', jump_boost: '#22ff4c',
  wither: '#6e5d68', poison: '#6fae3a', slowness: '#6b7f96',
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Draw a tiny pixel map ('.' = transparent). */
function pix(ctx: CanvasRenderingContext2D, rows: string[], pal: Record<string, string>): void {
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const col = pal[rows[y][x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

const HEART_ICON = [
  '.OO.OO.',
  'OLROORO',
  'OLRRRRO',
  'ORRRRRO',
  '.ORRRO.',
  '..ORO..',
  '...O...',
];
const SHIELD_ICON = [
  'OOOOOOO',
  'OLMMMMO',
  'OLMMMMO',
  'OMMMMmO',
  '.OMMmO.',
  '.OMmmO.',
  '..OOO..',
];
const FLAME_ICON = [
  '...O...',
  '..OYO..',
  '.OYO.O.',
  '.OYROYO',
  'OYRRRYO',
  'OYRRRYO',
  '.OOOOO.',
];
const SHANK_ICON = [
  '....OO.',
  '...OBBO',
  '..OMMBO',
  '.OMMMO.',
  'OWOMO..',
  'OWWO...',
  '.OO....',
];

/** 7x7 pixel icon for an effect badge. */
function effectIcon(id: EffectId): HTMLCanvasElement {
  const [c, ctx] = canvas(7, 7);
  switch (id) {
    case 'regeneration': pix(ctx, HEART_ICON, { O: '#2a0c1c', R: '#e050a8', L: '#ffc2ec' }); break;
    case 'absorption': pix(ctx, HEART_ICON, { O: '#2a1a04', R: '#f2c22c', L: '#fff4a8' }); break;
    case 'resistance': pix(ctx, SHIELD_ICON, { O: '#1e1010', M: '#b0584a', m: '#7a3a30', L: '#e89a8a' }); break;
    case 'fire_resistance': pix(ctx, FLAME_ICON, { O: '#3a1204', Y: '#ffd23d', R: '#ff7a1a' }); break;
    case 'hunger': pix(ctx, SHANK_ICON, { O: '#101a0c', M: '#6f8a4a', B: '#4c6534', W: '#dcdcc8' }); break;
    case 'speed': pix(ctx, ['...OO..', '..OLO..', '.OLLOOO', 'OLLLLLO', '.OLLOOO', '..OLO..', '...OO..'], { O: '#1c3440', L: '#9cd4ec' }); break;
    case 'night_vision': pix(ctx, ['.......', '.OOOOO.', 'OWWWWWO', 'OWBKBWO', 'OWWWWWO', '.OOOOO.', '.......'], { O: '#10104a', W: '#dfe4ff', B: '#4a4af0', K: '#101020' }); break;
    case 'water_breathing': pix(ctx, ['..OOO..', '.OLLLO.', 'OLWLLLO', 'OLLLLLO', 'OLLLLLO', '.OLLLO.', '..OOO..'], { O: '#10244a', L: '#5a8ae8', W: '#e8f2ff' }); break;
    case 'strength': pix(ctx, ['.......', 'O.....O', 'OMO.OMO', 'OMMMMMO', 'OMLLLMO', '.OMMMO.', '..OOO..'], { O: '#2a0a08', M: '#b8322a', L: '#f07a6a' }); break;
    case 'wither': pix(ctx, ['.OOOOO.', 'OBBBBBO', 'OBKBKBO', 'OBKBKBO', 'OBBBBBO', '.OBKBO.', '..OOO..'], { O: '#050505', B: '#3a3438', K: '#0c0a0b' }); break;
    case 'poison': pix(ctx, ['...O...', '..OGO..', '..OGO..', '.OLGGO.', 'OLGGGDO', 'OGGGDDO', '.OOOOO.'], { O: '#10260a', G: '#5fae34', L: '#c4f08a', D: '#3b7a20' }); break;
    case 'slowness': pix(ctx, ['.OOO...', '.OLLO..', '.OLLO..', '.OLLOO.', '.OLLLLO', 'OBBBBBO', '.OOOOO.'], { O: '#1a222c', L: '#8296b0', B: '#4d5c70' }); break;
    case 'jump_boost': pix(ctx, ['...O...', '..OLO..', '.OLLLO.', 'OOOLOOO', '..OLO..', '..OLO..', '..OOO..'], { O: '#0a3a14', L: '#6cff8a' }); break;
  }
  return c;
}

/** A heart recoloured gold for Absorption (reuses the HUD heart shape). */
function goldHeart(half: boolean): HTMLCanvasElement {
  const src = drawHeart(half ? 'half' : 'full');
  const [c, ctx] = canvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r > 150 && r - g > 50) {
      // bright red body/highlight -> gold, keeping the highlight lighter
      const hi = g > 100;
      d[i] = hi ? 255 : 236; d[i + 1] = hi ? 240 : 186; d[i + 2] = hi ? 150 : 38;
    } else if (r < 90 && g < 60 && b < 60 && r > 45) {
      // empty (dark red) container half -> dark bronze
      d[i] = 70; d[i + 1] = 52; d[i + 2] = 20;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Redraw a strip of pixel flames (white-hot base, red tips) into `c`. */
function paintFlames(c: HTMLCanvasElement, phase: number): void {
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  const ramp = ['#fff3b8', '#ffd84a', '#ffab24', '#ff7b1c', '#e24a17', '#a92c10'];
  for (let x = 0; x < c.width; x++) {
    // taller tongues toward the screen edges, like vanilla's first-person fire
    const edge = Math.abs(x / (c.width - 1) - 0.5) * 2;
    const wave = Math.sin(x * 0.9 + phase * 7) * 0.5 + Math.sin(x * 0.37 - phase * 11) * 0.5;
    const h = Math.max(2, Math.round(c.height * (0.28 + edge * 0.55 + wave * 0.16)));
    for (let y = c.height - 1; y >= c.height - h; y--) {
      const t = (c.height - 1 - y) / h;
      if (t > 0.6 && Math.random() < (t - 0.6) * 1.4) continue;
      ctx.fillStyle = ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))];
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function fmtTime(t: number): string {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class StatusHUD {
  private absorbEl: HTMLDivElement;
  private effectsEl: HTMLDivElement;
  private attackEl: HTMLDivElement;
  private attackFill: HTMLDivElement;
  private scopeEl: HTMLDivElement;
  private fireEl: HTMLCanvasElement;
  private firePhase = 0;
  private fireRedrawAt = 0;
  private lastAbsorbKey = '';
  private absorbFrames = 0;
  private rows = new Map<EffectId, { el: HTMLDivElement; name: HTMLSpanElement; time: HTMLSpanElement; bar: HTMLElement; key: string }>();
  private iconCache = new Map<string, HTMLCanvasElement>();

  constructor(root: HTMLElement) {
    // golden hearts row, parked above the health bar (and above armor if worn)
    this.absorbEl = document.createElement('div');
    this.absorbEl.id = 'absorb-bar';
    Object.assign(this.absorbEl.style, {
      position: 'absolute', left: '0', display: 'flex', gap: '1px', pointerEvents: 'none',
    });

    this.effectsEl = document.createElement('div');
    this.effectsEl.id = 'effect-list';
    hudStack(root, 'side').prepend(this.effectsEl);

    // attack recharge meter: a thin bar under the crosshair, vanilla-style
    this.attackEl = document.createElement('div');
    this.attackEl.id = 'attack-meter';
    this.attackFill = document.createElement('div');
    this.attackEl.appendChild(this.attackFill);
    root.appendChild(this.attackEl);

    // spyglass: black surround with a round lens and a faint rim
    this.scopeEl = document.createElement('div');
    this.scopeEl.id = 'spyglass-scope';
    Object.assign(this.scopeEl.style, {
      position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '5', display: 'none',
      background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 0, rgba(0,0,0,0) 34vmin,'
        + ' rgba(40,30,20,0.9) 34.4vmin, #050403 36vmin, #000 100%)',
    });
    root.appendChild(this.scopeEl);

    // burning: a band of animated pixel flames along the bottom of the view
    this.fireEl = document.createElement('canvas');
    this.fireEl.id = 'burn-overlay';
    this.fireEl.width = 64; this.fireEl.height = 22;
    Object.assign(this.fireEl.style, {
      position: 'absolute', left: '0', bottom: '0', width: '100%', height: '46vh',
      imageRendering: 'pixelated', pointerEvents: 'none', zIndex: '4', opacity: '0.82', display: 'none',
    });
    root.appendChild(this.fireEl);
  }

  private icon(id: EffectId): HTMLCanvasElement {
    let c = this.iconCache.get(id);
    if (!c) { c = effectIcon(id); this.iconCache.set(id, c); }
    return c;
  }

  update(v: StatusView): void {
    const show = v.visible;
    // --- absorption hearts ---------------------------------------------------
    const stats = document.getElementById('stats');
    if (stats && this.absorbEl.parentElement !== stats) stats.appendChild(this.absorbEl);
    const absorb = show && v.survival ? Math.ceil(v.absorb) : 0;
    const aKey = `${absorb}|${v.armor > 0}`;
    // re-anchor now and then too: the HUD bars can shift after they first draw
    if (absorb > 0 && ++this.absorbFrames % 30 === 0) this.lastAbsorbKey = '';
    if (aKey !== this.lastAbsorbKey) {
      this.lastAbsorbKey = aKey;
      this.absorbEl.innerHTML = '';
      // sit one row above the topmost bar on the left (armor if worn, else hearts)
      const hearts = document.getElementById('hearts');
      const armorBar = document.getElementById('armor-bar');
      const anchor = v.armor > 0 && armorBar && armorBar.offsetHeight > 0 ? armorBar : hearts;
      if (stats && anchor) {
        // measure the icons themselves: the bar containers may carry padding
        const icon = (anchor.firstElementChild ?? anchor) as HTMLElement;
        // offsets are relative to whichever ancestor actually positions us
        const base = (this.absorbEl.offsetParent as HTMLElement | null) ?? stats;
        const sr = base.getBoundingClientRect(), ar = icon.getBoundingClientRect();
        const rowH = (hearts?.firstElementChild as HTMLElement | null)?.getBoundingClientRect().height || 16;
        this.absorbEl.style.top = `${Math.round(ar.top - sr.top - rowH - 3)}px`;
        this.absorbEl.style.left = `${Math.round(ar.left - sr.left)}px`;
      } else {
        this.absorbEl.style.top = v.armor > 0 ? '-38px' : '-19px';
      }
      for (let i = 0; i < Math.ceil(absorb / 2); i++) {
        const h = goldHeart(absorb - i * 2 === 1);
        h.className = 'stat-icon';
        this.absorbEl.appendChild(h);
      }
    }

    // --- effect badges ---------------------------------------------------------
    const effects = show && v.survival ? v.effects : [];
    for (const [id, r] of this.rows) {
      if (!effects.some((e) => e.id === id)) { r.el.remove(); this.rows.delete(id); }
    }
    for (const e of effects) {
      let r = this.rows.get(e.id);
      if (!r) {
        const row = document.createElement('div');
        row.className = 'effect-row';
        row.style.setProperty('--ec', EFFECT_COLORS[e.id]);
        const [ic, ictx] = canvas(7, 7);
        ictx.drawImage(this.icon(e.id), 0, 0);
        ic.className = 'pix';
        const txt = document.createElement('div');
        txt.className = 'effect-text';
        const name = document.createElement('span'), time = document.createElement('span');
        time.className = 'effect-time';
        const track = document.createElement('div'); track.className = 'effect-bar';
        const bar = document.createElement('i'); track.appendChild(bar);
        txt.append(name, time);
        row.append(ic, txt, track);
        this.effectsEl.appendChild(row);
        r = { el: row, name, time, bar, key: '' };
        this.rows.set(e.id, r);
      }
      const key = `${e.amp}:${Math.ceil(e.t)}:${getLang()}`;
      if (key === r.key) continue;
      r.key = key;
      r.name.textContent = msg(EFFECT_NAMES[e.id]) + (ROMAN[e.amp] ?? ` ${e.amp + 1}`);
      r.time.textContent = fmtTime(e.t);
      r.bar.style.width = `${Math.round(Math.max(0, Math.min(1, e.total > 0 ? e.t / e.total : 1)) * 100)}%`;
      // the last few seconds blink, like vanilla's expiring icon
      r.el.classList.toggle('ending', e.t < 6);
    }

    // --- attack meter ----------------------------------------------------------
    const charging = show && v.survival && v.attackCharge < 1 && !v.scoping;
    setStyle(this.attackEl, 'display', charging ? 'block' : 'none');
    if (charging) setStyle(this.attackFill, 'transform', `scaleX(${Math.round(v.attackCharge * 100) / 100})`);

    // --- spyglass vignette -----------------------------------------------------
    setStyle(this.scopeEl, 'display', show && v.scoping ? 'block' : 'none');

    // --- on-fire flames (redrawn ~12x a second for the flicker) ------------------
    const burning = show && v.onFire;
    setStyle(this.fireEl, 'display', burning ? 'block' : 'none');
    if (burning) {
      const now = performance.now();
      if (now >= this.fireRedrawAt) {
        this.fireRedrawAt = now + 80;
        this.firePhase += 0.08;
        paintFlames(this.fireEl, this.firePhase);
      }
    }
  }

  dispose(): void {
    this.absorbEl.remove();
    this.effectsEl.remove();
    this.attackEl.remove();
    this.scopeEl.remove();
    this.fireEl.remove();
  }
}
