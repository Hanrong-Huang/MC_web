// Everything about a multiplayer game beyond moving blocks and entities about:
// what happens while the line is down and when it comes back, whose land this
// is, the private password boxes, questions from other players, and the
// commands that are answered on this side.

import type { AudioEngine } from '../engine/Audio';
import type { EntityManager } from '../engine/EntityManager';
import type { NetClient, Welcome } from './NetClient';
import type { NetSync } from './NetSync';
import type { RemotePlayers } from './RemotePlayers';
import type { Claim, Dim, EndCode, PlayerSave, ServerMsg } from './protocol';
import { passwordProblem } from './protocol';
import { claimAt, mayEdit } from './claims';
import { findCommand, splitWords, type SuggestData } from './commands';
import { unpackPose } from './pack';
import { askWorlds, shareLink } from './servers';
import { copyText } from '../ui/download';
import { NetStatus } from '../ui/NetStatus';
import { showPasswordBox } from '../ui/PasswordBox';

export interface NetHost {
  root: HTMLElement;
  audio: AudioEngine;
  entities: EntityManager;
  say(text: string): void;
  toast(text: string): void;
  here(): { x: number; z: number; dim: Dim };
  /** put open containers away: nothing can be moved in them now */
  closeContainers(): void;
  /** a panel opens over the game / closes again (mouse, keys) */
  panel(open: boolean): void;
  /** lying in bed right now? */
  sleeping(): boolean;
  save(): PlayerSave;
  /** the server's copy of our things is the one that counts */
  restore(save: PlayerSave): void;
  setClock(w: Welcome): void;
  /** save, leave and show the list of worlds */
  toWorlds(): void;
  /** leave for the title screen, with a reason to show there */
  leave(reason: string): void;
  /** the character was played elsewhere meanwhile: start over from the server's copy */
  restart(): void;
  allItems(): string[];
  help(which?: string): void;
}

const NEAR = 160;

export class NetGame {
  /** may moderate this world / admin of the whole server */
  admin = false;
  boss = false;
  claims: Claim[] = [];
  warps: string[] = [];
  readonly status: NetStatus;
  private onLand = '';
  private landT = 0;
  private toldLand = 0;
  private boxes = new Set<() => void>();
  private waiting: ((r: { ok: boolean; msg: string }) => void) | null = null;

  constructor(private net: NetClient, private sync: NetSync, private remotes: RemotePlayers, private h: NetHost) {
    this.status = new NetStatus(h.root, h.audio);
    this.adopt(net.welcome);
    document.addEventListener('visibilitychange', this.onHide);
    net.onState = (s) => {
      if (s === 'reconnecting') { h.closeContainers(); this.status.settleAll(); this.status.reconnecting(true); }
      else if (s === 'online') { this.status.reconnecting(false); h.toast('Connected again'); } else {
        h.panel(true);
        this.status.gaveUp(net.unsaved > 0, () => { h.panel(false); net.keepTrying(); }, () => h.leave(''));
      }
    };
    net.onBack = (w, fresh) => this.back(w, fresh);
    net.onRestart = () => h.restart();
    net.onClose = (reason: string, code?: EndCode) => h.leave(code === 'auth' ? 'The server needs you to sign in again.' : reason);
  }

  private adopt(w: Welcome): void {
    this.admin = !!w.admin;
    this.boss = !!w.boss;
    this.claims = w.claims ?? [];
    this.warps = w.warps ?? [];
  }

  /** Going out of sight (a phone locked, the tab closed): hand in the latest state. */
  private readonly onHide = (): void => { if (document.hidden && this.net.open) this.net.saveNow(this.h.save()); };

  /** What to say first in the chat. */
  greet(): void {
    const w = this.net.welcome;
    if (w.newpw) this.changePassword(true);
  }

  // --- the line drops and comes back --------------------------------------------------

  private back(w: Welcome, fresh: boolean): void {
    this.adopt(w);
    this.sync.beginResync(this.net.waitingCells(w, fresh), fresh);
    this.sync.applyRemote(w.cells);
    this.remotes.clear();
    for (const p of w.players) this.remotes.add(p.id, p.name, p.pose);
    this.h.entities.netBack(w.id);
    this.h.setClock(w);
    // (goes out after the edits that are sent again, so it is the newest state)
    if (fresh) this.net.send({ t: 'save', save: this.h.save() });
    if (this.h.sleeping()) this.net.send({ t: 'sleep', on: true });
  }

  // --- messages this side of the game handles -------------------------------------------

  handle(m: ServerMsg): boolean {
    switch (m.t) {
      case 's':
        for (const p of m.p ?? []) { const pose = unpackPose(p.slice(1)); if (pose) this.remotes.pose(p[0], pose); }
        if (m.e) this.h.entities.netApply(m.e);
        if (m.m) this.h.entities.netMoves(m.m);
        if (m.o) this.h.entities.netGone(m.o, 'despawn');
        return true;
      case 'info':
        if (m.admin !== undefined) this.admin = m.admin;
        if (m.boss !== undefined) this.boss = m.boss;
        if (m.warps) this.warps = m.warps;
        if (m.claims) { this.claims = m.claims; this.landT = 0; }
        return true;
      case 'synced': this.sync.endResync(); return true;
      case 'revert': this.sync.revert(m.d, m.ks); return true;
      case 'restore': this.h.restore(m.save); return true;
      case 'flush': this.net.saveNow(this.h.save()); return true;
      case 'pwres': this.waiting?.(m); this.waiting = null; if (m.ok) this.h.say(m.msg); return true;
      case 'ask': {
        const answer = (text: string) => () => { this.net.send({ t: 'chat', text }); };
        this.status.ask(m.id, m.text, m.secs, document.documentElement.classList.contains('touch-ui') ? '' : 'yn', answer(m.yes), answer(m.no));
        return true;
      }
      case 'ack': case 'tok': return true;
      default: return false;
    }
  }

  /** Every frame. */
  update(dt: number): void {
    this.status.update();
    this.net.tick(this.quietMs());
    this.landT -= dt;
    if (this.landT <= 0) { this.landT = 0.5; this.watchLand(); }
  }

  /** How often our pose matters: ten times a second with someone near, else rarely. */
  private quietMs(): number {
    const me = this.h.here();
    let any = false;
    for (const r of this.remotes.list()) {
      any = true;
      if (!r.pose || (r.pose.dim === me.dim && Math.hypot(r.pose.x - me.x, r.pose.z - me.z) < NEAR)) return 0;
    }
    return any ? 500 : 1000;
  }

  // --- land ----------------------------------------------------------------------------------

  /** Whose land keeps us from changing things at (x, z), or null. */
  landOwner(x: number, z: number, dim = this.h.here().dim): string | null {
    if (!this.claims.length || this.admin) return null;
    const c = claimAt(this.claims, dim, x, z);
    return c && !mayEdit(c, this.net.name) ? c.o : null;
  }

  /** The same, and say so when it stops the player (not on every try). */
  refused(x: number, z: number): boolean {
    const o = this.landOwner(x, z);
    if (!o) return false;
    const now = Date.now();
    if (now - this.toldLand > 1500) { this.toldLand = now; this.h.toast(`This is ${o}'s land`); }
    return true;
  }

  anyClaim(x: number, z: number, dim = this.h.here().dim): Claim | null {
    return this.claims.length ? claimAt(this.claims, dim, x, z) : null;
  }

  private watchLand(): void {
    const p = this.h.here(), c = this.anyClaim(p.x, p.z);
    const now = c ? c.o : '';
    if (now === this.onLand) return;
    this.onLand = now;
    if (c && c.o.toLowerCase() !== this.net.name.toLowerCase()) this.h.toast(mayEdit(c, this.net.name) ? `${c.o}'s land. You may build here` : `Entering ${c.o}'s land`);
    else if (c) this.h.toast('Your land');
  }

  // --- commands answered here ---------------------------------------------------------------

  /** A line starting with "/": true = dealt with here, false = the server's job.
   *  `later` runs once the chat has closed (panels need its place). */
  command(text: string, later: (f: () => void) => void): boolean {
    const [head = '', ...args] = splitWords(text.slice(1));
    const c = findCommand(head);
    if (!c) return false;
    switch (c.name) {
      case 'help': later(() => this.h.help(args[0])); return true;
      case 'ping':
        void this.net.ping().then((ms) => this.h.say(ms < 0 ? 'No answer from the server.' : `The server answers in ${ms} ms.`));
        return true;
      case 'worlds': later(() => this.h.toWorlds()); return true;
      case 'link': void this.copyLink(); return true;
      case 'password': later(() => this.changePassword(false)); return true;
      case 'login':
        if (args[0]) { this.net.send({ t: 'admin', pw: args.join(' ') }); return true; }
        later(() => this.askAdmin());
        return true;
      case 'tpaccept': case 'tpdeny': this.status.settleAll(); return false;
      default: return false;
    }
  }

  private async copyLink(): Promise<void> {
    const { address, world } = this.net.to, lan = address ? undefined : (await askWorlds(address).catch(() => null))?.server.lan;
    const link = shareLink(address, world, lan), here = /^https?:\/\/(localhost|127\.)/.test(link);
    const copied = await copyText(link);
    this.h.say(copied ? `Copied the link to ${this.net.welcome.world}. Send it to your friends${here ? ' (it only works on this computer)' : ''}.` : `The link to ${this.net.welcome.world}: ${link}`);
  }

  private box(o: Omit<Parameters<typeof showPasswordBox>[2], 'onClose'>): void {
    this.h.panel(true);
    const shut = showPasswordBox(this.h.root, this.h.audio, { ...o, onClose: () => { this.boxes.delete(shut); this.waiting = null; this.h.panel(false); } });
    this.boxes.add(shut);
  }

  private request(send: () => boolean): Promise<string | null> {
    if (!send()) return Promise.resolve('Not connected right now.');
    return new Promise((done) => {
      const t = setTimeout(() => { this.waiting = null; done('The server did not answer.'); }, 12_000);
      this.waiting = (r) => { clearTimeout(t); done(r.ok ? null : r.msg); };
    });
  }

  private askAdmin(): void {
    this.box({
      title: 'Admin password', text: 'It makes you an admin of the whole server. Its owner has it. Nothing is shown in the chat.', yes: 'Become Admin', no: 'Cancel',
      fields: [{ label: 'Admin password', kind: 'off' }],
      submit: ([pw]) => this.request(() => this.net.send({ t: 'admin', pw })),
    });
  }

  private changePassword(temp: boolean): void {
    this.box({
      title: temp ? 'Choose a new password' : 'Change password',
      text: temp ? 'You signed in with a temporary password. Pick your own now.' : `For ${this.net.name} on this server. Other devices will have to sign in again.`,
      yes: 'Save', no: temp ? 'Later' : 'Cancel',
      fields: [{ label: temp ? 'Temporary password' : 'Current password', kind: 'current-password' }, { label: 'New password', kind: 'new-password' }],
      submit: ([old, pw]) => {
        const bad = passwordProblem(pw);
        return bad ? Promise.resolve(bad) : this.request(() => this.net.send({ t: 'passwd', old, pw }));
      },
    });
  }

  suggestData(): SuggestData {
    return {
      scope: { single: false, admin: this.admin, boss: this.boss }, warps: this.warps,
      players: [...this.remotes.list().map((r) => r.name), this.net.name], items: () => this.h.allItems(),
    };
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.onHide);
    for (const shut of [...this.boxes]) shut();
    this.status.dispose();
  }
}
