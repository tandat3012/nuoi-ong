import type { Metadata } from "next";
import { AssetsScreen } from "@/features/assets";

export const metadata: Metadata = { title: "Chi tiết tài sản" };

export default async function AssetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    startTransfer?: string | string[];
    transferWarehouseId?: string | string[];
    transferWarehouseLabel?: string | string[];
  }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const value = (input?: string | string[]) =>
    Array.isArray(input) ? input[0] : input;
  const warehouseId = value(query.transferWarehouseId);
  const initialTransfer =
    value(query.startTransfer) === "1" && warehouseId
      ? {
          warehouse: {
            id: warehouseId,
            label: value(query.transferWarehouseLabel) || `Kho (${warehouseId})`,
          },
        }
      : undefined;
  return <AssetsScreen id={id} initialTransfer={initialTransfer} />;
}
