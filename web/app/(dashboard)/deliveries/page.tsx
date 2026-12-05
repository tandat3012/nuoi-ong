import type { Metadata } from "next";
import { DeliveriesScreen } from "@/features/deliveries";

export const metadata: Metadata = { title: "Giao hàng" };

export default async function Page({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const query = await searchParams;
  const initialScope = query.scope === "mine" ? "mine" : "available";
  return <DeliveriesScreen initialScope={initialScope} />;
}
