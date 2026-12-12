'use server';
import { cookies } from 'next/headers';
import { ADMIN_COOKIE, checkCredentials, createSession, SESSION_MS } from '@/lib/admin/session';

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  if (!checkCredentials(username, password)) {
    await new Promise((r) => setTimeout(r, 1000)); // slows password guessing
    return 'Email atau password salah.';
  }
  (await cookies()).set(ADMIN_COOKIE, createSession(Date.now()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/admin',
    maxAge: SESSION_MS / 1000,
  });
  return null;
}

export async function logout() {
  (await cookies()).delete({ name: ADMIN_COOKIE, path: '/admin' });
}
