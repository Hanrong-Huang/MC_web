// The page's side of offline play and updates (the service worker is sw.ts).
//
// A new version is fetched in the background. If it is complete by the time a
// page loads, that page switches to it before drawing anything (adopt); if it
// arrives later, the title screen offers "Restart". A running game is never
// interrupted.

const CHECK_EVERY = 60_000;            // at most one update check a minute
const RECHECK = 30 * 60_000;           // and one now and then while the menu sits open
const APPLIED = 'voxelcraft-applied';  // the build this tab already switched to (sessionStorage)

export type OfflineState =
  | 'off'         // not possible here (plain http, an old browser, `npm run dev`)
  | 'fetching'    // the first copy is still coming in
  | 'ready';      // opens and plays without a network

const tag = (): [string, number] => {
  const [b, t] = (document.querySelector('meta[name="build"]')?.getAttribute('content') ?? '').split('@');
  return [b ?? '', Number(t) || 0];
};

/** This folder's own worker, never the one of the game around it. */
async function ours(sw: ServiceWorkerContainer): Promise<ServiceWorkerRegistration | undefined> {
  const reg = await sw.getRegistration();
  return reg?.scope === new URL('./', location.href).href ? reg : undefined;
}

export class Offline {
  state: OfflineState = 'off';
  /** the music recordings are stored too */
  music = false;
  /** a newer version is complete and waiting */
  updateReady = false;
  /** true while no world is open (main sets it): only then may the page restart */
  idle: () => boolean = () => true;
  /** which build this page is */
  readonly build = tag()[0];
  private time = tag()[1];
  private reg: ServiceWorkerRegistration | null = null;
  private listeners = new Set<() => void>();
  private lastCheck = 0;
  private restarting = false;

  onChange(f: () => void): () => void { this.listeners.add(f); return () => this.listeners.delete(f); }
  private changed(): void { for (const f of [...this.listeners]) f(); }

  private get worker(): ServiceWorkerContainer | undefined {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    return import.meta.env.PROD && window.isSecureContext && this.build ? sw : undefined;
  }

  /** Before anything is drawn: if a newer version is stored completely, switch
   *  to it. True = the page is reloading. */
  async adopt(): Promise<boolean> {
    const sw = this.worker;
    if (!sw) return false;
    try {
      const reg = await ours(sw);
      if (!reg?.waiting) return false;
      this.reg = reg;
      return await this.useWaiting(reg.waiting);
    } catch { return false; }
  }

  /** Store the game for offline play and watch for updates. Call it once the
   *  first screen has what it needs, so this doesn't slow it down. */
  async start(): Promise<void> {
    const sw = this.worker;
    if (!sw) return;
    sw.addEventListener('message', (e) => {
      if ((e.data as { type?: string } | null)?.type === 'which-build') e.ports[0]?.postMessage(this.build);
    });
    sw.startMessages?.();
    try {
      this.state = (await ours(sw))?.active ? 'ready' : 'fetching';
      this.changed();
      // 'none': never judge sw.js by a copy in the browser's own cache
      const reg = this.reg = await sw.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
      this.lastCheck = Date.now();
      reg.addEventListener('updatefound', () => this.follow(reg.installing));
      this.follow(reg.installing);
      const first = reg.installing;
      await Promise.race([sw.ready, new Promise((_, no) => first?.addEventListener('statechange', () => { if (first.state === 'redundant' && !reg.active) no(new Error('the files could not be stored')); }))]);
      this.state = 'ready';
      reg.active?.postMessage({ type: 'tidy' });
      await this.look();
      setInterval(() => { if (this.idle()) this.check(); }, RECHECK);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.idle()) this.check(); });
      setTimeout(() => void this.fetchMusic(), 8000);
    } catch (err) {
      // storage blocked or full, a proxy that rewrites files: the game runs online as before
      console.warn('Offline play is not available', err);
      this.state = this.reg?.active ? 'ready' : 'off';
      this.changed();
    }
  }

  /** Is there a new version? (Back at the title screen, or on return to the tab.) */
  check(): void {
    if (!this.reg || Date.now() - this.lastCheck < CHECK_EVERY) return;
    this.lastCheck = Date.now();
    this.reg.update().then(() => this.look(), () => { /* offline: later */ });
  }

  /** Switch to the waiting version. */
  restart(): void {
    if (this.restarting) return;
    this.restarting = true;
    const reload = (): void => location.reload();
    const w = this.reg?.waiting;
    if (!w) { reload(); return; } // another tab switched already
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    setTimeout(reload, 3000);
    w.postMessage({ type: 'apply' });
  }

  private follow(w: ServiceWorker | null): void {
    w?.addEventListener('statechange', () => { if (w.state === 'installed' || w.state === 'activated') void this.look(); });
  }

  private async look(): Promise<void> {
    const reg = this.reg;
    if (!reg) return;
    const next = reg.waiting ? await this.ask(reg.waiting) : null, now = reg.active ? await this.ask(reg.active) : null;
    this.updateReady = !!(next && next[0] !== this.build && next[1] >= this.time)
      || !!(now && now[0] !== this.build && now[1] > this.time);
    this.changed();
  }

  /** At page load: a complete newer version goes live now. True = reloading. */
  private async useWaiting(w: ServiceWorker): Promise<boolean> {
    const next = await this.ask(w);
    if (!next) return false;
    if (next[0] === this.build) { w.postMessage({ type: 'apply' }); return false; } // the network was quicker: same version
    let tried = '';
    try { tried = sessionStorage.getItem(APPLIED) ?? ''; sessionStorage.setItem(APPLIED, next[0]); } catch { return false; }
    if (tried === next[0] || next[1] < this.time || !this.idle()) return false;
    this.restart();
    return true;
  }

  private ask(w: ServiceWorker): Promise<[string, number] | null> {
    return new Promise((done) => {
      const ch = new MessageChannel();
      const t = setTimeout(() => done(null), 3000);
      ch.port1.onmessage = (e) => { clearTimeout(t); ch.port1.close(); const [b, s] = String(e.data).split('@'); done([b, Number(s) || 0]); };
      w.postMessage({ type: 'build' }, [ch.port2]);
    });
  }

  /** The 3 MB of recordings: fetched quietly once, unless the player saves data. */
  private async fetchMusic(): Promise<void> {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const w = this.reg?.active;
    if (!w || net?.saveData || !navigator.onLine) return;
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => { ch.port1.close(); this.music = e.data === 0; this.changed(); };
    w.postMessage({ type: 'fill' }, [ch.port2]);
  }
}

export const offline = new Offline();
