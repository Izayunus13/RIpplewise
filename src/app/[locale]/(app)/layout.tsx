import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/features/shell';
import { RouteLoading } from '../_lib/RouteLoading';

/**
 * Signed-in shell. Everything below is client-rendered behind auth, so the static shell is just the skeleton;
 * the Suspense boundary also covers the clock (Date.now) and URL hooks that cacheComponents won't prerender.
 */
export default function AppLayout({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  return (
    <Suspense fallback={<RouteLoading />}>
      <AppShell modal={modal}>{children}</AppShell>
    </Suspense>
  );
}
