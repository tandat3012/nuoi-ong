import assert from "node:assert/strict";
import { test } from "node:test";
import { STOREFRONT_CONFIG } from "./storefront-config.ts";

// Mirrors the 4 seeded categories with PUBLISHED products in api/scripts/seed-storefront.ts.
const SEEDED_CATEGORY_SLUGS = new Set(["thiet-bi", "dung-cu", "vat-tu", "bao-bi"]);

function extractCategorySlug(href) {
  const url = new URL(href, "https://mocong.local");
  return url.pathname === "/products" ? url.searchParams.get("category") : null;
}

test("all storefront navigation and promotion category links target seeded catalog categories", () => {
  const categoryHrefs = [
    ...STOREFRONT_CONFIG.navigation.map((item) => item.href),
    ...STOREFRONT_CONFIG.promotions.items.map((item) => item.action.href),
  ];

  const foundSlugs = new Set();
  for (const href of categoryHrefs) {
    const slug = extractCategorySlug(href);
    if (!slug) continue;
    assert.ok(
      SEEDED_CATEGORY_SLUGS.has(slug),
      `Unexpected storefront category slug "${slug}" in ${href}`,
    );
    assert.ok(
      Object.hasOwn(STOREFRONT_CONFIG.categories.presentationBySlug, slug),
      `Missing presentation metadata for slug "${slug}"`,
    );
    foundSlugs.add(slug);
  }

  for (const slug of SEEDED_CATEGORY_SLUGS) {
    assert.ok(
      foundSlugs.has(slug),
      `Seeded category "${slug}" should be reachable from storefront navigation`,
    );
  }
});
