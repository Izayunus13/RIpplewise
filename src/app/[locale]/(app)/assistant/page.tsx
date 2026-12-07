import { Assistant } from '@/features/assistant';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('assistant');

export default function Page() {
  return <Assistant />;
}
