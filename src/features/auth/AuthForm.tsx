'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { FirebaseError } from 'firebase/app';
import { Link, useRouter } from '@/i18n/navigation';
import { firebaseConfigured } from '@/lib/firebase/client';
import { completeRedirectSignIn, resetPassword, signInWithEmail, signInWithGoogle, signUpWithEmail } from '@/lib/firebase/auth';
import { useAuthUser } from '@/lib/data';
import { Button, Card, TextField } from '@/ui';
import { SetupNotice } from '@/features/shell';
import { safeNext } from './safeNext';


const ERROR_KEYS: Record<string, string> = {
  'auth/invalid-credential': 'invalidCredential',
  'auth/wrong-password': 'invalidCredential',
  'auth/user-not-found': 'invalidCredential',
  'auth/invalid-email': 'invalidEmail',
  'auth/email-already-in-use': 'emailInUse',
  'auth/weak-password': 'weakPassword',
  'auth/too-many-requests': 'tooMany',
  'auth/network-request-failed': 'network',
  'auth/popup-closed-by-user': 'popupClosed',
  'auth/cancelled-popup-request': 'popupClosed',
};
const errorKey = (e: unknown) => (e instanceof FirebaseError && ERROR_KEYS[e.code]) || 'generic';

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AuthForm({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  if (!firebaseConfigured) return <SetupNotice />;
  return <Form mode={mode} />;
}

function Form({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const t = useTranslations('Auth');
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const user = useAuthUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | 'reset' | null>(null);
  const [error, setError] = useState<{ field?: 'email' | 'password'; key: string } | null>(null);
  const [resetSent, setResetSent] = useState(false);

  // Already signed in (or just came back from the Google redirect flow) → continue.
  useEffect(() => {
    completeRedirectSignIn().catch(() => {});
  }, []);
  useEffect(() => {
    if (user.data) router.replace(next);
  }, [user.data, next, router]);

  const fail = (e: unknown) => {
    const key = errorKey(e);
    setError({ key, field: key === 'invalidEmail' || key === 'emailInUse' ? 'email' : key === 'weakPassword' ? 'password' : undefined });
  };

  async function onGoogle() {
    setError(null);
    setBusy('google');
    try {
      await signInWithGoogle();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError({ field: 'email', key: 'invalidEmail' });
    if (password.length < 8) return setError({ field: 'password', key: 'weakPassword' });
    setBusy('email');
    try {
      if (mode === 'sign-up') await signUpWithEmail(email, password, name.trim() || undefined);
      else await signInWithEmail(email, password);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  async function onReset() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError({ field: 'email', key: 'invalidEmail' });
    setBusy('reset');
    try {
      await resetPassword(email);
      setResetSent(true);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  const msg = error ? t(`errors.${error.key}`) : null;

  return (
    <Card as="section" className="w-full max-w-[440px] p-6 sm:p-8">
      <h1 className="mb-1 text-2xl font-extrabold tracking-[-0.02em]">{t(mode === 'sign-in' ? 'signInTitle' : 'signUpTitle')}</h1>
      <p className="mb-6 text-ink-2">{t(mode === 'sign-in' ? 'signInLead' : 'signUpLead')}</p>

      <Button variant="secondary" size="lg" className="w-full" onClick={onGoogle} loading={busy === 'google'}>
        {busy !== 'google' && <GoogleMark />}
        {t('google')}
      </Button>

      <div className="my-5 flex items-center gap-3 text-sm text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        {t('or')}
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {mode === 'sign-up' && <TextField label={t('name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}
        <TextField
          label={t('email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error?.field === 'email' ? msg : undefined}
        />
        <TextField
          label={t('password')}
          type="password"
          autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={mode === 'sign-up' ? t('passwordHint') : undefined}
          error={error?.field === 'password' ? msg : undefined}
        />
        {error && !error.field && (
          <p role="alert" className="rounded-sm bg-alert-tint px-3 py-2 text-sm text-ink">
            {msg}
          </p>
        )}
        {resetSent && (
          <p role="status" className="rounded-sm bg-safe-tint px-3 py-2 text-sm text-ink">
            {t('resetSent')}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={busy === 'email'}>
          {t(mode === 'sign-in' ? 'signInCta' : 'signUpCta')}
        </Button>
        {mode === 'sign-in' && (
          <Button variant="ghost" onClick={onReset} loading={busy === 'reset'} className="justify-self-center">
            {t('forgot')}
          </Button>
        )}
      </form>

      <p className="mt-6 text-center text-sm text-ink-2">
        {t(mode === 'sign-in' ? 'noAccount' : 'haveAccount')}{' '}
        <Link href={mode === 'sign-in' ? '/sign-up' : '/sign-in'} className="font-bold text-aqua underline-offset-4 hover:underline">
          {t(mode === 'sign-in' ? 'toSignUp' : 'toSignIn')}
        </Link>
      </p>
      <p className="mt-4 text-center text-xs text-muted">{t('privacy')}</p>
    </Card>
  );
}
