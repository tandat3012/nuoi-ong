import type {
  InventoryAdjustmentReasonCode,
  InventoryFilters,
  InventoryLedgerFilters,
  InventoryTransactionType,
} from "./types/inventory";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADJUSTMENT_DECIMAL =
  /^(?:[+-]?(?:0|[1-9]\d{0,14})(?:\.\d{1,3})?)(?![\s\S])/;

export function isValidInventoryAdjustmentQuantity(value: string) {
  if (!ADJUSTMENT_DECIMAL.test(value)) return false;
  return /[1-9]/.test(value.replace(/^[+-]/, ""));
}

export function parseInitialInventoryFilters(params: {
  warehouseId?: string | string[];
  itemId?: string | string[];
}) {
  const oneUuid = (value?: string | string[]) =>
    typeof value === "string" && UUID_PATTERN.test(value)
      ? value.toLowerCase()
      : undefined;
  return {
    warehouseId: oneUuid(params.warehouseId),
    itemId: oneUuid(params.itemId),
  };
}

export function changeInventoryWarehouse(
  filters: InventoryFilters,
  warehouseId?: string,
): InventoryFilters {
  return { ...filters, warehouseId, assetId: undefined, page: 1 };
}

export function changeInventoryItem(
  filters: InventoryFilters,
  itemId?: string,
): InventoryFilters {
  return { ...filters, itemId, lotId: undefined, assetId: undefined, page: 1 };
}

export function changeInventoryLot(
  filters: InventoryFilters,
  lotId?: string,
): InventoryFilters {
  return { ...filters, lotId, page: 1 };
}

export function changeInventorySearch(
  filters: InventoryFilters,
  search?: string,
): InventoryFilters {
  const normalized = search?.trim() || undefined;
  return { ...filters, search: normalized, page: 1 };
}

export function changeInventoryLedgerWarehouse(
  filters: InventoryLedgerFilters,
  warehouseId?: string,
): InventoryLedgerFilters {
  return { ...filters, warehouseId, page: 1 };
}

export function changeInventoryLedgerItem(
  filters: InventoryLedgerFilters,
  itemId?: string,
): InventoryLedgerFilters {
  return { ...filters, itemId, page: 1 };
}

export function changeInventoryLedgerType(
  filters: InventoryLedgerFilters,
  transactionType?: InventoryTransactionType,
): InventoryLedgerFilters {
  return { ...filters, transactionType, page: 1 };
}

/**
 * Displays an API decimal string ("35.125", "95.000") the Vietnamese way:
 * trailing zeros dropped and "," as decimal mark ("35,125", "95", "1234,5").
 * Quantities have no thousands separator so "2.000" cannot be mistaken for
 * a decimal quantity. String-based, so no precision is lost.
 * For display only: inputs and API payloads keep the "." decimal form.
 */
export function formatInventoryQuantity(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${whole},${trimmed}` : whole;
}

export function formatInventoryMovement(value: string) {
  const formatted = formatInventoryQuantity(value);
  if (formatted === "0" || formatted.startsWith("-")) return formatted;
  return `+${formatted}`;
}

const TRANSACTION_LABELS: Record<string, string> = {
  RECEIPT: "Nhập kho",
  ISSUE: "Xuất kho",
  MAINTENANCE_ISSUE: "Xuất bảo trì",
  TRANSFER_OUT: "Chuyển kho đi",
  TRANSFER_IN: "Chuyển kho đến",
  ADJUSTMENT_IN: "Điều chỉnh tăng",
  ADJUSTMENT_OUT: "Điều chỉnh giảm",
  RETURN_IN: "Trả tài sản",
  ASSIGNMENT_OUT: "Bàn giao tài sản",
};

export function inventoryTransactionLabel(value: string) {
  return TRANSACTION_LABELS[value] ?? value.replace(/_/g, " ");
}

const SOURCE_LABELS: Record<string, string> = {
  STOCK_RECEIPT: "Phiếu nhập",
  STOCK_ISSUE: "Phiếu xuất",
  STOCK_TRANSFER: "Phiếu chuyển kho",
  STOCK_COUNT: "Phiếu kiểm kê",
  ASSET_RETURN: "Trả tài sản",
  INVENTORY_ADJUSTMENT: "Điều chỉnh thủ công",
};

export function inventorySourceLabel(type: string, code: string | null) {
  if (code) return code;
  return SOURCE_LABELS[type] ?? "Giao dịch kho";
}

export function formatInventoryDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export const INVENTORY_ADJUSTMENT_REASONS: {
  value: InventoryAdjustmentReasonCode;
  label: string;
}[] = [
  { value: "STOCK_COUNT", label: "Chênh lệch kiểm kê" },
  { value: "SHRINKAGE", label: "Hao hụt" },
  { value: "DAMAGE", label: "Hư hỏng" },
  { value: "EXPIRED", label: "Hết hạn" },
  { value: "DATA_ENTRY_ERROR", label: "Nhập/xuất sai" },
  { value: "OTHER", label: "Khác" },
];

export function inventoryAdjustmentReasonLabel(
  code: InventoryAdjustmentReasonCode,
) {
  return (
    INVENTORY_ADJUSTMENT_REASONS.find(({ value }) => value === code)?.label ??
    code
  );
}

/** Mirrors the API rule: inactive items and expired lots may only be decreased. */
export function adjustmentIncreaseBlocked(
  quantityChange: string,
  target: { itemInactive: boolean; lotExpiryDate?: string | null },
  today: string,
) {
  if (quantityChange.startsWith("-")) return null;
  if (target.itemInactive)
    return "Vật tư đã ngừng hoạt động chỉ được điều chỉnh giảm.";
  if (target.lotExpiryDate && target.lotExpiryDate < today)
    return "Lô đã hết hạn chỉ được điều chỉnh giảm.";
  return null;
}

/** Sums quantityOnHand per item (all lots) in exact thousandths, avoiding float drift. */
export function sumInventoryByItem(
  balances: { quantityOnHand: string; item: { id: string } }[],
) {
  const zero = BigInt(0);
  const scale = BigInt(1000);
  const totals = new Map<string, bigint>();
  for (const { quantityOnHand, item } of balances) {
    const [whole, fraction = ""] = quantityOnHand.replace("-", "").split(".");
    const thousandths = BigInt(whole + fraction.padEnd(3, "0").slice(0, 3));
    const signed = quantityOnHand.startsWith("-") ? -thousandths : thousandths;
    totals.set(item.id, (totals.get(item.id) ?? zero) + signed);
  }
  return new Map(
    [...totals].map(([id, total]) => {
      const abs = total < zero ? -total : total;
      const text = `${abs / scale}.${String(abs % scale).padStart(3, "0")}`;
      return [id, formatInventoryQuantity(total < zero ? `-${text}` : text)];
    }),
  );
}

export function inventoryUnitLabel(symbol: string | null, name: string) {
  return symbol ?? name;
}

export function formatInventoryExpiry(value: string | null) {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export type ExpiryStatus = "NONE" | "EXPIRED" | "CRITICAL" | "WARNING" | "HEALTHY";

export function getExpiryStatus(expiryDate: string | null, todayStr?: string): {
  status: ExpiryStatus;
  daysRemaining: number | null;
  formatted: string;
} {
  if (!expiryDate) return { status: "NONE", daysRemaining: null, formatted: "—" };
  const today = todayStr ? new Date(todayStr) : new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(expiryDate);
  target.setHours(0, 0, 0, 0);
  const diffTime = target.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const formatted = formatInventoryExpiry(expiryDate);

  if (diffDays < 0) {
    return { status: "EXPIRED", daysRemaining: diffDays, formatted };
  }
  if (diffDays <= 7) {
    return { status: "CRITICAL", daysRemaining: diffDays, formatted };
  }
  if (diffDays <= 30) {
    return { status: "WARNING", daysRemaining: diffDays, formatted };
  }
  return { status: "HEALTHY", daysRemaining: diffDays, formatted };
}
