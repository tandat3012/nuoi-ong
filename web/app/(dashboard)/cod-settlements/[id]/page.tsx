import type { Metadata } from "next";
import { CodSettlementDetailPage } from "@/features/cod-settlements";

export const metadata: Metadata = { title: "Chi tiết phiếu kết toán COD" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const backTab = query.tab === "mine" || query.tab === "submit" ? query.tab : "review";
  return <CodSettlementDetailPage id={id} backTab={backTab} />;
}
