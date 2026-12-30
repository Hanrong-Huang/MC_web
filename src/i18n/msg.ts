// A text on its way: made in one place (a server, a death cause), read in
// another. No DOM and no tables here, so the server can use it too.

export type Val = string | number | Msg;
export type Vals = Record<string, Val>;
/** a text still to be translated: the English, and what goes into it */
export interface Msg { t: string; v?: Vals }

export function m(en: string, v?: Vals): Msg { return v ? { t: en, v } : { t: en }; }
