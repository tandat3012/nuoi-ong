import type { Metadata } from "next";
import { Suspense } from "react";
import { CodSettlementsScreen } from "@/features/cod-settlements";

export const metadata: Metadata = { title: "Kết toán COD" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const query = await searchParams;
  const initialTab = query.tab === "mine" || query.tab === "submit" || query.tab === "review" ? query.tab : undefined;
  return (
    <Suspense>
      <CodSettlementsScreen initialTab={initialTab} />
    </Suspense>
  );
}

