import type { Metadata } from 'next';
import { RegisterForm } from '@/components/RegisterForm';

export const metadata: Metadata = {
  title: 'Регистрация — ApproveFlow',
};

export default function RegisterPage() {
  return <RegisterForm />;
}
