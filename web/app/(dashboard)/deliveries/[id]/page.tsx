import type { Metadata } from "next";
import { DeliveryDetailScreen } from "@/features/deliveries";

export const metadata: Metadata = { title: "Chi tiết đơn giao" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scope?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const scope = query.scope === "mine" ? "mine" : "available";
  return <DeliveryDetailScreen id={id} scope={scope} />;
}
