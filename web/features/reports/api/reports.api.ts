import type { DashboardSummary } from "@/features/dashboard/types/dashboard";
import type { InventoryBalance, InventoryListResponse } from "@/features/inventory/types/inventory";
import type { MaintenanceRecord } from "@/features/maintenance/maintenance-record-card";
import type { MaintenanceSummary } from "@/features/maintenance/maintenance-summary-bar";
import type { AuthenticatedRequest } from "@/features/warehouses";
import type { PaginatedResponse } from "@/shared/api/contracts";
import type { ReportFilters } from "../report-question.logic";
import type { StockReport, StockTimeseries } from "../types/reports";

type ReportParams = { farmId: string; dateFrom: string; dateTo: string; warehouseId?: string };
const params = (query: ReportParams) => ({ ...query, warehouseId: query.warehouseId || undefined });

export type InventoryForecastRow = {
  itemId: string;
  code: string;
  name: string;
  unit: string;
  trackingMode?: "QUANTITY" | "LOT" | "ASSET";
  quantityOnHand: number;
  averageDailyOutflow: number;
  estimatedDaysRemaining: number;
};

export type MaintenanceListResponse = PaginatedResponse<MaintenanceRecord> & {
  summary: MaintenanceSummary;
};

export function getStockTimeseries(request: AuthenticatedRequest, query: ReportParams) {
  return request<{ data: StockTimeseries }>("/dashboard/timeseries", { params: params(query) });
}

export function getStockReport(request: AuthenticatedRequest, query: ReportParams) {
  return request<{ data: StockReport }>("/dashboard/stock-report", { params: params(query) });
}

export function getDashboardSummary(request: AuthenticatedRequest, farmId: string) {
  return request<{ data: DashboardSummary }>("/dashboard/summary", { params: { farmId } });
}

export function getInventoryForecast(
  request: AuthenticatedRequest,
  farmId: string,
  warehouseId: string,
  pageSize = 10,
) {
  return request<PaginatedResponse<InventoryForecastRow>>("/inventory/forecast", {
    params: { farmId, warehouseId, page: 1, pageSize },
  });
}

export async function getLotBalances(
  request: AuthenticatedRequest,
  farmId: string,
  warehouseId?: string,
): Promise<InventoryBalance[]> {
  const balances: InventoryBalance[] = [];
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && page <= 5) {
    const response = await request<InventoryListResponse>("/inventory", {
      params: {
        farmId,
        trackingMode: "LOT",
        warehouseId: warehouseId || undefined,
        page,
        pageSize: 100,
      },
    });
    balances.push(...response.data);
    totalPages = response.page.totalPages;
    page += 1;
  }
  return balances;
}

export async function getOpenMaintenanceRecords(
  request: AuthenticatedRequest,
  farmId: string,
): Promise<{ summary: MaintenanceSummary; records: MaintenanceRecord[] }> {
  const fetchStatus = (status: "IN_PROGRESS" | "RECEIVED" | "SCHEDULED") =>
    request<MaintenanceListResponse>("/maintenance-records", {
      params: { farmId, status, page: 1, pageSize: 10 },
    });
  const [inProgressRes, receivedRes, scheduledRes] = await Promise.all([
    fetchStatus("IN_PROGRESS"),
    fetchStatus("RECEIVED"),
    fetchStatus("SCHEDULED"),
  ]);
  return {
    summary: inProgressRes.summary,
    records: [...inProgressRes.data, ...receivedRes.data, ...scheduledRes.data],
  };
}

export function askReportFilters(
  request: AuthenticatedRequest,
  farmId: string,
  question: string,
  previousFilters?: ReportFilters | null,
) {
  return request<{ data: ReportFilters }>("/assistant/report-filters", {
    method: "POST",
    params: { farmId },
    data: { question, ...(previousFilters ? { previousFilters } : {}) },
  });
}
