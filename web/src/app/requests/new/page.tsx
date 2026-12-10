import type { Metadata } from 'next';
import { RequestEditorClient } from '@/components/RequestEditorClient';

export const metadata: Metadata = {
  title: 'Новая заявка — ApproveFlow',
};

export default function NewRequestPage() {
  return <RequestEditorClient mode="create" />;
}
