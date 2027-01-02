// The page's entry: the title screen, opening and closing worlds, and
// everything that keeps them safe (storage, backups, exports, one tab per
// world) and the game up to date (offline/). The game itself (main.ts, with
// the 3D engine) is a second download that arrives behind the title screen.

import './style.css';
import './ui/skin.css';
import './ui/multiplayer.css';
import { GAME, GAME_FILE } from './brand';
import { locale, m, msg, preferred, setLang, t, tn } from './i18n';
import type { Msg } from './i18n';
import { Atlas } from './engine/Textures';
import { AudioEngine } from './engine/Audio';
import type { GameMode } from './engine/Player';
import { SaveDB, SaveError, SAVE_VERSION, WorldsFile, exportWorld, importWorlds } from './engine/Persistence';
import type { SaveState, SaveSummary, SlotData, StorageTrouble } from './engine/Persistence';
import { checkSave, DamagedSave } from './engine/SaveCheck';
import { askToKeep, noteExport, remindLater, reminderDue } from './engine/SaveSafety';
import { WorldLock } from './engine/WorldLock';
import { NetClient } from './net/NetClient';
import type { JoinTo } from './net/NetClient';
import { GEN_VERSION } from './engine/genVersion';
import { offline } from './offline/offline';
import { HUD, readWorldMeta, recordWorldMeta, hasUiSettings } from './ui/HUD';
import { Veil } from './ui/Veil';
import { AutoQuality } from './engine/AutoQuality';
import type { WorldMeta } from './ui/HUD';
import { showProblem, webglProblem } from './ui/Problem';
import type { ProblemAction } from './ui/Problem';
import { setSavesApi } from './ui/SavesPanel';
import { TitleNotes } from './ui/TitleNotes';
import type { TitleNote } from './ui/TitleNotes';
import { initInputMode, touchUI, enterFullscreen, exitFullscreen, isFullscreen, canFullscreen } from './ui/TouchControls';
import { askBeforeLeaving, leaveFreely } from './engine/KeyLock';
import { deliver, fileName } from './ui/download';
import type { Game } from './main';
import type { Bench } from './Bench';

/** What to tell the player about failed storage. */
const TROUBLE: Record<StorageTrouble, Msg> = {
  full: m('This device, or the space the browser gives the game, is full. Free some space or delete a world you no longer need.'),
  blocked: m('The browser does not let this page store anything. That happens in private windows and when site data is blocked.'),
  othertab: m('An older tab of the game is in the way. Close the other tabs of the game and try again.'),
  other: m('The browser reported a problem with its storage. Trying again or restarting the browser usually helps.'),
};

type Fresh = { seed: number; mode: GameMode } | null;

export class App {
  root: HTMLElement;
  atlas = new Atlas();
  audio = new AudioEngine();
  db = new SaveDB();
  hud: HUD;
  /** the curtain for every change of place */
  veil: Veil;
  /** picture settings that suit the device, until the player picks their own */
  quality: AutoQuality;
  private game: Game | null = null;
  /** the open world's hold on its save, and the save it was opened from */
  private lock: WorldLock | null = null;
  private opened: { slot: string; save: SaveState } | null = null;
  /** a world is being opened: a second click waits */
  private opening = false;
  private engine: Promise<typeof import('./main')> | null = null;
  private notes: TitleNotes;
  /** the Speed Test, while its scene is open */
  private testing: Bench | null = null;
  private saves: SaveSummary[] = [];
  private storage: StorageTrouble | null = null;
  private savesDone = 0;

  constructor() {
    this.root = document.getElementById('app')!;
    initInputMode(); // phones start in the touch layout (the title screen reads it)
    const firstRun = !hasUiSettings();
    this.hud = new HUD(this.root, this.atlas, this.audio);
    this.veil = new Veil(this.root);
    this.quality = new AutoQuality(this.hud.settings, {
      get: () => { try { return localStorage.getItem('voxelcraft.quality'); } catch { return null; } },
      set: (v) => { try { localStorage.setItem('voxelcraft.quality', v); } catch { /* not kept */ } this.hud.saveSettings(); },
    }, firstRun && !navigator.webdriver);
    this.notes = new TitleNotes(this.audio);
    // resume audio on the first user gesture (mobile needs a touch to unlock the
    // AudioContext; the menu buttons help, but this guarantees it everywhere)
    // A touch *press* grants no user activation (the lift does), so Safari
    // only lets the audio start from touchend / pointerup / click.
    const unlock = (): void => { this.audio.ensure(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('pointerup', unlock, { capture: true });
    window.addEventListener('click', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('touchend', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      // phones close hidden tabs without a word: the world is written first
      if (document.hidden) this.game?.saveOnHide();
      // resume audio when returning to the tab (mobile suspends it in the background)
      else this.audio.ensure();
    });
    window.addEventListener('pagehide', () => this.game?.saveOnHide());
    // F11: the game's own fullscreen, which can have Ctrl+W and Esc for itself
    // (the browser's own can't)
    let refused = false;
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'F11' || e.repeat || touchUI() || !canFullscreen() || refused) return;
      e.preventDefault();
      if (isFullscreen()) { exitFullscreen(); return; }
      enterFullscreen();
      // (a browser that won't take a key press for it: the next F11 is its own)
      setTimeout(() => { refused = !isFullscreen(); }, 1500);
    });
    Object.assign(window, { __audio: this.audio, __setLang: setLang }); // dev: harnesses for the title music and the languages

    setSavesApi({ exportAll: () => this.exportAll(), importFile: (f) => void this.importFile(f), toast: (x) => this.hud.toast(x) });
    offline.idle = () => !this.game && !this.opening;
    offline.onChange(() => this.syncNotes());
    void this.showMenu().then(() => {
      // the first screen is up: now fetch what the first world will need, then
      // store it all for playing without a network
      const fetchRest = (): void => void setTimeout(() => {
        void this.loadEngine().catch(() => { /* asked again on Play */ }).then(() => offline.start());
      }, 200);
      // …/?bench goes straight to the Speed Test (and nothing is fetched beside it)
      // …/#try=combos: a world to try the paired abilities in; #try=beasts: the night's ten, one after the other; #try=web, #try=tide: animals to watch; #try=wood, #try=cliff, #try=ear: parts of the Nether, ill (builds made for that)
      const what = import.meta.env.VITE_TRY ? /try=(combos|beasts|web|tide|wood|cliff|ear|bed|seed|hearth|home)/.exec(location.hash)?.[1] : undefined;
      if (what) { void this.tryOut(what); return; }
      const asked = new URLSearchParams(location.search).get('bench');
      if (asked === null) { fetchRest(); return; }
      this.afterTest = fetchRest;
      void this.speedTest(null, Number(asked) || 1);
    });
  }

  // --- the menu -------------------------------------------------------------------

  /** `notice` = why a multiplayer game ended, shown on the Multiplayer card. */
  async showMenu(notice: string | Msg = ''): Promise<void> {
    const played = !!this.game && !this.testing;
    this.game = null;
    this.closeWorld();
    this.audio.setMenuMusic(true);
    setSavesApi({ exportAll: () => this.exportAll(), importFile: (f) => void this.importFile(f), toast: (x) => this.hud.toast(x) });
    this.storage = null;
    try {
      this.saves = await this.db.list();
    } catch (err) {
      console.error('IndexedDB unavailable', err);
      this.saves = [];
      this.storage = err instanceof SaveError ? err.kind : 'other';
    }
    this.hud.showMenu(this.saves, {
      onPlay: (slot, fresh) => void this.startGame(slot, fresh),
      onDelete: (slot) => void this.whileFree(slot, () => this.db.delete(slot), (why) => m('Could not delete "{world}". {why}', { world: slot, why })),
      onRestore: (slot) => void this.restoreWorld(slot),
      onPack: (files) => {
        void this.atlas.loadResourcePack(files).then(async (n) => {
          if (n > 0) { this.hud.toast(m('Texture pack applied ({n} textures)', { n })); return; }
          // a world file slipped into the texture-pack picker? import it instead
          // of the unhelpful "no textures" dead-end (a common mix-up).
          const worldFile = files.find((f) => /\.(vcworld|json)$/i.test(f.name));
          if (worldFile) {
            try { importWorlds(await worldFile.text()); await this.importFile(worldFile); return; }
            catch { /* not actually a world file */ }
          }
          this.hud.toast('No textures found. To load a saved world, use Import in the Worlds list.');
        });
      },
      onExport: (slot) => void this.exportOne(slot),
      onExportAll: () => void this.exportAll(),
      onImport: (file) => void this.importFile(file),
      onNotes: (box) => this.notes.mount(box),
      onSpeedTest: () => void this.speedTest(),
      onJoin: (to, password) => this.joinWorld(to, password),
      notice,
    });
    this.syncNotes();
    void this.veil.lift(0.35);
    this.hud.leaveLoading();
    if (played) {
      offline.check();
      void this.keepWorlds(true);
    }
  }

  private metas(): Record<string, WorldMeta> {
    return Object.fromEntries(this.saves.map((s) => [s.slot, readWorldMeta(s.slot)]));
  }

  private syncNotes(): void {
    if (this.game) return;
    const out: TitleNote[] = [];
    if (this.storage) {
      out.push({
        id: 'storage', icon: 'save', tone: 'warn', title: 'Worlds cannot be saved here', text: TROUBLE[this.storage],
        actions: [{ label: 'Try Again', run: () => void this.showMenu() }],
      });
    }
    if (offline.updateReady) {
      out.push({ id: 'update', icon: 'plus', title: 'Update ready', text: m('A new version of {game} has been loaded.', { game: GAME }), actions: [{ label: 'Restart', run: () => offline.restart() }] });
    }
    const hours = reminderDue(this.saves.map((s) => s.slot), this.metas());
    if (hours) {
      const later = (): void => { remindLater(); this.syncNotes(); };
      out.push({
        id: 'export', icon: 'export', title: 'Keep a copy of your worlds?', text: m('You have played {n} hours since the last export.', { n: hours }),
        actions: [{ label: 'Export All', run: () => void this.exportAll() }], close: later,
      });
    }
    this.notes.set(out);
  }

  /** Ask the browser once not to clear the worlds, when there is something worth keeping. */
  private async keepWorlds(atMenu: boolean): Promise<void> {
    if (!this.saves.length && atMenu) return;
    try {
      if (/firefox/i.test(navigator.userAgent)) { // it asks the player: once is enough
        if (!atMenu || localStorage.getItem('voxelcraft-keep-asked')) return;
        localStorage.setItem('voxelcraft-keep-asked', '1');
      }
    } catch { return; }
    await askToKeep(atMenu);
  }

  // --- opening worlds ------------------------------------------------------------------

  private loadEngine(): Promise<typeof import('./main')> {
    return (this.engine ??= import('./main').catch((err) => { this.engine = null; throw err; }));
  }

  private async startGame(slot: string, fresh: Fresh, takeOver = false): Promise<void> {
    if (this.opening || this.game) return;
    this.opening = true;
    try {
      let lock = takeOver ? await WorldLock.takeOver(slot) : await WorldLock.take(slot);
      // another tab is just starting a new world under this name: this one gets the next
      for (let n = 1; !lock && fresh && !takeOver && n < 20; n++) {
        const next = /\d+$/.test(slot) ? slot.replace(/\d+$/, (d) => String(+d + n)) : `${slot} (${n + 1})`;
        if (this.saves.some((s) => s.slot === next)) continue;
        lock = await WorldLock.take(next);
        if (lock) slot = next;
      }
      if (!lock) { this.offerTakeOver(slot, fresh); return; }
      this.lock = lock;
      let save: SaveState | null = null;
      if (!fresh) {
        try {
          const raw = await this.db.load(slot);
          if (!raw) throw new DamagedSave('gone');
          save = checkSave(raw);
        } catch (err) {
          this.closeWorld();
          await this.wontOpen(slot, err);
          return;
        }
      }
      const main = await this.engineOrSay();
      if (!main) { this.closeWorld(); return; }
      if (!lock.mine) { this.closeWorld(); this.offerTakeOver(slot, fresh); return; } // taken while we were loading
      this.opened = save ? { slot, save } : null;
      lock.onAsked = () => void this.game?.handOver(false);
      lock.onLost = () => void this.game?.handOver(true);
      await this.hud.showLoading(save ? m('Opening the world') : m('Generating world'));
      this.openWorld(() => new main.Game(this, slot, save, fresh), () => {});
    } finally { this.opening = false; }
  }

  /** The game's own code, or a message when it can't be fetched. */
  private async engineOrSay(): Promise<typeof import('./main') | null> {
    const slow = setTimeout(() => this.hud.toast('Loading the game…'), 400);
    try { return await this.loadEngine(); } catch (err) {
      console.error('The game code did not load', err);
      const clear = showProblem(this.root, 'The game did not load',
        navigator.onLine ? 'Part of the game could not be fetched. Reloading the page usually fixes it.' : 'You are offline, and this device has not stored the whole game yet. Connect once and it will play offline after that.', [
          { label: 'Reload', primary: true, run: () => location.reload() },
          { label: 'Back to Menu', run: () => clear() },
        ]);
      return null;
    } finally { clearTimeout(slow); }
  }

  /** What runs once the Speed Test that the address asked for is over. */
  private afterTest: (() => void) | null = null;

  /** The Speed Test, in a world that exists only for it. `from`: the world to
   *  open again afterwards (its Game has saved and closed itself). */
  async speedTest(from: string | null = null, pace = 1): Promise<void> {
    if (this.opening) return;
    if (from) { this.game = null; this.closeWorld(); }
    if (this.game) return;
    this.opening = true;
    try {
      const main = await this.engineOrSay();
      const kit = main && await import('./Bench').catch((err) => { console.error('The Speed Test did not load', err); return null; });
      if (!main || !kit) {
        if (from) await this.showMenu();
        if (main) this.hud.toast('The game did not load.');
        return;
      }
      await this.veil.cover(0.16);
      this.openWorld(() => {
        const b = this.testing = new kit.Bench(this.root, this.audio, this.hud.settings, offline.build, () => void this.endTest(from), pace);
        return new main.Game(this, b.slot, null, { seed: kit.SCENE.seed, mode: 'creative' }, null, b);
      }, () => {});
    } finally { this.opening = false; }
  }

  private async tryOut(what: string): Promise<void> {
    if (!import.meta.env.VITE_TRY) return;
    if (this.opening || this.game) return;
    this.opening = true;
    try {
      const main = await this.engineOrSay();
      if (!main) return;
      await this.hud.showLoading(m('Generating world'));
      this.openWorld(() => new main.Game(this, `try:${what}`, null, { seed: 83, mode: 'survival' }), () => {});
    } finally { this.opening = false; }
  }

  private async endTest(back: string | null): Promise<void> {
    if (!this.testing) return;
    await this.veil.cover(0.12);
    this.game?.dispose();
    await this.showMenu();
    // (a reload shouldn't start it again)
    if (location.search.includes('bench')) history.replaceState(null, '', location.pathname + location.hash);
    this.afterTest?.();
    this.afterTest = null;
    if (back) void this.startGame(back, null);
  }

  /** Let go of the world that was open. */
  private closeWorld(): void {
    leaveFreely();
    this.testing?.end();
    this.testing = null;
    this.lock?.release();
    this.lock = null;
    this.opened = null;
    this.db.release();
  }

  private offerTakeOver(slot: string, fresh: Fresh): void {
    const clear = showProblem(this.root, 'Open in another tab',
      m('"{world}" is being played in another tab or window. Playing it twice would mix up its saves. You can move it here: the other tab saves and closes it.', { world: slot }), [
        { label: 'Play Here', primary: true, run: () => { clear(); this.hud.toast('Waiting for the other tab to save…'); void this.startGame(slot, fresh, true); } },
        { label: 'Cancel', run: () => clear() },
      ]);
  }

  /** (Game) another tab has the world now. */
  takenElsewhere(slot: string): void {
    const clear = showProblem(this.root, 'Moved to another tab', m('"{world}" is now open in another tab, so it was closed here.', { world: slot }), [
      { label: 'OK', primary: true, run: () => clear() },
    ]);
  }

  /** (Game) the spawn area is up: this save opens fine, so it becomes the backup. */
  worldReady(game: Game): void {
    const o = this.opened;
    this.opened = null;
    if ((this.game && game !== this.game) || !o) return;
    this.db.keepBackup(o.slot, o.save).catch((err) => console.warn('No backup copy', err));
  }

  /** (Game) the world broke while it was being built. */
  worldFailed(game: Game, err: unknown): void {
    if (game !== this.game) return;
    const slot = this.opened?.slot;
    try { game.dispose(); } catch (e) { console.error(e); }
    this.game = null;
    this.closeWorld();
    if (slot) void this.wontOpen(slot, err);
    else { console.error(err); void this.showMenu(); this.hud.toast('The world could not be built. Please try again.'); }
  }

  /** A world that can't be read or opened: say so and offer the earlier copy. */
  private async wontOpen(slot: string, err: unknown): Promise<void> {
    console.error(`"${slot}" did not open`, err);
    if (err instanceof SaveError) {
      // the storage, not the world
      const clear = showProblem(this.root, 'The world could not be read', TROUBLE[err.kind], [
        { label: 'Try Again', primary: true, run: () => { clear(); void this.startGame(slot, null); } },
        { label: 'Back to Menu', run: () => { clear(); void this.showMenu(); } },
      ]);
      return;
    }
    await this.db.markDamaged(slot).catch(() => { /* only a label */ });
    await this.showMenu();
    const copy = this.saves.find((s) => s.slot === slot)?.backup;
    const actions: ProblemAction[] = [{ label: 'Back to Menu', run: () => clear(), primary: !copy }];
    if (copy) actions.unshift({ label: 'Restore Earlier Copy', primary: true, run: () => { clear(); void this.restoreWorld(slot, true); } });
    const clear = showProblem(this.root, 'This world is damaged',
      copy ? m('The save of "{world}" is incomplete and cannot be opened. There is an earlier copy, last played on {date}. Your other worlds are not affected.',
        { world: slot, date: new Date(copy).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }) })
        : m('The save of "{world}" is incomplete and cannot be opened. There is no earlier copy on this device. If you exported it before, you can import that file. Your other worlds are not affected.', { world: slot }), actions);
  }

  private async restoreWorld(slot: string, play = false): Promise<void> {
    const ok = await this.whileFree(slot, async () => {
      if (!(await this.db.restore(slot))) throw new Error('no copy');
      this.hud.toast(m('"{world}" is back to its earlier copy', { world: slot }));
    }, (why) => m('Could not restore "{world}". {why}', { world: slot, why }));
    if (ok && play) void this.startGame(slot, null);
  }

  /** Change a stored world, unless a tab is playing it, then list again. */
  private async whileFree(slot: string, change: () => Promise<unknown>, failed: (why: Msg) => Msg): Promise<boolean> {
    const lock = await WorldLock.take(slot);
    if (!lock) { this.hud.toast(m('"{world}" is open in another tab. Close it there first.', { world: slot })); return false; }
    let ok = true;
    try { await change(); } catch (err) {
      ok = false;
      console.error(`"${slot}" could not be changed`, err);
      this.hud.toast(failed(this.trouble(err)));
    } finally { lock.release(); }
    await this.showMenu();
    return ok;
  }

  /** Multiplayer: join a world, then start a game in it. Rejects with what went wrong. */
  private async joinWorld(to: JoinTo, password?: string): Promise<void> {
    if (this.opening || this.game) return;
    this.opening = true;
    try {
      if (!(await this.engineOrSay())) throw new Error(t('The game did not load.'));
      const net = await NetClient.connect(to, password ? { password } : {});
      if (net.welcome.genV > GEN_VERSION) {
        net.close();
        throw new Error(t('This world was made with a newer version of the game. Reload the page to update.'));
      }
      await this.enterServer(net);
    } finally { this.opening = false; }
  }

  /** Start the game in the world a signed-in connection leads to (with the
   *  player's saved state from the server, if they have played there before). */
  async enterServer(net: NetClient): Promise<void> {
    const main = await this.loadEngine();
    const w = net.welcome;
    const you = w.you;
    const save: SaveState | null = you ? {
      version: SAVE_VERSION, seed: w.seed, gameMode: you.gameMode,
      player: you.player as SaveState['player'], inventory: you.inventory as SaveState['inventory'],
      dimension: you.dimension, world: {}, blockEntities: {},
      environment: { dayTime: w.dayTime },
      ...(Array.isArray(you.pendingItems) ? { pendingItems: you.pendingItems as SlotData[] } : {}),
      ...(you.spawn ? { spawn: you.spawn } : {}),
      ...(Array.isArray(you.advancements) ? { advancements: you.advancements as string[] } : {}),
      ...(Array.isArray(you.pets) ? { pets: you.pets as SaveState['pets'] } : {}),
      ...(you.rifts ? { rifts: you.rifts as SaveState['rifts'] } : {}),
      ...(you.echo ? { echo: you.echo as SaveState['echo'] } : {}),
      lastPlayed: Date.now(),
    } : null;
    void this.hud.showLoading(save ? m('Opening the world') : m('Generating world'));
    this.openWorld(() => new main.Game(this, `mp:${w.wid}`, save, save ? null : { seed: w.seed, mode: w.mode }, net), () => net.close());
  }

  /** Swap the menu for a world, or explain why the 3D view can't start and
   *  come back to the menu (instead of leaving a black screen). */
  private openWorld(make: () => Game, abort: () => void): void {
    let why: string | null = webglProblem();
    const before = new Set(this.root.children);
    const slot = this.opened?.slot;
    let broke: unknown = null;
    if (!why) {
      this.hud.hideMenu();
      this.audio.setMenuMusic(false);
      setSavesApi({ exportAll: () => this.exportAll(), importFile: null, toast: (x) => this.hud.toast(x) });
      try {
        this.game = make();
        // (phones close pages without asking anyway: they save when hidden)
        if (!touchUI() && !this.testing) askBeforeLeaving(() => this.game?.saveOnHide(true));
        void this.veil.lift(0.3);
        return;
      } catch (err) {
        console.error('Could not start the world', err);
        broke = err;
        why = 'Something went wrong while starting the 3D view. Your worlds are safe. Reloading the page usually fixes it.';
      }
    }
    void this.veil.lift(0.2);
    // take down whatever the half-built world had put on the page
    for (const c of [...this.root.children]) if (!before.has(c)) c.remove();
    abort();
    this.closeWorld();
    this.hud.hideGameUI();
    this.hud.hideLoading();
    const back = broke ? this.saves.find((s) => s.slot === slot)?.backup : undefined;
    const clear = showProblem(this.root, 'The world can’t start', why, [
      { label: 'Back to Menu', primary: true, run: () => { clear(); void this.showMenu(); } },
      { label: 'Reload', run: () => location.reload() },
      // only this world fails? then its save is the likely cause
      ...(slot && back ? [{ label: 'Try the Earlier Copy', run: () => { clear(); void this.restoreWorld(slot, true); } }] : []),
    ]);
  }

  // --- saving ----------------------------------------------------------------------------

  /** Why storage failed, as a sentence. */
  whyNot(err: unknown): string { return msg(this.trouble(err)); }
  private trouble(err: unknown): Msg { return TROUBLE[err instanceof SaveError ? err.kind : 'other']; }

  /** (Game) a save went through. */
  saved(r: { backupLost: boolean }): void {
    if (++this.savesDone === 3) void this.keepWorlds(false); // a few minutes in: worth keeping
    if (r.backupLost) this.hud.toast('Storage is nearly full: the earlier copy of this world had to go. The world itself is saved.');
  }

  /** (Game) Save and Quit could not write the world: never lose it silently. */
  saveFailed(game: Game, err: unknown, retry: () => void): void {
    this.hud.hideLoading();
    const clear = showProblem(this.root, 'The world was not saved', m('{why} Export it to keep what you have done.', { why: this.trouble(err) }), [
      { label: 'Try Again', primary: true, run: () => { clear(); retry(); } },
      { label: 'Export World', run: () => { const { slot, state } = game.snapshot(); void this.give([slot], exportWorld(slot, state, { ...readWorldMeta(slot) }), slot); } },
      { label: 'Keep Playing', run: () => clear() },
      { label: 'Quit Without Saving', run: () => { clear(); game.quit(); } },
    ]);
  }

  // --- files ---------------------------------------------------------------------------------

  /** Hand over an export and remember that these worlds have a copy. */
  private async give(slots: string[], blob: Blob, name: string): Promise<boolean> {
    const how = await deliver(blob, `${fileName(name)}.${GAME_FILE}.json`, GAME);
    if (how === 'cancelled') return false;
    noteExport(slots, Object.fromEntries(slots.map((s) => [s, readWorldMeta(s)])));
    this.syncNotes();
    return true;
  }

  private async exportOne(slot: string): Promise<void> {
    try {
      const state = await this.db.load(slot);
      if (!state) { this.hud.toast('World not found'); return; }
      if (await this.give([slot], exportWorld(slot, state, { ...readWorldMeta(slot) }), slot)) this.hud.toast(m('Exported "{world}"', { world: slot }));
    } catch (err) {
      console.error('export failed', err);
      this.hud.toast(m('Export failed. {why}', { why: this.trouble(err) }));
    }
  }

  private async exportAll(): Promise<void> {
    try {
      if (this.game) await this.game.saveGame(); // with what was done just now
      const file = new WorldsFile(), done: string[] = [];
      let bad = 0;
      for (const { slot } of await this.db.list()) {
        try {
          const state = await this.db.load(slot);
          if (!state) throw new Error('empty');
          file.add({ slot, state, meta: { ...readWorldMeta(slot) } });
          done.push(slot);
        } catch (err) { bad++; console.error(`"${slot}" was left out`, err); }
      }
      if (!done.length) { this.hud.toast('There are no worlds to export yet'); return; }
      const d = new Date(), two = (n: number): string => String(n).padStart(2, '0');
      if (!(await this.give(done, file.blob(), t('All worlds {date}', { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` })))) return;
      const said = tn(done.length, 'Exported {n} world', 'Exported {n} worlds');
      this.hud.toast(bad ? tn(bad, '{said}. {n} could not be read and was left out', '{said}. {n} could not be read and were left out', { said }) : said);
    } catch (err) {
      console.error('export failed', err);
      this.hud.toast(m('Export failed. {why}', { why: this.trouble(err) }));
    }
  }

  /** Add the worlds in a file (from here or another device) as new worlds. */
  private async importFile(file: File): Promise<void> {
    let found;
    try { found = importWorlds(await file.text()); } catch (err) {
      console.error('import failed', err);
      this.hud.toast('That is not a world file, or it is incomplete');
      return;
    }
    const names: string[] = [];
    let bad = 0;
    try {
      const existing = new Set((await this.db.list()).map((s) => s.slot));
      for (const w of found) {
        let state: SaveState;
        try { state = checkSave(w.state); } catch { bad++; continue; }
        // avoid clobbering an existing world of the same name
        let name = w.slot;
        if (existing.has(name)) { let k = 2; while (existing.has(`${name} (${k})`)) k++; name = `${name} (${k})`; }
        if (found.length === 1) state.lastPlayed = Date.now(); // on top of the list; a whole set keeps its order
        await this.db.save(name, state);
        existing.add(name);
        names.push(name);
        const wm = w.meta as WorldMeta | undefined;
        if (wm) {
          recordWorldMeta(name, {
            ...(typeof wm.playSec === 'number' && wm.playSec >= 0 ? { playSec: wm.playSec } : {}), ...(typeof wm.day === 'number' ? { day: wm.day } : {}),
            ...(typeof wm.dim === 'string' ? { dim: wm.dim } : {}), ...(typeof wm.thumb === 'string' && /^data:image\/(jpeg|png);base64,/.test(wm.thumb) ? { thumb: wm.thumb } : {}),
          });
          noteExport([name], { [name]: readWorldMeta(name) }); // the file is its copy
        }
      }
      const said = names.length === 1 ? t('Imported "{world}"', { world: names[0] }) : t('Imported {n} worlds', { n: names.length });
      this.hud.toast(!names.length ? 'No world in that file could be read' : bad ? m('{said}. {n} could not be read', { said, n: bad }) : said);
    } catch (err) {
      console.error('import failed', err);
      this.hud.toast(m('Import stopped after {done} of {n}. {why}', { done: names.length, n: found.length, why: this.trouble(err) }));
    }
    this.db.release();
    await this.showMenu();
  }
}

// a complete newer version may be waiting from the last visit: switch first
if (!(await offline.adopt())) {
  await setLang(preferred(), false).catch((err) => console.error('The language did not load', err)); // (stays English)
  new App();
}
