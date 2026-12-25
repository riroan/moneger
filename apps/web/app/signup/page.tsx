import AuthScreen from '../login/AuthScreen';
import { named } from '@/lib/page-meta';

export const metadata = named('회원가입');

export default function SignupPage() {
  return <AuthScreen startWithSignup />;
}
