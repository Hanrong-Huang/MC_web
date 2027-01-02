// Rate limits: token buckets per connection, and the lock after wrong passwords
// per name and address.

/** Allows `burst` at once and `perSec` a second after that. */
export class Bucket {
  private left: number;
  private at = 0;
  constructor(private burst: number, private perSec: number) { this.left = burst; }
  take(now: number, n = 1): boolean {
    if (this.at) this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) / 1000 * this.perSec);
    this.at = now;
    if (this.left < n) return false;
    this.left -= n;
    return true;
  }
}

/** One set per connection. Generous for play, tight enough that one client
 *  can't drown the others. */
export class Limits {
  /** frames of any kind; running dry for good ends the connection */
  readonly frames = new Bucket(400, 80);
  readonly chat = new Bucket(6, 0.7);
  readonly commands = new Bucket(12, 1.5);
  /** cells near the player / far from them (explosions, fire, pistons) */
  readonly near = new Bucket(1500, 300);
  readonly far = new Bucket(6000, 150);
  /** entity states and moves (single entries) */
  readonly ents = new Bucket(4000, 2500);
  /** brand-new entities (drops, arrows, spawned mobs) */
  readonly spawns = new Bucket(500, 40);
  readonly saves = new Bucket(8, 0.5);
  readonly commits = new Bucket(120, 20);
  readonly locks = new Bucket(30, 5);
  readonly fx = new Bucket(40, 8);
  readonly hits = new Bucket(60, 20);
  readonly takes = new Bucket(120, 30);
  /** characters told to friends in a rift */
  readonly rift = new Bucket(400_000, 60_000);
  /** characters of the player's homes */
  readonly lands = new Bucket(3_000_000, 120_000);
  readonly secrets = new Bucket(6, 0.2);
}

const FREE_TRIES = 5;
const FIRST_LOCK = 30_000;
const LONGEST_LOCK = 15 * 60_000;
const FORGET = 60 * 60_000;

interface Tries { n: number; until: number; last: number }

/** Wrong passwords: after five, that name is locked for that address, longer
 *  each time. Someone else's guesses never lock the owner out at home. An
 *  address guessing at many names runs into its own, larger allowance. */
export class PasswordGuard {
  private byPair = new Map<string, Tries>();
  private byAddr = new Map<string, Tries>();

  /** Seconds left to wait, or 0. */
  wait(name: string, ip: string, now: number): number {
    const until = Math.max(this.byPair.get(`${name.toLowerCase()}|${ip}`)?.until ?? 0, this.byAddr.get(ip)?.until ?? 0);
    return until > now ? Math.ceil((until - now) / 1000) : 0;
  }

  /** A wrong password: how many tries are left before the lock. */
  wrong(name: string, ip: string, now: number): number {
    this.bump(this.byAddr, ip, FREE_TRIES * 4, now);
    return this.bump(this.byPair, `${name.toLowerCase()}|${ip}`, FREE_TRIES, now);
  }

  /** New characters per address: enough for a family, not for a script. */
  mayCreate(ip: string, now: number): boolean {
    let b = this.births.get(ip);
    if (!b) { if (this.births.size > 5000) this.births.clear(); b = new Bucket(8, 1 / 300); this.births.set(ip, b); }
    return b.take(now);
  }
  private births = new Map<string, Bucket>();

  right(name: string, ip: string): void { this.byPair.delete(`${name.toLowerCase()}|${ip}`); }

  private bump(map: Map<string, Tries>, key: string, free: number, now: number): number {
    if (map.size > 5000) for (const [k, t] of map) if (now - t.last > FORGET || map.size > 6000) map.delete(k);
    let t = map.get(key);
    if (!t || now - t.last > FORGET) { t = { n: 0, until: 0, last: now }; map.set(key, t); }
    t.n++;
    t.last = now;
    if (t.n >= free) t.until = now + Math.min(LONGEST_LOCK, FIRST_LOCK * 2 ** Math.floor((t.n - free) / 2));
    return Math.max(0, free - t.n);
  }
}

/** The part of an address that stands for one household: an IPv4 address, or
 *  the /64 an IPv6 one is in. */
export function cleanIp(raw: string | undefined | null): string {
  let ip = (raw ?? '').split(',')[0].trim().toLowerCase();
  if (ip.startsWith('::ffff:') && ip.includes('.')) ip = ip.slice(7);
  if (!ip.includes(':')) return ip || '?';
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [], t = ip.includes('::') && tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...h, ...new Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
