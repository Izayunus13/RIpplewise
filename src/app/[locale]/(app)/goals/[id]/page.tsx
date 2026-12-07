import { GoalDetail } from '@/features/goals';
import { pageMeta } from '../../../_lib/meta';

export const generateMetadata = pageMeta('goal');

export default async function GoalPage({ params }: PageProps<'/[locale]/goals/[id]'>) {
  const { id } = await params;
  return <GoalDetail id={id} />;
}
