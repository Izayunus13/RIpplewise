import { BudgetsPage } from '@/features/budgets';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('budgets');

export default function Page() {
  return <BudgetsPage />;
}
