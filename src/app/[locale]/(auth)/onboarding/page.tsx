import { AuthGuard } from '@/features/shell';
import { Onboarding } from '@/features/onboarding';
import { ToastProvider } from '@/ui';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('onboarding');

export default function OnboardingPage() {
  return (
    <ToastProvider>
      <AuthGuard mode="onboarding">
        <Onboarding />
      </AuthGuard>
    </ToastProvider>
  );
}
