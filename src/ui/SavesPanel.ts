// Options, Saves: are the worlds safe, where is the export, does the game run
// without a network. app.ts supplies what the buttons do.

import { GAME } from '../brand';
import { askToKeep, keptState, lastExport, spaceUsed, type Kept } from '../engine/SaveSafety';
import { offline } from '../offline/offline';
import { m, onLang, put, t, tn, type Msg } from '../i18n';

export interface SavesApi {
  exportAll: () => Promise<void>;
  /** null while a world is open: importing goes through the title screen */
  importFile: ((f: File) => void) | null;
  toast: (text: string | Msg) => void;
}
let api: SavesApi | null = null;
export function setSavesApi(a: SavesApi): void { api = a; }

export interface Rows {
  group: (name: string) => void;
  /** a row with a line of text; returns its control cell */
  row: (name: string, desc: string | Msg) => HTMLElement;
  action: (name: string, desc: string | Msg, label: string, run: () => void, cls?: string) => HTMLButtonElement;
}

const size = (b: number): string => (b < 1e6 ? t('under 1 MB') : b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`);
const KEPT: Record<Kept, Msg> = {
  safe: m('Protected. The browser has promised not to clear your worlds.'),
  unasked: m('Your worlds are saved, but the browser may clear them if the device runs short of space.'),
  unknown: m('Your worlds are saved in this browser, which cannot promise to keep them forever. Export a copy now and then.'),
};

function exportLine(): string {
  const at = lastExport();
  if (!at) return t('One file with every world, to keep or to move to another device. You have not made one yet.');
  const days = Math.floor((Date.now() - at) / 86_400_000);
  return t('One file with every world, to keep or to move to another device. Last made {when}.',
    { when: days < 1 ? t('today') : days === 1 ? t('yesterday') : tn(days, '{n} day ago', '{n} days ago') });
}

function offlineLine(): string {
  if (offline.state === 'ready') {
    return offline.music ? t('Ready. {game} opens and your worlds play without a network, music included.', { game: GAME })
      : t('Ready. {game} opens and your worlds play without a network.', { game: GAME });
  }
  if (offline.state === 'fetching') return t('Storing the game on this device. Ready in a moment.');
  return window.isSecureContext ? t('Not available in this browser or window.') : t('Only on an https address. This page came over plain http.');
}

/** Fill the tab; returns what to call when it goes away. */
export function savesTab(r: Rows): () => void {
  const line = (cell: HTMLElement): HTMLElement | null => cell.parentElement?.querySelector('.opt-desc') ?? null;
  const say = (cell: HTMLElement, text: string | Msg): void => { const l = line(cell); if (l) put(l, text); };

  r.group('Your worlds');
  const ask = r.action('Protection##saves', 'Checking…', 'Protect', () => {
    void askToKeep(true).then((k) => {
      show(k);
      if (k !== 'safe') api?.toast('The browser said no for now. Playing more often or adding the game to the home screen usually changes that.');
    });
  }, 'go');
  const askCell = ask.parentElement!;
  const show = (k: Kept): void => { say(askCell, KEPT[k]); ask.style.display = k === 'unasked' ? '' : 'none'; };
  ask.style.display = 'none';
  void keptState().then(show);
  const space = r.row('Space Used', 'Checking…');
  let used: { used: number; of: number } | null | undefined;
  const sayUsed = (): void => {
    if (used !== undefined) say(space, used ? m('{used} of the {of} this browser allows.', { used: size(used.used), of: size(used.of) }) : 'This browser does not say.');
  };
  void spaceUsed().then((s) => { used = s; sayUsed(); });
  const exp = r.action('Export All Worlds', exportLine(), 'Export All', () => { void api?.exportAll().then(() => say(exp.parentElement!, exportLine())); }, 'go');
  if (api?.importFile) {
    r.action('Import Worlds', 'Adds the worlds from an exported file. Nothing here is replaced.', 'Import…', () => {
      const pick = document.createElement('input');
      pick.type = 'file';
      pick.accept = 'application/json,.json,.vcworld';
      pick.onchange = () => { const f = pick.files?.[0]; if (f) api?.importFile?.(f); };
      pick.click();
    });
  }

  r.group('Without a network');
  const off = r.row('Offline Play', offlineLine());
  const ver = offline.build ? r.row('Version', offline.build) : null;
  const again = (): void => {
    say(off, offlineLine());
    if (ver) say(ver, offline.updateReady ? m('{version}. A newer one is ready: restart from the title screen.', { version: offline.build }) : offline.build);
  };
  const stop = [offline.onChange(again), onLang(() => { again(); sayUsed(); say(exp.parentElement!, exportLine()); })];
  return () => { for (const f of stop) f(); };
}
