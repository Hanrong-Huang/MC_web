// The title screen: the drifting landscape, the block logo, one big "Continue"
// card for the last world, and four places to go (worlds, a new world, playing
// online, settings), each opening in the panel beside the menu. Built to fit a
// phone held sideways without scrolling the page.

import type { Atlas } from '../engine/Textures';
import type { AudioEngine } from '../engine/Audio';
import type { GameMode } from '../engine/Player';
import type { SaveSummary } from '../engine/Persistence';
import { B, I } from '../engine/Blocks';
import type { MenuHandlers, WorldMeta } from './HUD';
import { el, key, rich, timeAgo, txt } from './dom';
import { getLang, m, onLang, putAttr, t, type Lang, type Msg } from '../i18n';
import { linked } from '../net/servers';
import { MultiplayerCard } from './Multiplayer';
import { icon } from './icons';
import { drawLogo } from './Logo';
import { GAME } from '../brand';
import { TitleBackdrop } from './TitleBackdrop';
import { touchUI, needsHomeScreen, showIphoneFullscreenHelp, canFullscreen, enterFullscreen, exitFullscreen, isFullscreen, isStandalone } from './TouchControls';

export type TitleTab = 'worlds' | 'create' | 'mp';

export interface TitleHost {
  atlas: Atlas;
  audio: AudioEngine;
  metas: () => Record<string, WorldMeta>;
  forgetMeta: (slot: string) => void;
  confirm: (message: string | Msg, yes: () => void, opts: { title: string | Msg; yes: string | Msg; detail: string | Msg }) => void;
  pickPack: (h: MenuHandlers) => void;
  pickWorld: (h: MenuHandlers) => void;
  openOptions: () => void;
  openControls: () => void;
  setLang: (l: Lang) => void;
}

const SPLASHES = [
  m('Punch a tree!'), m('Now with beds!'), m('Somebody left a fire on down there!'), m('Mind the burstpods!'), m('Tame a wolf!'),
  m('Every pixel is code!'), m('Diamonds!'), m('Watch out for lava!'), m('Sleep through the night!'), m('Pets fight back!'),
  m('Built from scratch!'), m('Craft away!'), m('Never dig straight down!'), m('Blocky and proud!'), m('Mind the skeletons!'),
  m('Chunk by chunk!'), m('Moo!'), m('Villagers trade!'), m('Hold to run!'), m('Look behind you!'),
];

function playTime(sec: number): string {
  if (sec < 60) return t('under a minute played');
  const min = Math.round(sec / 60);
  if (min < 60) return t('{n} min played', { n: min });
  return t('{n} h played', { n: (min / 60).toFixed(min < 600 ? 1 : 0) });
}

/** A stand-in picture for a world that has none yet: hills from its seed. */
function seedPicture(atlas: Atlas, seed: number, creative: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 72;
  const x = c.getContext('2d')!;
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const r = (): number => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return s / 4294967296; };
  const dusk = !creative && r() < 0.35;
  const g = x.createLinearGradient(0, 0, 0, 72);
  g.addColorStop(0, dusk ? '#3f4c86' : '#6ea2ee'); g.addColorStop(1, dusk ? '#f0a878' : '#cfe3f8');
  x.fillStyle = g; x.fillRect(0, 0, 128, 72);
  x.fillStyle = dusk ? '#ffd9a0' : '#fffbe0';
  x.fillRect(20 + Math.floor(r() * 80), 8 + Math.floor(r() * 10), 9, 9);
  const tile = (n: string): HTMLCanvasElement | null => { try { return atlas.tileCanvas(n); } catch { return null; } };
  const grass = tile('grass_side'), dirt = tile('dirt'), stone = tile('stone');
  const a = r() * 6, b = r() * 6;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < 16; i++) {
      const h = Math.round((layer ? 5.6 : 3.6) + Math.sin(i * 0.5 + a + layer * 2) * 1.3 + Math.sin(i * 1.1 + b) * 0.7);
      for (let y = h; y < 9; y++) {
        const t = y === h ? grass : y < h + 2 ? dirt : stone;
        if (t) x.drawImage(t, i * 8, y * 8, 8, 8);
      }
    }
    if (!layer) { x.fillStyle = dusk ? 'rgba(120,96,130,0.5)' : 'rgba(168,200,236,0.55)'; x.fillRect(0, 0, 128, 72); }
  }
  return c;
}

export class TitleScreen {
  private backdrop: TitleBackdrop;
  private tabs = new Map<TitleTab, { nav: HTMLElement; card: HTMLElement }>();
  private lastTab: TitleTab | null = null;
  private mp: MultiplayerCard | null = null;
  private unlang = (): void => {};

  constructor(private root: HTMLElement, private host: TitleHost) {
    this.backdrop = new TitleBackdrop(host.atlas);
  }

  hide(): void { this.unlang(); this.mp?.show(false); this.root.classList.add('hidden'); this.backdrop.unmount(); }

  show(saves: SaveSummary[], h: MenuHandlers): void {
    const { atlas, audio } = this.host;
    const root = this.root;
    root.classList.remove('hidden');
    this.unlang();
    this.mp?.show(false);
    root.innerHTML = '';
    /** what put() can't keep: drawn once now, and again when the language changes */
    const redraw: (() => void)[] = [];
    this.unlang = onLang(() => { for (const f of redraw) f(); });
    const live = (f: () => void): void => { redraw.push(f); f(); };
    this.tabs.clear();
    // plain dirt behind the live backdrop, in case it can't draw
    root.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.62), rgba(0,0,0,0.62)), url(${atlas.tileCanvas('dirt').toDataURL()})`;
    root.style.backgroundSize = 'auto, 64px 64px';
    this.backdrop.mount(root);
    const sorted = [...saves].sort((a, b) => b.lastPlayed - a.lastPlayed);
    const metas = this.host.metas();
    const inner = el('div', `menu-inner${sorted.length ? '' : ' no-worlds'}`, root);

    // --- left: logo, continue, menu ------------------------------------------------
    const side = el('div', 'menu-side', inner);
    const logoWrap = el('div', 'menu-logo-wrap', side);
    let stone: HTMLCanvasElement | null = null;
    try { stone = atlas.tileCanvas('stone'); } catch { /* resource pack without stone */ }
    // as big as the column (style.css, .menu-inner) allows, in whole screen pixels
    const vw = window.innerWidth, vh = window.innerHeight, dpr = window.devicePixelRatio || 1;
    const column = vw <= 760 && vh > vw ? Math.min(vw - 24, 400) : vh <= 400 && vw <= 720 ? 246 : vh <= 560 ? 290 : 392;
    const logo = drawLogo(GAME, stone);
    logo.style.width = `${logo.width * Math.max(1, Math.floor((column * dpr) / logo.width) / dpr)}px`;
    logoWrap.appendChild(logo);
    el('h1', 'menu-title sr-only', logoWrap, GAME);
    txt('div', 'menu-splash', logoWrap, SPLASHES[Math.floor(Math.random() * SPLASHES.length)]);

    const play = (slot: string): void => { audio.ensure(); h.onPlay(slot, null); };
    if (sorted.length) {
      const last = sorted[0], wm = metas[last.slot] ?? {};
      const c = el('button', 'continue-card', side);
      c.type = 'button';
      putAttr(c, 'aria-label', 'Continue {world}', { world: last.slot });
      this.picture(el('span', 'cont-pic', c), last, wm);
      const text = el('span', 'cont-text', c);
      txt('span', 'cont-label', text, 'Continue');
      el('span', 'cont-name', text, last.slot);
      const when = el('span', 'cont-meta', text);
      live(() => { when.textContent = [wm.day !== undefined ? t('Day {n}', { n: wm.day }) : '', timeAgo(last.lastPlayed)].filter(Boolean).join(t(', ##between words')); });
      c.appendChild(icon('play', 0, 'cont-play'));
      c.addEventListener('mouseenter', () => audio.ui('hover'));
      c.onclick = () => { audio.ensure(); audio.play('click'); play(last.slot); };
    }

    const nav = el('div', 'menu-nav', side);
    nav.setAttribute('role', 'tablist');
    const main = el('div', 'menu-main', inner);
    h.onNotes(el('div', 'menu-notes', main));
    const add = (id: TitleTab, label: Msg, ico: string, cls: string, cardCls: string): HTMLElement => {
      const b = key(nav, label, () => this.go(id), audio, `nav-btn ${cls}`, ico);
      b.setAttribute('role', 'tab');
      const card = el('div', `mc-panel menu-card ${cardCls} hidden`, main);
      card.setAttribute('role', 'tabpanel');
      this.tabs.set(id, { nav: b, card });
      return card;
    };
    const list = add('worlds', m('Worlds'), 'worlds', 'nav-worlds', 'worlds-card');
    live(() => {
      const top = list.querySelector('.world-list')?.scrollTop ?? 0;
      list.innerHTML = '';
      this.worlds(list, sorted, metas, h);
      if (top) list.querySelector('.world-list')!.scrollTop = top;
    });
    this.create(add('create', m('New World'), 'plus', 'nav-create', 'create-card'), saves, h, live);
    this.mp = new MultiplayerCard(add('mp', m('Multiplayer'), 'players', 'nav-mp', 'mp-card'), {
      atlas, audio, join: h.onJoin, confirm: this.host.confirm, notice: h.notice ?? '',
    });
    const row = el('div', 'nav-row', nav);
    key(row, 'Settings', () => this.host.openOptions(), audio, 'nav-btn nav-settings', 'gear');
    if (!touchUI() && canFullscreen() && !isStandalone()) {
      const full = key(row, '', () => { if (isFullscreen()) exitFullscreen(); else enterFullscreen(); }, audio, 'nav-btn nav-full', 'fs');
      const sync = (): void => { for (const a of ['title', 'aria-label'] as const) putAttr(full, a, isFullscreen() ? 'Leave Fullscreen' : 'Fullscreen (F11)'); };
      sync();
      document.addEventListener('fullscreenchange', () => { if (full.isConnected) sync(); });
    }
    // each language named in itself: the Chinese of "中文" is "English"
    const other = key(row, '中文', () => this.host.setLang(getLang() === 'zh' ? 'en' : 'zh'), audio, 'nav-btn nav-lang', 'globe');
    putAttr(other, 'title', 'Chinese / 中文');

    if (needsHomeScreen()) {
      const b = key(side, 'Fullscreen on iPhone…', () => showIphoneFullscreenHelp(), audio, 'ios-fs-link');
      b.classList.add('small');
    }
    const help = el('div', 'menu-help', side);
    const touch = touchUI();
    live(() => rich(help, touch
      ? '**Left thumb** moves, **drag** looks around. **Tap** places, uses or hits. **Hold** breaks blocks.'
      : '**WASD** moves, **Space** jumps, **E** opens the inventory. **Left click** breaks, **right click** places. **H** lists every key.'));

    const link = linked();
    this.go(h.notice ? 'mp' : this.lastTab && (this.lastTab !== 'worlds' || sorted.length) && this.lastTab !== 'create' ? this.lastTab
      : link.server || link.world ? 'mp' : sorted.length ? 'worlds' : 'create', false);

    // retire the index.html boot splash once the real title screen exists
    const boot = document.getElementById('boot');
    if (boot) { boot.style.opacity = '0'; boot.style.pointerEvents = 'none'; setTimeout(() => boot.remove(), 350); }
  }

  private go(id: TitleTab, scroll = true): void {
    this.lastTab = id;
    this.mp?.show(id === 'mp');
    for (const [k, { nav, card }] of this.tabs) {
      nav.classList.toggle('on', k === id);
      nav.setAttribute('aria-selected', String(k === id));
      card.classList.toggle('hidden', k !== id);
      if (card.parentElement) card.parentElement.dataset.tab = id;
    }
    // stacked layout (portrait): bring the panel into view
    if (scroll && window.innerHeight > window.innerWidth) this.tabs.get(id)!.card.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }

  private picture(box: HTMLElement, info: SaveSummary, wm: WorldMeta): void {
    if (wm.thumb) {
      // last view of the world, captured when it was saved
      const img = el('img', '', box);
      img.src = wm.thumb; img.alt = '';
    } else box.appendChild(seedPicture(this.host.atlas, info.seed, info.gameMode === 'creative'));
  }

  // --- worlds ------------------------------------------------------------------------

  private worlds(card: HTMLElement, sorted: SaveSummary[], metas: Record<string, WorldMeta>, h: MenuHandlers): void {
    const { audio, atlas } = this.host;
    const head = el('div', 'card-head', card);
    txt('h2', 'panel-title', head, 'Your Worlds');
    const files = el('div', 'head-keys', head);
    if (sorted.length) putAttr(key(files, 'Export All', () => h.onExportAll(), audio, 'small'), 'title', 'Save every world into one file, to keep or to move to another device');
    putAttr(key(files, 'Import…', () => this.host.pickWorld(h), audio, 'small'), 'title', 'Load worlds from a file exported here or on another device');
    const list = el('div', 'world-list', card);
    list.setAttribute('role', 'list');
    if (sorted.length === 0) {
      const empty = el('div', 'world-empty', list);
      const c = el('canvas', 'pix', empty);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(atlas.icon(B.GRASS), 0, 0);
      txt('div', '', empty, 'No worlds yet. Make your first one!');
      key(empty, 'New World', () => this.go('create'), audio, 'go');
    }
    sorted.forEach((info, idx) => {
      const row = el('div', 'world-row', list);
      row.style.setProperty('--i', String(Math.min(8, idx)));
      row.tabIndex = 0;
      row.setAttribute('role', 'listitem');
      const creative = info.gameMode === 'creative';
      const wm = metas[info.slot] ?? {};
      this.picture(el('div', 'wicon thumb', row), info, wm);
      const text = el('div', 'wtext', row);
      el('div', 'wname', text, info.slot);
      const meta = el('div', 'wmeta', text);
      txt('span', `wmode ${creative ? 'creative' : 'survival'}`, meta, creative ? 'Creative' : 'Survival');
      if (info.damaged) txt('span', 'wmode damaged', meta, 'Damaged');
      const bits = [wm.dim === 'nether' ? t('in the Hearth') : '', wm.day !== undefined ? t('day {n}', { n: wm.day }) : '', timeAgo(info.lastPlayed)].filter(Boolean);
      el('span', '', meta, bits.join(t(', ##between words')));
      const about = [t('Seed {seed}', { seed: info.seed }), wm.playSec ? playTime(wm.playSec) : ''].filter(Boolean);
      row.title = [info.slot, ...about].join('\n');
      el('div', 'wseed', text, about.join(t(', ##between words')));
      const btns = el('div', 'wbtns', row);
      const askDelete = (): void => this.host.confirm(
        m('Are you sure you want to delete "{world}"?', { world: info.slot }),
        () => { this.host.forgetMeta(info.slot); h.onDelete(info.slot); },
        { title: 'Delete World', yes: 'Delete', detail: 'It will be lost forever! (A long time!)' },
      );
      putAttr(key(btns, 'Export', () => h.onExport(info.slot), audio, 'small', 'export'), 'title', 'Export: download this world as a .json file you can import elsewhere');
      if (info.backup) {
        putAttr(key(btns, 'Restore', () => this.host.confirm(
          m('Go back to the earlier copy of "{world}"?', { world: info.slot }),
          () => h.onRestore(info.slot),
          { title: 'Restore World', yes: 'Restore', detail: info.damaged ? m('It was last played {ago}.', { ago: timeAgo(info.backup!) })
            : m('It was last played {ago}. The world as it is now becomes the earlier copy, so you can switch back.', { ago: timeAgo(info.backup!) }) },
        ), audio, 'small', 'undo'), 'title', 'Restore: go back to the earlier copy of this world');
      }
      putAttr(key(btns, 'Delete', askDelete, audio, 'small danger', 'trash'), 'title', 'Delete this world');
      key(btns, 'Play', () => play(), audio, 'small go play-btn');
      const play = (): void => { audio.ensure(); h.onPlay(info.slot, null); };
      // keyboard + double-click: Enter / double-click plays, Delete asks to delete
      row.addEventListener('dblclick', (e) => { if (!(e.target as HTMLElement).closest('button')) play(); });
      row.addEventListener('keydown', (e) => {
        if (e.target !== row) return;
        if (e.key === 'Enter') { e.preventDefault(); play(); }
        else if (e.key === 'Delete') { e.preventDefault(); askDelete(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); (row.nextElementSibling as HTMLElement | null)?.focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); (row.previousElementSibling as HTMLElement | null)?.focus(); }
      });
    });
  }

  // --- a new world ---------------------------------------------------------------------

  private create(card: HTMLElement, saves: SaveSummary[], h: MenuHandlers, live: (f: () => void) => void): void {
    const { audio, atlas } = this.host;
    let mode: GameMode = 'survival';
    txt('h2', 'panel-title', el('div', 'card-head', card), 'New World');
    const form = el('div', 'card-form', card);
    const used = new Set(saves.map((s) => s.slot));
    const freeName = (): string => { let n = 1; while (used.has(t('World {n}', { n }))) n++; return t('World {n}', { n }); };
    const field = (label: string, id: string, placeholder: string): HTMLInputElement => {
      const f = el('div', 'field', form);
      const l = txt('label', 'field-label', f, label);
      const inp = el('input', 'menu-input', f);
      inp.type = 'text'; inp.id = id; l.htmlFor = id;
      if (placeholder) putAttr(inp, 'placeholder', placeholder);
      inp.autocomplete = 'off';
      return inp;
    };
    const nameInput = field('World Name', 'new-world-name', '');
    live(() => { nameInput.placeholder = freeName(); });
    nameInput.maxLength = 32;
    const seedInput = field('Seed', 'new-world-seed', 'Leave blank for a random seed');
    const pick = el('div', 'mode-pick', form);
    pick.setAttribute('role', 'radiogroup');
    putAttr(pick, 'aria-label', 'Game Mode');
    const mk = (m: GameMode, label: string, desc: string, item: number): void => {
      const b = el('button', `mode-card${m === mode ? ' on' : ''}`, pick);
      b.type = 'button';
      const c = el('canvas', 'pix', b);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(atlas.icon(item), 0, 0);
      const t = el('span', 'mode-text', b);
      txt('span', 'mode-name', t, label);
      txt('span', 'mode-desc', t, desc);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(m === mode));
      b.onclick = () => {
        audio.ensure(); audio.ui('tab');
        mode = m;
        for (const x of pick.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }
      };
    };
    mk('survival', 'Survival', 'Gather, craft and make it through the nights.', I.IRON_PICK);
    mk('creative', 'Creative', 'Every block, free flight and nothing to fear.', B.GRASS);
    const createBtn = key(form, 'Create World', () => {
      let name = nameInput.value.trim() || freeName();
      if (used.has(name)) { let k = 2; while (used.has(`${name} (${k})`)) k++; name = `${name} (${k})`; }
      const raw = seedInput.value.trim();
      let seed: number;
      if (!raw) seed = (Math.random() * 0x7fffffff) | 0;
      else if (/^-?\d+$/.test(raw)) seed = parseInt(raw, 10) | 0;
      else { seed = 0; for (const ch of raw) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0; }
      audio.ui('created');
      h.onPlay(name, { seed, mode });
    }, audio, 'go create-btn');
    for (const inp of [nameInput, seedInput]) {
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createBtn.click(); } });
    }
  }
}
