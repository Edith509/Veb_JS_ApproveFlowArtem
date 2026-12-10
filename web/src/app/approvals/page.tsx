import type { Metadata } from 'next';
import { ApprovalsQueueClient } from '@/components/ApprovalsQueueClient';

export const metadata: Metadata = {
  title: 'Очередь согласования — ApproveFlow',
};

export default function ApprovalsPage() {
  return <ApprovalsQueueClient />;
}
