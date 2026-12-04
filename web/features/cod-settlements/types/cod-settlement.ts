export type CodSettlementStatus =
  | "PENDING_APPROVAL"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED";

export interface EligibleCodOrder {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: string;
  recipientName: string;
  phone: string;
  total: string;
  completedAt: string | null;
  completedDateVn: string;
  isToday: boolean;
}

export interface EligibleCodOrdersResponse {
  todayDate: string;
  orderCount: number;
  totalAmount: string;
  orders: EligibleCodOrder[];
}

export interface CodSettlementSummary {
  id: string;
  settlementNumber: number;
  code: string;
  farmId: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  shipperMemberId: string;
  shipperName: string;
  shipperEmail: string;
  settlementDate: string;
  status: CodSettlementStatus;
  orderCount: number;
  totalAmount: string;
  note: string | null;
  submittedAt: string;
  reviewedByMemberId: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
}

export interface CodSettlementOrderItem {
  id: string;
  code: string;
  recipientName: string;
  phone: string;
  status: string;
  total: string;
  amount: string;
  completedAt: string | null;
  codRemittedAt: string | null;
}

export interface CodSettlementDetail extends CodSettlementSummary {
  orders: CodSettlementOrderItem[];
}

export interface CodSettlementFilters {
  page: number;
  pageSize: number;
  status?: CodSettlementStatus;
  from?: string;
  to?: string;
  scope?: "all" | "mine";
}
