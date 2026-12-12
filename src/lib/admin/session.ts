import 'server-only';
// Site-manager panel (/admin) login. Credentials live only in env (ADMIN_USERNAME / ADMIN_PASSWORD), never in the repo.
// The session cookie is "<expiry ms>.<HMAC of expiry>", keyed by the credentials: changing the password signs everyone out.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_COOKIE = 'rw_admin';
export const SESSION_MS = 8 * 60 * 60 * 1000;

function key(): string | null {
  const u = process.env.ADMIN_USERNAME;
  const p = process.env.ADMIN_PASSWORD;
  return u && p ? `${u}\n${p}` : null; // unset env = panel locked
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const sign = (k: string, exp: number) => createHmac('sha256', k).update(`admin:${exp}`).digest('base64url');

export function checkCredentials(username: string, password: string): boolean {
  const k = key();
  return k !== null && same(`${username}\n${password}`, k);
}

export function createSession(now: number): string {
  const k = key();
  if (!k) throw new Error('admin credentials not configured');
  const exp = now + SESSION_MS;
  return `${exp}.${sign(k, exp)}`;
}

export function verifySession(token: string | undefined, now: number): boolean {
  const k = key();
  const [expStr, sig] = token?.split('.') ?? [];
  const exp = Number(expStr);
  return k !== null && !!sig && Number.isFinite(exp) && exp > now && same(sig, sign(k, exp));
}
