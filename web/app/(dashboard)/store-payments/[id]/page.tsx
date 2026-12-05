import type { Metadata } from "next";
import { PaymentDetailScreen } from "@/features/store-payments";

export const metadata: Metadata = { title: "Chi tiết giao dịch thanh toán" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaymentDetailScreen id={id} />;
}
