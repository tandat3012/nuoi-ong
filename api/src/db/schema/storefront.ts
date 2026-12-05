import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
  assets,
  farms,
  farmMembers,
  items,
  stockIssues,
  stockReceipts,
  stockTransfers,
  units,
  users,
  warehouses,
} from './schema';

export const storeProductStatus = pgEnum('store_product_status', [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
]);

export const storeRegion = pgEnum('store_region', [
  'NORTH',
  'CENTRAL',
  'SOUTH',
]);

// One row per farm that sells online; the store itself is shared by every farm.
export const storeSettings = pgTable(
  'store_settings',
  {
    farmId: uuid('farm_id')
      .primaryKey()
      .references(() => farms.id, { onDelete: 'restrict' }),
    salesWarehouseId: uuid('sales_warehouse_id'),
    salesEnabled: boolean('sales_enabled').default(false).notNull(),
    regions: storeRegion()
      .array()
      .default(sql`'{}'`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_settings_sales_warehouse').on(table.salesWarehouseId),
    foreignKey({
      columns: [table.salesWarehouseId, table.farmId],
      foreignColumns: [warehouses.id, warehouses.farmId],
      name: 'fk_store_settings_sales_warehouse_farm',
    }).onDelete('restrict'),
    check(
      'ck_store_settings_enabled',
      sql`NOT ${table.salesEnabled} OR (${table.salesWarehouseId} IS NOT NULL AND cardinality(${table.regions}) > 0)`,
    ),
  ],
);

// Store-wide delivery fee per region; checkout copies it into store_orders.shipping_fee.
export const storeShippingFees = pgTable(
  'store_shipping_fees',
  {
    region: storeRegion().primaryKey(),
    fee: numeric({ precision: 18, scale: 0 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'ck_store_shipping_fees_fee',
      sql`${table.fee} >= 0 AND ${table.fee} <= 9007199254740991`,
    ),
  ],
).enableRLS();

export const storeOrderStatus = pgEnum('store_order_status', [
  'PENDING',
  // Confirmed by staff but waiting for top-up transfers into the sales warehouse.
  'PREPARING',
  'CONFIRMED',
  'SHIPPING',
  'COMPLETED',
  'CANCELLED',
  // Delivery failed for good: goods on their way back, a return receipt waits.
  'RETURNING',
  // The warehouse confirmed the return receipt; stock is back.
  'RETURNED',
]);
export const storePaymentMethod = pgEnum('store_payment_method', [
  'COD',
  'BANK_TRANSFER',
]);
export const storePaymentStatus = pgEnum('store_payment_status', [
  'UNPAID',
  'PAID',
]);
export const codSettlementStatus = pgEnum('cod_settlement_status', [
  'PENDING_APPROVAL',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED',
]);

export const storeOrders = pgTable(
  'store_orders',
  {
    id: uuid().defaultRandom().primaryKey(),
    orderNumber: integer('order_number').generatedAlwaysAsIdentity().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    farmId: uuid('farm_id')
      .notNull()
      .references(() => farms.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    recipientName: varchar('recipient_name', { length: 255 }).notNull(),
    phone: varchar({ length: 30 }).notNull(),
    address: text().notNull(),
    // Delivery region chosen at checkout; NULL on orders placed before regions existed.
    region: storeRegion(),
    note: text(),
    paymentMethod: storePaymentMethod('payment_method').notNull(),
    paymentStatus: storePaymentStatus('payment_status')
      .default('UNPAID')
      .notNull(),
    status: storeOrderStatus().default('PENDING').notNull(),
    subtotal: numeric({ precision: 18, scale: 0 }).notNull(),
    shippingFee: numeric('shipping_fee', { precision: 18, scale: 0 })
      .default('0')
      .notNull(),
    total: numeric({ precision: 18, scale: 0 }).notNull(),
    stockIssueId: uuid('stock_issue_id').references(() => stockIssues.id, {
      onDelete: 'restrict',
    }),
    cancelReason: text('cancel_reason'),
    idempotencyKey: uuid('idempotency_key').notNull(),
    requestFingerprint: text('request_fingerprint').notNull(),
    confirmedAt: timestamp('confirmed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    shippedAt: timestamp('shipped_at', { withTimezone: true, mode: 'string' }),
    completedAt: timestamp('completed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    cancelledAt: timestamp('cancelled_at', {
      withTimezone: true,
      mode: 'string',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true, mode: 'string' }),
    paidByMemberId: uuid('paid_by_member_id').references(() => farmMembers.id, {
      onDelete: 'restrict',
    }),
    // Set when a verified bank transaction paid the order instead of a staff member.
    paymentTransactionId: uuid('payment_transaction_id').references(
      (): AnyPgColumn => paymentTransactions.id,
      { onDelete: 'restrict' },
    ),
    handledByMemberId: uuid('handled_by_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    // A store manager received the COD cash from the shipper.
    codRemittedAt: timestamp('cod_remitted_at', {
      withTimezone: true,
      mode: 'string',
    }),
    codRemittedByMemberId: uuid('cod_remitted_by_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    // Manual refund of a paid order that was cancelled or returned.
    refundAmount: numeric('refund_amount', { precision: 18, scale: 0 }),
    refundReference: text('refund_reference'),
    refundedAt: timestamp('refunded_at', {
      withTimezone: true,
      mode: 'string',
    }),
    refundedByMemberId: uuid('refunded_by_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    // Stock receipt bringing a failed delivery back into the sales warehouse.
    returnReceiptId: uuid('return_receipt_id').references(
      () => stockReceipts.id,
      { onDelete: 'restrict' },
    ),
    // Who took the order out for delivery; kept on COMPLETED, cleared when returned.
    shipperMemberId: uuid('shipper_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    // Set while included in a pending or confirmed daily COD settlement; cleared on reject/cancel.
    codSettlementId: uuid('cod_settlement_id').references(
      (): AnyPgColumn => codSettlements.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_orders_number').on(table.orderNumber),
    unique('uq_store_orders_idempotency').on(
      table.userId,
      table.idempotencyKey,
    ),
    unique('uq_store_orders_stock_issue').on(table.stockIssueId),
    unique('uq_store_orders_payment_transaction').on(
      table.paymentTransactionId,
    ),
    unique('uq_store_orders_return_receipt').on(table.returnReceiptId),
    index('idx_store_orders_status_created').on(
      table.farmId,
      table.status,
      table.createdAt.desc(),
      table.id,
    ),
    index('idx_store_orders_user_created').on(
      table.userId,
      table.createdAt.desc(),
      table.id,
    ),
    index('idx_store_orders_completed').on(table.farmId, table.completedAt),
    index('idx_store_orders_cod_settlement').on(table.codSettlementId),
    check(
      'ck_store_orders_money',
      sql`${table.subtotal} >= 0 AND ${table.shippingFee} >= 0 AND ${table.total} = ${table.subtotal} + ${table.shippingFee} AND ${table.total} <= 9007199254740991`,
    ),
    check(
      'ck_store_orders_recipient',
      sql`length(trim(${table.recipientName})) > 0 AND length(trim(${table.phone})) > 0 AND length(trim(${table.address})) > 0`,
    ),
    check(
      'ck_store_orders_payment',
      sql`(${table.paymentStatus} = 'UNPAID' AND ${table.paidAt} IS NULL AND ${table.paidByMemberId} IS NULL AND ${table.paymentTransactionId} IS NULL) OR (${table.paymentStatus} = 'PAID' AND ${table.paidAt} IS NOT NULL AND (${table.paidByMemberId} IS NOT NULL OR ${table.paymentTransactionId} IS NOT NULL))`,
    ),
    check(
      'ck_store_orders_cod_remit',
      sql`(${table.codRemittedAt} IS NULL) = (${table.codRemittedByMemberId} IS NULL) AND (${table.codRemittedAt} IS NULL OR (${table.paymentMethod} = 'COD' AND ${table.status} = 'COMPLETED'))`,
    ),
    check(
      'ck_store_orders_refund',
      sql`(${table.refundedAt} IS NULL AND ${table.refundAmount} IS NULL AND ${table.refundReference} IS NULL AND ${table.refundedByMemberId} IS NULL) OR (${table.refundedAt} IS NOT NULL AND ${table.refundedByMemberId} IS NOT NULL AND ${table.paymentStatus} = 'PAID' AND ${table.status}::text IN ('CANCELLED', 'RETURNED') AND ${table.refundAmount} > 0 AND ${table.refundAmount} <= ${table.total} AND length(trim(${table.refundReference})) > 0)`,
    ),
    check(
      'ck_store_orders_shipper',
      sql`${table.status} <> 'SHIPPING' OR ${table.shipperMemberId} IS NOT NULL`,
    ),
    check(
      'ck_store_orders_status_fields',
      sql`
    (${table.status} <> 'PENDING' OR ${table.stockIssueId} IS NULL)
    AND (${table.status} NOT IN ('CONFIRMED', 'SHIPPING', 'COMPLETED') OR (${table.stockIssueId} IS NOT NULL AND ${table.confirmedAt} IS NOT NULL))
    AND (${table.status} NOT IN ('SHIPPING', 'COMPLETED') OR ${table.shippedAt} IS NOT NULL)
    AND (${table.status} <> 'COMPLETED' OR (${table.completedAt} IS NOT NULL AND ${table.paymentStatus} = 'PAID'))
    AND (${table.status} <> 'CANCELLED' OR (${table.cancelledAt} IS NOT NULL AND ${table.cancelReason} IS NOT NULL AND length(trim(${table.cancelReason})) > 0 AND (${table.paymentStatus} = 'UNPAID' OR ${table.refundedAt} IS NOT NULL)))
    AND (${table.status}::text NOT IN ('RETURNING', 'RETURNED') OR (${table.returnReceiptId} IS NOT NULL AND ${table.stockIssueId} IS NOT NULL AND ${table.shippedAt} IS NOT NULL))
  `,
    ),
  ],
).enableRLS();

export const storeCategories = pgTable(
  'store_categories',
  {
    id: uuid().defaultRandom().primaryKey(),
    name: varchar({ length: 255 }).notNull(),
    slug: varchar({ length: 100 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_categories_slug').on(table.slug),
    check('ck_store_categories_name', sql`length(trim(${table.name})) > 0`),
    check(
      'ck_store_categories_slug',
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
);

export const storeProducts = pgTable(
  'store_products',
  {
    id: uuid().defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => storeCategories.id, { onDelete: 'restrict' }),
    name: varchar({ length: 255 }).notNull(),
    slug: varchar({ length: 255 }).notNull(),
    description: text().default('').notNull(),
    status: storeProductStatus().default('DRAFT').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_products_slug').on(table.slug),
    check('ck_store_products_name', sql`length(trim(${table.name})) > 0`),
    check(
      'ck_store_products_slug',
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    index('idx_store_products_status_name').on(
      table.status,
      table.name,
      table.id,
    ),
    index('idx_store_products_category_status_name').on(
      table.categoryId,
      table.status,
      table.name,
      table.id,
    ),
  ],
);

export const storeProductImages = pgTable(
  'store_product_images',
  {
    id: uuid().defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => storeProducts.id, { onDelete: 'restrict' }),
    url: text().notNull(),
    // Cloudinary public ID; null for images not hosted on Cloudinary (seed).
    publicId: text('public_id'),
    alt: text().default('').notNull(),
    position: integer().default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_product_images_position').on(
      table.productId,
      table.position,
    ),
    check('ck_store_product_images_position', sql`${table.position} >= 0`),
    check('ck_store_product_images_url', sql`length(trim(${table.url})) > 0`),
  ],
);

export const storeProductVariants = pgTable(
  'store_product_variants',
  {
    id: uuid().defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => storeProducts.id, { onDelete: 'restrict' }),
    // Every farm item mapped to this variant must use this unit; the price is per unit.
    unitId: uuid('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'restrict' }),
    imageId: uuid('image_id').references(() => storeProductImages.id, {
      onDelete: 'set null',
    }),
    name: varchar({ length: 255 }).notNull(),
    price: numeric({ precision: 18, scale: 0 }).notNull(),
    quantityStep: numeric('quantity_step', { precision: 18, scale: 3 })
      .default('1')
      .notNull(),
    active: boolean().default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('idx_store_product_variants_product').on(table.productId),
    index('idx_store_product_variants_image').on(table.imageId),
    check(
      'ck_store_product_variants_name',
      sql`length(trim(${table.name})) > 0`,
    ),
    check(
      'ck_store_product_variants_price',
      sql`${table.price} >= 0 AND ${table.price} <> 'NaN'::numeric`,
    ),
    check(
      'ck_store_product_variants_quantity_step',
      sql`${table.quantityStep} > 0 AND ${table.quantityStep} <> 'NaN'::numeric`,
    ),
  ],
);

// Which item of each selling farm fulfils a shared catalog variant.
export const storeVariantItems = pgTable(
  'store_variant_items',
  {
    variantId: uuid('variant_id')
      .notNull()
      .references(() => storeProductVariants.id, { onDelete: 'restrict' }),
    farmId: uuid('farm_id')
      .notNull()
      .references(() => farms.id, { onDelete: 'restrict' }),
    itemId: uuid('item_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.farmId] }),
    unique('uq_store_variant_items_item').on(table.itemId),
    foreignKey({
      columns: [table.itemId, table.farmId],
      foreignColumns: [items.id, items.farmId],
      name: 'fk_store_variant_items_item_farm',
    }).onDelete('restrict'),
  ],
);

/** Working warehouses of a farm whose stock tops up its sales warehouse. */
export const storeSourceWarehouses = pgTable(
  'store_source_warehouses',
  {
    warehouseId: uuid('warehouse_id').primaryKey(),
    farmId: uuid('farm_id')
      .notNull()
      .references(() => storeSettings.farmId, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.warehouseId, table.farmId],
      foreignColumns: [warehouses.id, warehouses.farmId],
      name: 'fk_store_source_warehouses_warehouse_farm',
    }).onDelete('restrict'),
  ],
).enableRLS();

/** Transfers created into the sales warehouse so an order can be confirmed. */
export const storeOrderReplenishments = pgTable(
  'store_order_replenishments',
  {
    stockTransferId: uuid('stock_transfer_id')
      .primaryKey()
      .references(() => stockTransfers.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => storeOrders.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('idx_store_order_replenishments_order').on(table.orderId)],
).enableRLS();

export const storeOrderItems = pgTable(
  'store_order_items',
  {
    id: uuid().defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => storeOrders.id, { onDelete: 'restrict' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => storeProductVariants.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => storeProducts.id, { onDelete: 'restrict' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    productName: varchar('product_name', { length: 255 }).notNull(),
    variantName: varchar('variant_name', { length: 255 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 0 }).notNull(),
    quantity: integer().notNull(),
    stockQuantity: numeric('stock_quantity', {
      precision: 18,
      scale: 3,
    }).notNull(),
    lineTotal: numeric('line_total', { precision: 18, scale: 0 }).notNull(),
    // Equipment/tool warranty when ordered (0 = none); null for materials and
    // for lines ordered before T09, where staff decide.
    warrantyMonths: integer('warranty_months'),
  },
  (table) => [
    unique('uq_store_order_items_variant').on(table.orderId, table.variantId),
    index('idx_store_order_items_product').on(table.productId),
    check(
      'ck_store_order_items_quantity',
      sql`${table.quantity} BETWEEN 1 AND 10000 AND ${table.stockQuantity} > 0 AND ${table.stockQuantity} < 'NaN'::numeric`,
    ),
    check(
      'ck_store_order_items_warranty',
      sql`${table.warrantyMonths} IS NULL OR ${table.warrantyMonths} BETWEEN 0 AND 120`,
    ),
    check(
      'ck_store_order_items_money',
      sql`${table.unitPrice} >= 0 AND ${table.lineTotal} = ${table.unitPrice} * ${table.quantity} AND ${table.lineTotal} <= 9007199254740991`,
    ),
  ],
).enableRLS();

export const paymentProvider = pgEnum('payment_provider', [
  'SEPAY',
  'SIMULATOR',
  // Staff reconciled a bank transfer by hand; provider_tx_id is the bank reference.
  'MANUAL',
]);
export const paymentTransactionResult = pgEnum('payment_transaction_result', [
  'MATCHED',
  'AMOUNT_MISMATCH',
  'ORDER_NOT_FOUND',
  'ORDER_NOT_PAYABLE',
  'ALREADY_PAID',
  'WRONG_ACCOUNT',
]);

/** Every incoming bank transfer the store was told about, matched or not. */
export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: uuid().defaultRandom().primaryKey(),
    // NULL when no order matched: the receiving bank account is shared by every farm.
    farmId: uuid('farm_id').references(() => farms.id, {
      onDelete: 'restrict',
    }),
    provider: paymentProvider().notNull(),
    providerTxId: varchar('provider_tx_id', { length: 100 }).notNull(),
    accountNumber: varchar('account_number', { length: 50 }).notNull(),
    amount: numeric({ precision: 18, scale: 0 }).notNull(),
    content: text().notNull(),
    transactionAt: timestamp('transaction_at', {
      withTimezone: true,
      mode: 'string',
    }).notNull(),
    orderId: uuid('order_id').references(() => storeOrders.id, {
      onDelete: 'restrict',
    }),
    result: paymentTransactionResult().notNull(),
    rawPayload: jsonb('raw_payload').notNull(),
    createdByMemberId: uuid('created_by_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_payment_transactions_provider_tx').on(
      table.provider,
      table.providerTxId,
    ),
    // One bank transfer can settle an order; later ones are ALREADY_PAID.
    uniqueIndex('ux_payment_transactions_matched_order')
      .on(table.orderId)
      .where(sql`result = 'MATCHED'`),
    index('idx_payment_transactions_farm_created').on(
      table.farmId,
      table.createdAt.desc(),
      table.id,
    ),
    index('idx_payment_transactions_order').on(table.orderId),
    check(
      'ck_payment_transactions_amount',
      sql`${table.amount} >= 0 AND ${table.amount} <= 9007199254740991`,
    ),
    check(
      'ck_payment_transactions_order',
      sql`${table.result} IN ('ORDER_NOT_FOUND', 'WRONG_ACCOUNT') OR ${table.orderId} IS NOT NULL`,
    ),
    check(
      'ck_payment_transactions_farm',
      sql`${table.orderId} IS NULL OR ${table.farmId} IS NOT NULL`,
    ),
  ],
).enableRLS();

export const storeWarrantyKind = pgEnum('store_warranty_kind', [
  'WARRANTY',
  'PAID_REPAIR',
]);
export const storeWarrantyStatus = pgEnum('store_warranty_status', [
  'RECEIVED',
  'AT_PARTNER',
  'AWAITING_CUSTOMER',
  'IN_REPAIR',
  'BACK_FROM_PARTNER',
  'EXCHANGING',
  'CLOSED',
  'CANCELLED',
]);
export const storeWarrantyResolution = pgEnum('store_warranty_resolution', [
  'RETURN',
  'EXCHANGE',
]);

/**
 * After-sales warranty or paid repair of a delivered equipment/tool line (NV06).
 * Staff record what the outside repair partner and the customer said; the
 * partner and the customer have no account. History lives in audit_logs.
 */
export const storeWarrantyRequests = pgTable(
  'store_warranty_requests',
  {
    id: uuid().defaultRandom().primaryKey(),
    requestNumber: integer('request_number')
      .generatedAlwaysAsIdentity()
      .notNull(),
    farmId: uuid('farm_id')
      .notNull()
      .references(() => farms.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => storeOrders.id, { onDelete: 'restrict' }),
    orderItemId: uuid('order_item_id')
      .notNull()
      .references(() => storeOrderItems.id, { onDelete: 'restrict' }),
    quantity: integer().notNull(),
    // ASSET-tracked lines: the very unit the order (or an exchange) handed over.
    assetId: uuid('asset_id').references(() => assets.id, {
      onDelete: 'restrict',
    }),
    kind: storeWarrantyKind().notNull(),
    status: storeWarrantyStatus().default('RECEIVED').notNull(),
    issueDescription: text('issue_description').notNull(),
    // How the product reached the staff (proof of physical receipt).
    intakeNote: text('intake_note'),
    receivedAt: timestamp('received_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    partnerName: varchar('partner_name', { length: 255 }),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'string' }),
    quoteAmount: numeric('quote_amount', { precision: 18, scale: 0 }),
    customerApproved: boolean('customer_approved'),
    customerDecisionNote: text('customer_decision_note'),
    customerDecidedAt: timestamp('customer_decided_at', {
      withTimezone: true,
      mode: 'string',
    }),
    repairStartedAt: timestamp('repair_started_at', {
      withTimezone: true,
      mode: 'string',
    }),
    backAt: timestamp('back_at', { withTimezone: true, mode: 'string' }),
    result: text(),
    actualCost: numeric('actual_cost', { precision: 18, scale: 0 }),
    resolution: storeWarrantyResolution(),
    exchangeIssueId: uuid('exchange_issue_id').references(
      () => stockIssues.id,
      { onDelete: 'restrict' },
    ),
    closedAt: timestamp('closed_at', { withTimezone: true, mode: 'string' }),
    cancelReason: text('cancel_reason'),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => farmMembers.id, { onDelete: 'restrict' }),
    handledByMemberId: uuid('handled_by_member_id')
      .notNull()
      .references(() => farmMembers.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_store_warranty_requests_number').on(table.requestNumber),
    unique('uq_store_warranty_requests_exchange_issue').on(
      table.exchangeIssueId,
    ),
    index('idx_store_warranty_requests_farm').on(
      table.farmId,
      table.createdAt.desc(),
    ),
    index('idx_store_warranty_requests_order').on(table.orderId),
    // One open claim per serialised unit, even when two staff file it at once.
    uniqueIndex('uq_store_warranty_open_asset')
      .on(table.assetId)
      .where(
        sql`${table.assetId} IS NOT NULL AND ${table.status} NOT IN ('CLOSED', 'CANCELLED')`,
      ),
    check(
      'ck_store_warranty_asset_quantity',
      sql`${table.assetId} IS NULL OR ${table.quantity} = 1`,
    ),
    check(
      'ck_store_warranty_quantity',
      sql`${table.quantity} BETWEEN 1 AND 10000`,
    ),
    check(
      'ck_store_warranty_money',
      sql`(${table.quoteAmount} IS NULL OR ${table.quoteAmount} BETWEEN 0 AND 9007199254740991) AND (${table.actualCost} IS NULL OR ${table.actualCost} BETWEEN 0 AND 9007199254740991)`,
    ),
    // AC23: a paid repair starts only after the customer agreed to the quote.
    check(
      'ck_store_warranty_paid_consent',
      sql`${table.repairStartedAt} IS NULL OR ${table.kind} = 'WARRANTY' OR ${table.customerApproved} IS TRUE`,
    ),
    check(
      'ck_store_warranty_partner',
      sql`${table.sentAt} IS NULL OR btrim(coalesce(${table.partnerName}, '')) <> ''`,
    ),
    check(
      'ck_store_warranty_exchange',
      sql`(${table.status} = 'EXCHANGING' OR (${table.status} = 'CLOSED' AND ${table.resolution} = 'EXCHANGE')) = (${table.exchangeIssueId} IS NOT NULL)`,
    ),
    check(
      'ck_store_warranty_closed',
      sql`(${table.status} = 'CLOSED') = (${table.closedAt} IS NOT NULL AND ${table.resolution} IS NOT NULL)`,
    ),
    check(
      'ck_store_warranty_cancelled',
      sql`(${table.status} = 'CANCELLED') = (btrim(coalesce(${table.cancelReason}, '')) <> '')`,
    ),
  ],
).enableRLS();

export const codSettlements = pgTable(
  'cod_settlements',
  {
    id: uuid().defaultRandom().primaryKey(),
    settlementNumber: integer('settlement_number')
      .generatedAlwaysAsIdentity()
      .notNull(),
    farmId: uuid('farm_id')
      .notNull()
      .references(() => farms.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    shipperMemberId: uuid('shipper_member_id')
      .notNull()
      .references(() => farmMembers.id, { onDelete: 'restrict' }),
    settlementDate: date('settlement_date', { mode: 'string' }).notNull(),
    status: codSettlementStatus().default('PENDING_APPROVAL').notNull(),
    orderCount: integer('order_count').notNull(),
    totalAmount: numeric('total_amount', { precision: 18, scale: 0 }).notNull(),
    note: text(),
    submittedAt: timestamp('submitted_at', {
      withTimezone: true,
      mode: 'string',
    })
      .defaultNow()
      .notNull(),
    reviewedByMemberId: uuid('reviewed_by_member_id').references(
      () => farmMembers.id,
      { onDelete: 'restrict' },
    ),
    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
      mode: 'string',
    }),
    rejectionReason: text('rejection_reason'),
    cancelledAt: timestamp('cancelled_at', {
      withTimezone: true,
      mode: 'string',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('uq_cod_settlements_number').on(table.settlementNumber),
    index('idx_cod_settlements_farm_status_submitted').on(
      table.farmId,
      table.status,
      table.submittedAt.desc(),
      table.id,
    ),
    index('idx_cod_settlements_shipper_submitted').on(
      table.farmId,
      table.shipperMemberId,
      table.submittedAt.desc(),
      table.id,
    ),
    check(
      'ck_cod_settlements_totals',
      sql`${table.orderCount} > 0 AND ${table.totalAmount} >= 0 AND ${table.totalAmount} <= 9007199254740991`,
    ),
    check(
      'ck_cod_settlements_review',
      sql`
        (${table.status} = 'PENDING_APPROVAL' AND ${table.reviewedAt} IS NULL AND ${table.reviewedByMemberId} IS NULL AND ${table.rejectionReason} IS NULL AND ${table.cancelledAt} IS NULL)
        OR (${table.status} = 'CONFIRMED' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedByMemberId} IS NOT NULL AND ${table.rejectionReason} IS NULL AND ${table.cancelledAt} IS NULL)
        OR (${table.status} = 'REJECTED' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedByMemberId} IS NOT NULL AND ${table.rejectionReason} IS NOT NULL AND length(trim(${table.rejectionReason})) > 0 AND ${table.cancelledAt} IS NULL)
        OR (${table.status} = 'CANCELLED' AND ${table.cancelledAt} IS NOT NULL AND ${table.reviewedAt} IS NULL AND ${table.reviewedByMemberId} IS NULL AND ${table.rejectionReason} IS NULL)
      `,
    ),
  ],
).enableRLS();

export const codSettlementOrders = pgTable(
  'cod_settlement_orders',
  {
    id: uuid().defaultRandom().primaryKey(),
    settlementId: uuid('settlement_id')
      .notNull()
      .references(() => codSettlements.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => storeOrders.id, { onDelete: 'restrict' }),
    amount: numeric({ precision: 18, scale: 0 }).notNull(),
  },
  (table) => [
    unique('uq_cod_settlement_orders_pair').on(
      table.settlementId,
      table.orderId,
    ),
    index('idx_cod_settlement_orders_order').on(table.orderId),
    check('ck_cod_settlement_orders_amount', sql`${table.amount} >= 0`),
  ],
).enableRLS();
