'use client';
import { useTranslations } from 'next-intl';
import { Button, ErrorState } from '@/ui';

/** Shared body for every group's error.tsx. */
export function RouteError({ reset }: { reset: () => void }) {
  const t = useTranslations('Errors');
  return (
    <div className="mx-auto grid w-full max-w-lg p-4 pt-16">
      <ErrorState title={t('title')} body={t('body')} action={<Button onClick={reset}>{t('retry')}</Button>} />
    </div>
  );
}
