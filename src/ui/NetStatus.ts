// Small multiplayer notices over the game: the "Reconnecting" tag while the
// line is down, the choice once that has gone on for too long, and questions
// from other players with two answers.

import type { AudioEngine } from '../engine/Audio';
import { el, key, txt } from './dom';
import { putAttr, t, type Msg } from '../i18n';

export class NetStatus {
  private tag: HTMLElement;
  private tagText: HTMLElement;
  private asks: HTMLElement;
  private since = 0;
  private shown = '';
  private lost: HTMLElement | null = null;
  private cards = new Map<string, { el: HTMLElement; left: HTMLElement; until: number; yes: () => void; no: () => void }>();

  constructor(private root: HTMLElement, private audio: AudioEngine) {
    this.tag = el('div', 'net-tag hidden', root);
    this.tag.setAttribute('role', 'status');
    el('i', 'net-dots', this.tag);
    this.tagText = el('span', '', this.tag);
    this.asks = el('div', 'net-asks', root);
  }

  reconnecting(on: boolean): void {
    this.lost?.remove();
    this.lost = null;
    this.since = on ? Date.now() : 0;
    this.shown = '';
    this.tag.classList.toggle('hidden', !on);
    if (on) this.update();
  }

  /** It has been too long: keep trying, or go. */
  gaveUp(unsaved: boolean, onRetry: () => void, onLeave: () => void): void {
    this.reconnecting(false);
    const ov = this.lost = el('div', 'overlay net-overlay', this.root);
    ov.id = 'net-lost';
    const panel = el('div', 'mc-panel confirm-panel', ov);
    panel.setAttribute('role', 'alertdialog');
    putAttr(panel, 'aria-label', 'Connection lost');
    txt('h2', 'panel-title confirm-title', panel, 'Connection lost');
    txt('div', 'confirm-msg', panel, 'The server can\'t be reached right now.');
    txt('div', 'confirm-detail', panel, unsaved ? 'What you did since it dropped is kept here and sent when it comes back. If you leave now, it is lost.'
      : 'Everything you did is saved on the server.');
    const row = el('div', 'menu-row', panel);
    const again = key(row, 'Keep Trying', () => { ov.remove(); this.lost = null; onRetry(); }, this.audio, 'go');
    key(row, 'Back to Title', () => { ov.remove(); this.lost = null; onLeave(); }, this.audio, 'danger');
    setTimeout(() => again.focus({ preventScroll: true }), 0);
  }

  ask(id: string, text: string | Msg, secs: number, keys: string, yes: () => void, no: () => void): void {
    this.cards.get(id)?.el.remove();
    const card = el('div', 'mc-panel net-ask', this.asks);
    card.setAttribute('role', 'alertdialog');
    putAttr(card, 'aria-label', text);
    txt('div', 'net-ask-text', card, text);
    const row = el('div', 'net-ask-row', card);
    const done = (then: () => void) => (): void => { this.cards.delete(id); card.remove(); then(); };
    const c = { el: card as HTMLElement, left: card as HTMLElement, until: Date.now() + secs * 1000, yes: done(yes), no: done(no) };
    key(row, keys ? 'Accept (Y)' : 'Accept', () => c.yes(), this.audio, 'go small');
    key(row, keys ? 'Decline (N)' : 'Decline', () => c.no(), this.audio, 'small');
    c.left = el('span', 'net-ask-left', row);
    this.cards.set(id, c);
    this.audio.ui('created');
    this.update();
  }

  /** The newest question, answered by a key press. */
  answer(yes: boolean): boolean {
    const c = [...this.cards.values()].pop();
    if (!c) return false;
    if (yes) c.yes(); else c.no();
    return true;
  }

  /** The question was answered another way (typed). */
  settled(id: string): void { this.cards.get(id)?.el.remove(); this.cards.delete(id); }
  settleAll(): void { for (const id of [...this.cards.keys()]) this.settled(id); }

  update(): void {
    const now = Date.now();
    if (this.since) {
      const s = Math.floor((now - this.since) / 1000);
      const say = s < 4 ? t('Reconnecting…') : t('Reconnecting… {n} s', { n: s });
      if (say !== this.shown) { this.shown = say; this.tagText.textContent = say; }
    }
    for (const [id, c] of this.cards) {
      const s = Math.ceil((c.until - now) / 1000);
      if (s <= 0) { this.settled(id); continue; }
      const left = t('{n} s', { n: s });
      if (c.left.textContent !== left) c.left.textContent = left;
    }
  }

  dispose(): void { this.tag.remove(); this.asks.remove(); this.lost?.remove(); }
}
