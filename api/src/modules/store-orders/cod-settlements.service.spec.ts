import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../db/database.service';
import { WarehousesService } from '../warehouses/warehouses.service';
import * as notificationEvents from '../notifications/notification-events';
import { CodSettlementsService } from './cod-settlements.service';

jest.mock('../notifications/notification-events', () => ({
  notifyCodSettlementApprovers: jest.fn().mockResolvedValue(undefined),
  notifyDocumentCreator: jest.fn().mockResolvedValue(undefined),
}));

describe('CodSettlementsService', () => {
  const farmId = '11111111-1111-4111-8111-111111111111';
  const warehouseA = '22222222-2222-4222-8222-222222222222';
  const warehouseB = '22222222-2222-4222-8222-222222222223';
  const shipperMemberId = '33333333-3333-4333-8333-333333333333';
  const managerMemberId = '44444444-4444-4444-8444-444444444444';
  const orderId1 = '55555555-5555-4555-8555-555555555551';
  const orderId2 = '55555555-5555-4555-8555-555555555552';
  const settlementId = '66666666-6666-4666-8666-666666666666';

  function makeSelectChain(rows: unknown[]) {
    const chain: {
      from: jest.Mock;
      innerJoin: jest.Mock;
      leftJoin: jest.Mock;
      where: jest.Mock;
      orderBy: jest.Mock;
      limit: jest.Mock;
      for: jest.Mock;
      then: (resolve: (value: unknown[]) => unknown) => Promise<unknown>;
    } = {
      from: jest.fn(() => chain),
      innerJoin: jest.fn(() => chain),
      leftJoin: jest.fn(() => chain),
      where: jest.fn(() => chain),
      orderBy: jest.fn(() => chain),
      limit: jest.fn(() => chain),
      for: jest.fn(() => Promise.resolve(rows)),
      then: (resolve) => Promise.resolve(rows).then(resolve),
    };
    return chain;
  }

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('lists eligible COD orders split into today vs earlier and sums with BigInt', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    try {
      const storeSelect = makeSelectChain([{ farmId }]);
      const ordersSelect = makeSelectChain([
        {
          id: orderId1,
          orderNumber: 12,
          warehouseId: warehouseA,
          warehouseName: 'Kho chính',
          recipientName: 'Nguyễn Văn A',
          phone: '0901234567',
          total: '250000',
          completedAt: '2026-12-04T09:00:00.000Z',
        },
        {
          id: orderId2,
          orderNumber: 11,
          warehouseId: warehouseA,
          warehouseName: 'Kho chính',
          recipientName: 'Trần Thị B',
          phone: '0907654321',
          total: '150000',
          completedAt: '2026-12-03T10:00:00.000Z',
        },
      ]);
      const db = {
        select: jest
          .fn()
          .mockReturnValueOnce(storeSelect)
          .mockReturnValueOnce(ordersSelect),
      };
      const warehousesService = {
        getActiveMembership: jest.fn().mockResolvedValue({
          memberId: shipperMemberId,
          roleCodes: ['DELIVERY_STAFF'],
        }),
        warehouseScope: jest.fn(),
      };
      const service = new CodSettlementsService(
        { db } as unknown as DatabaseService,
        warehousesService as unknown as WarehousesService,
      );

      const res = await service.eligibleOrders(farmId, 'shipper-user');
      expect(res.todayDate).toBe('2026-12-04');
      expect(res.orderCount).toBe(2);
      expect(res.totalAmount).toBe('400000');
      expect(res.orders[0]).toMatchObject({
        code: 'DH000012',
        isToday: true,
        completedDateVn: '2026-12-04',
      });
      expect(res.orders[1]).toMatchObject({
        code: 'DH000011',
        isToday: false,
        completedDateVn: '2026-12-03',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('denies eligibleOrders for non-delivery staff and non-store farms', async () => {
    const warehousesService = {
      getActiveMembership: jest.fn().mockResolvedValue({
        memberId: managerMemberId,
        roleCodes: ['STORE_MANAGER'],
      }),
      warehouseScope: jest.fn(),
    };
    const dbNonDelivery = {
      select: jest.fn().mockReturnValueOnce(makeSelectChain([{ farmId }])),
    };
    const service = new CodSettlementsService(
      { db: dbNonDelivery } as unknown as DatabaseService,
      warehousesService as unknown as WarehousesService,
    );
    await expect(
      service.eligibleOrders(farmId, 'manager-user'),
    ).rejects.toThrow(ForbiddenException);

    const dbNoStore = {
      select: jest
        .fn()
        .mockReturnValueOnce(makeSelectChain([]))
        .mockReturnValueOnce(makeSelectChain([])),
    };
    const serviceNoStore = new CodSettlementsService(
      { db: dbNoStore } as unknown as DatabaseService,
      warehousesService as unknown as WarehousesService,
    );
    await expect(
      serviceNoStore.eligibleOrders(farmId, 'shipper-user'),
    ).rejects.toThrow('Farm does not sell online');
  });

  it('validates create rules: duplicates, wrong shipper, already remitted, in-settlement, and mixed warehouses', async () => {
    const warehousesService = {
      getActiveMembership: jest.fn().mockResolvedValue({
        memberId: shipperMemberId,
        roleCodes: ['DELIVERY_STAFF'],
      }),
      warehouseScope: jest.fn(),
    };

    const makeServiceWithLockedOrders = (lockedRows: unknown[]) => {
      const tx = {
        select: jest.fn().mockReturnValueOnce(makeSelectChain(lockedRows)),
      };
      const db = {
        select: jest.fn(() => makeSelectChain([{ farmId }])),
        transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      };
      return new CodSettlementsService(
        { db } as unknown as DatabaseService,
        warehousesService as unknown as WarehousesService,
      );
    };

    await expect(
      makeServiceWithLockedOrders([]).create(farmId, 'shipper', {
        orderIds: [orderId1, orderId1],
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      makeServiceWithLockedOrders([]).create(farmId, 'shipper', {
        orderIds: [orderId1],
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      makeServiceWithLockedOrders([
        {
          id: orderId1,
          orderNumber: 1,
          shipperMemberId: managerMemberId,
          paymentMethod: 'COD',
          status: 'COMPLETED',
          codRemittedAt: null,
          codSettlementId: null,
          warehouseId: warehouseA,
          total: '100000',
        },
      ]).create(farmId, 'shipper', { orderIds: [orderId1] }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      makeServiceWithLockedOrders([
        {
          id: orderId1,
          orderNumber: 1,
          shipperMemberId,
          paymentMethod: 'COD',
          status: 'COMPLETED',
          codRemittedAt: '2026-12-04T01:00:00.000Z',
          codSettlementId: null,
          warehouseId: warehouseA,
          total: '100000',
        },
      ]).create(farmId, 'shipper', { orderIds: [orderId1] }),
    ).rejects.toThrow(ConflictException);

    await expect(
      makeServiceWithLockedOrders([
        {
          id: orderId1,
          orderNumber: 1,
          shipperMemberId,
          paymentMethod: 'COD',
          status: 'COMPLETED',
          codRemittedAt: null,
          codSettlementId: settlementId,
          warehouseId: warehouseA,
          total: '100000',
        },
      ]).create(farmId, 'shipper', { orderIds: [orderId1] }),
    ).rejects.toThrow(ConflictException);

    await expect(
      makeServiceWithLockedOrders([
        {
          id: orderId1,
          orderNumber: 1,
          shipperMemberId,
          paymentMethod: 'COD',
          status: 'COMPLETED',
          codRemittedAt: null,
          codSettlementId: null,
          warehouseId: warehouseA,
          total: '100000',
        },
        {
          id: orderId2,
          orderNumber: 2,
          shipperMemberId,
          paymentMethod: 'COD',
          status: 'COMPLETED',
          codRemittedAt: null,
          codSettlementId: null,
          warehouseId: warehouseB,
          total: '200000',
        },
      ]).create(farmId, 'shipper', { orderIds: [orderId1, orderId2] }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates settlement, locks orders, writes audit log and notifies approvers', async () => {
    const inserts: unknown[] = [];
    const updates: unknown[] = [];
    const tx = {
      select: jest.fn().mockReturnValueOnce(
        makeSelectChain([
          {
            id: orderId1,
            orderNumber: 10,
            shipperMemberId,
            paymentMethod: 'COD',
            status: 'COMPLETED',
            codRemittedAt: null,
            codSettlementId: null,
            warehouseId: warehouseA,
            total: '350000',
          },
          {
            id: orderId2,
            orderNumber: 11,
            shipperMemberId,
            paymentMethod: 'COD',
            status: 'COMPLETED',
            codRemittedAt: null,
            codSettlementId: null,
            warehouseId: warehouseA,
            total: '150000',
          },
        ]),
      ),
      insert: jest.fn(() => ({
        values: (payload: unknown) => {
          inserts.push(payload);
          return {
            returning: () =>
              Promise.resolve([
                {
                  id: settlementId,
                  settlementNumber: 1,
                  farmId,
                  warehouseId: warehouseA,
                  shipperMemberId,
                  orderCount: 2,
                  totalAmount: '500000',
                },
              ]),
          };
        },
      })),
      update: jest.fn(() => ({
        set: (payload: unknown) => ({
          where: () => {
            updates.push(payload);
            return Promise.resolve();
          },
        }),
      })),
    };
    const db = {
      select: jest.fn(() => makeSelectChain([{ farmId }])),
      transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    };
    const warehousesService = {
      getActiveMembership: jest.fn().mockResolvedValue({
        memberId: shipperMemberId,
        roleCodes: ['DELIVERY_STAFF'],
      }),
      warehouseScope: jest.fn(),
    };
    const service = new CodSettlementsService(
      { db } as unknown as DatabaseService,
      warehousesService as unknown as WarehousesService,
    );
    const getSpy = jest
      .spyOn(service, 'get')
      .mockResolvedValue({ id: settlementId, code: 'KT000001' } as never);

    const res = await service.create(farmId, 'shipper', {
      orderIds: [orderId2, orderId1],
      settlementDate: '2026-12-04',
      note: ' Nộp cuối ngày ',
    });

    expect(res).toEqual({ id: settlementId, code: 'KT000001' });
    expect(getSpy).toHaveBeenCalledWith(farmId, 'shipper', settlementId);
    expect(inserts[0]).toMatchObject({
      farmId,
      warehouseId: warehouseA,
      shipperMemberId,
      settlementDate: '2026-12-04',
      orderCount: 2,
      totalAmount: '500000',
      note: 'Nộp cuối ngày',
      status: 'PENDING_APPROVAL',
    });
    expect(updates).toContainEqual(
      expect.objectContaining({ codSettlementId: settlementId }),
    );
    expect(
      notificationEvents.notifyCodSettlementApprovers,
    ).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        entityType: 'COD_SETTLEMENT',
        entityId: settlementId,
        documentCode: 'KT000001',
        status: 'PENDING_APPROVAL',
      }),
      shipperMemberId,
      warehouseA,
    );
  });

  it('enforces warehouse scope and non-admin self-approval rules on confirm, and remits orders atomically', async () => {
    const baseSettlement = {
      id: settlementId,
      settlementNumber: 7,
      farmId,
      warehouseId: warehouseA,
      shipperMemberId,
      status: 'PENDING_APPROVAL' as const,
      orderCount: 2,
      totalAmount: '500000',
    };

    const makeConfirmService = (opts: {
      roleCodes: string[];
      memberId?: string;
      warehouseScope?: string[] | null;
      settlement?: typeof baseSettlement;
      orders?: unknown[];
    }) => {
      const updates: unknown[] = [];
      const inserts: unknown[] = [];
      const tx = {
        select: jest
          .fn()
          .mockReturnValueOnce(
            makeSelectChain([opts.settlement ?? baseSettlement]),
          )
          .mockReturnValueOnce(
            makeSelectChain([{ orderId: orderId1 }, { orderId: orderId2 }]),
          )
          .mockReturnValueOnce(
            makeSelectChain(
              opts.orders ?? [
                {
                  id: orderId1,
                  orderNumber: 1,
                  farmId,
                  shipperMemberId,
                  paymentMethod: 'COD',
                  status: 'COMPLETED',
                  codRemittedAt: null,
                  codSettlementId: settlementId,
                  total: '300000',
                },
                {
                  id: orderId2,
                  orderNumber: 2,
                  farmId,
                  shipperMemberId,
                  paymentMethod: 'COD',
                  status: 'COMPLETED',
                  codRemittedAt: null,
                  codSettlementId: settlementId,
                  total: '200000',
                },
              ],
            ),
          ),
        update: jest.fn(() => ({
          set: (payload: unknown) => ({
            where: () => {
              updates.push(payload);
              return Promise.resolve();
            },
          }),
        })),
        insert: jest.fn(() => ({
          values: (payload: unknown) => {
            inserts.push(payload);
            return Promise.resolve();
          },
        })),
      };
      const db = {
        select: jest.fn(() => makeSelectChain([{ farmId }])),
        transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      };
      const warehousesService = {
        getActiveMembership: jest.fn().mockResolvedValue({
          memberId: opts.memberId ?? managerMemberId,
          roleCodes: opts.roleCodes,
        }),
        warehouseScope: jest
          .fn()
          .mockResolvedValue(opts.warehouseScope ?? [warehouseA]),
      };
      const service = new CodSettlementsService(
        { db } as unknown as DatabaseService,
        warehousesService as unknown as WarehousesService,
      );
      jest
        .spyOn(service, 'get')
        .mockResolvedValue({ id: settlementId } as never);
      return { service, updates, inserts };
    };

    // Pure delivery staff cannot confirm
    await expect(
      makeConfirmService({ roleCodes: ['DELIVERY_STAFF'] }).service.confirm(
        farmId,
        'shipper',
        settlementId,
      ),
    ).rejects.toThrow(ForbiddenException);

    // Warehouse manager outside assigned warehouse cannot confirm
    await expect(
      makeConfirmService({
        roleCodes: ['WAREHOUSE_MANAGER'],
        warehouseScope: [warehouseB],
      }).service.confirm(farmId, 'wh-mgr', settlementId),
    ).rejects.toThrow('This warehouse is not one of your assigned warehouses');

    // Non-admin holding both DELIVERY_STAFF and WAREHOUSE_MANAGER cannot self-approve
    await expect(
      makeConfirmService({
        roleCodes: ['DELIVERY_STAFF', 'WAREHOUSE_MANAGER'],
        memberId: shipperMemberId,
        warehouseScope: [warehouseA],
      }).service.confirm(farmId, 'dual', settlementId),
    ).rejects.toThrow('You cannot review your own COD settlement');

    // Assigned warehouse manager confirms and remits all orders
    const okWh = makeConfirmService({
      roleCodes: ['WAREHOUSE_MANAGER'],
      warehouseScope: [warehouseA],
    });
    await okWh.service.confirm(farmId, 'wh-mgr', settlementId);
    expect(okWh.updates).toContainEqual(
      expect.objectContaining({
        codRemittedByMemberId: managerMemberId,
      }),
    );
    expect(okWh.updates).toContainEqual(
      expect.objectContaining({
        status: 'CONFIRMED',
        reviewedByMemberId: managerMemberId,
      }),
    );
    expect(okWh.inserts).toContainEqual(
      expect.objectContaining({
        action: 'COD_SETTLEMENT_CONFIRM',
        entityType: 'COD_SETTLEMENT',
      }),
    );
    expect(okWh.inserts).toContainEqual(
      expect.objectContaining({
        action: 'COD_REMIT',
        entityType: 'STORE_ORDER',
      }),
    );
    expect(notificationEvents.notifyDocumentCreator).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: 'COD_SETTLEMENT',
        status: 'CONFIRMED',
        documentCode: 'KT000007',
      }),
      shipperMemberId,
    );
  });

  it('rejects settlement, clears store_orders.codSettlementId, and notifies shipper with reason', async () => {
    const updates: unknown[] = [];
    const tx = {
      select: jest.fn().mockReturnValueOnce(
        makeSelectChain([
          {
            id: settlementId,
            settlementNumber: 9,
            farmId,
            warehouseId: warehouseA,
            shipperMemberId,
            status: 'PENDING_APPROVAL',
            orderCount: 1,
            totalAmount: '100000',
          },
        ]),
      ),
      update: jest.fn(() => ({
        set: (payload: unknown) => ({
          where: () => {
            updates.push(payload);
            return Promise.resolve();
          },
        }),
      })),
      insert: jest.fn(() => ({
        values: () => Promise.resolve(),
      })),
    };
    const db = {
      select: jest.fn(() => makeSelectChain([{ farmId }])),
      transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    };
    const warehousesService = {
      getActiveMembership: jest.fn().mockResolvedValue({
        memberId: managerMemberId,
        roleCodes: ['STORE_MANAGER'],
      }),
      warehouseScope: jest.fn(),
    };
    const service = new CodSettlementsService(
      { db } as unknown as DatabaseService,
      warehousesService as unknown as WarehousesService,
    );
    jest.spyOn(service, 'get').mockResolvedValue({ id: settlementId } as never);

    await service.reject(farmId, 'store-mgr', settlementId, 'Thiếu 20.000đ');
    expect(updates).toContainEqual(
      expect.objectContaining({ codSettlementId: null }),
    );
    expect(updates).toContainEqual(
      expect.objectContaining({
        status: 'REJECTED',
        rejectionReason: 'Thiếu 20.000đ',
        reviewedByMemberId: managerMemberId,
      }),
    );
    expect(notificationEvents.notifyDocumentCreator).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        entityType: 'COD_SETTLEMENT',
        status: 'REJECTED',
        rejectionReason: 'Thiếu 20.000đ',
      }),
      shipperMemberId,
    );
  });

  it('allows shipper to cancel own pending settlement and blocks others or non-pending', async () => {
    const makeCancelService = (
      callerId: string,
      status: 'PENDING_APPROVAL' | 'CONFIRMED',
    ) => {
      const updates: unknown[] = [];
      const tx = {
        select: jest.fn().mockReturnValueOnce(
          makeSelectChain([
            {
              id: settlementId,
              settlementNumber: 3,
              farmId,
              warehouseId: warehouseA,
              shipperMemberId,
              status,
              orderCount: 1,
              totalAmount: '100000',
            },
          ]),
        ),
        update: jest.fn(() => ({
          set: (payload: unknown) => ({
            where: () => {
              updates.push(payload);
              return Promise.resolve();
            },
          }),
        })),
        insert: jest.fn(() => ({
          values: () => Promise.resolve(),
        })),
      };
      const db = {
        select: jest.fn(() => makeSelectChain([{ farmId }])),
        transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      };
      const warehousesService = {
        getActiveMembership: jest.fn().mockResolvedValue({
          memberId: callerId,
          roleCodes: ['DELIVERY_STAFF'],
        }),
        warehouseScope: jest.fn(),
      };
      const service = new CodSettlementsService(
        { db } as unknown as DatabaseService,
        warehousesService as unknown as WarehousesService,
      );
      jest
        .spyOn(service, 'get')
        .mockResolvedValue({ id: settlementId } as never);
      return { service, updates };
    };

    await expect(
      makeCancelService(managerMemberId, 'PENDING_APPROVAL').service.cancel(
        farmId,
        'other',
        settlementId,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      makeCancelService(shipperMemberId, 'CONFIRMED').service.cancel(
        farmId,
        'shipper',
        settlementId,
      ),
    ).rejects.toThrow(ConflictException);

    const ok = makeCancelService(shipperMemberId, 'PENDING_APPROVAL');
    await ok.service.cancel(farmId, 'shipper', settlementId);
    expect(ok.updates).toContainEqual(
      expect.objectContaining({ codSettlementId: null }),
    );
    expect(ok.updates).toContainEqual(
      expect.objectContaining({ status: 'CANCELLED' }),
    );
  });
});
