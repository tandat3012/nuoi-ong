import { describe, expect, it } from '@jest/globals';
import { statusLabel as inventoryLabel } from '@/src/features/inventory/api';
import { formatValue, statusLabel as activityLabel } from '@/src/features/activity/model';
import { transferRequestStatusLabel } from '@/src/features/assets/asset-transfer.logic';
import { documentStatusLabel } from './document-status';

describe('document status labels across Mobile surfaces', () => {
  it('uses Bản Nháp in inventory, dashboard documents and audit history', () => {
    expect(inventoryLabel('DRAFT')).toBe('Bản Nháp');
    expect(activityLabel('DRAFT', 'STOCK_RECEIPT')).toBe(inventoryLabel('DRAFT'));
    expect(formatValue('DRAFT', 'status', { entityType: 'STOCK_RECEIPT' })).toBe(inventoryLabel('DRAFT'));
  });

  it.each(['PENDING_APPROVAL', 'REJECTED', 'CANCELLED', 'COUNTING', 'DISCREPANCY'])(
    'keeps inventory and audit labels consistent for %s', (status) => {
      expect(activityLabel(status, 'STOCK_COUNT')).toBe(inventoryLabel(status));
    },
  );

  it('distinguishes approval from physical receipt and resolution of a transfer', () => {
    expect(inventoryLabel('CONFIRMED')).toBe('Đã duyệt');
    expect(activityLabel('CONFIRMED', 'STOCK_TRANSFER')).toBe('Đã nhận');
    expect(activityLabel('CONFIRMED', 'STOCK_TRANSFER', 'WRITE_OFF')).toBe('Đã xử lý chênh lệch');
    expect(activityLabel('CONFIRMED', 'ASSET_TRANSFER_REQUEST')).toBe(transferRequestStatusLabel('CONFIRMED'));
  });

  it('uses maintenance lifecycle labels in both record and audit views', () => {
    for (const status of ['SCHEDULED', 'IN_PROGRESS', 'RECEIVED', 'COMPLETED', 'FAILED', 'CANCELLED']) {
      expect(activityLabel(status, 'MAINTENANCE')).toBe(documentStatusLabel(status, 'MAINTENANCE_RECORD'));
    }
    expect(documentStatusLabel('COMPLETED', 'MAINTENANCE_RECORD')).not.toBe(documentStatusLabel('REUSE', 'MAINTENANCE_REQUEST'));
  });

  it('does not misrepresent an unknown status as a draft', () => {
    expect(inventoryLabel('FUTURE_STATUS')).toBe('FUTURE_STATUS');
    expect(activityLabel(null)).toBe('Đã ghi nhận');
  });
});
