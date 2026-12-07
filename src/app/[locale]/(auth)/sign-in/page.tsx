import { AuthForm } from '@/features/auth';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('signIn');

export default function SignIn() {
  return <AuthForm mode="sign-in" />;
}
