import { validationErrorMessage } from "../../shared/api/validation-error.ts";
import { matchesSearch } from "../../shared/lib/search.ts";
import type {
  CodSettlementOrderItem,
  CodSettlementStatus,
  EligibleCodOrder,
} from "./types/cod-settlement.ts";

export const COD_SETTLEMENT_STATUS_LABELS: Record<CodSettlementStatus, string> = {
  PENDING_APPROVAL: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

export const COD_SETTLEMENT_STATUS_VARIANTS: Record<
  CodSettlementStatus,
  "warning" | "success" | "destructive" | "secondary"
> = {
  PENDING_APPROVAL: "warning",
  CONFIRMED: "success",
  REJECTED: "destructive",
  CANCELLED: "secondary",
};

export function splitEligibleOrders(orders: readonly EligibleCodOrder[]) {
  const todayOrders: EligibleCodOrder[] = [];
  const earlierOrders: EligibleCodOrder[] = [];
  for (const order of orders) {
    if (order.isToday) todayOrders.push(order);
    else earlierOrders.push(order);
  }
  return { todayOrders, earlierOrders };
}

export function summarizeSelectedOrders(
  orders: readonly Pick<EligibleCodOrder, "id" | "total">[],
  selectedIds: ReadonlySet<string>,
) {
  let count = 0;
  let total = BigInt(0);
  for (const order of orders) {
    if (!selectedIds.has(order.id)) continue;
    count += 1;
    total += BigInt(order.total);
  }
  return { count, totalAmount: total.toString() };
}

export function canReviewCodSettlement(
  settlement: { status: CodSettlementStatus; shipperMemberId: string },
  actor: { memberId?: string; canApprove: boolean; isFarmAdmin: boolean },
) {
  if (settlement.status !== "PENDING_APPROVAL" || !actor.canApprove) {
    return false;
  }
  return actor.isFarmAdmin || settlement.shipperMemberId !== actor.memberId;
}

export function canCancelCodSettlement(
  settlement: { status: CodSettlementStatus; shipperMemberId: string },
  actor: { memberId?: string },
) {
  return (
    settlement.status === "PENDING_APPROVAL" &&
    Boolean(actor.memberId) &&
    settlement.shipperMemberId === actor.memberId
  );
}

export type CodCheckFilter = "all" | "unchecked" | "checked";

export function formatCodMoney(amount: string) {
  const match = /^(0|[1-9]\d*)(?:\.0+)?$/.exec(amount);
  if (!match) return "—";
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(BigInt(match[1]));
  } catch {
    return "—";
  }
}

export function formatSignedCodMoney(amount: string) {
  if (amount === "0") return formatCodMoney("0");
  if (/^-[1-9]\d*$/.test(amount)) {
    return `-${formatCodMoney(amount.slice(1))}`;
  }
  return formatCodMoney(amount);
}

export function matchesSettlementOrderQuery(
  order: Pick<CodSettlementOrderItem, "code" | "recipientName" | "phone" | "amount">,
  rawQuery: string,
) {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;
  const textMatch = matchesSearch(
    `${order.code} ${order.recipientName} ${order.phone}`,
    trimmed,
  );
  if (textMatch) return true;
  const normalizedDigits = trimmed.replace(/[.,\s₫đVNDvnd]/g, "");
  if (/^\d+$/.test(normalizedDigits)) {
    const orderDigits = order.amount.replace(/\..*$/, "");
    return orderDigits.includes(normalizedDigits);
  }
  return false;
}

export function filterSettlementOrders(
  orders: readonly CodSettlementOrderItem[],
  query: string,
  checkFilter: CodCheckFilter,
  checkedIds: ReadonlySet<string>,
) {
  return orders.filter((order) => {
    if (checkFilter === "checked" && !checkedIds.has(order.id)) return false;
    if (checkFilter === "unchecked" && checkedIds.has(order.id)) return false;
    return matchesSettlementOrderQuery(order, query);
  });
}

export function summarizeReconciliation(
  orders: readonly Pick<CodSettlementOrderItem, "id" | "amount">[],
  checkedIds: ReadonlySet<string>,
) {
  let fullTotal = BigInt(0);
  let checkedTotal = BigInt(0);
  let checkedCount = 0;

  for (const order of orders) {
    const value = BigInt(order.amount);
    fullTotal += value;
    if (checkedIds.has(order.id)) {
      checkedTotal += value;
      checkedCount += 1;
    }
  }

  const totalCount = orders.length;
  const uncheckedCount = totalCount - checkedCount;
  const uncheckedTotal = fullTotal - checkedTotal;
  const diff = checkedTotal - fullTotal;

  return {
    totalCount,
    totalAmount: fullTotal.toString(),
    checkedCount,
    checkedAmount: checkedTotal.toString(),
    uncheckedCount,
    uncheckedAmount: uncheckedTotal.toString(),
    diffAmount: diff.toString(),
    isMatched: checkedCount === totalCount && diff === BigInt(0),
  };
}

export function codSettlementErrorMessage(error: unknown) {
  const validation = validationErrorMessage(error);
  if (validation) return validation;
  const failure = error as {
    status?: number;
    message?: string;
    details?: { code?: string; message?: unknown };
  } | null;
  const code = failure?.details?.code;
  const byCode: Record<string, string> = {
    COD_ALREADY_REMITTED: "Có đơn COD trong phiếu đã được xác nhận nhận tiền trước đó.",
    ORDER_ALREADY_IN_SETTLEMENT:
      "Có đơn đã nằm trong một phiếu kết toán COD khác. Hãy tải lại danh sách.",
    ORDER_NOT_COD_COMPLETED:
      "Chỉ đơn COD đã giao xong mới có thể đưa vào phiếu kết toán.",
    MIXED_WAREHOUSE_ORDERS:
      "Các đơn trong một phiếu kết toán phải thuộc cùng một kho bán.",
    SETTLEMENT_NOT_PENDING:
      "Phiếu kết toán này không còn ở trạng thái chờ xác nhận.",
  };
  if (code && byCode[code]) return byCode[code];

  const message = failure?.message ?? "";
  if (message.includes("cannot review your own")) {
    return "Bạn không thể tự xác nhận phiếu kết toán COD do chính mình gửi.";
  }
  if (message.includes("not one of your assigned warehouses")) {
    return "Kho bán của phiếu này không nằm trong phạm vi kho bạn được phân công.";
  }
  if (message.includes("Delivery staff role is required")) {
    return "Chỉ nhân viên giao hàng mới có thể lập phiếu kết toán COD.";
  }
  if (failure?.status === 401) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (failure?.status === 403) {
    return "Bạn không có quyền thực hiện thao tác kết toán COD này.";
  }
  if (failure?.status === 404) {
    return "Không tìm thấy phiếu kết toán COD hoặc đơn hàng liên quan.";
  }
  if (failure?.status === 409) {
    return "Trạng thái phiếu kết toán đã thay đổi. Hãy tải lại danh sách.";
  }
  return "Không thể xử lý yêu cầu kết toán COD. Vui lòng thử lại.";
}

