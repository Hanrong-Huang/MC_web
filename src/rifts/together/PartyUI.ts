// Friends in the same rift, on the screen: who is here and how they are, and
// what is to be done when somebody lies on the ground.

import { m, put } from '../../i18n';
import { bindingFor, keyMsg } from '../../engine/Keybinds';
import { el } from '../../ui/dom';
import { touchUI } from '../../ui/TouchControls';
import type { Run } from '../run/Run';
import type { Party } from './Party';
import './together.css';

export class PartyUI {
  private box: HTMLElement;
  private down: HTMLElement; private head: HTMLElement; private note: HTMLElement; private bar: HTMLElement; private quit: HTMLButtonElement;
  private help: HTMLElement; private helpT: HTMLElement; private helpB: HTMLElement;
  private rows = new Map<number, { row: HTMLElement; bar: HTMLElement }>();
  private shown = '';
  constructor(run: Run, private party: Party) {
    const root = run.host.root;
    this.box = el('div', 'rift-party', root);
    this.down = el('div', 'rift-down', root);
    this.head = el('b', '', this.down); this.note = el('span', '', this.down);
    this.bar = el('i', '', el('div', 'rift-down-bar', this.down));
    this.quit = el('button', 'rift-down-quit', this.down);
    this.quit.addEventListener('click', () => this.party.give_up());
    put(this.head, m('You are down'));
    put(this.quit, m('Back to the camp'));
    this.help = el('div', 'rift-help', root); this.helpT = el('span', '', this.help); this.helpB = el('i', '', this.help);
    this.say = (text, secs) => run.ui.say(text, secs);
  }
  private say: Run['ui']['say'];

  came(name: string): void { this.say(m('{name} is here', { name }), 2.4); }
  left(name: string): void { this.say(m('{name} has gone', { name }), 2.4); }
  up(name: string): void { this.say(m('{name} helped you up', { name }), 2.4); }

  update(_dt: number): void {
    const q = this.party, down = q.lying >= 0;
    let key = '';
    for (const p of q.mates.values()) {
      if (!p.here) continue;
      let r = this.rows.get(p.id);
      if (!r) { const row = el('div', 'rift-mate', this.box); el('span', '', row).textContent = p.name; this.rows.set(p.id, r = { row, bar: el('i', '', el('div', '', row)) }); }
      r.row.classList.toggle('down', p.down);
      r.bar.style.transform = `scaleX(${p.down ? 0 : Math.max(0, Math.min(1, p.hp / 20))})`;
      key += `${p.id},`;
    }
    if (key !== this.shown) { this.shown = key; for (const [id, r] of this.rows) if (!q.mates.get(id)?.here) { r.row.remove(); this.rows.delete(id); } }
    this.down.classList.toggle('show', down);
    if (down) {
      this.bar.style.transform = `scaleX(${1 - q.gone_})`;
      put(this.note, touchUI() ? m('A friend beside you can help you up') : m('A friend beside you can help you up. {key}: back to the camp', { key: keyMsg(bindingFor('ability')) }));
    }
    const h = q.helping();
    this.help.classList.toggle('show', !!h);
    if (h) { put(this.helpT, m('Helping {name} up', { name: h.m.name })); this.helpB.style.transform = `scaleX(${Math.min(1, h.k)})`; }
  }
  dispose(): void { this.box.remove(); this.down.remove(); this.help.remove(); }
}
