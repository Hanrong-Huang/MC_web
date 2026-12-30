// The one list of chat commands: names, usage, help text, who may use them and
// where they work. The server (server/commands.ts), single player
// (localCommands.ts), the help panel and the typing suggestions all read it,
// and both runners are typed by it, so none of them can drift from the others.
// The commands are the same English words in every language; categories, help
// and argument names are translated where they are shown.

import { typed, type Msg, type Text } from '../i18n/msg';

/** What a word of a command is, for the suggestions. */
export type ArgKind =
  /** someone online / anyone the server knows (free text, online names offered) */
  | 'player' | 'anyone'
  | 'item' | 'warp' | 'command' | 'text' | 'number'
  | readonly string[];

export interface CommandArg { name: string; kind: ArgKind; opt?: boolean }

export type Category = 'Travel' | 'Friends' | 'Your land' | 'Worlds' | 'Account' | 'Info' | 'This world' | 'Players' | 'Moderation';
/** Order of the sections in the help panel. */
export const CATEGORIES: Category[] = ['Travel', 'Friends', 'Your land', 'Worlds', 'Account', 'Info', 'This world', 'Players', 'Moderation'];

export interface CommandSpec {
  name: string;
  aliases?: readonly string[];
  args: readonly CommandArg[];
  help: string;
  cat: Category;
  admin?: boolean;
  /** only for admins of the whole server, not for the creator of one world */
  boss?: true;
  /** works in single player too (`true` = the same way) */
  sp?: true | { args?: readonly CommandArg[]; help?: string };
  /** only in single player / only on a server */
  only?: 'sp' | 'mp';
}

const player: CommandArg = { name: 'player', kind: 'player' };
const anyone: CommandArg = { name: 'player', kind: 'anyone' };
const optPlayer: CommandArg = { ...player, opt: true };
const coords: CommandArg[] = [{ name: 'x', kind: 'number' }, { name: 'y', kind: 'number' }, { name: 'z', kind: 'number' }];
const reason: CommandArg = { name: 'reason', kind: 'text', opt: true };
const mode: CommandArg = { name: 'survival|creative', kind: ['survival', 'creative'] };
const item: CommandArg = { name: 'item', kind: 'item' };
const count: CommandArg = { name: 'count', kind: 'number', opt: true };

const TABLE = [
  // travel
  { name: 'home', args: [], cat: 'Travel', sp: true, help: 'Go to your home (set it with /sethome).' },
  { name: 'sethome', args: [], cat: 'Travel', sp: true, help: 'Make where you stand your home.' },
  { name: 'spawn', args: [], cat: 'Travel', sp: true, help: 'Go to the world spawn.' },
  { name: 'back', args: [], cat: 'Travel', sp: true, help: 'Go back to where you died or teleported from.' },
  { name: 'tpa', args: [player], cat: 'Travel', help: 'Ask to teleport to a player. They have a minute to answer.' },
  { name: 'tpaccept', aliases: ['tpyes'], args: [optPlayer], cat: 'Travel', help: 'Say yes to a teleport request.' },
  { name: 'tpdeny', aliases: ['tpno'], args: [optPlayer], cat: 'Travel', help: 'Say no to a teleport request.' },
  { name: 'warp', args: [{ name: 'name', kind: 'warp' }], cat: 'Travel', help: 'Go to a public place set up for everyone.' },
  { name: 'warps', args: [], cat: 'Travel', help: 'List the public places.' },
  // friends
  { name: 'msg', aliases: ['tell', 'w'], args: [player, { name: 'message', kind: 'text' }], cat: 'Friends', help: 'Whisper to one player.' },
  { name: 'r', aliases: ['reply'], args: [{ name: 'message', kind: 'text' }], cat: 'Friends', help: 'Answer the last whisper.' },
  { name: 'who', aliases: ['list', 'online'], args: [{ ...anyone, opt: true }], cat: 'Friends', help: 'Who is online, or more about one player.' },
  // land
  { name: 'claim', args: [{ name: 'radius', kind: 'number', opt: true }], cat: 'Your land', help: 'Protect the land around you: only you and people you trust can build, open chests or blow things up there.' },
  { name: 'unclaim', args: [], cat: 'Your land', help: 'Give up the claim you are standing in.' },
  { name: 'trust', args: [anyone], cat: 'Your land', help: 'Let a friend build on all your land.' },
  { name: 'untrust', args: [anyone], cat: 'Your land', help: 'Stop a player building on your land.' },
  { name: 'claims', args: [], cat: 'Your land', help: 'Your land, who you trust, and whose land this is.' },
  // worlds
  { name: 'worlds', aliases: ['leave'], args: [], cat: 'Worlds', help: 'Save, leave this world and go to the list of worlds.' },
  { name: 'link', aliases: ['invite'], args: [], cat: 'Worlds', help: 'Copy a link that brings friends straight to this world.' },
  // account
  { name: 'password', args: [], cat: 'Account', help: 'Change your password for this server (a private box opens).' },
  { name: 'login', args: [], cat: 'Account', help: 'Become an admin of the whole server with its owner\'s password (a private box opens).' },
  { name: 'logout', args: [], cat: 'Account', admin: true, boss: true, help: 'Stop being an admin of the server.' },
  // info
  { name: 'help', aliases: ['?', 'commands'], args: [{ name: 'command', kind: 'command', opt: true }], cat: 'Info', sp: true, help: 'Show the commands you can use, or how to use one.' },
  { name: 'ping', args: [], cat: 'Info', sp: { help: 'How fast the server answers (there is none in single player).' }, help: 'How fast the server answers you.' },
  { name: 'seed', args: [], cat: 'Info', admin: true, sp: true, help: 'Show the world seed.' },
  // the world
  { name: 'time', args: [{ name: 'set', kind: ['set'] }, { name: 'day|noon|sunset|night|midnight|0-1', kind: ['day', 'noon', 'sunset', 'night', 'midnight'] }], cat: 'This world', admin: true, sp: true, help: 'Set the time of day.' },
  { name: 'weather', args: [{ name: 'clear|rain|thunder', kind: ['clear', 'rain', 'thunder'] }, { name: 'seconds', kind: 'number', opt: true }], cat: 'This world', admin: true, sp: { args: [{ name: 'clear|rain|thunder', kind: ['clear', 'rain', 'thunder'] }] }, help: 'Change the weather.' },
  { name: 'setspawn', args: [], cat: 'This world', admin: true, help: 'Make where you stand the world spawn.' },
  { name: 'setwarp', args: [{ name: 'name', kind: 'warp' }], cat: 'This world', admin: true, help: 'Make where you stand a public place for /warp.' },
  { name: 'delwarp', args: [{ name: 'name', kind: 'warp' }], cat: 'This world', admin: true, help: 'Remove a public place.' },
  // players
  { name: 'tp', aliases: ['teleport'], args: [optPlayer, { ...player, name: 'player | x y z' }], cat: 'Players', admin: true, sp: { args: coords, help: 'Teleport to coordinates (~ means from where you are).' }, help: 'Teleport to a player or to coordinates, or move someone (~ means from where they are).' },
  { name: 'tphere', args: [player], cat: 'Players', admin: true, help: 'Bring a player to you.' },
  { name: 'gamemode', aliases: ['gm'], args: [mode, optPlayer], cat: 'Players', admin: true, sp: { args: [mode] }, help: 'Switch a game mode.' },
  { name: 'give', args: [player, item, count], cat: 'Players', admin: true, sp: { args: [item, count] }, help: 'Give items by name.' },
  { name: 'heal', args: [optPlayer], cat: 'Players', admin: true, sp: { args: [] }, help: 'Refill health and hunger.' },
  { name: 'say', args: [{ name: 'message', kind: 'text' }], cat: 'Players', admin: true, help: 'Announce something to everyone.' },
  // moderation
  { name: 'kick', args: [player, reason], cat: 'Moderation', admin: true, help: 'Disconnect a player. They can come back after a minute.' },
  { name: 'ban', args: [anyone, reason], cat: 'Moderation', admin: true, help: 'Keep a player out of this world until /unban.' },
  { name: 'unban', aliases: ['pardon'], args: [anyone], cat: 'Moderation', admin: true, help: 'Let a banned player back in.' },
  { name: 'bans', args: [], cat: 'Moderation', admin: true, help: 'List who is banned.' },
  { name: 'mute', args: [player, { name: 'minutes', kind: 'number', opt: true }], cat: 'Moderation', admin: true, help: 'Stop a player chatting (10 minutes unless you say how long).' },
  { name: 'unmute', args: [anyone], cat: 'Moderation', admin: true, help: 'Let a player chat again.' },
  { name: 'resetpw', args: [anyone], cat: 'Moderation', admin: true, boss: true, help: 'Give a player who forgot their password a temporary one.' },
  { name: 'op', args: [player], cat: 'Moderation', admin: true, help: 'Make a player a moderator of this world until they leave.' },
  { name: 'deop', args: [player], cat: 'Moderation', admin: true, help: 'Take that away again.' },
  { name: 'serverban', args: [anyone, reason], cat: 'Moderation', admin: true, boss: true, help: 'Keep an account out of every world on this server.' },
  { name: 'serverunban', args: [anyone], cat: 'Moderation', admin: true, boss: true, help: 'Let an account back onto the server.' },
] as const satisfies readonly CommandSpec[];

export type CommandName = typeof TABLE[number]['name'];
/** The commands that also work in single player. */
export type LocalCommandName = Extract<typeof TABLE[number], { sp: unknown }>['name'];

export const COMMANDS: readonly CommandSpec[] = TABLE;

export function findCommand(raw: string): CommandSpec | undefined {
  const n = raw.replace(/^\//, '').toLowerCase();
  return COMMANDS.find((c) => c.name === n || c.aliases?.includes(n));
}

/** `admin` = may moderate this world, `boss` = admin of the whole server. */
export interface CommandScope { single: boolean; admin: boolean; boss?: boolean }

/** The arguments and help text as they are here (single player or a server). */
export function argsOf(c: CommandSpec, single: boolean): readonly CommandArg[] {
  return single && typeof c.sp === 'object' && c.sp.args ? c.sp.args : c.args;
}
export function helpOf(c: CommandSpec, single: boolean): string {
  return single && typeof c.sp === 'object' && c.sp.help ? c.sp.help : c.help;
}
/** How to type it, word by word. (words to be typed as they are stay English) */
export function usageWords(c: CommandSpec, single = false): Msg[] {
  return [{ t: `/${c.name}` }, ...argsOf(c, single).map((a): Msg => {
    if (a.name === 'set') return { t: 'set' };
    return { t: a.opt ? '[{a}]' : '<{a}>', v: { a: typeof a.kind === 'string' ? { t: a.name } : a.name } };
  })];
}
/** The same as one text. */
export function usageOf(c: CommandSpec, single = false): Msg {
  const w = usageWords(c, single);
  return { t: w.map((_, i) => `{${i}}`).join(' '), v: Object.fromEntries(w.map((x, i) => [i, x])) };
}
export function visibleCommands(s: CommandScope): CommandSpec[] {
  return COMMANDS.filter((c) => s.single ? !!c.sp : c.boss ? !!s.boss : !c.admin || s.admin);
}

/** Split a command line into words; "two words" in quotes stay together (an
 *  older character's name can have a space). */
export function splitWords(line: string): string[] {
  const out: string[] = [];
  for (const m of line.matchAll(/"([^"]*)"?|(\S+)/g)) out.push(m[1] ?? m[2]);
  return out;
}
export const quoteWord = (w: string): string => (/\s/.test(w) ? `"${w}"` : w);

/** What the words picked from a list mean: [the word, its text]. */
export const CHOICES: Readonly<Record<string, string>> = {
  survival: 'Survival', creative: 'Creative',
  day: 'day##time', noon: 'noon##time', sunset: 'sunset##time', night: 'night##time', midnight: 'midnight##time',
  clear: 'clear##weather', rain: 'rain##weather', thunder: 'thunder##weather',
};

export const TIMES: Record<string, number> = { day: 0.05, noon: 0.25, sunset: 0.48, night: 0.6, midnight: 0.75 };

/** `/time set <value>` → the day fraction, or null. */
export function parseTime(args: string[]): number | null {
  const [sub, value] = args;
  const v = sub === 'set' && value !== undefined ? TIMES[value] ?? Number(value) : NaN;
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v % 1 : null;
}
export function parseMode(raw: string | undefined): 'survival' | 'creative' | null {
  return raw === 'survival' || raw === 's' || raw === '0' ? 'survival'
    : raw === 'creative' || raw === 'c' || raw === '1' ? 'creative' : null;
}
export function parseWeather(raw: string | undefined): 'clear' | 'rain' | 'thunder' | null {
  return raw === 'clear' || raw === 'rain' || raw === 'thunder' ? raw : null;
}
/** A coordinate: a number, or ~ / ~n relative to `base`. */
export function parseCoord(raw: string, base: number): number | null {
  if (raw.startsWith('~')) {
    const off = raw.length > 1 ? Number(raw.slice(1)) : 0;
    return Number.isFinite(off) ? base + off : null;
  }
  const v = raw === '' ? NaN : Number(raw);
  return Number.isFinite(v) ? v : null;
}

// --- typing suggestions ----------------------------------------------------------

export interface SuggestData {
  scope: CommandScope;
  players: string[];
  warps: string[];
  /** item names (loaded when first needed) */
  items: () => string[];
  /** what an item is called in the player's language */
  label?: (item: string) => string;
}
export interface Suggestion {
  text: string;
  note: Text;
  /** the note is what the word is called: worth showing even where there is little room */
  named?: true;
}
export interface SuggestResult {
  /** what the line reads once a suggestion is taken = head + text + space */
  head: string;
  list: Suggestion[];
  /** usage of the command being typed, and which argument the cursor is on */
  usage: Msg[] | null;
  arg: number;
}

/** What could come next in a command line. */
export function suggest(line: string, data: SuggestData, max = 40): SuggestResult | null {
  if (!line.startsWith('/')) return null;
  const { single } = data.scope;
  const visible = visibleCommands(data.scope);
  const sp = line.search(/\s/);
  if (sp < 0) {
    const typed = line.slice(1).toLowerCase();
    const starts = visible.filter((c) => c.name.startsWith(typed));
    const alias = visible.filter((c) => !starts.includes(c) && c.aliases?.some((a) => a.startsWith(typed)));
    return {
      head: '/', usage: null, arg: -1,
      list: [...starts, ...alias].slice(0, max).map((c) => ({ text: c.name, note: helpOf(c, single) })),
    };
  }
  const c = findCommand(line.slice(1, sp));
  if (!c || !visible.includes(c)) return null;
  // the word being typed is the last one; everything before it stays as it is
  const rest = line.slice(sp + 1);
  const words = [...rest.matchAll(/"([^"]*)("?)|\S+/g)];
  const end = words[words.length - 1];
  const open = end && end.index + end[0].length === rest.length && !end[2] ? end[0] : '';
  const word = open.replace(/^"/, '').toLowerCase();
  const head = line.slice(0, line.length - open.length);
  const done = words.length - (open ? 1 : 0);
  const args = argsOf(c, single);
  const arg = args[Math.min(done, args.length - 1)];
  const usage = usageWords(c, single);
  if (!arg || (done >= args.length && arg.kind !== 'text')) return { head, list: [], usage, arg: args.length ? done : -1 };
  let pool: string[] = [];
  let notes: ((s: string) => Text) | null = null, named = false;
  const k = arg.kind;
  if (typeof k !== 'string') { pool = [...k]; notes = (s) => CHOICES[s] ?? ''; named = true; }
  else if (k === 'player' || k === 'anyone') pool = data.players;
  else if (k === 'warp') pool = data.warps;
  else if (k === 'command') { pool = visible.map((v) => v.name); notes = (s) => helpOf(findCommand(s)!, single); }
  else if (k === 'item' && word) {
    pool = data.items();
    const { label } = data;
    if (label) { notes = (s) => typed(label(s)); named = true; }
  }
  // (an item is found by what it is called as well)
  const low = pool.map((p) => [p, k === 'item' && data.label ? [p.toLowerCase(), data.label(p).toLowerCase()] : [p.toLowerCase()]] as const);
  const starts = low.filter(([, l]) => l.some((x) => x.startsWith(word)));
  const list = [...starts, ...(word ? low.filter((p) => !starts.includes(p) && p[1].some((x) => x.includes(word))) : [])]
    .slice(0, max).map(([text]): Suggestion => ({ text: quoteWord(text), note: notes ? notes(text) : '', ...(named ? { named } : {}) }));
  return { head, list, usage, arg: done };
}
