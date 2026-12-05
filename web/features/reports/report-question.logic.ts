import { matchesSearch, normalizeSearch } from "../../shared/lib/search.ts";
import { formatDay, rangeError } from "./reports.logic.ts";
import { MOVE_KIND_LABELS, stockLine } from "./stock-report.logic.ts";
import { MOVE_KINDS, type MoveKind, type StockReportRow } from "./types/reports.ts";

export type ReportMetric =
  | "STOCK_MOVEMENT"
  | "COST_SUMMARY"
  | "TOP_MOVERS"
  | "FARM_ALERTS"
  | "STOCK_FORECAST"
  | "LOT_EXPIRY_LIST"
  | "MAINTENANCE_LIST"
  | "SALES_SUMMARY"
  | "COD_PENDING_LIST"
  | "UNSUPPORTED";
export type TopDirection = "INBOUND" | "OUTBOUND" | "CLOSING";
export type RankBy = "VALUE" | "QUANTITY";

/** What POST /assistant/report-filters returns: the user's own words, not ids. */
export type ReportFilters = {
  metric: ReportMetric;
  warehouse: string | null;
  allWarehouses: boolean;
  item: string | null;
  direction: TopDirection | null;
  rankBy: RankBy | null;
  limit: number | null;
  comparePrevious: boolean;
  dateFrom: string | null;
  dateTo: string | null;
};

export type AssistantCapabilities = {
  canManageWarehouse: boolean;
  canManageStore: boolean;
  isStoreFarm: boolean;
};

const ALL_CAPABILITIES: AssistantCapabilities = {
  canManageWarehouse: true,
  canManageStore: true,
  isStoreFarm: true,
};

const DAY_MS = 86_400_000;
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const name = (value: string) => normalizeSearch(value).replace(/^kho\s+/, "");
const shiftDay = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Candidates for the words the user typed: an exact code or name (no case or diacritics) wins,
 * otherwise every candidate whose code or name contains all the words.
 */
export function matchByName<T>(candidates: T[], text: string, label: (candidate: T) => { code: string; name: string }) {
  const wanted = name(text);
  if (!wanted) return { exact: false, matches: [] };
  const exact = candidates.filter((candidate) => {
    const { code, name: candidateName } = label(candidate);
    return name(code) === wanted || name(candidateName) === wanted;
  });
  if (exact.length) return { exact: true, matches: exact };
  const matches = candidates.filter((candidate) => {
    const { code, name: candidateName } = label(candidate);
    return matchesSearch(`${code} ${candidateName}`, wanted);
  });
  return { exact: false, matches };
}

/**
 * Answer without asking only for one exact match on words the user really typed. A partial match
 * may be a different item (the report leaves out rows without stock or moves), and a name that is
 * not in the question came from the model, not the user.
 */
export function pickedWithoutAsking<T>(match: { exact: boolean; matches: T[] }, text: string, question: string) {
  return match.exact && match.matches.length === 1 && normalizeSearch(question).includes(name(text)) ? match.matches[0] : null;
}

const WAREHOUSE_METRICS = new Set<ReportMetric>([
  "STOCK_MOVEMENT",
  "COST_SUMMARY",
  "TOP_MOVERS",
  "STOCK_FORECAST",
  "LOT_EXPIRY_LIST",
  "MAINTENANCE_LIST",
]);
const NO_PERIOD_METRICS = new Set<ReportMetric>([
  "FARM_ALERTS",
  "STOCK_FORECAST",
  "LOT_EXPIRY_LIST",
  "MAINTENANCE_LIST",
  "COD_PENDING_LIST",
]);

/** Why the question cannot be answered yet; null when role permissions and required filters pass. */
export function missingFilters(filters: ReportFilters, capabilities: AssistantCapabilities = ALL_CAPABILITIES) {
  if (filters.metric === "UNSUPPORTED") {
    const topics = [
      capabilities.canManageWarehouse &&
        "nhập – xuất – tồn, chi phí, top mặt hàng, cảnh báo tồn kho, dự báo sắp hết hàng, lô sắp hết hạn và bảo trì thiết bị",
      capabilities.canManageStore && capabilities.isStoreFarm && "doanh thu, đơn hàng và COD chờ đối soát",
      capabilities.canManageStore && !capabilities.canManageWarehouse && "cảnh báo đơn hàng hôm nay",
    ].filter(Boolean);
    return `Hiện trợ lý hỗ trợ hỏi về ${topics.join(" và ")}.`;
  }
  if (WAREHOUSE_METRICS.has(filters.metric) && !capabilities.canManageWarehouse) {
    return "Chỉ quản trị viên, chủ trại hoặc quản lý kho mới xem được dữ liệu kho.";
  }
  if (filters.metric === "SALES_SUMMARY" || filters.metric === "COD_PENDING_LIST") {
    if (!capabilities.canManageStore) {
      return "Chỉ quản trị viên, chủ trại hoặc quản lý cửa hàng mới xem được báo cáo bán hàng.";
    }
    if (!capabilities.isStoreFarm) {
      return "Trang trại hiện tại không phải trang trại cửa hàng nên chưa có dữ liệu bán hàng.";
    }
  }
  if (filters.metric === "FARM_ALERTS" && !capabilities.canManageWarehouse && !capabilities.canManageStore) {
    return "Bạn không có quyền xem cảnh báo của trang trại.";
  }
  if (NO_PERIOD_METRICS.has(filters.metric)) {
    return null;
  }
  const missing = [
    filters.metric === "STOCK_MOVEMENT" && !filters.item && "mặt hàng",
    !filters.dateFrom && "kỳ (từ ngày nào đến ngày nào, tối đa 366 ngày)",
  ].filter(Boolean);
  return missing.length ? `Câu hỏi chưa rõ ${missing.join(" và ")}. Bổ sung rồi hỏi lại.` : null;
}

/** Preceding period for comparison: full calendar month -> prev full month; same-month MTD -> prev month MTD; else equal day span. */
export function previousPeriod(dateFrom: string, dateTo: string): { dateFrom: string; dateTo: string } {
  const [fromYear, fromMonth, fromDay] = dateFrom.split("-").map(Number);
  const [toYear, toMonth, toDay] = dateTo.split("-").map(Number);
  if (fromDay === 1 && fromYear === toYear && fromMonth === toMonth) {
    const lastDayCurrent = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
    const prevYear = fromMonth === 1 ? fromYear - 1 : fromYear;
    const prevMonth = fromMonth === 1 ? 12 : fromMonth - 1;
    const lastDayPrev = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const prevEndDay = toDay === lastDayCurrent ? lastDayPrev : Math.min(toDay, lastDayPrev);
    const pad = (value: number) => String(value).padStart(2, "0");
    return {
      dateFrom: `${prevYear}-${pad(prevMonth)}-01`,
      dateTo: `${prevYear}-${pad(prevMonth)}-${pad(prevEndDay)}`,
    };
  }
  const days = Math.round((Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / DAY_MS) + 1;
  return {
    dateFrom: shiftDay(dateFrom, -days),
    dateTo: shiftDay(dateFrom, -1),
  };
}

export type MetricDelta = {
  diff: number;
  percent: number | null;
  ratio: number | null;
  direction: "up" | "down" | "flat";
};

export function metricDelta(current: number, previous: number): MetricDelta {
  const diff = round3(current - previous);
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const percent = previous === 0 ? null : Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  const ratio = previous > 0 && current > 0 ? current / previous : null;
  return { diff, percent, ratio, direction };
}

export function formatDeltaPercent(delta: MetricDelta): string | null {
  if (delta.percent === null) return null;
  if (delta.percent === 0) return "0%";
  if (Math.abs(delta.percent) >= 1000 && delta.ratio !== null && delta.ratio >= 2) {
    if (delta.ratio >= 100) {
      const whole = String(Math.round(delta.ratio)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return `gấp ${whole} lần`;
    }
    const rounded = Math.round(delta.ratio * 10) / 10;
    return `gấp ${String(rounded).replace(".", ",")} lần`;
  }
  const sign = delta.percent > 0 ? "+" : "";
  return `${sign}${String(delta.percent).replace(".", ",")}%`;
}

/** Opening, every non-zero move with the report's own labels, closing (quantity + VND value). */
export function answerLines(row: StockReportRow) {
  return [
    { label: "Tồn đầu kỳ", quantity: Number(row.opening.quantity), value: Number(row.opening.value) },
    ...MOVE_KINDS.filter((kind) => Number(row.moves[kind].quantity) !== 0).map((kind) => ({
      label: MOVE_KIND_LABELS[kind],
      quantity: Number(row.moves[kind].quantity),
      value: Number(row.moves[kind].value),
    })),
    { label: "Tồn cuối kỳ", quantity: Number(row.closing.quantity), value: Number(row.closing.value) },
  ];
}

export type WarehouseStockBreakdown = {
  warehouseId: string;
  warehouseName: string;
  openingQty: number;
  closingQty: number;
  closingValue: number;
};

/** Sums multiple warehouse rows of the exact same itemId (never mixes units). */
export function aggregateItemRows(rows: StockReportRow[]): {
  summary: StockReportRow;
  warehouses: WarehouseStockBreakdown[];
} {
  if (!rows.length) throw new Error("rows must not be empty");
  const first = rows[0];
  if (rows.some((row) => row.itemId !== first.itemId)) {
    throw new Error("All rows must belong to the same item");
  }
  const sumAmount = (pick: (row: StockReportRow) => { quantity: string; value: string }) => {
    let quantity = 0;
    let value = 0;
    for (const row of rows) {
      const amount = pick(row);
      quantity += Number(amount.quantity);
      value += Number(amount.value);
    }
    return { quantity: String(round3(quantity)), value: String(Math.round(value)) };
  };
  const moves = Object.fromEntries(
    MOVE_KINDS.map((kind) => [kind, sumAmount((row) => row.moves[kind])]),
  ) as Record<MoveKind, { quantity: string; value: string }>;
  return {
    summary: {
      ...first,
      warehouseName: rows.length === 1 ? first.warehouseName : `Tất cả kho (${rows.length} kho)`,
      opening: sumAmount((row) => row.opening),
      closing: sumAmount((row) => row.closing),
      moves,
      unpriced: rows.some((row) => row.unpriced),
    },
    warehouses: rows.map((row) => ({
      warehouseId: row.warehouseId,
      warehouseName: row.warehouseName,
      openingQty: Number(row.opening.quantity),
      closingQty: Number(row.closing.quantity),
      closingValue: Number(row.closing.value),
    })),
  };
}

export type TopMoverEntry = {
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
  value: number;
  unpriced: boolean;
  warehouseCount: number;
  warehouseName: string;
};

/** Aggregates stock-report rows by itemId and ranks by inbound, outbound, or closing value/quantity. */
export function topMovers(
  rows: StockReportRow[],
  options?: { direction?: TopDirection | null; rankBy?: RankBy | null; limit?: number | null },
): { direction: TopDirection; rankBy: RankBy; items: TopMoverEntry[] } {
  const direction: TopDirection = options?.direction ?? "OUTBOUND";
  const rankBy: RankBy = options?.rankBy ?? "VALUE";
  const limit = Math.min(10, Math.max(1, options?.limit ?? 5));
  const column = direction === "INBOUND" ? "inbound" : direction === "CLOSING" ? "closing" : "outbound";
  const byItem = new Map<
    string,
    {
      itemId: string;
      itemCode: string;
      itemName: string;
      unit: string;
      quantity: number;
      value: number;
      unpriced: boolean;
      warehouses: Set<string>;
      singleWarehouseName: string;
    }
  >();

  for (const row of rows) {
    const line = stockLine(row);
    const amount = line[column];
    const current = byItem.get(row.itemId);
    if (!current) {
      byItem.set(row.itemId, {
        itemId: row.itemId,
        itemCode: row.itemCode,
        itemName: row.itemName,
        unit: row.unit,
        quantity: amount.quantity,
        value: amount.value,
        unpriced: row.unpriced,
        warehouses: new Set([row.warehouseId]),
        singleWarehouseName: row.warehouseName,
      });
    } else {
      current.quantity = round3(current.quantity + amount.quantity);
      current.value += amount.value;
      current.unpriced = current.unpriced || row.unpriced;
      current.warehouses.add(row.warehouseId);
    }
  }

  const items = [...byItem.values()]
    .filter((entry) => (rankBy === "QUANTITY" ? entry.quantity > 0 : entry.value > 0 || entry.quantity > 0))
    .sort((a, b) => {
      const primary = rankBy === "QUANTITY" ? b.quantity - a.quantity : b.value - a.value;
      if (primary !== 0) return primary;
      const secondary = rankBy === "QUANTITY" ? b.value - a.value : b.quantity - a.quantity;
      if (secondary !== 0) return secondary;
      return a.itemCode.localeCompare(b.itemCode);
    })
    .slice(0, limit)
    .map((entry) => ({
      itemId: entry.itemId,
      itemCode: entry.itemCode,
      itemName: entry.itemName,
      unit: entry.unit,
      quantity: round3(entry.quantity),
      value: Math.round(entry.value),
      unpriced: entry.unpriced,
      warehouseCount: entry.warehouses.size,
      warehouseName: entry.warehouses.size === 1 ? entry.singleWarehouseName : `${entry.warehouses.size} kho`,
    }));

  return { direction, rankBy, items };
}

const METRIC_LABELS: Record<ReportMetric, string> = {
  STOCK_MOVEMENT: "Nhập – xuất – tồn",
  COST_SUMMARY: "Chi phí & nhập xuất",
  TOP_MOVERS: "Top mặt hàng",
  FARM_ALERTS: "Cảnh báo hiện tại",
  STOCK_FORECAST: "Dự báo hết hàng",
  LOT_EXPIRY_LIST: "Lô sắp/đã hết hạn",
  MAINTENANCE_LIST: "Danh sách bảo trì",
  SALES_SUMMARY: "Doanh thu bán hàng",
  COD_PENDING_LIST: "COD chưa đối soát",
  UNSUPPORTED: "Khác",
};

/** Concise Vietnamese summary of the active follow-up context. */
export function contextSummaryLabel(filters: ReportFilters) {
  return [
    METRIC_LABELS[filters.metric],
    filters.item,
    filters.allWarehouses ? "Toàn trang trại" : filters.warehouse,
    filters.dateFrom && filters.dateTo ? `${formatDay(filters.dateFrom)} – ${formatDay(filters.dateTo)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function pushRecentQuestion(list: string[], question: string, max = 5): string[] {
  const trimmed = question.trim();
  if (!trimmed) return list.slice(0, max);
  const key = normalizeSearch(trimmed);
  return [trimmed, ...list.filter((item) => normalizeSearch(item) !== key)].slice(0, max);
}

export function parseRecentQuestions(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 5);
  } catch {
    return [];
  }
}

export type LotBalanceInput = {
  id: string;
  quantityOnHand: string;
  item: { id: string; code: string; name: string; unit: { name: string; symbol: string | null } };
  warehouse: { id: string; name: string };
  lot: { id: string; lotCode: string; supplierLotNumber: string | null; expiryDate: string | null } | null;
};

export type ExpiringLotItem = {
  balanceId: string;
  lotId: string;
  lotCode: string;
  supplierLotNumber: string | null;
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  quantityOnHand: number;
  expiryDate: string;
  daysRemaining: number;
  expired: boolean;
};

/** Positive-stock lots that are expired (< today) or expiring within 30 days (< today + 30), matching DashboardService. */
export function filterExpiringLots(balances: LotBalanceInput[], today: string, limit = 10) {
  const windowEnd = shiftDay(today, 30);
  const clampedLimit = Math.min(10, Math.max(1, limit));
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const matching: ExpiringLotItem[] = [];
  let expiredCount = 0;
  let expiringCount = 0;

  for (const balance of balances) {
    const quantity = Number(balance.quantityOnHand);
    const expiryDate = balance.lot?.expiryDate;
    if (!balance.lot || !expiryDate || !(quantity > 0) || expiryDate >= windowEnd) continue;
    const expired = expiryDate < today;
    if (expired) expiredCount += 1;
    else expiringCount += 1;
    const daysRemaining = Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - todayMs) / DAY_MS);
    matching.push({
      balanceId: balance.id,
      lotId: balance.lot.id,
      lotCode: balance.lot.lotCode,
      supplierLotNumber: balance.lot.supplierLotNumber,
      itemId: balance.item.id,
      itemCode: balance.item.code,
      itemName: balance.item.name,
      unit: balance.item.unit.symbol || balance.item.unit.name,
      warehouseId: balance.warehouse.id,
      warehouseName: balance.warehouse.name,
      quantityOnHand: round3(quantity),
      expiryDate,
      daysRemaining,
      expired,
    });
  }

  matching.sort((a, b) => {
    if (a.expiryDate !== b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
    if (a.itemCode !== b.itemCode) return a.itemCode.localeCompare(b.itemCode);
    return a.lotCode.localeCompare(b.lotCode);
  });

  return {
    expiredCount,
    expiringCount,
    totalMatching: matching.length,
    items: matching.slice(0, clampedLimit),
  };
}

export type MaintenanceSortInput = {
  id: string;
  status: string;
  expectedReturnAt: string | null;
  scheduledAt: string | null;
  createdAt?: string;
};

const MAINTENANCE_ORDER: Record<string, number> = {
  IN_PROGRESS: 0,
  RECEIVED: 1,
  SCHEDULED: 2,
};

/** Deduplicates open maintenance records and orders IN_PROGRESS -> RECEIVED -> SCHEDULED by earliest due date. */
export function sortOpenMaintenance<T extends MaintenanceSortInput>(records: T[], limit = 10): T[] {
  const clampedLimit = Math.min(10, Math.max(1, limit));
  const unique = new Map<string, T>();
  for (const record of records) {
    if (!unique.has(record.id)) unique.set(record.id, record);
  }
  return [...unique.values()]
    .sort((a, b) => {
      const rankDiff = (MAINTENANCE_ORDER[a.status] ?? 9) - (MAINTENANCE_ORDER[b.status] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      const dateA = a.expectedReturnAt ?? a.scheduledAt ?? a.createdAt ?? "";
      const dateB = b.expectedReturnAt ?? b.scheduledAt ?? b.createdAt ?? "";
      return dateA.localeCompare(dateB);
    })
    .slice(0, clampedLimit);
}

export function summarizePendingCod<T extends { total: string }>(orders: T[], totalItems: number) {
  let totalAmount = 0;
  for (const order of orders) {
    totalAmount += Number(order.total);
  }
  return {
    count: totalItems,
    loadedCount: orders.length,
    totalAmount: Math.round(totalAmount),
    truncated: totalItems > orders.length,
  };
}

/** `farmId` keeps a link from applying the warehouse of another farm after a farm switch. */
export type ReportLink = {
  tab: "stock" | "charts";
  farmId: string;
  dateFrom: string;
  dateTo: string;
  warehouseId?: string;
  itemId?: string;
};

/** The report URL query string for the answered metric. */
export function reportLinkQuery(link: ReportLink) {
  const query = new URLSearchParams({
    tab: link.tab,
    farmId: link.farmId,
    dateFrom: link.dateFrom,
    dateTo: link.dateTo,
  });
  if (link.warehouseId) query.set("warehouseId", link.warehouseId);
  if (link.tab === "stock" && link.itemId) query.set("itemId", link.itemId);
  return `?${query.toString()}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A link back into the report; null unless the whole link is valid, so a bad URL keeps the default report. */
export function parseReportLink(params: URLSearchParams, farmId: string): ReportLink | null {
  const tab = params.get("tab");
  if (tab !== "stock" && tab !== "charts") return null;
  const linkFarmId = params.get("farmId") ?? "";
  const dateFrom = params.get("dateFrom") ?? "";
  const dateTo = params.get("dateTo") ?? "";
  const warehouseId = params.get("warehouseId") ?? "";
  const itemId = params.get("itemId") ?? "";
  const realDay = (day: string) => {
    const time = DAY.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(day);
  };
  if (linkFarmId !== farmId || !realDay(dateFrom) || !realDay(dateTo) || rangeError(dateFrom, dateTo)) {
    return null;
  }
  if (warehouseId && !UUID.test(warehouseId)) return null;
  if (itemId && (tab !== "stock" || !UUID.test(itemId))) return null;
  return {
    tab,
    farmId: linkFarmId,
    dateFrom,
    dateTo,
    ...(warehouseId ? { warehouseId } : {}),
    ...(itemId ? { itemId } : {}),
  };
}

export function questionErrorMessage(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  if (status === 403) return "Bạn không có quyền sử dụng trợ lý báo cáo trong trang trại này.";
  if (status === 400) return "Câu hỏi trống hoặc dài quá 300 ký tự.";
  if (status === 429) return "Bạn hỏi hơi nhanh: tối đa 10 câu mỗi phút. Chờ một chút rồi hỏi lại.";
  if (status === 503) return "Trợ lý tạm thời không phản hồi. Thử lại sau ít phút, hoặc xem báo cáo bên dưới.";
  return "Không gửi được câu hỏi. Vui lòng thử lại.";
}

/** Up to 5 tailored demo prompts matching the current screen and user's farm roles. */
export function suggestedQuestions(mode: "reports" | "store", capabilities: AssistantCapabilities): string[] {
  if (mode === "store") {
    if (!capabilities.canManageStore || !capabilities.isStoreFarm) return [];
    return [
      "Doanh thu tháng này so với tháng trước thế nào?",
      "Top 5 sản phẩm bán chạy 30 ngày qua?",
      "Những đơn COD nào shipper chưa nộp tiền?",
      "Tình hình đơn hàng hôm nay thế nào?",
    ];
  }
  if (!capabilities.canManageWarehouse) return [];
  const list = [
    "Những lô nào sắp hoặc đã hết hạn?",
    "Tài sản nào đang bảo trì?",
    "Kho nào có mặt hàng sắp hết hàng?",
    "Chi phí tháng này so với tháng trước thế nào?",
  ];
  if (capabilities.canManageStore && capabilities.isStoreFarm) {
    list.push("Doanh thu tháng này so với tháng trước thế nào?");
  } else {
    list.push("Top 5 mặt hàng xuất kho nhiều nhất tháng này?");
  }
  return list.slice(0, 5);
}

/** Up to 3 contextual follow-up questions tailored to the currently displayed answer and roles. */
export function followUpSuggestions(filters: ReportFilters, capabilities: AssistantCapabilities): string[] {
  const canStore = capabilities.canManageStore && capabilities.isStoreFarm;
  const canWh = capabilities.canManageWarehouse;
  const candidates: string[] = [];

  if (filters.metric === "SALES_SUMMARY") {
    if (canStore) {
      candidates.push(filters.comparePrevious ? "Còn tháng trước thì sao?" : "So với tháng trước thì sao?");
      candidates.push("Những đơn COD nào shipper chưa nộp tiền?");
    }
    if (canWh) candidates.push("Tình hình cảnh báo tồn kho hôm nay?");
    else if (canStore) candidates.push("Tình hình đơn hàng hôm nay thế nào?");
  } else if (filters.metric === "COST_SUMMARY") {
    if (canWh) {
      candidates.push(filters.comparePrevious ? "Còn tháng trước thì sao?" : "So với kỳ trước thì sao?");
      candidates.push("Top 5 mặt hàng xuất kho nhiều nhất tháng này?");
      candidates.push(canStore ? "Doanh thu tháng này so với tháng trước thế nào?" : "Kho nào có mặt hàng sắp hết hàng?");
    }
  } else if (filters.metric === "STOCK_MOVEMENT") {
    if (canWh) {
      candidates.push(filters.comparePrevious ? "Còn tháng trước thì sao?" : "So với kỳ trước thì sao?");
      candidates.push("Top 5 mặt hàng xuất kho nhiều nhất tháng này?");
      candidates.push("Những lô nào sắp hoặc đã hết hạn?");
    }
  } else if (filters.metric === "TOP_MOVERS") {
    if (canWh) {
      candidates.push(filters.rankBy === "QUANTITY" ? "Đổi sang xếp theo giá trị VND?" : "Đổi sang xếp theo số lượng?");
      candidates.push("Còn tháng trước thì sao?");
      candidates.push("Kho nào có mặt hàng sắp hết hàng?");
    }
  } else if (filters.metric === "FARM_ALERTS") {
    if (canWh) {
      candidates.push("Những lô nào sắp hoặc đã hết hạn?");
      candidates.push("Tài sản nào đang bảo trì?");
      candidates.push("Kho nào có mặt hàng sắp hết hàng?");
    } else if (canStore) {
      candidates.push("Doanh thu tháng này so với tháng trước thế nào?");
      candidates.push("Những đơn COD nào shipper chưa nộp tiền?");
    }
  } else if (filters.metric === "STOCK_FORECAST") {
    if (canWh) {
      candidates.push("Những lô nào sắp hoặc đã hết hạn?");
      candidates.push("Top 5 mặt hàng xuất kho nhiều nhất tháng này?");
      candidates.push("Tình hình cảnh báo tồn kho hôm nay?");
    }
  } else if (filters.metric === "LOT_EXPIRY_LIST") {
    if (canWh) {
      candidates.push("Kho nào có mặt hàng sắp hết hàng?");
      candidates.push("Tài sản nào đang bảo trì?");
      candidates.push("Tình hình cảnh báo tồn kho hôm nay?");
    }
  } else if (filters.metric === "MAINTENANCE_LIST") {
    if (canWh) {
      candidates.push("Chi phí tháng này so với tháng trước thế nào?");
      candidates.push("Tình hình cảnh báo tồn kho hôm nay?");
      candidates.push("Những lô nào sắp hoặc đã hết hạn?");
    }
  } else if (filters.metric === "COD_PENDING_LIST") {
    if (canStore) {
      candidates.push("Doanh thu tháng này so với tháng trước thế nào?");
      candidates.push("Top 5 sản phẩm bán chạy 30 ngày qua?");
      candidates.push("Tình hình đơn hàng hôm nay thế nào?");
    }
  }

  return candidates.slice(0, 3);
}
