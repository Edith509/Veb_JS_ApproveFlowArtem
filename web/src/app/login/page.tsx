import type { Metadata } from 'next';
import { LoginForm } from '@/components/LoginForm';

export const metadata: Metadata = {
  title: 'Вход — ApproveFlow',
};

export default function LoginPage() {
  return <LoginForm />;
}
