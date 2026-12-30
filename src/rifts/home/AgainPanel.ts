// The panel before another go at a beaten rift: the best so far, up to three
// things that make it harder and pay more, and the way in.

import type { AudioEngine } from '../../engine/Audio';
import { m, putAttr, type Msg } from '../../i18n';
import { el, key, txt } from '../../ui/dom';
import { css, gateIcon, LIGHT } from '../gate/signs';
import { RIFT_NAMES, type RiftId } from '../ids';
import type { Hard, RiftSave } from '../Rifts';
import './home.css';

const HARD: [Hard, Msg, Msg][] = [
  ['fast', m('Faster creatures'), m('They move a quarter faster')],
  ['camps', m('Fewer camps'), m('Every other camp stays cold')],
  ['dark', m('Less light'), m('Only the lamps show the way')],
];
export const MEDALS: Record<number, Msg> = { 1: m('Bronze medal'), 2: m('Silver medal'), 3: m('Gold medal') };
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface AgainOptions {
  id: RiftId; save: RiftSave;
  /** go in; `over` starts from the beginning even when a run is under way */
  start(hard: Hard[], over: boolean): void;
  close(): void;
}

export function showAgain(root: HTMLElement, audio: AudioEngine, o: AgainOptions): () => void {
  document.getElementById('again-panel')?.remove();
  const ov = el('div', 'overlay', root);
  ov.id = 'again-panel';
  const panel = el('div', 'mc-panel again', ov), best = o.save.cleared, on = o.save.again;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  putAttr(panel, 'aria-label', 'Another Run');
  panel.style.setProperty('--gate', css(LIGHT[o.id]));
  const head = el('div', 'again-head', panel);
  head.append(gateIcon(o.id, 'cleared', 2));
  const names = el('div', '', head);
  txt('h2', 'panel-title', names, 'Another Run');
  txt('div', 'again-sub', names, m(RIFT_NAMES[o.id]));

  const row = el('div', 'again-best', panel);
  const cell = (label: string, value: Msg | string, cls = ''): void => { const c = el('div', `again-cell ${cls}`, row); txt('div', 'again-label', c, label); if (typeof value === 'string') el('div', 'again-value', c, value); else txt('div', 'again-value', c, value); };
  cell('Best time', best ? clock(best.time) : '-');
  cell('Best medal', MEDALS[best?.medal ?? 1] ?? MEDALS[1], `medal${best?.medal ?? 1}`);

  let gone = false;
  const shut = (): void => { if (gone) return; gone = true; document.removeEventListener('keydown', onKey, true); ov.remove(); };
  const close = (): void => { if (!gone) { shut(); o.close(); } };
  const go = (hard: Hard[], over: boolean): void => { if (!gone) { shut(); o.start(hard, over); } };
  const picked = new Set<Hard>();
  let first: HTMLButtonElement;
  if (on) {
    txt('p', 'again-text', panel, m('A run is under way: part {n}, {min} min so far.', { n: on.part + 1, min: Math.max(1, Math.round(on.time / 60)) }));
    const foot = el('div', 'menu-row', panel);
    first = key(foot, 'Go On', () => go(on.hard ?? [], false), audio, 'go');
    key(foot, 'Start Over', () => go(on.hard ?? [], true), audio);
    key(foot, 'Back', close, audio);
  } else {
    txt('p', 'again-text', panel, 'A fresh copy of the rift: what you built is not touched. A bronze medal pays one Rift Shard, silver two, gold three.');
    const list = el('div', 'again-hard', panel);
    const pay = el('div', 'again-pay');
    for (const [id, name, line] of HARD) {
      const b = el('button', 'again-pick', list);
      b.type = 'button';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', 'false');
      el('i', 'again-tick', b);
      const w = el('span', 'again-what', b);
      txt('b', '', w, name); txt('small', '', w, line);
      b.onclick = () => {
        if (!picked.delete(id)) picked.add(id);
        const is = picked.has(id);
        b.classList.toggle('on', is); b.setAttribute('aria-checked', String(is));
        audio.ui(is ? 'toggleOn' : 'toggleOff');
        say();
      };
    }
    panel.append(pay);
    const say = (): void => { pay.replaceChildren(); txt('span', '', pay, picked.size ? m('Rift Shards on top of the medal: {n}', { n: picked.size }) : m('Each one you pick pays one Rift Shard more')); };
    say();
    const foot = el('div', 'menu-row', panel);
    first = key(foot, 'Start', () => go([...picked], true), audio, 'go');
    key(foot, 'Back', close, audio);
  }
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  };
  document.addEventListener('keydown', onKey, true);
  first.focus({ preventScroll: true });
  return shut;
}
