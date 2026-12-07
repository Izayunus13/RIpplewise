import { SettingsPage } from '@/features/settings';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('settings');

export default function Page() {
  return <SettingsPage />;
}
