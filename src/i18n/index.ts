// Languages. The English text in the code is the key: t('Save and Quit') finds
// its Chinese in zh/, and English needs no table at all. So a new text is
// written where it is used, in English, and its translation goes into one of
// the zh/ files; tests/logic/i18n-test.ts lists every text that has none.
//
//   t('Day {n}', { n: 3 })               a sentence with values in it
//   tn(3, '{n} world', '{n} worlds')     one / many (English only needs both)
//   t('Open##door')                      ##... tells two uses of a word apart, never shown
//   m('Slept in {bed}', { bed: m('Bed') })  a text for later: put(), toast(), chat, a server
//   put(node, 'Options')                 text that stays on the page: it changes
//                                        by itself when the language does
//   putAttr(node, 'title', 'Close')      the same for title, aria-label, placeholder
//
// Messages made elsewhere (a server, a death cause) travel as a Msg, so every
// player reads them in their own language.

import { fill, m, type Msg, type Vals } from './msg';
export { english, m, typed, type Msg, type Text, type Val, type Vals } from './msg';

export type Lang = 'en' | 'zh';
export const LANGS: [Lang, string][] = [['en', 'English'], ['zh', '简体中文']];

const KEY = 'harocraft.lang';
let lang: Lang = 'en';
let table = Object.create(null) as Record<string, string>;
const listeners = new Set<() => void>();

export function getLang(): Lang { return lang; }
/** for dates and numbers */
export function locale(): string { return lang === 'zh' ? 'zh-CN' : 'en'; }

export function t(en: string, v?: Vals): string {
  const s = table[en] ?? (en.includes('##') ? en.slice(0, en.indexOf('##')) : en);
  if (!v) return s;
  const x = fill(s, v, msg, lang === 'zh' ? '、' : ', ');
  // (the space set for a Latin word or a key goes when what was filled in is Chinese)
  return lang === 'zh' ? x.replace(/(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '') : x;
}

/** `one` and `many` are both English; other languages translate `many`. */
export function tn(n: number, one: string, many: string, v?: Vals): string {
  return t(lang === 'en' && n === 1 ? one : many, { n, ...v });
}

export function msg(x: Msg | string): string { return typeof x === 'string' ? t(x) : t(x.t, x.v); }

// --- text that stays on the page --------------------------------------------------

type Attr = 'title' | 'aria-label' | 'placeholder' | 'data-label';
interface Kept { text?: Msg; attrs?: Partial<Record<Attr, Msg>> }
const kept = new WeakMap<Element, Kept>();
const keep = (e: Element): Kept => {
  let k = kept.get(e);
  if (!k) { kept.set(e, k = {}); e.setAttribute('data-t', ''); }
  return k;
};

export function put<E extends Element>(e: E, en: string | Msg, v?: Vals): E {
  const x = keep(e).text = typeof en === 'string' ? m(en, v) : en;
  e.textContent = msg(x);
  return e;
}

export function putAttr<E extends Element>(e: E, attr: Attr, en: string | Msg, v?: Vals): E {
  const x = (keep(e).attrs ??= {})[attr] = typeof en === 'string' ? m(en, v) : en;
  e.setAttribute(attr, msg(x));
  return e;
}

/** Text that is not ours (a name somebody typed): no longer translated. */
export function putRaw<E extends Element>(e: E, text: string): E {
  const k = kept.get(e);
  if (k) delete k.text;
  e.textContent = text;
  return e;
}

function refresh(): void {
  for (const e of document.querySelectorAll('[data-t]')) {
    const k = kept.get(e);
    if (k?.text) e.textContent = msg(k.text);
    for (const a in k?.attrs) e.setAttribute(a, msg(k.attrs[a as Attr]!));
  }
}

// --- choosing ------------------------------------------------------------------------

/** What was picked, or what the browser asks for. */
export function preferred(): Lang {
  try {
    const s = localStorage.getItem(KEY);
    if (s === 'en' || s === 'zh') return s;
  } catch { /* not kept */ }
  const first = (navigator.languages?.length ? navigator.languages : [navigator.language ?? 'en'])[0] ?? 'en';
  return /^zh\b/i.test(first) ? 'zh' : 'en';
}

let wanted: Lang = 'en';
/** Switch now, without a reload. `remember` = the player chose it. */
export async function setLang(l: Lang, remember = true): Promise<void> {
  wanted = l;
  if (remember) try { localStorage.setItem(KEY, l); } catch { /* not kept */ }
  // (no prototype: a text somebody else sent must not find "constructor")
  const next = Object.assign(Object.create(null), l === 'zh' ? (await import('./zh')).default : {}) as Record<string, string>;
  if (wanted !== l) return; // changed again meanwhile
  const changed = lang !== l;
  lang = l; table = next;
  document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'en';
  if (!changed) return;
  refresh();
  for (const f of [...listeners]) f();
}

/** After a switch: rebuild what put() can't reach (lists, canvases). Returns the way to stop. */
export function onLang(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
