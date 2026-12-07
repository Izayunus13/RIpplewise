import { AddTransactionPage } from '@/features/transactions';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('add');

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default function Page() {
  return <AddTransactionPage />;
}
