'use client';
import { useEffect, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Settings2 } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { firebaseConfigured } from '@/lib/firebase/client';
import { useAuthUser, useProfile } from '@/lib/data';
import { Card, LoadingBlock } from '@/ui';

export function SetupNotice() {
  const t = useTranslations('Setup');
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <Card as="section" className="max-w-md text-center">
        <Settings2 className="mx-auto mb-3 size-8 text-aqua" strokeWidth={1.75} aria-hidden />
        <h1 className="mb-2 text-xl font-extrabold">{t('title')}</h1>
        <p className="text-ink-2">{t('body')}</p>
      </Card>
    </div>
  );
}

function FullScreenLoading() {
  const t = useTranslations('Common');
  return (
    <div className="mx-auto grid min-h-dvh w-full max-w-xl content-center p-6">
      <LoadingBlock label={t('loading')} />
    </div>
  );
}

/**
 * Client-side gate for signed-in screens:
 * no user → /sign-in · onboarding unfinished → /onboarding · profile locale ≠ URL locale → switch locale.
 * `mode="onboarding"` only requires a user (and sends finished users to the dashboard).
 */
export function AuthGuard({ children, mode = 'app' }: { children: ReactNode; mode?: 'app' | 'onboarding' }) {
  if (!firebaseConfigured) return <SetupNotice />;
  return <Gate mode={mode}>{children}</Gate>;
}

function Gate({ children, mode }: { children: ReactNode; mode: 'app' | 'onboarding' }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthUser();
  const profile = useProfile();
  const done = profile.data?.onboarding?.done === true;
  const wantLocale = profile.data?.locale;

  const redirect =
    user.loading ? null
    : !user.data ? `/sign-in?next=${encodeURIComponent(pathname)}`
    : profile.loading ? null
    : mode === 'app' && !done ? '/onboarding'
    : mode === 'onboarding' && done ? '/dashboard'
    : null;
  const switchLocale =
    mode === 'app' && !redirect && wantLocale && wantLocale !== locale && (routing.locales as readonly string[]).includes(wantLocale) ? wantLocale : null;

  useEffect(() => {
    if (redirect) router.replace(redirect);
    else if (switchLocale) router.replace(pathname, { locale: switchLocale });
  }, [redirect, switchLocale, pathname, router]);

  if (user.loading || profile.loading || redirect || switchLocale) return <FullScreenLoading />;
  return children;
}
