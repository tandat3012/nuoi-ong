import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { PaginationParams } from '../../common/query-params';
import { DatabaseService } from '../../db/database.service';
import {
  auditLogs,
  codSettlementOrders,
  codSettlements,
  farmMembers,
  storeOrders,
  storeSettings,
  users,
  warehouses,
} from '../../db/schema';
import {
  COD_SETTLEMENT_ACCESS_ROLES,
  COD_SETTLEMENT_APPROVE_ROLES,
  FARM_ADMIN_ROLES,
  hasAnyRole,
} from '../auth/farm-access/farm-role-groups';
import {
  notifyCodSettlementApprovers,
  notifyDocumentCreator,
} from '../notifications/notification-events';
import { WarehousesService } from '../warehouses/warehouses.service';
import type { WarehouseScope } from '../warehouses/warehouse-scope';
import { CreateCodSettlementDto } from './dto/cod-settlement.dto';
import { checkedMoney, orderCode, settlementCode } from './store-order.rules';

type Db = DatabaseService['db'];
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];
type Settlement = typeof codSettlements.$inferSelect;

export interface CodSettlementFilters extends PaginationParams {
  status?: Settlement['status'];
  from?: string;
  to?: string;
  shipperMemberId?: string;
  scope?: 'all' | 'mine';
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function vietnamDateString(date = new Date()): string {
  return new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

function assertValidCalendarDate(value: string, field: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith('0000-') ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    throw new BadRequestException(`${field} must be a valid YYYY-MM-DD date`);
  }
}

@Injectable()
export class CodSettlementsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly warehousesService: WarehousesService,
  ) {}

  /** Unremitted COD orders delivered by the caller and not yet in any active settlement. */
  async eligibleOrders(farmId: string, clerkUserId: string) {
    const caller = await this.callerAccess(farmId, clerkUserId);
    if (!caller.isDeliveryStaff) {
      throw new ForbiddenException('Delivery staff role is required');
    }
    const todayDate = vietnamDateString();
    const rows = await this.databaseService.db
      .select({
        id: storeOrders.id,
        orderNumber: storeOrders.orderNumber,
        warehouseId: storeOrders.warehouseId,
        warehouseName: warehouses.name,
        recipientName: storeOrders.recipientName,
        phone: storeOrders.phone,
        total: storeOrders.total,
        completedAt: storeOrders.completedAt,
      })
      .from(storeOrders)
      .innerJoin(warehouses, eq(warehouses.id, storeOrders.warehouseId))
      .where(
        and(
          eq(storeOrders.farmId, farmId),
          eq(storeOrders.shipperMemberId, caller.memberId),
          eq(storeOrders.paymentMethod, 'COD'),
          eq(storeOrders.status, 'COMPLETED'),
          isNull(storeOrders.codRemittedAt),
          isNull(storeOrders.codSettlementId),
        ),
      )
      .orderBy(desc(storeOrders.completedAt), desc(storeOrders.id));

    let total = 0n;
    const orders = rows.map((row) => {
      total += BigInt(row.total);
      const completedDateVn = row.completedAt
        ? vietnamDateString(new Date(row.completedAt))
        : todayDate;
      return {
        id: row.id,
        code: orderCode(row.orderNumber),
        warehouseId: row.warehouseId,
        warehouseName: row.warehouseName,
        recipientName: row.recipientName,
        phone: row.phone,
        total: row.total,
        completedAt: row.completedAt,
        completedDateVn,
        isToday: completedDateVn === todayDate,
      };
    });

    return {
      todayDate,
      orderCount: orders.length,
      totalAmount: checkedMoney(total),
      orders,
    };
  }

  /** Shipper submits selected unremitted COD orders as a settlement for review. */
  async create(
    farmId: string,
    clerkUserId: string,
    dto: CreateCodSettlementDto,
  ) {
    const caller = await this.callerAccess(farmId, clerkUserId);
    if (!caller.isDeliveryStaff) {
      throw new ForbiddenException('Delivery staff role is required');
    }
    const uniqueOrderIds = [...new Set(dto.orderIds)];
    if (uniqueOrderIds.length !== dto.orderIds.length) {
      throw new BadRequestException('Duplicate orderIds are not allowed');
    }
    const settlementDate = dto.settlementDate ?? vietnamDateString();
    assertValidCalendarDate(settlementDate, 'settlementDate');
    const note = dto.note?.trim() ? dto.note.trim() : null;

    const createdId = await this.databaseService.db.transaction(async (tx) => {
      const sortedIds = [...uniqueOrderIds].sort();
      const lockedOrders = await tx
        .select()
        .from(storeOrders)
        .where(
          and(
            eq(storeOrders.farmId, farmId),
            inArray(storeOrders.id, sortedIds),
          ),
        )
        .orderBy(asc(storeOrders.id))
        .for('update');

      if (lockedOrders.length !== sortedIds.length) {
        throw new NotFoundException('One or more orders were not found');
      }

      let warehouseId: string | null = null;
      let total = 0n;
      for (const order of lockedOrders) {
        if (order.shipperMemberId !== caller.memberId) {
          throw new ForbiddenException(
            'You can only settle COD orders that you delivered',
          );
        }
        if (order.paymentMethod !== 'COD' || order.status !== 'COMPLETED') {
          throw new ConflictException({
            code: 'ORDER_NOT_COD_COMPLETED',
            message: `Đơn ${orderCode(order.orderNumber)} không phải đơn COD đã giao xong.`,
          });
        }
        if (order.codRemittedAt) {
          throw new ConflictException({
            code: 'COD_ALREADY_REMITTED',
            message: `Tiền COD của đơn ${orderCode(order.orderNumber)} đã được xác nhận nhận.`,
          });
        }
        if (order.codSettlementId) {
          throw new ConflictException({
            code: 'ORDER_ALREADY_IN_SETTLEMENT',
            message: `Đơn ${orderCode(order.orderNumber)} đã nằm trong một phiếu kết toán COD khác.`,
          });
        }
        if (warehouseId === null) warehouseId = order.warehouseId;
        else if (warehouseId !== order.warehouseId) {
          throw new BadRequestException({
            code: 'MIXED_WAREHOUSE_ORDERS',
            message:
              'Các đơn trong một phiếu kết toán phải thuộc cùng một kho bán.',
          });
        }
        total += BigInt(order.total);
      }

      const totalAmount = checkedMoney(total);
      const now = new Date().toISOString();
      const [settlement] = await tx
        .insert(codSettlements)
        .values({
          farmId,
          warehouseId: warehouseId!,
          shipperMemberId: caller.memberId,
          settlementDate,
          status: 'PENDING_APPROVAL',
          orderCount: lockedOrders.length,
          totalAmount,
          note,
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      await tx.insert(codSettlementOrders).values(
        lockedOrders.map((order) => ({
          settlementId: settlement.id,
          orderId: order.id,
          amount: order.total,
        })),
      );

      await tx
        .update(storeOrders)
        .set({ codSettlementId: settlement.id, updatedAt: now })
        .where(inArray(storeOrders.id, sortedIds));

      const code = settlementCode(settlement.settlementNumber);
      await this.auditSettlement(
        tx,
        settlement,
        caller.memberId,
        'COD_SETTLEMENT_SUBMIT',
        {
          settlementDate,
          orderCount: lockedOrders.length,
          totalAmount,
          warehouseId,
          orderCodes: lockedOrders.map((order) => orderCode(order.orderNumber)),
          note,
        },
      );

      await notifyCodSettlementApprovers(
        tx,
        {
          farmId,
          entityType: 'COD_SETTLEMENT',
          entityId: settlement.id,
          documentCode: code,
          documentKind: 'Phiếu kết toán COD',
          status: 'PENDING_APPROVAL',
        },
        caller.memberId,
        warehouseId!,
      );

      return settlement.id;
    });

    return this.get(farmId, clerkUserId, createdId);
  }

  /** List settlements visible to the caller based on role & warehouse assignment. */
  async list(
    farmId: string,
    clerkUserId: string,
    filters: CodSettlementFilters,
  ) {
    if (!Number.isSafeInteger(filters.offset + filters.pageSize)) {
      throw new BadRequestException(
        'page exceeds the supported pagination range',
      );
    }
    const caller = await this.callerAccess(farmId, clerkUserId);
    const conditions: SQL[] = [
      eq(codSettlements.farmId, farmId),
      this.readScopeCondition(caller, filters.scope),
    ];
    if (filters.status)
      conditions.push(eq(codSettlements.status, filters.status));
    if (filters.from) {
      conditions.push(
        sql`${codSettlements.settlementDate} >= ${filters.from}::date`,
      );
    }
    if (filters.to) {
      conditions.push(
        sql`${codSettlements.settlementDate} <= ${filters.to}::date`,
      );
    }
    if (filters.shipperMemberId && caller.canApprove) {
      conditions.push(
        eq(codSettlements.shipperMemberId, filters.shipperMemberId),
      );
    }

    const where = and(...conditions);
    const shipperMembers = alias(farmMembers, 'shipper_members');
    const shipperUsers = alias(users, 'shipper_users');
    const reviewerMembers = alias(farmMembers, 'reviewer_members');
    const reviewerUsers = alias(users, 'reviewer_users');
    const db = this.databaseService.db;

    const [rows, [total]] = await Promise.all([
      db
        .select({
          id: codSettlements.id,
          settlementNumber: codSettlements.settlementNumber,
          farmId: codSettlements.farmId,
          warehouseId: codSettlements.warehouseId,
          warehouseCode: warehouses.code,
          warehouseName: warehouses.name,
          shipperMemberId: codSettlements.shipperMemberId,
          shipperName: sql<string>`coalesce(nullif(${shipperUsers.fullName}, ''), ${shipperUsers.email})`,
          shipperEmail: shipperUsers.email,
          settlementDate: codSettlements.settlementDate,
          status: codSettlements.status,
          orderCount: codSettlements.orderCount,
          totalAmount: codSettlements.totalAmount,
          note: codSettlements.note,
          submittedAt: codSettlements.submittedAt,
          reviewedByMemberId: codSettlements.reviewedByMemberId,
          reviewerName: sql<
            string | null
          >`coalesce(nullif(${reviewerUsers.fullName}, ''), ${reviewerUsers.email})`,
          reviewedAt: codSettlements.reviewedAt,
          rejectionReason: codSettlements.rejectionReason,
          cancelledAt: codSettlements.cancelledAt,
        })
        .from(codSettlements)
        .innerJoin(warehouses, eq(warehouses.id, codSettlements.warehouseId))
        .innerJoin(
          shipperMembers,
          eq(shipperMembers.id, codSettlements.shipperMemberId),
        )
        .innerJoin(shipperUsers, eq(shipperUsers.id, shipperMembers.userId))
        .leftJoin(
          reviewerMembers,
          eq(reviewerMembers.id, codSettlements.reviewedByMemberId),
        )
        .leftJoin(reviewerUsers, eq(reviewerUsers.id, reviewerMembers.userId))
        .where(where)
        .orderBy(desc(codSettlements.submittedAt), desc(codSettlements.id))
        .limit(filters.pageSize)
        .offset(filters.offset),
      db.select({ value: count() }).from(codSettlements).where(where),
    ]);

    const totalItems = Number(total?.value ?? 0);
    return {
      data: rows.map((row) => ({
        ...row,
        code: settlementCode(row.settlementNumber),
      })),
      page: {
        number: filters.page,
        size: filters.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / filters.pageSize),
      },
    };
  }

  /** Detailed settlement including every included COD order. */
  async get(farmId: string, clerkUserId: string, id: string) {
    const caller = await this.callerAccess(farmId, clerkUserId);
    const shipperMembers = alias(farmMembers, 'shipper_members');
    const shipperUsers = alias(users, 'shipper_users');
    const reviewerMembers = alias(farmMembers, 'reviewer_members');
    const reviewerUsers = alias(users, 'reviewer_users');
    const db = this.databaseService.db;

    const [row] = await db
      .select({
        id: codSettlements.id,
        settlementNumber: codSettlements.settlementNumber,
        farmId: codSettlements.farmId,
        warehouseId: codSettlements.warehouseId,
        warehouseCode: warehouses.code,
        warehouseName: warehouses.name,
        shipperMemberId: codSettlements.shipperMemberId,
        shipperName: sql<string>`coalesce(nullif(${shipperUsers.fullName}, ''), ${shipperUsers.email})`,
        shipperEmail: shipperUsers.email,
        settlementDate: codSettlements.settlementDate,
        status: codSettlements.status,
        orderCount: codSettlements.orderCount,
        totalAmount: codSettlements.totalAmount,
        note: codSettlements.note,
        submittedAt: codSettlements.submittedAt,
        reviewedByMemberId: codSettlements.reviewedByMemberId,
        reviewerName: sql<
          string | null
        >`coalesce(nullif(${reviewerUsers.fullName}, ''), ${reviewerUsers.email})`,
        reviewedAt: codSettlements.reviewedAt,
        rejectionReason: codSettlements.rejectionReason,
        cancelledAt: codSettlements.cancelledAt,
      })
      .from(codSettlements)
      .innerJoin(warehouses, eq(warehouses.id, codSettlements.warehouseId))
      .innerJoin(
        shipperMembers,
        eq(shipperMembers.id, codSettlements.shipperMemberId),
      )
      .innerJoin(shipperUsers, eq(shipperUsers.id, shipperMembers.userId))
      .leftJoin(
        reviewerMembers,
        eq(reviewerMembers.id, codSettlements.reviewedByMemberId),
      )
      .leftJoin(reviewerUsers, eq(reviewerUsers.id, reviewerMembers.userId))
      .where(and(eq(codSettlements.farmId, farmId), eq(codSettlements.id, id)))
      .limit(1);

    if (!row) throw new NotFoundException('COD settlement not found');
    this.assertCanRead(caller, row);

    const orders = await db
      .select({
        id: storeOrders.id,
        orderNumber: storeOrders.orderNumber,
        recipientName: storeOrders.recipientName,
        phone: storeOrders.phone,
        status: storeOrders.status,
        total: storeOrders.total,
        amount: codSettlementOrders.amount,
        completedAt: storeOrders.completedAt,
        codRemittedAt: storeOrders.codRemittedAt,
      })
      .from(codSettlementOrders)
      .innerJoin(storeOrders, eq(storeOrders.id, codSettlementOrders.orderId))
      .where(eq(codSettlementOrders.settlementId, id))
      .orderBy(asc(storeOrders.completedAt), asc(storeOrders.id));

    return {
      ...row,
      code: settlementCode(row.settlementNumber),
      orders: orders.map(({ orderNumber, ...order }) => ({
        ...order,
        code: orderCode(orderNumber),
      })),
    };
  }

  /**
   * Approver confirms cash receipt from the shipper:
   * marks settlement CONFIRMED and atomically sets cod_remitted_at on all included COD orders.
   */
  async confirm(farmId: string, clerkUserId: string, id: string) {
    const caller = await this.callerAccess(farmId, clerkUserId);
    if (!caller.canApprove) {
      throw new ForbiddenException(
        'COD settlement approval permission is required',
      );
    }

    await this.databaseService.db.transaction(async (tx) => {
      const settlement = await this.lockSettlement(tx, farmId, id);
      this.assertCanReview(caller, settlement);
      if (settlement.status !== 'PENDING_APPROVAL') {
        throw new ConflictException({
          code: 'SETTLEMENT_NOT_PENDING',
          message: 'Chỉ phiếu kết toán đang chờ xác nhận mới có thể xác nhận.',
        });
      }

      const items = await tx
        .select({ orderId: codSettlementOrders.orderId })
        .from(codSettlementOrders)
        .where(eq(codSettlementOrders.settlementId, id));
      const orderIds = items.map((item) => item.orderId).sort();
      if (!orderIds.length) {
        throw new ConflictException('Settlement has no orders');
      }

      const lockedOrders = await tx
        .select()
        .from(storeOrders)
        .where(
          and(
            eq(storeOrders.farmId, farmId),
            inArray(storeOrders.id, orderIds),
          ),
        )
        .orderBy(asc(storeOrders.id))
        .for('update');

      if (lockedOrders.length !== orderIds.length) {
        throw new ConflictException('Some settlement orders no longer exist');
      }

      for (const order of lockedOrders) {
        if (order.paymentMethod !== 'COD' || order.status !== 'COMPLETED') {
          throw new ConflictException({
            code: 'ORDER_NOT_COD_COMPLETED',
            message: `Đơn ${orderCode(order.orderNumber)} không còn ở trạng thái COD đã giao xong.`,
          });
        }
        if (order.codRemittedAt) {
          throw new ConflictException({
            code: 'COD_ALREADY_REMITTED',
            message: `Tiền COD của đơn ${orderCode(order.orderNumber)} đã được xác nhận nhận trước đó.`,
          });
        }
        if (order.codSettlementId !== id) {
          throw new ConflictException(
            'Order settlement reference is out of sync',
          );
        }
      }

      const now = new Date().toISOString();
      await tx
        .update(storeOrders)
        .set({
          codRemittedAt: now,
          codRemittedByMemberId: caller.memberId,
          updatedAt: now,
        })
        .where(inArray(storeOrders.id, orderIds));

      await tx
        .update(codSettlements)
        .set({
          status: 'CONFIRMED',
          reviewedByMemberId: caller.memberId,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(eq(codSettlements.id, id));

      const code = settlementCode(settlement.settlementNumber);
      await this.auditSettlement(
        tx,
        settlement,
        caller.memberId,
        'COD_SETTLEMENT_CONFIRM',
        {
          orderCount: settlement.orderCount,
          totalAmount: settlement.totalAmount,
          shipperMemberId: settlement.shipperMemberId,
        },
      );

      for (const order of lockedOrders) {
        await tx.insert(auditLogs).values({
          farmId: order.farmId,
          userId: sql`(SELECT user_id FROM farm_members WHERE id = ${caller.memberId})`,
          action: 'COD_REMIT',
          entityType: 'STORE_ORDER',
          entityId: order.id,
          newData: {
            code: orderCode(order.orderNumber),
            amount: order.total,
            shipperMemberId: order.shipperMemberId,
            codSettlementId: settlement.id,
            settlementCode: code,
          },
          createdAt: sql`clock_timestamp()`,
        });
      }

      await notifyDocumentCreator(
        tx,
        {
          farmId,
          entityType: 'COD_SETTLEMENT',
          entityId: settlement.id,
          documentCode: code,
          documentKind: 'Phiếu kết toán COD',
          status: 'CONFIRMED',
        },
        settlement.shipperMemberId,
      );
    });

    return this.get(farmId, clerkUserId, id);
  }

  /** Approver rejects a pending settlement and frees its COD orders for re-submission. */
  async reject(
    farmId: string,
    clerkUserId: string,
    id: string,
    reason: string,
  ) {
    const caller = await this.callerAccess(farmId, clerkUserId);
    if (!caller.canApprove) {
      throw new ForbiddenException(
        'COD settlement approval permission is required',
      );
    }

    await this.databaseService.db.transaction(async (tx) => {
      const settlement = await this.lockSettlement(tx, farmId, id);
      this.assertCanReview(caller, settlement);
      if (settlement.status !== 'PENDING_APPROVAL') {
        throw new ConflictException({
          code: 'SETTLEMENT_NOT_PENDING',
          message: 'Chỉ phiếu kết toán đang chờ xác nhận mới có thể từ chối.',
        });
      }

      const now = new Date().toISOString();
      await tx
        .update(storeOrders)
        .set({ codSettlementId: null, updatedAt: now })
        .where(
          and(
            eq(storeOrders.farmId, farmId),
            eq(storeOrders.codSettlementId, id),
          ),
        );

      await tx
        .update(codSettlements)
        .set({
          status: 'REJECTED',
          reviewedByMemberId: caller.memberId,
          reviewedAt: now,
          rejectionReason: reason,
          updatedAt: now,
        })
        .where(eq(codSettlements.id, id));

      const code = settlementCode(settlement.settlementNumber);
      await this.auditSettlement(
        tx,
        settlement,
        caller.memberId,
        'COD_SETTLEMENT_REJECT',
        {
          reason,
          orderCount: settlement.orderCount,
          totalAmount: settlement.totalAmount,
          shipperMemberId: settlement.shipperMemberId,
        },
      );

      await notifyDocumentCreator(
        tx,
        {
          farmId,
          entityType: 'COD_SETTLEMENT',
          entityId: settlement.id,
          documentCode: code,
          documentKind: 'Phiếu kết toán COD',
          status: 'REJECTED',
          rejectionReason: reason,
        },
        settlement.shipperMemberId,
      );
    });

    return this.get(farmId, clerkUserId, id);
  }

  /** Shipper cancels their own pending settlement and unlocks the orders. */
  async cancel(farmId: string, clerkUserId: string, id: string) {
    const caller = await this.callerAccess(farmId, clerkUserId);

    await this.databaseService.db.transaction(async (tx) => {
      const settlement = await this.lockSettlement(tx, farmId, id);
      if (settlement.shipperMemberId !== caller.memberId) {
        throw new ForbiddenException(
          'Only the shipper who created this settlement can cancel it',
        );
      }
      if (settlement.status !== 'PENDING_APPROVAL') {
        throw new ConflictException({
          code: 'SETTLEMENT_NOT_PENDING',
          message: 'Chỉ phiếu kết toán đang chờ xác nhận mới có thể hủy.',
        });
      }

      const now = new Date().toISOString();
      await tx
        .update(storeOrders)
        .set({ codSettlementId: null, updatedAt: now })
        .where(
          and(
            eq(storeOrders.farmId, farmId),
            eq(storeOrders.codSettlementId, id),
          ),
        );

      await tx
        .update(codSettlements)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          updatedAt: now,
        })
        .where(eq(codSettlements.id, id));

      await this.auditSettlement(
        tx,
        settlement,
        caller.memberId,
        'COD_SETTLEMENT_CANCEL',
        {
          orderCount: settlement.orderCount,
          totalAmount: settlement.totalAmount,
        },
      );
    });

    return this.get(farmId, clerkUserId, id);
  }

  private async lockSettlement(tx: Transaction, farmId: string, id: string) {
    const [settlement] = await tx
      .select()
      .from(codSettlements)
      .where(and(eq(codSettlements.farmId, farmId), eq(codSettlements.id, id)))
      .for('update');
    if (!settlement) throw new NotFoundException('COD settlement not found');
    return settlement;
  }

  private async assertStoreFarm(farmId: string) {
    const db = this.databaseService.db;
    const [store] = await db
      .select({ farmId: storeSettings.farmId })
      .from(storeSettings)
      .where(eq(storeSettings.farmId, farmId))
      .limit(1);
    if (store) return;
    const [history] = await db
      .select({ id: storeOrders.id })
      .from(storeOrders)
      .where(eq(storeOrders.farmId, farmId))
      .limit(1);
    if (!history) throw new ForbiddenException('Farm does not sell online');
  }

  private async callerAccess(farmId: string, clerkUserId: string) {
    await this.assertStoreFarm(farmId);
    const { memberId, roleCodes } =
      await this.warehousesService.getActiveMembership(farmId, clerkUserId);
    if (!hasAnyRole(roleCodes, COD_SETTLEMENT_ACCESS_ROLES)) {
      throw new ForbiddenException('COD settlement permission is required');
    }
    const isFarmAdmin = hasAnyRole(roleCodes, FARM_ADMIN_ROLES);
    const isStoreManager = roleCodes.includes('STORE_MANAGER');
    const isWarehouseManager = roleCodes.includes('WAREHOUSE_MANAGER');
    const isDeliveryStaff = roleCodes.includes('DELIVERY_STAFF');
    const canApprove = hasAnyRole(roleCodes, COD_SETTLEMENT_APPROVE_ROLES);
    const warehouseScope: WarehouseScope =
      isFarmAdmin || isStoreManager || !isWarehouseManager
        ? null
        : await this.warehousesService.warehouseScope(farmId, clerkUserId);

    return {
      memberId,
      isFarmAdmin,
      isStoreManager,
      isWarehouseManager,
      isDeliveryStaff,
      canApprove,
      warehouseScope,
    };
  }

  private readScopeCondition(
    caller: Awaited<ReturnType<CodSettlementsService['callerAccess']>>,
    scope?: 'all' | 'mine',
  ): SQL {
    const own = eq(codSettlements.shipperMemberId, caller.memberId);
    if (scope === 'mine' || !caller.canApprove) return own;
    if (caller.warehouseScope === null) return sql`true`;
    if (!caller.warehouseScope.length)
      return caller.isDeliveryStaff ? own : sql`false`;
    const byWarehouse = inArray(
      codSettlements.warehouseId,
      caller.warehouseScope,
    );
    return caller.isDeliveryStaff ? or(byWarehouse, own)! : byWarehouse;
  }

  private assertCanRead(
    caller: Awaited<ReturnType<CodSettlementsService['callerAccess']>>,
    settlement: Pick<Settlement, 'shipperMemberId' | 'warehouseId'>,
  ) {
    if (settlement.shipperMemberId === caller.memberId) return;
    if (!caller.canApprove) {
      throw new ForbiddenException(
        'You can only view your own COD settlements',
      );
    }
    if (
      caller.warehouseScope !== null &&
      !caller.warehouseScope.includes(settlement.warehouseId)
    ) {
      throw new ForbiddenException(
        'This warehouse is not one of your assigned warehouses',
      );
    }
  }

  private assertCanReview(
    caller: Awaited<ReturnType<CodSettlementsService['callerAccess']>>,
    settlement: Pick<Settlement, 'shipperMemberId' | 'warehouseId'>,
  ) {
    if (
      caller.warehouseScope !== null &&
      !caller.warehouseScope.includes(settlement.warehouseId)
    ) {
      throw new ForbiddenException(
        'This warehouse is not one of your assigned warehouses',
      );
    }
    if (settlement.shipperMemberId === caller.memberId && !caller.isFarmAdmin) {
      throw new ForbiddenException('You cannot review your own COD settlement');
    }
  }

  private async auditSettlement(
    tx: Transaction,
    settlement: Settlement,
    memberId: string,
    action:
      | 'COD_SETTLEMENT_SUBMIT'
      | 'COD_SETTLEMENT_CONFIRM'
      | 'COD_SETTLEMENT_REJECT'
      | 'COD_SETTLEMENT_CANCEL',
    data: Record<string, unknown>,
  ) {
    await tx.insert(auditLogs).values({
      farmId: settlement.farmId,
      userId: sql`(SELECT user_id FROM farm_members WHERE id = ${memberId})`,
      action,
      entityType: 'COD_SETTLEMENT',
      entityId: settlement.id,
      newData: { code: settlementCode(settlement.settlementNumber), ...data },
      createdAt: sql`clock_timestamp()`,
    });
  }
}
