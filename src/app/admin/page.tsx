import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { UserRecord } from 'firebase-admin/auth';
import { ADMIN_COOKIE, verifySession } from '@/lib/admin/session';
import { effectivePlan } from '@/lib/billing/entitlements';
import { parseSubscription } from '@/lib/billing/store.server';
import { adminAuth, getAdminDb } from '@/lib/firebase/admin';
import { logout } from './actions';
import { LoginForm } from './LoginForm';

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-neutral-500">Memuat…</p>}>
      <Gate />
    </Suspense>
  );
}

async function isAdmin() {
  await connection(); // the session check reads the clock, so it must run per request, never in a prefetch
  return verifySession((await cookies()).get(ADMIN_COOKIE)?.value, Date.now());
}

async function Gate() {
  return (await isAdmin()) ? <Dashboard /> : <LoginForm />;
}

async function listAllUsers(): Promise<UserRecord[]> {
  const users: UserRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

const fmt = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })
    : '—';

async function loadRows() {
  const users = (await listAllUsers()).sort(
    (a, b) => Date.parse(b.metadata.creationTime) - Date.parse(a.metadata.creationTime),
  );
  const db = getAdminDb();
  const [profiles, subs] = users.length
    ? await Promise.all([
        db.getAll(...users.map((u) => db.doc(`users/${u.uid}`))),
        db.getAll(...users.map((u) => db.doc(`users/${u.uid}/subscription/current`))),
      ])
    : [[], []];
  const now = Date.now();
  const rows = users.map((u, i) => {
    const onboarding = profiles[i].get('onboarding') as { step?: string; done?: boolean } | undefined;
    return {
      u,
      done: onboarding?.done === true,
      step: onboarding?.step ?? 'belum mulai',
      plan: effectivePlan(parseSubscription(subs[i].data()), now),
      providers:
        u.providerData
          .map((p) => (p.providerId === 'google.com' ? 'Google' : p.providerId === 'password' ? 'Email' : p.providerId))
          .join(', ') || '—',
    };
  });
  return { rows, dayAgo: now - 24 * 60 * 60 * 1000 };
}

async function Dashboard() {
  const { rows, dayAgo } = await loadRows();
  const stats = [
    ['Total akun', rows.length],
    ['Sudah terdaftar penuh', rows.filter((r) => r.done).length],
    ['Sedang mendaftar (onboarding)', rows.filter((r) => !r.done).length],
    ['Daftar 24 jam terakhir', rows.filter((r) => Date.parse(r.u.metadata.creationTime) > dayAgo).length],
    ['Email belum terverifikasi', rows.filter((r) => !r.u.emailVerified).length],
    ['Berbayar', rows.filter((r) => r.plan !== 'free').length],
  ] as const;

  return (
    <main className="mx-auto max-w-7xl p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Panel Pengelola</h1>
        <form action={logout}>
          <button className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm text-white">Keluar</button>
        </form>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="text-2xl font-semibold tabular-nums">{n}</p>
          </div>
        ))}
      </section>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-100 text-xs text-neutral-600">
            <tr>
              {['Email', 'Nama', 'Login via', 'Status pendaftaran', 'Paket', 'Daftar', 'Login terakhir', 'UID'].map(
                (h) => (
                  <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ u, done, step, plan, providers }) => (
              <tr key={u.uid} className="border-t border-neutral-100">
                <td className="px-3 py-2">
                  {u.email ?? '—'}
                  {!u.emailVerified && <span className="ml-1 text-xs text-amber-600">(belum verifikasi)</span>}
                  {u.disabled && <span className="ml-1 text-xs text-red-600">(nonaktif)</span>}
                </td>
                <td className="px-3 py-2">{u.displayName ?? '—'}</td>
                <td className="px-3 py-2">{providers}</td>
                <td className="px-3 py-2">
                  {done ? (
                    <span className="text-green-700">Terdaftar</span>
                  ) : (
                    <span className="text-amber-700">Onboarding: {step}</span>
                  )}
                </td>
                <td className="px-3 py-2 capitalize">{plan}</td>
                <td className="px-3 py-2 whitespace-nowrap">{fmt(u.metadata.creationTime)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{fmt(u.metadata.lastSignInTime)}</td>
                <td className="px-3 py-2 font-mono text-xs text-neutral-500">{u.uid}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-neutral-500">
                  Belum ada akun.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
