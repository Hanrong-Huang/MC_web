// The end of a run: how it went, what it brought, and the way home. The
// numbers count up one after another, the medal lands last.

import { m, put, type Msg } from '../../i18n';
import { reducedMotion } from '../../engine/ease';
import { el, key, txt } from '../../ui/dom';
import { css, gateIcon, LIGHT } from '../gate/signs';
import { clock, MEDALS } from '../home/AgainPanel';
import type { Run } from './Run';

export interface Result { time: number; falls: number; medal: number; shards: number; best: number | null; pet: Msg | null; first: boolean }

export function showResults(run: Run, r: Result, home: () => void): () => void {
  const ov = el('div', 'overlay rift-end', run.host.root), p = el('div', 'rift-end-card mc-panel', ov), t = run.combat.tally, c = run.combat;
  p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
  p.style.setProperty('--gate', css(LIGHT[run.id]));
  const head = el('div', 'rift-end-head', p);
  head.append(gateIcon(run.id, 'cleared', 3));
  const names = el('div', '', head);
  txt('h2', '', names, run.name);
  txt('div', 'rift-end-sub', names, r.first ? m('Cleared for the first time') : m('Cleared again'));
  const medal = el('div', `rift-end-medal medal${r.medal}`, head); el('i', '', medal); txt('span', '', medal, MEDALS[r.medal]);

  const rows = el('div', 'rift-end-rows', p), still = reducedMotion(), counts: [HTMLElement, number, (n: number) => string, number][] = [];
  let i = 0;
  const row = (label: Msg, n: number, show: (n: number) => string = String, note: Msg | null = null): void => {
    const e = el('div', 'rift-end-row', rows); e.style.animationDelay = `${0.25 + i * 0.13}s`;
    txt('span', '', e, label); const v = el('b', '', e); v.textContent = show(still ? n : 0);
    if (note) txt('em', '', e, note);
    counts.push([v, n, show, 0.3 + i * 0.13]); i++;
  };
  row(m('Time'), r.time, clock, r.best !== null && r.time < r.best ? m('New best') : null);
  row(m('Falls'), r.falls);
  row(m('Longest combo'), t.best);
  row(m('Dodges at the last moment'), c.dodge.close);
  row(m('Rift Shards##end'), r.shards, (n) => `+${n}`);
  const got = el('div', 'rift-end-got', p);
  if (r.pet) put(el('div', '', got), m('{name} is on your pet page now', { name: r.pet }));
  put(el('div', '', got), run.host.band ? m('Go in by the gate again whenever you like, alone or with friends') : run.mode === 'deep' ? (r.first ? m('Nobody else has been on this side. What you brought back is in your bag') : m('It is still there, and nobody but you has been here')) : r.first ? m('This rift is yours now. Come back whenever you like, build here, and look for what is still hidden') : m('Your own place here is as you left it'));
  const foot = el('div', 'menu-row', p);
  let gone = false, raf = 0;
  const shut = (): void => { if (gone) return; gone = true; cancelAnimationFrame(raf); document.removeEventListener('keydown', onKey, true); ov.remove(); };
  const go = (): void => { if (!gone) { shut(); home(); } };
  const b = key(foot, run.mode !== 'deep' && (r.first || run.mode !== 'again' || run.host.band) ? 'Back to the World' : 'Go On', go, run.host.audio, 'go');
  const born = performance.now();
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    // (whoever is still hitting keys doesn't skip it unseen)
    if (e.repeat || performance.now() - born < 700) { e.preventDefault(); return; }
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); }
  };
  document.addEventListener('keydown', onKey, true);
  if (!still) {
    const tick = (): void => {
      const s = (performance.now() - born) / 1000; let more = false;
      for (const [e, n, show, at] of counts) { const k = Math.max(0, Math.min(1, (s - at) / 0.5)), q = 1 - (1 - k) ** 3, v = show(Math.round(n * q)); if (e.textContent !== v) e.textContent = v; if (k < 1) more = true; }
      if (more) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  b.focus({ preventScroll: true });
  return shut;
}
