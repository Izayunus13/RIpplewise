import { Suspense } from 'react';
import { Link } from '@/i18n/navigation';
import { HeaderLogo } from '@/three';
import { LocaleSelect } from '@/features/common';
import { RouteLoading } from '../_lib/RouteLoading';

/** Signed-out shell: brand + language switch, content centered. Suspense: these pages read the URL (?next=). */
export default function AuthLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <div className="flex min-h-dvh flex-col px-[max(16px,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)] pb-[max(24px,env(safe-area-inset-bottom))]">
      <header className="mx-auto flex w-full max-w-5xl items-center py-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-[-0.015em]">
          <HeaderLogo />
          Ripplewise
        </Link>
        <div className="ms-auto">
          <LocaleSelect />
        </div>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center pt-6 sm:items-center sm:pt-0">
        <Suspense fallback={<RouteLoading />}>{children}</Suspense>
      </main>
    </div>
  );
}
