import { StoreOrdersService } from './store-orders.service';
import { DatabaseService } from '../../db/database.service';
import { CommerceService } from '../commerce/commerce.service';
import { WarehousesService } from '../warehouses/warehouses.service';

describe('delivery assignment', () => {
  const farm = '11111111-1111-4111-8111-111111111111';
  const orderId = '22222222-2222-4222-8222-222222222222';
  const memberId = '33333333-3333-4333-8333-333333333333';
  const managerId = '44444444-4444-4444-8444-444444444444';
  const updates: unknown[] = [];
  let selected: unknown[] = [{ id: memberId }];
  const chain: Record<string, jest.Mock> = {};
  for (const method of ['from', 'innerJoin', 'where'])
    chain[method] = jest.fn(() => chain);
  chain.limit = jest.fn(() => Promise.resolve(selected));
  const tx = {
    select: jest.fn(() => chain),
    update: jest.fn(() => ({
      set: (data: unknown) => ({
        where: () => {
          updates.push(data);
          return Promise.resolve();
        },
      }),
    })),
  };
  const database = {
    db: {
      transaction: async (fn: (db: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
  const service = new StoreOrdersService(
    database as unknown as DatabaseService,
    {} as CommerceService,
    {} as WarehousesService,
  );
  const internal = service as unknown as {
    lockOrder: jest.Mock;
    auditOrder: jest.Mock;
    deliveryMember: jest.Mock;
  };
  beforeEach(() => {
    updates.length = 0;
    selected = [{ id: memberId }];
    internal.lockOrder = jest.fn().mockResolvedValue({
      id: orderId,
      farmId: farm,
      status: 'CONFIRMED',
      shipperMemberId: null,
    });
    internal.auditOrder = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(service, 'staffMember').mockResolvedValue(managerId);
    jest.spyOn(service, 'staffGet').mockResolvedValue({} as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('assigns an active delivery member and records the change', async () => {
    await service.assignDelivery(farm, 'manager', orderId, memberId);
    expect(updates).toContainEqual(
      expect.objectContaining({ shipperMemberId: memberId }),
    );
    expect(internal.auditOrder).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      managerId,
      'DELIVERY_ASSIGN',
      { previousShipperMemberId: null, shipperMemberId: memberId },
    );
  });
  it('rejects missing or cross-farm staff and non-assignable orders', async () => {
    selected = [];
    await expect(
      service.assignDelivery(farm, 'manager', orderId, memberId),
    ).rejects.toThrow('Delivery staff is not active');
    internal.lockOrder.mockResolvedValue({ status: 'COMPLETED' });
    await expect(
      service.assignDelivery(farm, 'manager', orderId, memberId),
    ).rejects.toThrow('Only confirmed or shipping');
    expect(updates).toHaveLength(0);
  });
  it('cancels a shipping assignment by returning the order to the confirmed queue', async () => {
    internal.lockOrder.mockResolvedValue({
      id: orderId,
      farmId: farm,
      status: 'SHIPPING',
      shipperMemberId: memberId,
    });
    await service.assignDelivery(farm, 'manager', orderId, null);
    expect(updates).toContainEqual(
      expect.objectContaining({
        status: 'CONFIRMED',
        shipperMemberId: null,
        shippedAt: null,
      }),
    );
  });
  it('prevents managers and non-delivery roles from processing an order even through the service', async () => {
    internal.deliveryMember = jest.fn().mockResolvedValue({
      memberId: managerId,
      manages: true,
      isDeliveryStaff: true,
    });
    await expect(service.ship(farm, 'manager', orderId)).rejects.toThrow(
      'Delivery staff role is required',
    );
    await expect(service.complete(farm, 'manager', orderId)).rejects.toThrow(
      'Delivery staff role is required',
    );
    await expect(
      service.returnDelivery(farm, 'manager', orderId, 'reason'),
    ).rejects.toThrow('Delivery staff role is required');
  });
  it('prevents a different delivery member from accepting an assigned order', async () => {
    internal.deliveryMember = jest.fn().mockResolvedValue({
      memberId: managerId,
      manages: false,
      isDeliveryStaff: true,
    });
    internal.lockOrder.mockResolvedValue({
      status: 'CONFIRMED',
      stockIssueId: orderId,
      shipperMemberId: memberId,
    });
    await expect(service.ship(farm, 'shipper', orderId)).rejects.toThrow(
      'Only the shipper',
    );
    expect(updates).toHaveLength(0);
  });
});
