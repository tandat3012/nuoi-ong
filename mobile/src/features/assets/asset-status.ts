const ASSET_STATUS_LABELS: Readonly<Record<string, string>> = {
  AVAILABLE: 'Sẵn sàng sử dụng',
  ASSIGNED: 'Đã cấp phát',
  IN_USE: 'Đang sử dụng',
  MAINTENANCE: 'Đang bảo trì',
  DAMAGED: 'Hư hỏng',
  LOST: 'Thất lạc',
  RETIRED: 'Ngừng sử dụng',
  DISPOSED: 'Đã thanh lý',
  TRANSFER_PENDING: 'Chờ chuyển tài sản',
};

export function assetStatusLabel(status: string): string {
  return ASSET_STATUS_LABELS[status] ?? status;
}

export function assetStatusTone(status: string): 'success' | 'amber' | 'danger' | 'neutral' {
  if (status === 'AVAILABLE') return 'success';
  if (['DAMAGED', 'LOST', 'RETIRED', 'DISPOSED'].includes(status)) return 'danger';
  if (['ASSIGNED', 'IN_USE', 'MAINTENANCE', 'TRANSFER_PENDING'].includes(status)) return 'amber';
  return 'neutral';
}
