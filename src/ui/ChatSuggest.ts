// Suggestions while typing a command: what fits next, picked with Tab and the
// arrow keys or by tapping. A list above the line on a computer; one row that
// scrolls sideways on a phone, where the keyboard leaves little room.

import { suggest, type SuggestData, type SuggestResult } from '../net/commands';
import { el } from './dom';

export class ChatSuggest {
  readonly root: HTMLElement;
  private usage: HTMLElement;
  private list: HTMLElement;
  private rows: HTMLElement[] = [];
  private result: SuggestResult | null = null;
  /** the picked row (-1 = none yet) */
  private at = -1;
  /** the line a list was put away for with Esc */
  private quiet = '';
  data: SuggestData | null = null;

  constructor(parent: HTMLElement, private input: HTMLInputElement) {
    this.root = el('div', 'chat-suggest hidden', parent);
    this.list = el('div', 'cs-list', this.root);
    this.list.setAttribute('role', 'listbox');
    this.list.id = 'chat-suggestions';
    this.list.setAttribute('aria-label', 'Suggestions');
    this.usage = el('div', 'cs-usage', this.root);
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', this.list.id);
  }

  get open(): boolean { return !this.root.classList.contains('hidden'); }
  get picked(): boolean { return this.at >= 0; }

  /** Look again: the line changed. */
  refresh(): void {
    const line = this.input.value;
    const r = this.data && line !== this.quiet ? suggest(line, this.data) : null;
    this.result = r;
    this.at = -1;
    this.input.removeAttribute('aria-activedescendant');
    // a finished word needs no list with just itself in it
    const only = r && r.list.length === 1 && r.head + r.list[0].text === line;
    const show = !!r && (r.usage !== null || (r.list.length > 0 && !only));
    this.root.classList.toggle('hidden', !show);
    this.root.parentElement?.classList.toggle('suggesting', show);
    if (!show || !r) return;
    this.list.innerHTML = '';
    this.rows = (only ? [] : r.list).map((s, i) => {
      const b = el('button', 'cs-item', this.list);
      b.type = 'button';
      b.tabIndex = -1;
      b.id = `cs-${i}`;
      b.setAttribute('role', 'option');
      el('span', 'cs-text', b, r.usage === null ? `/${s.text}` : s.text);
      if (s.note) el('span', 'cs-note', b, s.note);
      // (pointerdown would take the focus, and with it a phone's keyboard)
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => this.take(i));
      return b;
    });
    this.list.scrollTop = 0; this.list.scrollLeft = 0;
    this.usage.innerHTML = '';
    if (r.usage) {
      r.usage.split(' ').reduce<string[]>((words, w) => {
        // "<player | x y z>" is one argument
        if (words.length && /^[<[]/.test(words[words.length - 1]) && !/[>\]]$/.test(words[words.length - 1])) words[words.length - 1] += ` ${w}`;
        else words.push(w);
        return words;
      }, []).forEach((w, i) => el('span', i === r.arg + 1 ? 'on' : '', this.usage, w));
    }
  }

  /** Put suggestion `i` into the line. */
  take(i = Math.max(0, this.at)): boolean {
    const r = this.result, s = r?.list[i];
    if (!r || !s || !this.rows.length) return false;
    this.input.value = `${r.head}${s.text} `;
    this.input.focus({ preventScroll: true });
    this.refresh();
    return true;
  }

  move(by: number): boolean {
    const n = this.rows.length;
    if (!n) return false;
    this.at = this.at < 0 ? (by > 0 ? 0 : n - 1) : (this.at + by + n) % n;
    this.rows.forEach((r, i) => { r.classList.toggle('on', i === this.at); r.setAttribute('aria-selected', String(i === this.at)); });
    this.input.setAttribute('aria-activedescendant', `cs-${this.at}`);
    this.rows[this.at].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  /** Put the list away until the line changes. */
  dismiss(): void { this.quiet = this.input.value; this.refresh(); this.quiet = ''; }
  hide(): void { this.root.classList.add('hidden'); this.root.parentElement?.classList.remove('suggesting'); this.at = -1; this.result = null; }
}
