// A small IndexedDB for Node: transactions run one after another, commit by
// themselves and are all-or-nothing, storage can fill up, an upgrade waits for
// other tabs, and `kill()` is the browser closing the tab mid-write.
import v8 from 'node:v8';

type Req = { result?: unknown; error?: unknown; onsuccess?: ((e: unknown) => void) | null; onerror?: ((e: unknown) => void) | null };
interface Disk { version: number; stores: Map<string, Map<string, unknown>>; tabs: Set<FakeDB> }

export class FakeIDB {
  disks = new Map<string, Disk>();
  /** bytes this origin may use */
  quota = Infinity;
  /** 'blocked': open() throws like a private window; 'hang': it never answers */
  mode: 'ok' | 'blocked' | 'hang' = 'ok';
  /** commit nothing more: the tab is gone */
  dead = false;
  /** reading these keys fails, as with a broken file on disk */
  unreadable = new Set<string>();
  commits = 0;

  used(): number {
    let n = 0;
    for (const d of this.disks.values()) for (const s of d.stores.values()) for (const v of s.values()) n += v8.serialize(v).length;
    return n;
  }
  /** what is really on disk */
  raw(store: string, db = 'voxelcraft'): Map<string, unknown> { return this.disks.get(db)?.stores.get(store) ?? new Map(); }

  open(name: string, version?: number): Req & { onupgradeneeded?: () => void; onblocked?: () => void } {
    if (this.mode === 'blocked') throw new DOMException('no storage here', 'SecurityError');
    const req: Req & { onupgradeneeded?: (e?: unknown) => void; onblocked?: () => void } = {};
    if (this.mode === 'hang') return req;
    const go = (): void => {
      let d = this.disks.get(name);
      if (!d) this.disks.set(name, d = { version: 0, stores: new Map(), tabs: new Set() });
      const want = version ?? (d.version || 1);
      if (want < d.version) { req.error = new DOMException('older', 'VersionError'); req.onerror?.({}); return; }
      if (want > d.version) {
        for (const t of [...d.tabs]) t.onversionchange?.({});
        if (d.tabs.size) { req.onblocked?.(); const again = (): void => { if (d!.tabs.size) setTimeout(again, 5); else go(); }; setTimeout(again, 5); return; }
        d.version = want;
        req.result = new FakeDB(this, d, true);
        req.onupgradeneeded?.({});
      } else req.result = new FakeDB(this, d, false);
      d.tabs.add(req.result as FakeDB);
      setTimeout(() => req.onsuccess?.({}), 0);
    };
    setTimeout(go, 0);
    return req;
  }
}

export class FakeDB {
  onversionchange: ((e: unknown) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  private queue: Promise<void> = Promise.resolve();
  constructor(public idb: FakeIDB, public disk: Disk, private upgrading: boolean) {}
  get version(): number { return this.disk.version; }
  get objectStoreNames(): { contains: (s: string) => boolean } { return { contains: (s) => this.disk.stores.has(s) }; }
  createObjectStore(s: string): void { if (!this.upgrading) throw new Error('not upgrading'); this.disk.stores.set(s, new Map()); }
  close(): void { this.closed = true; this.disk.tabs.delete(this); }
  /** the browser drops the connection without telling (Safari after a while) */
  lose(): void { this.closed = true; this.disk.tabs.delete(this); }
  transaction(stores: string | string[], mode: string): FakeTx {
    if (this.closed) throw new DOMException('the connection is closing', 'InvalidStateError');
    const list = Array.isArray(stores) ? stores : [stores];
    for (const s of list) if (!this.disk.stores.has(s)) throw new DOMException(s, 'NotFoundError');
    const tx = new FakeTx(this, list, mode);
    const before = this.queue;
    this.queue = before.then(() => tx.start());
    return tx;
  }
}

class FakeTx {
  oncomplete: (() => void) | null = null;
  onabort: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  error: unknown = null;
  private jobs: (() => void)[] = [];
  private copy = new Map<string, Map<string, unknown>>();
  private over = false;
  private done: () => void = () => {};
  constructor(private db: FakeDB, private stores: string[], private mode: string) {}
  start(): Promise<void> {
    if (this.over) return Promise.resolve();
    for (const s of this.stores) this.copy.set(s, new Map(this.db.disk.stores.get(s)));
    return new Promise((r) => { this.done = r; setTimeout(this.step, 0); });
  }
  private step = (): void => {
    if (this.over) return;
    const j = this.jobs.shift();
    if (j) { j(); setTimeout(this.step, 0); return; }
    this.over = true;
    if (!this.db.idb.dead) {
      if (this.mode === 'readwrite') { for (const [s, m] of this.copy) this.db.disk.stores.set(s, m); this.db.idb.commits++; }
      this.oncomplete?.();
    }
    this.done();
  };
  commit(): void { /* nothing more will be asked */ }
  abort(): void { this.fail(null); }
  private fail(err: unknown): void { if (this.over) return; this.over = true; this.error = err; setTimeout(() => { this.onabort?.(); this.done(); }, 0); }
  objectStore(s: string): Record<string, (...a: never[]) => Req> {
    if (!this.stores.includes(s)) throw new DOMException(s, 'NotFoundError');
    const ask = (run: () => unknown): Req => {
      if (this.over) throw new DOMException('over', 'TransactionInactiveError');
      const r: Req = {};
      this.jobs.push(() => {
        try { r.result = run(); r.onsuccess?.({}); } catch (err) {
          r.error = err;
          let kept = false;
          r.onerror?.({ preventDefault: () => { kept = true; }, stopPropagation() {} });
          if (!kept) this.fail(err);
        }
      });
      return r;
    };
    const m = (): Map<string, unknown> => this.copy.get(s)!;
    const write = (): void => { if (this.mode !== 'readwrite') throw new DOMException('read only', 'ReadOnlyError'); };
    return {
      put: ((v: unknown, k: string) => {
        write();
        const c = structuredClone(v); // taken now, as browsers do
        return ask(() => {
          m().set(k, c);
          let n = 0;
          for (const [name, disk] of this.db.disk.stores) for (const x of (this.copy.get(name) ?? disk).values()) n += v8.serialize(x).length;
          if (n > this.db.idb.quota) throw new DOMException('full', 'QuotaExceededError');
        });
      }) as never,
      get: ((k: string) => ask(() => { if (this.db.idb.unreadable.has(`${s}/${k}`)) throw new DOMException('broken', 'DataError'); return structuredClone(m().get(k)); })) as never,
      delete: ((k: string) => { write(); return ask(() => { m().delete(k); }); }) as never,
      clear: (() => { write(); return ask(() => { m().clear(); }); }) as never,
      getAll: (() => ask(() => [...m().keys()].sort().map((k) => structuredClone(m().get(k))))) as never,
      getAllKeys: (() => ask(() => [...m().keys()].sort())) as never,
    };
  }
}
