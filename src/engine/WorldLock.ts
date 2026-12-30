// One world, one tab. Two tabs playing the same world would overwrite each
// other's saves, so an open world is held with a Web Lock (or, where the page
// has none because it came over plain http, by answering other tabs that ask).
// The second tab can ask the first to save and let go.

const NAME = 'voxelcraft-world:';
interface Note { t: 'who' | 'mine' | 'give' | 'taken'; id: string }

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class WorldLock {
  /** another tab wants the world: save, close it, then release() */
  onAsked: () => void = () => {};
  /** another tab took it without waiting (this one was asleep): stop saving */
  onLost: () => void = () => {};
  private id = Math.random().toString(36).slice(2);
  private chan: BroadcastChannel | null = null;
  private letGo: (() => void) | null = null;
  private held = true;

  /** still ours? */
  get mine(): boolean { return this.held; }

  private constructor(slot: string) {
    try { this.chan = new BroadcastChannel(NAME + slot); } catch { /* old browser: Web Locks or nothing */ }
    this.chan?.addEventListener('message', (e) => {
      const m = e.data as Note;
      if (!this.held || m?.id === this.id) return;
      if (m.t === 'who') this.say('mine');
      else if (m.t === 'give') this.onAsked();
      else if (m.t === 'taken' && !this.letGo) this.lose();
    });
  }

  private say(t: Note['t']): void { try { this.chan?.postMessage({ t, id: this.id } satisfies Note); } catch { /* closed */ } }

  private lose(): void {
    if (!this.held) return;
    this.held = false;
    this.letGo = null;
    this.chan?.close();
    this.onLost();
  }

  release(): void {
    if (!this.held) return;
    this.held = false;
    this.letGo?.();
    this.letGo = null;
    this.chan?.close();
  }

  /** Hold a world, or null when another tab has it. */
  static async take(slot: string, steal = false): Promise<WorldLock | null> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (locks?.request) {
      return new Promise((resolve) => {
        let mine: WorldLock | null = null;
        locks.request(NAME + slot, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
          if (!lock) { resolve(null); return undefined; }
          const l = mine = new WorldLock(slot);
          return new Promise<void>((free) => { l.letGo = free; resolve(l); });
        }).catch(() => {
          if (mine) mine.lose(); // stolen
          else resolve(new WorldLock(slot)); // no locks after all: play on
        });
      });
    }
    // no Web Locks: ask around
    if (!steal && await WorldLock.answered(slot)) return null;
    const l = new WorldLock(slot);
    if (steal) l.say('taken');
    return l;
  }

  private static async answered(slot: string): Promise<boolean> {
    if (typeof BroadcastChannel === 'undefined') return false;
    const ch = new BroadcastChannel(NAME + slot);
    const id = Math.random().toString(36).slice(2);
    let yes = false;
    ch.onmessage = (e) => { if ((e.data as Note)?.t === 'mine') yes = true; };
    ch.postMessage({ t: 'who', id } satisfies Note);
    for (let i = 0; i < 6 && !yes; i++) await wait(50);
    ch.close();
    return yes;
  }

  /** Take a world over from another tab: ask it to save and close, wait up to
   *  `patience` ms, then take it anyway (a sleeping tab can't answer). */
  static async takeOver(slot: string, patience = 6000): Promise<WorldLock | null> {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(NAME + slot);
      ch.postMessage({ t: 'give', id: '' } satisfies Note);
      const end = Date.now() + patience;
      while (Date.now() < end) {
        await wait(200);
        const l = await WorldLock.take(slot);
        if (l) { ch.close(); return l; }
      }
      ch.close();
    }
    return WorldLock.take(slot, true);
  }
}
