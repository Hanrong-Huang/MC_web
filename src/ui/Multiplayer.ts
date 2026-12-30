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
  BAD_ADDRESS, HOME, ServerSays, askMe, askName, askWorlds, blockedByPage, createWorld, deleteWorld, editWorld, forgetServer, httpUrl, isHome, keepLast, keepServer,
  keepSignIn, knownServer, knownServers, lastServer, linked, restoreWorld, serverUrl, shareLink, shortAddress, signIn, signOut, wordsOf,
  type KnownServer, type ServerState,
} from '../net/servers';
import { PASSWORD_MAX, PASSWORD_MIN, WORLD_NAME_MAX, agoText, modeName, passwordProblem, sameWorldName, worldNameProblem, type BinnedWorld, type Me, type NameState, type NetMode, type WorldCard, type WorldsChanged } from '../net/protocol';
import { getLang, m, msg, onLang, put, putAttr, typed, type Text } from '../i18n';
import { choice, el, key, relabel, slider, tip, toggle, txt } from './dom';
import { shareUrl } from './download';
import { icon } from './icons';
import { passwordInput } from './PasswordBox';

export interface MultiplayerHost {
  atlas: Atlas;
  audio: AudioEngine;
  join: (to: JoinTo, password?: string) => Promise<void>;
  confirm: (message: Text, yes: () => void, opts: { title: Text; yes: Text; detail: Text }) => void;
  /** why the last multiplayer game ended */
  notice: Text;
}

/** the list is asked for again this often while it is in front ... */
const AGAIN_MS = 20_000;
/** ... until nobody has touched the card for this long */
const IDLE_MS = 5 * 60_000;

const SIGNED_OUT = m('Your sign-in has run out. Sign in again.');
type Tone = '' | 'err' | 'good';
/** What a server answered last (this visit). */
interface Seen { state?: ServerState; err?: ServerSays }
const seen = new Map<string, Seen>();
let openedLink = false;

export class MultiplayerCard {
  private audio: AudioEngine;
  private server: KnownServer;
  private me: Me | null = null;
  private notice: { text: Text; tone: Tone };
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
    // (single texts change by themselves; lists are drawn again)
    const off = onLang(() => { if (card.isConnected) this.refresh?.(); else off(); });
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
  private get where(): Text { return this.nameOf(this.server); }
  private nameOf(s: KnownServer): Text { return s.label ? typed(s.label) : isHome(s.address) ? m(HOME ? 'Official Server' : 'This Server') : typed(shortAddress(s.address)); }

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
    if (w) this.worldPage(w); else this.tell('The world in that link is not here any more.', 'err');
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
  private open(title: Text, up: (() => void) | null): { head: HTMLElement; n: number } {
    this.card.innerHTML = '';
    this.refresh = null;
    this.status = null;
    this.back = up;
    const head = el('div', 'card-head', this.card);
    if (up) {
      putAttr(key(head, 'Back', up, this.audio, 'small mp-back', 'undo'), 'title', 'Back');
    }
    txt('h2', 'panel-title', head, title);
    return { head, n: ++this.page };
  }

  private form(): HTMLElement { return el('div', 'card-form', this.card); }
  private statusLine(parent: HTMLElement, text: Text = '', tone: Tone = ''): void {
    this.status = el('div', 'mp-status', parent);
    this.status.setAttribute('role', 'status');
    this.tell(text, tone);
  }

  /** Say something on the page in front. */
  private tell(text: Text, tone: Tone = ''): void {
    if (!this.status) { this.notice = { text, tone }; this.refresh?.(); return; }
    put(this.status, text);
    this.status.classList.toggle('err', tone === 'err');
    this.status.classList.toggle('good', tone === 'good');
  }

  private field(form: HTMLElement, label: Text, id: string, o: { value?: string; placeholder?: Text; max?: number; wide?: boolean } = {}): HTMLInputElement {
    const box = el('div', `field${o.wide ? ' wide' : ''}`, form);
    const l = txt('label', 'field-label', box, label);
    const i = el('input', 'menu-input', box);
    i.type = 'text'; i.id = id; l.htmlFor = id;
    i.autocomplete = 'off'; i.spellcheck = false;
    i.value = o.value ?? '';
    if (o.placeholder) putAttr(i, 'placeholder', o.placeholder);
    if (o.max) i.maxLength = o.max;
    return i;
  }
  private secret(form: HTMLElement, label: Text, id: string, placeholder: Text = '', wide = false): HTMLInputElement {
    const box = el('div', `field${wide ? ' wide' : ''}`, form);
    const l = txt('label', 'field-label', box, label);
    const i = passwordInput(box, id, this.audio);
    l.htmlFor = id; i.maxLength = PASSWORD_MAX;
    if (placeholder) putAttr(i, 'placeholder', placeholder);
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

  /** Run a request with its key held down (`text` on it, `was` again afterwards); what goes wrong is said on the page. */
  private async busy(k: HTMLButtonElement, text: Text, was: () => Text, run: () => Promise<void>): Promise<void> {
    if (k.disabled) return;
    const n = this.page;
    k.disabled = true;
    relabel(k, text);
    try { await run(); } catch (err) {
      if (this.page !== n) return;
      if (err instanceof ServerSays && err.code === 'auth') { this.forgetToken(); this.signInPage(() => this.worldsPage(), undefined, SIGNED_OUT); return; }
      this.tell(wordsOf(err), 'err');
    } finally {
      k.disabled = false;
      relabel(k, was());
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
    const again = tip(key(head, 'Refresh', () => { again.classList.add('busy'); void this.ask().finally(() => again.classList.remove('busy')); void this.askMine(); }, this.audio, 'small mp-icon', 'refresh'), 'Refresh');
    const note = el('div', 'mp-note hidden', this.card);
    note.setAttribute('role', 'status');
    const find = el('input', 'menu-input mp-find hidden', this.card);
    find.type = 'search'; find.autocomplete = 'off';
    putAttr(putAttr(find, 'placeholder', 'Find a world or a player'), 'aria-label', 'Find a world or a player');
    const list = el('div', 'world-list mp-list', this.card);
    list.setAttribute('role', 'list');
    const foot = el('div', 'mp-foot', this.card);
    let drawn = '';
    find.addEventListener('input', () => { drawn = ''; draw(); });

    const draw = (): void => {
      const { state, err } = this.now;
      dot.className = `mp-dot ${state ? 'on' : err ? 'off' : 'wait'}`;
      put(text, this.where);
      tip(pick, m(state ? '{server}: answers in {n} ms. Press to choose another server.' : err ? '{server}: not available. Press to choose another server.'
        : '{server}: checking. Press to choose another server.', { server: this.where, n: state?.ms ?? 0 }));
      note.classList.toggle('hidden', !this.notice.text);
      note.classList.toggle('err', this.notice.tone === 'err');
      note.classList.toggle('good', this.notice.tone === 'good');
      if (note.textContent !== msg(this.notice.text)) put(note, this.notice.text);
      const all = state?.worlds ?? [];
      find.classList.toggle('hidden', all.length <= 8);
      const q = all.length > 8 ? find.value.trim().toLowerCase() : '';
      const show = q ? all.filter((w) => `${w.name}\n${w.by}\n${w.who.join('\n')}`.toLowerCase().includes(q)) : all;
      const bin = this.me?.bin ?? [];
      // (only what really changed is drawn again: nothing jumps under a finger)
      const key1 = JSON.stringify([getLang(), show.map((w) => ({ ...w, played: w.players ? 0 : agoText(Date.now() - w.played) })), err?.code, !!state, this.joining, bin.length, this.server.name, !!this.server.token, this.me?.admin, q]);
      if (key1 === drawn) return;
      drawn = key1;
      const top = list.scrollTop, focused = (document.activeElement as HTMLElement | null)?.dataset?.k;
      list.innerHTML = '';
      if (state) {
        for (const [i, w] of show.entries()) this.worldRow(list, w, i);
        if (!show.length) this.empty(list, m(q ? 'No world like that.' : 'There are no worlds here yet. Make the first one!'));
        if (bin.length && !q) key(list, m('Deleted worlds ({n})', { n: bin.length }), () => this.binPage(), this.audio, 'small mp-bin', 'trash');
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
    const who = key(foot, s.token ? typed(s.name!) : 'Sign In', () => (s.token ? this.accountPage() : this.signInPage(() => this.worldsPage())), this.audio, 'small mp-who', 'players');
    putAttr(who, 'title', s.token ? m(this.me?.admin ? 'Signed in as {name}, an admin of this server' : 'Signed in as {name}', { name: s.name ?? '' }) : m('Sign in to this server'));
    who.disabled = !online && !s.token;
    const make = key(foot, 'New World', () => this.signedIn(() => this.createPage()), this.audio, 'small go mp-new', 'plus');
    const info = this.now.state?.server;
    make.disabled = !online;
    make.classList.toggle('hidden', info?.create === 'admins' && !this.me?.admin);
  }

  private empty(list: HTMLElement, text: Text): HTMLElement {
    const box = el('div', 'world-empty', list);
    const c = el('canvas', 'pix', box);
    c.width = 32; c.height = 32;
    c.getContext('2d')!.drawImage(this.h.atlas.icon(B.GRASS), 0, 0);
    txt('div', '', box, text);
    return box;
  }

  /** The server didn't answer, or can't be used from here. */
  private trouble(list: HTMLElement, err: ServerSays): void {
    const own = isHome(this.server.address) && !HOME && err.code === 'offline' && navigator.onLine !== false;
    const box = this.empty(list, own ? m('This page has no game server behind it. Add one under Servers, or start your own with "npm run server".') : err.says);
    const row = el('div', 'mp-keys', box);
    if (err.code === 'newer') key(row, 'Reload', () => location.reload(), this.audio, 'go');
    else if (blockedByPage(this.server.address)) key(row, m('Open {address}', { address: shortAddress(this.server.address) }), () => { location.href = httpUrl(this.server.address, '/'); }, this.audio, 'go');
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
    if (w.locked) { const l = icon('lock', 16, 'mp-lock'); l.removeAttribute('aria-hidden'); l.setAttribute('role', 'img'); tip(l, 'Needs a password'); name.appendChild(l); }
    name.appendChild(document.createTextNode(w.name));
    const meta = el('div', 'wmeta', text);
    txt('span', `wmode ${w.mode}`, meta, modeName(w.mode));
    el('span', w.players >= w.max ? 'mp-count full' : w.players ? 'mp-count on' : 'mp-count', meta, `${w.players} / ${w.max}`);
    meta.append(' ');
    txt('span', '', meta, w.players ? { t: '{who}', v: { who: w.who } } : w.played ? m('played {when}', { when: agoText(Date.now() - w.played) }) : m('new##world'));
    if (w.by) txt('div', 'wseed', text, m('by {name}', { name: w.by }));
    const btns = el('div', 'wbtns', row);
    const more = key(btns, 'More', () => this.worldPage(w), this.audio, 'small', 'more');
    putAttr(more, 'title', this.runs(w) ? 'Share, change or delete this world' : 'About this world, and a link for friends');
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
  private signedIn(then: () => void): void { if (this.server.token) then(); else this.signInPage(then); }

  private async join(w: WorldCard, password?: string): Promise<void> {
    if (this.joining) return;
    const s = this.server;
    if (!s.token || !s.name) { this.signInPage(() => void this.join(w, password), w.name); return; }
    this.joining = w.id;
    this.tell(m('Joining {world}…', { world: w.name }));
    this.refresh?.();
    let again: (() => void) | null = null;
    try {
      await this.h.join({ address: s.address, world: w.id, name: s.name, token: s.token }, password);
      keepLast(s.address);
      if (s.address && !isHome(s.address)) keepServer(s.address); // (a server from a link is one you know now)
      this.tell('');
    } catch (err) {
      const code = err instanceof ServerSays ? err.code : '';
      if (code === 'auth') { this.forgetToken(); again = () => this.signInPage(() => void this.join(w, password), w.name, SIGNED_OUT); }
      else if (code === 'locked') again = () => this.passwordPage(w, password ? wordsOf(err) : '');
      else {
        this.tell(wordsOf(err), 'err');
        if (code === 'gone' || err instanceof Refused) void this.ask();
      }
    } finally { this.joining = ''; }
    if (again) { this.notice = { text: '', tone: '' }; again(); } else this.refresh?.();
  }

  private passwordPage(w: WorldCard, wrong: Text): void {
    this.open(typed(w.name), () => this.worldsPage());
    const form = this.form();
    const pw = this.secret(form, 'World password', 'mp-world-password', '', true);
    this.statusLine(form, wrong || (w.by ? m('Ask {name} for it. You only need it once.', { name: w.by }) : m('You only need it once.')), wrong ? 'err' : '');
    const go = key(form, 'Join', () => {
      if (!pw.value) { pw.focus(); return; }
      void this.join(w, pw.value);
    }, this.audio, 'go join-btn');
    this.enter(go, pw);
  }

  // --- signing in -------------------------------------------------------------------------------------------------

  /** `world` = the world this is for, `why` = what went wrong before. */
  private signInPage(then: () => void, world?: string, why: Text = ''): void {
    this.notice = { text: '', tone: '' };
    this.open('Sign In', () => this.worldsPage());
    const s = this.server, form = this.form();
    const name = this.field(form, 'Your name', 'mp-name', { value: s.name, placeholder: m('Pick a name'), max: 16 });
    name.autocomplete = 'username';
    name.autocapitalize = 'off';
    const pw = this.secret(form, 'Password', 'mp-password');
    pw.autocomplete = 'current-password';
    let stay = true;
    const keep = el('div', 'mp-remember', form);
    toggle(keep, 'Stay signed in on this device', () => stay, (v) => { stay = v; }, this.audio);
    txt('span', '', keep, 'Stay signed in on this device');
    const first = why || m('{server}: one account for all its worlds. New here? Pick a name and a password.', { server: this.where });
    this.statusLine(form, first, why ? 'err' : '');
    const label = (make: boolean): Text => (world ? m(make ? 'Create Account and Join {world}' : 'Sign In and Join {world}', { world }) : m(make ? 'Create Account' : 'Sign In'));
    /** what the name needs, as far as the server has said */
    let told: { name: string; need: NameState } | null = null;
    const typed = (): string => name.value.trim();
    const go = key(form, label(false), () => {
      const as = typed(), need = told?.name === as.toLowerCase() ? told.need : null;
      if (!as) { this.tell('Type a name first.', 'err'); name.focus(); return; }
      if (need === 'bad') { name.focus(); return; }
      if (!pw.value) { this.tell(need === 'new' ? m('Pick a password first ({n} characters or more).', { n: PASSWORD_MIN }) : m('Enter the password for {name}.', { name: as }), 'err'); pw.focus(); return; }
      const weak = need === 'new' ? passwordProblem(pw.value) : null;
      if (weak) { this.tell(weak, 'err'); pw.focus(); return; }
      void this.busy(go, 'One moment…', () => label(told?.need === 'new'), async () => {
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
          if (err instanceof ServerSays && err.code === 'new' && need !== 'new') { hear({ need: 'new', name: as }); this.tell(err.says, 'good'); return; }
          this.tell(wordsOf(err), 'err');
          if (err instanceof ServerSays && err.code === 'password') pw.select();
        }
      });
    }, this.audio, 'go join-btn');
    const hear = (r: { need: NameState; name: string; msg?: Text }): void => {
      told = { name: typed().toLowerCase(), need: r.need };
      pw.autocomplete = r.need === 'new' ? 'new-password' : 'current-password';
      if (!go.disabled) relabel(go, label(r.need === 'new'));
      if (r.need === 'bad') this.tell(r.msg ?? m('That name can\'t be used.'), 'err');
      else if (r.need === 'new') this.tell(m('Nobody is called {name} here yet: this makes the account. Pick a password you will remember.', { name: r.name }), 'good');
      else this.tell(m('Welcome back, {name}.', { name: r.name }));
    };
    // look the name up while it is typed, so one form is enough for new and known
    let timer: ReturnType<typeof setTimeout> | null = null;
    const n = this.page;
    const look = (wait: number): void => {
      if (timer) clearTimeout(timer);
      told = null;
      const as = typed();
      if (!as) { this.tell(first, why ? 'err' : ''); return; }
      timer = setTimeout(() => {
        void askName(s.address, as).then((r) => { if (this.page === n && typed() === as && !go.disabled) hear(r); }, () => { /* the key asks too */ });
      }, wait);
    };
    name.addEventListener('input', () => look(500));
    if (typed() && !why) look(0);
    this.enter(go, name, pw);
  }

  private accountPage(): void {
    this.open(this.server.name ? typed(this.server.name) : 'Account', () => this.worldsPage());
    const form = this.form();
    const p = el('div', 'mp-text', form);
    txt('p', '', p, m('You are signed in to {server}. This account works in all its worlds; what you carry stays in each world.', { server: HOME && isHome(this.server.address) ? m('the Official Server') : this.where }));
    if (this.me?.admin) txt('p', 'mp-good', p, 'You are an admin of this server: you can change and delete every world here. /logout in a world ends that.');
    txt('p', '', p, 'To change your password, type /password in a world. If you forget it, an admin of the server can give you a new one.');
    key(form, 'Sign Out', () => {
      void signOut(this.server).catch(() => { /* forgotten here all the same */ });
      this.forgetToken();
      this.worldsPage();
    }, this.audio);
  }

  // --- one world ------------------------------------------------------------------------------------------------------

  private worldPage(w: WorldCard): void {
    this.notice = { text: '', tone: '' };
    this.open(typed(w.name), () => this.worldsPage());
    const form = this.form();
    const p = el('div', 'mp-text', form);
    const line = el('p', '', p);
    txt('span', `wmode ${w.mode}`, line, modeName(w.mode));
    const say = (text: Text): void => { line.appendChild(document.createTextNode(' ')); txt('span', '', line, text); };
    if (w.by) say(m('Made by {name}.', { name: w.by }));
    if (w.locked) say(m('Needs a password.'));
    if (w.players) say(m('{n} of {most} players: {list}', { n: w.players, most: w.max, list: w.players > w.who.length ? [...w.who, '…'] : w.who }));
    else {
      say(w.played ? m('Nobody is in there right now, last played {when}.', { when: agoText(Date.now() - w.played) }) : m('Nobody is in there right now.'));
      say(m('Room for {n}.', { n: w.max }));
    }
    const row = el('div', 'mp-keys wide', form);
    key(row, 'Copy Link', () => {
      const link = shareLink(this.server.address, w.id, this.now.state?.server.lan);
      void shareUrl(link, w.name).then((r) => {
        if (r === 'copied') this.tell(/^https?:\/\/(localhost|127\.)/.test(link) ? 'Link copied. It only works on this computer.' : 'Link copied. It opens this world for your friends.', 'good');
        else if (r === 'no') this.tell(typed(link));
      });
    }, this.audio, '', 'link');
    const j = key(row, 'Join', () => {
      void this.busy(j, 'Joining…', () => 'Join', () => this.join(w));
    }, this.audio, 'go');
    if (!this.runs(w)) { this.statusLine(form); return; }

    // its creator (or an admin): settings
    const name = this.field(form, 'World name', 'mp-world-name', { value: w.name, max: WORLD_NAME_MAX });
    const pw = this.secret(form, w.locked ? 'New password' : 'Password', 'mp-world-password', w.locked ? 'Leave blank to keep it' : 'None: open to everyone');
    let mode: NetMode = w.mode, max = w.max, unlock = false;
    const a = el('div', 'field', form);
    txt('span', 'field-label', a, 'Mode for new players');
    choice<NetMode>(a, 'Mode for new players', [['survival', 'Survival'], ['creative', 'Creative']], () => mode, (v) => { mode = v; }, this.audio);
    const b = el('div', 'field', form);
    txt('span', 'field-label', b, 'Most players at once');
    slider(b, 'Most players at once', 1, this.now.state?.server.maxPlayers ?? 16, 1, () => max, (v) => String(v), (v) => { max = v; }, this.audio);
    if (w.locked) {
      const c = el('div', 'mp-remember wide', form);
      toggle(c, 'Remove the password', () => unlock, (v) => { unlock = v; pw.disabled = v; }, this.audio);
      txt('span', '', c, 'Remove the password: open to everyone');
    }
    this.statusLine(form);
    const keys = el('div', 'mp-keys wide', form);
    key(keys, 'Delete World', () => this.deletePage(w), this.audio, 'danger', 'trash');
    const save = key(keys, 'Save Changes', () => {
      const bad = worldNameProblem(name.value) ?? (pw.value && !unlock ? passwordProblem(pw.value) : null);
      if (bad) { this.tell(bad, 'err'); return; }
      const set = {
        ...(name.value.trim() !== w.name ? { name: name.value } : {}), ...(mode !== w.mode ? { mode } : {}), ...(max !== w.max ? { max } : {}),
        ...(unlock ? { password: null } : pw.value ? { password: pw.value } : {}),
      };
      if (!Object.keys(set).length) { this.tell('Nothing to change.'); return; }
      void this.busy(save, 'Saving…', () => 'Save Changes', async () => {
        const n = this.page, r = await editWorld(this.server, w.id, set);
        this.changed(r);
        if (this.page !== n) return;
        this.worldsPage();
        this.tell('Saved.', 'good');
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
    txt('p', '', p, m('{world}, with everything built and everyone\'s things in it.', { world: w.name }));
    if (w.players) txt('p', '', p, m(w.players === 1 ? 'The player in there has to leave.' : 'The {n} players in there have to leave.', { n: w.players }));
    txt('p', '', p, m('You can bring it back for {n} days. After that it is gone for good.', { n: days }));
    const name = this.field(form, m('Type its name to delete it: {world}', { world: w.name }), 'mp-delete-name', { max: 60, wide: true });
    this.statusLine(form);
    const go = key(form, 'Delete World', () => {
      if (!sameWorldName(name.value, w.name)) { this.tell('That is not the name of the world.', 'err'); name.focus(); return; }
      void this.busy(go, 'Deleting…', () => 'Delete World', async () => {
        const n = this.page, r = await deleteWorld(this.server, w.id, name.value);
        this.changed(r);
        if (this.page !== n) return;
        this.worldsPage();
        this.tell(m('{world} is deleted. You can bring it back for {n} days.', { world: w.name, n: days }), 'good');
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
        const days = Math.max(0, Math.ceil((w.until - Date.now()) / 86_400_000)), meta = el('div', 'wmeta', text);
        const when = m(days <= 1 ? 'Gone for good within a day' : 'Gone for good in {n} days', { n: days });
        put(meta, w.by && w.by !== this.server.name ? m('{when}, by {name}', { when, name: w.by }) : when);
        const back = key(el('div', 'wbtns', row), 'Restore', () => void this.busy(back, 'Restoring…', () => 'Restore', async () => {
          const n = this.page, r = await restoreWorld(this.server, w.id);
          this.changed(r);
          if (this.page !== n) return;
          const now = r.worlds.find((x) => x.id === w.id);
          this.worldsPage();
          this.tell(m('{world} is back.', { world: now?.name ?? w.name }), 'good');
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
    const title = this.field(form, 'World name', 'mp-new-name', { placeholder: m('{name}\'s World', { name: this.server.name ?? '' }), max: WORLD_NAME_MAX });
    const seed = this.field(form, 'Seed', 'mp-new-seed', { placeholder: m('Leave blank for a random one'), max: 64 });
    let mode: NetMode = 'survival';
    const pick = el('div', 'mode-pick', form);
    pick.setAttribute('role', 'radiogroup');
    putAttr(pick, 'aria-label', 'Game Mode');
    const mk = (to: NetMode, desc: Text, item: number): void => {
      const b = el('button', `mode-card${to === mode ? ' on' : ''}`, pick);
      b.type = 'button';
      const c = el('canvas', 'pix', b);
      c.width = 32; c.height = 32;
      c.getContext('2d')!.drawImage(this.h.atlas.icon(item), 0, 0);
      const t = el('span', 'mode-text', b);
      txt('span', 'mode-name', t, modeName(to));
      txt('span', 'mode-desc', t, desc);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(to === mode));
      b.onclick = () => {
        this.audio.ensure(); this.audio.ui('tab');
        mode = to;
        for (const x of pick.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }
      };
    };
    mk('survival', m('Gather, craft and survive the nights together.'), I.IRON_PICK);
    mk('creative', m('Every block and free flight for everyone.'), B.GRASS);
    const pw = this.secret(form, 'Password (optional)', 'mp-new-password', 'None: everyone on this server can join', true);
    this.statusLine(form, info && info.each < 20 && !this.me?.admin
      ? m('You run it: you can kick, ban, set the time and change its settings. {n} of your {most} worlds used.', { n: have, most: info.each })
      : m('You run it: you can kick, ban, set the time and change its settings.'));
    const go = key(form, 'Create World', () => {
      const name = title.value.trim() || title.placeholder;
      const bad = worldNameProblem(name) ?? (pw.value ? passwordProblem(pw.value) : null);
      if (bad) { this.tell(bad, 'err'); return; }
      void this.busy(go, 'Creating…', () => 'Create World', async () => {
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
    putAttr(key(head, 'Add', () => this.serverForm(null), this.audio, 'small go mp-add', 'plus'), 'title', 'Add a server');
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
        txt('div', 'wname', text, this.nameOf(s));
        const online = state?.worlds.reduce((n, w) => n + w.players, 0) ?? 0;
        txt('div', `wmeta${err ? ' mp-bad' : ''}`, text, state ? m(state.worlds.length === 1 ? '{online} online, {n} world, {ms} ms' : '{online} online, {n} worlds, {ms} ms', { online, n: state.worlds.length, ms: state.ms })
          : m(!err ? 'Checking…' : err.code === 'old' ? 'Needs an update' : err.code === 'newer' ? 'Newer than this page: reload' : err.code === 'mixed' ? 'Plays on its own page' : 'Not reachable'));
        if (s.label || home) el('div', 'wseed', text, shortAddress(s.address));
        const btns = el('div', 'wbtns', row);
        if (!home) putAttr(key(btns, 'Edit', () => this.serverForm(s), this.audio, 'small', 'more'), 'title', 'Rename or remove this server');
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
    const addr = this.field(form, 'Address', 'mp-address', { value: s?.address, placeholder: m('192.168.1.23 or play.example.com'), wide: true });
    addr.inputMode = 'url'; addr.autocapitalize = 'off';
    const label = this.field(form, 'Name (optional)', 'mp-label', { value: s?.label, placeholder: m('What you call it'), max: 24, wide: true });
    this.statusLine(form, s ? '' : 'Whoever runs the server can tell you its address: it is printed when the server starts.');
    const keys = el('div', 'mp-keys wide', form);
    if (s) {
      key(keys, 'Remove', () => this.h.confirm(m('Remove {server} from your list?', { server: this.nameOf(s) }), () => {
        forgetServer(s.address);
        seen.delete(s.address);
        if (this.server.address === s.address) this.server = knownServers()[0];
        this.serversPage();
        void this.ask();
        void this.askMine();
      }, { title: m('Remove Server'), yes: m('Remove'), detail: m('Its worlds stay where they are. You can add it again at any time.') }), this.audio, 'danger', 'trash');
    }
    const go = key(keys, s ? 'Save' : 'Add', () => {
      const address = addr.value.trim();
      try { if (!address) throw new Error(); serverUrl(address); } catch { this.tell(BAD_ADDRESS, 'err'); addr.focus(); return; }
      const other = knownServer(address);
      if (other && other.address !== s?.address) { this.tell('That server is in your list already.', 'err'); return; }
      if (s && address !== s.address) forgetServer(s.address); // (a sign-in belongs to its address)
      keepServer(address, { label: label.value.trim() || undefined });
      this.choose({ address });
    }, this.audio, 'go');
    this.enter(go, addr, label);
  }
}
