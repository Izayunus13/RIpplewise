import { GoalsPage } from '@/features/goals';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('goals');

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default function Page() {
  return <GoalsPage />;
}
