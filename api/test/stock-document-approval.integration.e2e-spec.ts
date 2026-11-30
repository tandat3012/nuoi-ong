import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DatabaseService } from '../src/db/database.service';
import * as schema from '../src/db/schema';
import { StockCountsService } from '../src/modules/warehouses/stock-counts.service';
import { StockIssuesService } from '../src/modules/warehouses/stock-issues.service';
import { StockReceiptsService } from '../src/modules/warehouses/stock-receipts.service';
import { StockTransfersService } from '../src/modules/warehouses/stock-transfers.service';
import { WarehousesService } from '../src/modules/warehouses/warehouses.service';
import { AuditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import type { NumberingOptionsInput } from '../src/modules/warehouses/stock-document-code';

// Approval rules for all four stock documents, with real farm authorization:
// approvers confirm drafts directly, employees submit their own drafts for review.
describe('Stock document approval rules', () => {
  jest.setTimeout(30_000);
  const tag = `doc-approval-${randomUUID().slice(0, 12)}`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });
  const database = { db } as unknown as DatabaseService;
  const authorization = new WarehousesService(database);
  const receipts = new StockReceiptsService(database, authorization);
  const issues = new StockIssuesService(database, authorization);
  const transfers = new StockTransfersService(database, authorization);
  const counts = new StockCountsService(database, authorization);
  const auditLogs = new AuditLogsService(database, authorization);
  const farm = randomUUID();
  const warehouse = randomUUID(),
    target = randomUUID();
  const category = randomUUID(),
    unit = randomUUID(),
    item = randomUUID();
  const actors = {
    owner: { id: randomUUID(), member: randomUUID(), role: 'FARM_OWNER' },
    admin: { id: randomUUID(), member: randomUUID(), role: 'ADMIN' },
    manager: {
      id: randomUUID(),
      member: randomUUID(),
      role: 'WAREHOUSE_MANAGER',
    },
    // A warehouse manager assigned to no warehouse of this farm.
    outsider: {
      id: randomUUID(),
      member: randomUUID(),
      role: 'WAREHOUSE_MANAGER',
    },
    creator: { id: randomUUID(), member: randomUUID(), role: 'EMPLOYEE' },
    peer: { id: randomUUID(), member: randomUUID(), role: 'EMPLOYEE' },
    guest: { id: randomUUID(), member: randomUUID(), role: 'GUEST' },
  };
  type Actor = keyof typeof actors;
  const userIds = Object.values(actors).map((actor) => actor.id);
  const memberIds = Object.values(actors).map((actor) => actor.member);
  const clerk = (actor: Actor) => `${tag}-${actor}`;
  const line = { itemId: item, quantity: '1' };
  let fixturesCreated = false;
  const entityTypes: Record<string, string> = {
    receipt: 'STOCK_RECEIPT',
    issue: 'STOCK_ISSUE',
    transfer: 'STOCK_TRANSFER',
    count: 'STOCK_COUNT',
  };

  const cases = [
    {
      type: 'receipt',
      table: 'stock_receipts',
      create: async (actor: Actor, extra: NumberingOptionsInput = {}) =>
        (
          await receipts.createReceipt(farm, clerk(actor), {
            ...extra,
            warehouseId: warehouse,
            receiptCode: randomUUID(),
            items: [line],
          })
        ).receipt.id,
      list: (actor: Actor) =>
        receipts.listReceipts({
          farmId: farm,
          clerkUserId: clerk(actor),
          page: 1,
          pageSize: 20,
          offset: 0,
        }),
      get: (id: string, actor: Actor) =>
        receipts.getReceipt(id, farm, clerk(actor)),
      update: (id: string, actor: Actor) =>
        receipts.updateReceipt(id, farm, clerk(actor), { note: tag }),
      edit: (id: string, actor: Actor, body: NumberingOptionsInput) =>
        receipts.updateReceipt(id, farm, clerk(actor), body),
      cancel: (id: string, actor: Actor) =>
        receipts.cancelReceipt(id, farm, clerk(actor)),
      submit: (id: string, actor: Actor) =>
        receipts.submitReceipt(id, farm, clerk(actor)),
      confirm: (id: string, actor: Actor) =>
        receipts.confirmReceipt(id, farm, clerk(actor)),
      reject: (id: string, actor: Actor, reason = 'Sai số lượng') =>
        receipts.rejectReceipt(id, farm, clerk(actor), reason),
      sourceAfterConfirm: '21.000',
    },
    {
      type: 'issue',
      table: 'stock_issues',
      create: async (actor: Actor, extra: NumberingOptionsInput = {}) =>
        (
          await issues.create(farm, clerk(actor), {
            ...extra,
            warehouseId: warehouse,
            issueCode: randomUUID(),
            items: [line],
          })
        ).issue.id,
      list: (actor: Actor) =>
        issues.list({
          farmId: farm,
          clerkUserId: clerk(actor),
          page: 1,
          pageSize: 20,
          offset: 0,
        }),
      get: (id: string, actor: Actor) => issues.get(id, farm, clerk(actor)),
      update: (id: string, actor: Actor) =>
        issues.update(id, farm, clerk(actor), { note: tag }),
      edit: (id: string, actor: Actor, body: NumberingOptionsInput) =>
        issues.update(id, farm, clerk(actor), body),
      cancel: (id: string, actor: Actor) =>
        issues.cancel(id, farm, clerk(actor)),
      submit: (id: string, actor: Actor) =>
        issues.submit(id, farm, clerk(actor)),
      confirm: (id: string, actor: Actor) =>
        issues.confirm(id, farm, clerk(actor)),
      reject: (id: string, actor: Actor, reason = 'Sai số lượng') =>
        issues.reject(id, farm, clerk(actor), reason),
      sourceAfterConfirm: '19.000',
    },
    {
      type: 'transfer',
      table: 'stock_transfers',
      create: async (actor: Actor, extra: NumberingOptionsInput = {}) =>
        (
          await transfers.create(farm, clerk(actor), {
            ...extra,
            fromWarehouseId: warehouse,
            toWarehouseId: target,
            transferCode: randomUUID(),
            items: [line],
          })
        ).transfer.id,
      list: (actor: Actor) =>
        transfers.list({
          farmId: farm,
          clerkUserId: clerk(actor),
          page: 1,
          pageSize: 20,
          offset: 0,
        }),
      get: (id: string, actor: Actor) => transfers.get(id, farm, clerk(actor)),
      update: (id: string, actor: Actor) =>
        transfers.update(id, farm, clerk(actor), { note: tag }),
      edit: (id: string, actor: Actor, body: NumberingOptionsInput) =>
        transfers.update(id, farm, clerk(actor), body),
      cancel: (id: string, actor: Actor) =>
        transfers.cancel(id, farm, clerk(actor)),
      submit: (id: string, actor: Actor) =>
        transfers.submit(id, farm, clerk(actor)),
      // Two steps: the source dispatches, then the destination receives.
      confirm: async (id: string, actor: Actor) => {
        await transfers.confirm(id, farm, clerk(actor));
        return transfers.receive(id, farm, clerk(actor));
      },
      reject: (id: string, actor: Actor, reason = 'Sai số lượng') =>
        transfers.reject(id, farm, clerk(actor), reason),
      sourceAfterConfirm: '19.000',
    },
    {
      type: 'count',
      table: 'stock_counts',
      create: async (actor: Actor, extra: NumberingOptionsInput = {}) =>
        (
          await counts.create(farm, clerk(actor), {
            ...extra,
            warehouseId: warehouse,
            countCode: randomUUID(),
            items: [{ itemId: item, actualQuantity: '22' }],
          })
        ).count.id,
      list: (actor: Actor) =>
        counts.list({
          farmId: farm,
          clerkUserId: clerk(actor),
          page: 1,
          pageSize: 20,
          offset: 0,
        }),
      get: (id: string, actor: Actor) => counts.get(id, farm, clerk(actor)),
      update: (id: string, actor: Actor) =>
        counts.update(id, farm, clerk(actor), { note: tag }),
      edit: (id: string, actor: Actor, body: NumberingOptionsInput) =>
        counts.update(id, farm, clerk(actor), body),
      cancel: (id: string, actor: Actor) =>
        counts.cancel(id, farm, clerk(actor)),
      submit: (id: string, actor: Actor) =>
        counts.submit(id, farm, clerk(actor)),
      // A count with a difference needs an approver other than its author
      // (P0-01); the shared cases create as the owner, so the admin approves.
      confirm: (id: string, actor: Actor) =>
        counts.confirm(id, farm, clerk(actor === 'owner' ? 'admin' : actor)),
      reject: (id: string, actor: Actor, reason = 'Sai số lượng') =>
        counts.reject(id, farm, clerk(actor), reason),
      sourceAfterConfirm: '22.000',
    },
  ];

  const statusOf = async (table: string, id: string) =>
    (
      await pool.query<{
        status: string;
        rejection_reason: string | null;
        rejected_by_member_id: string | null;
      }>(
        `SELECT status, rejection_reason, rejected_by_member_id FROM ${table} WHERE id=$1`,
        [id],
      )
    ).rows[0];
  const sourceQuantity = async () =>
    (
      await pool.query<{ quantity_on_hand: string }>(
        'SELECT quantity_on_hand FROM inventory_balances WHERE warehouse_id=$1 AND item_id=$2',
        [warehouse, item],
      )
    ).rows[0].quantity_on_hand;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
    await db.transaction(async (tx) => {
      await tx.insert(schema.farms).values({ id: farm, code: tag, name: tag });
      await tx.insert(schema.users).values(
        Object.entries(actors).map(([name, actor]) => ({
          id: actor.id,
          authProviderUserId: clerk(name as Actor),
          email: `${clerk(name as Actor)}@example.local`,
        })),
      );
      await tx.insert(schema.farmMembers).values(
        Object.values(actors).map((actor) => ({
          id: actor.member,
          userId: actor.id,
          farmId: farm,
        })),
      );
      for (const actor of Object.values(actors)) {
        await tx
          .insert(schema.roles)
          .values({
            code: actor.role,
            name: actor.role,
            scope: actor.role === 'ADMIN' ? 'SYSTEM' : 'FARM',
          })
          .onConflictDoNothing();
        const [role] = await tx
          .select({ id: schema.roles.id })
          .from(schema.roles)
          .where(eq(schema.roles.code, actor.role));
        await tx
          .insert(schema.farmMemberRoles)
          .values({ farmMemberId: actor.member, roleId: role.id });
      }
      await tx
        .insert(schema.categories)
        .values({ id: category, code: tag, name: tag });
      await tx.insert(schema.units).values({ id: unit, code: tag, name: tag });
      await tx.insert(schema.items).values({
        id: item,
        farmId: farm,
        categoryId: category,
        unitId: unit,
        code: tag,
        name: tag,
        itemType: 'MATERIAL',
        trackingMode: 'QUANTITY',
      });
      await tx.insert(schema.warehouses).values([
        { id: warehouse, farmId: farm, code: 'SOURCE', name: tag },
        { id: target, farmId: farm, code: 'TARGET', name: tag },
      ]);
      // Everyone works in both warehouses except the outsider.
      await tx.insert(schema.farmMemberWarehouses).values(
        Object.entries(actors)
          .filter(([name]) => name !== 'outsider')
          .flatMap(([, actor]) =>
            [warehouse, target].map((warehouseId) => ({
              farmMemberId: actor.member,
              warehouseId,
            })),
          ),
      );
    });
    fixturesCreated = true;
  });

  beforeEach(async () => {
    await pool.query('DELETE FROM notifications WHERE farm_id=$1', [farm]);
    await pool.query('DELETE FROM audit_logs WHERE farm_id=$1', [farm]);
    await pool.query('DELETE FROM inventory_transactions WHERE farm_id=$1', [
      farm,
    ]);
    for (const { table } of cases)
      await pool.query(`DELETE FROM ${table} WHERE farm_id=$1`, [farm]);
    await pool.query('DELETE FROM inventory_balances WHERE farm_id=$1', [farm]);
    await db.insert(schema.inventoryBalances).values({
      farmId: farm,
      warehouseId: warehouse,
      itemId: item,
      quantityOnHand: '20',
    });
  });

  afterAll(async () => {
    try {
      if (fixturesCreated) {
        await pool.query('DELETE FROM notifications WHERE farm_id=$1', [farm]);
        await pool.query('DELETE FROM audit_logs WHERE farm_id=$1', [farm]);
        await pool.query(
          'DELETE FROM inventory_transactions WHERE farm_id=$1',
          [farm],
        );
        for (const { table } of cases)
          await pool.query(`DELETE FROM ${table} WHERE farm_id=$1`, [farm]);
        await pool.query('DELETE FROM inventory_balances WHERE farm_id=$1', [
          farm,
        ]);
        await pool.query('DELETE FROM items WHERE id=$1', [item]);
        await pool.query(
          'DELETE FROM farm_member_warehouses WHERE farm_member_id=ANY($1::uuid[])',
          [memberIds],
        );
        await pool.query('DELETE FROM warehouses WHERE farm_id=$1', [farm]);
        await pool.query('DELETE FROM categories WHERE id=$1', [category]);
        await pool.query('DELETE FROM units WHERE id=$1', [unit]);
        await pool.query(
          'DELETE FROM farm_member_roles WHERE farm_member_id=ANY($1::uuid[])',
          [memberIds],
        );
        await pool.query('DELETE FROM farm_members WHERE farm_id=$1', [farm]);
        await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [
          userIds,
        ]);
        await pool.query(
          'DELETE FROM stock_document_counters WHERE farm_id=$1',
          [farm],
        );
        await pool.query('DELETE FROM farms WHERE id=$1', [farm]);
      }
    } finally {
      await pool.end();
    }
  });

  describe.each(cases)('$type', (document) => {
    it('shows employees only their own documents; approvers see all', async () => {
      const own = await document.create('creator');
      const others = await document.create('peer');
      const creatorView = await document.list('creator');
      expect(creatorView.data.map((row: { id: string }) => row.id)).toEqual([
        own,
      ]);
      expect(creatorView.page.totalItems).toBe(1);
      await expect(document.get(own, 'creator')).resolves.toBeDefined();
      await expect(document.get(others, 'creator')).rejects.toThrow(
        'not found',
      );
      expect((await document.list('owner')).page.totalItems).toBe(2);
      expect((await document.list('admin')).page.totalItems).toBe(2);
      // Warehouse managers approve other members' documents, so they must see them.
      expect((await document.list('manager')).page.totalItems).toBe(2);
      await expect(document.get(others, 'owner')).resolves.toBeDefined();
      await expect(document.get(others, 'manager')).resolves.toBeDefined();
      // Not assigned to the warehouse: sees nothing, approves nothing.
      expect((await document.list('outsider')).page.totalItems).toBe(0);
      await expect(document.get(others, 'outsider')).rejects.toThrow(
        'not found',
      );
      await expect(document.confirm(others, 'outsider')).rejects.toThrow(
        'assigned warehouses',
      );
    });

    it('lets an approver confirm a draft directly', async () => {
      const id = await document.create('owner');
      await document.confirm(id, 'owner');
      expect((await statusOf(document.table, id)).status).toBe('CONFIRMED');
      expect(await sourceQuantity()).toBe(document.sourceAfterConfirm);
    });

    it('makes an employee submit their own draft before an approver confirms it', async () => {
      const id = await document.create('creator');
      await document.update(id, 'creator');
      await expect(document.confirm(id, 'creator')).rejects.toThrow(
        'Warehouse write permission is required',
      );
      await document.submit(id, 'creator');
      expect((await statusOf(document.table, id)).status).toBe(
        'PENDING_APPROVAL',
      );
      // A submitted document can be neither edited, withdrawn nor resubmitted.
      await expect(document.update(id, 'creator')).rejects.toThrow(/edited/);
      await expect(document.cancel(id, 'creator')).rejects.toThrow(/cancelled/);
      await expect(document.submit(id, 'creator')).rejects.toThrow(/submitted/);
      expect(await sourceQuantity()).toBe('20.000');
      await document.confirm(id, 'owner');
      expect((await statusOf(document.table, id)).status).toBe('CONFIRMED');
      expect(await sourceQuantity()).toBe(document.sourceAfterConfirm);
    });

    it("keeps employees away from another member's draft, but not approvers", async () => {
      const id = await document.create('creator');
      const own = 'Only your own documents can be changed';
      await expect(document.update(id, 'peer')).rejects.toThrow(own);
      await expect(document.submit(id, 'peer')).rejects.toThrow(own);
      await expect(document.cancel(id, 'peer')).rejects.toThrow(own);
      await document.cancel(id, 'owner');
      expect((await statusOf(document.table, id)).status).toBe('CANCELLED');
    });

    it('does not let a guest create documents', async () => {
      await expect(document.create('guest')).rejects.toThrow(
        'Stock document permission is required',
      );
    });

    it('rejects only pending documents, with a reason, and keeps REJECTED final', async () => {
      const id = await document.create('creator');
      await expect(document.reject(id, 'owner')).rejects.toThrow(
        /PENDING_APPROVAL/,
      );
      await document.submit(id, 'creator');
      await expect(document.reject(id, 'creator')).rejects.toThrow(
        'Warehouse write permission is required',
      );
      await expect(document.reject(id, 'owner', '   ')).rejects.toThrow(
        'Rejection reason is required',
      );
      await document.reject(id, 'owner', '  Sai số lượng  ');
      expect(await statusOf(document.table, id)).toEqual({
        status: 'REJECTED',
        rejection_reason: 'Sai số lượng',
        rejected_by_member_id: actors.owner.member,
      });
      await expect(document.confirm(id, 'owner')).rejects.toThrow(/confirmed/);
      await expect(document.submit(id, 'creator')).rejects.toThrow(/submitted/);
      await expect(document.cancel(id, 'owner')).rejects.toThrow(/cancelled/);
      expect(await sourceQuantity()).toBe('20.000');
    });

    it('notifies approvers on submit and the creator on review, but never the actor', async () => {
      const normalize = (rows: string[][]) =>
        [...rows].sort((a, b) =>
          JSON.stringify(a).localeCompare(JSON.stringify(b)),
        );
      const notificationType = (state: string) =>
        `${entityTypes[document.type]}_${state}`;
      const notified = async (id: string) =>
        (
          await pool.query<{ user_id: string; type: string }>(
            'SELECT user_id, type FROM notifications WHERE entity_id=$1 ORDER BY created_at',
            [id],
          )
        ).rows.map((row) => [row.user_id, row.type]);
      const submitted = await document.create('creator');
      await document.submit(submitted, 'creator');
      await document.confirm(submitted, 'owner');
      const rows = await notified(submitted);
      // A dispatched transfer also asks the destination's managers to count it
      // in; the creator hears once, when it arrives.
      const arrival =
        document.type === 'transfer'
          ? [
              [actors.admin.id, notificationType('IN_TRANSIT')],
              [actors.manager.id, notificationType('IN_TRANSIT')],
            ]
          : [];
      expect(rows).toHaveLength(4 + arrival.length);
      // Compare every recipient and full type, including duplicates, without row order.
      expect(normalize(rows)).toEqual(
        normalize([
          [actors.owner.id, notificationType('PENDING_APPROVAL')],
          [actors.admin.id, notificationType('PENDING_APPROVAL')],
          [actors.manager.id, notificationType('PENDING_APPROVAL')],
          [actors.creator.id, notificationType('CONFIRMED')],
          ...arrival,
        ]),
      );
      const direct = await document.create('owner');
      await document.confirm(direct, 'owner');
      // A count is approved by the admin instead (P0-01), who tells the owner.
      expect(normalize(await notified(direct))).toEqual(
        normalize(
          document.type === 'transfer'
            ? arrival
            : document.type === 'count'
              ? [[actors.owner.id, notificationType('CONFIRMED')]]
              : [],
        ),
      );
    });

    it('audits every change with its actor, states and lines, inside the same transaction', async () => {
      const id = await document.create('creator');
      await document.update(id, 'creator');
      await expect(document.update(id, 'peer')).rejects.toThrow();
      await document.submit(id, 'creator');
      await document.reject(id, 'owner');
      const { rows } = await pool.query<{
        action: string;
        entity_type: string;
        user_id: string;
        old_data: Record<string, unknown> | null;
        new_data: Record<string, unknown>;
      }>(
        'SELECT action, entity_type, user_id, old_data, new_data FROM audit_logs WHERE entity_id=$1 ORDER BY created_at, action',
        [id],
      );
      expect(rows.map((row) => [row.action, row.user_id])).toEqual([
        ['CREATE', actors.creator.id],
        ['UPDATE', actors.creator.id],
        ['SUBMIT', actors.creator.id],
        ['REJECT', actors.owner.id],
      ]);
      expect(new Set(rows.map((row) => row.entity_type))).toEqual(
        new Set([entityTypes[document.type]]),
      );
      const [created, updated, submitted, rejected] = rows;
      expect(created.old_data).toBeNull();
      expect(created.new_data).toMatchObject({
        status: 'DRAFT',
        createdByMemberId: actors.creator.member,
        items: [expect.objectContaining({ itemId: item })],
      });
      expect(updated.new_data).toMatchObject({ note: tag });
      expect(submitted.old_data).toMatchObject({
        status: document.type === 'count' ? 'COUNTING' : 'DRAFT',
      });
      expect(submitted.new_data).toMatchObject({ status: 'PENDING_APPROVAL' });
      expect(rejected.new_data).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Sai số lượng',
        createdByMemberId: actors.creator.member,
      });
    });

    it('audits a direct confirmation once', async () => {
      const id = await document.create('owner');
      await document.confirm(id, 'owner');
      await document.confirm(id, 'owner').catch(() => undefined);
      const { rows } = await pool.query<{ action: string }>(
        'SELECT action FROM audit_logs WHERE entity_id=$1 ORDER BY created_at',
        [id],
      );
      expect(rows.map((row) => row.action)).toEqual(
        document.type === 'transfer'
          ? ['CREATE', 'DISPATCH', 'RECEIVE']
          : ['CREATE', 'CONFIRM'],
      );
    });
  });

  it('applies a count difference only when someone other than its author approves (P0-01)', async () => {
    const id = (
      await counts.create(farm, clerk('owner'), {
        warehouseId: warehouse,
        items: [{ itemId: item, actualQuantity: '100' }],
      })
    ).count.id;
    // 20 → 100 by the same person is refused, whatever their role.
    await expect(
      counts.confirm(id, farm, clerk('owner')),
    ).rejects.toMatchObject({ response: { code: 'SELF_APPROVAL' } });
    expect(await sourceQuantity()).toBe('20.000');
    await counts.confirm(id, farm, clerk('manager'));
    await counts.confirm(id, farm, clerk('manager'));
    expect(await sourceQuantity()).toBe('100.000');
    // No difference: the counter completes it alone and nothing is adjusted.
    const same = (
      await counts.create(farm, clerk('manager'), {
        warehouseId: warehouse,
        items: [{ itemId: item, actualQuantity: '100' }],
      })
    ).count.id;
    await counts.confirm(same, farm, clerk('manager'));
    expect((await statusOf('stock_counts', same)).status).toBe('CONFIRMED');
    expect(
      (
        await pool.query(
          "SELECT 1 FROM inventory_transactions WHERE source_type='STOCK_COUNT' AND source_id=$1",
          [same],
        )
      ).rowCount,
    ).toBe(0);
  });

  it('lets only managers of the destination receive a dispatched transfer (TRF-08)', async () => {
    const transfer = cases.find((c) => c.type === 'transfer')!;
    const id = await transfer.create('owner');
    // The manager now works only in the source warehouse.
    await pool.query(
      'DELETE FROM farm_member_warehouses WHERE farm_member_id=$1 AND warehouse_id=$2',
      [actors.manager.member, target],
    );
    try {
      await transfers.confirm(id, farm, clerk('manager'));
      await expect(
        transfers.receive(id, farm, clerk('manager')),
      ).rejects.toThrow('assigned warehouses');
      expect((await statusOf('stock_transfers', id)).status).toBe('IN_TRANSIT');
      await transfers.receive(id, farm, clerk('owner'));
      expect((await statusOf('stock_transfers', id)).status).toBe('CONFIRMED');
    } finally {
      await pool.query(
        'INSERT INTO farm_member_warehouses (farm_member_id, warehouse_id) VALUES ($1, $2)',
        [actors.manager.member, target],
      );
    }
  });

  describe('issue receipt acknowledgement (P1-11)', () => {
    const issueFor = async (recipient: Actor) =>
      (
        await issues.create(farm, clerk('manager'), {
          warehouseId: warehouse,
          items: [line],
          recipientMemberId: actors[recipient].member,
        })
      ).issue.id;
    const receipt = async (id: string) =>
      (
        await pool.query<{
          received_at: string | null;
          received_recorded_by_member_id: string | null;
          receipt_note: string | null;
        }>(
          'SELECT received_at, received_recorded_by_member_id, receipt_note FROM stock_issues WHERE id=$1',
          [id],
        )
      ).rows[0];
    const ledgerRows = async () =>
      Number(
        (
          await pool.query<{ n: number }>(
            'SELECT count(*)::int AS n FROM inventory_transactions WHERE farm_id=$1',
            [farm],
          )
        ).rows[0].n,
      );

    it('lets only the recipient acknowledge a confirmed issue, once, without moving stock', async () => {
      const id = await issueFor('peer');
      await expect(issues.acknowledge(id, farm, clerk('peer'))).rejects.toThrow(
        'Only CONFIRMED',
      );
      await issues.confirm(id, farm, clerk('manager'));
      const stock = await sourceQuantity();
      const moves = await ledgerRows();
      // The recipient did not create the issue but still sees it.
      expect((await issues.get(id, farm, clerk('peer'))).issue).toMatchObject({
        recipientMemberId: actors.peer.member,
        recipientName: `${clerk('peer')}@example.local`,
      });
      const peerView = await issues.list({
        farmId: farm,
        clerkUserId: clerk('peer'),
        page: 1,
        pageSize: 20,
        offset: 0,
      });
      expect(peerView.data.map((row) => row.id)).toContain(id);
      for (const actor of ['creator', 'guest'] as const)
        await expect(
          issues.acknowledge(id, farm, clerk(actor), 'Đã nhận'),
        ).rejects.toThrow('not found');
      await expect(
        issues.acknowledge(id, farm, clerk('outsider'), 'Biên bản'),
      ).rejects.toThrow('not found');

      await issues.acknowledge(id, farm, clerk('peer'));
      const first = await receipt(id);
      expect(first).toMatchObject({
        received_recorded_by_member_id: actors.peer.member,
        receipt_note: null,
      });
      expect(first.received_at).not.toBeNull();
      await issues.acknowledge(id, farm, clerk('peer'), 'lần hai');
      expect(await receipt(id)).toEqual(first);
      expect(await sourceQuantity()).toBe(stock);
      expect(await ledgerRows()).toBe(moves);
      const actions = await pool.query<{ action: string }>(
        "SELECT action FROM audit_logs WHERE entity_id=$1 AND action='ACKNOWLEDGE'",
        [id],
      );
      expect(actions.rows).toHaveLength(1);
    });

    it('lets a warehouse manager record receipt for the recipient only with a note', async () => {
      const id = await issueFor('peer');
      await issues.confirm(id, farm, clerk('owner'));
      await expect(
        issues.acknowledge(id, farm, clerk('manager'), '   '),
      ).rejects.toThrow('note is required');
      expect((await receipt(id)).received_at).toBeNull();
      await issues.acknowledge(id, farm, clerk('manager'), 'Biên bản số 7');
      expect(await receipt(id)).toMatchObject({
        received_recorded_by_member_id: actors.manager.member,
        receipt_note: 'Biên bản số 7',
      });
    });

    it('needs a recipient who is an active member of the farm', async () => {
      await expect(
        issues.create(farm, clerk('manager'), {
          warehouseId: warehouse,
          items: [line],
          recipientMemberId: randomUUID(),
        }),
      ).rejects.toThrow('active farm member');
      // A member without farm-area access could never open the issue to acknowledge it.
      const [storeRole] = await pool
        .query<{ id: string }>(
          "INSERT INTO roles (code, name, scope) VALUES ('STORE_MANAGER','STORE_MANAGER','FARM') ON CONFLICT (code) DO UPDATE SET code=EXCLUDED.code RETURNING id",
        )
        .then((result) => result.rows);
      const seller = { user: randomUUID(), member: randomUUID() };
      await pool.query(
        'INSERT INTO users (id, auth_provider_user_id, email) VALUES ($1, $2, $3)',
        [seller.user, `${tag}-seller`, `${tag}-seller@example.local`],
      );
      await pool.query(
        'INSERT INTO farm_members (id, user_id, farm_id) VALUES ($1, $2, $3)',
        [seller.member, seller.user, farm],
      );
      await pool.query(
        'INSERT INTO farm_member_roles (farm_member_id, role_id) VALUES ($1, $2)',
        [seller.member, storeRole.id],
      );
      try {
        await expect(
          issues.create(farm, clerk('manager'), {
            warehouseId: warehouse,
            items: [line],
            recipientMemberId: seller.member,
          }),
        ).rejects.toThrow('farm-area access');
      } finally {
        await pool.query(
          'DELETE FROM farm_member_roles WHERE farm_member_id=$1',
          [seller.member],
        );
        await pool.query('DELETE FROM farm_members WHERE id=$1', [
          seller.member,
        ]);
        await pool.query('DELETE FROM users WHERE id=$1', [seller.user]);
      }
      const id = (
        await issues.create(farm, clerk('manager'), {
          warehouseId: warehouse,
          items: [line],
        })
      ).issue.id;
      await issues.confirm(id, farm, clerk('owner'));
      await expect(
        issues.acknowledge(id, farm, clerk('owner'), 'Biên bản'),
      ).rejects.toThrow('no recipient');
      // The database refuses a receipt on an unconfirmed issue too.
      const draft = await issueFor('peer');
      await expect(
        pool.query(
          'UPDATE stock_issues SET received_at=now(), received_recorded_by_member_id=recipient_member_id WHERE id=$1',
          [draft],
        ),
      ).rejects.toThrow('ck_issue_receipt_ack');
    });
  });

  describe('audit history access', () => {
    it('shows approvers the whole farm and employees only actions they performed', async () => {
      const own = await cases[0].create('creator');
      const others = await cases[1].create('peer');
      await db.insert(schema.auditLogs).values({
        farmId: farm,
        userId: actors.owner.id,
        action: 'UPDATE',
        entityType: 'STOCK_RECEIPT',
        entityId: own,
        newData: { createdByMemberId: actors.creator.member },
      });
      await db.insert(schema.auditLogs).values({
        farmId: farm,
        userId: actors.owner.id,
        action: 'UPDATE',
        entityType: 'PERSONNEL',
        entityId: actors.peer.member,
        newData: { note: tag },
      });
      const page = { page: 1, pageSize: 50, offset: 0 };
      const ownerView = await auditLogs.list({
        ...page,
        farmId: farm,
        clerkUserId: clerk('owner'),
      });
      expect(ownerView.data.map((row) => row.entityId).sort()).toEqual(
        [own, own, others, actors.peer.member].sort(),
      );
      expect(ownerView.scope).toBe('FARM');
      expect(ownerView.data[0]).toHaveProperty('actor');
      // Ids in the page come back as readable codes and names.
      expect(ownerView.references).toMatchObject({
        [warehouse]: `SOURCE — ${tag}`,
        [item]: `${tag} — ${tag}`,
        [actors.creator.member]: `${clerk('creator')}@example.local`,
        [actors.peer.member]: `${clerk('peer')}@example.local`,
      });
      expect(ownerView.references[own]).toEqual(expect.any(String));
      const creatorView = await auditLogs.list({
        ...page,
        farmId: farm,
        clerkUserId: clerk('creator'),
      });
      expect(creatorView.data.map((row) => row.entityId)).toEqual([own]);
      expect(creatorView.scope).toBe('PERFORMED_BY_ME');
      // A warehouse manager never reads the whole farm's history, only their own actions.
      const managerView = await auditLogs.list({
        ...page,
        farmId: farm,
        clerkUserId: clerk('manager'),
      });
      expect(managerView.scope).toBe('PERFORMED_BY_ME');
      expect(managerView.data.map((row) => row.entityId)).not.toEqual(
        expect.arrayContaining([own]),
      );
      expect(creatorView.data[0].actor).toMatchObject({
        email: `${clerk('creator')}@example.local`,
      });
      const filtered = await auditLogs.list({
        ...page,
        farmId: farm,
        clerkUserId: clerk('owner'),
        entityType: 'STOCK_ISSUE',
        action: 'CREATE',
      });
      expect(filtered.data.map((row) => row.entityId)).toEqual([others]);
      const [peerLog] = (
        await auditLogs.list({
          ...page,
          farmId: farm,
          clerkUserId: clerk('peer'),
        })
      ).data;
      await expect(
        auditLogs.get(peerLog.id, farm, clerk('creator')),
      ).rejects.toThrow('Audit log not found');
      await expect(
        auditLogs.get(peerLog.id, farm, clerk('owner')),
      ).resolves.toMatchObject({ entityId: others });
      await expect(
        auditLogs.list({ ...page, farmId: farm, clerkUserId: clerk('guest') }),
      ).rejects.toThrow('Audit history permission is required');
    });

    it('reads every label of a page in one query', async () => {
      await db.insert(schema.auditLogs).values({
        farmId: farm,
        userId: actors.owner.id,
        action: 'UPDATE',
        entityType: 'WAREHOUSE',
        entityId: warehouse,
        newData: { itemId: item, memberId: actors.peer.member },
      });
      const query = jest.spyOn(pool, 'query');
      try {
        const view = await auditLogs.list({
          page: 1,
          pageSize: 50,
          offset: 0,
          farmId: farm,
          clerkUserId: clerk('owner'),
          entityType: 'WAREHOUSE',
        });
        // Membership, page rows, total, then all labels in one UNION ALL.
        expect(query).toHaveBeenCalledTimes(4);
        expect(view.references).toMatchObject({
          [warehouse]: `SOURCE — ${tag}`,
          [item]: `${tag} — ${tag}`,
          [actors.peer.member]: `${clerk('peer')}@example.local`,
        });
      } finally {
        query.mockRestore();
      }
    });
  });

  describe.each(cases)('$type owner numbering options', (document) => {
    const prefix = { receipt: 'PN', issue: 'PX', transfer: 'CK', count: 'KK' }[
      document.type
    ]!;
    const numbering = async (id: string) =>
      (
        await pool.query<{
          status: string;
          code: string | null;
          code_source: string | null;
          external_reference: string | null;
          requested_code: string | null;
          requested_by_member_id: string | null;
        }>(
          `SELECT status, ${document.type}_code AS code, code_source, external_reference,
                  requested_code, requested_by_member_id
             FROM ${document.table} WHERE id = $1`,
          [id],
        )
      ).rows[0];
    const counters = async () =>
      (
        await pool.query<{ year: number; last_value: number }>(
          'SELECT year, last_value FROM stock_document_counters WHERE farm_id=$1 AND prefix=$2 ORDER BY year',
          [farm, prefix],
        )
      ).rows;
    const requested = `${prefix}-2026-987654`;
    const reason = 'Khớp với phiếu giấy';

    it('uses an owner-requested code when another approver confirms, without moving the counter', async () => {
      const id = await document.create('owner', {
        externalReference: '  HĐ giấy 12  ',
        requestedCode: ` ${requested.toLowerCase()} `,
        requestedCodeReason: reason,
      });
      expect(await numbering(id)).toMatchObject({
        code: null,
        requested_code: requested,
        external_reference: 'HĐ giấy 12',
        requested_by_member_id: actors.owner.member,
      });
      const before = await counters();
      await document.confirm(id, 'admin');
      expect(await numbering(id)).toMatchObject({
        status: 'CONFIRMED',
        code: requested,
        code_source: 'MANUAL',
      });
      expect(
        (await counters()).map(({ year, last_value }) => [year, last_value]),
      ).toEqual(
        before.length
          ? before.map(({ year, last_value }) => [year, last_value])
          : [[2026, 0]],
      );
      const audit = await pool.query<{
        user_id: string;
        new_data: Record<string, unknown>;
      }>(
        // A transfer gets its code when the source dispatches it.
        `SELECT user_id, new_data FROM audit_logs WHERE entity_id=$1 AND action IN ('CONFIRM', 'DISPATCH')`,
        [id],
      );
      expect(audit.rows).toEqual([
        {
          user_id: actors.admin.id,
          new_data: expect.objectContaining({
            [`${document.type}Code`]: requested,
            codeSource: 'MANUAL',
            requestedCode: requested,
            requestedByMemberId: actors.owner.member,
          }) as unknown,
        },
      ]);
    });

    it('lets only the farm owner set, change or clear the options', async () => {
      for (const actor of ['creator', 'admin'] as const)
        await expect(
          document.create(actor, { externalReference: 'HĐ 1' }),
        ).rejects.toThrow('Only the farm owner');
      const id = await document.create('creator');
      await document.edit(id, 'owner', {
        requestedCode: 'req-1',
        requestedCodeReason: reason,
      });
      await expect(
        document.edit(id, 'creator', { requestedCode: null }),
      ).rejects.toThrow('Only the farm owner');
      await expect(
        document.edit(id, 'admin', { externalReference: null }),
      ).rejects.toThrow('Only the farm owner');
      // Other edits by the creator keep the owner's request.
      await document.update(id, 'creator');
      expect(await numbering(id)).toMatchObject({ requested_code: 'REQ-1' });
      await expect(
        document.edit(id, 'owner', { requestedCode: 'REQ-2' }),
      ).rejects.toThrow('reason is required');
      // 50 characters that uppercase to 100 (ß -> SS).
      await expect(
        document.edit(id, 'owner', {
          requestedCode: 'ß'.repeat(50),
          requestedCodeReason: reason,
        }),
      ).rejects.toThrow('at most 50 characters');
      await expect(
        document.edit(id, 'owner', { requestedCodeReason: reason }),
      ).rejects.toThrow('together');
      await document.edit(id, 'owner', { requestedCode: null });
      expect(await numbering(id)).toMatchObject({
        requested_code: null,
        requested_by_member_id: null,
      });
    });

    it('rolls back a confirmation whose requested code is taken and keeps the draft', async () => {
      const options = { requestedCode: 'DUP-1', requestedCodeReason: reason };
      await document.confirm(await document.create('owner', options), 'owner');
      const second = await document.create('owner', options);
      const stock = await sourceQuantity();
      await expect(document.confirm(second, 'owner')).rejects.toThrow(
        'already in use',
      );
      expect(await numbering(second)).toMatchObject({
        status: 'DRAFT',
        code: null,
        requested_code: 'DUP-1',
      });
      expect(await sourceQuantity()).toBe(stock);
      await document.edit(second, 'owner', { requestedCode: null });
      await document.confirm(second, 'owner');
      expect(await numbering(second)).toMatchObject({
        code: expect.stringMatching(
          new RegExp(`^${prefix}-\\d{4}-\\d{6}$`),
        ) as string,
        code_source: 'AUTO',
      });
    });

    it('lets only one of two concurrent confirmations take the same requested code', async () => {
      const options = { requestedCode: 'RACE-1', requestedCodeReason: reason };
      const a = await document.create('owner', options);
      const b = await document.create('owner', options);
      const results = await Promise.allSettled([
        document.confirm(a, 'owner'),
        document.confirm(b, 'owner'),
      ]);
      expect(results.map((result) => result.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const failed = results.find(
        (result) => result.status === 'rejected',
      ) as PromiseRejectedResult;
      expect(failed.reason).toMatchObject({ status: 409 });
    });
  });
});
