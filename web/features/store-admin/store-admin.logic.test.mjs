import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canManageStore,
  isVndAmount,
  moveItem,
  salesStockState,
  summarizeSalesStock,
  slugify,
  storeAdminError,
  validateStoreImage,
} from "./store-admin.logic.ts";

test("slugify strips Vietnamese diacritics", () => {
  assert.equal(slugify("  Mật ong Hoa Nhãn 500ml! "), "mat-ong-hoa-nhan-500ml");
  assert.equal(slugify("Đường đỏ"), "duong-do");
});

test("validateStoreImage enforces type and size", () => {
  assert.equal(validateStoreImage({ type: "image/png", size: 10 }), null);
  assert.match(validateStoreImage({ type: "image/gif", size: 10 }), /JPEG/);
  assert.match(
    validateStoreImage({ type: "image/webp", size: 10 * 1024 * 1024 + 1 }),
    /10MB/,
  );
});

test("moveItem swaps neighbours and ignores out-of-range moves", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], 2, 1), ["a", "c", "b"]);
  assert.deepEqual(moveItem(["a", "b"], 0, -1), ["a", "b"]);
});

test("canManageStore and storeAdminError", () => {
  assert.equal(canManageStore(["FARM_OWNER"]), true);
  assert.equal(canManageStore(["STAFF"]), false);
  assert.match(storeAdminError({ status: 409, message: "x" }), /Slug/);
  const invalidProduct = storeAdminError({ status: 400, message: "bad" });
  assert.match(invalidProduct, /Thông tin sản phẩm chưa hợp lệ/);
  assert.doesNotMatch(invalidProduct, /bad/);
  assert.match(storeAdminError(new Error("x")), /thử lại/);
});

test("isVndAmount accepts whole non-negative VND only", () => {
  assert.equal(isVndAmount("0"), true);
  assert.equal(isVndAmount("30000"), true);
  assert.equal(isVndAmount("9007199254740991"), true);
  assert.equal(isVndAmount("9007199254740992"), false);
  assert.equal(isVndAmount("030000"), false);
  assert.equal(isVndAmount("-1"), false);
  assert.equal(isVndAmount("1.5"), false);
  assert.equal(isVndAmount(""), false);
});

test("sales stock state and summary", () => {
  const rows = [
    { saleable: true, available: "3.000", held: "0" },
    { saleable: true, available: "0", held: "2" },
    { saleable: false, available: "5", held: "0" },
  ];
  assert.deepEqual(rows.map(salesStockState), ["ON", "OUT", "OFF"]);
  assert.deepEqual(summarizeSalesStock(rows), {
    total: 3,
    ON: 1,
    OUT: 1,
    OFF: 1,
    held: 1,
  });
});
