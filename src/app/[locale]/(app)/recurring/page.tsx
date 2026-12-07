import { RecurringPage } from '@/features/recurring';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('recurring');

export default function Page() {
  return <RecurringPage />;
}
