import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../src/db/schema';
import { DatabaseService } from '../src/db/database.service';
import { CommerceService } from '../src/modules/commerce/commerce.service';
import { StoreOrdersService } from '../src/modules/store-orders/store-orders.service';
import { WarehousesService } from '../src/modules/warehouses/warehouses.service';
import { StockIssuesService } from '../src/modules/warehouses/stock-issues.service';
import { StockTransfersService } from '../src/modules/warehouses/stock-transfers.service';
import {
  StockReceiptHooks,
  StockTransferHooks,
} from '../src/modules/warehouses/stock-transfer-hooks';
import { StockReceiptsService } from '../src/modules/warehouses/stock-receipts.service';

export type OrderTestDb = NodePgDatabase<typeof schema>;

export async function seedOrders(db: OrderTestDb) {
  const ids = {
    farm: randomUUID(),
    otherFarm: randomUUID(),
    warehouse: randomUUID(),
    otherWarehouse: randomUUID(),
    location: randomUUID(),
    category: randomUUID(),
    unit: randomUUID(),
    customer: randomUUID(),
    otherCustomer: randomUUID(),
    staff: randomUUID(),
    shipper: randomUUID(),
    shipperMember: randomUUID(),
    admin: randomUUID(),
    member: randomUUID(),
    adminMember: randomUUID(),
    storeCategory: randomUUID(),
    product: randomUUID(),
    variant: randomUUID(),
    item: randomUUID(),
  };
  await db.insert(schema.farms).values([
    { id: ids.farm, code: ids.farm, name: 'Order tests' },
    { id: ids.otherFarm, code: ids.otherFarm, name: 'Other farm' },
  ]);
  await db.insert(schema.warehouses).values([
    { id: ids.warehouse, farmId: ids.farm, code: 'SALE', name: 'Sales' },
    { id: ids.otherWarehouse, farmId: ids.farm, code: 'OTHER', name: 'Other' },
  ]);
  await db.insert(schema.locations).values({
    id: ids.location,
    farmId: ids.farm,
    warehouseId: ids.warehouse,
    code: 'SALE',
    name: 'Sales shelf',
    type: 'WAREHOUSE',
  });
  await db.insert(schema.users).values(
    [ids.customer, ids.otherCustomer, ids.staff, ids.admin, ids.shipper].map(
      (id) => ({
        id,
        authProvider: 'CLERK',
        authProviderUserId: id,
        email: `${id}@orders.test`,
        fullName: 'Order customer',
      }),
    ),
  );
  await db.insert(schema.farmMembers).values([
    { id: ids.member, farmId: ids.farm, userId: ids.staff },
    { id: ids.adminMember, farmId: ids.farm, userId: ids.admin },
    { id: ids.shipperMember, farmId: ids.farm, userId: ids.shipper },
  ]);
  const roles = await db
    .insert(schema.roles)
    .values([
      { code: 'EMPLOYEE', name: 'Employee', scope: 'FARM' },
      { code: 'STORE_MANAGER', name: 'Store manager', scope: 'FARM' },
      { code: 'ADMIN', name: 'Admin', scope: 'SYSTEM' },
      { code: 'DELIVERY_STAFF', name: 'Delivery staff', scope: 'FARM' },
    ])
    .onConflictDoNothing()
    .returning();
  void roles;
  // Staff holds both store and warehouse-employee roles, like a small-farm worker.
  const [storeManagerRole] = await db
    .select()
    .from(schema.roles)
    .where(eq(schema.roles.code, 'STORE_MANAGER'));
  const [employeeRole] = await db
    .select()
    .from(schema.roles)
    .where(eq(schema.roles.code, 'EMPLOYEE'));
  const [adminRole] = await db
    .select()
    .from(schema.roles)
    .where(eq(schema.roles.code, 'ADMIN'));
  const [deliveryRole] = await db
    .select()
    .from(schema.roles)
    .where(eq(schema.roles.code, 'DELIVERY_STAFF'));
  await db.insert(schema.farmMemberRoles).values([
    { farmMemberId: ids.member, roleId: storeManagerRole.id },
    { farmMemberId: ids.member, roleId: employeeRole.id },
    { farmMemberId: ids.adminMember, roleId: adminRole.id },
    { farmMemberId: ids.shipperMember, roleId: deliveryRole.id },
  ]);
  // Staff works in the sales warehouse.
  await db
    .insert(schema.farmMemberWarehouses)
    .values({ farmMemberId: ids.member, warehouseId: ids.warehouse });
  await db
    .insert(schema.categories)
    .values({ id: ids.category, code: ids.category, name: 'Internal' });
  await db
    .insert(schema.units)
    .values({ id: ids.unit, code: `OR-${ids.unit.slice(0, 8)}`, name: 'Unit' });
  await db.insert(schema.items).values({
    id: ids.item,
    farmId: ids.farm,
    categoryId: ids.category,
    unitId: ids.unit,
    code: ids.item,
    name: 'Honey',
    itemType: 'MATERIAL',
    trackingMode: 'QUANTITY',
  });
  await db.insert(schema.inventoryBalances).values({
    farmId: ids.farm,
    warehouseId: ids.warehouse,
    itemId: ids.item,
    quantityOnHand: '10',
  });
  await db
    .insert(schema.storeCategories)
    .values({ id: ids.storeCategory, name: 'Honey', slug: ids.storeCategory });
  await db.insert(schema.storeProducts).values({
    id: ids.product,
    categoryId: ids.storeCategory,
    name: 'Mật ong',
    slug: ids.product,
    status: 'PUBLISHED',
  });
  await db.insert(schema.storeProductVariants).values({
    id: ids.variant,
    productId: ids.product,
    unitId: ids.unit,
    name: 'Chai 500ml',
    price: '185000',
    quantityStep: '0.125',
  });
  await db.insert(schema.storeVariantItems).values({
    variantId: ids.variant,
    farmId: ids.farm,
    itemId: ids.item,
  });
  await db.insert(schema.storeSettings).values({
    farmId: ids.farm,
    salesWarehouseId: ids.warehouse,
    salesEnabled: true,
    regions: ['NORTH', 'CENTRAL', 'SOUTH'],
  });
  const database = { db } as unknown as DatabaseService;
  const warehouseService = new WarehousesService(database);
  const commerce = new CommerceService(database);
  const hooks = new StockTransferHooks();
  const receiptHooks = new StockReceiptHooks();
  const service = new StoreOrdersService(
    database,
    commerce,
    warehouseService,
    hooks,
    receiptHooks,
  );
  const receipts = new StockReceiptsService(
    database,
    warehouseService,
    receiptHooks,
  );
  const issues = new StockIssuesService(database, warehouseService);
  const transfers = new StockTransfersService(
    database,
    warehouseService,
    hooks,
  );
  // Fixed fees so totals do not depend on what an admin saved in this database.
  await db
    .insert(schema.storeShippingFees)
    .values([
      { region: 'NORTH', fee: '40000' },
      { region: 'CENTRAL', fee: '20000' },
      { region: 'SOUTH', fee: '30000' },
    ])
    .onConflictDoUpdate({
      target: schema.storeShippingFees.region,
      set: { fee: sql`excluded.fee` },
    });
  const input = (quantity = 3) => ({
    idempotencyKey: randomUUID(),
    recipientName: 'Khách mua hàng',
    phone: '0901234567',
    address: 'Địa chỉ nhận hàng',
    region: 'SOUTH' as const,
    paymentMethod: 'COD' as const,
    items: [{ variantId: ids.variant, quantity }],
  });
  return {
    ids,
    database,
    service,
    issues,
    transfers,
    receipts,
    commerce,
    input,
  };
}

export const testBankAccount = {
  STORE_BANK_BIN: '970436',
  STORE_BANK_NAME: 'Vietcombank',
  STORE_BANK_ACCOUNT_NUMBER: '0011001234567',
  STORE_BANK_ACCOUNT_NAME: 'NUOI ONG TEST',
};

/** Sets env vars for the test and returns a restore function. */
export function withEnv(values: Record<string, string | undefined>) {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  const apply = (next: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(next))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  };
  apply(values);
  return () => apply(previous);
}

export async function cleanupOrders(
  db: OrderTestDb,
  ids: Awaited<ReturnType<typeof seedOrders>>['ids'],
) {
  const orders = db
    .select({ id: schema.storeOrders.id })
    .from(schema.storeOrders)
    .where(eq(schema.storeOrders.farmId, ids.farm));
  const issues = db
    .select({ id: schema.stockIssues.id })
    .from(schema.stockIssues)
    .where(eq(schema.stockIssues.farmId, ids.farm));
  await db
    .delete(schema.auditLogs)
    .where(eq(schema.auditLogs.farmId, ids.farm));
  await db
    .delete(schema.inventoryTransactions)
    .where(eq(schema.inventoryTransactions.farmId, ids.farm));
  await db
    .delete(schema.storeOrderItems)
    .where(inArray(schema.storeOrderItems.orderId, orders));
  // Orders and bank transactions reference each other; one statement deletes both.
  await db.execute(sql`
    WITH payments AS (
      DELETE FROM ${schema.paymentTransactions}
      WHERE ${schema.paymentTransactions.farmId} = ${ids.farm}
    )
    DELETE FROM ${schema.storeOrders} WHERE ${schema.storeOrders.farmId} = ${ids.farm}`);
  await db
    .delete(schema.stockIssueItems)
    .where(inArray(schema.stockIssueItems.stockIssueId, issues));
  await db
    .delete(schema.stockIssues)
    .where(eq(schema.stockIssues.farmId, ids.farm));
  await db
    .delete(schema.storeVariantItems)
    .where(inArray(schema.storeVariantItems.farmId, [ids.farm, ids.otherFarm]));
  await db
    .delete(schema.storeProductVariants)
    .where(eq(schema.storeProductVariants.productId, ids.product));
  await db
    .delete(schema.storeProducts)
    .where(eq(schema.storeProducts.id, ids.product));
  await db
    .delete(schema.storeCategories)
    .where(eq(schema.storeCategories.id, ids.storeCategory));
  await db
    .delete(schema.inventoryBalances)
    .where(eq(schema.inventoryBalances.farmId, ids.farm));
  await db
    .delete(schema.storeSettings)
    .where(inArray(schema.storeSettings.farmId, [ids.farm, ids.otherFarm]));
  await db.delete(schema.items).where(eq(schema.items.id, ids.item));
  await db
    .delete(schema.locations)
    .where(eq(schema.locations.id, ids.location));
  await db
    .delete(schema.farmMemberWarehouses)
    .where(eq(schema.farmMemberWarehouses.farmMemberId, ids.member));
  await db
    .delete(schema.warehouses)
    .where(eq(schema.warehouses.farmId, ids.farm));
  await db
    .delete(schema.farmMemberRoles)
    .where(
      inArray(schema.farmMemberRoles.farmMemberId, [
        ids.member,
        ids.adminMember,
        ids.shipperMember,
      ]),
    );
  await db
    .delete(schema.farmMembers)
    .where(eq(schema.farmMembers.farmId, ids.farm));
  await db
    .delete(schema.users)
    .where(
      inArray(schema.users.id, [
        ids.customer,
        ids.otherCustomer,
        ids.staff,
        ids.admin,
        ids.shipper,
      ]),
    );
  await db
    .delete(schema.stockDocumentCounters)
    .where(
      inArray(schema.stockDocumentCounters.farmId, [ids.farm, ids.otherFarm]),
    );
  await db
    .delete(schema.farms)
    .where(inArray(schema.farms.id, [ids.farm, ids.otherFarm]));
  await db
    .delete(schema.categories)
    .where(eq(schema.categories.id, ids.category));
  await db.delete(schema.units).where(eq(schema.units.id, ids.unit));
}
