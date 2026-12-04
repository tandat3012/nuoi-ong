import type { Metadata } from "next";
import { Suspense } from "react";
import { CodSettlementsScreen } from "@/features/cod-settlements";

export const metadata: Metadata = { title: "Kết toán COD" };

export default function Page() {
  return (
    <Suspense>
      <CodSettlementsScreen />
    </Suspense>
  );
}

