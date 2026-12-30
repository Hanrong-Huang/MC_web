// What the chat commands do on a server (run by WorldCore for any chat line
// starting with "/"). Their names, usage, help and who may use them are in
// src/net/commands.ts, the one table the game's help panel and suggestions
// read too. Who moderates a world: its creator, whoever they /op, and the
// server's admins (who gave its ADMIN_PASSWORD), in every world.
//
// Anything that has to happen inside a player's game (moving them, changing
// their mode, handing them items) goes to that client as a `cmd` action.

import type { Conn, WorldCore, Place } from './core';
import type { Claim, NetAction } from '../src/net/protocol';
import {
  findCommand, helpOf, parseCoord, parseMode, parseTime, parseWeather, quoteWord, splitWords, usageOf, visibleCommands,
  type CommandName,
} from '../src/net/commands';
import { CLAIM_RADIUS, CLAIM_RADIUS_MAX, CLAIMS_PER_PLAYER, SPAWN_CLEAR, claimAt, overlaps, sameName } from '../src/net/claims';

type Run = (core: WorldCore, c: Conn, args: string[], usage: () => void) => void;

const ASK_SECS = 60;
const MAX_WARPS = 60;
const MAX_TRUST = 30;

const act = (core: WorldCore, c: Conn, a: NetAction): void => core.send(c, { t: 'cmd', a });
const round = (p: Place): string => `${Math.floor(p.x)}, ${Math.floor(p.y)}, ${Math.floor(p.z)}${p.dim === 'nether' ? ' (Nether)' : ''}`;

function teleport(core: WorldCore, who: Conn, to: Place, note: string): void {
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
  if (!t) core.say(c, `No player called "${name}" is online.`);
  return t;
}
const orSelf = (core: WorldCore, c: Conn, name: string | undefined): Conn | null => (name ? online(core, c, name, () => {}) : c);

/** Any character by name, online or not (a name nobody has comes back as typed). */
const anyName = (core: WorldCore, name: string): string => core.findPlayer(name)?.name ?? core.knownName(name) ?? name;

const ago = (ms: number): string => {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} hour${h === 1 ? '' : 's'} ago` : `${Math.floor(h / 24)} days ago`;
};

function whisper(core: WorldCore, c: Conn, t: Conn, text: string): void {
  if (!core.mayTalk(c)) return;
  core.send(t, { t: 'chat', from: `${c.name} → you`, text });
  core.send(c, { t: 'chat', from: `you → ${t.name}`, text });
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
  if (!r) { core.say(c, name ? `${name} has not asked to teleport to you.` : 'Nobody is asking to teleport to you.'); return null; }
  return core.conns.get(r.from) ?? null;
}

/** The world's creator and the server's admins answer to nobody but an admin. */
function untouchable(core: WorldCore, c: Conn, t: Conn | null): boolean {
  if (!t || c.who.boss || !(t.who.boss || t.who.owner)) return false;
  core.say(c, t.who.boss ? `${t.name} is an admin of this server.` : `This is ${t.name}'s world.`);
  return true;
}

function bar(core: WorldCore, c: Conn, name: string | undefined, reason: string, on: boolean, usage: () => void): void {
  if (!name) { usage(); return; }
  if (sameName(name, c.name)) { core.say(c, 'You cannot ban yourself.'); return; }
  const t = core.online().find((o) => sameName(o.name, name));
  void core.opts.host.bar(name, c.name, reason, on, t && t.ip !== '?' && t.ip !== c.ip ? t.ip : undefined)
    .then((said) => core.say(c, said), () => core.say(c, 'That did not work. Try again in a moment.'));
}

const size = (l: Claim): string => `${l.x2 - l.x1 + 1} by ${l.z2 - l.z1 + 1} blocks around ${Math.round((l.x1 + l.x2) / 2)}, ${Math.round((l.z1 + l.z2) / 2)}${l.d === 'nether' ? ' (Nether)' : ''}`;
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
    if (!here) { core.say(c, 'Try again in a moment.'); return; }
    core.data.homes.set(c.name, here);
    core.dirtyMeta = true;
    core.say(c, `Home set at ${round(here)}. Use /home to come back.`);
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
    if (t === c) { core.say(c, 'You are already here.'); return; }
    const now = core.now();
    const list = (core.requests.get(t.id) ?? []).filter((r) => r.until > now);
    if (list.some((r) => r.from === c.id)) { core.say(c, `You already asked ${t.name}. Wait for an answer.`); return; }
    if (list.length >= 5) { core.say(c, `${t.name} has too many requests right now.`); return; }
    core.requests.set(t.id, [...list, { from: c.id, until: now + ASK_SECS * 1000 }]);
    core.say(c, `Asked ${t.name}. They have a minute to answer.`);
    core.say(t, `${c.name} wants to teleport to you. Type /tpaccept or /tpdeny.`);
    core.send(t, { t: 'ask', id: `tpa:${c.id}`, text: `${c.name} wants to teleport to you`, yes: `/tpaccept ${quoteWord(c.name)}`, no: `/tpdeny ${quoteWord(c.name)}`, secs: ASK_SECS });
  },
  tpaccept(core, c, [name]) {
    const who = takeRequest(core, c, name);
    if (!who) return;
    const to = core.placeOf(c);
    if (!to) { core.say(c, 'Try again in a moment.'); return; }
    teleport(core, who, to, `${c.name} said yes. Teleported to ${c.name}.`);
    core.say(c, `${who.name} is here.`);
  },
  tpdeny(core, c, [name]) {
    const who = takeRequest(core, c, name);
    if (!who) return;
    core.say(who, `${c.name} said no.`);
    core.say(c, `Told ${who.name} no.`);
  },
  warp(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const key = warpKey(core, name), to = key && core.data.warps.get(key);
    if (!to) { core.say(c, `There is no warp called "${name}". /warps lists them.`); return; }
    teleport(core, c, to, `Teleported to ${key}.`);
  },
  warps(core, c) {
    const all = [...core.data.warps.keys()];
    core.say(c, all.length ? `Warps: ${all.join(', ')}. Go to one with /warp <name>.` : 'There are no warps yet. Whoever runs the world makes them with /setwarp <name>.');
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
    if (!t) { core.say(c, c.whisper ? `${c.whisper} is not online any more.` : 'Nobody has whispered to you yet.'); return; }
    whisper(core, c, t, text);
  },
  who(core, c, [name]) {
    if (!name) {
      const on = core.online();
      core.say(c, `Online (${on.length}): ${on.map((o) => `${o.name}${o.admin ? '*' : ''}${o.pose?.dim === 'nether' ? ' [Nether]' : ''}`).join(', ')}`);
      return;
    }
    const real = anyName(core, name), t = core.online().find((o) => o.name === real);
    const land = ownLand(core, real).length;
    const more = land ? `, ${land} claim${land === 1 ? '' : 's'}` : '';
    if (t) {
      core.say(c, `${t.name}: online${t.admin ? ', admin' : ''}, ${t.mode}, in the ${t.pose?.dim === 'nether' ? 'Nether' : 'Overworld'}${c.admin && t.pose ? ` at ${round(core.placeOf(t)!)}` : ''}${more}.`);
      return;
    }
    const a = core.data.people.get(real);
    if (!a && !core.knownName(name)) { core.say(c, `Nobody called "${name}" has played here.`); return; }
    core.say(c, `${real}: offline${a ? `, last here ${ago(core.now() - a.seen)}` : ''}${more}${core.data.bans.has(real.toLowerCase()) ? ', banned' : ''}.`);
  },

  // --- land ---
  claim(core, c, [raw]) {
    const here = core.placeOf(c);
    const r = raw === undefined ? CLAIM_RADIUS : Math.floor(Number(raw));
    if (!here) { core.say(c, 'Try again in a moment.'); return; }
    if (!Number.isFinite(r) || r < 2 || r > CLAIM_RADIUS_MAX) { core.say(c, `The radius can be 2 to ${CLAIM_RADIUS_MAX} blocks (${CLAIM_RADIUS} if you leave it out).`); return; }
    const mine = ownLand(core, c.name);
    if (mine.length >= CLAIMS_PER_PLAYER && !c.admin) { core.say(c, `You already have ${mine.length} claims, the most anyone can have. /unclaim one first.`); return; }
    const x = Math.floor(here.x), z = Math.floor(here.z);
    const land: Claim = {
      id: core.data.claims.reduce((n, l) => Math.max(n, l.id), 0) + 1, o: c.name, d: here.dim,
      x1: x - r, z1: z - r, x2: x + r, z2: z + r, t: mine[0]?.t.slice() ?? [],
    };
    const other = core.data.claims.find((l) => overlaps(l, land));
    if (other) { core.say(c, other.o === c.name ? 'That overlaps land you already have.' : `Too close to ${other.o}'s land. Move away or use a smaller radius.`); return; }
    const s = core.data.spawn ?? core.data.seedSpawn;
    if (s && !c.admin && here.dim === 'overworld' && x + r >= s.x - SPAWN_CLEAR && x - r <= s.x + SPAWN_CLEAR && z + r >= s.z - SPAWN_CLEAR && z - r <= s.z + SPAWN_CLEAR) {
      core.say(c, 'The land around the world spawn is for everyone. Claim a bit farther away.');
      return;
    }
    core.data.claims.push(land);
    landChanged(core);
    core.say(c, `This land is yours now: ${size(land)}, from the bottom to the sky. Let friends in with /trust <player>.`);
  },
  unclaim(core, c) {
    const here = core.placeOf(c);
    const land = here && claimAt(core.data.claims, here.dim, here.x, here.z);
    if (!land) { core.say(c, 'Nobody owns this spot. Stand inside the claim you want to give up.'); return; }
    if (!sameName(land.o, c.name) && !c.admin) { core.say(c, `This is ${land.o}'s land.`); return; }
    core.data.claims = core.data.claims.filter((l) => l !== land);
    landChanged(core);
    core.say(c, sameName(land.o, c.name) ? 'This land is free again.' : `${land.o}'s claim is gone.`);
  },
  trust(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const real = core.findPlayer(name)?.name ?? core.knownName(name);
    if (!real) { core.say(c, `Nobody called "${name}" has played here.`); return; }
    if (sameName(real, c.name)) { core.say(c, 'It is your own land already.'); return; }
    const mine = ownLand(core, c.name);
    if (!mine.length) { core.say(c, 'You have no land yet. Stand where you want it and type /claim.'); return; }
    for (const l of mine) if (!l.t.some((t) => sameName(t, real)) && l.t.length < MAX_TRUST) l.t.push(real);
    landChanged(core);
    core.say(c, `${real} can now build on your land.`);
    const t = core.online().find((o) => o.name === real);
    if (t) core.say(t, `${c.name} lets you build on their land.`);
  },
  untrust(core, c, [name], usage) {
    if (!name) { usage(); return; }
    let n = 0;
    const real = anyName(core, name);
    for (const l of ownLand(core, c.name)) { const was = l.t.length; l.t = l.t.filter((t) => !sameName(t, real)); n += was - l.t.length; }
    if (!n) { core.say(c, `${real} was not trusted on your land.`); return; }
    landChanged(core);
    core.say(c, `${real} can no longer build on your land.`);
  },
  claims(core, c) {
    const here = core.placeOf(c), at = here && claimAt(core.data.claims, here.dim, here.x, here.z);
    if (at && !sameName(at.o, c.name)) core.say(c, `You are on ${at.o}'s land${at.t.some((t) => sameName(t, c.name)) ? ', and you may build here' : ''}.`);
    const mine = ownLand(core, c.name);
    if (!mine.length) { core.say(c, `You have no land of your own. /claim protects the ${CLAIM_RADIUS} blocks around you.`); return; }
    mine.forEach((l, i) => core.say(c, `Claim ${i + 1} of ${CLAIMS_PER_PLAYER}: ${size(l)}${l === at ? ' (you are here)' : ''}`));
    core.say(c, mine[0].t.length ? `Trusted: ${mine[0].t.join(', ')}` : 'Trusted: nobody yet (/trust <player>)');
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
    core.say(c, `You are no longer an admin of this server.${c.who.owner ? ' This world is still yours to run.' : ''}`);
    void core.opts.host.adminOff(c.name).catch((err) => core.log(`[server] ${String(err)}`));
  },

  // --- info ---
  help(core, c, [which]) {
    const scope = { single: false, admin: c.admin, boss: !!c.who.boss };
    if (which) {
      const k = findCommand(which);
      if (!k || !visibleCommands(scope).includes(k)) { core.say(c, `Unknown command /${which}. Type /help for the list.`); return; }
      core.say(c, `${usageOf(k)} — ${helpOf(k, false)}${k.aliases ? ` (also /${k.aliases.join(', /')})` : ''}`);
      return;
    }
    core.say(c, `Commands${c.admin ? ' (you can moderate here)' : ''}:`);
    for (const k of visibleCommands(scope)) core.say(c, `${usageOf(k)} — ${helpOf(k, false)}${k.admin ? ' [admin]' : ''}`);
  },
  ping(core, c) { core.say(c, 'Pong!'); },
  seed(core, c) { core.say(c, `Seed: ${core.data.seed}`); },

  // --- the world ---
  time(core, c, args, usage) {
    const v = parseTime(args);
    if (v === null) { usage(); return; }
    core.data.dayTime = v;
    core.dirtyMeta = true;
    core.broadcast({ t: 'time', dayTime: v });
    core.system(`${c.name} set the time to ${args[1]}`);
  },
  weather(core, c, [raw, secs], usage) {
    const kind = parseWeather(raw);
    if (!kind) { usage(); return; }
    const s = secs !== undefined ? Number(secs) : undefined;
    core.setWeather(kind, s !== undefined && Number.isFinite(s) && s > 0 ? Math.min(s, 86400) : undefined);
    core.system(`${c.name} set the weather to ${kind}`);
  },
  setspawn(core, c) {
    const here = core.placeOf(c);
    if (!here || here.dim !== 'overworld') { core.say(c, 'Stand somewhere in the Overworld first.'); return; }
    core.data.spawn = here;
    core.dirtyMeta = true;
    core.system(`${c.name} moved the world spawn to ${round(here)}`);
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
    core.say(c, `${old ? 'Moved' : 'Made'} the warp ${name}. Everyone can use /warp ${name}.`);
  },
  delwarp(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const key = warpKey(core, name);
    if (!key) { core.say(c, `There is no warp called "${name}".`); return; }
    core.data.warps.delete(key);
    core.dirtyMeta = true;
    core.info('warps');
    core.say(c, `Removed the warp ${key}.`);
  },

  // --- players ---
  tp(core, c, args, usage) {
    if (args.length === 1) {
      const t = online(core, c, args[0], usage);
      if (!t) return;
      if (t === c) { core.say(c, 'You are already here.'); return; }
      const to = core.placeOf(t);
      if (!to) { core.say(c, `${t.name} is still loading in. Try again in a moment.`); return; }
      teleport(core, c, to, `Teleported to ${t.name}.`);
      return;
    }
    if (args.length === 2) {
      const who = core.findPlayer(args[0]), t = core.findPlayer(args[1]);
      if (!who || !t) { core.say(c, 'Both players must be online. Usage: /tp <player> <player>'); return; }
      const to = core.placeOf(t);
      if (!to) { core.say(c, `${t.name} is still loading in.`); return; }
      teleport(core, who, to, `${c.name} teleported you to ${t.name}.`);
      if (who !== c) core.say(c, `Teleported ${who.name} to ${t.name}.`);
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
      teleport(core, who, to, `Teleported to ${round(to)}.`);
      if (who !== c) core.say(c, `Teleported ${who.name} to ${round(to)}.`);
      return;
    }
    usage();
  },
  tphere(core, c, [name], usage) {
    const t = online(core, c, name, usage), to = core.placeOf(c);
    if (!t || !to || t === c) return;
    teleport(core, t, to, `${c.name} brought you to them.`);
    core.say(c, `Brought ${t.name} to you.`);
  },
  gamemode(core, c, [raw, name], usage) {
    const mode = parseMode(raw);
    if (!mode) { usage(); return; }
    const t = orSelf(core, c, name);
    if (!t) return;
    core.setMode(t, mode);
    core.say(t, `Your game mode is now ${mode}.`);
    if (t !== c) core.say(c, `${t.name} is now in ${mode}.`);
  },
  give(core, c, [name, item, count], usage) {
    const n = count !== undefined ? Math.floor(Number(count)) : 1;
    if (!name || !item || !Number.isFinite(n) || n < 1) { usage(); return; }
    const t = online(core, c, name, usage);
    if (!t) return;
    act(core, t, { do: 'give', item: item.toLowerCase().slice(0, 60), count: Math.min(n, 64 * 36), by: c.name });
    if (t !== c) core.say(c, `Gave ${n} ${item} to ${t.name}.`);
  },
  heal(core, c, [name]) {
    const t = orSelf(core, c, name);
    if (!t) return;
    act(core, t, { do: 'heal' });
    core.say(t, 'You feel refreshed.');
    if (t !== c) core.say(c, `Healed ${t.name}.`);
  },
  say(core, c, words, usage) {
    const text = words.join(' ').trim();
    if (!text) { usage(); return; }
    core.system(`[${c.name}] ${text}`);
  },

  // --- moderation ---
  kick(core, c, [name, ...why], usage) {
    const t = online(core, c, name, usage);
    if (!t) return;
    if (t === c) { core.say(c, 'You cannot kick yourself.'); return; }
    if (untouchable(core, c, t)) return;
    core.kick(t.name, `You were kicked by ${c.name}${why.length ? `: ${why.join(' ')}` : '.'}`, 'kicked');
    core.system(`${t.name} was kicked by ${c.name}`);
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
    core.kick(real, `You were banned from this world by ${c.name}${reason ? `: ${reason}` : '.'}`, 'banned');
    if (t) core.system(`${real} was banned by ${c.name}`); else core.say(c, `${real} is banned.`);
    core.log(`[admin] ${c.name} banned ${real}`);
  },
  unban(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const b = core.data.bans.get(anyName(core, name).toLowerCase()) ?? core.data.bans.get(name.toLowerCase());
    if (!b) { core.say(c, `"${name}" is not banned.`); return; }
    core.data.bans.delete(b.name.toLowerCase());
    core.dirtyMeta = true;
    core.say(c, `${b.name} can come back.`);
  },
  bans(core, c) {
    const all = [...core.data.bans.values()];
    core.say(c, all.length ? `Banned (${all.length}):` : 'Nobody is banned.');
    for (const b of all.slice(-30)) core.say(c, `${b.name}, by ${b.by} ${ago(core.now() - b.at)}${b.reason ? `: ${b.reason}` : ''}`);
  },
  mute(core, c, [name, mins], usage) {
    const m = mins !== undefined ? Number(mins) : 10;
    if (!Number.isFinite(m) || m <= 0) { usage(); return; }
    const t = online(core, c, name, usage);
    if (!t) return;
    if (t === c) { core.say(c, 'You cannot mute yourself.'); return; }
    if (untouchable(core, c, t)) return;
    const n = Math.min(60 * 24 * 30, m);
    core.data.mutes.set(t.name.toLowerCase(), { by: c.name, until: core.now() + n * 60_000 });
    core.dirtyMeta = true;
    core.say(t, `${c.name} muted you for ${n} minute${n === 1 ? '' : 's'}.`);
    core.say(c, `${t.name} is muted for ${n} minute${n === 1 ? '' : 's'}.`);
  },
  unmute(core, c, [name], usage) {
    if (!name) { usage(); return; }
    const real = anyName(core, name);
    if (!core.data.mutes.delete(real.toLowerCase())) { core.say(c, `${real} is not muted.`); return; }
    core.dirtyMeta = true;
    core.say(c, `${real} can chat again.`);
    const t = core.findPlayer(real);
    if (t) core.say(t, 'You can chat again.');
  },
  resetpw(core, c, [name], usage) {
    if (!name) { usage(); return; }
    void core.opts.host.resetPassword(name).then((pw) => {
      if (!pw) { core.say(c, `Nobody called "${name}" has an account here.`); return; }
      core.say(c, `Temporary password for ${name}: ${pw}`);
      core.say(c, 'Only you can see this. Tell them privately: the game asks them for a new one when they join.');
      core.log(`[admin] ${c.name} reset the password of ${name}`);
    }, () => core.say(c, 'That did not work. Try again in a moment.'));
  },
  serverban(core, c, [name, ...why], usage) { bar(core, c, name, why.join(' ').slice(0, 120), true, usage); },
  serverunban(core, c, [name], usage) { bar(core, c, name, '', false, usage); },
  op(core, c, [name], usage) {
    const t = online(core, c, name, usage);
    if (!t) return;
    core.setAdmin(t, true);
    core.say(t, `${c.name} made you a moderator of this world. /help shows the new commands.`);
    core.say(c, `${t.name} can now moderate this world, until they leave.`);
  },
  deop(core, c, [name], usage) {
    const t = online(core, c, name, usage);
    if (!t || untouchable(core, c, t)) return;
    core.setAdmin(t, false);
    core.say(t, 'You no longer moderate this world.');
    if (t !== c) core.say(c, `${t.name} no longer moderates this world.`);
  },
};

export function runCommand(core: WorldCore, c: Conn, text: string): void {
  const [head = '', ...args] = splitWords(text.slice(1).trim());
  const k = findCommand(head);
  if (!k || (k.boss ? !c.who.boss : k.admin && !c.admin)) {
    core.say(c, !k ? `Unknown command /${head.slice(0, 40)}. Type /help for the list.`
      : k.name === 'tp' ? 'Only moderators can teleport straight away. Ask with /tpa <player>.'
        : `/${k.name} is an admin command. Type /help for yours.`);
    return;
  }
  RUN[k.name as CommandName](core, c, args, () => core.say(c, `Usage: ${usageOf(k)}`));
}
