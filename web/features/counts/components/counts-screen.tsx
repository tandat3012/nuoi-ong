'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTransition, useEffect, useState } from 'react';

import { useAuthenticatedRequest, useAuthContext, useFarmMembership } from '@/features/auth';
import { ApiError } from '@/shared/api/client';
import { PageHeader } from '@/shared/components/ui/page-header';
import type { PaginatedResponse } from '@/shared/api/contracts';
import { Select } from '@/shared/components/ui/select';
import { Input } from '@/shared/components/ui/input';
import { FieldError } from '@/shared/components/ui/field-error';
import { Button } from '@/shared/components/ui/button';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';
import { WarehouseLotSelect } from '@/features/inventory';
import {
  canCreateStockDocuments,
  StockDocumentLines,
  useStockDocumentLock,
  useStockDocumentQuery,
  DOCUMENT_CODE_HINT,
  documentCodeLabel,
  isFarmOwner,
  numberingDraft,
  numberingOptionsError,
  numberingOptionsPayload,
  NumberingOptionsFields,
} from '@/features/stock-documents';
import { stockDocumentErrorMessage } from '@/features/stock-documents/stock-document.logic';
import { useNotificationRefresh } from '@/features/notifications';
import { BeeLoader } from '@/shared/components/ui/bee-loader';
import { DateRangeFilter } from '@/shared/components/ui/date-range-filter';
import { StockDocumentStatusBadge } from '@/features/stock-documents/stock-document-status-badge';
import { CountAssetFields, type CountAssetValue } from './count-asset-fields';
import { CountSummaryBar } from './count-summary-bar';
import {
  Plus,
  X,
  Search,
  RotateCcw,
  ClipboardCheck,
  AlertTriangle,
  Info,
  RefreshCw,
  ArrowRight,
  CalendarDays,
  Warehouse as WarehouseIcon,
} from 'lucide-react';

type Warehouse = { id: string; code: string; name: string };
type Item = { id: string; code: string; name: string; trackingMode: 'QUANTITY' | 'LOT' | 'ASSET' };
type Count = {
  id: string;
  countCode: string | null;
  externalReference?: string | null;
  requestedCode?: string | null;
  warehouseId: string;
  countDate?: string;
  status: 'DRAFT' | 'COUNTING' | 'PENDING_APPROVAL' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
  note: string | null;
  createdByMemberId: string | null;
  rejectionReason?: string | null;
};
type CountResponse = {
  count: Count;
  items: Array<{ id: string; itemId: string; systemQuantity: string; actualQuantity: string }>;
};

const STATUS_LABELS: Record<Count['status'], string> = {
  DRAFT: 'Bản nháp',
  COUNTING: 'Đang kiểm',
  PENDING_APPROVAL: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

const warehouseName = (warehouses: Warehouse[], id: string) =>
  warehouses.find((warehouse) => warehouse.id === id)?.name ?? id;

function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Có lỗi xảy ra, vui lòng thử lại.';
  const details = error.details as { message?: string | string[] } | undefined;
  const message = Array.isArray(details?.message) ? details.message.join(', ') : details?.message ?? error.message;
  return error.status === 409 ? stockDocumentErrorMessage(409, message) : message;
}

export function CountsScreen() {
  const { selectedFarmId } = useAuthContext();
  const notificationRevision = useNotificationRefresh();
  return <FarmCountsScreen key={`${selectedFarmId}:${notificationRevision}`} />;
}

function FarmCountsScreen() {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const { selectedFarmId, isLoading: authLoading, error: authError } = useAuthContext();
  const { membership } = useFarmMembership();
  const viewer = { roles: membership?.roles ?? [], memberId: membership?.memberId };
  const canWrite = canCreateStockDocuments(viewer.roles);
  const isOwner = isFarmOwner(viewer.roles);
  const lock = useStockDocumentLock();
  const reloadList = () => { setLoadedFarmId(null); setRevision((value) => value + 1); };
  const [counts, setCounts] = useState<Count[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<'ALL' | 'DRAFT' | 'COUNTING' | 'PENDING_APPROVAL' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED'>('ALL');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loadedFarmId, setLoadedFarmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Action failures live apart from `error`, which every list reload clears.
  const [actionError, setActionError] = useState<string | null>(null);
  const [openId, setOpenId] = useStockDocumentQuery();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ warehouseId: '', itemId: '', lotId: '', actualQuantity: '0', note: '' });
  const [assetLine, setAssetLine] = useState<CountAssetValue>({ assetId: '', result: 'GOOD', foundLocation: null });

  useEffect(() => {
    if (!selectedFarmId) return;
    startTransition(() => { setPage(1); setLoadedFarmId(null); setCounts([]); setError(null); });
    let cancelled = false;
    void Promise.all([
      request<{ data: Warehouse[] }>('/warehouses', { params: { farmId: selectedFarmId, page: 1, pageSize: 100, status: 'ACTIVE' } }),
      request<PaginatedResponse<{ item: Item }>>('/items', { params: { farmId: selectedFarmId, page: 1, pageSize: 100, status: 'ACTIVE' } }),
    ]).then(([warehouseResponse, itemResponse]) => {
      if (cancelled) return;
      setWarehouses(warehouseResponse.data);
      setItems(itemResponse.data.map(({ item }) => item));
      setForm((current) => ({ ...current, warehouseId: '', itemId: '', lotId: '' }));
    }).catch((requestError: unknown) => { if (!cancelled) setError(errorMessage(requestError)); });
    return () => { cancelled = true; };
  }, [request, selectedFarmId]);

  // Keep after the other state hooks: stock-document-interaction.test.mjs seeds state by call order.
  const [numbering, setNumbering] = useState(numberingDraft);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateRange, setDateRange] = useState({ dateFrom: '', dateTo: '' });
  const [dateFilterResetKey, setDateFilterResetKey] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  useEffect(() => {
    if (!selectedFarmId) return;
    let cancelled = false;
    startTransition(() => { setLoading(true); setError(null); });
    void request<PaginatedResponse<Count>>('/stock-counts', { params: { farmId: selectedFarmId, page, pageSize: 20, status: status === 'ALL' ? undefined : status, search: debouncedSearch || undefined, dateFrom: dateRange.dateFrom || undefined, dateTo: dateRange.dateTo || undefined } })
      .then((response) => { if (!cancelled) { setCounts(response.data); setLoadedFarmId(selectedFarmId); setTotalPages(response.page.totalPages); setTotalItems(response.page.totalItems); } })
      .catch((requestError: unknown) => { if (!cancelled) { setCounts([]); setError(errorMessage(requestError)); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, request, selectedFarmId, status, revision, debouncedSearch, dateRange.dateFrom, dateRange.dateTo]);

  const selectedItem = items.find((item) => item.id === form.itemId);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const clearFormError = (field: string) => {
    setFormErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  async function createCount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.warehouseId) nextErrors.warehouseId = 'Vui lòng chọn kho kiểm kê.';
    if (!form.itemId) nextErrors.itemId = 'Vui lòng chọn vật tư hoặc thiết bị.';
    if (selectedItem?.trackingMode === 'LOT' && !form.lotId) {
      nextErrors.lotId = 'Vui lòng chọn lô hàng kiểm kê.';
    }
    if (selectedItem?.trackingMode === 'ASSET') {
      if (!assetLine.assetId) nextErrors.assetId = 'Vui lòng chọn tài sản cần kiểm kê.';
    } else {
      const qty = form.actualQuantity.trim();
      if (!qty) nextErrors.actualQuantity = 'Vui lòng nhập số lượng thực tế.';
      else if (!/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,3})?$/.test(qty)) {
        nextErrors.actualQuantity =
          'Số lượng thực tế phải từ 0 trở lên, tối đa 15 chữ số nguyên và 3 chữ số thập phân (dùng dấu chấm).';
      }
    }
    const numberingOptions = isOwner ? numberingOptionsPayload(numbering) : {};
    const numberingError = numberingOptionsError(numberingOptions);
    if (numberingError) nextErrors.numbering = numberingError;
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError(null);
      return;
    }
    setFormErrors({});
    if (!selectedFarmId || !canWrite || !lock.acquire()) return;
    setSaving(true); setError(null);
    try {
      const asset = selectedItem?.trackingMode === 'ASSET';
      const line = asset
        ? { itemId: form.itemId, assetId: assetLine.assetId, actualQuantity: assetLine.result === 'MISSING' ? '0' : '1', assetCondition: assetLine.result === 'MISSING' ? undefined : assetLine.result, foundLocationId: assetLine.result === 'MISSING' ? undefined : assetLine.foundLocation?.id, note: form.note.trim() || undefined }
        : { itemId: form.itemId, lotId: selectedItem?.trackingMode === 'LOT' ? form.lotId : undefined, actualQuantity: form.actualQuantity.trim() };
      await request<CountResponse>('/stock-counts', { method: 'POST', params: { farmId: selectedFarmId }, data: { ...numberingOptions, warehouseId: form.warehouseId, note: form.note.trim() || undefined, items: [line] } });
      setShowForm(false); setNumbering(numberingDraft()); setForm((current) => ({ ...current, actualQuantity: '0', note: '' })); setAssetLine({ assetId: '', result: 'GOOD', foundLocation: null }); setPage(1); setLoadedFarmId(null); setRevision((value) => value + 1);
    } catch (requestError) { setError(errorMessage(requestError)); } finally { setSaving(false); lock.release(); }
  }

  const visibleCounts = loadedFarmId === selectedFarmId ? counts : [];

  const displayedCounts = visibleCounts;

  if (authLoading) return <BeeLoader label="Đang tải trang trại..." />;
  if (authError) return <p role="alert">{authError.message}</p>;
  if (!selectedFarmId) return <p>Vui lòng chọn trang trại để xem phiếu kiểm kê.</p>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kiểm kê kho"
        description="Nhập số thực tế, đối chiếu snapshot và xác nhận chênh lệch tồn kho."
        actions={(
          <div className="flex items-center gap-2">
            {canWrite && (
              <Button
                onClick={() => setShowForm((value) => !value)}
                className={`h-9 gap-1.5 text-sm font-semibold ${showForm ? '' : managementPrimaryActionClassName}`}
              >
                {showForm ? <><X className="size-4" aria-hidden="true" /><span>Đóng biểu mẫu</span></> : <><Plus className="size-4" aria-hidden="true" /><span>Tạo phiếu mới</span></>}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={reloadList} disabled={loading} className="h-9 gap-1.5 text-sm font-medium">
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Tải lại</span>
            </Button>
          </div>
        )}
      />

      {/* Summary KPI Bar */}
      <CountSummaryBar counts={visibleCounts} totalItems={totalItems} />

      {canWrite && showForm && (
            <form noValidate onSubmit={createCount} className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5">
              <p className="font-mono text-sm text-muted-foreground">
                {DOCUMENT_CODE_HINT}
              </p>

              {isOwner && (
                <div className="space-y-1">
                  <NumberingOptionsFields
                    value={numbering}
                    onChange={(next) => {
                      setNumbering(next);
                      clearFormError('numbering');
                    }}
                  />
                  <FieldError message={formErrors.numbering} />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Kho kiểm kê <span className="text-destructive">*</span>
                  </label>
                  <Select
                    aria-label="Kho"
                    required
                    hasError={!!formErrors.warehouseId}
                    value={form.warehouseId}
                    onChange={(event) => {
                      setForm({ ...form, warehouseId: event.target.value, lotId: '' });
                      setAssetLine({ assetId: '', result: 'GOOD', foundLocation: null });
                      clearFormError('warehouseId');
                      clearFormError('lotId');
                      clearFormError('assetId');
                    }}
                    className="h-9 text-sm"
                  >
                    <option value="">Chọn kho kiểm kê</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.code} — {warehouse.name}
                      </option>
                    ))}
                  </Select>
                  <FieldError message={formErrors.warehouseId} className="mt-1" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Vật tư / Thiết bị <span className="text-destructive">*</span>
                  </label>
                  <Select
                    aria-label="Mặt hàng"
                    required
                    hasError={!!formErrors.itemId}
                    value={form.itemId}
                    onChange={(event) => {
                      setForm({ ...form, itemId: event.target.value, lotId: '' });
                      setAssetLine({ assetId: '', result: 'GOOD', foundLocation: null });
                      clearFormError('itemId');
                      clearFormError('lotId');
                      clearFormError('assetId');
                    }}
                    className="h-9 text-sm"
                  >
                    <option value="">Chọn vật tư / thiết bị</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.code} — {item.name} ({item.trackingMode === 'LOT' ? 'Theo lô' : item.trackingMode === 'ASSET' ? 'Tài sản' : 'Số lượng'})
                      </option>
                    ))}
                  </Select>
                  <FieldError message={formErrors.itemId} className="mt-1" />
                </div>

                {selectedItem?.trackingMode === 'LOT' && (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-foreground">
                      Lô hàng kiểm kê <span className="text-destructive">*</span>
                    </label>
                    <WarehouseLotSelect
                      farmId={selectedFarmId}
                      warehouseId={form.warehouseId}
                      itemId={form.itemId}
                      value={form.lotId}
                      onChange={(lotId) => {
                        setForm({ ...form, lotId });
                        clearFormError('lotId');
                      }}
                    />
                    <FieldError message={formErrors.lotId} className="mt-1" />
                  </div>
                )}

                {selectedItem?.trackingMode === 'ASSET' ? (
                  <div className="space-y-1 sm:col-span-2">
                    <CountAssetFields
                      farmId={selectedFarmId}
                      warehouseId={form.warehouseId}
                      itemId={form.itemId}
                      value={assetLine}
                      onChange={(next) => {
                        setAssetLine(next);
                        clearFormError('assetId');
                      }}
                    />
                    <FieldError message={formErrors.assetId} />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-foreground">
                      Số lượng thực tế <span className="text-destructive">*</span>
                    </label>
                    <Input
                      required
                      inputMode="decimal"
                      hasError={!!formErrors.actualQuantity}
                      value={form.actualQuantity}
                      onChange={(event) => {
                        setForm({ ...form, actualQuantity: event.target.value });
                        clearFormError('actualQuantity');
                      }}
                      aria-label="Số lượng thực tế"
                      placeholder="Nhập số lượng đếm được"
                      className="h-9 text-sm tabular-nums font-medium"
                    />
                    <FieldError message={formErrors.actualQuantity} className="mt-1" />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Ghi chú chênh lệch
                  </label>
                  <Input
                    value={form.note}
                    onChange={(event) => setForm({ ...form, note: event.target.value })}
                    aria-label="Ghi chú chênh lệch"
                    placeholder="Lý do chênh lệch hoặc mô tả tình trạng..."
                    className="h-9 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border pt-3">
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Thiết bị/dụng cụ (ASSET) kiểm từng tài sản. Thiếu sẽ trừ tồn, hỏng thành chưa dùng được.{" "}
                    <Link href="/assets" className="text-primary underline">
                      Mở hồ sơ tài sản
                    </Link>.
                  </span>
                </div>

                <Button
                  disabled={
                    saving ||
                    lock.locked ||
                    !form.warehouseId ||
                    !form.itemId ||
                    (selectedItem?.trackingMode === 'LOT' && !form.lotId) ||
                    (selectedItem?.trackingMode === 'ASSET' && !assetLine.assetId)
                  }
                  type="submit"
                  className={`h-9 self-end px-5 text-sm font-semibold ${managementPrimaryActionClassName}`}
                >
                  {saving ? 'Đang tạo...' : 'Tạo phiếu nháp'}
                </Button>
              </div>
            </form>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {openId && (
        <StockDocumentLines
          key={openId}
          revision={revision}
          kind="stock-counts"
          farmId={selectedFarmId}
          id={openId}
          viewer={viewer}
          warehouses={warehouses}
          items={items.filter((item) => item.trackingMode !== 'ASSET')}
          lock={lock}
          onChanged={reloadList}
          onError={setActionError}
          onClose={() => setOpenId(null)}
        />
      )}

      {/* Filters and search follow the receipt list's shared visual pattern. */}
      <section
        aria-label="Lọc danh sách phiếu kiểm kê"
        className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Bộ lọc &amp; Tìm kiếm chứng từ
          </span>
          {(status !== 'ALL' || searchQuery.trim() || dateRange.dateFrom || dateRange.dateTo) && (
            <button
              type="button"
              onClick={() => {
                setStatus('ALL');
                setSearchQuery('');
                setDateRange({ dateFrom: '', dateTo: '' });
                setPage(1);
                setDateFilterResetKey((value) => value + 1);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(12rem,0.8fr)]">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground">
            Tìm kiếm phiếu kiểm kê
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                aria-label="Tìm phiếu kiểm kê theo mã phiếu, kho hoặc ghi chú"
                type="text"
                placeholder="Mã phiếu, kho kiểm kê hoặc ghi chú..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-9 text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </span>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground">
            Trạng thái phiếu
            <Select
              aria-label="Trạng thái phiếu"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as typeof status);
              }}
              className="h-10 text-sm font-normal"
            >
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="border-t border-border/60 pt-4">
          <DateRangeFilter
            key={dateFilterResetKey}
            layout="expanded"
            onApply={(range) => {
              setPage(1);
              setDateRange(range);
            }}
          />
        </div>
      </section>

      {/* Counts List Section */}
      <section aria-label="Danh sách phiếu kiểm kê" className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs">
        {loading || (!error && loadedFarmId !== selectedFarmId) ? (
          <BeeLoader label="Đang tải danh sách phiếu kiểm kê..." />
        ) : displayedCounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <ClipboardCheck className="size-10 text-muted-foreground/40" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-muted-foreground">
              {searchQuery || status !== 'ALL' || dateRange.dateFrom || dateRange.dateTo
                ? 'Không tìm thấy phiếu kiểm kê phù hợp với bộ lọc.'
                : 'Chưa có phiếu kiểm kê nào trong trang trại.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-base">
              <caption className="sr-only">Danh sách phiếu kiểm kê</caption>
              <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider whitespace-nowrap text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3.5">Mã phiếu</th>
                  <th scope="col" className="px-4 py-3.5">Ngày kiểm kê</th>
                  <th scope="col" className="px-4 py-3.5">Kho kiểm kê</th>
                  <th scope="col" className="px-4 py-3.5">Trạng thái</th>
                  <th scope="col" className="px-4 py-3.5">Ghi chú</th>
                  <th scope="col" className="w-28 px-4 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
            {displayedCounts.map((count) => {
              const code = documentCodeLabel(count.countCode, count.id, 'KK');

              return (
                <tr
                  key={count.id}
                  tabIndex={0}
                  aria-label={`Mở chi tiết phiếu kiểm kê ${code}`}
                  onClick={() => router.push(`/counts/${count.id}`)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      router.push(`/counts/${count.id}`);
                    }
                  }}
                  className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                        {code}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="tabular-nums">{count.countDate ? count.countDate.split('-').reverse().join('/') : '—'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <WarehouseIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{warehouseName(warehouses, count.warehouseId)}</span>
                    </div>
                    <div className="pl-5 font-mono text-[0.8125rem] text-muted-foreground">
                      {warehouses.find((warehouse) => warehouse.id === count.warehouseId)?.code ?? count.warehouseId}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StockDocumentStatusBadge status={count.status} label={STATUS_LABELS[count.status] ?? count.status} size="medium" />
                  </td>
                  <td className="max-w-xs px-4 py-3 text-sm text-muted-foreground">
                    <span className="line-clamp-2" title={count.note ?? undefined}>{count.note || '—'}</span>
                    {(count.externalReference || (count.requestedCode && !count.countCode)) && (
                      <span className="mt-1 block font-mono text-xs">
                        {count.externalReference ? `Chứng từ: ${count.externalReference}` : `Mã yêu cầu: ${count.requestedCode}`}
                      </span>
                    )}
                    {count.status === 'REJECTED' && count.rejectionReason && (
                      <span className="mt-1 block line-clamp-2 font-medium text-destructive" title={count.rejectionReason}>Lý do từ chối: {count.rejectionReason}</span>
                    )}
                  </td>

                  <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => router.push(`/counts/${count.id}`)}
                      className="mx-auto h-9 gap-1 whitespace-nowrap text-sm font-medium text-primary hover:bg-secondary/60"
                    >
                      <span>Chi tiết</span>
                      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              );
            })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Navigation */}
        <div className="flex items-center justify-between border-t border-border p-4 text-sm font-medium sm:p-5">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => value - 1)}
            className="h-9 text-sm"
          >
            Trang trước
          </Button>
          <span className="text-muted-foreground">
            Trang {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => value + 1)}
            className="h-9 text-sm"
          >
            Trang sau
          </Button>
        </div>
      </section>
    </div>
  );
}
