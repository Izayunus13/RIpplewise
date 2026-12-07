import { AddTransactionPage } from '@/features/transactions';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('add');

export default function Page() {
  return <AddTransactionPage />;
}
