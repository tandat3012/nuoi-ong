import assert from "node:assert/strict";
import { test } from "node:test";
import {
  beginOrderAttempt,
  canCompleteOrder,
  canConfirmOrder,
  canCustomerCancel,
  canShipOrder,
  canStaffCancel,
  canMarkPaid,
  canRemitCod,
  needsRefund,
  canStaffCancelDetail,
  confirmErrorMessage,
  isDefiniteOrderFailure,
  canonicalOrderPayload,
  formatOrderMoney,
  loadOrderAttempt,
  orderErrorMessage,
  parseOrderAttemptPayload,
  updateOrderAttempt,
  filterOrdersByLookupQuery,
  normalizeOrderLookupQuery,
  resolveOrderProgressStep,
} from "./order.logic.ts";

function memoryStorage() {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

const order = (patch = {}) => ({
  status: "PENDING",
  paymentStatus: "UNPAID",
  paymentMethod: "COD",
  ...patch,
});

test("order cancellation rules match V1 transitions", () => {
  assert.equal(canCustomerCancel(order()), true);
  assert.equal(canCustomerCancel(order({ status: "CONFIRMED" })), false);
  assert.equal(canCustomerCancel(order({ paymentStatus: "PAID" })), false);
  assert.equal(canStaffCancel(order({ status: "CONFIRMED" })), true);
  assert.equal(canStaffCancel(order({ status: "SHIPPING" })), false);
  // Staff cancel a paid order too, recording the manual refund.
  assert.equal(canStaffCancel(order({ paymentStatus: "PAID" })), true);
  assert.equal(needsRefund(order({ paymentStatus: "PAID", refundedAt: null })), true);
  assert.equal(needsRefund(order()), false);
});

test("reconcile only unpaid bank transfers and receive COD cash once", () => {
  assert.equal(canMarkPaid(order({ paymentMethod: "BANK_TRANSFER" })), true);
  assert.equal(canMarkPaid(order()), false);
  assert.equal(
    canMarkPaid(order({ paymentMethod: "BANK_TRANSFER", status: "CANCELLED" })),
    false,
  );
  assert.equal(canRemitCod(order({ status: "COMPLETED", codRemittedAt: null })), true);
  assert.equal(
    canRemitCod(order({ status: "COMPLETED", codRemittedAt: null, codSettlementId: "stl-1" })),
    false,
  );
  assert.equal(
    canRemitCod(order({ status: "COMPLETED", codRemittedAt: "2026-11-06T00:00:00Z" })),
    false,
  );
  assert.equal(
    canRemitCod(order({ status: "COMPLETED", paymentMethod: "BANK_TRANSFER" })),
    false,
  );
  assert.match(
    orderErrorMessage({ status: 409, details: { code: "ORDER_IN_COD_SETTLEMENT" } }),
    /phiếu kết toán COD/,
  );
  assert.match(
    orderErrorMessage({ status: 409, details: { code: "SHIPPING_REQUIRES_HANDOVER" } }),
    /bàn giao khẩn cấp/,
  );
});

test("only paid bank transfers can complete; COD completion remains available", () => {
  const detail = (patch = {}) => ({
    order: order({ status: "SHIPPING", ...patch }),
  });
  assert.equal(canCompleteOrder(detail()), true);
  assert.equal(
    canCompleteOrder(detail({ paymentMethod: "BANK_TRANSFER" })),
    false,
  );
  assert.equal(
    canCompleteOrder(
      detail({ paymentMethod: "BANK_TRANSFER", paymentStatus: "PAID" }),
    ),
    true,
  );
});

test("shipping and staff cancellation wait for linked issue state", () => {
  const detail = (issueStatus) => ({
    order: order({ status: "CONFIRMED" }),
    stockIssue: issueStatus ? { status: issueStatus } : null,
  });
  assert.equal(canShipOrder(detail("DRAFT")), false);
  assert.equal(canShipOrder(detail("CONFIRMED")), true);
  assert.equal(
    canShipOrder({
      ...detail("CONFIRMED"),
      order: order({ status: "CONFIRMED", paymentMethod: "BANK_TRANSFER" }),
    }),
    false,
  );
  assert.equal(canStaffCancelDetail(detail("CONFIRMED")), false);
  assert.equal(canStaffCancelDetail(detail("DRAFT")), true);
});

test("money formatting keeps whole-VND aggregates exact beyond Number safe range", () => {
  assert.match(
    formatOrderMoney("9007199254740993"),
    /9\.007\.199\.254\.740\.993/,
  );
  assert.equal(formatOrderMoney("1.5"), "—");
});

test("only definite domain responses release an uncertain idempotency attempt", () => {
  for (const status of [400, 404, 409, 422])
    assert.equal(isDefiniteOrderFailure(status), true);
  for (const status of [0, 401, 403, 408, 429, 500, 503])
    assert.equal(isDefiniteOrderFailure(status), false);
});

test("canonical payload ignores whitespace and item order", () => {
  const one = canonicalOrderPayload({
    recipientName: " Mai ",
    phone: " 0912 ",
    address: " A ",
    paymentMethod: "COD",
    items: [
      { variantId: "b", quantity: 2, expectedUnitPrice: "200" },
      { variantId: "a", quantity: 1, expectedUnitPrice: "100" },
    ],
  });
  const two = canonicalOrderPayload({
    recipientName: "Mai",
    phone: "0912",
    address: "A",
    paymentMethod: "COD",
    items: [
      { variantId: "a", quantity: 1, expectedUnitPrice: "100" },
      { variantId: "b", quantity: 2, expectedUnitPrice: "200" },
    ],
  });
  assert.equal(one, two);
});

test("saved payloads are validated before restoring or retrying", () => {
  const payload = canonicalOrderPayload({
    recipientName: "Mai",
    phone: "0912",
    address: "A",
    region: "SOUTH",
    paymentMethod: "COD",
    items: [{ variantId: "variant", quantity: 1, expectedUnitPrice: "0" }],
  });
  assert.equal(parseOrderAttemptPayload(payload)?.items[0].quantity, 1);
  assert.equal(parseOrderAttemptPayload('{"items":[{"quantity":1}]}'), null);
  // Attempts saved before checkout asked for a region cannot be retried as-is.
  assert.equal(
    parseOrderAttemptPayload(payload.replace('"region":"SOUTH",', "")),
    null,
  );
  const withFee = canonicalOrderPayload({
    recipientName: "Mai",
    phone: "0912",
    address: "A",
    region: "SOUTH",
    paymentMethod: "COD",
    expectedShippingFee: "30000",
    items: [{ variantId: "variant", quantity: 1, expectedUnitPrice: "0" }],
  });
  assert.equal(parseOrderAttemptPayload(withFee)?.expectedShippingFee, "30000");
  assert.equal(
    parseOrderAttemptPayload(withFee.replace('"30000"', '"-1"')),
    null,
  );
});

test("the same pending payload reuses its key; uncertain changed payloads are blocked", () => {
  const storage = memoryStorage();
  const first = beginOrderAttempt(
    storage,
    "user-1",
    "payload-a",
    () => "key-1",
  );
  const retry = beginOrderAttempt(
    storage,
    "user-1",
    "payload-a",
    () => "key-2",
  );
  assert.equal(retry.key, first.key);
  assert.throws(
    () => beginOrderAttempt(storage, "user-1", "payload-b", () => "key-3"),
    { code: "UNRESOLVED_ATTEMPT" },
  );
  updateOrderAttempt(storage, "user-1", first, "failed");
  assert.equal(
    beginOrderAttempt(storage, "user-1", "payload-b", () => "key-3").key,
    "key-3",
  );
  assert.equal(loadOrderAttempt(storage, "user-1")?.payload, "payload-b");
  const succeeded = beginOrderAttempt(
    storage,
    "user-1",
    "payload-b",
    () => "key-4",
  );
  updateOrderAttempt(storage, "user-1", succeeded, "succeeded", "order-1");
  assert.equal(
    beginOrderAttempt(storage, "user-1", "payload-b", () => "key-5").key,
    "key-5",
  );
});

test("explains server validation errors per field instead of a generic message", () => {
  const badRequest = (message) => ({
    status: 400,
    details: { statusCode: 400, message, error: "Bad Request" },
  });
  const phone = orderErrorMessage(
    badRequest(["phone must match /^\\+?[\\d ()-]+$/ regular expression"]),
  );
  assert.match(phone, /Số điện thoại/);
  const both = orderErrorMessage(
    badRequest([
      "address must be longer than or equal to 5 characters",
      "items.0.quantity must not be greater than 10000",
    ]),
  );
  assert.match(both, /Địa chỉ/);
  assert.match(both, /Giỏ hàng/);
  assert.match(orderErrorMessage(badRequest("Duplicate variant")), /bị lặp/);
  assert.match(
    orderErrorMessage(badRequest(["property foo should not exist"])),
    /Yêu cầu chưa được chấp nhận/,
  );
});

test("lets staff re-confirm a PREPARING order only once its transfers are settled", () => {
  const detail = (status, transfers) => ({
    order: { status },
    replenishments: transfers.map((transferStatus, index) => ({
      id: String(index),
      status: transferStatus,
    })),
  });
  assert.equal(canConfirmOrder(detail("PENDING", [])), true);
  assert.equal(
    canConfirmOrder(detail("PREPARING", ["CONFIRMED", "PENDING_APPROVAL"])),
    false,
  );
  // Dispatched but not yet received by the sales warehouse.
  assert.equal(canConfirmOrder(detail("PREPARING", ["IN_TRANSIT"])), false);
  assert.equal(canConfirmOrder(detail("PREPARING", ["CONFIRMED"])), true);
  assert.equal(canConfirmOrder(detail("CONFIRMED", [])), false);
  assert.equal(canStaffCancel({ status: "PREPARING", paymentStatus: "UNPAID" }), true);
});

test("tells farm staff why they cannot check out", () => {
  assert.match(
    orderErrorMessage({
      status: 403,
      message: "Only customer accounts can place storefront orders",
    }),
    /nhân viên trang trại không thể đặt hàng/,
  );
  assert.match(
    orderErrorMessage({ status: 403, message: "Forbidden resource" }),
    /không có quyền/,
  );
});

test("tells staff to transfer stock into the sales warehouse when confirming falls short", () => {
  const short = {
    status: 409,
    message: "Không đủ hàng cho Mật ong — Chai.",
    details: { code: "INSUFFICIENT_STOCK", message: "Không đủ hàng cho Mật ong — Chai." },
  };
  assert.match(confirmErrorMessage(short), /^Không đủ hàng cho Mật ong — Chai\. .*chuyển kho sang kho bán/);
  // A body without a message never shows axios' English fallback.
  assert.match(
    confirmErrorMessage({
      status: 409,
      message: "Request failed with status code 409",
      details: { code: "INSUFFICIENT_STOCK" },
    }),
    /^Kho bán không đủ hàng\. /,
  );
  // Other failures keep the shared order messages.
  assert.equal(
    confirmErrorMessage({ status: 409, details: { code: "ORDER_CANCEL_NOT_ALLOWED" } }),
    "Đơn hàng không còn ở trạng thái được phép hủy.",
  );
});

test("filters orders by code, recipient or phone and resolves 4-step tracking progress", () => {
  const sampleOrders = [
    {
      id: "ord-1",
      code: "DH000012",
      recipientName: "Nguyễn Văn An",
      phone: "0912345678",
    },
    {
      id: "ord-2",
      code: "DH000015",
      recipientName: "Trần Thị Bình",
      phone: "0988777666",
    },
  ];
  assert.equal(normalizeOrderLookupQuery("  #DH000012 "), "dh000012");
  assert.deepEqual(
    filterOrdersByLookupQuery(sampleOrders, "#DH000012").map((o) => o.id),
    ["ord-1"],
  );
  assert.deepEqual(
    filterOrdersByLookupQuery(sampleOrders, "0988").map((o) => o.id),
    ["ord-2"],
  );
  assert.equal(resolveOrderProgressStep("CONFIRMED").activeStep, 2);
  assert.equal(resolveOrderProgressStep("COMPLETED").activeStep, 4);
  assert.equal(resolveOrderProgressStep("CANCELLED").isTerminalAlert, true);
});
