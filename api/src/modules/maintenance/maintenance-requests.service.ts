import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  or,
  sql,
} from 'drizzle-orm';
import { activeMaintenanceCondition } from './maintenance-state';
import { alias } from 'drizzle-orm/pg-core';
import { PaginationParams } from '../../common/query-params';
import { DatabaseService } from '../../db/database.service';
import {
  assets,
  auditLogs,
  documentStatus,
  farmMembers,
  items,
  maintenanceRecords,
  maintenanceRequests,
  users,
} from '../../db/schema';
import {
  notifyDocumentCreator,
  notifyFarmApprovers,
  notifyMaintenanceStaff,
} from '../notifications/notification-events';
import { WarehousesService } from '../warehouses/warehouses.service';

import { assetInScope, assetWarehouseId } from '../assets/asset-warehouse';
import { FARM_ADMIN_ROLES } from '../auth/farm-access/farm-role-groups';
import { CreateMaintenanceRequestDto } from './dto/maintenance-request.dto';
import { MaintenanceService } from './maintenance.service';

type Db = DatabaseService['db'];
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];
type MaintenanceRequest = typeof maintenanceRequests.$inferSelect;

export interface MaintenanceRequestFilters extends PaginationParams {
  farmId: string;
  clerkUserId: string;
  status?: (typeof documentStatus.enumValues)[number];
  assetId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

const requesterMembers = alias(farmMembers, 'maintenance_requesters');
const requesterUsers = alias(users, 'maintenance_requester_users');
const reviewerMembers = alias(farmMembers, 'maintenance_reviewers');
const reviewerUsers = alias(users, 'maintenance_reviewer_users');

export const PENDING_MAINTENANCE_CONFLICT =
  'This asset already has a pending maintenance request';

/** Call with the asset row locked so request creation for that asset is serialized. */
export async function pendingMaintenanceRequest(
  tx: Transaction,
  farmId: string,
  assetId: string,
) {
  const [pending] = await tx
    .select({ id: maintenanceRequests.id })
    .from(maintenanceRequests)
    .where(
      and(
        eq(maintenanceRequests.farmId, farmId),
        eq(maintenanceRequests.assetId, assetId),
        eq(maintenanceRequests.status, 'PENDING_APPROVAL'),
      ),
    )
    .limit(1);
  return Boolean(pending);
}

const NOTIFICATION_TITLES = {
  PENDING_APPROVAL: 'Yêu cầu bảo trì cần duyệt',
  CONFIRMED: 'Yêu cầu bảo trì đã được duyệt',
  REJECTED: 'Yêu cầu bảo trì bị từ chối',
};

/**
 * Employees report an asset that needs repair or inspection; an approver either
 * schedules the maintenance (CONFIRMED) or rejects the request with a reason.
 */
@Injectable()
export class MaintenanceRequestsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly warehousesService: WarehousesService,
    private readonly maintenanceService: MaintenanceService,
  ) {}

  async list(filters: MaintenanceRequestFilters) {
    const conditions = await this.scope(filters.farmId, filters.clerkUserId);
    if (filters.status)
      conditions.push(eq(maintenanceRequests.status, filters.status));
    if (filters.assetId)
      conditions.push(eq(maintenanceRequests.assetId, filters.assetId));
    if (filters.dateFrom)
      conditions.push(sql`${maintenanceRequests.createdAt} >= (${filters.dateFrom}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`);
    if (filters.dateTo)
      conditions.push(sql`${maintenanceRequests.createdAt} < ((${filters.dateTo}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`);
    if (filters.search) {
      const pattern = `%${filters.search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(
        or(
          ilike(assets.assetCode, pattern),
          ilike(items.name, pattern),
          ilike(maintenanceRequests.description, pattern),
        )!,
      );
    }
    const where = and(...conditions);
    const [data, [total]] = await Promise.all([
      this.databaseService.db
        .select({
          ...getTableColumns(maintenanceRequests),
          assetCode: assets.assetCode,
          itemName: items.name,
          maintenanceScheduledAt: maintenanceRecords.scheduledAt,
          maintenanceRecordStatus: maintenanceRecords.status,
          maintenanceStartedAt: maintenanceRecords.startedAt,
          maintenanceReceivedAt: maintenanceRecords.receivedAt,
          maintenanceCompletedAt: maintenanceRecords.completedAt,
          maintenanceResultNote: maintenanceRecords.resultNote,
          maintenanceReturnStatus: maintenanceRecords.returnStatus,
          maintenanceReturnRejectionReason:
            maintenanceRecords.returnRejectionReason,
          maintenanceFinalDecision: maintenanceRecords.finalDecision,
          maintenanceFinalDecisionNote: maintenanceRecords.finalDecisionNote,
          maintenanceNextDueDate: maintenanceRecords.nextDueDate,
          maintenanceExpectedReturnAt: maintenanceRecords.expectedReturnAt,
        })
        .from(maintenanceRequests)
        .innerJoin(
          assets,
          and(
            eq(assets.id, maintenanceRequests.assetId),
            eq(assets.farmId, maintenanceRequests.farmId),
          ),
        )
        .innerJoin(items, eq(items.id, assets.itemId))
        .leftJoin(
          maintenanceRecords,
          and(
            eq(maintenanceRecords.id, maintenanceRequests.maintenanceRecordId),
            eq(maintenanceRecords.farmId, maintenanceRequests.farmId),
          ),
        )
        .where(where)
        .orderBy(
          desc(maintenanceRequests.createdAt),
          desc(maintenanceRequests.id),
        )
        .limit(filters.pageSize)
        .offset(filters.offset),
      this.databaseService.db
        .select({ value: count() })
        .from(maintenanceRequests)
        .innerJoin(
          assets,
          and(
            eq(assets.id, maintenanceRequests.assetId),
            eq(assets.farmId, maintenanceRequests.farmId),
          ),
        )
        .innerJoin(items, eq(items.id, assets.itemId))
        .where(where),
    ]);
    const totalItems = Number(total?.value ?? 0);
    return {
      data,
      page: {
        number: filters.page,
        size: filters.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / filters.pageSize),
      },
    };
  }

  async get(id: string, farmId: string, clerkUserId: string) {
    const conditions = await this.scope(farmId, clerkUserId);
    const [request] = await this.databaseService.db
      .select({
        ...getTableColumns(maintenanceRequests),
        assetCode: assets.assetCode,
        itemName: items.name,
        requestedByName: requesterUsers.fullName,
        requestedByEmail: requesterUsers.email,
        reviewedByName: reviewerUsers.fullName,
        reviewedByEmail: reviewerUsers.email,
        maintenanceScheduledAt: maintenanceRecords.scheduledAt,
        maintenanceRecordStatus: maintenanceRecords.status,
        maintenanceStartedAt: maintenanceRecords.startedAt,
        maintenanceReceivedAt: maintenanceRecords.receivedAt,
        maintenanceCompletedAt: maintenanceRecords.completedAt,
        maintenanceResultNote: maintenanceRecords.resultNote,
        maintenanceLaborCost: maintenanceRecords.laborCost,
        maintenanceMaterialCost: maintenanceRecords.materialCost,
        maintenanceOtherCost: maintenanceRecords.otherCost,
        maintenanceReturnStatus: maintenanceRecords.returnStatus,
        maintenanceReturnRejectionReason:
          maintenanceRecords.returnRejectionReason,
        maintenanceReturnReviewedAt: maintenanceRecords.returnReviewedAt,
        maintenanceFinalDecision: maintenanceRecords.finalDecision,
        maintenanceFinalDecisionNote: maintenanceRecords.finalDecisionNote,
        maintenanceNextDueDate: maintenanceRecords.nextDueDate,
        maintenanceExpectedReturnAt: maintenanceRecords.expectedReturnAt,
      })
      .from(maintenanceRequests)
      .innerJoin(
        assets,
        and(
          eq(assets.id, maintenanceRequests.assetId),
          eq(assets.farmId, maintenanceRequests.farmId),
        ),
      )
      .innerJoin(items, eq(items.id, assets.itemId))
      .leftJoin(
        requesterMembers,
        eq(requesterMembers.id, maintenanceRequests.requestedByMemberId),
      )
      .leftJoin(requesterUsers, eq(requesterUsers.id, requesterMembers.userId))
      .leftJoin(
        reviewerMembers,
        eq(reviewerMembers.id, maintenanceRequests.reviewedByMemberId),
      )
      .leftJoin(reviewerUsers, eq(reviewerUsers.id, reviewerMembers.userId))
      .leftJoin(
        maintenanceRecords,
        and(
          eq(maintenanceRecords.id, maintenanceRequests.maintenanceRecordId),
          eq(maintenanceRecords.farmId, maintenanceRequests.farmId),
        ),
      )
      .where(and(eq(maintenanceRequests.id, id), ...conditions))
      .limit(1);
    if (!request) throw new NotFoundException('Maintenance request not found');
    return request;
  }

  async create(
    farmId: string,
    clerkUserId: string,
    input: CreateMaintenanceRequestDto,
  ) {
    const { memberId, roleCodes } =
      await this.warehousesService.getActiveMembership(farmId, clerkUserId);
    if (!roleCodes.includes('EMPLOYEE'))
      throw new ForbiddenException(
        'Only farm employees can request maintenance',
      );
    const requesterScope = await this.warehousesService.warehouseScope(
      farmId,
      clerkUserId,
    );
    const description = input.description.trim();
    if (description.length < 3)
      throw new BadRequestException(
        'Description must have at least 3 characters',
      );
    return this.databaseService.db
      .transaction(async (tx) => {
        const [asset] = await tx
          .select({ assetCode: assets.assetCode, status: assets.status })
          .from(assets)
          .where(and(eq(assets.id, input.assetId), eq(assets.farmId, farmId)))
          // Serializes with transfer requests, which lock the asset to mark it TRANSFER_PENDING.
          .for('update')
          .limit(1);
        if (!asset) throw new NotFoundException('Asset not found');
        await this.maintenanceService.assertAssetInScope(
          tx,
          input.assetId,
          requesterScope,
        );
        const [assetWarehouse] = await tx
          .select({ warehouseId: assetWarehouseId })
          .from(assets)
          .where(eq(assets.id, input.assetId));
        if (
          ['LOST', 'RETIRED', 'MAINTENANCE', 'TRANSFER_PENDING'].includes(
            asset.status,
          )
        )
          throw new ConflictException(
            'Asset is not eligible for a maintenance request',
          );
        await this.assertNoActiveMaintenance(tx, farmId, input.assetId);
        // The unique index stays the backstop; this gives the same 409 the transfer request uses.
        if (await pendingMaintenanceRequest(tx, farmId, input.assetId))
          throw new ConflictException(PENDING_MAINTENANCE_CONFLICT);
        const [request] = await tx
          .insert(maintenanceRequests)
          .values({
            farmId,
            assetId: input.assetId,
            requestedByMemberId: memberId,
            maintenanceType: input.maintenanceType,
            description,
          })
          .returning();
        await this.audit(tx, memberId, 'CREATE', null, request);
        await notifyFarmApprovers(
          tx,
          this.notification(request, asset.assetCode, 'PENDING_APPROVAL'),
          memberId,
          assetWarehouse?.warehouseId,
        );
        await notifyMaintenanceStaff(
          tx,
          this.notification(request, asset.assetCode, 'PENDING_APPROVAL'),
          assetWarehouse?.warehouseId,
          undefined,
          memberId,
        );
        return request;
      })
      .catch((error: unknown) => {
        const databaseError = error as {
          code?: string;
          constraint?: string;
          cause?: { code?: string; constraint?: string };
        };
        const constraint =
          databaseError?.constraint ?? databaseError?.cause?.constraint;
        if (constraint === 'ux_pending_maintenance_request_per_asset')
          throw new ConflictException(PENDING_MAINTENANCE_CONFLICT);
        throw error;
      });
  }

  async approve(
    id: string,
    farmId: string,
    clerkUserId: string,
    scheduledAt: string,
  ) {
    const reviewer = await this.reviewer(farmId, clerkUserId);
    return this.databaseService.db.transaction(async (tx) => {
      const { request, assetCode } = await this.lockPending(tx, id, farmId);
      await this.maintenanceService.assertAssetInScope(
        tx,
        request.assetId,
        reviewer.scope,
      );
      const maintenanceRecord = await this.maintenanceService.schedule(
        tx,
        farmId,
        reviewer.userId,
        {
          assetId: request.assetId,
          maintenanceType: request.maintenanceType,
          scheduledAt,
          description: request.description,
        },
      );
      const now = new Date().toISOString();
      const [updated] = await tx
        .update(maintenanceRequests)
        .set({
          status: 'CONFIRMED',
          reviewedByMemberId: reviewer.memberId,
          reviewedAt: now,
          maintenanceRecordId: maintenanceRecord.id,
          updatedAt: now,
        })
        .where(eq(maintenanceRequests.id, id))
        .returning();
      await this.audit(tx, reviewer.memberId, 'CONFIRM', request, updated);
      await notifyDocumentCreator(
        tx,
        this.notification(request, assetCode, 'CONFIRMED'),
        request.requestedByMemberId,
      );
      return { request: updated, maintenanceRecord };
    });
  }

  async reject(
    id: string,
    farmId: string,
    clerkUserId: string,
    rejectionReason: string,
  ) {
    const reviewer = await this.reviewer(farmId, clerkUserId);
    const reason = rejectionReason.trim();
    if (reason.length < 3)
      throw new BadRequestException(
        'Rejection reason must have at least 3 characters',
      );
    return this.databaseService.db.transaction(async (tx) => {
      const { request, assetCode } = await this.lockPending(tx, id, farmId);
      await this.maintenanceService.assertAssetInScope(
        tx,
        request.assetId,
        reviewer.scope,
      );
      const now = new Date().toISOString();
      const [updated] = await tx
        .update(maintenanceRequests)
        .set({
          status: 'REJECTED',
          rejectionReason: reason,
          reviewedByMemberId: reviewer.memberId,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(eq(maintenanceRequests.id, id))
        .returning();
      await this.audit(tx, reviewer.memberId, 'REJECT', request, updated);
      await notifyDocumentCreator(
        tx,
        {
          ...this.notification(request, assetCode, 'REJECTED'),
          rejectionReason: reason,
        },
        request.requestedByMemberId,
      );
      return updated;
    });
  }

  /** Approvers see every request of the farm; anyone else only their own; both only for assets of their warehouses. */
  private async scope(farmId: string, clerkUserId: string) {
    const { memberId, roleCodes } =
      await this.warehousesService.getActiveMembership(farmId, clerkUserId);
    const scope = await this.warehousesService.warehouseScope(
      farmId,
      clerkUserId,
    );
    const conditions = [eq(maintenanceRequests.farmId, farmId)];

    const canReview = roleCodes.some((role) =>
      [...FARM_ADMIN_ROLES, 'WAREHOUSE_MANAGER', 'MAINTENANCE_STAFF'].includes(
        role,
      ),
    );
    if (memberId && !canReview)
      conditions.push(eq(maintenanceRequests.requestedByMemberId, memberId));
    const scoped = assetInScope(maintenanceRequests.assetId, scope);
    if (scoped) conditions.push(scoped);
    return conditions;
  }

  // Maintenance staff and the assigned warehouse manager may process requests in scope.
  private async reviewer(farmId: string, clerkUserId: string) {
    const { memberId, scope } = await this.warehousesService.assertScopedAccess(
      farmId,
      clerkUserId,
      true,
      [...FARM_ADMIN_ROLES, 'WAREHOUSE_MANAGER', 'MAINTENANCE_STAFF'],
    );
    const [member] = await this.databaseService.db
      .select({ userId: farmMembers.userId })
      .from(farmMembers)
      .where(eq(farmMembers.id, memberId))
      .limit(1);
    return { memberId, userId: member.userId, scope };
  }

  private async lockPending(tx: Transaction, id: string, farmId: string) {
    const [request] = await tx
      .select()
      .from(maintenanceRequests)
      .where(
        and(
          eq(maintenanceRequests.id, id),
          eq(maintenanceRequests.farmId, farmId),
        ),
      )
      .for('update')
      .limit(1);
    if (!request) throw new NotFoundException('Maintenance request not found');
    if (request.status !== 'PENDING_APPROVAL')
      throw new ConflictException(
        'Only PENDING_APPROVAL maintenance requests can be reviewed',
      );
    const [asset] = await tx
      .select({ assetCode: assets.assetCode })
      .from(assets)
      .where(eq(assets.id, request.assetId))
      .limit(1);
    return { request, assetCode: asset?.assetCode ?? '' };
  }

  private async assertNoActiveMaintenance(
    tx: Transaction,
    farmId: string,
    assetId: string,
  ) {
    const [active] = await tx
      .select({ id: maintenanceRecords.id })
      .from(maintenanceRecords)
      .where(
        and(
          eq(maintenanceRecords.farmId, farmId),
          eq(maintenanceRecords.assetId, assetId),
          activeMaintenanceCondition,
        ),
      )
      .limit(1);
    if (active)
      throw new ConflictException(
        'Asset already has an active maintenance record',
      );
  }

  private notification(
    request: MaintenanceRequest,
    assetCode: string,
    status: keyof typeof NOTIFICATION_TITLES,
  ) {
    return {
      farmId: request.farmId,
      entityType: 'MAINTENANCE_REQUEST',
      entityId: request.id,
      documentCode: assetCode,
      documentKind: 'Yêu cầu bảo trì tài sản',
      status,
      title: NOTIFICATION_TITLES[status],
    };
  }

  /** `createdByMemberId` lets employees read the history of their own requests via GET /audit-logs. */
  private async audit(
    tx: Transaction,
    actorMemberId: string,
    action: 'CREATE' | 'CONFIRM' | 'REJECT',
    before: MaintenanceRequest | null,
    after: MaintenanceRequest,
  ) {
    const snapshot = (request: MaintenanceRequest) => ({
      createdByMemberId: request.requestedByMemberId,
      assetId: request.assetId,
      maintenanceType: request.maintenanceType,
      description: request.description,
      status: request.status,
      rejectionReason: request.rejectionReason,
      maintenanceRecordId: request.maintenanceRecordId,
    });
    await tx.insert(auditLogs).values({
      farmId: after.farmId,
      userId: sql`(SELECT user_id FROM farm_members WHERE id = ${actorMemberId})`,
      action,
      entityType: 'MAINTENANCE_REQUEST',
      entityId: after.id,
      oldData: before && snapshot(before),
      newData: snapshot(after),
    });
  }
}
