import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/** generateMetadata for a page: localized <title> (each screen gets its own, WCAG 2.4.2). */
export const pageMeta =
  (key: string) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'Titles' });
    return { title: t(key) };
  };
