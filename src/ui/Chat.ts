// Chat + player list overlays (multiplayer, but chat also echoes locally in
// single player). The log sits bottom-left above the hotbar: new lines show
// for 10 s then fade; while the chat is open the whole recent history shows
// and a text line takes the keyboard. The player list is shown while the
// player-list key is held. While a command is typed, ChatSuggest offers what
// could come next.

import { setStyle } from './frameDom';
import { put, putAttr, type Text } from '../i18n';
import type { SuggestData } from '../net/commands';
import { ChatSuggest } from './ChatSuggest';
import { el, tip } from './dom';
import { hudStack } from './hudStack';

/** Lines with a password in them: sent, but never kept or shown. */
const SECRET = /^\/(login|password|passwd|register)\b/i;

interface Line { el: HTMLElement; t: number }

export interface ListRow { name: string; you?: boolean; note?: string }

export class Chat {
  private root: HTMLElement;
  private log: HTMLElement;
  private inputWrap: HTMLElement;
  private input: HTMLInputElement;
  private lines: Line[] = [];
  private list: HTMLElement;
  private history: string[] = [];
  private histIdx = -1;
  /** what was in the line before going back through the history */
  private draft = '';
  private suggest: ChatSuggest;
  /** what the suggestions pick from (set by the game when the chat opens) */
  suggestData: (() => SuggestData) | null = null;
  private onSend: ((text: string) => void) | null = null;
  private onClose: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'chat-root', hudStack(parent, 'side'));
    this.log = el('div', 'chat-log', this.root);
    this.log.setAttribute('role', 'log');
    this.log.setAttribute('aria-live', 'polite');
    const inputWrap = this.inputWrap = el('div', 'chat-input hidden');
    this.input = el('input', '', this.inputWrap);
    this.suggest = new ChatSuggest(this.root, this.input);
    this.root.appendChild(inputWrap);
    this.input.type = 'text';
    this.input.maxLength = 256;
    putAttr(this.input, 'placeholder', 'Say something, or / for commands');
    putAttr(this.input, 'aria-label', 'Chat message');
    // send / close buttons: a phone keyboard has no Esc (and Enter may say "Go")
    const send = el('button', 'chat-btn chat-send', this.inputWrap);
    send.type = 'button'; send.textContent = '➤'; tip(send, 'Send');
    send.addEventListener('pointerdown', (e) => { e.preventDefault(); this.submit(); });
    const x = el('button', 'chat-btn chat-close', this.inputWrap);
    x.type = 'button'; x.textContent = '✕'; tip(x, 'Close chat');
    x.addEventListener('pointerdown', (e) => { e.preventDefault(); this.close(); });
    this.input.enterKeyHint = 'send';
    this.input.autocomplete = 'off'; this.input.autocapitalize = 'sentences';
    this.input.addEventListener('input', () => { this.histIdx = -1; this.suggest.refresh(); });
    // phones: "/" is two taps away on their keyboards
    const slash = el('button', 'chat-btn chat-slash');
    slash.type = 'button'; slash.textContent = '/'; tip(slash, 'Commands');
    slash.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.value = this.input.value.startsWith('/') ? '' : '/';
      this.histIdx = -1;
      this.input.focus({ preventScroll: true });
      this.suggest.refresh();
    });
    this.inputWrap.prepend(slash);
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // an input method (Chinese ...) is using the keys
      if (e.key === 'Enter') {
        e.preventDefault();
        if (this.suggest.picked) this.suggest.take(); else this.submit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (this.suggest.picked) this.suggest.dismiss(); else this.close();
      } else if (e.key === 'Tab') {
        e.preventDefault(); // (never out of the chat)
        this.suggest.take();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const up = e.key === 'ArrowUp';
        // the arrows walk the suggestions while a command is being typed, the
        // history otherwise (and once you are in it)
        if (this.histIdx < 0 && this.input.value.startsWith('/') && this.suggest.move(up ? -1 : 1)) return;
        this.recall(up ? 1 : -1);
      }
    });
    this.list = el('div', 'player-list hidden', parent);
  }

  /** Go `by` steps back in what was sent (or forward to the unfinished line). */
  private recall(by: number): void {
    const n = this.history.length;
    if (!n) return;
    if (this.histIdx < 0) this.draft = this.input.value;
    this.histIdx = Math.max(-1, Math.min(n - 1, this.histIdx + by));
    this.input.value = this.histIdx >= 0 ? this.history[this.histIdx] : this.draft;
    this.input.setSelectionRange?.(this.input.value.length, this.input.value.length);
    this.suggest.refresh();
  }

  private submit(): void {
    const text = this.input.value.trim();
    if (text) {
      if (SECRET.test(text)) { /* a password may follow: gone once it is sent */ }
      else if (this.history[0] !== text) this.history.unshift(text);
      if (this.history.length > 50) this.history.pop();
      this.onSend?.(text);
    }
    this.close();
  }

  get isOpen(): boolean { return !this.inputWrap.classList.contains('hidden'); }

  /** Add a line. `from` null = the game itself (yellow): that is the only text
   *  that is translated, and it changes with the language. What a player typed
   *  shows as they typed it. */
  add(from: Text | null, text: Text): void {
    const line = el('div', `chat-line${from === null ? ' sys' : ''}`, this.log);
    if (from !== null) {
      const name = el('span', 'chat-name', line);
      if (typeof from === 'string') name.textContent = `<${from}> `; else put(name, { t: '<{from}> ', v: { from } });
      line.appendChild(document.createTextNode(String(text)));
    } else put(line, text);
    this.lines.push({ el: line, t: 0 });
    if (this.isOpen && this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 60) this.log.scrollTop = this.log.scrollHeight;
    while (this.lines.length > 100) this.lines.shift()!.el.remove();
  }

  /** `focusNow`: focus inside the opening tap (a phone only raises its
   *  keyboard during a user gesture); a key-opened chat waits a tick instead. */
  open(onSend: (text: string) => void, onClose: () => void, prefill = '', focusNow = false): void {
    this.onSend = onSend;
    this.onClose = onClose;
    this.histIdx = -1;
    this.draft = '';
    this.suggest.data = this.suggestData?.() ?? null;
    this.inputWrap.classList.remove('hidden');
    this.root.classList.add('open');
    this.input.value = prefill;
    this.suggest.refresh();
    this.log.scrollTop = this.log.scrollHeight;
    // after the key that opened chat has been handled, so it isn't typed in
    if (focusNow) this.input.focus({ preventScroll: true });
    else setTimeout(() => this.input.focus({ preventScroll: true }), 0);
  }

  close(): void {
    if (!this.isOpen) return;
    this.inputWrap.classList.add('hidden');
    this.root.classList.remove('open');
    this.suggest.hide();
    this.input.value = '';
    this.input.blur();
    const cb = this.onClose;
    this.onClose = null;
    this.onSend = null;
    cb?.();
  }

  /** Age the lines: each shows 10 s, then fades over 1 s (all show while open). */
  update(dt: number): void {
    const open = this.isOpen;
    for (const l of this.lines) {
      l.t += dt;
      const a = open ? 1 : l.t < 10 ? 1 : Math.max(0, 11 - l.t);
      setStyle(l.el, 'opacity', String(a));
      setStyle(l.el, 'display', a <= 0 ? 'none' : '');
    }
  }

  showPlayers(title: string, rows: ListRow[]): void {
    this.list.innerHTML = '';
    el('div', 'pl-title', this.list).textContent = title;
    for (const r of rows) {
      const row = el('div', `pl-row${r.you ? ' you' : ''}`, this.list);
      el('span', 'pl-name', row).textContent = r.name;
      if (r.note) el('span', 'pl-note', row).textContent = r.note;
    }
    this.list.classList.remove('hidden');
  }

  hidePlayers(): void { this.list.classList.add('hidden'); }
  get playersShown(): boolean { return !this.list.classList.contains('hidden'); }

  setVisible(v: boolean): void { this.root.style.display = v ? '' : 'none'; if (!v) this.hidePlayers(); }

  dispose(): void {
    this.root.remove();
    this.list.remove();
  }
}
