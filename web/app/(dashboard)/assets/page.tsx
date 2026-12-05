import type { Metadata } from "next";

import { AssetsScreen } from "@/features/assets";

export const metadata: Metadata = { title: "Tài sản" };

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<{
    itemId?: string | string[];
    itemCode?: string | string[];
    itemName?: string | string[];
    startTransfer?: string | string[];
    transferWarehouseId?: string | string[];
    transferWarehouseLabel?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const value = (input?: string | string[]) =>
    Array.isArray(input) ? input[0] : input;
  const itemId = value(params.itemId);
  const itemCode = value(params.itemCode);
  const itemName = value(params.itemName);
  const transferWarehouseId = value(params.transferWarehouseId);
  const transferWarehouseLabel = value(params.transferWarehouseLabel);
  const initialItem = itemId
    ? { id: itemId, label: [itemCode, itemName].filter(Boolean).join(" — ") || `Vật tư (${itemId})` }
    : undefined;
  const initialTransfer =
    value(params.startTransfer) === "1" && transferWarehouseId
      ? {
          warehouse: {
            id: transferWarehouseId,
            label: transferWarehouseLabel || `Kho (${transferWarehouseId})`,
          },
        }
      : undefined;

  return <AssetsScreen initialItem={initialItem} initialTransfer={initialTransfer} />;
}
