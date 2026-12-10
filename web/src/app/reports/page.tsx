import type { Metadata } from 'next';
import { ReportsClient } from '@/components/ReportsClient';

export const metadata: Metadata = {
  title: 'Отчеты — ApproveFlow',
};

export default function ReportsPage() {
  return <ReportsClient />;
}
