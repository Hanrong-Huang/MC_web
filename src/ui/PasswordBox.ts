// A private box for passwords. They are never typed into the chat: nobody
// sees them there, and they don't end up in its history.

import type { AudioEngine } from '../engine/Audio';
import { put, putAttr, type Text } from '../i18n';
import { el, key, relabel, txt } from './dom';

export interface PasswordField { label: Text; kind: 'current-password' | 'new-password' | 'off' }
export interface PasswordBoxOptions {
  title: Text;
  text: Text;
  fields: PasswordField[];
  yes: Text;
  /** left out = the box can't be put off */
  no?: Text;
  /** resolves to what went wrong, or null when done */
  submit: (values: string[]) => Promise<Text | null>;
  onClose: () => void;
}

/** A password field with a key to look at what was typed. */
export function passwordInput(parent: HTMLElement, id: string, audio: AudioEngine): HTMLInputElement {
  const wrap = el('div', 'pw-wrap', parent);
  const input = el('input', 'menu-input', wrap);
  input.type = 'password'; input.id = id; input.maxLength = 64;
  input.autocapitalize = 'off'; input.spellcheck = false;
  const eye = key(wrap, 'Show', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    relabel(eye, show ? 'Hide' : 'Show');
    eye.setAttribute('aria-pressed', String(show));
  }, audio, 'small pw-eye');
  eye.setAttribute('aria-pressed', 'false');
  return input;
}

export function showPasswordBox(root: HTMLElement, audio: AudioEngine, o: PasswordBoxOptions): () => void {
  document.getElementById('password-overlay')?.remove();
  const ov = el('div', 'overlay net-overlay', root);
  ov.id = 'password-overlay';
  const panel = el('div', 'mc-panel pw-panel', ov);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  putAttr(panel, 'aria-label', o.title);
  txt('h2', 'panel-title', panel, o.title);
  txt('p', 'pw-text', panel, o.text);
  const inputs = o.fields.map((f, i) => {
    const box = el('div', 'field', panel);
    const l = txt('label', 'field-label', box, f.label);
    const input = passwordInput(box, `pw-box-${i}`, audio);
    l.htmlFor = input.id;
    input.autocomplete = f.kind;
    return input;
  });
  const err = el('div', 'mp-status err pw-err', panel);
  err.setAttribute('role', 'status');
  const row = el('div', 'menu-row', panel);
  let gone = false;
  const shut = (): void => {
    if (gone) return;
    gone = true;
    document.removeEventListener('keydown', onKey, true);
    for (const i of inputs) i.value = '';
    ov.remove();
    o.onClose();
  };
  const go = key(row, o.yes, () => {
    if (go.disabled) return;
    const values = inputs.map((i) => i.value);
    const empty = values.findIndex((v) => !v);
    if (empty >= 0) { inputs[empty].focus(); return; }
    go.disabled = true;
    put(err, 'One moment…');
    err.classList.remove('err');
    void o.submit(values).then((bad) => {
      if (gone) return;
      go.disabled = false;
      if (bad === null) { shut(); return; }
      put(err, bad);
      err.classList.add('err');
      inputs[0].select();
    });
  }, audio, 'go');
  if (o.no) key(row, o.no, shut, audio);
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape' && o.no) { e.preventDefault(); shut(); }
    if (e.key === 'Enter' && inputs.includes(e.target as HTMLInputElement)) {
      e.preventDefault();
      const next = inputs[inputs.indexOf(e.target as HTMLInputElement) + 1];
      if (next && !next.value) next.focus(); else go.click();
    }
  };
  document.addEventListener('keydown', onKey, true);
  inputs[0]?.focus({ preventScroll: true });
  return shut;
}
