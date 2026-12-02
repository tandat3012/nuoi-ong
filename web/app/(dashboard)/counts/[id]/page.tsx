import type { Metadata } from 'next';
import { CountDetailScreen } from '@/features/counts';

export const metadata: Metadata = { title: 'Chi tiết phiếu kiểm kê' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CountDetailScreen id={id} />;
}
