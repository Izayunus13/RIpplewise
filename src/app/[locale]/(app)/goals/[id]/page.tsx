import { GoalDetail } from '@/features/goals';
import { pageMeta } from '../../../_lib/meta';

export const generateMetadata = pageMeta('goal');

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default async function GoalPage({ params }: PageProps<'/[locale]/goals/[id]'>) {
  const { id } = await params;
  return <GoalDetail id={id} />;
}
