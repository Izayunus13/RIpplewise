import { Dashboard } from '@/features/dashboard';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('dashboard');

export default function Page() {
  return <Dashboard />;
}
