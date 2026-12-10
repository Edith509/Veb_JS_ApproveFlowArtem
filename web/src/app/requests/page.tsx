import type { Metadata } from 'next';
import { RequestsListClient } from '@/components/RequestsListClient';

export const metadata: Metadata = {
  title: 'Заявки — ApproveFlow',
};

export default function RequestsPage() {
  return <RequestsListClient />;
}
