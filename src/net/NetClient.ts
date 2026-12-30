// The connection to a world: joining with a ticket (servers.ts gets it), packing
// what goes out into a few frames a second, and coming back by itself when the
// line drops. While it is away the game goes on: what must not get lost
// (blocks, containers, saves) waits here and is sent again afterwards.

import { m, type Text } from '../i18n';
import {
  PROTOCOL,
  type ClientMsg, type EndCode, type PlayerSave, type Pose, type ServerMsg,
} from './protocol';
import { packPose } from './pack';
import { Said, ServerSays, UNREACHABLE, askTicket, keepServer, knownServer, renewToken, serverUrl } from './servers';

export type Welcome = Extract<ServerMsg, { t: 'welcome' }>;

/** The world to join, and the account to do it with. */
export interface JoinTo {
  /** the server ('' = the one this page came from) */
  address: string;
  /** the world's id */
  world: string;
  name: string;
  token: string;
}

/** The world said no, for good. */
export class Refused extends Said {
  constructor(readonly code: EndCode | undefined, says: Text) { super(says); }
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
  onClose: (reason: Text, code?: EndCode) => void = () => {};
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
  private refusal: { code?: EndCode; msg: Text } | null = null;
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
  private sid: string | undefined;

  private constructor(private ws: WebSocket, welcome: Welcome, early: string[], readonly to: JoinTo) {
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
  /** changes the server has not confirmed yet */
  get unsaved(): number { return this.kept.length; }

  /** Join a world and wait for it. Rejects with a readable message: ServerSays
   *  when the server wants something first (a sign-in, the world's password),
   *  Refused when the world said no. */
  static async connect(to: JoinTo, opts: { password?: string; timeoutMs?: number } = {}): Promise<NetClient> {
    const { ws, welcome, early } = await NetClient.dial(to, {}, opts);
    return new NetClient(ws, welcome, early, to);
  }

  /** One attempt: get a ticket, open a socket with it, say hello, wait for `welcome`. */
  private static async dial(to: JoinTo, back: { sid?: string; since?: number }, opts: { password?: string; timeoutMs?: number }): Promise<{ ws: WebSocket; welcome: Welcome; early: string[] }> {
    const { ticket } = await askTicket(to, to.world, opts.password);
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        const u = new URL(serverUrl(to.address));
        u.searchParams.set('w', to.world);
        u.searchParams.set('t', ticket);
        ws = new WebSocket(u);
      } catch { reject(new Said(m('Could not open a connection.'))); return; }
      let settled = false;
      // (the world follows right behind the welcome: keep it for whoever takes over)
      const early: string[] = [];
      const fail = (err: Error): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch { /* already closed */ }
        reject(err);
      };
      const timer = setTimeout(() => fail(new Said(m('The server did not answer in time.'))), opts.timeoutMs ?? 15_000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...back } satisfies ClientMsg));
      ws.onerror = () => fail(new Said(UNREACHABLE));
      ws.onclose = () => fail(new Said(m('The server closed the connection. Try again in a moment.')));
      ws.onmessage = (e) => {
        if (settled) { early.push(String(e.data)); return; }
        let first: ServerMsg;
        try { first = JSON.parse(String(e.data)) as ServerMsg; } catch { return; }
        if (first.t === 'error') { fail(new Refused(first.code, first.msg)); return; }
        if (first.t !== 'welcome') return;
        settled = true;
        clearTimeout(timer);
        resolve({ ws, welcome: first, early });
      };
    });
  }

  private adopt(ws: WebSocket, w: Welcome): void {
    this.ws = ws;
    this.welcome = w;
    this.heard = Date.now();
    this.sid = w.sid;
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
      case 'error': if (m.code) this.refusal = { code: m.code, msg: m.msg }; break;
      case 'tok': renewToken(this.to.address, this.to.token = m.tok); return;
      case 'info': if (m.world) this.welcome.world = m.world; break;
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
    if (now - this.poseAt < BEAT_MS) return;
    const p = this.pose();
    if (!p) return;
    const key = JSON.stringify(p);
    if (key === this.poseKey ? now - this.poseAt < Math.max(1000, quietMs) : now - this.poseAt < quietMs) return;
    this.poseAt = now;
    this.poseKey = key;
    this.batch.unshift({ t: 'p', p: packPose(p) });
    this.schedule(true);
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
    if (now - this.heard > SILENT_MS) { this.cut(); return; }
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
    if (!this.open) return Promise.resolve(-1);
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
    if (this.state !== 'online') return;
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

  private finish(reason: Text, code?: EndCode): void {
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
    try {
      const { ws, welcome, early } = await NetClient.dial(this.to, {
        ...(this.sid ? { sid: this.sid } : {}), ...(this.cellSeen >= 0 ? { since: this.cellSeen } : {}),
      }, { timeoutMs: 10_000 });
      if (this.closedByUs) { ws.close(); return; }
      this.dialing = false;
      this.reconnected(ws, welcome);
      for (const d of early) this.arrived(d);
    } catch (err) {
      this.dialing = false;
      if (this.closedByUs) return;
      const no = this.never(err);
      if (no) { this.finish(no.msg, no.code); return; }
      if (Date.now() - this.downSince > GIVE_UP_MS) { this.state = 'lost'; this.onState('lost'); return; }
      this.tryAgain();
    } finally { this.dialing = false; }
  }

  /** Does this answer mean there is no way back in? */
  private never(err: unknown): { msg: Text; code?: EndCode } | null {
    if (err instanceof Refused) return !err.code || err.code === 'full' || err.code === 'broken' ? null : { msg: err.says, code: err.code };
    if (!(err instanceof ServerSays)) return null;
    switch (err.code) {
      case 'auth': {
        // (another tab may have signed in again, or changed the password)
        const now = knownServer(this.to.address);
        if (now?.token && now.token !== this.to.token && now.name === this.to.name) { this.to.token = now.token; return null; }
        keepServer(this.to.address, { token: undefined });
        return { msg: m('You need to sign in again.'), code: 'auth' };
      }
      case 'gone': return { msg: err.says, code: 'gone' };
      case 'banned': return { msg: err.says, code: 'banned' };
      case 'locked': return { msg: m('{world} has a new password.', { world: this.welcome.world }), code: 'gone' };
      default: return null;
    }
  }

  private reconnected(ws: WebSocket, w: Welcome): void {
    const fresh = !w.resumed;
    this.adopt(ws, w);
    this.state = 'online';
    this.poseKey = '';
    this.poseAt = 0;
    this.tries = 0;
    const mine = !fresh || w.same || !w.you;
    if (!mine) { this.kept = []; this.onRestart(w); this.onState('online'); return; }
    if (fresh) this.cellSeen = -1;
    // what the server has not seen: everything after its last number, or (a new
    // session, a restarted server) everything it has not reported as stored
    const again = this.kept.filter((k) => fresh || k.q > (w.q ?? 0));
    this.onBack(w, fresh);
    const pose = this.pose?.();
    if (pose) this.batch.push({ t: 'p', p: packPose(pose) });
    for (const k of again) this.batch.push(k.m);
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
    if (this.open) this.raw({ t: 'bye' });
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
