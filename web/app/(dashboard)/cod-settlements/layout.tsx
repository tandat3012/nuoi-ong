import { StoreFarmGate } from "@/features/store-admin";

export default function CodSettlementsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StoreFarmGate>{children}</StoreFarmGate>;
}

