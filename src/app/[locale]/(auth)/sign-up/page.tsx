import { AuthForm } from '@/features/auth';
import { pageMeta } from '../../_lib/meta';

export const generateMetadata = pageMeta('signUp');

export default function SignUp() {
  return <AuthForm mode="sign-up" />;
}
