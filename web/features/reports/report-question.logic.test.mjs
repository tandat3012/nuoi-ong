import assert from "node:assert/strict";
import { test } from "node:test";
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
  parseReportLink,
  pickedWithoutAsking,
  previousPeriod,
  pushRecentQuestion,
  questionErrorMessage,
  reportLinkQuery,
  sortOpenMaintenance,
  suggestedQuestions,
  summarizePendingCod,
  topMovers,
} from "./report-question.logic.ts";
import { stockReportView } from "./stock-report.logic.ts";

const warehouses = [
  { id: "w1", code: "KHO-CP", name: "Kho Cà Phê" },
  { id: "w2", code: "KHO-NHAN", name: "Kho Nhãn" },
  { id: "w3", code: "KHO-CP2", name: "Kho Cà Phê Đắk Lắk" },
];
const label = ({ code, name }) => ({ code, name });

const fullCaps = { canManageWarehouse: true, canManageStore: true, isStoreFarm: true };
const warehouseOnlyCaps = { canManageWarehouse: true, canManageStore: false, isStoreFarm: false };
const storeOnlyCaps = { canManageWarehouse: false, canManageStore: true, isStoreFarm: true };

const baseFilters = {
  metric: "STOCK_MOVEMENT",
  warehouse: null,
  allWarehouses: false,
  item: "mật ong",
  direction: null,
  rankBy: null,
  limit: null,
  comparePrevious: false,
  dateFrom: "2026-11-01",
  dateTo: "2026-11-27",
};

test("an exact warehouse name wins over phrase matches, with or without 'kho' and diacritics", () => {
  const ids = (text) => matchByName(warehouses, text, label).matches.map((w) => w.id);
  assert.deepEqual(ids("kho Cà Phê"), ["w1"]);
  assert.deepEqual(ids("ca phe"), ["w1"]);
  assert.deepEqual(ids("kho-nhan"), ["w2"]);
});

test("a partial name returns every match so the user can choose", () => {
  assert.deepEqual(matchByName(warehouses, "Cà Phê Đắk", label), { exact: false, matches: [warehouses[2]] });
  const items = [
    { code: "MO-CP", name: "Mật ong hoa cà phê" },
    { code: "MO-NHAN", name: "Mật ong hoa nhãn" },
    { code: "SAP", name: "Sáp ong" },
  ];
  assert.deepEqual(matchByName(items, "mật ong", label).matches.map((i) => i.code), ["MO-CP", "MO-NHAN"]);
  assert.deepEqual(matchByName(items, "keo ong", label).matches, []);
  assert.deepEqual(matchByName(items, "  ", label).matches, []);
});

test("only one exact match on the user's own words is answered without asking", () => {
  const items = [{ code: "MO-CP-HC", name: "Mật ong hoa cà phê hữu cơ" }];
  const question = "Tháng này kho Cà Phê nhập bao nhiêu mật ong hoa cà phê?";
  // The plain item has no report row; its organic sibling must not be answered silently.
  assert.equal(pickedWithoutAsking(matchByName(items, "mật ong hoa cà phê", label), "mật ong hoa cà phê", question), null);
  const exact = matchByName(warehouses, "Cà Phê", label);
  assert.equal(pickedWithoutAsking(exact, "Cà Phê", question), warehouses[0]);
  // A name the model produced that the user never typed.
  assert.equal(pickedWithoutAsking(matchByName(warehouses, "Nhãn", label), "Nhãn", question), null);
});

test("missingFilters validates required fields, no-period metrics, and role gating", () => {
  assert.equal(missingFilters(baseFilters, fullCaps), null);
  assert.match(missingFilters({ ...baseFilters, item: null }, fullCaps), /mặt hàng/);
  assert.match(missingFilters({ ...baseFilters, dateFrom: null, dateTo: null }, fullCaps), /kỳ/);
  assert.match(missingFilters({ ...baseFilters, metric: "UNSUPPORTED" }, fullCaps), /trợ lý hỗ trợ/);

  // COST_SUMMARY, TOP_MOVERS, SALES_SUMMARY require a period, not an item.
  assert.equal(missingFilters({ ...baseFilters, metric: "COST_SUMMARY", item: null }, fullCaps), null);
  assert.match(missingFilters({ ...baseFilters, metric: "COST_SUMMARY", item: null, dateFrom: null, dateTo: null }, fullCaps), /kỳ/);
  assert.equal(missingFilters({ ...baseFilters, metric: "TOP_MOVERS", item: null }, fullCaps), null);
  assert.equal(missingFilters({ ...baseFilters, metric: "SALES_SUMMARY", item: null }, fullCaps), null);

  // No-period operational metrics.
  for (const metric of ["FARM_ALERTS", "STOCK_FORECAST", "LOT_EXPIRY_LIST", "MAINTENANCE_LIST", "COD_PENDING_LIST"]) {
    assert.equal(missingFilters({ ...baseFilters, metric, item: null, dateFrom: null, dateTo: null }, fullCaps), null);
  }

  // Role and store-farm gating.
  assert.match(missingFilters({ ...baseFilters, metric: "STOCK_FORECAST" }, storeOnlyCaps), /quản lý kho/);
  assert.match(missingFilters({ ...baseFilters, metric: "LOT_EXPIRY_LIST" }, storeOnlyCaps), /quản lý kho/);
  assert.match(missingFilters({ ...baseFilters, metric: "MAINTENANCE_LIST" }, storeOnlyCaps), /quản lý kho/);
  assert.match(missingFilters({ ...baseFilters, metric: "SALES_SUMMARY" }, warehouseOnlyCaps), /quản lý cửa hàng/);
  assert.match(missingFilters({ ...baseFilters, metric: "COD_PENDING_LIST" }, warehouseOnlyCaps), /quản lý cửa hàng/);
  assert.match(
    missingFilters({ ...baseFilters, metric: "COD_PENDING_LIST" }, { canManageWarehouse: true, canManageStore: true, isStoreFarm: false }),
    /trang trại cửa hàng/,
  );
  assert.match(
    missingFilters({ ...baseFilters, metric: "FARM_ALERTS" }, { canManageWarehouse: false, canManageStore: false, isStoreFarm: false }),
    /không có quyền/,
  );
});

test("previousPeriod handles full calendar months, MTD, leap February, and rolling spans", () => {
  assert.deepEqual(previousPeriod("2026-03-01", "2026-03-31"), { dateFrom: "2026-02-01", dateTo: "2026-02-28" });
  assert.deepEqual(previousPeriod("2024-03-01", "2024-03-31"), { dateFrom: "2024-02-01", dateTo: "2024-02-29" });
  assert.deepEqual(previousPeriod("2026-01-01", "2026-01-31"), { dateFrom: "2025-12-01", dateTo: "2025-12-31" });
  assert.deepEqual(previousPeriod("2026-03-01", "2026-03-30"), { dateFrom: "2026-02-01", dateTo: "2026-02-28" });
  assert.deepEqual(previousPeriod("2026-11-01", "2026-11-15"), { dateFrom: "2026-10-01", dateTo: "2026-10-15" });
  assert.deepEqual(previousPeriod("2026-11-10", "2026-11-16"), { dateFrom: "2026-11-03", dateTo: "2026-11-09" });
});

test("metricDelta and formatDeltaPercent compute safe deltas, large ratios, and avoid divide-by-zero", () => {
  const up = metricDelta(150, 100);
  assert.deepEqual(up, { diff: 50, percent: 50, ratio: 1.5, direction: "up" });
  assert.equal(formatDeltaPercent(up), "+50%");

  const down = metricDelta(75, 100);
  assert.deepEqual(down, { diff: -25, percent: -25, ratio: 0.75, direction: "down" });
  assert.equal(formatDeltaPercent(down), "-25%");

  const decimal = metricDelta(112.5, 100);
  assert.equal(formatDeltaPercent(decimal), "+12,5%");

  const bigRevenue = metricDelta(18_225_000, 12_000);
  assert.equal(formatDeltaPercent(bigRevenue), "gấp 1.519 lần");

  const bigOrders = metricDelta(73, 1);
  assert.equal(formatDeltaPercent(bigOrders), "gấp 73 lần");

  const bigAov = metricDelta(249_658, 12_000);
  assert.equal(formatDeltaPercent(bigAov), "gấp 20,8 lần");

  const zeroPrev = metricDelta(50, 0);
  assert.deepEqual(zeroPrev, { diff: 50, percent: null, ratio: null, direction: "up" });
  assert.equal(formatDeltaPercent(zeroPrev), null);

  const flat = metricDelta(100, 100);
  assert.equal(formatDeltaPercent(flat), "0%");
});

const zero = { quantity: "0", value: "0" };
const row = {
  warehouseId: "w1",
  warehouseCode: "KHO-CP",
  warehouseName: "Kho Cà Phê",
  itemId: "i1",
  itemCode: "MO-CP",
  itemName: "Mật ong hoa cà phê",
  itemType: "MATERIAL",
  trackingMode: "LOT",
  unit: "kg",
  opening: { quantity: "24", value: "2400000" },
  closing: { quantity: "45", value: "4500000" },
  moves: {
    receipt: { quantity: "56", value: "5600000" },
    transferIn: { quantity: "5", value: "500000" },
    adjustmentIn: zero,
    issue: { quantity: "30", value: "3000000" },
    transferOut: { quantity: "10", value: "1000000" },
    adjustmentOut: zero,
    assetAssign: zero,
    assetReturn: zero,
    maintenanceOut: zero,
    maintenanceReturn: zero,
  },
  unpriced: false,
};

test("the answer shows every non-zero move with quantities, VND values, and report labels", () => {
  const lines = answerLines(row);
  assert.deepEqual(lines, [
    { label: "Tồn đầu kỳ", quantity: 24, value: 2400000 },
    { label: "Nhập kho", quantity: 56, value: 5600000 },
    { label: "Chuyển đến", quantity: 5, value: 500000 },
    { label: "Xuất kho", quantity: 30, value: 3000000 },
    { label: "Chuyển đi", quantity: 10, value: 1000000 },
    { label: "Tồn cuối kỳ", quantity: 45, value: 4500000 },
  ]);
  assert.equal(24 + 56 + 5 - 30 - 10, 45);
});

test("aggregateItemRows sums quantities and VND across warehouses for the same itemId", () => {
  const secondWarehouseRow = {
    ...row,
    warehouseId: "w2",
    warehouseCode: "KHO-NHAN",
    warehouseName: "Kho Nhãn",
    opening: { quantity: "6.5", value: "650000" },
    closing: { quantity: "10.5", value: "1050000" },
    moves: {
      ...row.moves,
      receipt: { quantity: "4", value: "400000" },
      transferIn: zero,
      issue: zero,
      transferOut: zero,
    },
    unpriced: true,
  };
  const agg = aggregateItemRows([row, secondWarehouseRow]);
  assert.equal(agg.summary.warehouseName, "Tất cả kho (2 kho)");
  assert.deepEqual(agg.summary.opening, { quantity: "30.5", value: "3050000" });
  assert.deepEqual(agg.summary.closing, { quantity: "55.5", value: "5550000" });
  assert.deepEqual(agg.summary.moves.receipt, { quantity: "60", value: "6000000" });
  assert.equal(agg.summary.unpriced, true);
  assert.equal(agg.warehouses.length, 2);

  assert.throws(() => aggregateItemRows([]));
  assert.throws(() => aggregateItemRows([row, { ...row, itemId: "other-item" }]));
});

test("topMovers aggregates by itemId, ranks by direction and metric, and clamps limit", () => {
  const rowW2SameItem = {
    ...row,
    warehouseId: "w2",
    warehouseName: "Kho Nhãn",
    moves: { ...row.moves, issue: { quantity: "20", value: "2000000" }, transferOut: zero },
    closing: { quantity: "15", value: "1500000" },
  };
  const item2 = {
    ...row,
    itemId: "i2",
    itemCode: "SAP",
    itemName: "Sáp ong",
    unit: "kg",
    opening: { quantity: "100", value: "1000000" },
    closing: { quantity: "90", value: "900000" },
    moves: { ...row.moves, receipt: zero, transferIn: zero, transferOut: zero, issue: { quantity: "60", value: "600000" } },
  };
  const idleItem = {
    ...row,
    itemId: "i3",
    itemCode: "VO-THUNG",
    itemName: "Vỏ thùng",
    opening: { quantity: "10", value: "100000" },
    closing: { quantity: "10", value: "100000" },
    moves: { ...row.moves, receipt: zero, transferIn: zero, transferOut: zero, issue: zero },
  };

  const byValue = topMovers([row, rowW2SameItem, item2, idleItem], { direction: "OUTBOUND", rankBy: "VALUE", limit: 20 });
  assert.equal(byValue.direction, "OUTBOUND");
  assert.equal(byValue.rankBy, "VALUE");
  assert.deepEqual(byValue.items.map((i) => i.itemId), ["i1", "i2"]);
  assert.equal(byValue.items[0].quantity, 50);
  assert.equal(byValue.items[0].value, 5000000);
  assert.equal(byValue.items[0].warehouseCount, 2);
  assert.equal(byValue.items[0].warehouseName, "2 kho");

  const byQty = topMovers([row, rowW2SameItem, item2, idleItem], { direction: "OUTBOUND", rankBy: "QUANTITY", limit: 1 });
  assert.deepEqual(byQty.items.map((i) => i.itemId), ["i2"]);
  assert.equal(byQty.items[0].quantity, 60);

  const closingByValue = topMovers([row, rowW2SameItem, item2, idleItem], { direction: "CLOSING", rankBy: "VALUE" });
  assert.deepEqual(closingByValue.items.map((i) => i.itemId), ["i1", "i2", "i3"]);
});

test("follow-up context label and recent question history helpers", () => {
  assert.equal(
    contextSummaryLabel({ ...baseFilters, warehouse: "Cà Phê" }),
    "Nhập – xuất – tồn · mật ong · Cà Phê · 01/11/2026 – 27/11/2026",
  );
  assert.equal(
    contextSummaryLabel({ ...baseFilters, item: null, allWarehouses: true, metric: "COST_SUMMARY" }),
    "Chi phí & nhập xuất · Toàn trang trại · 01/11/2026 – 27/11/2026",
  );

  let history = pushRecentQuestion([], "Câu 1");
  history = pushRecentQuestion(history, "Câu 2");
  history = pushRecentQuestion(history, "  câu 1  ");
  assert.deepEqual(history, ["câu 1", "Câu 2"]);
  for (let i = 3; i <= 7; i += 1) history = pushRecentQuestion(history, `Câu ${i}`);
  assert.equal(history.length, 5);
  assert.equal(history[0], "Câu 7");

  assert.deepEqual(parseRecentQuestions('["A"," ","B"]'), ["A", "B"]);
  assert.deepEqual(parseRecentQuestions("not-json"), []);
  assert.deepEqual(parseRecentQuestions(null), []);
});

test("filterExpiringLots matches 30-day window, excludes zero-stock & healthy lots, and sorts earliest first", () => {
  const today = "2026-12-06";
  const makeLot = (id, lotCode, expiryDate, quantityOnHand = "5") => ({
    id,
    quantityOnHand,
    item: { id: "i1", code: "THUOC", name: "Thuốc trị chí", unit: { name: "Gói", symbol: "gói" } },
    warehouse: { id: "w1", name: "Kho chính" },
    lot: expiryDate ? { id: `lot-${id}`, lotCode, supplierLotNumber: null, expiryDate } : null,
  });

  const result = filterExpiringLots(
    [
      makeLot("b1", "LOT-30", "2027-01-05"), // exactly day +30 -> excluded
      makeLot("b2", "LOT-29", "2027-01-04"), // day +29 -> included
      makeLot("b3", "LOT-00", "2026-12-06"), // today -> expiring (0 days)
      makeLot("b4", "LOT-EXP", "2026-12-01"), // expired (-5 days)
      makeLot("b5", "LOT-ZERO", "2026-12-02", "0"), // zero stock -> excluded
      makeLot("b6", "LOT-NOLOT", null),
    ],
    today,
    2,
  );
  assert.equal(result.expiredCount, 1);
  assert.equal(result.expiringCount, 2);
  assert.equal(result.totalMatching, 3);
  assert.deepEqual(result.items.map((x) => x.lotCode), ["LOT-EXP", "LOT-00"]);
  assert.equal(result.items[0].expired, true);
  assert.equal(result.items[0].daysRemaining, -5);
  assert.equal(result.items[1].expired, false);
  assert.equal(result.items[1].daysRemaining, 0);
});

test("sortOpenMaintenance deduplicates and orders IN_PROGRESS -> RECEIVED -> SCHEDULED", () => {
  const sorted = sortOpenMaintenance([
    { id: "m1", status: "SCHEDULED", expectedReturnAt: null, scheduledAt: "2026-12-10T00:00:00Z" },
    { id: "m2", status: "RECEIVED", expectedReturnAt: "2026-12-07T00:00:00Z", scheduledAt: null },
    { id: "m3", status: "IN_PROGRESS", expectedReturnAt: "2026-12-09T00:00:00Z", scheduledAt: null },
    { id: "m3", status: "IN_PROGRESS", expectedReturnAt: "2026-12-09T00:00:00Z", scheduledAt: null },
    { id: "m4", status: "IN_PROGRESS", expectedReturnAt: "2026-12-06T00:00:00Z", scheduledAt: null },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ["m4", "m3", "m2", "m1"]);
});

test("summarizePendingCod totals amounts and reports truncation", () => {
  const summary = summarizePendingCod([{ total: "150000" }, { total: "250000" }], 5);
  assert.deepEqual(summary, { count: 5, loadedCount: 2, totalAmount: 400000, truncated: true });
});

const W = "11111111-1111-4111-8111-111111111111";
const I = "22222222-2222-4222-8222-222222222222";

test("the report link round-trips for stock and charts tabs and rejects bad links", () => {
  const stockLink = { tab: "stock", farmId: "f1", dateFrom: "2026-11-01", dateTo: "2026-11-27", warehouseId: W, itemId: I };
  assert.deepEqual(parseReportLink(new URLSearchParams(reportLinkQuery(stockLink)), "f1"), stockLink);

  const allWarehouseStockLink = { tab: "stock", farmId: "f1", dateFrom: "2026-11-01", dateTo: "2026-11-27" };
  assert.deepEqual(parseReportLink(new URLSearchParams(reportLinkQuery(allWarehouseStockLink)), "f1"), allWarehouseStockLink);

  const chartsLink = { tab: "charts", farmId: "f1", dateFrom: "2026-11-01", dateTo: "2026-11-27", warehouseId: W };
  assert.deepEqual(parseReportLink(new URLSearchParams(reportLinkQuery(chartsLink)), "f1"), chartsLink);

  assert.equal(parseReportLink(new URLSearchParams(reportLinkQuery(stockLink)), "f2"), null);
  const bad = (overrides) => parseReportLink(new URLSearchParams({ tab: "stock", ...stockLink, ...overrides }), "f1");
  assert.equal(bad({ dateTo: "2026-02-30" }), null);
  assert.equal(bad({ dateFrom: "2026-11-28" }), null);
  assert.equal(bad({ dateFrom: "2025-01-01" }), null);
  assert.equal(bad({ warehouseId: "x" }), null);
  assert.equal(bad({ tab: "charts" }), null); // charts link cannot carry itemId
  assert.equal(bad({ tab: "other" }), null);
  assert.equal(parseReportLink(new URLSearchParams(""), "f1"), null);
});

test("the item filter keeps only the answered row, even when search would match several", () => {
  const other = { ...row, itemId: "i2", itemCode: "MO-NHAN", itemName: "Mật ong hoa nhãn" };
  const view = stockReportView([row, other], { search: "", itemType: "", itemId: "i1" });
  assert.deepEqual(view.groups.flatMap((g) => g.lines.map((l) => l.row.itemId)), ["i1"]);
  assert.equal(stockReportView([row, other], { search: "mật ong", itemType: "" }).groups[0].lines.length, 2);
});

test("rate limit, permission and AI outage get their own messages", () => {
  assert.match(questionErrorMessage({ status: 403 }), /không có quyền/);
  assert.match(questionErrorMessage({ status: 429 }), /10 câu mỗi phút/);
  assert.match(questionErrorMessage({ status: 503 }), /tạm thời/);
});

test("suggestedQuestions tailors up to 5 prompts to screen mode and role capabilities", () => {
  const reportFull = suggestedQuestions("reports", fullCaps);
  assert.equal(reportFull.length, 5);
  assert.ok(reportFull.some((q) => q.includes("Doanh thu")));

  const reportWh = suggestedQuestions("reports", warehouseOnlyCaps);
  assert.equal(reportWh.length, 5);
  assert.ok(reportWh.every((q) => !q.includes("Doanh thu")));

  const storePrompts = suggestedQuestions("store", storeOnlyCaps);
  assert.ok(storePrompts.length > 0 && storePrompts.length <= 5);
  assert.deepEqual(suggestedQuestions("store", warehouseOnlyCaps), []);
  assert.deepEqual(
    suggestedQuestions("store", { canManageWarehouse: false, canManageStore: true, isStoreFarm: false }),
    [],
  );
});

test("followUpSuggestions stays within 3 items and respects role capabilities", () => {
  const salesStoreOnly = followUpSuggestions({ ...baseFilters, metric: "SALES_SUMMARY", comparePrevious: true }, storeOnlyCaps);
  assert.equal(salesStoreOnly.length, 3);
  assert.ok(salesStoreOnly.every((q) => !q.includes("tồn kho")));

  const costWhOnly = followUpSuggestions({ ...baseFilters, metric: "COST_SUMMARY", comparePrevious: false }, warehouseOnlyCaps);
  assert.equal(costWhOnly.length, 3);
  assert.ok(costWhOnly.every((q) => !q.includes("Doanh thu")));

  const alertsWhOnly = followUpSuggestions({ ...baseFilters, metric: "FARM_ALERTS" }, warehouseOnlyCaps);
  assert.equal(alertsWhOnly.length, 3);
});
