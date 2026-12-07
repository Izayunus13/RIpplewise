'use client';

import { usePathname } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { useScene } from '../store';
import { ROUTE_FORMATION, type FormationName } from './formations';

/** Active formation: an explicit override (e.g. the landing pricing section in view), else the route's own. */
export function useRouteFormation(): FormationName {
  const pathname = usePathname() ?? '/';
  const override = useScene((s) => s.formation);
  if (override) return override;
  const segments = pathname.split('/').filter(Boolean);
  if ((routing.locales as readonly string[]).includes(segments[0])) segments.shift();
  return ROUTE_FORMATION[segments[0] ?? ''] ?? 'dashboard';
}
