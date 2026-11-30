// Shared display labels only. API status values and workflow transitions stay unchanged.
export const DOCUMENT_STATUS_LABELS: Readonly<Record<string, string>> = {
  DRAFT: 'Bản Nháp',
  PENDING_APPROVAL: 'Chờ duyệt',
  CONFIRMED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
  COUNTING: 'Đang kiểm kê',
  IN_TRANSIT: 'Đang chuyển',
  DISCREPANCY: 'Chờ xử lý chênh lệch',
};

export const MAINTENANCE_STATUS_LABELS: Readonly<Record<string, string>> = {
  SCHEDULED: 'Đã lên lịch',
  READY_TO_SEND: 'Chờ kho xác nhận xuất',
  IN_PROGRESS: 'Đang bảo trì',
  RECEIVED: 'Đã nhận về · chờ nghiệm thu',
  COMPLETED: 'Đã nghiệm thu đạt',
  FAILED: 'Bảo trì không đạt',
  CANCELLED: 'Đã hủy',
  RETURN_PENDING_APPROVAL: 'Chờ duyệt nhập lại kho',
  RETURN_REJECTED: 'Phiếu nhập lại bị từ chối · cần gửi lại',
  AWAITING_FINAL_DECISION: 'Đã nhập kho · chờ quyết định cho dùng lại',
  RETURN_CONFIRMED_FAILED: 'Đã nhập kho · bảo trì không đạt, chưa được sử dụng',
  REUSE: 'Hoàn tất · được sử dụng lại',
  HOLD: 'Đã nhập kho · tạm giữ',
};

export function documentStatusLabel(status: string, entityType?: string | null, resolution?: string | null): string {
  const entity = entityType?.toUpperCase();
  if (entity === 'STOCK_TRANSFER' && status === 'CONFIRMED') {
    return resolution ? 'Đã xử lý chênh lệch' : 'Đã nhận';
  }
  if (entity === 'ASSET_TRANSFER_REQUEST') {
    if (status === 'CONFIRMED') return 'Đã hoàn tất';
    if (status === 'IN_TRANSIT') return 'Đang chuyển, chờ kho đích nhận';
  }
  if (entity === 'MAINTENANCE' || entity === 'MAINTENANCE_RECORD' || entity === 'MAINTENANCE_REQUEST') {
    return MAINTENANCE_STATUS_LABELS[status] ?? DOCUMENT_STATUS_LABELS[status] ?? status;
  }
  return DOCUMENT_STATUS_LABELS[status] ?? status;
}
