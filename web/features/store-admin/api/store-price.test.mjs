import assert from "node:assert/strict";
import { test } from "node:test";
import { updateStoreVariantPrice } from "./store-admin.api.ts";

test("price updates send only the requested price to the dedicated endpoint", async () => {
  const calls = [];
  const request = async (...args) => { calls.push(args); return { data: {} }; };
  await updateStoreVariantPrice(request, "farm", "product", "variant", "150000");
  assert.deepEqual(calls, [["/store-admin/products/product/variants/variant/price", {
    method: "PATCH", params: { farmId: "farm" }, data: { price: "150000" },
  }]]);
});
