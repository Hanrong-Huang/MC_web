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
import { el, key, toggle } from './dom';
import { askName, savedToken } from '../net/NetClient';
import type { NameState } from '../net/protocol';
import { passwordInput } from './PasswordBox';
import { icon } from './icons';
import { drawLogo } from './Logo';
import { GAME } from '../brand';
import { TitleBackdrop } from './TitleBackdrop';
import { touchUI, needsHomeScreen, showIphoneFullscreenHelp } from './TouchControls';

export type TitleTab = 'worlds' | 'create' | 'mp';

export interface TitleHost {
  atlas: Atlas;
  audio: AudioEngine;
  metas: () => Record<string, WorldMeta>;
  forgetMeta: (slot: string) => void;
  confirm: (message: string, yes: () => void, opts: { title: string; yes: string; detail: string }) => void;
  pickPack: (h: MenuHandlers) => void;
  pickWorld: (h: MenuHandlers) => void;
  openOptions: () => void;
  openControls: () => void;
}

const SPLASHES = [
  'Punch a tree!', 'Now with beds!', 'Also try the Nether!', 'Mind the burstpods!', 'Tame a wolf!',
  'Every pixel is code!', 'Diamonds!', 'Watch out for lava!', 'Sleep through the night!', 'Pets fight back!',
  'Built from scratch!', 'Craft away!', 'Never dig straight down!', 'Blocky and proud!', 'Mind the skeletons!',
  'Chunk by chunk!', 'Moo!', 'Villagers trade!', 'Hold to run!', 'Look behind you!',
];

/** "3 minutes ago"-style relative time for world cards. */
function timeAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  const fmt = (n: number, u: string): string => `${n} ${u}${n === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return fmt(Math.floor(s / 3600), 'hour');
  if (s < 86400 * 30) return fmt(Math.floor(s / 86400), 'day');
  return new Date(ms).toLocaleDateString();
}

function playTime(sec: number): string {
  if (sec < 60) return 'under a minute played';
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min played`;
  return `${(m / 60).toFixed(m < 600 ? 1 : 0)} h played`;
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

const OFFLINE = 'You are offline. Multiplayer needs a connection; your own worlds play without one.';

export class TitleScreen {
  private backdrop: TitleBackdrop;
  private tabs = new Map<TitleTab, { nav: HTMLElement; card: HTMLElement }>();
  private lastTab: TitleTab | null = null;
  private onMp: () => void = () => {};

  constructor(private root: HTMLElement, private host: TitleHost) {
    this.backdrop = new TitleBackdrop(host.atlas);
  }

  hide(): void { this.root.classList.add('hidden'); this.backdrop.unmount(); }

  show(saves: SaveSummary[], h: MenuHandlers): void {
    const { atlas, audio } = this.host;
    const root = this.root;
    root.classList.remove('hidden');
    root.innerHTML = '';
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
    el('div', 'menu-splash', logoWrap, SPLASHES[Math.floor(Math.random() * SPLASHES.length)]);

    const play = (slot: string): void => { audio.ensure(); h.onPlay(slot, null); };
    if (sorted.length) {
      const last = sorted[0], wm = metas[last.slot] ?? {};
      const c = el('button', 'continue-card', side);
      c.type = 'button';
      c.setAttribute('aria-label', `Continue ${last.slot}`);
      this.picture(el('span', 'cont-pic', c), last, wm);
      const t = el('span', 'cont-text', c);
      el('span', 'cont-label', t, 'Continue');
      el('span', 'cont-name', t, last.slot);
      el('span', 'cont-meta', t, `${wm.day !== undefined ? `Day ${wm.day}, ` : ''}${timeAgo(last.lastPlayed)}`);
      c.appendChild(icon('play', 0, 'cont-play'));
      c.addEventListener('mouseenter', () => audio.ui('hover'));
      c.onclick = () => { audio.ensure(); audio.play('click'); play(last.slot); };
    }

    const nav = el('div', 'menu-nav', side);
    nav.setAttribute('role', 'tablist');
    const main = el('div', 'menu-main', inner);
    h.onNotes(el('div', 'menu-notes', main));
    const add = (id: TitleTab, label: string, ico: string, cls: string, cardCls: string): HTMLElement => {
      const b = key(nav, label, () => this.go(id), audio, `nav-btn ${cls}`, ico);
      b.setAttribute('role', 'tab');
      const card = el('div', `mc-panel menu-card ${cardCls} hidden`, main);
      card.setAttribute('role', 'tabpanel');
      this.tabs.set(id, { nav: b, card });
      return card;
    };
    this.worlds(add('worlds', 'Worlds', 'worlds', 'nav-worlds', 'worlds-card'), sorted, metas, h);
    this.create(add('create', 'New World', 'plus', 'nav-create', 'create-card'), saves, h);
    this.multiplayer(add('mp', 'Multiplayer', 'players', 'nav-mp', 'mp-card'), h);
    key(nav, 'Settings', () => this.host.openOptions(), audio, 'nav-btn nav-settings', 'gear');

    if (needsHomeScreen()) {
      const b = key(side, 'Fullscreen on iPhone… / iPhone 全屏…', () => showIphoneFullscreenHelp(), audio, 'ios-fs-link');
      b.classList.add('small');
    }
    const help = el('div', 'menu-help', side);
    help.innerHTML = touchUI()
      ? '<b>Left thumb</b> moves, <b>drag</b> looks around. <b>Tap</b> places, uses or hits. <b>Hold</b> breaks blocks.'
      : '<b>WASD</b> moves, <b>Space</b> jumps, <b>E</b> opens the inventory. <b>Left click</b> breaks, <b>right click</b> places. <b>H</b> lists every key.';

    const link = new URLSearchParams(location.search).get('server');
    this.go(h.notice ? 'mp' : this.lastTab && (this.lastTab !== 'worlds' || sorted.length) && this.lastTab !== 'create' ? this.lastTab
      : link ? 'mp' : sorted.length ? 'worlds' : 'create', false);

    // retire the index.html boot splash once the real title screen exists
    const boot = document.getElementById('boot');
    if (boot) { boot.style.opacity = '0'; boot.style.pointerEvents = 'none'; setTimeout(() => boot.remove(), 350); }
  }

  private go(id: TitleTab, scroll = true): void {
    this.lastTab = id;
    if (id === 'mp') this.onMp();
    for (const [k, t] of this.tabs) {
      t.nav.classList.toggle('on', k === id);
      t.nav.setAttribute('aria-selected', String(k === id));
      t.card.classList.toggle('hidden', k !== id);
      if (t.card.parentElement) t.card.parentElement.dataset.tab = id;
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
    el('h2', 'panel-title', head, 'Your Worlds');
    const files = el('div', 'head-keys', head);
    if (sorted.length) key(files, 'Export All', () => h.onExportAll(), audio, 'small').title = 'Save every world into one file, to keep or to move to another device';
    const imp = key(files, 'Import…', () => this.host.pickWorld(h), audio, 'small');
    imp.title = 'Load worlds from a file exported here or on another device';
    const list = el('div', 'world-list', card);
    list.setAttribute('role', 'list');
    if (sorted.length === 0) {
      const empty = el('div', 'world-empty', list);
      const c = el('canvas', 'pix', empty);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(atlas.icon(B.GRASS), 0, 0);
      el('div', '', empty, 'No worlds yet. Make your first one!');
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
      el('span', `wmode ${creative ? 'creative' : 'survival'}`, meta, creative ? 'Creative' : 'Survival');
      if (info.damaged) el('span', 'wmode damaged', meta, 'Damaged');
      const bits = [wm.dim === 'nether' ? 'in the Nether' : '', wm.day !== undefined ? `day ${wm.day}` : '', timeAgo(info.lastPlayed)].filter(Boolean);
      el('span', '', meta, bits.join(', '));
      row.title = `${info.slot}\nSeed ${info.seed}${wm.playSec ? `\n${playTime(wm.playSec)}` : ''}`;
      el('div', 'wseed', text, `Seed ${info.seed}${wm.playSec ? `, ${playTime(wm.playSec)}` : ''}`);
      const btns = el('div', 'wbtns', row);
      const askDelete = (): void => this.host.confirm(
        `Are you sure you want to delete "${info.slot}"?`,
        () => { this.host.forgetMeta(info.slot); h.onDelete(info.slot); },
        { title: 'Delete World', yes: 'Delete', detail: 'It will be lost forever! (A long time!)' },
      );
      const exp = key(btns, 'Export', () => h.onExport(info.slot), audio, 'small', 'export');
      exp.title = 'Export: download this world as a .json file you can import elsewhere';
      if (info.backup) {
        const back = key(btns, 'Restore', () => this.host.confirm(
          `Go back to the earlier copy of "${info.slot}"?`,
          () => h.onRestore(info.slot),
          { title: 'Restore World', yes: 'Restore', detail: `It was last played ${timeAgo(info.backup!)}.${info.damaged ? '' : ' The world as it is now becomes the earlier copy, so you can switch back.'}` },
        ), audio, 'small', 'undo');
        back.title = 'Restore: go back to the earlier copy of this world';
      }
      key(btns, 'Delete', askDelete, audio, 'small danger', 'trash').title = 'Delete this world';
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

  private create(card: HTMLElement, saves: SaveSummary[], h: MenuHandlers): void {
    const { audio, atlas } = this.host;
    let mode: GameMode = 'survival';
    el('h2', 'panel-title', el('div', 'card-head', card), 'New World');
    const form = el('div', 'card-form', card);
    const used = new Set(saves.map((s) => s.slot));
    let next = 1; while (used.has(`World ${next}`)) next++;
    const field = (label: string, id: string, placeholder: string): HTMLInputElement => {
      const f = el('div', 'field', form);
      const l = el('label', 'field-label', f, label);
      const inp = el('input', 'menu-input', f);
      inp.type = 'text'; inp.id = id; inp.placeholder = placeholder; l.htmlFor = id;
      inp.autocomplete = 'off';
      return inp;
    };
    const nameInput = field('World Name', 'new-world-name', `World ${next}`);
    nameInput.maxLength = 32;
    const seedInput = field('Seed', 'new-world-seed', 'Leave blank for a random seed');
    const pick = el('div', 'mode-pick', form);
    pick.setAttribute('role', 'radiogroup');
    pick.setAttribute('aria-label', 'Game Mode');
    const mk = (m: GameMode, label: string, desc: string, item: number): void => {
      const b = el('button', `mode-card${m === mode ? ' on' : ''}`, pick);
      b.type = 'button';
      const c = el('canvas', 'pix', b);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(atlas.icon(item), 0, 0);
      const t = el('span', 'mode-text', b);
      el('span', 'mode-name', t, label);
      el('span', 'mode-desc', t, desc);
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
      let name = nameInput.value.trim() || `World ${next}`;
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

  // --- multiplayer -----------------------------------------------------------------------

  private multiplayer(card: HTMLElement, h: MenuHandlers): void {
    const { audio } = this.host;
    el('h2', 'panel-title', el('div', 'card-head', card), 'Multiplayer');
    const form = el('div', 'card-form', card);
    let prefs: { address?: string; name?: string; remember?: boolean } = {};
    try { prefs = JSON.parse(localStorage.getItem('voxelcraft-mp') ?? '{}'); } catch { /* none yet */ }
    const field = (label: string, cls = ''): { box: HTMLElement; label: HTMLLabelElement } => {
      const box = el('div', `field${cls}`, form);
      return { box, label: el('label', 'field-label', box, label) };
    };
    const f1 = field('Your Name');
    const playerInput = el('input', 'menu-input', f1.box);
    playerInput.type = 'text'; playerInput.maxLength = 16; playerInput.id = 'mp-name'; f1.label.htmlFor = playerInput.id;
    playerInput.placeholder = 'Pick a name'; playerInput.autocomplete = 'username'; playerInput.spellcheck = false;
    playerInput.value = prefs.name ?? '';
    const f3 = field('Password');
    const passInput = passwordInput(f3.box, 'mp-password', audio);
    f3.label.htmlFor = passInput.id;
    passInput.autocomplete = 'current-password';
    const f2 = field('Server Address');
    const addrInput = el('input', 'menu-input', f2.box);
    addrInput.type = 'text'; addrInput.id = 'mp-address'; f2.label.htmlFor = addrInput.id;
    addrInput.inputMode = 'url'; addrInput.autocapitalize = 'off'; addrInput.spellcheck = false;
    // a shared link (?server=wss://…) wins, then what this player used last,
    // then the server the site was built with (VITE_MP_SERVER on GitHub Pages)
    const linkServer = new URLSearchParams(location.search).get('server') ?? '';
    const builtIn = import.meta.env.VITE_MP_SERVER ?? '';
    addrInput.placeholder = builtIn ? 'Blank: the shared online world' : 'Blank: this page’s server';
    if (builtIn) addrInput.title = `Blank joins ${builtIn}`;
    addrInput.value = linkServer || prefs.address || '';
    let remember = prefs.remember !== false;
    const keep = el('div', 'mp-remember', form);
    toggle(keep, 'Stay signed in on this device', () => remember, (v) => { remember = v; }, audio);
    el('span', '', keep, 'Stay signed in on this device');
    const status = el('div', 'mp-status', form);
    status.setAttribute('role', 'status');
    const say = (msg: string, kind: '' | 'err' | 'good' = ''): void => {
      status.textContent = msg;
      status.classList.toggle('err', kind === 'err');
      status.classList.toggle('good', kind === 'good');
    };
    const server = (): string => addrInput.value.trim() || builtIn;
    const who = (): string => playerInput.value.trim();

    /** what the name needs, as far as the player has been told (null = we don't know) */
    let told: { for: string; need: NameState } | null = null;
    const key1 = (): string => `${server()}|${who().toLowerCase()}`;
    const show = (need: NameState, name: string, msg = ''): void => {
      told = { for: key1(), need };
      passInput.autocomplete = need === 'password' ? 'current-password' : 'new-password';
      joinBtn.textContent = need === 'new' ? 'Create Character and Join' : 'Join Server';
      if (need === 'bad') say(msg, 'err');
      else if (need === 'new') say('New name: this creates your character. Pick a password to keep it yours.', 'good');
      else if (need === 'claim') say(`${name} has no password yet. The one you type now will protect this character from now on.`, 'good');
      else say(`Welcome back, ${name}. Enter your password.`);
    };
    const hint = (): void => {
      told = null;
      joinBtn.textContent = 'Join Server';
      passInput.placeholder = '';
      if (who() && savedToken(server(), who())) {
        passInput.placeholder = 'Not needed here';
        say(`${who()} is signed in on this device. Just join.`, 'good');
        return;
      }
      say(builtIn ? 'The shared online world. Your things are kept under your name and password.'
        : 'Play together: run "npm run server", then everyone joins its address.');
    };
    // look the name up while it is typed, so one form is enough
    let timer: ReturnType<typeof setTimeout> | null = null;
    let asking: AbortController | null = null;
    const lookUp = (wait: number): void => {
      if (timer) clearTimeout(timer);
      asking?.abort();
      hint();
      if (!who() || savedToken(server(), who())) return;
      timer = setTimeout(() => {
        const at = key1(), ac = asking = new AbortController();
        setTimeout(() => ac.abort(), 5000);
        void askName(server(), who(), ac.signal).then((r) => { if (r && at === key1() && !joinBtn.disabled) show(r.need, r.name, r.msg); });
      }, wait);
    };
    playerInput.addEventListener('input', () => lookUp(600));
    addrInput.addEventListener('change', () => lookUp(0));

    const joinBtn = key(form, 'Join Server', () => {
      const address = server(), name = who(), password = passInput.value;
      if (!name) { say('Type a name first.', 'err'); playerInput.focus(); return; }
      if (told?.for === key1() && told.need !== 'bad' && !password) {
        say(told.need === 'password' ? `Enter the password for ${name}.` : 'Pick a password first (4 characters or more).', 'err');
        passInput.focus();
        return;
      }
      if (timer) clearTimeout(timer);
      try { localStorage.setItem('voxelcraft-mp', JSON.stringify({ address: addrInput.value.trim(), name, remember })); } catch { /* storage blocked */ }
      joinBtn.disabled = true;
      const mayCreate = told?.for === key1() && (told.need === 'new' || told.need === 'claim');
      h.onJoin(address, name, { ...(password ? { password } : {}), remember, mayCreate }, (msg, error, need) => {
        if (need && need !== 'bad') {
          // (a wrong password says so; a name nobody has yet asks once more)
          const first = told?.for !== key1() || told.need !== need;
          show(need, name);
          if (need === 'password' || !first) say(msg, 'err');
          passInput.focus();
          if (need === 'password') passInput.select();
        } else say(error && !navigator.onLine ? OFFLINE : msg, error ? 'err' : '');
        if (error) joinBtn.disabled = false;
      });
    }, audio, 'go join-btn');
    for (const inp of [addrInput, playerInput, passInput]) {
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (inp === playerInput && !passInput.value && !savedToken(server(), who())) passInput.focus(); else joinBtn.click();
      });
    }
    hint();
    this.watchNetwork(status, hint);
    if (h.notice) say(h.notice, 'err');
    // (only once this card is in front: it asks the server)
    let looked = !!h.notice;
    this.onMp = () => { if (!looked) { looked = true; lookUp(200); } };
  }

  /** Say so on the card while the device has no network. */
  private watchNetwork(status: HTMLElement, intro: () => void): void {
    this.unwatch?.();
    const sync = (): void => {
      const off = !navigator.onLine;
      if (off) { status.textContent = OFFLINE; status.classList.remove('good'); status.classList.add('err'); } else if (status.textContent === OFFLINE) intro();
    };
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    this.unwatch = () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
    sync();
  }
  private unwatch: (() => void) | null = null;
}
