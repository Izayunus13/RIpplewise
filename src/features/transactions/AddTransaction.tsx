'use client';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Card, PageHeader, Sheet } from '@/ui';
import { TransactionForm } from './TransactionForm';

/** Full page (/add, deep links and hard reloads). */
export function AddTransactionPage() {
  const t = useTranslations('AddTx');
  const router = useRouter();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t('title')} />
      <Card>
        <TransactionForm onDone={() => router.push('/dashboard')} />
      </Card>
    </div>
  );
}

/** Intercepted /add over the current screen; closing goes back to where the user was. */
export function AddTransactionModal() {
  const t = useTranslations('AddTx');
  const tc = useTranslations('Common');
  const router = useRouter();
  return (
    <Sheet open onClose={() => router.back()} title={t('title')} closeLabel={tc('close')}>
      <TransactionForm onDone={() => router.back()} />
    </Sheet>
  );
}
