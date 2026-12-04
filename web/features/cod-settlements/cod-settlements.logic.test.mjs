import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COD_SETTLEMENT_STATUS_LABELS,
  canCancelCodSettlement,
  canReviewCodSettlement,
  codSettlementErrorMessage,
  filterSettlementOrders,
  formatCodMoney,
  formatSignedCodMoney,
  matchesSettlementOrderQuery,
  splitEligibleOrders,
  summarizeReconciliation,
  summarizeSelectedOrders,
} from "./cod-settlements.logic.ts";

test("splits eligible orders into today vs earlier", () => {
  const { todayOrders, earlierOrders } = splitEligibleOrders([
    {
      id: "1",
      code: "DH000001",
      warehouseId: "wh-1",
      warehouseName: "Kho 1",
      recipientName: "An",
      phone: "0901234567",
      total: "120000",
      completedAt: "2026-12-04T03:00:00Z",
      completedDateVn: "2026-12-04",
      isToday: true,
    },
    {
      id: "2",
      code: "DH000002",
      warehouseId: "wh-1",
      warehouseName: "Kho 1",
      recipientName: "Bình",
      phone: "0907654321",
      total: "80000",
      completedAt: "2026-12-03T10:00:00Z",
      completedDateVn: "2026-12-03",
      isToday: false,
    },
  ]);
  assert.deepEqual(todayOrders.map((o) => o.id), ["1"]);
  assert.deepEqual(earlierOrders.map((o) => o.id), ["2"]);
});

test("summarizes selected orders with exact BigInt sums and formats VND", () => {
  const orders = [
    { id: "a", total: "9007199254740991" },
    { id: "b", total: "2" },
    { id: "c", total: "50000" },
  ];
  const summary = summarizeSelectedOrders(orders, new Set(["a", "b"]));
  assert.equal(summary.count, 2);
  assert.equal(summary.totalAmount, "9007199254740993");
  assert.match(formatCodMoney(summary.totalAmount), /9\.007\.199\.254\.740\.993/);
  assert.equal(formatCodMoney("-10"), "—");
  assert.equal(COD_SETTLEMENT_STATUS_LABELS.PENDING_APPROVAL, "Chờ xác nhận");
});

test("maps COD settlement API errors to clear Vietnamese copy", () => {
  assert.match(
    codSettlementErrorMessage({
      status: 409,
      details: { code: "ORDER_ALREADY_IN_SETTLEMENT" },
    }),
    /nằm trong một phiếu kết toán COD khác/,
  );
  assert.match(
    codSettlementErrorMessage({
      status: 400,
      details: { code: "MIXED_WAREHOUSE_ORDERS" },
    }),
    /cùng một kho bán/,
  );
  assert.match(
    codSettlementErrorMessage({
      status: 403,
      message: "You cannot review your own COD settlement",
    }),
    /tự xác nhận phiếu/,
  );
  assert.match(
    codSettlementErrorMessage({
      status: 403,
      message: "This warehouse is not one of your assigned warehouses",
    }),
    /phạm vi kho bạn được phân công/,
  );
});

test("checks review and cancel permissions per status, role, and ownership", () => {
  const pending = { status: "PENDING_APPROVAL", shipperMemberId: "shipper-1" };
  const confirmed = { status: "CONFIRMED", shipperMemberId: "shipper-1" };

  assert.equal(
    canReviewCodSettlement(pending, { memberId: "mgr-1", canApprove: true, isFarmAdmin: false }),
    true,
  );
  assert.equal(
    canReviewCodSettlement(pending, { memberId: "shipper-1", canApprove: true, isFarmAdmin: false }),
    false,
  );
  assert.equal(
    canReviewCodSettlement(pending, { memberId: "shipper-1", canApprove: true, isFarmAdmin: true }),
    true,
  );
  assert.equal(
    canReviewCodSettlement(pending, { memberId: "mgr-1", canApprove: false, isFarmAdmin: false }),
    false,
  );
  assert.equal(
    canReviewCodSettlement(confirmed, { memberId: "mgr-1", canApprove: true, isFarmAdmin: true }),
    false,
  );

  assert.equal(canCancelCodSettlement(pending, { memberId: "shipper-1" }), true);
  assert.equal(canCancelCodSettlement(pending, { memberId: "mgr-1" }), false);
  assert.equal(canCancelCodSettlement(confirmed, { memberId: "shipper-1" }), false);
});

test("searches settlement orders by code, diacritic-insensitive name, phone, and formatted money", () => {
  const sampleOrders = [
    {
      id: "ord-1",
      code: "DH001918",
      recipientName: "Phạm Thu Hương",
      phone: "0938112204",
      status: "COMPLETED",
      total: "380000",
      amount: "380000",
      completedAt: "2026-12-04T02:00:00Z",
      codRemittedAt: null,
    },
    {
      id: "ord-2",
      code: "DH001919",
      recipientName: "Võ Quốc Bảo",
      phone: "0977223305",
      status: "COMPLETED",
      total: "1250000",
      amount: "1250000",
      completedAt: "2026-12-04T03:00:00Z",
      codRemittedAt: null,
    },
  ];

  assert.equal(matchesSettlementOrderQuery(sampleOrders[0], "1918"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[0], "thu huong"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[0], "093811"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[0], "380.000"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[0], "380,000 ₫"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[1], "1250000"), true);
  assert.equal(matchesSettlementOrderQuery(sampleOrders[1], "thu huong"), false);

  const checked = new Set(["ord-1"]);
  assert.deepEqual(
    filterSettlementOrders(sampleOrders, "", "all", checked).map((o) => o.id),
    ["ord-1", "ord-2"],
  );
  assert.deepEqual(
    filterSettlementOrders(sampleOrders, "", "checked", checked).map((o) => o.id),
    ["ord-1"],
  );
  assert.deepEqual(
    filterSettlementOrders(sampleOrders, "", "unchecked", checked).map((o) => o.id),
    ["ord-2"],
  );
  assert.deepEqual(
    filterSettlementOrders(sampleOrders, "quoc bao", "unchecked", checked).map((o) => o.id),
    ["ord-2"],
  );
});

test("summarizes reconciliation totals and signed difference accurately with BigInt", () => {
  const orders = [
    { id: "1", amount: "9007199254740991" },
    { id: "2", amount: "380000" },
  ];

  const none = summarizeReconciliation(orders, new Set());
  assert.equal(none.checkedCount, 0);
  assert.equal(none.uncheckedCount, 2);
  assert.equal(none.diffAmount, "-9007199255120991");
  assert.equal(none.isMatched, false);
  assert.match(formatSignedCodMoney("-380000"), /^-380\.000/);

  const partial = summarizeReconciliation(orders, new Set(["1"]));
  assert.equal(partial.checkedCount, 1);
  assert.equal(partial.checkedAmount, "9007199254740991");
  assert.equal(partial.uncheckedCount, 1);
  assert.equal(partial.uncheckedAmount, "380000");
  assert.equal(partial.diffAmount, "-380000");
  assert.equal(partial.isMatched, false);

  const full = summarizeReconciliation(orders, new Set(["1", "2"]));
  assert.equal(full.checkedCount, 2);
  assert.equal(full.uncheckedCount, 0);
  assert.equal(full.diffAmount, "0");
  assert.equal(full.isMatched, true);
  assert.match(formatSignedCodMoney(full.diffAmount), /^0/);
});

