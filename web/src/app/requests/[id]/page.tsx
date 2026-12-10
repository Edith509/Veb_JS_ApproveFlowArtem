import type { Metadata } from 'next';
import { RequestDetailClient } from '@/components/RequestDetailClient';

export const metadata: Metadata = {
  title: 'Карточка заявки — ApproveFlow',
};

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestDetailClient requestId={id} />;
}
