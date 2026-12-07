import { RecurringPage } from '@/features/recurring';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('recurring');

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default function Page() {
  return <RecurringPage />;
}
