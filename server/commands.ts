// What the chat commands do on a server (run by WorldCore for any chat line
// starting with "/"). Their names, usage, help and who may use them are in
// src/net/commands.ts, the one table the game's help panel and suggestions
// read too. Who moderates a world: its creator, whoever they /op, and the
// server's admins (who gave its ADMIN_PASSWORD), in every world.
//
// Anything that has to happen inside a player's game (moving them, changing
// their mode, handing them items) goes to that client as a `cmd` action.

import type { Conn, WorldCore, Place } from './core';
import { m, typed, type Msg, type Text } from '../src/i18n/msg';
import { agoText, dimName, minutesText, modeName, placeText, type Claim, type NetAction } from '../src/net/protocol';
import { findItem, readItem } from '../src/net/items';
import {
  CHOICES, findCommand, helpOf, parseCoord, parseMode, parseTime, parseWeather, quoteWord, splitWords, usageOf, visibleCommands,
  type CommandName,
} from '../src/net/commands';
import { CLAIM_RADIUS, CLAIM_RADIUS_MAX, CLAIMS_PER_PLAYER, SPAWN_CLEAR, claimAt, overlaps, sameName } from '../src/net/claims';

type Run = (core: WorldCore, c: Conn, args: string[], usage: () => void) => void;

const ASK_SECS = 60;
const MAX_WARPS = 60;
const MAX_TRUST = 30;

const act = (core: WorldCore, c: Conn, a: NetAction): void => core.send(c, { t: 'cmd', a });
/** Answers that several commands give. */
const SAY = {
  later: m('Try again in a moment.'),
  failed: m('That did not work. Try again in a moment.'),
  here: m('You are already here.'),
  notOnline: (name: string) => m('No player called "{name}" is online.', { name }),
  notSeen: (name: string) => m('Nobody called "{name}" has played here.', { name }),
  noWarp: (name: string) => m('There is no warp called "{name}". /warps lists them.', { name }),
  wentTo: (name: string) => m('Teleported to {place}.', { place: name }),
};

function teleport(core: WorldCore, who: Conn, to: Place, note: Text): void {
  core.sendTo(who, { do: 'teleport', x: to.x, y: to.y, z: to.z, dim: to.dim });
  core.say(who, note);
}

function spawnOf(core: WorldCore, c: Conn): void {
  const s = core.data.spawn;
  core.sendTo(c, { do: 'spawn', ...(s ? { at: { x: s.x, y: s.y, z: s.z } } : {}) });
}

/** The online player called that, or a line saying there is none. */
function online(core: WorldCore, c: Conn, name: string | undefined, usage: () => void): Conn | null {
  if (!name) { usage(); return null; }
  const t = core.findPlayer(name);
  if (!t) core.say(c, SAY.notOnline(name));
  return t;
}
const orSelf = (core: WorldCore, c: Conn, name: string | undefined): Conn | null => (name ? online(core, c, name, () => {}) : c);

/** Any character by name, online or not (a name nobody has comes back as typed). */
const anyName = (core: WorldCore, name: string): string => core.findPlayer(name)?.name ?? core.knownName(name) ?? name;

function whisper(core: WorldCore, c: Conn, t: Conn, text: string): void {
  if (!core.mayTalk(c)) return;
  core.send(t, { t: 'whisper', name: c.name, text });
  core.send(c, { t: 'whisper', name: t.name, text, mine: true });
  t.whisper = c.name;
  c.whisper = t.name;
}

/** Take the teleport request the player means: the named one, or the newest. */
function takeRequest(core: WorldCore, c: Conn, name: string | undefined): Conn | null {
  const now = core.now();
  const list = (core.requests.get(c.id) ?? []).filter((r) => r.until > now && core.conns.get(r.from)?.joined);
  const who = name ? core.findPlayer(name) : null;
  const r = name ? list.find((x) => x.from === who?.id) : list[list.length - 1];
  core.requests.set(c.id, list.filter((x) => x !== r));
  if (!r) { core.say(c, name ? m('{name} has not asked to teleport to you.', { name }) : m('Nobody is asking to teleport to you.')); return null; }
  return core.conns.get(r.from) ?? null;
}

/** The world's creator and the server's admins answer to nobody but an admin. */
function untouchable(core: WorldCore, c: Conn, t: Conn | null): boolean {
  if (!t || c.who.boss || !(t.who.boss || t.who.owner)) return false;
  core.say(c, t.who.boss ? m('{name} is an admin of this server.', { name: t.name }) : m('This is {name}\'s world.', { name: t.name }));
  return true;
}

function bar(core: WorldCore, c: Conn, name: string | undefined, reason: string, on: boolean, usage: () => void): void {
  if (!name) { usage(); return; }
  if (sameName(name, c.name)) { core.say(c, 'You cannot ban yourself.'); return; }
  const t = core.online().find((o) => sameName(o.name, name));
  void core.opts.host.bar(name, c.name, reason, on, t && t.ip !== '?' && t.ip !== c.ip ? t.ip : undefined)
    .then((said) => core.say(c, said), () => core.say(c, SAY.failed));
}

function size(l: Claim): Msg {
  const v = { w: l.x2 - l.x1 + 1, d: l.z2 - l.z1 + 1, x: Math.round((l.x1 + l.x2) / 2), z: Math.round((l.z1 + l.z2) / 2) };
  return l.d === 'overworld' ? m('{w} by {d} blocks around {x}, {z}', v) : m('{w} by {d} blocks around {x}, {z} ({dim})', { ...v, dim: dimName(l.d) });
}
const theirLand = (owner: string): Msg => m('This is {name}\'s land.', { name: owner });
const ownLand = (core: WorldCore, name: string): Claim[] => core.data.claims.filter((l) => sameName(l.o, name));
function landChanged(core: WorldCore): void { core.dirtyMeta = true; core.info('claims'); }
const warpKey = (core: WorldCore, name: string): string | undefined => [...core.data.warps.keys()].find((k) => sameName(k, name));

const RUN: Record<CommandName, Run> = {
  // --- travel ---
  home(core, c) {
    const h = core.data.homes.get(c.name);
    if (!h) { core.say(c, 'You have no home yet. Stand somewhere and type /sethome. Sending you to spawn.'); spawnOf(core, c); return; }
    teleport(core, c, h, 'Welcome home.');
  },
  sethome(core, c) {
    const here = core.placeOf(c);
    if (!here) { core.say(c, SAY.later); return; }
    core.data.homes.set(c.name, here);
    core.dirtyMeta = true;
    core.say(c, m('Home set at {place}. Use /home to come back.', { place: placeText(here) }));
  },
  spawn(core, c) { spawnOf(core, c); core.say(c, 'Teleported to spawn.'); },
  back(core, c) {
    const b = c.back;
    if (!b) { core.say(c, 'Nowhere to go back to yet.'); return; }
    teleport(core, c, b, 'Back where you were.');
  },
  tpa(core, c, [name], usage) {
    const t = online(core, c, name, usage);
    if (!t) return;
    if (t === c) { core.say(c, SAY.here); return; }
    const now = core.now();
    const list = (core.requests.get(t.id) ?? []).filter((r) => r.until > now);
    if (list.some((r) => r.from === c.id)) { core.say(c, m('You already asked {name}. Wait for an answer.', { name: t.name })); return; }
    if (list.length >= 5) { core.say(c, m('{name} has too many requests right now.', { name: t.name })); return; }
    core.requests.set(t.id, [...list, { from: c.id, until: now + ASK_SECS * 1000 }]);
    core.say(c, m('Asked {name}. They have a minute to answer.', { name: t.name }));
    core.say(t, m('{name} wants to teleport to you. Type /tpaccept or /tpdeny.', { name: c.name }));
    core.send(t, { t: 'ask', id: `tpa:${c.id}`, text: m('{name} wants to teleport to you', { name: c.name }), yes: `/tpaccept ${quoteWord(c.name)}`, no: `/tpdeny ${quoteWord(c.name)}`, secs: ASK_SECS });
  },
  tpaccept(core, c, [name]) {
    const who = takeRequest(core, c, name);
    if (!who) return;
    const to = core.placeOf(c);
    if (!to) { core.say(c, SAY.later); return; }
    teleport(core, who, to, m('{name} said yes. You are with them now.', { name: c.name }));
    core.say(c, m('{name} is here.', { name: who.name }));
  },
  tpdeny(core, c, [name]) {
    const who = takeRequest(core, c, name);
    if (!who) return;
    core.say(who, m('{name} said no.', { name: c.name }));
    core.say(c, m('Told {name} no.', { name: who.name }));
  },
  warp(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const key = warpKey(core, name), to = key && core.data.warps.get(key);
    if (!to) { core.say(c, SAY.noWarp(name)); return; }
    teleport(core, c, to, SAY.wentTo(key));
  },
  warps(core, c) {
    const all = [...core.data.warps.keys()];
    core.say(c, all.length ? m('Warps: {list}. Go to one with /warp and its name.', { list: all }) : m('There are no warps yet. Whoever runs the world makes them with /setwarp and a name.'));
  },

  // --- friends ---
  msg(core, c, [name, ...words], usage) {
    const text = words.join(' ').trim();
    if (!name || !text) { usage(); return; }
    const t = online(core, c, name, usage);
    if (t) whisper(core, c, t, text);
  },
  r(core, c, words, usage) {
    const text = words.join(' ').trim();
    if (!text) { usage(); return; }
    const t = c.whisper ? core.online().find((o) => o.name === c.whisper) : undefined;
    if (!t) { core.say(c, c.whisper ? m('{name} is not online any more.', { name: c.whisper }) : m('Nobody has whispered to you yet.')); return; }
    whisper(core, c, t, text);
  },
  who(core, c, [name]) {
    if (!name) {
      const on = core.online();
      const who = on.map((o): Msg => {
        const name = `${o.name}${o.admin ? '*' : ''}`;
        return o.pose?.dim === 'nether' ? m('{name} ({dim})', { name, dim: dimName('nether') }) : typed(name);
      });
      core.say(c, m('Online ({n}): {list}', { n: on.length, list: who }));
      return;
    }
    const real = anyName(core, name), t = core.online().find((o) => o.name === real);
    const land = ownLand(core, real).length;
    const more: Msg[] = land ? [m(land === 1 ? '{n} claim' : '{n} claims', { n: land })] : [];
    if (t) {
      const dim = dimName(t.pose?.dim ?? 'overworld');
      core.say(c, m('{name}: {list}.', { name: t.name, list: [
        m('online'), ...(t.admin ? [m('admin')] : []), modeName(t.mode),
        c.admin && t.pose ? m('in the {dim} at {place}', { dim, place: placeText({ ...core.placeOf(t)!, dim: 'overworld' }) }) : m('in the {dim}', { dim }), ...more,
      ] }));
      return;
    }
    const a = core.data.people.get(real);
    if (!a && !core.knownName(name)) { core.say(c, SAY.notSeen(name)); return; }
    core.say(c, m('{name}: {list}.', { name: real, list: [
      m('offline'), ...(a ? [m('last here {when}', { when: agoText(core.now() - a.seen) })] : []), ...more, ...(core.data.bans.has(real.toLowerCase()) ? [m('banned')] : []),
    ] }));
  },

  // --- land ---
  claim(core, c, [raw]) {
    const here = core.placeOf(c);
    const r = raw === undefined ? CLAIM_RADIUS : Math.floor(Number(raw));
    if (!here) { core.say(c, SAY.later); return; }
    if (!Number.isFinite(r) || r < 2 || r > CLAIM_RADIUS_MAX) { core.say(c, m('The radius can be 2 to {most} blocks ({n} if you leave it out).', { most: CLAIM_RADIUS_MAX, n: CLAIM_RADIUS })); return; }
    const mine = ownLand(core, c.name);
    if (mine.length >= CLAIMS_PER_PLAYER && !c.admin) { core.say(c, m('You already have {n} claims, the most anyone can have. /unclaim one first.', { n: mine.length })); return; }
    const x = Math.floor(here.x), z = Math.floor(here.z);
    const land: Claim = {
      id: core.data.claims.reduce((n, l) => Math.max(n, l.id), 0) + 1, o: c.name, d: here.dim,
      x1: x - r, z1: z - r, x2: x + r, z2: z + r, t: mine[0]?.t.slice() ?? [],
    };
    const other = core.data.claims.find((l) => overlaps(l, land));
    if (other) { core.say(c, other.o === c.name ? m('That overlaps land you already have.') : m('Too close to {name}\'s land. Move away or use a smaller radius.', { name: other.o })); return; }
    const s = core.data.spawn ?? core.data.seedSpawn;
    if (s && !c.admin && here.dim === 'overworld' && x + r >= s.x - SPAWN_CLEAR && x - r <= s.x + SPAWN_CLEAR && z + r >= s.z - SPAWN_CLEAR && z - r <= s.z + SPAWN_CLEAR) {
      core.say(c, 'The land around the world spawn is for everyone. Claim a bit farther away.');
      return;
    }
    core.data.claims.push(land);
    landChanged(core);
    core.say(c, m('This land is yours now: {size}, from the bottom to the sky. Let friends in with /trust and their name.', { size: size(land) }));
  },
  unclaim(core, c) {
    const here = core.placeOf(c);
    const land = here && claimAt(core.data.claims, here.dim, here.x, here.z);
    if (!land) { core.say(c, 'Nobody owns this spot. Stand inside the claim you want to give up.'); return; }
    if (!sameName(land.o, c.name) && !c.admin) { core.say(c, theirLand(land.o)); return; }
    core.data.claims = core.data.claims.filter((l) => l !== land);
    landChanged(core);
    core.say(c, sameName(land.o, c.name) ? m('This land is free again.') : m('{name}\'s claim is gone.', { name: land.o }));
  },
  trust(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const real = core.findPlayer(name)?.name ?? core.knownName(name);
    if (!real) { core.say(c, SAY.notSeen(name)); return; }
    if (sameName(real, c.name)) { core.say(c, 'It is your own land already.'); return; }
    const mine = ownLand(core, c.name);
    if (!mine.length) { core.say(c, 'You have no land yet. Stand where you want it and type /claim.'); return; }
    for (const l of mine) if (!l.t.some((t) => sameName(t, real)) && l.t.length < MAX_TRUST) l.t.push(real);
    landChanged(core);
    core.say(c, m('{name} can now build on your land.', { name: real }));
    const t = core.online().find((o) => o.name === real);
    if (t) core.say(t, m('{name} lets you build on their land.', { name: c.name }));
  },
  untrust(core, c, [name], usage) {
    if (!name) { usage(); return; }
    let n = 0;
    const real = anyName(core, name);
    for (const l of ownLand(core, c.name)) { const was = l.t.length; l.t = l.t.filter((t) => !sameName(t, real)); n += was - l.t.length; }
    if (!n) { core.say(c, m('{name} was not trusted on your land.', { name: real })); return; }
    landChanged(core);
    core.say(c, m('{name} can no longer build on your land.', { name: real }));
  },
  claims(core, c) {
    const here = core.placeOf(c), at = here && claimAt(core.data.claims, here.dim, here.x, here.z);
    if (at && !sameName(at.o, c.name)) core.say(c, at.t.some((t) => sameName(t, c.name)) ? m('This is {name}\'s land. You may build here.', { name: at.o }) : theirLand(at.o));
    const mine = ownLand(core, c.name);
    if (!mine.length) { core.say(c, m('You have no land of your own. /claim protects the {n} blocks around you.', { n: CLAIM_RADIUS })); return; }
    mine.forEach((l, i) => core.say(c, m(l === at ? 'Claim {n} of {most}: {size} (you are here)' : 'Claim {n} of {most}: {size}', { n: i + 1, most: CLAIMS_PER_PLAYER, size: size(l) })));
    core.say(c, mine[0].t.length ? m('Trusted: {list}', { list: mine[0].t }) : m('Trusted: nobody yet. Add friends with /trust and their name.'));
  },

  // --- account ---
  worlds(core, c) { core.say(c, 'Type /worlds alone in the game to go to the list of worlds.'); },
  link(core, c) { core.say(c, 'Type /link alone in the game to copy a link to this world.'); },
  password(core, c) { core.say(c, 'Type /password alone in the game: a private box opens. Never type a password into the chat.'); },
  login(core, c, [pw]) {
    if (pw === undefined) { core.say(c, 'Type /login alone in the game: a private box opens.'); return; }
    void core.becomeAdmin(c, pw);
  },
  logout(core, c) {
    c.who = { ...c.who, boss: false };
    core.setAdmin(c, !!c.who.owner);
    core.say(c, c.who.owner ? m('You are no longer an admin of this server. This world is still yours to run.') : m('You are no longer an admin of this server.'));
    void core.opts.host.adminOff(c.name).catch((err) => core.log(`[server] ${String(err)}`));
  },

  // --- info ---
  help(core, c, [which]) {
    const scope = { single: false, admin: c.admin, boss: !!c.who.boss };
    if (which) {
      const k = findCommand(which);
      if (!k || !visibleCommands(scope).includes(k)) { core.say(c, unknown(which)); return; }
      const v = { usage: usageOf(k), help: m(helpOf(k, false)) };
      core.say(c, k.aliases ? m('{usage}: {help} (also {list})', { ...v, list: k.aliases.map((a) => `/${a}`) }) : m('{usage}: {help}', v));
      return;
    }
    core.say(c, c.admin ? 'Commands (you can moderate here):' : 'Commands:');
    for (const k of visibleCommands(scope)) core.say(c, m(k.admin ? '{usage}: {help} [admin]' : '{usage}: {help}', { usage: usageOf(k), help: m(helpOf(k, false)) }));
  },
  ping(core, c) { core.say(c, 'Pong!'); },
  seed(core, c) { core.say(c, m('Seed: {seed}', { seed: core.data.seed })); },

  // --- the world ---
  time(core, c, args, usage) {
    const v = parseTime(args);
    if (v === null) { usage(); return; }
    core.data.dayTime = v;
    core.dirtyMeta = true;
    core.broadcast({ t: 'time', dayTime: v });
    core.system(m('{name} set the time to {time}', { name: c.name, time: CHOICES[args[1]] ? m(CHOICES[args[1]]) : args[1] }));
  },
  weather(core, c, [raw, secs], usage) {
    const kind = parseWeather(raw);
    if (!kind) { usage(); return; }
    const s = secs !== undefined ? Number(secs) : undefined;
    core.setWeather(kind, s !== undefined && Number.isFinite(s) && s > 0 ? Math.min(s, 86400) : undefined);
    core.system(m('{name} set the weather to {weather}', { name: c.name, weather: m(CHOICES[kind]) }));
  },
  setspawn(core, c) {
    const here = core.placeOf(c);
    if (!here || here.dim !== 'overworld') { core.say(c, 'Stand somewhere in the Overworld first.'); return; }
    core.data.spawn = here;
    core.dirtyMeta = true;
    core.system(m('{name} moved the world spawn to {place}', { name: c.name, place: placeText(here) }));
  },
  setwarp(core, c, [name], usage) {
    const here = core.placeOf(c);
    if (!name || !here) { usage(); return; }
    if (!/^[\p{L}\p{N}_-]{1,20}$/u.test(name)) { core.say(c, 'A warp name is one word: letters, numbers, _ and -, 20 at most.'); return; }
    const old = warpKey(core, name);
    if (!old && core.data.warps.size >= MAX_WARPS) { core.say(c, 'There are too many warps already.'); return; }
    if (old) core.data.warps.delete(old);
    core.data.warps.set(name, here);
    core.dirtyMeta = true;
    core.info('warps');
    core.say(c, m(old ? 'Moved the warp {name}. Everyone can use /warp {name}.' : 'Made the warp {name}. Everyone can use /warp {name}.', { name }));
  },
  delwarp(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const key = warpKey(core, name);
    if (!key) { core.say(c, SAY.noWarp(name)); return; }
    core.data.warps.delete(key);
    core.dirtyMeta = true;
    core.info('warps');
    core.say(c, m('Removed the warp {name}.', { name: key }));
  },

  // --- players ---
  tp(core, c, args, usage) {
    if (args.length === 1) {
      const t = online(core, c, args[0], usage);
      if (!t) return;
      if (t === c) { core.say(c, SAY.here); return; }
      const to = core.placeOf(t);
      if (!to) { core.say(c, loading(t)); return; }
      teleport(core, c, to, SAY.wentTo(t.name));
      return;
    }
    if (args.length === 2) {
      const who = core.findPlayer(args[0]), t = core.findPlayer(args[1]);
      if (!who || !t) { core.say(c, 'Both players must be online.'); return; }
      const to = core.placeOf(t);
      if (!to) { core.say(c, loading(t)); return; }
      teleport(core, who, to, m('{name} teleported you to {place}.', { name: c.name, place: t.name }));
      if (who !== c) core.say(c, m('Teleported {name} to {place}.', { name: who.name, place: t.name }));
      return;
    }
    if (args.length === 3 || args.length === 4) {
      const who = args.length === 4 ? online(core, c, args[0], usage) : c;
      if (!who) return;
      const base = core.placeOf(who) ?? { x: 0, y: 80, z: 0, dim: 'overworld' as const };
      const [xs, ys, zs] = args.slice(-3);
      const x = parseCoord(xs, base.x), y = parseCoord(ys, base.y), z = parseCoord(zs, base.z);
      if (x === null || y === null || z === null) { core.say(c, 'Coordinates must be numbers (or ~ for relative).'); return; }
      if (Math.max(Math.abs(x), Math.abs(z)) > 29_000_000 || y < -64 || y > 1000) { core.say(c, 'That is outside the world.'); return; }
      const to: Place = { x, y, z, dim: base.dim };
      teleport(core, who, to, who === c ? m('Teleported to {place}.', { place: placeText(to) }) : m('{name} teleported you to {place}.', { name: c.name, place: placeText(to) }));
      if (who !== c) core.say(c, m('Teleported {name} to {place}.', { name: who.name, place: placeText(to) }));
      return;
    }
    usage();
  },
  tphere(core, c, [name], usage) {
    const t = online(core, c, name, usage), to = core.placeOf(c);
    if (!t || !to || t === c) return;
    teleport(core, t, to, m('{name} brought you to them.', { name: c.name }));
    core.say(c, m('Brought {name} to you.', { name: t.name }));
  },
  gamemode(core, c, [raw, name], usage) {
    const mode = parseMode(raw);
    if (!mode) { usage(); return; }
    const t = orSelf(core, c, name);
    if (!t) return;
    core.setMode(t, mode);
    core.say(t, m('Your game mode is now {mode}.', { mode: modeName(mode) }));
    if (t !== c) core.say(c, m('{name} is now in {mode}.', { name: t.name, mode: modeName(mode) }));
  },
  give(core, c, [name, ...words], usage) {
    const { item, count } = readItem(words), n = count !== undefined ? Math.floor(Number(count)) : 1;
    if (!name || !item || n < 1) { usage(); return; }
    const t = online(core, c, name, usage);
    if (!t) return;
    // (the game that sent this has turned a name in its own language into the item's)
    const it = findItem(item), most = Math.min(n, 64 * 36);
    if (!it) { core.say(c, m('There is no item called "{item}".', { item })); return; }
    act(core, t, { do: 'give', item: it.name, count: most, by: c.name });
    if (t !== c) core.say(c, m('Gave {n} × {item} to {name}.', { n: most, item: m(it.label), name: t.name }));
  },
  heal(core, c, [name]) {
    const t = orSelf(core, c, name);
    if (!t) return;
    act(core, t, { do: 'heal' });
    core.say(t, 'You feel refreshed.');
    if (t !== c) core.say(c, m('Healed {name}.', { name: t.name }));
  },
  say(core, c, words, usage) {
    const text = words.join(' ').trim();
    if (!text) { usage(); return; }
    core.system(m('[{name}] {text}', { name: c.name, text }));
  },

  // --- moderation ---
  kick(core, c, [name, ...why], usage) {
    const t = online(core, c, name, usage);
    if (!t) return;
    if (t === c) { core.say(c, 'You cannot kick yourself.'); return; }
    if (untouchable(core, c, t)) return;
    core.kick(t.name, why.length ? m('You were kicked by {name}: {reason}', { name: c.name, reason: why.join(' ') }) : m('You were kicked by {name}.', { name: c.name }), 'kicked');
    core.system(m('{name} was kicked by {admin}', { name: t.name, admin: c.name }));
  },
  ban(core, c, [name, ...why], usage) {
    if (!name) { usage(); return; }
    const t = core.findPlayer(name), real = t?.name ?? core.knownName(name) ?? name;
    if (t === c || sameName(real, c.name)) { core.say(c, 'You cannot ban yourself.'); return; }
    if (untouchable(core, c, t)) return;
    const reason = why.join(' ').slice(0, 120);
    core.data.bans.set(real.toLowerCase(), {
      name: real, by: c.name, at: core.now(), ...(reason ? { reason } : {}),
      // friends in one house share an address: the admin's own is never blocked
      ...(t && t.ip !== '?' && t.ip !== c.ip ? { ip: t.ip } : {}),
    });
    core.dirtyMeta = true;
    core.kick(real, reason ? m('You were banned from this world by {name}: {reason}', { name: c.name, reason }) : m('You were banned from this world by {name}.', { name: c.name }), 'banned');
    if (t) core.system(m('{name} was banned by {admin}', { name: real, admin: c.name })); else core.say(c, m('{name} is banned.', { name: real }));
    core.log(`[admin] ${c.name} banned ${real}`);
  },
  unban(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const b = core.data.bans.get(anyName(core, name).toLowerCase()) ?? core.data.bans.get(name.toLowerCase());
    if (!b) { core.say(c, m('{name} is not banned.', { name })); return; }
    core.data.bans.delete(b.name.toLowerCase());
    core.dirtyMeta = true;
    core.say(c, m('{name} can come back.', { name: b.name }));
  },
  bans(core, c) {
    const all = [...core.data.bans.values()];
    core.say(c, all.length ? m('Banned ({n}):', { n: all.length }) : m('Nobody is banned.'));
    for (const b of all.slice(-30)) {
      const v = { name: b.name, admin: b.by, when: agoText(core.now() - b.at) };
      core.say(c, b.reason ? m('{name}, by {admin} {when}: {reason}', { ...v, reason: b.reason }) : m('{name}, by {admin} {when}', v));
    };
  },
  mute(core, c, [name, mins], usage) {
    const want = mins !== undefined ? Number(mins) : 10;
    if (!Number.isFinite(want) || want <= 0) { usage(); return; }
    const t = online(core, c, name, usage);
    if (!t) return;
    if (t === c) { core.say(c, 'You cannot mute yourself.'); return; }
    if (untouchable(core, c, t)) return;
    const n = Math.min(60 * 24 * 30, want), time = minutesText(n);
    core.data.mutes.set(t.name.toLowerCase(), { by: c.name, until: core.now() + n * 60_000 });
    core.dirtyMeta = true;
    core.say(t, m('{name} muted you for {time}.', { name: c.name, time }));
    core.say(c, m('{name} is muted for {time}.', { name: t.name, time }));
  },
  unmute(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const real = anyName(core, name);
    if (!core.data.mutes.delete(real.toLowerCase())) { core.say(c, m('{name} is not muted.', { name: real })); return; }
    core.dirtyMeta = true;
    core.say(c, m('{name} can chat again.', { name: real }));
    const t = core.findPlayer(real);
    if (t) core.say(t, 'You can chat again.');
  },
  resetpw(core, c, [name], usage) {
    if (!name) { usage(); return; }
    void core.opts.host.resetPassword(name).then((pw) => {
      if (!pw) { core.say(c, m('Nobody called "{name}" has an account here.', { name })); return; }
      core.say(c, m('Temporary password for {name}: {password}', { name, password: pw }));
      core.say(c, 'Only you can see this. Tell them privately: the game asks them for a new one when they join.');
      core.log(`[admin] ${c.name} reset the password of ${name}`);
    }, () => core.say(c, SAY.failed));
  },
  serverban(core, c, [name, ...why], usage) { bar(core, c, name, why.join(' ').slice(0, 120), true, usage); },
  serverunban(core, c, [name], usage) { bar(core, c, name, '', false, usage); },
  op(core, c, [name], usage) {
    const t = online(core, c, name, usage);
    if (!t) return;
    core.setAdmin(t, true);
    core.say(t, m('{name} made you a moderator of this world. /help shows the new commands.', { name: c.name }));
    core.say(c, m('{name} can now moderate this world, until they leave.', { name: t.name }));
  },
  deop(core, c, [name], usage) {
    const t = online(core, c, name, usage);
    if (!t || untouchable(core, c, t)) return;
    core.setAdmin(t, false);
    core.say(t, 'You no longer moderate this world.');
    if (t !== c) core.say(c, m('{name} no longer moderates this world.', { name: t.name }));
  },
};

const loading = (t: Conn): Msg => m('{name} is still loading in. Try again in a moment.', { name: t.name });
const unknown = (head: string): Msg => m('Unknown command /{name}. Type /help for the list.', { name: head.slice(0, 40) });

export function runCommand(core: WorldCore, c: Conn, text: string): void {
  const [head = '', ...args] = splitWords(text.slice(1).trim());
  const k = findCommand(head);
  if (!k || (k.boss ? !c.who.boss : k.admin && !c.admin)) {
    core.say(c, !k ? unknown(head)
      : k.name === 'tp' ? 'Only moderators can teleport straight away. Ask with /tpa and a player\'s name.'
        : m('/{name} is an admin command. Type /help for yours.', { name: k.name }));
    return;
  }
  RUN[k.name as CommandName](core, c, args, () => core.say(c, m('Usage: {usage}', { usage: usageOf(k) })));
}
