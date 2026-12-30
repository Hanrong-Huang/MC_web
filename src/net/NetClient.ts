// The connection to a server: address parsing, signing in (token or password),
// packing what goes out into a few frames a second, and coming back by itself
// when the line drops. While it is away the game goes on: what must not get
// lost (blocks, containers, saves) waits here and is sent again afterwards.
//
// An older server (no `rev` in its welcome) still works: no password is ever
// sent to it, messages go out one by one in the plain version 5 form, and a
// dropped connection signs in again by name.

import {
  PROTOCOL, NET_REV, DEFAULT_PORT,
  type ClientMsg, type EndCode, type NameState, type PlayerSave, type Pose, type ServerMsg,
} from './protocol';
import { packPose } from './pack';

export type Welcome = Extract<ServerMsg, { t: 'welcome' }>;

/** Turn what a player typed into a WebSocket URL. Blank = the server this
 *  page was loaded from; "host", "host:port", "http(s)://…" and "ws(s)://…"
 *  all work, and /ws is appended when no path is given. */
export function serverUrl(input: string): string {
  let s = input.trim();
  if (!s) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }
  if (/^https?:\/\//i.test(s)) s = s.replace(/^http/i, 'ws');
  if (!/^wss?:\/\//i.test(s)) {
    const secure = location.protocol === 'https:' && !/^(localhost|127\.|192\.168\.|10\.)/.test(s);
    s = `${secure ? 'wss' : 'ws'}://${s.includes(':') || s.includes('/') ? s : `${s}:${DEFAULT_PORT}`}`;
  }
  const u = new URL(s);
  if (u.pathname === '/' || u.pathname === '') u.pathname = '/ws';
  return u.toString();
}

/** Ask a server what a name needs, before joining (null = it can't say: an
 *  older server, or not reachable this way). */
export async function askName(address: string, name: string, signal?: AbortSignal): Promise<{ need: NameState; name: string; msg?: string } | null> {
  try {
    const u = new URL(serverUrl(address));
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    u.pathname = u.pathname.replace(/\/ws$/, '/name');
    u.search = `?n=${encodeURIComponent(name)}`;
    const r = await fetch(u, { signal });
    const j = await r.json() as { need?: NameState; name?: string; msg?: string };
    return j.need && typeof j.name === 'string' ? { need: j.need, name: j.name, msg: j.msg } : null;
  } catch { return null; }
}

// --- remembered sign-ins ------------------------------------------------------------

const STORE = 'voxelcraft-mp-tokens';
const slot = (address: string, name: string): string => {
  let u = address;
  try { u = serverUrl(address); } catch { /* as typed */ }
  return `${u}|${name.toLowerCase()}`;
};
const readTokens = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, string>; } catch { return {}; }
};
const writeTokens = (t: Record<string, string>): void => { try { localStorage.setItem(STORE, JSON.stringify(t)); } catch { /* storage blocked */ } };
/** The sign-in this device remembers for a name on a server. */
export const savedToken = (address: string, name: string): string | undefined => readTokens()[slot(address, name)];
export function saveToken(address: string, name: string, tok: string | null): void {
  const all = readTokens(), k = slot(address, name);
  if (tok) all[k] = tok; else delete all[k];
  const keys = Object.keys(all);
  if (keys.length > 40) delete all[keys[0]];
  writeTokens(all);
}

// --- the client ---------------------------------------------------------------------

export interface JoinOptions {
  password?: string;
  /** keep the sign-in on this device */
  remember?: boolean;
  /** the player has seen that this name is new / has no password yet, and wants that */
  mayCreate?: boolean;
  timeoutMs?: number;
}

/** The server wants something from the player before they can join. */
export class NeedsPassword extends Error {
  constructor(readonly need: NameState, readonly playerName: string, message: string, readonly wrong: boolean) { super(message); }
}
/** The server said no, for good. */
export class Refused extends Error {
  constructor(readonly code: EndCode | undefined, message: string) { super(message); }
}

export type LinkState = 'online' | 'reconnecting' | 'lost';

/** Messages that are kept until the server has stored them. */
const KEPT = new Set<ClientMsg['t']>(['cells', 'containerCommit', 'save', 'egone', 'container']);
/** ... and those that make no sense later. */
const isKept = (m: ClientMsg): boolean => KEPT.has(m.t) && !(m.t === 'container' && m.op === 'open');

const BEAT_MS = 100;
const PING_MS = 10_000;
/** nothing heard for this long: the line is dead, whatever the socket says */
const SILENT_MS = 25_000;
/** keep trying by ourselves for this long, then ask */
const GIVE_UP_MS = 120_000;
const MAX_KEPT = 4000;
const WAITS = [300, 1000, 2000, 4000, 7000, 10_000];

export class NetClient {
  welcome: Welcome;
  private handler: ((m: ServerMsg) => void) | null = null;
  private queue: ServerMsg[] = [];
  /** the server ended it (kicked, banned, joined elsewhere ...): no way back in */
  onClose: (reason: string, code?: EndCode) => void = () => {};
  /** the line dropped / is back / we stopped trying */
  onState: (s: LinkState) => void = () => {};
  /** back online: `fresh` = the old session was gone and this is a new one */
  onBack: (w: Welcome, fresh: boolean) => void = () => {};
  /** back online, but the character moved on elsewhere: start over from the server's copy */
  onRestart: (w: Welcome) => void = () => {};
  state: LinkState = 'online';
  /** last measured round trip (ms) */
  rtt = 0;
  /** when the line dropped */
  downSince = 0;
  /** frames and bytes sent / received (debug, measurements) */
  readonly stats = { out: 0, outBytes: 0, in: 0, inBytes: 0 };

  private closedByUs = false;
  private refusal: { code?: EndCode; msg: string } | null = null;
  private seq = 0;
  /** kept messages in order, oldest first */
  private kept: { q: number; m: ClientMsg }[] = [];
  private batch: ClientMsg[] = [];
  private beat: ReturnType<typeof setTimeout> | null = null;
  private beatUrgent = false;
  private pose: (() => Pose | null) | null = null;
  private poseKey = '';
  private poseAt = 0;
  private heard = 0;
  private pingAt = 0;
  private pinger: ReturnType<typeof setInterval> | null = null;
  private pingWaiters: ((ms: number) => void)[] = [];
  private retry: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  private cellSeen = -1;
  private tok: string | undefined;
  private sid: string | undefined;

  private constructor(private ws: WebSocket, welcome: Welcome, early: string[], private address: string, private remember: boolean) {
    this.welcome = welcome;
    this.adopt(ws, welcome);
    for (const d of early) this.arrived(d);
    this.pinger = setInterval(() => this.keepAlive(), PING_MS);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisible);
    if (typeof window !== 'undefined') window.addEventListener?.('online', this.onVisible);
  }

  get id(): number { return this.welcome.id; }
  get name(): string { return this.welcome.name; }
  get open(): boolean { return this.state === 'online' && this.ws.readyState === 1; }
  /** a server that knows passwords, claims, packed traffic ... */
  get modern(): boolean { return (this.welcome.rev ?? 1) >= 2; }
  /** changes the server has not confirmed yet */
  get unsaved(): number { return this.kept.length; }

  /** Connect, sign in and wait for the world. Rejects with a readable message;
   *  NeedsPassword when the player has to type one (or confirm a new name). */
  static async connect(address: string, name: string, opts: JoinOptions = {}): Promise<NetClient> {
    const tok = opts.password ? undefined : savedToken(address, name);
    const { ws, welcome, early } = await NetClient.dial(address, { t: 'hello', v: PROTOCOL, rev: NET_REV, name, ...(tok ? { tok } : {}) }, opts, (need) => {
      if (need === 'password' && tok) saveToken(address, name, null); // it ran out
    });
    return new NetClient(ws, welcome, early, address, opts.remember !== false);
  }

  /** One attempt: open a socket, say hello, answer `auth`, wait for `welcome`. */
  private static dial(address: string, hello: ClientMsg, opts: JoinOptions, onNeed?: (n: NameState) => void): Promise<{ ws: WebSocket; welcome: Welcome; early: string[] }> {
    return new Promise((resolve, reject) => {
      let url: string;
      try { url = serverUrl(address); } catch { reject(new Error('That does not look like a server address.')); return; }
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch { reject(new Error('Could not open a connection.')); return; }
      let settled = false, answered = false;
      // (the world follows right behind the welcome: keep it for whoever takes over)
      const early: string[] = [];
      const fail = (err: Error): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch { /* already closed */ }
        reject(err);
      };
      const timer = setTimeout(() => fail(new Error('The server did not answer in time.')), opts.timeoutMs ?? 15_000);
      ws.onopen = () => ws.send(JSON.stringify(hello));
      ws.onerror = () => fail(new Error(`Could not reach ${url}`));
      ws.onclose = () => fail(new Error('The server closed the connection.'));
      ws.onmessage = (e) => {
        if (settled) { early.push(String(e.data)); return; }
        let m: ServerMsg;
        try { m = JSON.parse(String(e.data)) as ServerMsg; } catch { return; }
        if (m.t === 'error') { fail(new Refused(m.code, m.msg)); return; }
        if (m.t === 'auth') {
          onNeed?.(m.need);
          const setsOne = m.need !== 'password';
          if (!answered && opts.password && (!setsOne || opts.mayCreate)) {
            answered = true;
            ws.send(JSON.stringify({ t: 'auth', pw: opts.password } satisfies ClientMsg));
            return;
          }
          fail(new NeedsPassword(m.need, m.name, m.err ?? (m.need === 'password' ? 'Enter the password for this character.'
            : m.need === 'claim' ? 'This character has no password yet. Choose one to keep it yours.' : 'New name: this creates your character. Choose a password for it.'), answered));
          return;
        }
        if (m.t !== 'welcome') return;
        settled = true;
        clearTimeout(timer);
        resolve({ ws, welcome: m, early });
      };
    });
  }

  private adopt(ws: WebSocket, w: Welcome): void {
    this.ws = ws;
    this.welcome = w;
    this.heard = Date.now();
    if (w.tok) {
      this.tok = w.tok;
      saveToken(this.address, w.name, this.remember ? w.tok : null);
    }
    if (w.sid) this.sid = w.sid;
    ws.onmessage = (e) => this.arrived(String(e.data));
    ws.onerror = () => { /* close follows */ };
    ws.onclose = () => { if (this.ws === ws) this.dropped(); };
  }

  private arrived(text: string): void {
    this.heard = Date.now();
    this.stats.in++; this.stats.inBytes += text.length;
    if (text === 'pong') { this.ponged(); return; }
    let m: ServerMsg;
    try { m = JSON.parse(text) as ServerMsg; } catch { return; }
    this.receive(m);
  }

  private receive(m: ServerMsg): void {
    switch (m.t) {
      case 'ack': this.kept = this.kept.filter((k) => k.q > m.q); return;
      case 'cells': if (m.s !== undefined) this.cellSeen = Math.max(this.cellSeen, m.s); break;
      case 'error': if (m.code) this.refusal = { code: m.code, msg: m.msg }; else if (!this.modern) this.refusal = { msg: m.msg }; break;
      case 'tok': this.tok = m.tok; if (this.remember) saveToken(this.address, this.name, m.tok); return;
      default: break;
    }
    if (this.handler) this.handler(m); else this.queue.push(m);
  }

  /** Start delivering messages (anything that arrived early is replayed first). */
  listen(handler: (m: ServerMsg) => void): void {
    this.handler = handler;
    const q = this.queue;
    this.queue = [];
    for (const m of q) handler(m);
  }

  // --- sending -------------------------------------------------------------------------

  /** Where the player's pose comes from; it rides along with everything else. */
  follow(pose: () => Pose | null): void { this.pose = pose; }

  /** Send a message. `lazy` ones wait for the next beat (up to a tenth of a
   *  second) and share its frame. False = it is lost (we are offline and it
   *  is not a kind that is kept). */
  send(m: ClientMsg, lazy = false): boolean {
    if (this.closedByUs || this.state === 'lost') return false;
    const kept = isKept(m);
    if (!this.modern) {
      if (!this.open) { if (kept) this.keep(m); return kept; }
      return this.raw(m);
    }
    if (kept) {
      m = { ...m, q: ++this.seq } as ClientMsg;
      this.keep(m);
    }
    if (!this.open) return kept;
    this.batch.push(m);
    this.schedule(!lazy);
    return true;
  }

  private keep(m: ClientMsg): void {
    // a newer save says everything an older one did
    if (m.t === 'save') this.kept = this.kept.filter((k) => k.m.t !== 'save');
    this.kept.push({ q: (m as { q?: number }).q ?? 0, m });
    if (this.kept.length > MAX_KEPT) this.kept.splice(0, this.kept.length - MAX_KEPT);
  }

  private schedule(now: boolean): void {
    if (this.beat && (!now || this.beatUrgent)) return;
    if (this.beat) clearTimeout(this.beat);
    this.beatUrgent = now;
    this.beat = setTimeout(() => this.flush(), now ? 0 : BEAT_MS);
  }

  /** Pose updates: called every frame, sent at most ten times a second (once
   *  every `quietMs` while nobody is near enough to see). */
  tick(quietMs: number): void {
    if (!this.pose || !this.open) return;
    const now = Date.now();
    if (now - this.poseAt < (this.modern ? BEAT_MS : 1000 / 12)) return;
    const p = this.pose();
    if (!p) return;
    const key = JSON.stringify(p);
    if (key === this.poseKey ? now - this.poseAt < Math.max(1000, quietMs) : now - this.poseAt < quietMs) return;
    this.poseAt = now;
    this.poseKey = key;
    if (this.modern) { this.batch.unshift({ t: 'p', p: packPose(p) }); this.schedule(true); } else this.raw({ t: 'pose', p });
  }

  /** Put the freshest pose in front of the next message (commands and edits
   *  are judged by where the player is). */
  private freshPose(): void {
    if (!this.pose || this.batch.some((m) => m.t === 'p') || !this.batch.some((m) => m.t !== 'mv' && m.t !== 'ents')) return;
    const p = this.pose();
    if (!p) return;
    const key = JSON.stringify(p);
    if (key === this.poseKey) return;
    this.poseKey = key;
    this.poseAt = Date.now();
    this.batch.unshift({ t: 'p', p: packPose(p) });
  }

  /** Everything queued goes out as one frame. */
  flush(): void {
    if (this.beat) { clearTimeout(this.beat); this.beat = null; }
    this.beatUrgent = false;
    if (!this.batch.length || !this.open) return;
    this.freshPose();
    const all = this.batch;
    this.batch = [];
    // (big edits stay well under hosted message limits)
    let part: string[] = [], size = 0;
    for (const m of all) {
      const s = JSON.stringify(m);
      if (part.length && (size + s.length > 400_000 || part.length >= 60)) { this.rawText(`[${part.join(',')}]`); part = []; size = 0; }
      part.push(s); size += s.length;
    }
    if (part.length) this.rawText(part.length === 1 ? part[0] : `[${part.join(',')}]`);
  }

  private raw(m: ClientMsg): boolean { return this.rawText(JSON.stringify(m)); }
  private rawText(s: string): boolean {
    if (this.ws.readyState !== 1) return false;
    try {
      this.ws.send(s);
      this.stats.out++; this.stats.outBytes += s.length;
      return true;
    } catch { return false; }
  }

  // --- is the line alive? -----------------------------------------------------------------

  private keepAlive(): void {
    if (this.state !== 'online') return;
    const now = Date.now();
    // (an older server doesn't answer pings, but sends the time every ten seconds)
    if (now - this.heard > SILENT_MS) { this.cut(); return; }
    if (!this.modern) return;
    this.pingAt = now;
    this.rawText('ping');
  }

  private ponged(): void {
    if (!this.pingAt) return;
    this.rtt = Date.now() - this.pingAt;
    this.pingAt = 0;
    for (const w of this.pingWaiters.splice(0)) w(this.rtt);
  }

  /** Measure the round trip now (ms; -1 = no answer). */
  ping(): Promise<number> {
    if (!this.open || !this.modern) return Promise.resolve(-1);
    return new Promise((done) => {
      const t = setTimeout(() => done(-1), 5000);
      this.pingWaiters.push((ms) => { clearTimeout(t); done(ms); });
      this.pingAt = Date.now();
      this.rawText('ping');
    });
  }

  /** Give up on this socket without waiting for its close to be acknowledged. */
  private cut(): void {
    const ws = this.ws;
    ws.onclose = null; ws.onmessage = null;
    try { ws.close(); } catch { /* already closed */ }
    this.dropped();
  }

  /** The tab is in front again, or the network is back: look at once. */
  private readonly onVisible = (): void => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.state === 'reconnecting') { this.tries = Math.min(this.tries, 1); this.tryAgain(0); return; }
    if (this.state !== 'online' || !this.modern) return;
    // a phone that was locked can hold a socket that died long ago
    if (Date.now() - this.heard > PING_MS) void this.ping().then((ms) => { if (ms < 0 && this.state === 'online') this.cut(); });
  };

  // --- coming back ----------------------------------------------------------------------------

  private dropped(): void {
    if (this.closedByUs || this.state === 'lost') return;
    if (this.refusal) { this.finish(this.refusal.msg, this.refusal.code); return; }
    if (this.state === 'online') {
      this.state = 'reconnecting';
      this.downSince = Date.now();
      this.tries = 0;
      this.batch = [];
      if (this.beat) { clearTimeout(this.beat); this.beat = null; }
      this.onState('reconnecting');
    }
    this.tryAgain();
  }

  private finish(reason: string, code?: EndCode): void {
    this.close();
    this.onClose(reason, code);
  }

  private tryAgain(wait = WAITS[Math.min(this.tries, WAITS.length - 1)] * (0.8 + Math.random() * 0.4)): void {
    if (this.closedByUs || this.state === 'online') return;
    if (this.retry) clearTimeout(this.retry);
    this.retry = setTimeout(() => { this.retry = null; void this.attempt(); }, wait);
  }

  /** Try again for another while (the player chose to). */
  keepTrying(): void {
    if (this.closedByUs || this.state === 'online') return;
    this.state = 'reconnecting';
    this.downSince = Date.now();
    this.tries = 0;
    this.onState('reconnecting');
    this.tryAgain(0);
  }

  private dialing = false;
  private async attempt(): Promise<void> {
    if (this.dialing || this.closedByUs || this.state !== 'reconnecting') return;
    // (a hidden tab waits: coming back to it tries at once)
    if (typeof document !== 'undefined' && document.hidden) { this.tryAgain(5000); return; }
    this.dialing = true;
    this.tries++;
    const modern = this.modern, name = this.name;
    try {
      const { ws, welcome, early } = await NetClient.dial(this.address, {
        t: 'hello', v: PROTOCOL, rev: NET_REV, name,
        ...(this.tok ? { tok: this.tok } : {}), ...(this.sid ? { sid: this.sid } : {}), ...(this.cellSeen >= 0 ? { since: this.cellSeen } : {}),
      }, { timeoutMs: 10_000 });
      if (this.closedByUs) { ws.close(); return; }
      // an older server that still holds the dead connection calls us "name2": wait for it to let go
      if (!modern && (welcome.rev ?? 1) < 2 && welcome.name !== name) { ws.close(); throw new Error('still there'); }
      this.dialing = false;
      this.reconnected(ws, welcome);
      for (const d of early) this.arrived(d);
    } catch (err) {
      this.dialing = false;
      if (this.closedByUs) return;
      if (err instanceof NeedsPassword) { this.finish('You need to sign in again.', 'auth'); return; }
      if (err instanceof Refused && err.code && err.code !== 'full') { this.finish(err.message, err.code); return; }
      if (Date.now() - this.downSince > GIVE_UP_MS) { this.state = 'lost'; this.onState('lost'); return; }
      this.tryAgain();
    } finally { this.dialing = false; }
  }

  private reconnected(ws: WebSocket, w: Welcome): void {
    const fresh = !w.resumed;
    this.adopt(ws, w);
    this.state = 'online';
    this.poseKey = '';
    this.poseAt = 0;
    this.tries = 0;
    // an older server says nothing about it; the newest state there is ours or an older one of ours
    const mine = !fresh || w.same || !this.modern || !w.you;
    if (!mine) { this.kept = []; this.onRestart(w); this.onState('online'); return; }
    if (fresh) this.cellSeen = -1;
    // what the server has not seen: everything after its last number, or (a new
    // session, a restarted server) everything it has not reported as stored
    const again = this.kept.filter((k) => fresh || k.q > (w.q ?? 0));
    const lostCommit = !this.modern && again.some((k) => k.m.t === 'containerCommit');
    this.onBack(w, fresh);
    const pose = this.pose?.();
    if (pose) { if (this.modern) this.batch.push({ t: 'p', p: packPose(pose) }); else this.raw({ t: 'pose', p: pose }); }
    for (const k of again) {
      if (this.modern) this.batch.push(k.m);
      else if (k.m.t !== 'containerCommit' && k.m.t !== 'save') this.raw(k.m);
    }
    if (!this.modern) {
      this.kept = [];
      // an older server can't check a container edit again: go by its copy of our things
      if (lostCommit && w.you) this.receive({ t: 'restore', save: w.you });
    }
    this.flush();
    this.onState('online');
  }

  /** Keys of the cells about to be sent again (the server's older state must not undo them). */
  waitingCells(w: Welcome, fresh: boolean): Set<string> {
    const out = new Set<string>();
    for (const { q, m } of this.kept) {
      if (!fresh && q <= (w.q ?? 0)) continue; // that one had arrived
      if (m.t === 'cells') for (const c of m.cells) out.add(`${c.d}|${c.k}`);
      else if (m.t === 'containerCommit') out.add(`${m.cell.d}|${m.cell.k}`);
    }
    return out;
  }

  /** The last save made, sent or not. */
  saveNow(save: PlayerSave): boolean { const ok = this.send({ t: 'save', save }); this.flush(); return ok && this.open; }

  /** For tests and the debug overlay: cut the line as a bad network would. */
  drop(): void { this.cut(); }

  close(): void {
    if (this.closedByUs) return;
    this.flush();
    if (this.modern && this.open) this.raw({ t: 'bye' });
    this.closedByUs = true;
    this.state = 'lost';
    this.handler = null;
    if (this.pinger) clearInterval(this.pinger);
    if (this.retry) clearTimeout(this.retry);
    if (this.beat) clearTimeout(this.beat);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
    if (typeof window !== 'undefined') window.removeEventListener?.('online', this.onVisible);
    try { this.ws.close(); } catch { /* already closed */ }
  }
}
