import type { Metadata } from 'next';
import { CategoriesAdminClient } from '@/components/CategoriesAdminClient';

export const metadata: Metadata = {
  title: 'Категории — ApproveFlow',
};

export default function AdminCategoriesPage() {
  return <CategoriesAdminClient />;
}
