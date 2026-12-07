import { NotificationsPage } from '@/features/notifications';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('notifications');

export default function Page() {
  return <NotificationsPage />;
}
