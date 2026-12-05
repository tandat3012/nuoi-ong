import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PaginationParams } from '../../common/query-params';
import { DatabaseService } from '../../db/database.service';
import { activeMaintenanceCondition } from '../maintenance/maintenance-state';
import {
  assets,
  farms,
  inventoryBalances,
  inventoryLots,
  items,
  locations,
  maintenanceRecords,
  stockIssueItems,
  stockIssues,
  stockTransferItems,
  stockTransfers,
  storeCategories,
  storeProductImages,
  storeProducts,
  storeProductVariants,
  storeRegion,
  storeSettings,
  storeShippingFees,
  storeVariantItems,
  units,
  warehouses,
} from '../../db/schema';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lte,
  sql,
  SQL,
  SQLWrapper,
} from 'drizzle-orm';

export type StoreRegion = (typeof storeRegion.enumValues)[number];

/** Label shown to customers instead of stock numbers. */
export type Availability =
  | 'REGION_REQUIRED'
  | 'AVAILABLE'
  | 'INSUFFICIENT_IN_REGION'
  | 'OUT_IN_REGION'
  | 'REGION_NOT_SUPPORTED'
  | 'OUT_OF_STOCK';

type AvailabilityFlags = {
  anywhere: boolean;
  served: boolean;
  regionStep: boolean;
  regionQty: boolean;
};

export interface ProductListFilters {
  region?: StoreRegion;
  category?: string;
  kind?: 'asset' | 'stock';
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'price_asc' | 'price_desc';
  inStock?: boolean;
}

type Db = DatabaseService['db'];
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];

/** A farm's sales warehouse; values or SQL columns of the row being checked. */
export type StoreWarehouse = {
  warehouseId: string | SQL | SQLWrapper;
  farmId: string | SQL | SQLWrapper;
};

export type SalesWarehouse = { warehouseId: string; farmId: string };

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  price: string;
};

type ProductExtras = {
  inStock: boolean;
  availability: Availability;
  maxPrice?: number;
  variantCount?: number;
  image?: {
    src: string;
    alt: string;
  };
};

const NO_STOCK: AvailabilityFlags = {
  anywhere: false,
  served: false,
  regionStep: false,
  regionQty: false,
};

@Injectable()
export class CommerceService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listProducts(
    pagination: PaginationParams,
    filters: ProductListFilters = {},
  ) {
    this.assertPagination(pagination);
    const { category, kind, minPrice, maxPrice, sort } = filters;
    const keyword = filters.q?.trim();

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException('minPrice must not exceed maxPrice');
    }

    const catalog = this.productCatalog();
    const conditions: SQL[] = [];

    if (category) conditions.push(eq(catalog.categorySlug, category));

    if (kind) {
      const trackingModeCondition =
        kind === 'asset'
          ? sql`${items.trackingMode} = 'ASSET'`
          : sql`${items.trackingMode} IN ('QUANTITY', 'LOT')`;
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM ${storeProductVariants}
          JOIN ${units} ON ${units.id} = ${storeProductVariants.unitId}
          WHERE ${storeProductVariants.productId} = ${catalog.id}
            AND ${this.eligibleVariantConditions()}
            AND ${this.soldBy(trackingModeCondition)}
        )`,
      );
    }

    if (keyword) {
      conditions.push(
        sql`strpos(lower(${catalog.name}), lower(${keyword})) > 0`,
      );
    }

    if (minPrice !== undefined) {
      conditions.push(gte(catalog.price, String(minPrice)));
    }
    if (maxPrice !== undefined) {
      conditions.push(lte(catalog.price, String(maxPrice)));
    }
    if (filters.inStock) {
      const inRegion = filters.region && this.servesRegion(filters.region);
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM ${storeProductVariants}
          JOIN ${units} ON "units"."id" = "store_product_variants"."unit_id"
          WHERE "store_product_variants"."product_id" = ${catalog.id}
            AND ${this.eligibleVariantConditions()}
            AND ${this.variantInStock(sql`${storeProductVariants.quantityStep}`, inRegion)}
        )`,
      );
    }

    const where = and(...conditions);
    const orderBy =
      sort === 'price_asc'
        ? [asc(catalog.price), asc(catalog.id)]
        : sort === 'price_desc'
          ? [desc(catalog.price), asc(catalog.id)]
          : [asc(catalog.name), asc(catalog.id)];

    const db = this.databaseService.db;
    const [rows, [total]] = await Promise.all([
      db
        .select()
        .from(catalog)
        .where(where)
        .orderBy(...orderBy)
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      db.select({ value: count() }).from(catalog).where(where),
    ]);
    const extras = await this.loadProductExtras(
      rows.map((row) => row.id),
      filters.region,
    );

    return {
      data: rows.map((row) => this.toProduct(row, extras.get(row.id))),
      page: this.pageInfo(pagination, total.value),
    };
  }

  async getProduct(slug: string, region?: StoreRegion, quantity = 1) {
    const catalog = this.productCatalog();
    const [row] = await this.databaseService.db
      .select()
      .from(catalog)
      .where(eq(catalog.slug, slug))
      .limit(1);

    if (!row) throw new NotFoundException('Product not found');

    const imagesQuery = this.databaseService.db
      .select({
        id: storeProductImages.id,
        src: storeProductImages.url,
        alt: storeProductImages.alt,
      })
      .from(storeProductImages)
      .where(eq(storeProductImages.productId, row.id))
      .orderBy(asc(storeProductImages.position));
    const variantsQuery = this.databaseService.db
      .select({
        id: storeProductVariants.id,
        imageId: storeProductVariants.imageId,
        name: storeProductVariants.name,
        price: storeProductVariants.price,
        quantityStep: storeProductVariants.quantityStep,
        unitName: units.name,
        unitSymbol: units.symbol,
        itemType: this.variantItemColumn<
          'MATERIAL' | 'EQUIPMENT' | 'TOOL' | null
        >(sql`${items.itemType}`, region, quantity),
        trackingMode: this.variantItemColumn<
          'QUANTITY' | 'LOT' | 'ASSET' | null
        >(sql`${items.trackingMode}`, region, quantity),
        warrantyMonths: this.variantItemColumn<number | null>(
          sql`CASE WHEN ${items.itemType} = 'MATERIAL' THEN NULL ELSE COALESCE(${items.warrantyMonths}, 0) END`,
          region,
          quantity,
        ),
        ...this.availabilityFlags(region, quantity),
      })
      .from(storeProductVariants)
      .innerJoin(units, eq(units.id, storeProductVariants.unitId))
      .where(
        and(
          eq(storeProductVariants.productId, row.id),
          this.eligibleVariantConditions(),
        ),
      )
      .orderBy(asc(storeProductVariants.id));

    const [stockByProduct, imageRows, variants] = await Promise.all([
      this.loadProductAvailability([row.id], region, quantity),
      imagesQuery,
      variantsQuery,
    ]);
    const imageById = new Map(
      imageRows.map((img) => [img.id, { src: img.src, alt: img.alt }]),
    );
    const images = imageRows.map(({ src, alt }) => ({ src, alt }));
    const [image] = images;
    const extras = {
      ...(stockByProduct.get(row.id) ?? this.toAvailability(NO_STOCK, region)),
      ...(image ? { image } : {}),
    };
    const primary =
      variants.find((v) =>
        region ? v.regionQty || v.regionStep || v.served : v.anywhere,
      ) ?? variants[0];

    return {
      ...this.toProduct(row, extras),
      unitName: primary?.unitName,
      unitSymbol: primary?.unitSymbol ?? null,
      itemType: primary?.itemType ?? null,
      trackingMode: primary?.trackingMode ?? null,
      warrantyMonths: primary?.warrantyMonths ?? null,
      images,
      variants: variants.map(
        ({ anywhere, served, regionStep, regionQty, imageId, ...variant }) => {
          const variantImage = imageId ? imageById.get(imageId) : undefined;
          return {
            ...variant,
            ...(variantImage ? { image: variantImage } : {}),
            price: this.toPrice(variant.price),
            ...this.toAvailability(
              { anywhere, served, regionStep, regionQty },
              region,
            ),
          };
        },
      ),
    };
  }

  async listCategories(pagination: PaginationParams) {
    this.assertPagination(pagination);
    const db = this.databaseService.db;
    const [data, [total]] = await Promise.all([
      db
        .select({
          id: storeCategories.id,
          name: storeCategories.name,
          slug: storeCategories.slug,
          productCount: sql<number>`(
            SELECT COUNT(*)::int
            FROM ${storeProducts} sp
            WHERE sp.category_id = "store_categories"."id"
              AND sp.status = 'PUBLISHED'
              AND EXISTS (
                SELECT 1 FROM ${storeProductVariants}
                JOIN ${units} ON "units"."id" = "store_product_variants"."unit_id"
                WHERE "store_product_variants"."product_id" = sp.id
                  AND ${this.eligibleVariantConditions()}
              )
          )`.as('product_count'),
        })
        .from(storeCategories)
        .orderBy(asc(storeCategories.name), asc(storeCategories.id))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      db.select({ value: count() }).from(storeCategories),
    ]);

    return { data, page: this.pageInfo(pagination, total.value) };
  }

  /** Delivery fee per region as whole-VND strings; every region is seeded by migration 0034. */
  async shippingFees(db: Db | Transaction = this.databaseService.db) {
    const rows = await db
      .select({ region: storeShippingFees.region, fee: storeShippingFees.fee })
      .from(storeShippingFees);
    return Object.fromEntries(
      rows.map(({ region, fee }) => [region, fee]),
    ) as Partial<Record<StoreRegion, string>>;
  }

  /**
   * Sales warehouses serving `region`, in a stable order for picking one.
   * Share-locks their settings rows until the transaction ends, so an owner
   * cannot switch the warehouse while an order is being placed in it.
   */
  async salesWarehouses(
    tx: Transaction,
    region: StoreRegion,
  ): Promise<SalesWarehouse[]> {
    return tx
      .select({ warehouseId: warehouses.id, farmId: warehouses.farmId })
      .from(storeSettings)
      .innerJoin(warehouses, eq(warehouses.id, storeSettings.salesWarehouseId))
      .innerJoin(farms, eq(farms.id, storeSettings.farmId))
      .where(and(this.sellingConditions(), this.servesRegion(region)))
      .orderBy(asc(farms.code), asc(farms.id))
      .for('share', { of: storeSettings });
  }

  /**
   * For each line, the item every candidate warehouse would ship it from, when
   * that warehouse alone has enough stock. Callers decide whether one warehouse
   * covers the whole cart.
   */
  async cartCoverage(
    tx: Transaction,
    region: StoreRegion,
    lines: { variantId: string; quantity: number }[],
  ) {
    const candidates = await this.salesWarehouses(tx, region);
    const coverage = candidates.map((warehouse) => ({
      warehouse,
      items: new Map<string, string>(),
    }));
    if (coverage.length === 0 || lines.length === 0) return coverage;

    // One statement for every warehouse × line pair; same stock rule as before.
    // Aliases must not clash with the ones inside itemStock() (b, l, ii, si, ti, st).
    const { rows } = await tx.execute<{
      warehouse_id: string;
      line: number;
      item_id: string;
    }>(sql`
      SELECT cart_wh.warehouse_id, cart_line.line, ${storeVariantItems.itemId} AS item_id
      FROM (VALUES ${sql.join(
        candidates.map(
          ({ warehouseId, farmId }) =>
            sql`(${warehouseId}::uuid, ${farmId}::uuid)`,
        ),
        sql`, `,
      )}) AS cart_wh(warehouse_id, farm_id)
      CROSS JOIN (VALUES ${sql.join(
        lines.map(
          ({ variantId, quantity }, line) =>
            sql`(${line}::int, ${variantId}::uuid, ${quantity}::numeric)`,
        ),
        sql`, `,
      )}) AS cart_line(line, variant_id, quantity)
      JOIN ${storeVariantItems}
        ON ${storeVariantItems.variantId} = cart_line.variant_id
        AND ${storeVariantItems.farmId} = cart_wh.farm_id
      JOIN ${storeProductVariants} ON ${storeProductVariants.id} = ${storeVariantItems.variantId}
      JOIN ${storeProducts} ON ${storeProducts.id} = ${storeProductVariants.productId}
      JOIN ${units} ON ${units.id} = ${storeProductVariants.unitId}
      WHERE ${this.orderableVariantConditions()}
        AND ${this.variantInStock(
          sql`${storeProductVariants.quantityStep} * cart_line.quantity`,
          sql`${storeSettings.salesWarehouseId} = cart_wh.warehouse_id`,
        )}
    `);
    const found = new Map(
      rows.map((row) => [`${row.warehouse_id}:${row.line}`, row.item_id]),
    );
    // Insert in cart order, as the per-line loop did: splitGroups() keeps it.
    for (const { warehouse, items } of coverage)
      lines.forEach(({ variantId }, line) => {
        const itemId = found.get(`${warehouse.warehouseId}:${line}`);
        if (itemId) items.set(variantId, itemId);
      });
    return coverage;
  }

  /**
   * Whether one warehouse of `region` can ship the whole cart, the label of
   * each line, and otherwise groups of lines that could each be one order.
   */
  async cartAvailability(
    region: StoreRegion,
    lines: { variantId: string; quantity: number }[],
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const coverage = await this.cartCoverage(tx, region, lines);
      const statuses = await this.cartLineLabels(tx, region, lines);
      const canOrder = coverage.some(
        ({ items }) => items.size === lines.length,
      );

      return {
        canOrder,
        lines: statuses,
        groups: canOrder ? [] : this.splitGroups(coverage),
      };
    });
  }

  /** Availability label of each cart line, in cart order, from one query. */
  private async cartLineLabels(
    tx: Transaction,
    region: StoreRegion,
    lines: { variantId: string; quantity: number }[],
  ) {
    if (lines.length === 0) return [];
    // Alias must not clash with the ones inside itemStock() (b, l, ii, si, ti, st).
    const cartLines = sql`(VALUES ${sql.join(
      lines.map(
        ({ variantId, quantity }, line) =>
          sql`(${line}::int, ${variantId}::uuid, ${quantity}::numeric)`,
      ),
      sql`, `,
    )}) AS cart_line(line, variant_id, quantity)`;
    const rows = await tx
      .select({
        line: sql<number>`cart_line.line`.as('line'),
        ...this.availabilityFlags(region, sql`cart_line.quantity`),
      })
      .from(storeProductVariants)
      .innerJoin(
        cartLines,
        sql`cart_line.variant_id = ${storeProductVariants.id}`,
      )
      .innerJoin(
        storeProducts,
        eq(storeProducts.id, storeProductVariants.productId),
      )
      .innerJoin(units, eq(units.id, storeProductVariants.unitId))
      .where(this.orderableVariantConditions());
    const flagsByLine = new Map(
      rows.map(({ line, ...flags }) => [line, flags]),
    );
    return lines.map(({ variantId }, line) => {
      const flags = flagsByLine.get(line);
      return {
        variantId,
        availability: flags
          ? this.toAvailability(flags, region).availability
          : ('OUT_OF_STOCK' as const),
      };
    });
  }

  /**
   * Groups of variant ids that one warehouse could each ship as one order.
   * Greedy: the warehouse covering most remaining lines makes each group.
   */
  splitGroups(coverage: { items: Map<string, string> }[]) {
    const groups: string[][] = [];
    const remaining = new Set(
      coverage.flatMap(({ items }) => [...items.keys()]),
    );
    while (remaining.size > 0) {
      const best = coverage
        .map(({ items }) => [...items.keys()].filter((id) => remaining.has(id)))
        .reduce((a, b) => (b.length > a.length ? b : a));
      groups.push(best);
      for (const id of best) remaining.delete(id);
    }

    return groups;
  }

  /** The store_settings row belongs to a farm that currently sells online. */
  sellingConditions() {
    return and(
      eq(storeSettings.salesEnabled, true),
      sql`EXISTS (
        SELECT 1 FROM ${warehouses}
        WHERE ${warehouses.id} = ${storeSettings.salesWarehouseId}
          AND ${warehouses.status} = 'ACTIVE'
      )`,
      sql`EXISTS (
        SELECT 1 FROM ${farms}
        WHERE ${farms.id} = ${storeSettings.farmId}
          AND ${farms.status} = 'ACTIVE'
      )`,
    )!;
  }

  /**
   * Whether ONE sales warehouse alone can supply `required` of the current
   * variant row. Stock of several warehouses is never added up: an order is
   * shipped from a single warehouse.
   */
  variantInStock(
    required: SQL = sql`${storeProductVariants.quantityStep}`,
    scope?: SQL,
  ) {
    return this.soldBy(
      and(
        scope,
        this.itemStock(
          {
            warehouseId: storeSettings.salesWarehouseId,
            farmId: storeSettings.farmId,
          },
          required,
        ),
      ),
    );
  }

  private servesRegion(region: StoreRegion) {
    return sql`${region}::store_region = ANY(${storeSettings.regions})`;
  }

  /**
   * Booleans of the current variant row that decide its availability label;
   * `aggregate` ORs them over the variants of a product.
   */
  private availabilityFlags(
    region?: StoreRegion,
    quantity: number | SQL = 1,
    aggregate = false,
  ) {
    const step = sql`${storeProductVariants.quantityStep}`;
    const inRegion = region && this.servesRegion(region);
    const flags: Record<keyof AvailabilityFlags, SQL> = {
      anywhere: this.variantInStock(),
      served: inRegion ? this.soldBy(inRegion) : sql`false`,
      regionStep: inRegion ? this.variantInStock(step, inRegion) : sql`false`,
      regionQty: inRegion
        ? this.variantInStock(sql`${step} * ${quantity}::numeric`, inRegion)
        : sql`false`,
    };
    return Object.fromEntries(
      Object.entries(flags).map(([key, flag]) => [
        key,
        sql<boolean>`${aggregate ? sql`BOOL_OR(${flag})` : flag}`.as(key),
      ]),
    ) as Record<keyof AvailabilityFlags, SQL.Aliased<boolean>>;
  }

  private toAvailability(
    { anywhere, served, regionStep, regionQty }: AvailabilityFlags,
    region?: StoreRegion,
  ): { inStock: boolean; availability: Availability } {
    if (!region)
      return {
        inStock: anywhere,
        availability: anywhere ? 'REGION_REQUIRED' : 'OUT_OF_STOCK',
      };
    const availability: Availability = regionQty
      ? 'AVAILABLE'
      : regionStep
        ? 'INSUFFICIENT_IN_REGION'
        : !served
          ? 'REGION_NOT_SUPPORTED'
          : anywhere
            ? 'OUT_IN_REGION'
            : 'OUT_OF_STOCK';
    return { inStock: regionStep, availability };
  }

  /** EXISTS a selling farm whose active item is mapped to the current variant row. */
  private soldBy(extra?: SQL) {
    return sql<boolean>`EXISTS (
      SELECT 1 FROM ${storeVariantItems}
      JOIN ${storeSettings} ON ${storeSettings.farmId} = ${storeVariantItems.farmId}
      JOIN ${items} ON ${items.id} = ${storeVariantItems.itemId}
      WHERE ${storeVariantItems.variantId} = ${storeProductVariants.id}
        AND ${items.status} = 'ACTIVE'
        AND ${this.sellingConditions()}
        ${extra ? sql`AND ${extra}` : sql``}
    )`;
  }

  /** Metadata of the active item in the sales warehouse that would fulfil the variant. */
  private variantItemColumn<T>(
    expression: SQL,
    region?: StoreRegion,
    quantity = 1,
  ) {
    const step = sql`${storeProductVariants.quantityStep}`;
    const warehouse = {
      warehouseId: storeSettings.salesWarehouseId,
      farmId: storeSettings.farmId,
    };
    const inStockQty = this.itemStock(
      warehouse,
      sql`${step} * ${quantity}::numeric`,
    );
    const inStockStep = this.itemStock(warehouse, step);
    return sql<T>`(
      SELECT ${expression}
      FROM ${storeVariantItems}
      JOIN ${storeSettings} ON ${storeSettings.farmId} = ${storeVariantItems.farmId}
      JOIN ${farms} ON ${farms.id} = ${storeSettings.farmId}
      JOIN ${items} ON ${items.id} = ${storeVariantItems.itemId}
      WHERE ${storeVariantItems.variantId} = ${storeProductVariants.id}
        AND ${items.status} = 'ACTIVE'
        AND ${this.sellingConditions()}
      ORDER BY
        ${region ? sql`(${this.servesRegion(region)}) DESC,` : sql``}
        (${inStockQty}) DESC,
        (${inStockStep}) DESC,
        ${farms.code} ASC,
        ${farms.id} ASC
      LIMIT 1
    )`;
  }

  /**
   * Stock of the `items` row in scope that the farm's sales warehouse alone
   * can still give, net of what unapproved issues (confirmed orders) and
   * outgoing transfers hold, as StoreOrdersService.pick() counts it (D03).
   */
  private itemStock({ warehouseId, farmId }: StoreWarehouse, required: SQL) {
    const today = new Date().toISOString().slice(0, 10);
    // Held from balance row `b` (same item and lot).
    const held = sql`(COALESCE((
      SELECT SUM(ii.quantity)
      FROM ${stockIssueItems} ii
      JOIN ${stockIssues} si ON si.id = ii.stock_issue_id
      WHERE si.warehouse_id = ${warehouseId}
        AND si.status IN ('DRAFT', 'PENDING_APPROVAL')
        AND ii.item_id = b.item_id
        AND ii.lot_id IS NOT DISTINCT FROM b.lot_id
    ), 0) + COALESCE((
      SELECT SUM(ti.quantity)
      FROM ${stockTransferItems} ti
      JOIN ${stockTransfers} st ON st.id = ti.stock_transfer_id
      WHERE st.from_warehouse_id = ${warehouseId}
        AND st.status IN ('DRAFT', 'PENDING_APPROVAL')
        AND ti.item_id = b.item_id
        AND ti.lot_id IS NOT DISTINCT FROM b.lot_id
    ), 0))`;

    return sql<boolean>`
    CASE ${items.trackingMode}
      WHEN 'QUANTITY' THEN (
        SELECT COALESCE(SUM(b.quantity_on_hand - ${held}), 0)
               >= ${required}
        FROM ${inventoryBalances} b
        WHERE b.item_id = ${items.id}
          AND b.farm_id = ${farmId}
          AND b.warehouse_id = ${warehouseId}
          AND b.lot_id IS NULL
      )

      WHEN 'LOT' THEN (
        SELECT COALESCE(SUM(GREATEST(b.quantity_on_hand - ${held}, 0)), 0)
               >= ${required}
        FROM ${inventoryBalances} b
        JOIN ${inventoryLots} l
          ON l.id = b.lot_id
          AND l.item_id = b.item_id
          AND l.farm_id = b.farm_id
        WHERE b.item_id = ${items.id}
          AND b.farm_id = ${farmId}
          AND b.warehouse_id = ${warehouseId}
          AND (
            l.expiry_date IS NULL
            OR l.expiry_date >= ${today}::date
          )
      )

      WHEN 'ASSET' THEN
        EXISTS (
          SELECT 1
          FROM ${inventoryBalances} b
          WHERE b.item_id = ${items.id}
            AND b.farm_id = ${farmId}
            AND b.warehouse_id = ${warehouseId}
            AND b.lot_id IS NULL
            AND b.quantity_on_hand - ${held} >= ${required}
        )
        AND (
          SELECT COUNT(*) FROM ${assets}
          JOIN ${locations} ON ${locations.id} = ${assets.currentLocationId}
          WHERE ${assets.itemId} = ${items.id}
            AND ${this.saleableAssetConditions({ warehouseId, farmId })}
        ) >= ${required}

      ELSE FALSE
    END
  `;
  }

  saleableAssetConditions({ warehouseId, farmId }: StoreWarehouse) {
    return and(
      eq(assets.farmId, farmId),
      eq(assets.status, 'AVAILABLE'),
      eq(locations.farmId, farmId),
      eq(locations.warehouseId, warehouseId),
      eq(locations.status, 'ACTIVE'),
      sql`NOT EXISTS (
        SELECT 1 FROM ${maintenanceRecords}
        WHERE ${maintenanceRecords.assetId} = ${assets.id}
          AND ${maintenanceRecords.farmId} = ${farmId}
          AND ${activeMaintenanceCondition}
      )`,
      // Already picked by another unapproved issue (e.g. a confirmed order).
      sql`NOT EXISTS (
        SELECT 1 FROM ${stockIssueItems}
        JOIN ${stockIssues} ON ${stockIssues.id} = ${stockIssueItems.stockIssueId}
        WHERE ${stockIssueItems.assetId} = ${assets.id}
          AND ${stockIssues.status} IN ('DRAFT', 'PENDING_APPROVAL')
      )`,
    );
  }

  /** Active variant with an active unit that at least one selling farm can supply. */
  eligibleVariantConditions() {
    return and(
      eq(storeProductVariants.active, true),
      eq(units.status, 'ACTIVE'),
      this.soldBy(),
    );
  }

  /** What order creation accepts; needs store_products and units joined. */
  orderableVariantConditions() {
    return and(
      eq(storeProducts.status, 'PUBLISHED'),
      this.eligibleVariantConditions(),
    )!;
  }

  private productCatalog() {
    const db = this.databaseService.db;

    const variants = db
      .select({
        productId: storeProductVariants.productId,
        price: sql<string>`MIN(${storeProductVariants.price})`.as('price'),
      })
      .from(storeProductVariants)
      .innerJoin(units, eq(units.id, storeProductVariants.unitId))
      .where(this.eligibleVariantConditions())
      .groupBy(storeProductVariants.productId)
      .as('variant_summary');

    return db
      .select({
        id: storeProducts.id,
        name: storeProducts.name,
        slug: storeProducts.slug,
        description: storeProducts.description,
        categoryId: sql<string>`${storeCategories.id}`.as('category_id'),
        categoryName: sql<string>`${storeCategories.name}`.as('category_name'),
        categorySlug: sql<string>`${storeCategories.slug}`.as('category_slug'),
        price: variants.price,
      })
      .from(storeProducts)
      .innerJoin(
        storeCategories,
        eq(storeCategories.id, storeProducts.categoryId),
      )
      .innerJoin(variants, eq(variants.productId, storeProducts.id))
      .where(eq(storeProducts.status, 'PUBLISHED'))
      .as('catalog');
  }

  private async loadProductExtras(
    productIds: string[],
    region?: StoreRegion,
  ): Promise<Map<string, ProductExtras>> {
    const extras = new Map<string, ProductExtras>();
    if (productIds.length === 0) return extras;

    const db = this.databaseService.db;
    const [images, stockByProduct] = await Promise.all([
      db
        .selectDistinctOn([storeProductImages.productId], {
          productId: storeProductImages.productId,
          src: storeProductImages.url,
          alt: storeProductImages.alt,
        })
        .from(storeProductImages)
        .where(inArray(storeProductImages.productId, productIds))
        .orderBy(
          asc(storeProductImages.productId),
          asc(storeProductImages.position),
        ),
      this.loadProductAvailability(productIds, region),
    ]);

    const imageByProduct = new Map(
      images.map(({ productId, src, alt }) => [productId, { src, alt }]),
    );
    for (const id of productIds) {
      const image = imageByProduct.get(id);
      extras.set(id, {
        ...(stockByProduct.get(id) ?? this.toAvailability(NO_STOCK, region)),
        ...(image ? { image } : {}),
      });
    }

    return extras;
  }

  private async loadProductAvailability(
    productIds: string[],
    region?: StoreRegion,
    quantity = 1,
  ) {
    const availability = await this.databaseService.db
      .select({
        productId: storeProductVariants.productId,
        maxPrice: sql<string>`MAX(${storeProductVariants.price})`.as(
          'max_price',
        ),
        variantCount: sql<number>`COUNT(${storeProductVariants.id})::int`.as(
          'variant_count',
        ),
        ...this.availabilityFlags(region, quantity, true),
      })
      .from(storeProductVariants)
      .innerJoin(units, eq(units.id, storeProductVariants.unitId))
      .where(
        and(
          this.eligibleVariantConditions(),
          inArray(storeProductVariants.productId, productIds),
        ),
      )
      .groupBy(storeProductVariants.productId);

    return new Map(
      availability.map(({ productId, maxPrice, variantCount, ...flags }) => [
        productId,
        {
          ...this.toAvailability(flags, region),
          maxPrice: this.toPrice(maxPrice),
          variantCount,
        },
      ]),
    );
  }

  private toProduct(row: ProductRow, extras: ProductExtras | undefined) {
    const price = this.toPrice(row.price);

    const { categoryId, categoryName, categorySlug, ...product } = row;

    return {
      ...product,
      price,
      category: {
        id: categoryId,
        name: categoryName,
        slug: categorySlug,
      },
      ...(extras ?? { inStock: false, availability: 'OUT_OF_STOCK' }),
    };
  }

  private toPrice(value: string) {
    const price = Number(value);
    if (!Number.isSafeInteger(price) || price < 0) {
      throw new InternalServerErrorException(
        'Product price is outside the supported range',
      );
    }
    return price;
  }

  private assertPagination({ page, pageSize, offset }: PaginationParams) {
    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(offset + pageSize)
    ) {
      throw new BadRequestException(
        'page exceeds the supported pagination range',
      );
    }
  }

  private pageInfo(pagination: PaginationParams, totalItems: number) {
    return {
      number: pagination.page,
      size: pagination.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pagination.pageSize),
    };
  }
}
