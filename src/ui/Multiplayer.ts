// The Multiplayer card on the title screen: the worlds of one server with a
// Join key each, and behind it the servers you know, signing in, making,
// changing, deleting and bringing back worlds. One page at a time, all in the
// same card, so it works the same on a phone.
//
// Looking around needs no account. The sign-in is asked for the first time you
// join or make something, and then what you were doing goes on by itself.

import type { Atlas } from '../engine/Textures';
import type { AudioEngine } from '../engine/Audio';
import { B, I } from '../engine/Blocks';
import type { JoinTo } from '../net/NetClient';
import { Refused } from '../net/NetClient';
import {
  HOME, ServerSays, askMe, askName, askWorlds, blockedByPage, createWorld, deleteWorld, editWorld, forgetServer, httpUrl, isHome, keepLast, keepServer,
  keepSignIn, knownServer, knownServers, lastServer, linked, restoreWorld, serverUrl, shareLink, shortAddress, signIn, signOut,
  type KnownServer, type ServerState,
} from '../net/servers';
import { PASSWORD_MAX, WORLD_NAME_MAX, passwordProblem, sameWorldName, worldNameProblem, type BinnedWorld, type Me, type NameState, type NetMode, type WorldCard, type WorldsChanged } from '../net/protocol';
import { choice, el, key, relabel, slider, timeAgo, toggle } from './dom';
import { shareUrl } from './download';
import { icon } from './icons';
import { passwordInput } from './PasswordBox';

export interface MultiplayerHost {
  atlas: Atlas;
  audio: AudioEngine;
  join: (to: JoinTo, password?: string) => Promise<void>;
  confirm: (message: string, yes: () => void, opts: { title: string; yes: string; detail: string }) => void;
  /** why the last multiplayer game ended */
  notice: string;
}

/** the list is asked for again this often while it is in front ... */
const AGAIN_MS = 20_000;
/** ... until nobody has touched the card for this long */
const IDLE_MS = 5 * 60_000;

type Tone = '' | 'err' | 'good';
/** What a server answered last (this visit). */
interface Seen { state?: ServerState; err?: ServerSays }
const seen = new Map<string, Seen>();
let openedLink = false;

export class MultiplayerCard {
  private audio: AudioEngine;
  private server: KnownServer;
  private me: Me | null = null;
  private notice: { text: string; tone: Tone };
  /** draws the page in front again with fresh data (the list pages) */
  private refresh: (() => void) | null = null;
  private back: (() => void) | null = null;
  private status: HTMLElement | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private touched = Date.now();
  private joining = '';
  private asking = 0;
  private page = 0;
  private linkWorld = '';

  constructor(private card: HTMLElement, private h: MultiplayerHost) {
    this.audio = h.audio;
    this.notice = { text: h.notice, tone: h.notice ? 'err' : '' };
    const link = openedLink ? {} : linked();
    const last = lastServer();
    this.server = link.server || link.world ? knownServer(link.server ?? HOME) ?? { address: link.server ?? HOME }
      : (last !== undefined && knownServer(last)) || knownServers()[0];
    if (link.world) this.linkWorld = link.world;
    card.addEventListener('pointerdown', () => { this.touched = Date.now(); });
    card.addEventListener('keydown', (e) => {
      this.touched = Date.now();
      if (e.key === 'Escape' && this.back) { e.preventDefault(); e.stopPropagation(); this.back(); }
    });
    this.worldsPage();
  }

  /** The card comes to the front, or goes away. */
  show(on: boolean): void {
    if (!on) { if (this.timer) clearInterval(this.timer); this.timer = null; return; }
    if (this.timer) return;
    this.touched = Date.now();
    this.timer = setInterval(() => {
      if (!this.refresh || document.hidden || this.joining || Date.now() - this.touched > IDLE_MS) return;
      void this.ask();
    }, AGAIN_MS);
    void this.ask();
    void this.askMine();
  }

  // --- what the server says ---------------------------------------------------------------

  private get now(): Seen { return seen.get(this.server.address) ?? {}; }
  private get where(): string { return this.server.label || (isHome(this.server.address) ? (HOME ? 'Official Server' : 'This Server') : shortAddress(this.server.address)); }

  private async ask(address = this.server.address): Promise<void> {
    const mine = address === this.server.address, n = mine ? ++this.asking : 0;
    let got: Seen;
    try { got = { state: await askWorlds(address) }; } catch (err) { got = { err: err as ServerSays }; }
    if (mine && n !== this.asking) return;
    seen.set(address, got);
    this.refresh?.();
    if (mine && this.linkWorld && !openedLink) this.followLink();
  }

  /** A link to one world: show that world as soon as the list is here. */
  private followLink(): void {
    const state = this.now.state;
    if (!state) return;
    openedLink = true;
    const w = state.worlds.find((x) => x.id === this.linkWorld);
    this.linkWorld = '';
    if (w) this.worldPage(w); else this.say('The world in that link is not here any more.', 'err');
  }

  /** Who am I here, and what can I bring back? */
  private async askMine(): Promise<void> {
    const s = this.server;
    if (!s.token) { this.me = null; return; }
    try {
      const me = await askMe(s);
      if (this.server === s) { this.me = me; this.refresh?.(); }
    } catch (err) {
      if ((err as ServerSays).code === 'auth' && this.server === s) this.forgetToken();
    }
  }

  private forgetToken(): void {
    keepSignIn(this.server.address, this.server.name ?? '', null);
    this.server = { ...this.server, token: undefined };
    this.me = null;
    this.refresh?.();
  }

  private changed(r: WorldsChanged): void {
    this.asking++; // (an answer still on its way is older than this)
    seen.set(this.server.address, { state: { ...r, ms: this.now.state?.ms ?? 0 } });
    if (this.me) this.me = { ...this.me, bin: r.bin };
  }

  /** May I change this world? */
  private runs(w: WorldCard): boolean { return !!this.server.token && (!!this.me?.admin || (!!w.by && w.by === this.server.name)); }

  // --- pages ------------------------------------------------------------------------------------

  /** Clear the card for the next page. `up` = where Back leads. */
  private open(title: string, up: (() => void) | null): { head: HTMLElement; n: number } {
    this.card.innerHTML = '';
    this.refresh = null;
    this.status = null;
    this.back = up;
    const head = el('div', 'card-head', this.card);
    if (up) {
      const b = key(head, 'Back', up, this.audio, 'small mp-back', 'undo');
      b.title = 'Back';
    }
    el('h2', 'panel-title', head, title);
    return { head, n: ++this.page };
  }

  private form(): HTMLElement { return el('div', 'card-form', this.card); }
  private statusLine(parent: HTMLElement, text = '', tone: Tone = ''): void {
    this.status = el('div', 'mp-status', parent);
    this.status.setAttribute('role', 'status');
    this.say(text, tone);
  }

  private say(text: string, tone: Tone = ''): void {
    if (!this.status) { this.notice = { text, tone }; this.refresh?.(); return; }
    this.status.textContent = text;
    this.status.classList.toggle('err', tone === 'err');
    this.status.classList.toggle('good', tone === 'good');
  }

  private field(form: HTMLElement, label: string, id: string, o: { value?: string; placeholder?: string; max?: number; wide?: boolean } = {}): HTMLInputElement {
    const box = el('div', `field${o.wide ? ' wide' : ''}`, form);
    const l = el('label', 'field-label', box, label);
    const i = el('input', 'menu-input', box);
    i.type = 'text'; i.id = id; l.htmlFor = id;
    i.autocomplete = 'off'; i.spellcheck = false;
    i.value = o.value ?? ''; i.placeholder = o.placeholder ?? '';
    if (o.max) i.maxLength = o.max;
    return i;
  }
  private secret(form: HTMLElement, label: string, id: string, placeholder = '', wide = false): HTMLInputElement {
    const box = el('div', `field${wide ? ' wide' : ''}`, form);
    const l = el('label', 'field-label', box, label);
    const i = passwordInput(box, id, this.audio);
    l.htmlFor = id; i.placeholder = placeholder; i.maxLength = PASSWORD_MAX;
    i.autocomplete = 'off';
    return i;
  }
  /** Enter in a field presses the key (or goes on to an empty field). */
  private enter(go: HTMLButtonElement, ...fields: HTMLInputElement[]): void {
    fields.forEach((f, n) => f.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = fields[n + 1];
      if (next && !next.value && !next.placeholder) next.focus(); else go.click();
    }));
    if (!document.documentElement.classList.contains('touch-ui')) setTimeout(() => (fields.find((f) => !f.value) ?? fields[0])?.focus({ preventScroll: true }), 0);
  }

  /** Run a request with its key held down; what goes wrong is said on the page. */
  private async busy(k: HTMLButtonElement, text: string, run: () => Promise<void>): Promise<void> {
    if (k.disabled) return;
    const was = k.textContent ?? '', n = this.page;
    k.disabled = true;
    relabel(k, text);
    try { await run(); } catch (err) {
      if (this.page !== n) return;
      if (err instanceof ServerSays && err.code === 'auth') { this.forgetToken(); this.signInPage(() => this.worldsPage(), '', 'Your sign-in has run out. Sign in again.'); return; }
      this.say((err as Error).message || 'That did not work.', 'err');
    } finally {
      k.disabled = false;
      relabel(k, was);
    }
  }

  // --- the worlds of a server --------------------------------------------------------------------------

  private worldsPage(): void {
    const { head } = this.open('Multiplayer', null);
    const pick = el('button', 'mc-btn small mp-server', head);
    pick.type = 'button';
    const dot = el('i', 'mp-dot', pick), text = el('span', 'mp-server-text', pick);
    pick.appendChild(icon('drop', 0, 'mp-drop'));
    pick.onclick = () => { this.audio.play('click'); this.serversPage(); };
    const again = key(head, 'Refresh', () => { again.classList.add('busy'); void this.ask().finally(() => again.classList.remove('busy')); void this.askMine(); }, this.audio, 'small mp-icon', 'refresh');
    again.title = 'Refresh';
    const note = el('div', 'mp-note hidden', this.card);
    note.setAttribute('role', 'status');
    const find = el('input', 'menu-input mp-find hidden', this.card);
    find.type = 'search'; find.placeholder = 'Find a world or a player'; find.setAttribute('aria-label', 'Find a world or a player'); find.autocomplete = 'off';
    const list = el('div', 'world-list mp-list', this.card);
    list.setAttribute('role', 'list');
    const foot = el('div', 'mp-foot', this.card);
    let drawn = '';
    find.addEventListener('input', () => { drawn = ''; draw(); });

    const draw = (): void => {
      const { state, err } = this.now;
      dot.className = `mp-dot ${state ? 'on' : err ? 'off' : 'wait'}`;
      text.textContent = this.where;
      pick.title = `${this.where}: ${state ? `answers in ${state.ms} ms` : err ? 'not available' : 'checking'}. Press to choose another server.`;
      pick.setAttribute('aria-label', pick.title);
      note.classList.toggle('hidden', !this.notice.text);
      note.classList.toggle('err', this.notice.tone === 'err');
      note.classList.toggle('good', this.notice.tone === 'good');
      if (note.textContent !== this.notice.text) note.textContent = this.notice.text;
      const all = state?.worlds ?? [];
      find.classList.toggle('hidden', all.length <= 8);
      const q = all.length > 8 ? find.value.trim().toLowerCase() : '';
      const show = q ? all.filter((w) => `${w.name}\n${w.by}\n${w.who.join('\n')}`.toLowerCase().includes(q)) : all;
      const bin = this.me?.bin ?? [];
      // (only what really changed is drawn again: nothing jumps under a finger)
      const key1 = JSON.stringify([show.map((w) => ({ ...w, played: w.players ? 0 : timeAgo(w.played) })), err?.code, !!state, this.joining, bin.length, this.server.name, !!this.server.token, this.me?.admin, q]);
      if (key1 === drawn) return;
      drawn = key1;
      const top = list.scrollTop, focused = (document.activeElement as HTMLElement | null)?.dataset?.k;
      list.innerHTML = '';
      if (state) {
        for (const [i, w] of show.entries()) this.worldRow(list, w, i);
        if (!show.length) this.empty(list, q ? 'No world like that.' : 'There are no worlds here yet. Make the first one!');
        if (bin.length && !q) key(list, `Deleted worlds (${bin.length})`, () => this.binPage(), this.audio, 'small mp-bin', 'trash');
      } else if (err) this.trouble(list, err);
      else for (let i = 0; i < 3; i++) { const r = el('div', 'world-row mp-ghost', list); el('div', 'mp-bar', r); }
      list.scrollTop = top;
      if (focused) (list.querySelector(`[data-k="${CSS.escape(focused)}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
      this.footer(foot, !!state);
    };
    this.refresh = draw;
    draw();
  }

  private footer(foot: HTMLElement, online: boolean): void {
    foot.innerHTML = '';
    const s = this.server;
    const who = key(foot, s.token ? s.name! : 'Sign In', () => (s.token ? this.accountPage() : this.signInPage(() => this.worldsPage())), this.audio, 'small mp-who', 'players');
    who.title = s.token ? `Signed in as ${s.name}${this.me?.admin ? ', an admin of this server' : ''}` : 'Sign in to this server';
    who.disabled = !online && !s.token;
    const make = key(foot, 'New World', () => this.signedIn(() => this.createPage()), this.audio, 'small go mp-new', 'plus');
    const info = this.now.state?.server;
    make.disabled = !online;
    make.classList.toggle('hidden', info?.create === 'admins' && !this.me?.admin);
  }

  private empty(list: HTMLElement, text: string): HTMLElement {
    const box = el('div', 'world-empty', list);
    const c = el('canvas', 'pix', box);
    c.width = 32; c.height = 32;
    c.getContext('2d')!.drawImage(this.h.atlas.icon(B.GRASS), 0, 0);
    el('div', '', box, text);
    return box;
  }

  /** The server didn't answer, or can't be used from here. */
  private trouble(list: HTMLElement, err: ServerSays): void {
    const own = isHome(this.server.address) && !HOME && err.code === 'offline' && navigator.onLine !== false;
    const box = this.empty(list, own ? 'This page has no game server behind it. Add one under Servers, or start your own with "npm run server".' : err.message);
    const row = el('div', 'mp-keys', box);
    if (err.code === 'newer') key(row, 'Reload', () => location.reload(), this.audio, 'go');
    else if (blockedByPage(this.server.address)) key(row, `Open ${shortAddress(this.server.address)}`, () => { location.href = httpUrl(this.server.address, '/'); }, this.audio, 'go');
    else if (own) key(row, 'Add Server', () => this.serverForm(null), this.audio, 'go');
    else key(row, 'Try Again', () => { seen.delete(this.server.address); this.refresh?.(); void this.ask(); }, this.audio, 'go');
    if (!own) key(row, 'Other Servers', () => this.serversPage(), this.audio);
  }

  private worldRow(list: HTMLElement, w: WorldCard, i: number): void {
    const row = el('div', `world-row mp-row${w.players ? ' live' : ''}`, list);
    row.style.setProperty('--i', String(Math.min(8, i)));
    row.tabIndex = 0;
    row.dataset.k = `row ${w.id}`;
    row.setAttribute('role', 'listitem');
    const text = el('div', 'wtext', row);
    const name = el('div', 'wname', text);
    if (w.locked) { const l = icon('lock', 16, 'mp-lock'); l.removeAttribute('aria-hidden'); l.setAttribute('role', 'img'); l.setAttribute('aria-label', 'Needs a password'); l.title = 'Needs a password'; name.appendChild(l); }
    name.appendChild(document.createTextNode(w.name));
    const meta = el('div', 'wmeta', text);
    el('span', `wmode ${w.mode}`, meta, w.mode === 'creative' ? 'Creative' : 'Survival');
    el('span', w.players >= w.max ? 'mp-count full' : w.players ? 'mp-count on' : 'mp-count', meta, `${w.players} / ${w.max}`);
    el('span', '', meta, w.players ? ` ${w.who.join(', ')}` : w.played ? ` played ${timeAgo(w.played)}` : ' new');
    if (w.by) el('div', 'wseed', text, `by ${w.by}`);
    const btns = el('div', 'wbtns', row);
    const more = key(btns, 'More', () => this.worldPage(w), this.audio, 'small', 'more');
    more.title = this.runs(w) ? 'Share, change or delete this world' : 'About this world, and a link for friends';
    more.dataset.k = `more ${w.id}`;
    const j = key(btns, this.joining === w.id ? 'Joining…' : 'Join', () => void this.join(w), this.audio, 'small go play-btn');
    j.dataset.k = `join ${w.id}`;
    j.disabled = !!this.joining;
    row.addEventListener('dblclick', (e) => { if (!(e.target as HTMLElement).closest('button')) void this.join(w); });
    row.addEventListener('keydown', (e) => {
      if (e.target !== row) return;
      if (e.key === 'Enter') { e.preventDefault(); void this.join(w); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); (row.nextElementSibling as HTMLElement | null)?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (row.previousElementSibling as HTMLElement | null)?.focus(); }
    });
  }

  // --- joining ---------------------------------------------------------------------------------------------

  /** Go on once signed in: at once, or after the sign-in page. */
  private signedIn(then: () => void, what = ''): void { if (this.server.token) then(); else this.signInPage(then, what); }

  private async join(w: WorldCard, password?: string): Promise<void> {
    if (this.joining) return;
    const s = this.server;
    if (!s.token || !s.name) { this.signInPage(() => void this.join(w, password), `Join ${w.name}`); return; }
    this.joining = w.id;
    this.say(`Joining ${w.name}…`);
    this.refresh?.();
    let again: (() => void) | null = null;
    try {
      await this.h.join({ address: s.address, world: w.id, name: s.name, token: s.token }, password);
      keepLast(s.address);
      if (s.address && !isHome(s.address)) keepServer(s.address); // (a server from a link is one you know now)
      this.say('');
    } catch (err) {
      const code = err instanceof ServerSays ? err.code : '';
      const msg = (err as Error).message || 'Could not join.';
      if (code === 'auth') { this.forgetToken(); again = () => this.signInPage(() => void this.join(w, password), `Join ${w.name}`, 'Your sign-in has run out. Sign in again.'); }
      else if (code === 'locked') again = () => this.passwordPage(w, password ? msg : '');
      else {
        this.say(msg, 'err');
        if (code === 'gone' || err instanceof Refused) void this.ask();
      }
    } finally { this.joining = ''; }
    if (again) { this.notice = { text: '', tone: '' }; again(); } else this.refresh?.();
  }

  private passwordPage(w: WorldCard, wrong: string): void {
    this.open(w.name, () => this.worldsPage());
    const form = this.form();
    const pw = this.secret(form, 'World password', 'mp-world-password', '', true);
    this.statusLine(form, wrong || `${w.by ? `Ask ${w.by} for it. ` : ''}You only need it once.`, wrong ? 'err' : '');
    const go = key(form, 'Join', () => {
      if (!pw.value) { pw.focus(); return; }
      void this.join(w, pw.value);
    }, this.audio, 'go join-btn');
    this.enter(go, pw);
  }

  // --- signing in -------------------------------------------------------------------------------------------------

  private signInPage(then: () => void, what = '', why = ''): void {
    this.notice = { text: '', tone: '' };
    this.open('Sign In', () => this.worldsPage());
    const s = this.server, form = this.form();
    const name = this.field(form, 'Your name', 'mp-name', { value: s.name, placeholder: 'Pick a name', max: 16 });
    name.autocomplete = 'username';
    name.autocapitalize = 'off';
    const pw = this.secret(form, 'Password', 'mp-password');
    pw.autocomplete = 'current-password';
    let stay = true;
    const keep = el('div', 'mp-remember', form);
    toggle(keep, 'Stay signed in on this device', () => stay, (v) => { stay = v; }, this.audio);
    el('span', '', keep, 'Stay signed in on this device');
    const first = why || `${this.where}: one account for all its worlds. New here? Pick a name and a password.`;
    this.statusLine(form, first, why ? 'err' : '');
    const label = (make: boolean): string => (make ? (what ? `Create Account and ${what}` : 'Create Account') : what ? `Sign In and ${what}` : 'Sign In');
    /** what the name needs, as far as the server has said */
    let told: { name: string; need: NameState } | null = null;
    const typed = (): string => name.value.trim();
    const go = key(form, label(false), () => {
      const as = typed(), need = told?.name === as.toLowerCase() ? told.need : null;
      if (!as) { this.say('Type a name first.', 'err'); name.focus(); return; }
      if (need === 'bad') { name.focus(); return; }
      if (!pw.value) { this.say(need === 'new' ? 'Pick a password first (4 characters or more).' : `Enter the password for ${as}.`, 'err'); pw.focus(); return; }
      if (need === 'new' && passwordProblem(pw.value)) { this.say(passwordProblem(pw.value)!, 'err'); pw.focus(); return; }
      void this.busy(go, 'One moment…', async () => {
        const n = this.page;
        try {
          const me = await signIn(s.address, as, pw.value, need === 'new');
          keepSignIn(s.address, me.name, me.token!, stay);
          if (this.page !== n) return;
          this.server = { ...s, name: me.name, token: me.token };
          this.me = me;
          this.worldsPage();
          then();
        } catch (err) {
          if (this.page !== n) return;
          if (err instanceof ServerSays && err.code === 'new' && need !== 'new') { hear({ need: 'new', name: as }); this.say(err.message, 'good'); return; }
          this.say((err as Error).message, 'err');
          if (err instanceof ServerSays && err.code === 'password') pw.select();
        }
      });
    }, this.audio, 'go join-btn');
    const hear = (r: { need: NameState; name: string; msg?: string }): void => {
      told = { name: typed().toLowerCase(), need: r.need };
      pw.autocomplete = r.need === 'new' ? 'new-password' : 'current-password';
      if (!go.disabled) relabel(go, label(r.need === 'new'));
      if (r.need === 'bad') this.say(r.msg ?? 'That name can\'t be used.', 'err');
      else if (r.need === 'new') this.say(`Nobody is called ${r.name} here yet: this makes the account. Pick a password you will remember.`, 'good');
      else this.say(`Welcome back, ${r.name}.`);
    };
    // look the name up while it is typed, so one form is enough for new and known
    let timer: ReturnType<typeof setTimeout> | null = null;
    const n = this.page;
    const look = (wait: number): void => {
      if (timer) clearTimeout(timer);
      told = null;
      const as = typed();
      if (!as) { this.say(first, why ? 'err' : ''); return; }
      timer = setTimeout(() => {
        void askName(s.address, as).then((r) => { if (this.page === n && typed() === as && !go.disabled) hear(r); }, () => { /* the key asks too */ });
      }, wait);
    };
    name.addEventListener('input', () => look(500));
    if (typed() && !why) look(0);
    this.enter(go, name, pw);
  }

  private accountPage(): void {
    this.open(this.server.name ?? 'Account', () => this.worldsPage());
    const form = this.form();
    const p = el('div', 'mp-text', form);
    el('p', '', p, `You are signed in to ${HOME && isHome(this.server.address) ? 'the Official Server' : this.where}. This account works in all its worlds; what you carry stays in each world.`);
    if (this.me?.admin) el('p', 'mp-good', p, 'You are an admin of this server: you can change and delete every world here. /logout in a world ends that.');
    el('p', '', p, 'To change your password, type /password in a world. If you forget it, an admin of the server can give you a new one.');
    key(form, 'Sign Out', () => {
      void signOut(this.server).catch(() => { /* forgotten here all the same */ });
      this.forgetToken();
      this.worldsPage();
    }, this.audio);
  }

  // --- one world ------------------------------------------------------------------------------------------------------

  private worldPage(w: WorldCard): void {
    this.notice = { text: '', tone: '' };
    this.open(w.name, () => this.worldsPage());
    const form = this.form();
    const p = el('div', 'mp-text', form);
    const line = el('p', '', p);
    el('span', `wmode ${w.mode}`, line, w.mode === 'creative' ? 'Creative' : 'Survival');
    line.appendChild(document.createTextNode(`${w.by ? `Made by ${w.by}. ` : ''}${w.locked ? 'Needs a password. ' : ''}`
      + `${w.players ? `${w.players} of ${w.max} players: ${w.who.join(', ')}${w.players > w.who.length ? ' …' : ''}` : `Nobody is in there right now${w.played ? `, last played ${timeAgo(w.played)}` : ''}. Room for ${w.max}.`}`));
    const row = el('div', 'mp-keys wide', form);
    key(row, 'Copy Link', () => {
      const link = shareLink(this.server.address, w.id, this.now.state?.server.lan);
      void shareUrl(link, w.name).then((r) => {
        if (r === 'copied') this.say(/^https?:\/\/(localhost|127\.)/.test(link) ? 'Link copied. It only works on this computer.' : 'Link copied. It opens this world for your friends.', 'good');
        else if (r === 'no') this.say(link);
      });
    }, this.audio, '', 'link');
    const j = key(row, 'Join', () => {
      void this.busy(j, 'Joining…', () => this.join(w));
    }, this.audio, 'go');
    if (!this.runs(w)) { this.statusLine(form); return; }

    // its creator (or an admin): settings
    const name = this.field(form, 'World name', 'mp-world-name', { value: w.name, max: WORLD_NAME_MAX });
    const pw = this.secret(form, w.locked ? 'New password' : 'Password', 'mp-world-password', w.locked ? 'Leave blank to keep it' : 'None: open to everyone');
    let mode: NetMode = w.mode, max = w.max, unlock = false;
    const a = el('div', 'field', form);
    el('span', 'field-label', a, 'Mode for new players');
    choice<NetMode>(a, 'Mode for new players', [['survival', 'Survival'], ['creative', 'Creative']], () => mode, (v) => { mode = v; }, this.audio);
    const b = el('div', 'field', form);
    el('span', 'field-label', b, 'Most players at once');
    slider(b, 'Most players at once', 1, this.now.state?.server.maxPlayers ?? 16, 1, () => max, (v) => String(v), (v) => { max = v; }, this.audio);
    if (w.locked) {
      const c = el('div', 'mp-remember wide', form);
      toggle(c, 'Remove the password', () => unlock, (v) => { unlock = v; pw.disabled = v; }, this.audio);
      el('span', '', c, 'Remove the password: open to everyone');
    }
    this.statusLine(form);
    const keys = el('div', 'mp-keys wide', form);
    key(keys, 'Delete World', () => this.deletePage(w), this.audio, 'danger', 'trash');
    const save = key(keys, 'Save Changes', () => {
      const bad = worldNameProblem(name.value) ?? (pw.value && !unlock ? passwordProblem(pw.value) : null);
      if (bad) { this.say(bad, 'err'); return; }
      const set = {
        ...(name.value.trim() !== w.name ? { name: name.value } : {}), ...(mode !== w.mode ? { mode } : {}), ...(max !== w.max ? { max } : {}),
        ...(unlock ? { password: null } : pw.value ? { password: pw.value } : {}),
      };
      if (!Object.keys(set).length) { this.say('Nothing to change.'); return; }
      void this.busy(save, 'Saving…', async () => {
        const n = this.page, r = await editWorld(this.server, w.id, set);
        this.changed(r);
        if (this.page !== n) return;
        this.worldsPage();
        this.say('Saved.', 'good');
      });
    }, this.audio, 'go');
    this.enterOnly(save, name, pw);
  }
  /** Enter presses the key, without taking the focus first. */
  private enterOnly(go: HTMLButtonElement, ...fields: HTMLInputElement[]): void {
    for (const f of fields) f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  }

  private deletePage(w: WorldCard): void {
    this.open('Delete World', () => this.worldPage(w));
    const form = this.form(), days = this.now.state?.server.keepDays ?? 7;
    const p = el('div', 'mp-text', form);
    el('p', '', p, `${w.name}, with everything built and everyone's things in it.${w.players ? ` ${w.players === 1 ? 'The player in there has' : `The ${w.players} players in there have`} to leave.` : ''}`);
    el('p', '', p, `You can bring it back for ${days} days. After that it is gone for good.`);
    const name = this.field(form, `Type its name to delete it: ${w.name}`, 'mp-delete-name', { max: 60, wide: true });
    this.statusLine(form);
    const go = key(form, 'Delete World', () => {
      if (!sameWorldName(name.value, w.name)) { this.say('That is not the name of the world.', 'err'); name.focus(); return; }
      void this.busy(go, 'Deleting…', async () => {
        const n = this.page, r = await deleteWorld(this.server, w.id, name.value);
        this.changed(r);
        if (this.page !== n) return;
        this.worldsPage();
        this.say(`${w.name} is deleted. You can bring it back for ${days} days.`, 'good');
      });
    }, this.audio, 'danger mp-delete', 'trash');
    const sync = (): void => { go.disabled = !sameWorldName(name.value, w.name); };
    name.addEventListener('input', sync);
    sync();
    this.enter(go, name);
  }

  private binPage(): void {
    this.open('Deleted Worlds', () => this.worldsPage());
    const list = el('div', 'world-list mp-list', this.card);
    this.statusLine(this.card);
    const draw = (bin: BinnedWorld[]): void => {
      list.innerHTML = '';
      if (!bin.length) this.empty(list, 'Nothing here.');
      for (const w of bin) {
        const row = el('div', 'world-row mp-row', list), text = el('div', 'wtext', row);
        el('div', 'wname', text, w.name);
        const days = Math.max(0, Math.ceil((w.until - Date.now()) / 86_400_000));
        el('div', 'wmeta', text, `${days <= 1 ? 'Gone for good within a day' : `Gone for good in ${days} days`}${w.by && w.by !== this.server.name ? `, by ${w.by}` : ''}`);
        const back = key(el('div', 'wbtns', row), 'Restore', () => void this.busy(back, 'Restoring…', async () => {
          const n = this.page, r = await restoreWorld(this.server, w.id);
          this.changed(r);
          if (this.page !== n) return;
          const now = r.worlds.find((x) => x.id === w.id);
          this.worldsPage();
          this.say(`${now?.name ?? w.name} is back.`, 'good');
        }), this.audio, 'small go play-btn');
      }
    };
    draw(this.me?.bin ?? []);
  }

  // --- a new world -------------------------------------------------------------------------------------------------------

  private createPage(): void {
    this.notice = { text: '', tone: '' };
    this.open('New World', () => this.worldsPage());
    const form = this.form(), info = this.now.state?.server;
    const have = (this.now.state?.worlds ?? []).filter((w) => w.by === this.server.name).length;
    const title = this.field(form, 'World name', 'mp-new-name', { placeholder: `${this.server.name}'s World`.slice(0, WORLD_NAME_MAX), max: WORLD_NAME_MAX });
    const seed = this.field(form, 'Seed', 'mp-new-seed', { placeholder: 'Leave blank for a random one', max: 64 });
    let mode: NetMode = 'survival';
    const pick = el('div', 'mode-pick', form);
    pick.setAttribute('role', 'radiogroup');
    pick.setAttribute('aria-label', 'Game Mode');
    const mk = (m: NetMode, label: string, desc: string, item: number): void => {
      const b = el('button', `mode-card${m === mode ? ' on' : ''}`, pick);
      b.type = 'button';
      const c = el('canvas', 'pix', b);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(this.h.atlas.icon(item), 0, 0);
      const t = el('span', 'mode-text', b);
      el('span', 'mode-name', t, label);
      el('span', 'mode-desc', t, desc);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(m === mode));
      b.onclick = () => {
        this.audio.ensure(); this.audio.ui('tab');
        mode = m;
        for (const x of pick.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }
      };
    };
    mk('survival', 'Survival', 'Gather, craft and survive the nights together.', I.IRON_PICK);
    mk('creative', 'Creative', 'Every block and free flight for everyone.', B.GRASS);
    const pw = this.secret(form, 'Password (optional)', 'mp-new-password', 'None: everyone on this server can join', true);
    this.statusLine(form, `You run it: you can kick, ban, set the time and change its settings.${info && info.each < 20 && !this.me?.admin ? ` ${have} of your ${info.each} worlds used.` : ''}`);
    const go = key(form, 'Create World', () => {
      const name = title.value.trim() || title.placeholder;
      const bad = worldNameProblem(name) ?? (pw.value ? passwordProblem(pw.value) : null);
      if (bad) { this.say(bad, 'err'); return; }
      void this.busy(go, 'Creating…', async () => {
        const n = this.page;
        const r = await createWorld(this.server, { title: name, mode, ...(seed.value.trim() ? { seed: seed.value.trim() } : {}), ...(pw.value ? { password: pw.value } : {}) });
        this.changed(r);
        this.audio.ui('created');
        if (this.page !== n) return;
        this.worldsPage();
        const w = r.worlds.find((x) => x.id === r.id);
        if (w) void this.join(w);
      });
    }, this.audio, 'go create-btn');
    this.enterOnly(go, title, seed, pw);
  }

  // --- servers ---------------------------------------------------------------------------------------------------------------

  private serversPage(): void {
    const { head } = this.open('Servers', () => this.worldsPage());
    key(head, 'Add', () => this.serverForm(null), this.audio, 'small go mp-add', 'plus').title = 'Add a server';
    const list = el('div', 'world-list mp-list', this.card);
    list.setAttribute('role', 'list');
    const all = knownServers();
    if (!all.some((s) => s.address === this.server.address)) all.push(this.server); // (one from a link)
    const draw = (): void => {
      list.innerHTML = '';
      all.forEach((s, i) => {
        const { state, err } = seen.get(s.address) ?? {};
        const home = isHome(s.address), on = s.address === this.server.address;
        const row = el('div', `world-row mp-row${on ? ' live' : ''}`, list);
        row.style.setProperty('--i', String(Math.min(8, i)));
        row.setAttribute('role', 'listitem');
        el('i', `mp-dot ${state ? 'on' : err ? 'off' : 'wait'}`, row);
        const text = el('div', 'wtext', row);
        el('div', 'wname', text, s.label || (home ? (HOME ? 'Official Server' : 'This Server') : shortAddress(s.address)));
        const online = state?.worlds.reduce((n, w) => n + w.players, 0) ?? 0;
        el('div', `wmeta${err ? ' mp-bad' : ''}`, text, state ? `${online} online, ${state.worlds.length} world${state.worlds.length === 1 ? '' : 's'}, ${state.ms} ms` : err ? (err.code === 'old' ? 'Needs an update' : err.code === 'newer' ? 'Newer than this page: reload' : err.code === 'mixed' ? 'Plays on its own page' : 'Not reachable') : 'Checking…');
        if (s.label || home) el('div', 'wseed', text, shortAddress(s.address));
        const btns = el('div', 'wbtns', row);
        if (!home) key(btns, 'Edit', () => this.serverForm(s), this.audio, 'small', 'more').title = 'Rename or remove this server';
        const choose = (): void => { this.choose(s); };
        key(btns, on ? 'Chosen' : 'Choose', choose, this.audio, `small play-btn${on ? '' : ' go'}`);
        row.addEventListener('dblclick', (e) => { if (!(e.target as HTMLElement).closest('button')) choose(); });
      });
    };
    this.refresh = draw;
    draw();
    for (const s of all) if (s.address !== this.server.address) void this.ask(s.address);
  }

  private choose(s: KnownServer): void {
    this.server = knownServer(s.address) ?? s;
    this.me = null;
    this.notice = { text: '', tone: '' };
    keepLast(s.address);
    this.worldsPage();
    void this.ask();
    void this.askMine();
  }

  /** Add a server, or rename / remove one. */
  private serverForm(s: KnownServer | null): void {
    this.open(s ? 'Edit Server' : 'Add Server', () => this.serversPage());
    const form = this.form();
    const addr = this.field(form, 'Address', 'mp-address', { value: s?.address, placeholder: '192.168.1.23 or play.example.com', wide: true });
    addr.inputMode = 'url'; addr.autocapitalize = 'off';
    const label = this.field(form, 'Name (optional)', 'mp-label', { value: s?.label, placeholder: 'What you call it', max: 24, wide: true });
    this.statusLine(form, s ? '' : 'Whoever runs the server can tell you its address: it is printed when the server starts.');
    const keys = el('div', 'mp-keys wide', form);
    if (s) {
      key(keys, 'Remove', () => this.h.confirm(`Remove ${s.label || shortAddress(s.address)} from your list?`, () => {
        forgetServer(s.address);
        seen.delete(s.address);
        if (this.server.address === s.address) this.server = knownServers()[0];
        this.serversPage();
        void this.ask();
        void this.askMine();
      }, { title: 'Remove Server', yes: 'Remove', detail: 'Its worlds stay where they are. You can add it again at any time.' }), this.audio, 'danger', 'trash');
    }
    const go = key(keys, s ? 'Save' : 'Add', () => {
      const address = addr.value.trim();
      try { if (!address) throw new Error(); serverUrl(address); } catch { this.say('That does not look like a server address.', 'err'); addr.focus(); return; }
      const other = knownServer(address);
      if (other && other.address !== s?.address) { this.say('That server is in your list already.', 'err'); return; }
      if (s && address !== s.address) forgetServer(s.address); // (a sign-in belongs to its address)
      keepServer(address, { label: label.value.trim() || undefined });
      this.choose({ address });
    }, this.audio, 'go');
    this.enter(go, addr, label);
  }
}
