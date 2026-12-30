// What the chat commands do in single player: everything is yours, so the
// admin ones are open too. Names, usage and help come from the shared table
// (commands.ts), the same one the server uses.

import { m, t, type Text } from '../i18n';
import { modeName, placeText, type NetMode, type NetWeather, type Place } from './protocol';
import { findItem, readItem } from './items';
import {
  CHOICES, findCommand, parseCoord, parseMode, parseTime, parseWeather, splitWords, usageOf, type LocalCommandName,
} from './commands';

/** The parts of the game a command can touch. */
export interface LocalHost {
  say(text: Text): void;
  here(): Place;
  /** no y = the surface there */
  teleport(to: Place): void;
  toSpawn(): void;
  home: Place | null;
  back: Place | null;
  setTime(v: number): void;
  setWeather(kind: NetWeather): void;
  setMode(mode: NetMode): void;
  give(item: string, count: number): void;
  heal(): void;
  seed(): number;
  help(which: string | undefined): void;
}

type Run = (h: LocalHost, args: string[], usage: () => void) => void;

const jump = (h: LocalHost, go: () => void): void => { const from = h.here(); go(); h.back = from; };

const RUN: Record<LocalCommandName, Run> = {
  home(h) {
    const to = h.home;
    if (!to) { h.say('You have no home yet. Type /sethome where you want it. Going to spawn.'); jump(h, () => h.toSpawn()); return; }
    jump(h, () => h.teleport(to));
    h.say('Welcome home.');
  },
  sethome(h) { h.home = h.here(); h.say('Home set. Use /home to come back.'); },
  spawn(h) { jump(h, () => h.toSpawn()); h.say('Teleported to spawn.'); },
  back(h) {
    const to = h.back;
    if (!to) { h.say('Nowhere to go back to yet.'); return; }
    jump(h, () => h.teleport(to));
    h.say('Back where you were.');
  },
  help(h, [which]) { h.help(which); },
  ping(h) { h.say('Single player: there is no server to ask.'); },
  seed(h) { h.say(m('Seed: {seed}', { seed: h.seed() })); },
  time(h, args, usage) {
    const v = parseTime(args);
    if (v === null) { usage(); return; }
    h.setTime(v);
    h.say(m('Time set to {time}.', { time: CHOICES[args[1]] ? m(CHOICES[args[1]]) : args[1] }));
  },
  weather(h, [raw], usage) {
    const kind = parseWeather(raw);
    if (!kind) { usage(); return; }
    h.setWeather(kind);
    h.say(m('Weather set to {weather}.', { weather: m(CHOICES[kind]) }));
  },
  tp(h, args, usage) {
    if (args.length !== 3) { usage(); h.say('There are no other players to teleport to in single player.'); return; }
    const p = h.here();
    const x = parseCoord(args[0], p.x), y = parseCoord(args[1], p.y), z = parseCoord(args[2], p.z);
    if (x === null || y === null || z === null) { h.say('Coordinates must be numbers (or ~ for relative).'); return; }
    const to: Place = { x, y, z, dim: p.dim };
    jump(h, () => h.teleport(to));
    h.say(m('Teleported to {place}.', { place: placeText(to) }));
  },
  gamemode(h, [raw], usage) {
    const mode = parseMode(raw);
    if (!mode) { usage(); return; }
    h.setMode(mode);
    h.say(m('Your game mode is now {mode}.', { mode: modeName(mode) }));
  },
  give(h, args, usage) {
    const { item, count } = readItem(args), n = count !== undefined ? Math.floor(Number(count)) : 1;
    if (!item || n < 1) { usage(); return; }
    const it = findItem(item, t);
    if (!it) { h.say(m('There is no item called "{item}".', { item })); return; }
    h.give(it.name, Math.min(n, 64 * 36));
  },
  heal(h) { h.heal(); h.say('You feel refreshed.'); },
};

export function runLocal(text: string, h: LocalHost): void {
  const [head = '', ...args] = splitWords(text.slice(1).trim());
  const c = findCommand(head);
  if (!c) { h.say(m('Unknown command /{name}. Type /help for the list.', { name: head })); return; }
  if (!c.sp) { h.say(m('/{name} only works on a server.', { name: c.name })); return; }
  RUN[c.name as LocalCommandName](h, args, () => h.say(m('Usage: {usage}', { usage: usageOf(c, true) })));
}
