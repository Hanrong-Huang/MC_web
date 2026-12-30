// A text on its way: the English it is written in and what goes into it. The
// servers make these too (so nothing here knows a page), and whoever gets one
// sees it in their own language.
//
// What somebody typed (a name, a reason, a chat line) only ever goes in as a
// value: values are put in as they are, never looked up or filled in again.

export type Val = string | number | Msg | readonly Val[];
export type Vals = Record<string, Val>;
export interface Msg { t: string; v?: Vals }
/** Our own words: a Msg, or just its English when nothing goes into it. */
export type Text = string | Msg;

export function m(en: string, v?: Vals): Msg { return v ? { t: en, v } : { t: en }; }

/** Somebody else's words where a Text is wanted. */
export const typed = (s: string): Msg => ({ t: '{s}', v: { s } });

const HAN = /[\u3400-\u9fff]/, WORD = /^[\w-]$/;

/** Put the values in. `say` turns a Msg inside into words, `and` goes between
 *  the parts of a list. Between Chinese and a word in Latin letters (a name)
 *  goes a space, so the translations needn't guess what a value will be. */
export function fill(s: string, v: Vals, say: (x: Msg) => string, and: string): string {
  const show = (x: Val): string => (Array.isArray(x) ? (x as readonly Val[]).map(show).join(and) : typeof x === 'object' ? say(x as Msg) : String(x));
  return s.replace(/\{(\w+)\}/g, (all, k: string, at: number) => {
    if (v[k] === undefined) return all;
    const x = show(v[k]);
    if (!/[a-z]/i.test(x)) return x;
    const l = HAN.test(s[at - 1] ?? '') && WORD.test(x[0]), r = HAN.test(s[at + all.length] ?? '') && WORD.test(x[x.length - 1]);
    return `${l ? ' ' : ''}${x}${r ? ' ' : ''}`;
  });
}

/** In English, whatever the language (server logs, tests). */
export function english(x: Text): string {
  const { t, v } = typeof x === 'string' ? { t: x, v: undefined } : x;
  const s = t.includes('##') ? t.slice(0, t.indexOf('##')) : t;
  return v ? fill(s, v, english, ', ') : s;
}
