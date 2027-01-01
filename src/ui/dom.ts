// Small DOM building blocks shared by the menus: elements, keys (buttons),
// switches, segmented choices and sliders, all with the same sounds. Labels are
// English sources (or a Msg) and change with the language; el()'s text is shown as it is.

import type { AudioEngine } from '../engine/Audio';
import { icon } from './icons';
import { locale, msg, put, putAttr, t, tn, type Msg } from '../i18n';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

/** An element with a text of the game in it, kept in the player's language. */
export function txt<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text: string | Msg): HTMLElementTagNameMap[K] {
  return put(el(tag, cls, parent), text);
}

/** The name of a control, for the pointer's tooltip and for screen readers. */
export function tip<E extends Element>(e: E, text: string | Msg): E { return putAttr(putAttr(e, 'title', text), 'aria-label', text); }

/** Text with marks in it: **bold**, and [name] for a small picture from `marks`. */
export function rich(e: HTMLElement, en: string | Msg, marks: Record<string, () => Node> = {}): void {
  e.textContent = '';
  for (const part of msg(en).split(/(\*\*.+?\*\*|\[\w+\])/)) {
    const mark = /^\[(\w+)\]$/.exec(part)?.[1];
    if (part.startsWith('**')) el('b', '', e, part.slice(2, -2));
    else if (mark && marks[mark]) e.append(marks[mark]());
    else if (part) e.append(part);
  }
}

/** "3 minutes ago"-style relative time for the lists of worlds. */
export function timeAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return t('just now');
  if (s < 3600) return tn(Math.floor(s / 60), '{n} minute ago', '{n} minutes ago');
  if (s < 86400) return tn(Math.floor(s / 3600), '{n} hour ago', '{n} hours ago');
  if (s < 86400 * 30) return tn(Math.floor(s / 86400), '{n} day ago', '{n} days ago');
  return new Date(ms).toLocaleDateString(locale());
}

/** A pressable key, with an optional icon in front of its label. */
export function key(parent: HTMLElement, label: string | Msg, onClick: () => void, audio: AudioEngine, cls = '', ico = ''): HTMLButtonElement {
  const b = el('button', `mc-btn${cls ? ` ${cls}` : ''}`, parent);
  b.type = 'button';
  if (ico) b.appendChild(icon(ico));
  put(ico ? el('span', 'btn-label', b) : b, label);
  b.addEventListener('mouseenter', () => audio.ui('hover'));
  b.onclick = () => { audio.ensure(); audio.play('click'); onClick(); };
  return b;
}

/** Relabel a key without dropping its icon. */
export function relabel(b: HTMLElement, text: string | Msg): void { put(b.querySelector('.btn-label') ?? b, text); }

export interface Control { sync: () => void }

/** An on/off switch. */
export function toggle(parent: HTMLElement, name: string, get: () => boolean, set: (v: boolean) => void, audio: AudioEngine): Control {
  const b = el('button', 'mc-switch', parent);
  b.type = 'button';
  b.setAttribute('role', 'switch');
  putAttr(b, 'aria-label', name);
  el('i', 'sw-knob', b);
  const label = el('span', 'sw-text', b);
  const sync = (): void => {
    const on = get();
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    put(label, on ? 'On' : 'Off');
  };
  b.onclick = () => { set(!get()); audio.ui(get() ? 'toggleOn' : 'toggleOff'); sync(); };
  sync();
  return { sync };
}

/** A row of mutually exclusive keys. */
export function choice<T>(parent: HTMLElement, name: string, options: [T, string | Msg][], get: () => T, set: (v: T) => void, audio: AudioEngine): Control {
  const g = el('div', 'mc-seg', parent);
  g.setAttribute('role', 'radiogroup');
  putAttr(g, 'aria-label', name);
  const btns = options.map(([v, label]) => {
    const b = put(el('button', 'seg-btn', g), label);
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
  putAttr(input, 'aria-label', name);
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
  tip(b, 'Close');
  b.onclick = onClose;
  return b;
}
