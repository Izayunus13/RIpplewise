'use client';
import { useState, ViewTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Menu, Plus } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { HeaderLogo } from '@/three';
import { useAlerts } from '@/lib/data';
import { cn, IconButton, Sheet, ToastProvider } from '@/ui';
import { ThemeToggle } from '@/features/theme';
import { AuthGuard } from './AuthGuard';
import { ThemeSync } from './ThemeSync';
import { isActive, moreNav, primaryNav, type NavItem } from './nav';

function Brand() {
  return (
    <Link href="/dashboard" className="flex min-h-11 items-center gap-2.5 rounded-md text-lg font-extrabold tracking-[-0.015em]">
      <HeaderLogo />
      Ripplewise
    </Link>
  );
}

function NavLink({ item, label, compact, badge }: { item: NavItem; label: string; compact?: boolean; badge?: number }) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex items-center rounded-md font-semibold transition-colors duration-200',
        compact ? 'min-h-14 flex-1 flex-col justify-center gap-0.5 text-[11px]' : 'min-h-11 gap-3 px-3 text-[15px]',
        active ? 'text-ink' : 'text-ink-2 hover:text-ink',
        !compact && (active ? 'bg-aqua/12' : 'hover:bg-glass'),
      )}
    >
      <Icon className={cn('size-[22px]', active && 'text-aqua')} strokeWidth={1.75} aria-hidden />
      <span>{label}</span>
      {!!badge && (
        <span className="tabular absolute top-1 end-1 min-w-5 rounded-full bg-alert px-1 text-center text-[11px] leading-5 font-bold text-on-alert">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  );
}

/**
 * App chrome for signed-in screens: side nav ≥ lg, header + bottom nav (with the Add FAB) on smaller screens.
 * `modal` is the @modal parallel slot (intercepted /add).
 */
export function AppShell({ children, modal }: { children: ReactNode; modal?: ReactNode }) {
  const t = useTranslations('Nav');
  const [moreOpen, setMoreOpen] = useState(false);
  const { data: alerts } = useAlerts();
  const unread = alerts?.filter((a) => !a.readAt).length ?? 0;

  return (
    <ToastProvider>
      <AuthGuard>
        <ThemeSync />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[70] focus:rounded-md focus:bg-deep focus:px-4 focus:py-3">
          {t('skip')}
        </a>
        {/* data-flow="app": the quieter background mix for signed-in pages */}
        <div className="mx-auto flex min-h-dvh max-w-[1680px]" data-flow="app">
          {/* Side nav: tablets in landscape and up */}
          <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col gap-1 border-e border-line px-4 py-5 lg:flex">
            <div className="mb-5 flex items-center justify-between gap-2 ps-1">
              <Brand />
              <ThemeToggle />
            </div>
            <Link
              href="/add"
              className="mb-3 flex min-h-12 items-center justify-center gap-2 rounded-md bg-[image:var(--rw-gradient-primary)] font-bold text-on-primary shadow-glow transition-transform duration-200 hover:brightness-110 active:scale-[0.97]"
            >
              <Plus className="size-5" strokeWidth={2.25} aria-hidden />
              {t('add')}
            </Link>
            <nav aria-label={t('main')} className="grid gap-1">
              {[...primaryNav, ...moreNav].map((item) => (
                <NavLink key={item.key} item={item} label={t(item.key)} badge={item.key === 'notifications' ? unread : undefined} />
              ))}
            </nav>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Top bar: phones + portrait tablets */}
            <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-line bg-abyss/60 px-[max(16px,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)] backdrop-blur-[28px] lg:hidden">
              <div className="flex min-h-14 flex-1 items-center">
                <Brand />
              </div>
              <IconButton label={t('more')} onClick={() => setMoreOpen(true)}>
                <Menu className="size-6" strokeWidth={1.75} />
              </IconButton>
            </header>

            <main id="main" className="flex-1 px-[max(16px,env(safe-area-inset-left))] pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-8 lg:pb-12">
              <ViewTransition default="page">
                <div className="mx-auto w-full max-w-[1440px]">{children}</div>
              </ViewTransition>
            </main>
          </div>
        </div>

        {/* Bottom nav: phones + portrait tablets */}
        <nav
          aria-label={t('main')}
          className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-line bg-abyss/75 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-[28px] lg:hidden"
        >
          {primaryNav.slice(0, 2).map((item) => (
            <NavLink key={item.key} item={item} label={t(item.key)} compact />
          ))}
          <div className="flex flex-1 items-center justify-center">
            <Link
              href="/add"
              aria-label={t('add')}
              className="-mt-6 grid size-14 place-items-center rounded-full bg-[image:var(--rw-gradient-primary)] text-on-primary shadow-glow transition-transform duration-200 active:scale-[0.95]"
            >
              <Plus className="size-7" strokeWidth={2.25} aria-hidden />
            </Link>
          </div>
          {primaryNav.slice(2).map((item) => (
            <NavLink key={item.key} item={item} label={t(item.key)} compact />
          ))}
        </nav>

        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('more')} closeLabel={t('close')}>
          <nav aria-label={t('more')} className="grid gap-1" onClick={() => setMoreOpen(false)}>
            {moreNav.map((item) => (
              <NavLink key={item.key} item={item} label={t(item.key)} badge={item.key === 'notifications' ? unread : undefined} />
            ))}
          </nav>
          <ThemeToggle variant="segmented" className="mt-4" />
        </Sheet>
        {modal}
      </AuthGuard>
    </ToastProvider>
  );
}
