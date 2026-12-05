"use client";

import {
  AlertTriangle,
  Archive,
  Boxes,
  CircleDollarSign,
  Clock,
  ExternalLink,
  History,
  Minus,
  Package,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Truck,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import type { Order, StoreOrderStats } from "@/features/commerce/orders/types/order";
import type { DashboardSummary } from "@/features/dashboard/types/dashboard";
import { MAINTENANCE_STATUSES, MAINTENANCE_TYPES } from "@/features/maintenance/maintenance.logic";
import type { MaintenanceRecord } from "@/features/maintenance/maintenance-record-card";
import type { MaintenanceSummary } from "@/features/maintenance/maintenance-summary-bar";
import { receiptPresetHref } from "@/features/receipts/components/receipt-draft.logic";
import { getStoreOrders, getStoreOrderStats } from "@/features/store-orders/store-orders.api";
import type { Warehouse } from "@/features/warehouses";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import {
  askReportFilters,
  getDashboardSummary,
  getInventoryForecast,
  getLotBalances,
  getOpenMaintenanceRecords,
  getStockReport,
  getStockTimeseries,
  type InventoryForecastRow,
} from "../api/reports.api";
import {
  aggregateItemRows,
  answerLines,
  contextSummaryLabel,
  filterExpiringLots,
  followUpSuggestions,
  formatDeltaPercent,
  matchByName,
  metricDelta,
  missingFilters,
  parseRecentQuestions,
  pickedWithoutAsking,
  previousPeriod,
  pushRecentQuestion,
  questionErrorMessage,
  sortOpenMaintenance,
  suggestedQuestions,
  summarizePendingCod,
  topMovers,
  type AssistantCapabilities,
  type ExpiringLotItem,
  type MetricDelta,
  type RankBy,
  type ReportFilters,
  type ReportLink,
  type TopDirection,
  type TopMoverEntry,
  type WarehouseStockBreakdown,
} from "../report-question.logic";
import {
  formatDay,
  formatVnd,
  maintenanceScopeNote,
  reportErrorMessage,
  reportTotals,
  vietnamToday,
} from "../reports.logic";
import { formatQuantity } from "../stock-report.logic";
import type { StockReportRow, StockTimeseries } from "../types/reports";

type Period = { dateFrom: string; dateTo: string };

type ActiveContext = {
  filters: ReportFilters;
  confirmedText: string;
};

type StockComparison = {
  period: Period;
  summary: StockReportRow | null;
};

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "message"; text: string; error?: boolean }
  | {
      kind: "pickWarehouse";
      filters: ReportFilters;
      question: string;
      trustedText: string;
      note: string;
      allowAll: boolean;
      options: Warehouse[];
    }
  | {
      kind: "pickItem";
      filters: ReportFilters;
      trustedText: string;
      period: Period;
      warehouse?: Warehouse;
      note: string;
      groups: StockReportRow[][];
      prevRows: StockReportRow[] | null;
      prevPeriod: Period | null;
    }
  | {
      kind: "stockAnswer";
      period: Period;
      warehouseId?: string;
      summary: StockReportRow;
      warehouses: WarehouseStockBreakdown[];
      previous?: StockComparison;
    }
  | {
      kind: "costAnswer";
      period: Period;
      warehouse?: Warehouse;
      data: StockTimeseries;
      previous?: { period: Period; data: StockTimeseries };
    }
  | {
      kind: "topMoversAnswer";
      period: Period;
      warehouse?: Warehouse;
      direction: TopDirection;
      rankBy: RankBy;
      items: TopMoverEntry[];
    }
  | {
      kind: "alertsAnswer";
      summary: DashboardSummary;
    }
  | {
      kind: "forecastAnswer";
      warehouse: Warehouse;
      rows: InventoryForecastRow[];
    }
  | {
      kind: "lotExpiryAnswer";
      warehouse?: Warehouse;
      expiredCount: number;
      expiringCount: number;
      totalMatching: number;
      items: ExpiringLotItem[];
    }
  | {
      kind: "maintenanceAnswer";
      summary: MaintenanceSummary;
      records: MaintenanceRecord[];
    }
  | {
      kind: "salesAnswer";
      period: Period;
      limit: number;
      stats: StoreOrderStats;
      previous?: { period: Period; stats: StoreOrderStats };
    }
  | {
      kind: "codPendingAnswer";
      totalCount: number;
      loadedCount: number;
      totalAmount: number;
      truncated: boolean;
      orders: Order[];
    };

const ALL_WAREHOUSES_CHOICE = "__ALL__";
const byWarehouse = (warehouse: Warehouse) => warehouse;
const byItem = (row: StockReportRow) => ({ code: row.itemCode, name: row.itemName });

const DIRECTION_LABELS: Record<TopDirection, string> = {
  INBOUND: "nhập kho",
  OUTBOUND: "xuất kho",
  CLOSING: "tồn cuối kỳ",
};

const historyListeners = new Set<() => void>();
const EMPTY_HISTORY: string[] = [];
let cachedHistoryKey = "";
let cachedHistoryRaw: string | null = null;
let cachedHistoryList: string[] = EMPTY_HISTORY;

function subscribeHistory(listener: () => void) {
  historyListeners.add(listener);
  return () => {
    historyListeners.delete(listener);
  };
}

function readHistorySnapshot(storageKey: string): string[] {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (storageKey === cachedHistoryKey && raw === cachedHistoryRaw) return cachedHistoryList;
    cachedHistoryKey = storageKey;
    cachedHistoryRaw = raw;
    cachedHistoryList = parseRecentQuestions(raw);
    return cachedHistoryList;
  } catch {
    return EMPTY_HISTORY;
  }
}

function writeHistory(storageKey: string, next: string[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(next);
    window.sessionStorage.setItem(storageKey, raw);
    cachedHistoryKey = storageKey;
    cachedHistoryRaw = raw;
    cachedHistoryList = next;
    for (const listener of historyListeners) listener();
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * "Hỏi dữ liệu": Gemini only parses Vietnamese questions (and optional prior filter JSON) into
 * structured filters; all figures come directly from the farm's role-scoped reporting APIs.
 */
export function ReportQuestion({
  farmId,
  warehouses,
  canManageWarehouse,
  canManageStore,
  isStoreFarm,
  mode = "reports",
  onOpenReport,
}: {
  farmId: string;
  /** The caller's warehouses as in the report filter; null while loading. */
  warehouses: Warehouse[] | null;
  canManageWarehouse: boolean;
  canManageStore: boolean;
  isStoreFarm: boolean;
  mode?: "reports" | "store";
  onOpenReport?: (link: ReportLink) => void;
}) {
  const request = useAuthenticatedRequest();
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [activeContext, setActiveContext] = useState<ActiveContext | null>(null);
  const latest = useRef(0);
  const capabilities: AssistantCapabilities = { canManageWarehouse, canManageStore, isStoreFarm };
  const prompts = suggestedQuestions(mode, capabilities);
  const waitingWarehouses = canManageWarehouse && warehouses === null;
  const storageKey = `nuoi-ong:ai-history:${farmId}:${mode}`;
  const recentQuestions = useSyncExternalStore(
    subscribeHistory,
    () => readHistorySnapshot(storageKey),
    () => EMPTY_HISTORY,
  );
  const followUps = activeContext ? followUpSuggestions(activeContext.filters, capabilities) : [];
  const showStarterHints = phase.kind === "idle" || phase.kind === "message";

  function rememberSuccess(filters: ReportFilters, extraWords: string) {
    const confirmedText = [extraWords, filters.warehouse, filters.item].filter(Boolean).join(" ").trim();
    setActiveContext({ filters, confirmedText });
  }

  async function loadStockMovement(
    run: number,
    filters: ReportFilters,
    period: Period,
    item: string,
    trustedText: string,
    warehouse: Warehouse | null,
  ) {
    setPhase({ kind: "loading" });
    const prevRange = filters.comparePrevious ? previousPeriod(period.dateFrom, period.dateTo) : null;
    try {
      const [currentRes, prevRes] = await Promise.all([
        getStockReport(request, { farmId, ...period, warehouseId: warehouse?.id }),
        prevRange
          ? getStockReport(request, { farmId, ...prevRange, warehouseId: warehouse?.id }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (run !== latest.current) return;
      const byItemId = new Map<string, StockReportRow[]>();
      for (const row of currentRes.data.rows) {
        const list = byItemId.get(row.itemId);
        if (list) list.push(row);
        else byItemId.set(row.itemId, [row]);
      }
      const uniqueRows = [...byItemId.values()].map((list) => list[0]);
      const match = matchByName(uniqueRows, item, byItem);
      const picked = pickedWithoutAsking(match, item, trustedText);
      const scopeLabel = warehouse ? warehouse.name : "toàn trang trại";
      const prevRows = prevRes?.data.rows ?? null;

      const buildPrevious = (itemId: string): StockComparison | undefined => {
        if (!prevRange || !prevRows) return undefined;
        const rows = prevRows.filter((r) => r.itemId === itemId);
        return { period: prevRange, summary: rows.length ? aggregateItemRows(rows).summary : null };
      };

      if (picked) {
        const agg = aggregateItemRows(byItemId.get(picked.itemId)!);
        rememberSuccess(
          {
            ...filters,
            warehouse: warehouse ? warehouse.name : null,
            allWarehouses: !warehouse,
            item: picked.itemName,
          },
          `${trustedText} ${warehouse?.name ?? ""} ${picked.itemName}`,
        );
        setPhase({
          kind: "stockAnswer",
          period,
          warehouseId: warehouse?.id,
          summary: agg.summary,
          warehouses: agg.warehouses,
          previous: buildPrevious(picked.itemId),
        });
      } else if (match.matches.length) {
        setPhase({
          kind: "pickItem",
          filters,
          trustedText: `${trustedText} ${warehouse?.name ?? ""}`.trim(),
          period,
          warehouse: warehouse ?? undefined,
          groups: match.matches.map((m) => byItemId.get(m.itemId)!),
          prevRows,
          prevPeriod: prevRange,
          note: match.exact
            ? `Có ${match.matches.length} mặt hàng trùng tên “${item}” tại ${scopeLabel}. Chọn mặt hàng:`
            : `Không có mặt hàng trùng đúng tên “${item}” tại ${scopeLabel}. Các mặt hàng gần giống:`,
        });
      } else {
        setPhase({
          kind: "message",
          text: `Không tìm thấy dòng báo cáo phù hợp với “${item}” tại ${scopeLabel}, ${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}. Báo cáo bỏ qua mặt hàng không có tồn và không phát sinh trong kỳ.`,
        });
      }
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadCostSummary(
    run: number,
    filters: ReportFilters,
    period: Period,
    trustedText: string,
    warehouse: Warehouse | null,
  ) {
    setPhase({ kind: "loading" });
    const prevRange = filters.comparePrevious ? previousPeriod(period.dateFrom, period.dateTo) : null;
    try {
      const [currentRes, prevRes] = await Promise.all([
        getStockTimeseries(request, { farmId, ...period, warehouseId: warehouse?.id }),
        prevRange
          ? getStockTimeseries(request, { farmId, ...prevRange, warehouseId: warehouse?.id }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (run !== latest.current) return;
      rememberSuccess(
        { ...filters, warehouse: warehouse ? warehouse.name : null, allWarehouses: !warehouse },
        `${trustedText} ${warehouse?.name ?? ""}`,
      );
      setPhase({
        kind: "costAnswer",
        period,
        warehouse: warehouse ?? undefined,
        data: currentRes.data,
        previous: prevRange && prevRes ? { period: prevRange, data: prevRes.data } : undefined,
      });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadTopMovers(
    run: number,
    filters: ReportFilters,
    period: Period,
    trustedText: string,
    warehouse: Warehouse | null,
  ) {
    setPhase({ kind: "loading" });
    try {
      const { data } = await getStockReport(request, { farmId, ...period, warehouseId: warehouse?.id });
      if (run !== latest.current) return;
      const ranked = topMovers(data.rows, {
        direction: filters.direction,
        rankBy: filters.rankBy,
        limit: filters.limit,
      });
      rememberSuccess(
        { ...filters, warehouse: warehouse ? warehouse.name : null, allWarehouses: !warehouse },
        `${trustedText} ${warehouse?.name ?? ""}`,
      );
      if (!ranked.items.length) {
        const scopeLabel = warehouse ? warehouse.name : "toàn trang trại";
        setPhase({
          kind: "message",
          text: `Không có mặt hàng nào phát sinh ${DIRECTION_LABELS[ranked.direction]} tại ${scopeLabel} trong kỳ ${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}.`,
        });
        return;
      }
      setPhase({
        kind: "topMoversAnswer",
        period,
        warehouse: warehouse ?? undefined,
        direction: ranked.direction,
        rankBy: ranked.rankBy,
        items: ranked.items,
      });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadAlerts(run: number, filters: ReportFilters, trustedText: string) {
    setPhase({ kind: "loading" });
    try {
      const { data } = await getDashboardSummary(request, farmId);
      if (run !== latest.current) return;
      rememberSuccess(filters, trustedText);
      setPhase({ kind: "alertsAnswer", summary: data });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadForecast(run: number, filters: ReportFilters, trustedText: string, warehouse: Warehouse, limit: number) {
    setPhase({ kind: "loading" });
    try {
      const { data } = await getInventoryForecast(request, farmId, warehouse.id, limit);
      if (run !== latest.current) return;
      rememberSuccess({ ...filters, warehouse: warehouse.name, allWarehouses: false }, `${trustedText} ${warehouse.name}`);
      if (!data.length) {
        setPhase({
          kind: "message",
          text: `${warehouse.name} hiện chưa có vật tư nào có dữ liệu xuất kho 30 ngày gần nhất để dự báo.`,
        });
        return;
      }
      setPhase({ kind: "forecastAnswer", warehouse, rows: data });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadLotExpiry(run: number, filters: ReportFilters, trustedText: string, warehouse: Warehouse | null) {
    setPhase({ kind: "loading" });
    try {
      const balances = await getLotBalances(request, farmId, warehouse?.id);
      if (run !== latest.current) return;
      const result = filterExpiringLots(balances, vietnamToday(), filters.limit ?? 10);
      rememberSuccess(
        { ...filters, warehouse: warehouse ? warehouse.name : null, allWarehouses: !warehouse },
        `${trustedText} ${warehouse?.name ?? ""}`,
      );
      if (!result.totalMatching) {
        setPhase({
          kind: "message",
          text: `Không có lô hàng còn tồn nào sắp hết hạn (trong 30 ngày) hoặc đã hết hạn tại ${warehouse ? warehouse.name : "toàn trang trại"}.`,
        });
        return;
      }
      setPhase({
        kind: "lotExpiryAnswer",
        warehouse: warehouse ?? undefined,
        ...result,
      });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadMaintenanceList(run: number, filters: ReportFilters, trustedText: string) {
    setPhase({ kind: "loading" });
    try {
      const { summary, records } = await getOpenMaintenanceRecords(request, farmId);
      if (run !== latest.current) return;
      const sorted = sortOpenMaintenance(records, filters.limit ?? 10);
      rememberSuccess(filters, trustedText);
      if (!sorted.length) {
        setPhase({ kind: "message", text: "Hiện không có tài sản nào đang bảo trì, chờ nghiệm thu hoặc đã lên lịch." });
        return;
      }
      setPhase({ kind: "maintenanceAnswer", summary, records: sorted });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: reportErrorMessage(error), error: true });
    }
  }

  async function loadSalesSummary(run: number, filters: ReportFilters, trustedText: string, period: Period, limit: number) {
    setPhase({ kind: "loading" });
    const prevRange = filters.comparePrevious ? previousPeriod(period.dateFrom, period.dateTo) : null;
    try {
      const [currentRes, prevRes] = await Promise.all([
        getStoreOrderStats(request, farmId, period.dateFrom, period.dateTo),
        prevRange ? getStoreOrderStats(request, farmId, prevRange.dateFrom, prevRange.dateTo).catch(() => null) : Promise.resolve(null),
      ]);
      if (run !== latest.current) return;
      rememberSuccess(filters, trustedText);
      setPhase({
        kind: "salesAnswer",
        period,
        limit,
        stats: currentRes.data,
        previous: prevRange && prevRes ? { period: prevRange, stats: prevRes.data } : undefined,
      });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: orderErrorMessage(error), error: true });
    }
  }

  async function loadCodPending(run: number, filters: ReportFilters, trustedText: string, limit: number) {
    setPhase({ kind: "loading" });
    try {
      const res = await getStoreOrders(request, farmId, { page: 1, pageSize: 50, codPending: true });
      if (run !== latest.current) return;
      const summary = summarizePendingCod(res.data, res.page.totalItems);
      rememberSuccess(filters, trustedText);
      if (summary.count === 0) {
        setPhase({ kind: "message", text: "Hiện không có đơn COD nào shipper chưa nộp tiền." });
        return;
      }
      setPhase({
        kind: "codPendingAnswer",
        totalCount: summary.count,
        loadedCount: summary.loadedCount,
        totalAmount: summary.totalAmount,
        truncated: summary.truncated,
        orders: res.data.slice(0, limit),
      });
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: orderErrorMessage(error), error: true });
    }
  }

  function runWithWarehouse(run: number, filters: ReportFilters, trustedText: string, warehouse: Warehouse | null) {
    const period = filters.dateFrom && filters.dateTo ? { dateFrom: filters.dateFrom, dateTo: filters.dateTo } : null;
    if (filters.metric === "STOCK_MOVEMENT" && period && filters.item) {
      return loadStockMovement(run, filters, period, filters.item, trustedText, warehouse);
    }
    if (filters.metric === "COST_SUMMARY" && period) {
      return loadCostSummary(run, filters, period, trustedText, warehouse);
    }
    if (filters.metric === "TOP_MOVERS" && period) {
      return loadTopMovers(run, filters, period, trustedText, warehouse);
    }
    if (filters.metric === "STOCK_FORECAST" && warehouse) {
      return loadForecast(run, filters, trustedText, warehouse, filters.limit ?? 5);
    }
    if (filters.metric === "LOT_EXPIRY_LIST") {
      return loadLotExpiry(run, filters, trustedText, warehouse);
    }
    return Promise.resolve();
  }

  function resolveWarehouseStep(
    run: number,
    filters: ReportFilters,
    originalQuestion: string,
    trustedText: string,
    all: Warehouse[],
  ) {
    if (!all.length) {
      setPhase({ kind: "message", text: "Bạn chưa được phân công kho nào." });
      return;
    }

    if (filters.metric === "STOCK_FORECAST") {
      if (filters.warehouse) {
        const match = matchByName(all, filters.warehouse, byWarehouse);
        const picked = pickedWithoutAsking(match, filters.warehouse, trustedText);
        if (picked) return void runWithWarehouse(run, filters, trustedText, picked);
        const note = match.matches.length
          ? `Kho nào là “${filters.warehouse}”? Chọn kho để xem dự báo:`
          : `Không thấy kho “${filters.warehouse}” trong các kho bạn được xem. Chọn kho:`;
        setPhase({
          kind: "pickWarehouse",
          filters,
          question: originalQuestion,
          trustedText,
          note,
          allowAll: false,
          options: match.matches.length ? match.matches : all,
        });
        return;
      }
      if (all.length === 1) {
        return void runWithWarehouse(run, filters, trustedText, all[0]);
      }
      setPhase({
        kind: "pickWarehouse",
        filters,
        question: originalQuestion,
        trustedText,
        note: "Dự báo hết hàng tính theo từng kho. Chọn kho muốn xem:",
        allowAll: false,
        options: all,
      });
      return;
    }

    if (filters.allWarehouses) {
      return void runWithWarehouse(run, filters, trustedText, null);
    }

    if (filters.warehouse) {
      const match = matchByName(all, filters.warehouse, byWarehouse);
      const picked = pickedWithoutAsking(match, filters.warehouse, trustedText);
      if (picked) return void runWithWarehouse(run, filters, trustedText, picked);
      const note = match.matches.length
        ? `Kho nào là “${filters.warehouse}”? Chọn kho:`
        : `Không thấy kho “${filters.warehouse}” trong các kho bạn được xem. Chọn kho:`;
      setPhase({
        kind: "pickWarehouse",
        filters,
        question: originalQuestion,
        trustedText,
        note,
        allowAll: all.length > 1,
        options: match.matches.length ? match.matches : all,
      });
      return;
    }

    if (filters.metric === "COST_SUMMARY" || filters.metric === "TOP_MOVERS" || filters.metric === "LOT_EXPIRY_LIST") {
      return void runWithWarehouse(run, filters, trustedText, null);
    }

    if (all.length === 1) {
      return void runWithWarehouse(run, filters, trustedText, all[0]);
    }
    setPhase({
      kind: "pickWarehouse",
      filters,
      question: originalQuestion,
      trustedText,
      note: "Câu hỏi chưa nói kho nào. Chọn kho hoặc xem toàn trang trại:",
      allowAll: true,
      options: all,
    });
  }

  async function submitQuestion(rawText: string) {
    const text = rawText.trim();
    if (!text || waitingWarehouses) return;
    const run = ++latest.current;
    setPhase({ kind: "loading" });
    try {
      const { data } = await askReportFilters(request, farmId, text, activeContext?.filters ?? null);
      if (run !== latest.current) return;
      const missing = missingFilters(data, capabilities);
      if (missing) {
        setPhase({ kind: "message", text: missing });
        return;
      }
      writeHistory(storageKey, pushRecentQuestion(recentQuestions, text, 5));
      const trustedText = `${activeContext?.confirmedText ?? ""} ${text}`.trim();
      if (data.metric === "FARM_ALERTS") {
        await loadAlerts(run, data, trustedText);
        return;
      }
      if (data.metric === "MAINTENANCE_LIST") {
        await loadMaintenanceList(run, data, trustedText);
        return;
      }
      if (data.metric === "SALES_SUMMARY") {
        await loadSalesSummary(run, data, trustedText, { dateFrom: data.dateFrom!, dateTo: data.dateTo! }, data.limit ?? 5);
        return;
      }
      if (data.metric === "COD_PENDING_LIST") {
        await loadCodPending(run, data, trustedText, data.limit ?? 10);
        return;
      }
      resolveWarehouseStep(run, data, text, trustedText, warehouses ?? []);
    } catch (error) {
      if (run === latest.current) setPhase({ kind: "message", text: questionErrorMessage(error), error: true });
    }
  }

  function triggerAsk(text: string) {
    setQuestion(text);
    void submitQuestion(text);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submitQuestion(question);
  }

  function resetContext() {
    latest.current += 1;
    setActiveContext(null);
    setQuestion("");
    setPhase({ kind: "idle" });
  }

  const placeholder =
    mode === "store"
      ? "VD: Doanh thu tháng này so với tháng trước thế nào?"
      : "VD: Những lô nào sắp hết hạn, hoặc chi phí tháng này so với tháng trước?";

  return (
    <section aria-labelledby="report-question-title" className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800" aria-hidden="true">
            <Sparkles className="size-4.5" />
          </span>
          <div>
            <h2 id="report-question-title" className="text-base font-semibold tracking-tight text-foreground">
              Hỏi dữ liệu
            </h2>
            <p className="text-xs text-muted-foreground">
              Đặt câu hỏi tự nhiên bằng tiếng Việt để tra cứu nhanh số liệu và cảnh báo
            </p>
          </div>
        </div>
        <Badge variant="secondary" className="gap-1.5 border border-amber-200/80 bg-amber-50/90 text-amber-900">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          AI chỉ lọc · Số liệu thật từ hệ thống
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="report-question" className="sr-only">
          Câu hỏi về dữ liệu trang trại và cửa hàng
        </label>
        <Input
          id="report-question"
          value={question}
          maxLength={300}
          placeholder={placeholder}
          onChange={(event) => setQuestion(event.target.value)}
          className="h-11 flex-1"
        />
        <Button type="submit" className="h-11 px-5" isLoading={phase.kind === "loading"} disabled={!question.trim() || waitingWarehouses}>
          Hỏi
        </Button>
      </form>

      {activeContext && !showStarterHints && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3.5 py-2 text-xs">
          <span className="text-muted-foreground">
            Ngữ cảnh đang nối tiếp:{" "}
            <strong className="font-semibold text-foreground">{contextSummaryLabel(activeContext.filters)}</strong>
          </span>
          <button
            type="button"
            onClick={resetContext}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Hỏi mới
          </button>
        </div>
      )}

      {showStarterHints && (prompts.length > 0 || recentQuestions.length > 0) && (
        <div className="space-y-2 pt-0.5">
          {prompts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Câu hỏi gợi ý">
              <span className="text-xs font-medium text-muted-foreground">Gợi ý:</span>
              {prompts.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={waitingWarehouses}
                  onClick={() => triggerAsk(sample)}
                  className="rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-foreground transition-colors hover:border-amber-300 hover:bg-accent disabled:opacity-50"
                >
                  {sample}
                </button>
              ))}
            </div>
          )}

          {recentQuestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Câu hỏi gần đây">
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <History className="size-3" aria-hidden="true" />
                Gần đây:
              </span>
              {recentQuestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={waitingWarehouses}
                  onClick={() => triggerAsk(item)}
                  className="max-w-72 truncate rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-solid hover:text-foreground disabled:opacity-50"
                >
                  {item}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div aria-live="polite">
        {phase.kind === "loading" && <AnswerSkeleton />}

        {phase.kind === "message" && (
          <div
            role={phase.error ? "alert" : undefined}
            className={cn(
              "rounded-xl border px-4 py-3 text-sm",
              phase.error ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-border bg-muted/40 text-foreground",
            )}
          >
            {phase.text}
          </div>
        )}

        {phase.kind === "pickWarehouse" && (
          <Choices
            note={phase.note}
            options={[
              ...(phase.allowAll ? [{ key: ALL_WAREHOUSES_CHOICE, label: "Tất cả kho" }] : []),
              ...phase.options.map((warehouse) => ({ key: warehouse.id, label: warehouse.name })),
            ]}
            onPick={(id) => {
              const selected =
                id === ALL_WAREHOUSES_CHOICE ? null : phase.options.find((option) => option.id === id) ?? null;
              void runWithWarehouse(++latest.current, phase.filters, phase.trustedText, selected);
            }}
          />
        )}

        {phase.kind === "pickItem" && (
          <Choices
            note={phase.note}
            options={phase.groups.map((rows) => ({
              key: rows[0].itemId,
              label: `${rows[0].itemName} (${rows[0].itemCode})`,
            }))}
            onPick={(id) => {
              const group = phase.groups.find((rows) => rows[0].itemId === id)!;
              const agg = aggregateItemRows(group);
              rememberSuccess(
                {
                  ...phase.filters,
                  warehouse: phase.warehouse ? phase.warehouse.name : null,
                  allWarehouses: !phase.warehouse,
                  item: agg.summary.itemName,
                },
                `${phase.trustedText} ${agg.summary.itemName}`,
              );
              let previous: StockComparison | undefined;
              if (phase.prevPeriod && phase.prevRows) {
                const prevItemRows = phase.prevRows.filter((r) => r.itemId === agg.summary.itemId);
                previous = {
                  period: phase.prevPeriod,
                  summary: prevItemRows.length ? aggregateItemRows(prevItemRows).summary : null,
                };
              }
              setPhase({
                kind: "stockAnswer",
                period: phase.period,
                warehouseId: phase.warehouse?.id,
                summary: agg.summary,
                warehouses: agg.warehouses,
                previous,
              });
            }}
          />
        )}

        {phase.kind === "stockAnswer" && (
          <StockAnswerCard
            farmId={farmId}
            period={phase.period}
            warehouseId={phase.warehouseId}
            summary={phase.summary}
            warehouses={phase.warehouses}
            previous={phase.previous}
            followUps={followUps}
            onFollowUp={triggerAsk}
            onOpenReport={onOpenReport}
          />
        )}

        {phase.kind === "costAnswer" && (
          <CostAnswerCard
            farmId={farmId}
            period={phase.period}
            warehouse={phase.warehouse}
            data={phase.data}
            previous={phase.previous}
            followUps={followUps}
            onFollowUp={triggerAsk}
            onOpenReport={onOpenReport}
          />
        )}

        {phase.kind === "topMoversAnswer" && (
          <TopMoversCard
            farmId={farmId}
            period={phase.period}
            warehouse={phase.warehouse}
            direction={phase.direction}
            rankBy={phase.rankBy}
            items={phase.items}
            followUps={followUps}
            onFollowUp={triggerAsk}
            onOpenReport={onOpenReport}
          />
        )}

        {phase.kind === "alertsAnswer" && (
          <AlertsAnswerCard summary={phase.summary} followUps={followUps} onFollowUp={triggerAsk} />
        )}

        {phase.kind === "forecastAnswer" && (
          <ForecastAnswerCard warehouse={phase.warehouse} rows={phase.rows} followUps={followUps} onFollowUp={triggerAsk} />
        )}

        {phase.kind === "lotExpiryAnswer" && (
          <LotExpiryCard
            warehouse={phase.warehouse}
            expiredCount={phase.expiredCount}
            expiringCount={phase.expiringCount}
            totalMatching={phase.totalMatching}
            items={phase.items}
            followUps={followUps}
            onFollowUp={triggerAsk}
          />
        )}

        {phase.kind === "maintenanceAnswer" && (
          <MaintenanceAnswerCard
            summary={phase.summary}
            records={phase.records}
            followUps={followUps}
            onFollowUp={triggerAsk}
          />
        )}

        {phase.kind === "salesAnswer" && (
          <SalesAnswerCard
            period={phase.period}
            limit={phase.limit}
            stats={phase.stats}
            previous={phase.previous}
            showLink={mode === "reports"}
            followUps={followUps}
            onFollowUp={triggerAsk}
          />
        )}

        {phase.kind === "codPendingAnswer" && (
          <CodPendingCard
            totalCount={phase.totalCount}
            totalAmount={phase.totalAmount}
            truncated={phase.truncated}
            orders={phase.orders}
            followUps={followUps}
            onFollowUp={triggerAsk}
          />
        )}
      </div>
    </section>
  );
}

function AnswerSkeleton() {
  return (
    <div className="space-y-4 rounded-2xl border border-amber-200/80 bg-[#fffaf2] p-4 sm:p-5">
      <div className="space-y-2">
        <Skeleton className="h-5 w-40 rounded-full" />
        <Skeleton className="h-5 w-3/4 rounded-md" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-2.5 rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-3.5 w-24 rounded" />
            <Skeleton className="h-7 w-32 rounded" />
            <Skeleton className="h-3.5 w-28 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

function AnswerShell({
  category,
  badges,
  headline,
  action,
  followUps,
  onFollowUp,
  source,
  children,
}: {
  category: string;
  badges?: string[];
  headline: string;
  action?: ReactNode;
  followUps: string[];
  onFollowUp: (question: string) => void;
  source: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-amber-200/80 bg-[#fffaf2] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="default" className="bg-amber-900/10 text-amber-900 border-amber-300/60">
              {category}
            </Badge>
            {badges?.map((label) => (
              <span key={label} className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                {label}
              </span>
            ))}
          </div>
          <p className="text-sm font-medium leading-relaxed text-[#2d241e] sm:text-base">{headline}</p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {children}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/70 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {followUps.length > 0 && <span className="text-xs font-medium text-muted-foreground">Hỏi tiếp:</span>}
          {followUps.map((next) => (
            <button
              key={next}
              type="button"
              onClick={() => onFollowUp(next)}
              className="rounded-full border border-amber-300/80 bg-card px-2.5 py-1 text-xs font-medium text-amber-950 transition-colors hover:bg-amber-100/70"
            >
              {next}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">Nguồn: {source}</span>
      </div>
    </div>
  );
}

function DeltaPill({
  delta,
  previousLabel,
  inverse = false,
}: {
  delta: MetricDelta;
  previousLabel: string;
  inverse?: boolean;
}) {
  const label = formatDeltaPercent(delta);
  const favorable = delta.direction !== "flat" && (delta.direction === "up") !== inverse;
  const unfavorable = delta.direction !== "flat" && (delta.direction === "up") === inverse;
  const Icon = delta.direction === "up" ? TrendingUp : delta.direction === "down" ? TrendingDown : Minus;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      {label && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums",
            favorable && "bg-emerald-50 text-emerald-700",
            unfavorable && "bg-amber-100/80 text-amber-800",
            delta.direction === "flat" && "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-3" aria-hidden="true" />
          {label}
        </span>
      )}
      <span className="tabular-nums text-muted-foreground">Kỳ trước: {previousLabel}</span>
    </div>
  );
}

function KpiTile({
  label,
  value,
  subtext,
  icon,
  delta,
  previousLabel,
  inverse,
}: {
  label: string;
  value: string;
  subtext?: string;
  icon?: ReactNode;
  delta?: MetricDelta;
  previousLabel?: string;
  inverse?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-border bg-card p-3.5 shadow-2xs sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-100/70 text-amber-800 [&_svg]:size-4" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2">
        <p className="text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">{value}</p>
        {subtext && <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{subtext}</p>}
        {delta && previousLabel !== undefined && (
          <DeltaPill delta={delta} previousLabel={previousLabel} inverse={inverse} />
        )}
      </div>
    </div>
  );
}

function StockAnswerCard({
  farmId,
  period,
  warehouseId,
  summary,
  warehouses,
  previous,
  followUps,
  onFollowUp,
  onOpenReport,
}: {
  farmId: string;
  period: Period;
  warehouseId?: string;
  summary: StockReportRow;
  warehouses: WarehouseStockBreakdown[];
  previous?: StockComparison;
  followUps: string[];
  onFollowUp: (question: string) => void;
  onOpenReport?: (link: ReportLink) => void;
}) {
  const prevLines = previous ? new Map((previous.summary ? answerLines(previous.summary) : []).map((l) => [l.label, l])) : null;
  const openQty = formatQuantity(Number(summary.opening.quantity));
  const closeQty = formatQuantity(Number(summary.closing.quantity));
  const headline = `${summary.itemName} (${summary.itemCode}) tại ${summary.warehouseName}: tồn đầu ${openQty} ${summary.unit}, tồn cuối ${closeQty} ${summary.unit} (${formatVnd(Number(summary.closing.value))}).`;

  return (
    <AnswerShell
      category="Nhập – xuất – tồn"
      badges={[
        `${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}`,
        summary.warehouseName,
        ...(previous ? [`So với ${formatDay(previous.period.dateFrom)} – ${formatDay(previous.period.dateTo)}`] : []),
      ]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Báo cáo nhập – xuất – tồn"
      action={
        onOpenReport && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-card"
            onClick={() =>
              onOpenReport({
                tab: "stock",
                farmId,
                ...period,
                ...(warehouseId ? { warehouseId } : {}),
                itemId: summary.itemId,
              })
            }
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Mở báo cáo gốc
          </Button>
        )
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {answerLines(summary).map((line) => {
          const prevQty = prevLines?.get(line.label)?.quantity ?? 0;
          return (
            <KpiTile
              key={line.label}
              label={line.label}
              value={`${formatQuantity(line.quantity)} ${summary.unit}`}
              subtext={formatVnd(line.value)}
              delta={previous ? metricDelta(line.quantity, prevQty) : undefined}
              previousLabel={previous ? `${formatQuantity(prevQty)} ${summary.unit}` : undefined}
            />
          );
        })}
      </div>

      {warehouses.length > 1 && (
        <div className="rounded-xl border border-border bg-card p-3.5">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">Chi tiết tồn cuối theo từng kho</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {warehouses.map((w) => (
              <div key={w.warehouseId} className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs tabular-nums">
                <span className="font-medium text-foreground">{w.warehouseName}</span>
                <span className="text-muted-foreground">
                  <strong className="text-foreground">{formatQuantity(w.closingQty)} {summary.unit}</strong> · {formatVnd(w.closingValue)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary.unpriced && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Lưu ý: Có lượng hàng chưa có đơn giá nhập nên giá trị VND chỉ tính phần đã định giá.
        </p>
      )}
    </AnswerShell>
  );
}

function CostAnswerCard({
  farmId,
  period,
  warehouse,
  data,
  previous,
  followUps,
  onFollowUp,
  onOpenReport,
}: {
  farmId: string;
  period: Period;
  warehouse?: Warehouse;
  data: StockTimeseries;
  previous?: { period: Period; data: StockTimeseries };
  followUps: string[];
  onFollowUp: (question: string) => void;
  onOpenReport?: (link: ReportLink) => void;
}) {
  const totals = reportTotals(data.periods);
  const prevTotals = previous ? reportTotals(previous.data.periods) : null;
  const labor = data.periods.reduce((s, p) => s + Number(p.maintenanceLaborCost), 0);
  const material = data.periods.reduce((s, p) => s + Number(p.maintenanceMaterialCost), 0);
  const other = data.periods.reduce((s, p) => s + Number(p.maintenanceOtherCost), 0);
  const scopeLabel = warehouse ? warehouse.name : "Toàn trang trại";
  const costDelta = prevTotals ? formatDeltaPercent(metricDelta(totals.totalCost, prevTotals.totalCost)) : null;
  const headline = `Tổng chi phí kỳ ${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)} là ${formatVnd(totals.totalCost)} (mua hàng ${formatVnd(totals.purchaseCost)}, bảo trì ${formatVnd(totals.maintenanceCost)})${costDelta ? ` — ${costDelta} so với kỳ trước` : ""}.`;

  return (
    <AnswerShell
      category="Chi phí & nhập xuất"
      badges={[
        `${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}`,
        scopeLabel,
        ...(previous ? [`So với ${formatDay(previous.period.dateFrom)} – ${formatDay(previous.period.dateTo)}`] : []),
      ]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Thống kê chi phí & kho"
      action={
        onOpenReport && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-card"
            onClick={() =>
              onOpenReport({
                tab: "charts",
                farmId,
                ...period,
                ...(warehouse ? { warehouseId: warehouse.id } : {}),
              })
            }
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Mở biểu đồ chi phí
          </Button>
        )
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiTile
          label="Chi phí mua hàng"
          value={formatVnd(totals.purchaseCost)}
          subtext={`${totals.inboundDocuments} phiếu nhập`}
          icon={<ShoppingBag />}
          delta={prevTotals ? metricDelta(totals.purchaseCost, prevTotals.purchaseCost) : undefined}
          previousLabel={prevTotals ? formatVnd(prevTotals.purchaseCost) : undefined}
          inverse
        />
        <KpiTile
          label="Chi phí bảo trì"
          value={formatVnd(totals.maintenanceCost)}
          subtext={`Công ${formatVnd(labor)} · VT ${formatVnd(material)} · Khác ${formatVnd(other)}`}
          icon={<Wrench />}
          delta={prevTotals ? metricDelta(totals.maintenanceCost, prevTotals.maintenanceCost) : undefined}
          previousLabel={prevTotals ? formatVnd(prevTotals.maintenanceCost) : undefined}
          inverse
        />
        <KpiTile
          label="Tổng chi phí"
          value={formatVnd(totals.totalCost)}
          icon={<CircleDollarSign />}
          delta={prevTotals ? metricDelta(totals.totalCost, prevTotals.totalCost) : undefined}
          previousLabel={prevTotals ? formatVnd(prevTotals.totalCost) : undefined}
          inverse
        />
        <KpiTile
          label="Giá trị nhập kho"
          value={formatVnd(totals.inboundValue)}
          icon={<Archive />}
          delta={prevTotals ? metricDelta(totals.inboundValue, prevTotals.inboundValue) : undefined}
          previousLabel={prevTotals ? formatVnd(prevTotals.inboundValue) : undefined}
        />
        <KpiTile
          label="Giá trị xuất kho"
          value={formatVnd(totals.outboundValue)}
          subtext={`${totals.outboundDocuments} phiếu xuất`}
          icon={<Boxes />}
          delta={prevTotals ? metricDelta(totals.outboundValue, prevTotals.outboundValue) : undefined}
          previousLabel={prevTotals ? formatVnd(prevTotals.outboundValue) : undefined}
        />
      </div>

      <p className="text-xs text-muted-foreground">{maintenanceScopeNote(data.maintenanceScope, Boolean(warehouse))}</p>
    </AnswerShell>
  );
}

function TopMoversCard({
  farmId,
  period,
  warehouse,
  direction,
  rankBy,
  items,
  followUps,
  onFollowUp,
  onOpenReport,
}: {
  farmId: string;
  period: Period;
  warehouse?: Warehouse;
  direction: TopDirection;
  rankBy: RankBy;
  items: TopMoverEntry[];
  followUps: string[];
  onFollowUp: (question: string) => void;
  onOpenReport?: (link: ReportLink) => void;
}) {
  const leader = items[0];
  const maxMetric = Math.max(...items.map((item) => (rankBy === "QUANTITY" ? item.quantity : item.value)), 1);
  const headline = `Dẫn đầu ${DIRECTION_LABELS[direction]} là ${leader.itemName} (${formatQuantity(leader.quantity)} ${leader.unit} · ${formatVnd(leader.value)}).`;

  return (
    <AnswerShell
      category={`Top ${items.length} ${DIRECTION_LABELS[direction]}`}
      badges={[
        `${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}`,
        warehouse ? warehouse.name : "Toàn trang trại",
        rankBy === "QUANTITY" ? "Xếp theo số lượng" : "Xếp theo giá trị VND",
      ]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Báo cáo nhập – xuất – tồn"
      action={
        onOpenReport && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-card"
            onClick={() =>
              onOpenReport({
                tab: "stock",
                farmId,
                ...period,
                ...(warehouse ? { warehouseId: warehouse.id } : {}),
              })
            }
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Mở báo cáo gốc
          </Button>
        )
      }
    >
      <ol className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {items.map((item, index) => {
          const score = rankBy === "QUANTITY" ? item.quantity : item.value;
          const pct = Math.max(4, Math.round((score / maxMetric) * 100));
          return (
            <li key={item.itemId} className="space-y-1.5 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">
                    {index + 1}
                  </span>
                  <span className="truncate font-medium text-foreground">{item.itemName}</span>
                  <span className="text-xs text-muted-foreground">({item.itemCode})</span>
                  {item.unpriced && <Badge variant="warning">Thiếu giá</Badge>}
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-semibold text-foreground">
                    {formatQuantity(item.quantity)} {item.unit}
                  </span>
                  <span className="text-muted-foreground">{formatVnd(item.value)}</span>
                  {!warehouse && <span className="text-xs text-muted-foreground">· {item.warehouseName}</span>}
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-amber-500/80" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ol>
    </AnswerShell>
  );
}

function AlertsAnswerCard({
  summary,
  followUps,
  onFollowUp,
}: {
  summary: DashboardSummary;
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const items: { label: string; value: string; warn?: boolean; note?: string }[] = [];
  if (summary.stockValue !== null) {
    items.push({
      label: "Giá trị tồn hiện tại",
      value: formatVnd(Number(summary.stockValue)),
      note: summary.unpricedItems && summary.unpricedItems > 0 ? `${summary.unpricedItems} mặt hàng chưa có giá` : undefined,
    });
  }
  if (summary.belowMinimum !== null) {
    items.push({ label: "Dưới định mức", value: `${summary.belowMinimum} mục`, warn: summary.belowMinimum > 0 });
  }
  if (summary.expiringLots !== null) {
    items.push({ label: "Lô sắp hết hạn (30 ngày)", value: `${summary.expiringLots} lô`, warn: summary.expiringLots > 0 });
  }
  if (summary.expiredLots !== null) {
    items.push({ label: "Lô đã hết hạn", value: `${summary.expiredLots} lô`, warn: summary.expiredLots > 0 });
  }
  if (summary.assetsInMaintenance !== null) {
    items.push({ label: "Tài sản đang bảo trì", value: `${summary.assetsInMaintenance} tài sản` });
  }
  if (summary.pendingAdjustments !== null) {
    items.push({ label: "Điều chỉnh chờ duyệt", value: `${summary.pendingAdjustments} phiếu`, warn: summary.pendingAdjustments > 0 });
  }
  if (summary.ordersToday !== null) {
    items.push({ label: "Đơn hàng hôm nay", value: `${summary.ordersToday} đơn` });
  }
  if (summary.ordersPending !== null) {
    items.push({ label: "Đơn chờ xử lý", value: `${summary.ordersPending} đơn`, warn: summary.ordersPending > 0 });
  }

  const warnCount = items.filter((item) => item.warn).length;
  const headline =
    warnCount > 0
      ? `Hiện có ${warnCount} nhóm cảnh báo cần chú ý trong vận hành hôm nay.`
      : "Các chỉ số vận hành hôm nay đều ở trạng thái ổn định.";

  return (
    <AnswerShell
      category="Tổng quan cảnh báo"
      badges={["Hôm nay"]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Tổng quan trang trại"
      action={
        <div className="flex flex-wrap gap-1.5">
          {summary.stockValue !== null && (
            <Link href="/inventory" className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent">
              Tồn kho
            </Link>
          )}
          {summary.assetsInMaintenance !== null && (
            <Link href="/maintenance" className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent">
              Bảo trì
            </Link>
          )}
          {summary.ordersToday !== null && (
            <Link href="/store-orders" className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent">
              Đơn hàng
            </Link>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              "rounded-xl border bg-card p-3.5 shadow-2xs",
              item.warn ? "border-amber-300 bg-amber-50/40" : "border-border",
            )}
          >
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              {item.warn && <AlertTriangle className="size-3.5 shrink-0 text-amber-600" aria-hidden="true" />}
              {item.label}
            </p>
            <p className={cn("mt-1.5 text-xl font-bold tabular-nums", item.warn ? "text-amber-800" : "text-foreground")}>
              {item.value}
            </p>
            {item.note && <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>}
          </div>
        ))}
      </div>
    </AnswerShell>
  );
}

function ForecastAnswerCard({
  warehouse,
  rows,
  followUps,
  onFollowUp,
}: {
  warehouse: Warehouse;
  rows: InventoryForecastRow[];
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const first = rows[0];
  const firstDays = Math.round(first.estimatedDaysRemaining * 10) / 10;
  const headline = `Tại ${warehouse.name}, mặt hàng cần ưu tiên nhập nhất là ${first.name} (còn khoảng ${formatQuantity(firstDays)} ngày sử dụng).`;

  return (
    <AnswerShell
      category="Dự báo hết hàng"
      badges={[warehouse.name, "Tốc độ xuất 30 ngày"]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Dự báo tồn kho"
      action={
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Mở tồn kho
        </Link>
      }
    >
      <ol className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {rows.map((row, index) => {
          const days = Math.round(row.estimatedDaysRemaining * 10) / 10;
          const urgent = days <= 7;
          const warn = !urgent && days <= 14;
          const receiptHref = receiptPresetHref({
            warehouse: { id: warehouse.id, label: warehouse.name },
            ...(row.trackingMode
              ? {
                  item: {
                    id: row.itemId,
                    label: `${row.code} — ${row.name}`,
                    trackingMode: row.trackingMode,
                  },
                }
              : {}),
          });
          return (
            <li key={row.itemId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {row.name} <span className="text-xs font-normal text-muted-foreground">({row.code})</span>
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Tồn {formatQuantity(row.quantityOnHand)} {row.unit} · Xuất TB{" "}
                    {formatQuantity(Math.round(row.averageDailyOutflow * 100) / 100)} {row.unit}/ngày
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 tabular-nums">
                <Badge variant={urgent ? "destructive" : warn ? "warning" : "outline"}>
                  Còn ~{formatQuantity(days)} ngày
                </Badge>
                <Link
                  href={receiptHref}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Tạo phiếu nhập
                </Link>
              </div>
            </li>
          );
        })}
      </ol>
    </AnswerShell>
  );
}

function LotExpiryCard({
  warehouse,
  expiredCount,
  expiringCount,
  totalMatching,
  items,
  followUps,
  onFollowUp,
}: {
  warehouse?: Warehouse;
  expiredCount: number;
  expiringCount: number;
  totalMatching: number;
  items: ExpiringLotItem[];
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const headline = `Phát hiện ${totalMatching} lô có tồn dương cần xử lý (${expiredCount} lô đã hết hạn, ${expiringCount} lô sắp hết hạn trong 30 ngày).`;

  return (
    <AnswerShell
      category="Hạn sử dụng lô"
      badges={[warehouse ? warehouse.name : "Toàn trang trại", `Hiển thị ${items.length}/${totalMatching} lô`]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Tồn kho theo lô"
      action={
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Mở tồn kho lô
        </Link>
      }
    >
      <ol className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {items.map((lot) => (
          <li key={lot.balanceId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-foreground">
                {lot.itemName} <span className="text-xs font-normal text-muted-foreground">({lot.itemCode})</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Lô {lot.lotCode} · {lot.warehouseName} · HSD {formatDay(lot.expiryDate)}
              </p>
            </div>
            <div className="flex items-center gap-2.5 tabular-nums">
              <span className="font-semibold text-foreground">
                {formatQuantity(lot.quantityOnHand)} {lot.unit}
              </span>
              <Badge variant={lot.expired ? "destructive" : lot.daysRemaining <= 7 ? "warning" : "outline"}>
                {lot.expired
                  ? `Quá hạn ${Math.abs(lot.daysRemaining)} ngày`
                  : lot.daysRemaining === 0
                    ? "Hết hạn hôm nay"
                    : `Còn ${lot.daysRemaining} ngày`}
              </Badge>
            </div>
          </li>
        ))}
      </ol>
    </AnswerShell>
  );
}

function MaintenanceAnswerCard({
  summary,
  records,
  followUps,
  onFollowUp,
}: {
  summary: MaintenanceSummary;
  records: MaintenanceRecord[];
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const headline = `Hiện có ${summary.inProgress} hồ sơ đang bảo trì/chờ nghiệm thu và ${summary.scheduled} hồ sơ đã lên lịch.`;

  return (
    <AnswerShell
      category="Bảo trì thiết bị"
      badges={[`Đang mở: ${records.length} hồ sơ`]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Hồ sơ bảo trì"
      action={
        <Link
          href="/maintenance"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Mở bảo trì
        </Link>
      }
    >
      <ol className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {records.map((record) => {
          const targetIso = record.expectedReturnAt ?? record.scheduledAt;
          return (
            <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {record.assetCode ?? "Tài sản"}{" "}
                  {record.itemName && <span className="font-normal text-muted-foreground">· {record.itemName}</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {MAINTENANCE_TYPES[record.maintenanceType] ?? record.maintenanceType}
                  {record.assetWarehouseName ? ` · ${record.assetWarehouseName}` : ""}
                  {targetIso ? ` · Dự kiến ${formatDay(targetIso.slice(0, 10))}` : ""}
                  {record.description ? ` · ${record.description}` : ""}
                </p>
              </div>
              <Badge variant={record.status === "IN_PROGRESS" ? "warning" : "outline"}>
                {MAINTENANCE_STATUSES[record.status] ?? record.status}
              </Badge>
            </li>
          );
        })}
      </ol>
    </AnswerShell>
  );
}

function SalesAnswerCard({
  period,
  limit,
  stats,
  previous,
  showLink,
  followUps,
  onFollowUp,
}: {
  period: Period;
  limit: number;
  stats: StoreOrderStats;
  previous?: { period: Period; stats: StoreOrderStats };
  showLink: boolean;
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const pendingCount = (stats.counts.PENDING ?? 0) + (stats.counts.PREPARING ?? 0);
  const activeCount = (stats.counts.CONFIRMED ?? 0) + (stats.counts.SHIPPING ?? 0);
  const cancelledOrReturned =
    (stats.counts.CANCELLED ?? 0) + (stats.counts.RETURNING ?? 0) + (stats.counts.RETURNED ?? 0);

  const revDelta = previous ? metricDelta(Number(stats.revenue), Number(previous.stats.revenue)) : null;
  const revLabel = revDelta ? formatDeltaPercent(revDelta) : null;
  const compareClause =
    revDelta && revLabel
      ? revDelta.direction === "up"
        ? ` — tăng ${revLabel} so với kỳ trước`
        : revDelta.direction === "down"
          ? ` — giảm ${revLabel.replace("-", "")} so với kỳ trước`
          : " — tương đương kỳ trước"
      : "";
  const headline = `Kỳ ${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)} đạt doanh thu ${formatOrderMoney(stats.revenue)} từ ${stats.completedOrders} đơn hoàn thành${compareClause}.`;

  const topProducts = stats.topProducts.slice(0, limit);
  const maxProductRev = Math.max(...topProducts.map((p) => Number(p.revenue)), 1);
  const topCustomers = stats.topCustomers.slice(0, 3);

  return (
    <AnswerShell
      category="Báo cáo bán hàng"
      badges={[
        `${formatDay(period.dateFrom)} – ${formatDay(period.dateTo)}`,
        ...(previous ? [`So với ${formatDay(previous.period.dateFrom)} – ${formatDay(previous.period.dateTo)}`] : []),
      ]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Thống kê đơn hàng cửa hàng"
      action={
        showLink && (
          <Link
            href="/store-reports"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            Mở báo cáo bán hàng
          </Link>
        )
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Doanh thu hoàn thành"
          value={formatOrderMoney(stats.revenue)}
          icon={<CircleDollarSign />}
          delta={revDelta ?? undefined}
          previousLabel={previous ? formatOrderMoney(previous.stats.revenue) : undefined}
        />
        <KpiTile
          label="Đơn hoàn thành"
          value={`${stats.completedOrders} đơn`}
          icon={<ShoppingBag />}
          delta={previous ? metricDelta(stats.completedOrders, previous.stats.completedOrders) : undefined}
          previousLabel={previous ? `${previous.stats.completedOrders} đơn` : undefined}
        />
        <KpiTile
          label="Giá trị đơn trung bình"
          value={formatOrderMoney(stats.averageOrderValue)}
          icon={<ReceiptText />}
          delta={previous ? metricDelta(Number(stats.averageOrderValue), Number(previous.stats.averageOrderValue)) : undefined}
          previousLabel={previous ? formatOrderMoney(previous.stats.averageOrderValue) : undefined}
        />
        <KpiTile label="Phí vận chuyển" value={formatOrderMoney(stats.shippingFees)} icon={<Truck />} />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          Trạng thái khác trong kỳ:
        </span>
        <Badge variant={pendingCount > 0 ? "warning" : "outline"}>Chờ xử lý: {pendingCount}</Badge>
        <Badge variant={activeCount > 0 ? "info" : "outline"}>Đang giao / xác nhận: {activeCount}</Badge>
        <Badge variant="outline">Hủy / hoàn: {cancelledOrReturned}</Badge>
      </div>

      {(topProducts.length > 0 || topCustomers.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {topProducts.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Package className="size-3.5 text-amber-700" aria-hidden="true" />
                  Top sản phẩm bán chạy
                </p>
                <span className="text-xs text-muted-foreground">{topProducts.length} sản phẩm</span>
              </div>
              <ol className="space-y-2.5">
                {topProducts.map((product, index) => {
                  const pct = Math.max(6, Math.round((Number(product.revenue) / maxProductRev) * 100));
                  return (
                    <li key={product.productId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate font-medium text-foreground">
                          <span className="mr-1.5 text-xs font-bold text-amber-800">{index + 1}.</span>
                          {product.name}
                        </span>
                        <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                          SL <strong className="text-foreground">{product.quantity}</strong> ·{" "}
                          <strong className="text-foreground">{formatOrderMoney(product.revenue)}</strong>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-amber-500/80" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {topCustomers.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Khách hàng mua nhiều nhất</p>
              <ul className="divide-y divide-border/60">
                {topCustomers.map((customer) => {
                  const display = customer.name || customer.email;
                  const initial = display.trim().charAt(0).toUpperCase() || "K";
                  return (
                    <li key={customer.userId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-900">
                          {initial}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{display}</p>
                          <p className="text-xs text-muted-foreground">{customer.orderCount} đơn hoàn thành</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                        {formatOrderMoney(customer.revenue)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </AnswerShell>
  );
}

function CodPendingCard({
  totalCount,
  totalAmount,
  truncated,
  orders,
  followUps,
  onFollowUp,
}: {
  totalCount: number;
  totalAmount: number;
  truncated: boolean;
  orders: Order[];
  followUps: string[];
  onFollowUp: (question: string) => void;
}) {
  const headline = `Hiện có ${totalCount} đơn COD đã giao nhưng shipper chưa nộp tiền (tổng ${truncated ? "50 đơn đầu " : ""}${formatOrderMoney(String(totalAmount))}).`;

  return (
    <AnswerShell
      category="COD chờ đối soát"
      badges={[`${totalCount} đơn`, formatOrderMoney(String(totalAmount))]}
      headline={headline}
      followUps={followUps}
      onFollowUp={onFollowUp}
      source="Đơn hàng cửa hàng"
      action={
        <Link
          href="/cod-settlements"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Mở đối soát COD
        </Link>
      }
    >
      <ol className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {orders.map((order) => (
          <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div className="min-w-0">
              <Link href={`/store-orders/${encodeURIComponent(order.id)}`} className="font-semibold text-primary hover:underline">
                {order.code}
              </Link>{" "}
              <span className="text-xs text-muted-foreground">· {order.recipientName}</span>
            </div>
            <span className="font-semibold tabular-nums text-foreground">{formatOrderMoney(order.total)}</span>
          </li>
        ))}
      </ol>
    </AnswerShell>
  );
}

function Choices({
  note,
  options,
  onPick,
}: {
  note: string;
  options: { key: string; label: string }[];
  onPick: (key: string) => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-amber-200/80 bg-[#fffaf2] p-4">
      <p className="text-sm font-medium text-foreground">{note}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button key={option.key} type="button" variant="outline" size="sm" className="bg-card" onClick={() => onPick(option.key)}>
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
