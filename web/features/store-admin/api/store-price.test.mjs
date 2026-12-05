import assert from "node:assert/strict";
import { test } from "node:test";
import {
  saveStoreVariant,
  searchStoreItems,
  updateStoreVariantPrice,
} from "./store-admin.api.ts";

test("price updates send only the requested price to the dedicated endpoint", async () => {
  const calls = [];
  const request = async (...args) => { calls.push(args); return { data: {} }; };
  await updateStoreVariantPrice(request, "farm", "product", "variant", "150000");
  assert.deepEqual(calls, [["/store-admin/products/product/variants/variant/price", {
    method: "PATCH", params: { farmId: "farm" }, data: { price: "150000" },
  }]]);
});

test("saveStoreVariant forwards imageId (UUID or null) when updating a variant", async () => {
  const calls = [];
  const request = async (...args) => { calls.push(args); return { data: {} }; };
  const imageId = "11111111-1111-4111-8111-111111111111";
  await saveStoreVariant(
    request,
    "farm",
    "product",
    { name: "Chai 500ml", price: "150000", quantityStep: "1", active: true, imageId },
    "variant",
  );
  await saveStoreVariant(
    request,
    "farm",
    "product",
    { name: "Chai 500ml", price: "150000", quantityStep: "1", active: true, imageId: null },
    "variant",
  );
  assert.deepEqual(calls, [
    [
      "/store-admin/products/product/variants/variant",
      {
        method: "PATCH",
        params: { farmId: "farm" },
        data: { name: "Chai 500ml", price: "150000", quantityStep: "1", active: true, imageId },
      },
    ],
    [
      "/store-admin/products/product/variants/variant",
      {
        method: "PATCH",
        params: { farmId: "farm" },
        data: { name: "Chai 500ml", price: "150000", quantityStep: "1", active: true, imageId: null },
      },
    ],
  ]);
});

test("searchStoreItems forwards unit, variant, excludeMapped and pagination params", async () => {
  const calls = [];
  const request = async (...args) => { calls.push(args); return { data: [], total: 0 }; };
  await searchStoreItems(request, "farm", "  mat ong ", {
    unitId: "unit-1",
    variantId: "var-1",
    excludeMapped: true,
    page: 2,
    pageSize: 20,
  });
  assert.deepEqual(calls, [
    [
      "/store-admin/items",
      {
        params: {
          farmId: "farm",
          search: "mat ong",
          unitId: "unit-1",
          variantId: "var-1",
          excludeMapped: "true",
          page: 2,
          pageSize: 20,
        },
      },
    ],
  ]);
});
