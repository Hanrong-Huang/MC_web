// The command list behind /help: stays open, grouped, searchable. Tapping a
// command puts it in the chat line, ready to finish and send.

import type { AudioEngine } from '../engine/Audio';
import { msg, putAttr, t } from '../i18n';
import { CATEGORIES, helpOf, usageOf, visibleCommands, type CommandScope } from '../net/commands';
import { closeKey, el, txt } from './dom';

export interface HelpHost {
  root: HTMLElement;
  audio: AudioEngine;
  scope: CommandScope;
  /** start with this in the search box (/help tpa) */
  find?: string;
  /** a command was chosen: `/name ` */
  onPick: (text: string) => void;
  onClose: () => void;
}

/** Open the panel; returns a way to take it down without calling onClose. */
export function showHelp(h: HelpHost): () => void {
  document.getElementById('help-overlay')?.remove();
  const { single } = h.scope;
  const ov = el('div', 'overlay net-overlay', h.root);
  ov.id = 'help-overlay';
  const panel = el('div', 'mc-panel help-panel', ov);
  panel.setAttribute('role', 'dialog');
  putAttr(panel, 'aria-label', 'Commands');
  const head = el('div', 'ctr-header', panel);
  txt('h2', 'panel-title', head, 'Commands');
  const search = el('input', 'menu-input help-search', head);
  search.type = 'search';
  putAttr(putAttr(search, 'placeholder', 'Find a command'), 'aria-label', 'Find a command');
  search.autocapitalize = 'off'; search.spellcheck = false;
  search.value = h.find ?? '';
  const shut = (then?: () => void): void => { document.removeEventListener('keydown', onKey, true); ov.remove(); then?.(); };
  closeKey(head, () => { h.audio.play('click'); shut(h.onClose); });

  const list = el('div', 'help-list', panel);
  const none = txt('div', 'help-none hidden', panel, 'No command like that.');
  const groups: { box: HTMLElement; rows: { el: HTMLElement; text: string }[] }[] = [];
  for (const cat of CATEGORIES) {
    const cmds = visibleCommands(h.scope).filter((c) => c.cat === cat);
    if (!cmds.length) continue;
    const box = el('section', 'help-group', list);
    txt('h3', 'help-cat', box, cat);
    const rows = cmds.map((c) => {
      const b = el('button', 'help-row', box);
      b.type = 'button';
      const top = el('span', 'help-top', b);
      const use = usageOf(c, single), help = helpOf(c, single);
      txt('span', 'help-usage', top, use);
      if (c.admin && !single) txt('span', 'help-admin', top, 'Admin');
      txt('span', 'help-text', b, help);
      b.onclick = () => { h.audio.play('click'); shut(() => h.onPick(`/${c.name}`)); };
      return { el: b, text: [c.name, ...(c.aliases ?? []), msg(use), help, t(help), cat, t(cat)].join(' ').toLowerCase() };
    });
    groups.push({ box, rows });
  }
  txt('p', 'help-foot', list, single ? 'On a server there are more: friends, teleport requests, land claims and warps.'
    : h.scope.boss ? 'You are an admin of this server.' : h.scope.admin ? 'You moderate this world.' : 'Server owners: /login opens a box for the admin password.');
  const filter = (): void => {
    const q = search.value.trim().replace(/^\//, '').toLowerCase();
    let any = false;
    for (const g of groups) {
      let shown = 0;
      for (const r of g.rows) { const on = !q || r.text.includes(q); r.el.classList.toggle('hidden', !on); if (on) shown++; }
      g.box.classList.toggle('hidden', !shown);
      any ||= shown > 0;
    }
    none.classList.toggle('hidden', any);
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); (list.querySelector('.help-group:not(.hidden) .help-row:not(.hidden)') as HTMLElement | null)?.click(); }
  });
  filter();
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation(); // the game behind doesn't hear what is typed here
    if (e.key === 'Escape') { e.preventDefault(); shut(h.onClose); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...list.querySelectorAll<HTMLElement>('.help-row')].filter((r) => !r.classList.contains('hidden'));
    const i = rows.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    if (e.key === 'ArrowUp' && i <= 0) search.focus(); else rows[Math.min(rows.length - 1, e.key === 'ArrowUp' ? i - 1 : i + 1)]?.focus();
  };
  document.addEventListener('keydown', onKey, true);
  // (on a phone the keyboard would cover the list: only when asked for)
  if (!document.documentElement.classList.contains('touch-ui')) setTimeout(() => search.focus({ preventScroll: true }), 0);
  return () => shut();
}
