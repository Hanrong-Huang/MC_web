// What to show when the 3D view can't start or stops: a plain message with a
// way out, instead of a black screen.

import { el, txt } from './dom';
import { putAttr, t, type Msg } from '../i18n';

let checked = false;

/** Null when this browser can draw the game, else what to tell the player. */
export function webglProblem(): string | null {
  if (checked) return null;
  let gl: WebGL2RenderingContext | null = null;
  try { gl = document.createElement('canvas').getContext('webgl2'); } catch { /* blocked */ }
  if (gl) {
    checked = true;
    try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* freed with the page */ }
    return null;
  }
  return t(typeof WebGL2RenderingContext === 'undefined'
    ? 'This browser is too old to draw the 3D world (it has no WebGL 2). An up-to-date Chrome, Edge, Firefox or Safari will run it.'
    : 'This browser could not start its 3D graphics (WebGL 2). Turning on hardware acceleration in the browser settings, closing other heavy tabs or restarting the browser usually fixes it.');
}

export interface ProblemAction { label: string | Msg; run: () => void; primary?: boolean }

/** Show the message over everything; returns a way to take it down. */
export function showProblem(root: HTMLElement, title: string | Msg, text: string | Msg, actions: ProblemAction[]): () => void {
  document.getElementById('problem-overlay')?.remove();
  const ov = el('div', 'overlay', root);
  ov.id = 'problem-overlay';
  const panel = el('div', 'mc-panel problem-panel', ov);
  panel.setAttribute('role', 'alertdialog');
  putAttr(panel, 'aria-label', title);
  txt('h2', 'panel-title', panel, title);
  txt('p', 'problem-text', panel, text);
  const row = el('div', 'problem-row', panel);
  for (const a of actions) {
    const b = txt('button', `mc-btn${a.primary ? ' go' : ''}`, row, a.label);
    b.type = 'button';
    b.onclick = () => a.run();
    if (a.primary) setTimeout(() => b.focus({ preventScroll: true }), 0);
  }
  return () => ov.remove();
}
