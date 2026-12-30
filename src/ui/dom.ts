// Small DOM building blocks shared by the menus: elements, keys (buttons),
// switches, segmented choices and sliders, all with the same sounds.

import type { AudioEngine } from '../engine/Audio';
import { icon } from './icons';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

/** "3 minutes ago"-style relative time for the lists of worlds. */
export function timeAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  const fmt = (n: number, u: string): string => `${n} ${u}${n === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return fmt(Math.floor(s / 60), 'minute');
  if (s < 86400) return fmt(Math.floor(s / 3600), 'hour');
  if (s < 86400 * 30) return fmt(Math.floor(s / 86400), 'day');
  return new Date(ms).toLocaleDateString();
}

/** A pressable key, with an optional icon in front of its label. */
export function key(parent: HTMLElement, label: string, onClick: () => void, audio: AudioEngine, cls = '', ico = ''): HTMLButtonElement {
  const b = el('button', `mc-btn${cls ? ` ${cls}` : ''}`, parent);
  b.type = 'button';
  if (ico) b.appendChild(icon(ico));
  if (ico) el('span', 'btn-label', b, label); else b.textContent = label;
  b.addEventListener('mouseenter', () => audio.ui('hover'));
  b.onclick = () => { audio.ensure(); audio.play('click'); onClick(); };
  return b;
}

/** Relabel a key without dropping its icon. */
export function relabel(b: HTMLElement, text: string): void {
  const s = b.querySelector('.btn-label');
  if (s) s.textContent = text; else b.textContent = text;
}

export interface Control { sync: () => void }

/** An on/off switch. */
export function toggle(parent: HTMLElement, name: string, get: () => boolean, set: (v: boolean) => void, audio: AudioEngine): Control {
  const b = el('button', 'mc-switch', parent);
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', name);
  el('i', 'sw-knob', b);
  const t = el('span', 'sw-text', b);
  const sync = (): void => {
    const on = get();
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    t.textContent = on ? 'On' : 'Off';
  };
  b.onclick = () => { set(!get()); audio.ui(get() ? 'toggleOn' : 'toggleOff'); sync(); };
  sync();
  return { sync };
}

/** A row of mutually exclusive keys. */
export function choice<T>(parent: HTMLElement, name: string, options: [T, string][], get: () => T, set: (v: T) => void, audio: AudioEngine): Control {
  const g = el('div', 'mc-seg', parent);
  g.setAttribute('role', 'radiogroup');
  g.setAttribute('aria-label', name);
  const btns = options.map(([v, label]) => {
    const b = el('button', 'seg-btn', g, label);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.onclick = () => { if (get() !== v) { set(v); audio.ui('tab'); } sync(); };
    return [v, b] as const;
  });
  const sync = (): void => {
    const cur = get();
    for (const [v, b] of btns) { b.classList.toggle('on', v === cur); b.setAttribute('aria-checked', String(v === cur)); }
  };
  sync();
  return { sync };
}

/** A slider with its value beside it. */
export function slider(parent: HTMLElement, name: string, min: number, max: number, step: number,
  get: () => number, fmt: (v: number) => string, set: (v: number) => void, audio: AudioEngine): Control {
  const wrap = el('div', 'mc-slider', parent);
  const input = el('input', '', wrap);
  input.type = 'range';
  input.min = String(min); input.max = String(max); input.step = String(step);
  input.setAttribute('aria-label', name);
  const out = el('output', 'mc-slider-value', wrap);
  const sync = (): void => {
    const v = get();
    input.value = String(v);
    out.textContent = fmt(v);
    input.setAttribute('aria-valuetext', out.textContent);
    wrap.style.setProperty('--pos', `${((v - min) / (max - min)) * 100}%`);
  };
  input.oninput = () => { set(parseFloat(input.value)); sync(); };
  input.onchange = () => audio.play('click');
  sync();
  return { sync };
}

/** The ✕ in a panel's corner. */
export function closeKey(parent: HTMLElement, onClose: () => void): HTMLButtonElement {
  const b = el('button', 'ctr-close', parent, '✕');
  b.type = 'button';
  b.title = 'Close';
  b.setAttribute('aria-label', 'Close');
  b.onclick = onClose;
  return b;
}
