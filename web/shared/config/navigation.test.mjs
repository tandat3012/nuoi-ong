import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findNavigationItem, isNavigationItemAllowed, isNavigationItemVisible, primaryNavigationSections } from './navigation.ts';
import { isBackOfficePath } from './protected-routes.ts';

const item = (href) =>
  primaryNavigationSections.flatMap((s) => s.items).find((i) => i.href === href);
const access = (overrides = {}) => ({
  canManageFarm: true,
  canManageWarehouse: true,
  canManageStore: true,
  canDeliver: true,
  canAccessCodSettlements: true,
  canAccessFarmArea: true,
  canAccessRestock: true,
  canAccessMasterData: true,
  canViewHistory: true,
  isStoreFarm: true,
  ...overrides,
});

test('order screens are hidden on farms that do not sell online; products stay for setup', () => {
  for (const href of ['/store-orders', '/store-payments', '/store-reports']) {
    assert.equal(isNavigationItemVisible(item(href), access()), true, href);
    assert.equal(isNavigationItemVisible(item(href), access({ isStoreFarm: false })), false, href);
  }
  for (const href of ['/store-products', '/inventory'])
    assert.equal(isNavigationItemVisible(item(href), access({ isStoreFarm: false })), true, href);
});

test('store screens need a store role; farm-area screens hide from store-only managers', () => {
  const storeOnly = access({ canManageFarm: false, canAccessFarmArea: false, canAccessMasterData: false });
  // Store managers restock the sales warehouse through ordinary receipts.
  for (const href of ['/receipts', '/transfers'])
    assert.equal(isNavigationItemVisible(item(href), storeOnly), true, href);
  for (const href of ['/store-products', '/store-orders', '/store-reports'])
    assert.equal(isNavigationItemVisible(item(href), storeOnly), true, href);
  for (const href of ['/inventory', '/issues', '/assets', '/materials', '/catalog', '/personnel'])
    assert.equal(isNavigationItemVisible(item(href), storeOnly), false, href);
  assert.equal(isNavigationItemVisible(item('/store-orders'), access({ canManageStore: false })), false);
});

test('direct routes resolve to their navigation item', () => {
  assert.equal(findNavigationItem('/receipts/abc')?.href, '/receipts');
  assert.equal(findNavigationItem('/receipts-x'), undefined);
  assert.equal(findNavigationItem('/dashboard'), undefined);
  assert.equal(isNavigationItemAllowed(item('/store-orders'), access({ isStoreFarm: false })), true);
});

test('delivery staff see only the delivery and COD settlement screens of the store section', () => {
  const shipper = access({ canManageFarm: false, canManageStore: false, canAccessFarmArea: false, canAccessRestock: false, canAccessMasterData: false, canViewHistory: false });
  assert.equal(isNavigationItemVisible(item('/deliveries'), shipper), true);
  assert.equal(isNavigationItemVisible(item('/cod-settlements'), shipper), true);
  assert.equal(isNavigationItemVisible(item('/deliveries'), { ...shipper, isStoreFarm: false }), false);
  assert.equal(isNavigationItemVisible(item('/cod-settlements'), { ...shipper, isStoreFarm: false }), false);
  for (const href of ['/store-orders', '/store-products', '/inventory'])
    assert.equal(isNavigationItemVisible(item(href), shipper), false, href);
  assert.equal(isNavigationItemVisible(item('/deliveries'), access({ canDeliver: false })), false);
  assert.equal(isNavigationItemVisible(item('/cod-settlements'), access({ canAccessCodSettlements: false })), false);
});

test('the reports page is for farm admins and warehouse managers only', () => {
  const reports = item('/reports');
  assert.equal(isBackOfficePath('/reports'), true);
  assert.equal(isNavigationItemVisible(reports, access({ isStoreFarm: false })), true);
  assert.equal(isNavigationItemVisible(reports, access({ canManageWarehouse: false })), false);
});

test('maintenance staff keep farm-area screens but not materials, warehouses or catalog', () => {
  const maintenance = access({ canManageFarm: false, canManageWarehouse: false, canAccessMasterData: false });
  for (const href of ['/materials', '/warehouses', '/catalog'])
    assert.equal(isNavigationItemAllowed(item(href), maintenance), false, href);
  for (const href of ['/assets', '/maintenance', '/requests'])
    assert.equal(isNavigationItemAllowed(item(href), maintenance), true, href);
});
