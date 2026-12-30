// The page's entry: the title screen, opening and closing worlds, and
// everything that keeps them safe (storage, backups, exports, one tab per
// world) and the game up to date (offline/). The game itself (main.ts, with
// the 3D engine) is a second download that arrives behind the title screen.

import './style.css';
import './ui/multiplayer.css';
import { GAME, GAME_FILE } from './brand';
import { Atlas } from './engine/Textures';
import { AudioEngine } from './engine/Audio';
import type { GameMode } from './engine/Player';
import { SaveDB, SaveError, SAVE_VERSION, WorldsFile, exportWorld, importWorlds } from './engine/Persistence';
import type { SaveState, SaveSummary, SlotData, StorageTrouble } from './engine/Persistence';
import { checkSave, DamagedSave } from './engine/SaveCheck';
import { askToKeep, noteExport, remindLater, reminderDue } from './engine/SaveSafety';
import { WorldLock } from './engine/WorldLock';
import { NetClient, NeedsPassword } from './net/NetClient';
import type { JoinOptions } from './net/NetClient';
import type { NameState } from './net/protocol';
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
import { initInputMode } from './ui/TouchControls';
import { deliver, fileName } from './ui/download';
import type { Game } from './main';

/** What to tell the player about failed storage. */
const TROUBLE: Record<StorageTrouble, string> = {
  full: 'This device, or the space the browser gives the game, is full. Free some space or delete a world you no longer need.',
  blocked: 'The browser does not let this page store anything. That happens in private windows and when site data is blocked.',
  othertab: 'An older tab of the game is in the way. Close the other tabs of the game and try again.',
  other: 'The browser reported a problem with its storage. Trying again or restarting the browser usually helps.',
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
    (window as unknown as { __audio: AudioEngine }).__audio = this.audio; // dev: title-screen music harnesses

    setSavesApi({ exportAll: () => this.exportAll(), importFile: (f) => void this.importFile(f), toast: (m) => this.hud.toast(m) });
    offline.idle = () => !this.game && !this.opening;
    offline.onChange(() => this.syncNotes());
    void this.showMenu().then(() => {
      // the first screen is up: now fetch what the first world will need, then
      // store it all for playing without a network
      setTimeout(() => {
        void this.loadEngine().catch(() => { /* asked again on Play */ }).then(() => offline.start());
      }, 200);
    });
  }

  // --- the menu -------------------------------------------------------------------

  /** `notice` = why a multiplayer game ended, shown on the Multiplayer card. */
  async showMenu(notice = ''): Promise<void> {
    const played = !!this.game;
    this.game = null;
    this.closeWorld();
    this.audio.setMenuMusic(true);
    setSavesApi({ exportAll: () => this.exportAll(), importFile: (f) => void this.importFile(f), toast: (m) => this.hud.toast(m) });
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
      onDelete: (slot) => void this.whileFree(slot, () => this.db.delete(slot), 'delete'),
      onRestore: (slot) => void this.restoreWorld(slot),
      onPack: (files) => {
        void this.atlas.loadResourcePack(files).then(async (n) => {
          if (n > 0) { this.hud.toast(`Resource pack applied (${n} textures)`); return; }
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
      onJoin: (address, name, opts, status) => this.joinServer(address, name, opts, status),
      notice,
    });
    this.syncNotes();
    void this.veil.lift(0.35);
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
      out.push({ id: 'update', icon: 'plus', title: 'Update ready', text: `A new version of ${GAME} has been loaded.`, actions: [{ label: 'Restart', run: () => offline.restart() }] });
    }
    const hours = reminderDue(this.saves.map((s) => s.slot), this.metas());
    if (hours) {
      const later = (): void => { remindLater(); this.syncNotes(); };
      out.push({
        id: 'export', icon: 'export', title: 'Keep a copy of your worlds?', text: `You have played ${hours} hours since the last export.`,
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
      await this.veil.cover(0.16);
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

  /** Let go of the world that was open. */
  private closeWorld(): void {
    this.lock?.release();
    this.lock = null;
    this.opened = null;
    this.db.release();
  }

  private offerTakeOver(slot: string, fresh: Fresh): void {
    const clear = showProblem(this.root, 'Open in another tab',
      `"${slot}" is being played in another tab or window. Playing it twice would mix up its saves. You can move it here: the other tab saves and closes it.`, [
        { label: 'Play Here', primary: true, run: () => { clear(); this.hud.toast('Waiting for the other tab to save…'); void this.startGame(slot, fresh, true); } },
        { label: 'Cancel', run: () => clear() },
      ]);
  }

  /** (Game) another tab has the world now. */
  takenElsewhere(slot: string): void {
    const clear = showProblem(this.root, 'Moved to another tab', `"${slot}" is now open in another tab, so it was closed here.`, [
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
      `The save of "${slot}" is incomplete and cannot be opened. ${copy
        ? `There is an earlier copy, last played on ${new Date(copy).toLocaleString()}.`
        : 'There is no earlier copy on this device. If you exported it before, you can import that file.'} Your other worlds are not affected.`, actions);
  }

  private async restoreWorld(slot: string, play = false): Promise<void> {
    const ok = await this.whileFree(slot, async () => {
      if (!(await this.db.restore(slot))) throw new Error('no copy');
      this.hud.toast(`"${slot}" is back to its earlier copy`);
    }, 'restore');
    if (ok && play) void this.startGame(slot, null);
  }

  /** Change a stored world, unless a tab is playing it, then list again. */
  private async whileFree(slot: string, change: () => Promise<unknown>, what: string): Promise<boolean> {
    const lock = await WorldLock.take(slot);
    if (!lock) { this.hud.toast(`"${slot}" is open in another tab. Close it there first.`); return false; }
    let ok = true;
    try { await change(); } catch (err) {
      ok = false;
      console.error(`${what} failed`, err);
      this.hud.toast(`Could not ${what} "${slot}". ${this.whyNot(err)}`);
    } finally { lock.release(); }
    await this.showMenu();
    return ok;
  }

  /** Multiplayer: connect and sign in, then start a game in the server's world. */
  private async joinServer(address: string, name: string, opts: JoinOptions, status: (msg: string, error?: boolean, need?: NameState) => void): Promise<void> {
    if (this.opening || this.game) return;
    this.opening = true;
    try {
      status(opts.password ? 'Signing in…' : 'Connecting…');
      const main = await this.engineOrSay();
      if (!main) { status('The game did not load.', true); return; }
      let net: NetClient;
      try {
        net = await NetClient.connect(address, name, opts);
      } catch (err) {
        status((err as Error).message || 'Could not connect', true, err instanceof NeedsPassword ? err.need : undefined);
        return;
      }
      if ((net.welcome.genV ?? 1) > GEN_VERSION) {
        net.close();
        status('This server runs a newer version of the game. Reload the page to update.', true);
        return;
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
      lastPlayed: Date.now(),
    } : null;
    this.openWorld(() => new main.Game(this, `mp:${w.world}`, save, save ? null : { seed: w.seed, mode: w.mode }, net), () => net.close());
  }

  /** Swap the menu for a world, or explain why the 3D view can't start and
   *  come back to the menu (instead of leaving a black screen). */
  private openWorld(make: () => Game, abort: () => void): void {
    let why = webglProblem();
    const before = new Set(this.root.children);
    const slot = this.opened?.slot;
    let broke: unknown = null;
    if (!why) {
      this.hud.hideMenu();
      this.audio.setMenuMusic(false);
      setSavesApi({ exportAll: () => this.exportAll(), importFile: null, toast: (m) => this.hud.toast(m) });
      try { this.game = make(); void this.veil.lift(0.3); return; } catch (err) {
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
  whyNot(err: unknown): string { return TROUBLE[err instanceof SaveError ? err.kind : 'other']; }

  /** (Game) a save went through. */
  saved(r: { backupLost: boolean }): void {
    if (++this.savesDone === 3) void this.keepWorlds(false); // a few minutes in: worth keeping
    if (r.backupLost) this.hud.toast('Storage is nearly full: the earlier copy of this world had to go. The world itself is saved.');
  }

  /** (Game) Save and Quit could not write the world: never lose it silently. */
  saveFailed(game: Game, err: unknown, retry: () => void): void {
    this.hud.hideLoading();
    const clear = showProblem(this.root, 'The world was not saved', `${this.whyNot(err)} Export it to keep what you have done.`, [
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
      if (await this.give([slot], exportWorld(slot, state, { ...readWorldMeta(slot) }), slot)) this.hud.toast(`Exported "${slot}"`);
    } catch (err) {
      console.error('export failed', err);
      this.hud.toast(`Export failed. ${this.whyNot(err)}`);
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
      if (!(await this.give(done, file.blob(), `All worlds ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`))) return;
      this.hud.toast(`Exported ${done.length} world${done.length === 1 ? '' : 's'}${bad ? `. ${bad} could not be read and ${bad === 1 ? 'was' : 'were'} left out` : ''}`);
    } catch (err) {
      console.error('export failed', err);
      this.hud.toast(`Export failed. ${this.whyNot(err)}`);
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
        const m = w.meta as WorldMeta | undefined;
        if (m) {
          recordWorldMeta(name, {
            ...(typeof m.playSec === 'number' && m.playSec >= 0 ? { playSec: m.playSec } : {}), ...(typeof m.day === 'number' ? { day: m.day } : {}),
            ...(typeof m.dim === 'string' ? { dim: m.dim } : {}), ...(typeof m.thumb === 'string' && /^data:image\/(jpeg|png);base64,/.test(m.thumb) ? { thumb: m.thumb } : {}),
          });
          noteExport([name], { [name]: readWorldMeta(name) }); // the file is its copy
        }
      }
      this.hud.toast(!names.length ? 'No world in that file could be read'
        : `Imported ${names.length === 1 ? `"${names[0]}"` : `${names.length} worlds`}${bad ? `. ${bad} could not be read` : ''}`);
    } catch (err) {
      console.error('import failed', err);
      this.hud.toast(`Import stopped after ${names.length} of ${found.length}. ${this.whyNot(err)}`);
    }
    this.db.release();
    await this.showMenu();
  }
}

// a complete newer version may be waiting from the last visit: switch first
if (!(await offline.adopt())) new App();
