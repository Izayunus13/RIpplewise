import { GoalsPage } from '@/features/goals';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('goals');

export default function Page() {
  return <GoalsPage />;
}
