import type { Metadata } from 'next';
import { RequestEditorClient } from '@/components/RequestEditorClient';

export const metadata: Metadata = {
  title: 'Редактирование заявки — ApproveFlow',
};

export default async function EditRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestEditorClient mode="edit" requestId={id} />;
}
