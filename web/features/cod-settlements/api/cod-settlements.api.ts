import type { AuthenticatedRequest } from "@/features/warehouses/api/warehouses.api";
import type { PaginatedResponse } from "@/shared/api/contracts";
import type {
  CodSettlementDetail,
  CodSettlementFilters,
  CodSettlementSummary,
  EligibleCodOrdersResponse,
} from "../types/cod-settlement";

export function getEligibleCodOrders(
  request: AuthenticatedRequest,
  farmId: string,
) {
  return request<{ data: EligibleCodOrdersResponse }>(
    "/cod-settlements/eligible-orders",
    { params: { farmId } },
  );
}

export function getCodSettlements(
  request: AuthenticatedRequest,
  farmId: string,
  filters: CodSettlementFilters,
) {
  return request<PaginatedResponse<CodSettlementSummary>>("/cod-settlements", {
    params: { farmId, ...filters },
  });
}

export function getCodSettlement(
  request: AuthenticatedRequest,
  farmId: string,
  id: string,
) {
  return request<{ data: CodSettlementDetail }>(
    `/cod-settlements/${encodeURIComponent(id)}`,
    { params: { farmId } },
  );
}

export function createCodSettlement(
  request: AuthenticatedRequest,
  farmId: string,
  payload: { orderIds: string[]; settlementDate?: string; note?: string },
) {
  return request<{ data: CodSettlementDetail }>("/cod-settlements", {
    method: "POST",
    params: { farmId },
    data: payload,
  });
}

export function confirmCodSettlement(
  request: AuthenticatedRequest,
  farmId: string,
  id: string,
) {
  return request<{ data: CodSettlementDetail }>(
    `/cod-settlements/${encodeURIComponent(id)}/confirm`,
    { method: "POST", params: { farmId } },
  );
}

export function rejectCodSettlement(
  request: AuthenticatedRequest,
  farmId: string,
  id: string,
  reason: string,
) {
  return request<{ data: CodSettlementDetail }>(
    `/cod-settlements/${encodeURIComponent(id)}/reject`,
    { method: "POST", params: { farmId }, data: { reason } },
  );
}

export function cancelCodSettlement(
  request: AuthenticatedRequest,
  farmId: string,
  id: string,
) {
  return request<{ data: CodSettlementDetail }>(
    `/cod-settlements/${encodeURIComponent(id)}/cancel`,
    { method: "POST", params: { farmId } },
  );
}
