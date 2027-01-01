// Passwords and sign-in tokens. A password is only ever kept as a salted,
// slow hash; a token (what a device keeps to come back without typing) only as
// a plain hash, since it is 256 random bits. WebCrypto, so it runs the same on
// Node and on Cloudflare Workers.

/** Workers refuse more than 100,000 PBKDF2 iterations in one call, so the hash
 *  is several such rounds in a row, each fed the result of the one before. */
const ITERATIONS = 100_000;
const ROUNDS = 3;
const MAX_TOKENS = 6;
/** a remembered device is forgotten after this long without playing */
const DAY = 24 * 3600_000;
const TOKEN_LIFE = 90 * DAY;

/** A password as it is stored. */
export interface Secret { salt: string; hash: string; it: number; r: number }

/** One per server; it works in all its worlds. */
export interface Account {
  name: string;
  created: number;
  pw: Secret;
  /** set by an admin: ask for a new one */
  temp?: true;
  tokens: { h: string; at: number }[];
  /** gave the server's admin password (a digest of it: a new one ends the rights) */
  admin?: string;
  barred?: { by: string; at: number; reason?: string };
}

const enc = new TextEncoder();
const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function randomId(bytes = 32): string {
  return b64(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function derive(pw: string, salt: Uint8Array<ArrayBuffer>, it: number, rounds: number): Promise<Uint8Array<ArrayBuffer>> {
  let secret: Uint8Array<ArrayBuffer> = Uint8Array.from(enc.encode(pw.normalize('NFKC')));
  for (let i = 0; i < rounds; i++) {
    const key = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
    secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, key, 256));
  }
  return secret;
}

// one hash at a time: a burst of sign-ins waits its turn instead of stalling the world
let chain: Promise<unknown> = Promise.resolve();
function queued<T>(job: () => Promise<T>): Promise<T> {
  const run = chain.then(job, job);
  chain = run.catch(() => undefined);
  return run;
}

export async function hashPassword(pw: string): Promise<Secret> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await queued(() => derive(pw, salt, ITERATIONS, ROUNDS));
  return { salt: b64(salt), hash: b64(hash), it: ITERATIONS, r: ROUNDS };
}

export async function checkPassword(p: Secret, pw: string): Promise<boolean> {
  const got = await queued(() => derive(pw, unb64(p.salt), p.it, p.r));
  return same(got, unb64(p.hash));
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export const digest = async (s: string): Promise<string> => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));

export async function issueToken(a: Account, now: number): Promise<string> {
  const tok = randomId(32);
  const h = await digest(tok);
  a.tokens = [...a.tokens.filter((t) => now - t.at < TOKEN_LIFE), { h, at: now }].slice(-MAX_TOKENS);
  return tok;
}

/** `kept` = the token's date moved on and wants storing (at most once a day). */
export async function checkToken(a: Account, tok: unknown, now: number): Promise<{ ok: boolean; kept?: true }> {
  if (typeof tok !== 'string' || !a.tokens.length || tok.length > 100) return { ok: false };
  const h = await digest(tok);
  const t = a.tokens.find((x) => x.h === h && now - x.at < TOKEN_LIFE);
  if (!t) return { ok: false };
  if (now - t.at < DAY) return { ok: true };
  t.at = now;
  return { ok: true, kept: true };
}

export async function dropToken(a: Account, tok: string): Promise<void> {
  const h = await digest(tok);
  a.tokens = a.tokens.filter((t) => t.h !== h);
}

/** An easy to read out temporary password, like `kite-4821-moss`. */
export function tempPassword(): string {
  const words = ['kite', 'moss', 'lamp', 'reef', 'plum', 'wolf', 'fern', 'gold', 'iron', 'snow', 'bell', 'leaf', 'rain', 'star', 'boat', 'cave'];
  const r = crypto.getRandomValues(new Uint32Array(4));
  return `${words[r[0] % 16]}-${1000 + (r[1] % 9000)}-${words[r[2] % 16]}-${100 + (r[3] % 900)}`;
}
