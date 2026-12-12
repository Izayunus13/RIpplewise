'use client';
import { useActionState } from 'react';
import { login } from './actions';

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form
      action={action}
      className="mx-auto mt-24 flex max-w-sm flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm"
    >
      <h1 className="text-xl font-semibold">Panel Pengelola</h1>
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          name="username"
          required
          autoComplete="username"
          className="rounded-lg border border-neutral-300 px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="rounded-lg border border-neutral-300 px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button disabled={pending} className="rounded-lg bg-neutral-900 px-4 py-2 text-white disabled:opacity-50">
        {pending ? 'Masuk…' : 'Masuk'}
      </button>
    </form>
  );
}
