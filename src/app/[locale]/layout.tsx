import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { manrope, scriptFont } from '@/i18n/fonts';
import { localeMeta } from '@/i18n/locales';
import { routing } from '@/i18n/routing';
import { FlowBackground, ThemeProvider } from '@/features/theme';
import { SceneRoot } from '@/three';
import '../globals.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return { title: { default: t('title'), template: '%s · Ripplewise' }, description: t('description') };
}

export const viewport: Viewport = {
  // follows the OS scheme (meta theme-color can't see the in-app choice); values = --flow-bg per theme (§19.2)
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
  colorScheme: 'light dark',
  viewportFit: 'cover',
};

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const meta = localeMeta[locale];

  return (
    // suppressHydrationWarning: next-themes sets the theme class on <html> before hydration (§18.10)
    <html lang={locale} dir={meta.dir} className={`${manrope.variable} ${scriptFont[meta.font]}`} suppressHydrationWarning>
      <body className="antialiased">
        <NextIntlClientProvider>
          <ThemeProvider>
            {/* §19: the flow field sits at the bottom (fixed, -z-10), under the 3D canvas and the page. */}
            <FlowBackground />
            {/* One persistent WebGL canvas behind every page (ARCHITECTURE §7). */}
            <SceneRoot />
            {/* No z-index: a stacking context here stops the cards' backdrop blur from reaching the canvas (Chromium). DOM order keeps content above it. */}
            <div className="relative">{children}</div>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
