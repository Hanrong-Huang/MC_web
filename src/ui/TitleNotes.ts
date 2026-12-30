// The one-line notice above the title screen's panel: storage trouble, a new
// version, a reminder to export. One at a time, the most important first, so a
// phone keeps its room.

import type { AudioEngine } from '../engine/Audio';
import { closeKey, el, key, txt } from './dom';
import { msg, type Msg } from '../i18n';
import { icon } from './icons';

export interface TitleNote {
  id: string;
  icon: string;
  title: string | Msg;
  text: string | Msg;
  tone?: 'warn';
  actions: { label: string | Msg; run: () => void }[];
  /** the ✕; without it the note stays */
  close?: () => void;
}

export class TitleNotes {
  private box: HTMLElement | null = null;
  private notes: TitleNote[] = [];

  constructor(private audio: AudioEngine) {}

  /** The title screen was built anew: draw into its box. */
  mount(box: HTMLElement): void { this.box = box; this.draw(); }

  /** Most important first. */
  set(notes: TitleNote[]): void {
    const same = notes[0]?.id === this.notes[0]?.id && (notes[0] && msg(notes[0].text)) === (this.notes[0] && msg(this.notes[0].text));
    this.notes = notes;
    if (!same || !this.box?.firstChild) this.draw();
  }

  private draw(): void {
    const box = this.box;
    if (!box) return;
    box.innerHTML = '';
    const n = this.notes[0];
    if (!n) return;
    const row = el('div', `title-note${n.tone ? ` ${n.tone}` : ''}`, box);
    row.setAttribute('role', 'status');
    row.appendChild(icon(n.icon));
    const t = el('div', 'tn-text', row);
    txt('span', 'tn-title', t, n.title);
    txt('span', 'tn-more', t, n.text);
    for (const a of n.actions) key(row, a.label, a.run, this.audio, 'small go');
    if (n.close) closeKey(row, n.close);
  }
}
