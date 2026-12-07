import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootLocale } from 'next/root-params';
import { routing } from './routing';

// Explicit locale (getTranslations({ locale })) first, else the [locale] root param, so next-intl never reads headers()
// (that blocks prerendering under cacheComponents). Root params don't exist in Route Handlers / Server Actions: pass a locale there.
export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? (await rootLocale());
  const resolved = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return { locale: resolved, messages: (await import(`../../messages/${resolved}.json`)).default };
});
