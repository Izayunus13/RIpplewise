import { TransactionsPage } from '@/features/transactions';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('transactions');

export default function Page() {
  return <TransactionsPage />;
}
