'use client';
import { useTranslations } from 'next-intl';
import { Compass } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { buttonClass, Card, EmptyState } from '@/ui';

export default function NotFound() {
  const t = useTranslations('Errors');
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-md">
        <EmptyState
          icon={<Compass strokeWidth={1.75} />}
          title={t('notFound')}
          body={t('notFoundBody')}
          action={<Link href="/" className={buttonClass('primary')}>{t('home')}</Link>}
        />
      </Card>
    </main>
  );
}
