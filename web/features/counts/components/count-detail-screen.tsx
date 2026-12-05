'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Info,
  Layers3,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Scale,
  UserRound,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';

import { useAuthenticatedRequest, useAuthContext, useFarmMembership } from '@/features/auth';
import { HistoryPanel } from '@/features/history';
import { formatInventoryMovement, formatInventoryQuantity } from '@/features/inventory';
import type { PaginatedResponse } from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/client';
import { Button } from '@/shared/components/ui/button';
import { BeeLoader } from '@/shared/components/ui/bee-loader';
import { PageHeader } from '@/shared/components/ui/page-header';
import { useConfirm } from '@/shared/components/ui/confirm-dialog';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';
import {
  documentCodeLabel,
  RejectionNotice,
  StockDocumentActionPanel,
  StockDocumentLines,
  StockDocumentReview,
  stockDocumentActions,
  useStockDocumentLock,
  type StockDocumentStatus,
} from '@/features/stock-documents';
import { StockDocumentStatusBadge } from '@/features/stock-documents/stock-document-status-badge';
import { stockDocumentErrorMessage, type StockDocumentViewer } from '@/features/stock-documents/stock-document.logic';
import { useNotificationRefresh } from '@/features/notifications';

type CountHeader = {
  id: string;
  countCode: string | null;
  externalReference?: string | null;
  requestedCode?: string | null;
  warehouseId: string;
  countDate: string;
  status: StockDocumentStatus;
  rejectionReason?: string | null;
  createdByMemberId: string | null;
  note: string | null;
  updatedAt?: string | null;
  orderId?: string | null;
};

type CountLine = {
  id: string;
  itemId: string;
  itemCode?: string | null;
  itemName?: string | null;
  trackingMode?: 'QUANTITY' | 'LOT' | 'ASSET';
  lotId?: string | null;
  lotCode?: string | null;
  lotExpiryDate?: string | null;
  assetId?: string | null;
  assetCode?: string | null;
  foundLocationCode?: string | null;
  assetCondition?: string | null;
  systemQuantity: string;
  actualQuantity: string;
  difference: string | null;
  unitSymbol?: string | null;
  unitName?: string | null;
  note?: string | null;
};

type CountDetailResponse = {
  data: { count: CountHeader; items: CountLine[] };
};

type Warehouse = { id: string; code: string; name: string };
type CatalogItem = { id: string; code: string; name: string; trackingMode: 'QUANTITY' | 'LOT' | 'ASSET' };

const STATUS_LABELS: Record<StockDocumentStatus, string> = {
  DRAFT: 'Bản nháp',
  COUNTING: 'Đang kiểm',
  PENDING_APPROVAL: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
  IN_TRANSIT: 'Đang chuyển',
  DISCREPANCY: 'Lệch số lượng',
};

function date(value?: string | null) {
  return value ? value.split('-').reverse().join('/') : '—';
}

function dateTime(value?: string | null) {
  if (!value) return null;
  const parts = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

function readError(error: unknown) {
  if (error instanceof ApiError && error.status === 404) return 'Không tìm thấy phiếu kiểm kê trong trang trại này.';
  if (error instanceof ApiError && error.status === 403) return 'Bạn không có quyền xem chi tiết phiếu kiểm kê này.';
  if (error instanceof ApiError && error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  return error instanceof ApiError
    ? stockDocumentErrorMessage(error.status, error.message)
    : 'Không thể tải chi tiết phiếu kiểm kê. Vui lòng thử lại.';
}

function CountSummary({ lines }: { lines: CountLine[] }) {
  const matched = lines.filter((line) => Number(line.difference ?? Number(line.actualQuantity) - Number(line.systemQuantity)) === 0).length;
  const changed = lines.length - matched;
  const values = [
    { label: 'Mặt hàng', value: lines.length, Icon: Layers3, className: 'text-[#e67a08]' },
    { label: 'Khớp sổ', value: matched, Icon: CheckCircle2, className: 'text-emerald-600' },
    { label: 'Chênh lệch', value: changed, Icon: Scale, className: changed ? 'text-amber-600' : 'text-emerald-600' },
  ];

  return (
    <section aria-label="Tóm tắt kiểm kê" className="grid grid-cols-1 divide-y divide-border rounded-2xl border border-[#e67a08] bg-card px-4 shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6">
      {values.map(({ label, value, Icon, className }) => (
        <div key={label} className="flex min-h-20 items-center justify-center gap-4 py-3 sm:py-4">
          <Icon className={`size-8 shrink-0 ${className}`} aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className={`mt-0.5 text-2xl font-bold tabular-nums ${className}`}>{value}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

function CountInfo({
  count,
  warehouse,
  createdBy,
  code,
}: {
  count: CountHeader;
  warehouse?: Warehouse;
  createdBy: string;
  code: string;
}) {
  const fields = [
    { label: 'Kho kiểm kê', value: warehouse?.name ?? count.warehouseId, detail: warehouse?.code, Icon: WarehouseIcon },
    { label: 'Ngày kiểm kê', value: date(count.countDate), Icon: CalendarDays },
    { label: 'Người tạo', value: createdBy, Icon: UserRound },
    { label: 'Ghi chú', value: count.note || '—', Icon: MessageSquareText },
  ];
  return (
    <section aria-labelledby="count-info-title" className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
      <h2 id="count-info-title" className="mb-4 flex items-center gap-2.5 text-lg font-semibold text-foreground">
        <Info className="size-5 text-[#e67a08]" aria-hidden="true" />Thông tin chung
      </h2>
      <dl className="grid gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        {fields.map(({ label, value, detail, Icon }) => (
          <div key={label} className="flex min-w-0 gap-3 border-border md:px-4 md:first:pl-0 md:[&:not(:nth-child(2n+1))]:border-l xl:border-l xl:first:pl-0 xl:[&:not(:nth-child(2n+1))]:border-l-0 xl:[&:not(:nth-child(4n+1))]:border-l">
            <Icon className="mt-0.5 size-5 shrink-0 text-[#e67a08]" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 break-words text-base font-medium text-foreground">{value}</dd>
              {detail && <dd className="mt-0.5 font-mono text-sm text-muted-foreground">{detail}</dd>}
            </div>
          </div>
        ))}
      </dl>
      <div className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
        Mã phiếu: <span className="ml-1 font-mono font-semibold text-foreground">{code}</span>
      </div>
    </section>
  );
}

function countLineReference(line: CountLine) {
  if (line.assetId) {
    const condition = Number(line.actualQuantity) === 0
      ? 'Thiếu'
      : line.assetCondition === 'DAMAGED' ? 'Có, hỏng' : 'Có, tốt';
    return `${line.assetCode ?? 'Tài sản'} · ${condition}${line.foundLocationCode && Number(line.actualQuantity) !== 0 ? ` · ${line.foundLocationCode}` : ''}`;
  }
  if (line.lotCode) return `${line.lotCode}${line.lotExpiryDate ? ` · HSD ${date(line.lotExpiryDate)}` : ''}`;
  return '—';
}

function CountResults({ lines }: { lines: CountLine[] }) {
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const visibleLines = showAll ? lines : lines.slice(0, 5);
  return (
    <section aria-labelledby="count-results-title" className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6">
      <button type="button" aria-expanded={open} aria-controls="count-results-content" onClick={() => setOpen((value) => !value)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-1 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex min-w-0 flex-wrap items-center gap-3">
          <Layers3 className="size-6 shrink-0 text-[#e67a08]" aria-hidden="true" />
          <span id="count-results-title" className="text-lg font-semibold text-foreground">Kết quả kiểm kê</span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[15px] font-semibold text-amber-800">{lines.length} mặt hàng</span>
        </span>
        <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform motion-safe:duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div id="count-results-content" hidden={!open} className="pt-4">
        {lines.length === 0 ? (
          <p role="status" className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-base text-muted-foreground">Phiếu chưa có dòng hàng kiểm kê.</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto rounded-xl border border-border">
            <table className="w-full min-w-[760px] text-left text-[15px]">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted font-semibold uppercase tracking-wide text-[13px] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3">Vật tư / thiết bị</th>
                  <th scope="col" className="px-4 py-3">Lô / tài sản</th>
                  <th scope="col" className="px-4 py-3 text-right">Sổ sách</th>
                  <th scope="col" className="px-4 py-3 text-right">Thực tế</th>
                  <th scope="col" className="px-4 py-3 text-right">Chênh lệch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleLines.map((line) => {
                  const difference = line.difference ?? String(Number(line.actualQuantity) - Number(line.systemQuantity));
                  const value = Number(difference);
                  const name = line.itemName ?? line.itemId;
                  return (
                    <tr key={line.id} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-foreground">{name}</span>
                        {line.itemCode && <span className="mt-0.5 block font-mono text-[13px] text-muted-foreground">{line.itemCode}</span>}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{countLineReference(line)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{formatInventoryQuantity(line.systemQuantity)} {line.unitSymbol ?? line.unitName ?? ''}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{formatInventoryQuantity(line.actualQuantity)} {line.unitSymbol ?? line.unitName ?? ''}</td>
                      <td className={`px-4 py-3.5 text-right font-semibold tabular-nums ${value === 0 ? 'text-emerald-700' : value < 0 ? 'text-destructive' : 'text-amber-700'}`}>
                        {formatInventoryMovement(difference)} {line.unitSymbol ?? line.unitName ?? ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {lines.length > 5 && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-border text-base font-medium text-primary transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {showAll ? 'Thu gọn danh sách' : `Xem tất cả ${lines.length} mặt hàng`}
            <ChevronDown className={`size-4 transition-transform motion-safe:duration-200 ${showAll ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

export function CountDetailScreen({ id }: { id: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const notificationRevision = useNotificationRefresh();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  if (!membership) return <p role="status">Vui lòng chọn trang trại để xem phiếu kiểm kê.</p>;
  return (
    <FarmCountDetailScreen
      key={`${membership.farm.id}:${id}:${notificationRevision}`}
      farmId={membership.farm.id}
      id={id}
      viewer={{ roles: membership.roles, memberId: membership.memberId }}
      currentMemberName={data.user.fullName ?? '—'}
    />
  );
}

function FarmCountDetailScreen({
  farmId,
  id,
  viewer,
  currentMemberName,
}: {
  farmId: string;
  id: string;
  viewer: StockDocumentViewer;
  currentMemberName: string;
}) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const { membership } = useFarmMembership();
  const lock = useStockDocumentLock();
  const [ask, confirmDialog] = useConfirm();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    detail?: CountDetailResponse['data'];
    warehouse?: Warehouse;
    catalog: CatalogItem[];
    error?: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const key = `${farmId}:${id}:${attempt}`;
    async function load() {
      try {
        const response = await request<CountDetailResponse>(`/stock-counts/${id}`, { params: { farmId } });
        const [warehouseResult, catalogResult] = await Promise.allSettled([
          request<{ data: Warehouse }>(`/warehouses/${response.data.count.warehouseId}`, { params: { farmId } }),
          request<PaginatedResponse<{ item: CatalogItem }>>('/items', { params: { farmId, page: 1, pageSize: 100, status: 'ACTIVE' } }),
        ]);
        if (cancelled) return;
        setResult({
          key,
          detail: response.data,
          warehouse: warehouseResult.status === 'fulfilled' ? warehouseResult.value.data : undefined,
          catalog: catalogResult.status === 'fulfilled' ? catalogResult.value.data.map(({ item }) => item) : [],
        });
      } catch (error) {
        if (!cancelled) setResult({ key, catalog: [], error: readError(error) });
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [request, farmId, id, attempt]);

  const current = result?.key === `${farmId}:${id}:${attempt}` ? result : null;
  const detail = current?.detail;
  const count = detail?.count;
  const code = count ? documentCodeLabel(count.countCode, count.id, 'KK') : '';
  const actions = count ? stockDocumentActions(viewer, count) : null;
  const historyRevision = attempt;

  async function reload() {
    setAttempt((value) => value + 1);
  }

  async function changeStatus(action: 'confirm' | 'cancel') {
    if (!lock.acquire()) return;
    setActionError(null);
    try {
      await request(`/stock-counts/${id}/${action}`, { method: 'POST', params: { farmId } });
      setEditing(false);
      await reload();
    } catch (error) {
      setActionError(readError(error));
      setAttempt((value) => value + 1);
    } finally {
      lock.release();
    }
  }

  async function confirmCount() {
    if (await ask({
      title: 'Xác nhận phiếu kiểm kê',
      description: `Xác nhận phiếu ${code}? Tồn kho sẽ được cập nhật theo số thực tế đã kiểm đếm.`,
      confirmLabel: 'Xác nhận phiếu',
    })) void changeStatus('confirm');
  }

  async function cancelCount() {
    if (await ask({
      title: 'Hủy phiếu kiểm kê',
      description: `Bạn có chắc muốn hủy phiếu ${code}?`,
      confirmLabel: 'Hủy phiếu',
    })) void changeStatus('cancel');
  }

  if (!current) return <BeeLoader label="Đang tải chi tiết phiếu kiểm kê…" />;
  if (current.error || !detail || !count || !actions) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => router.push('/counts')} className="gap-2"><ArrowLeft className="size-4" aria-hidden="true" />Danh sách phiếu kiểm kê</Button>
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <p>{current.error ?? 'Không thể tải chi tiết phiếu kiểm kê.'}</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)} className="mt-3">Thử lại</Button>
        </div>
      </div>
    );
  }

  const updated = dateTime(count.updatedAt);
  const warehouse = current.warehouse;
  const createdBy = count.createdByMemberId === viewer.memberId ? currentMemberName : '—';
  const hasActions = actions.edit || actions.cancel || actions.submit || actions.reject || actions.confirm;

  return (
    <div className="space-y-5">
      {confirmDialog}
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => router.push('/counts')} className="h-9 gap-2 text-sm font-medium">
          <ArrowLeft className="size-4" aria-hidden="true" />Danh sách phiếu kiểm kê
        </Button>
        <nav aria-label="Đường dẫn phiếu" className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
          <Link href="/dashboard" className="hover:text-foreground">Kho hàng</Link><span>›</span><Link href="/counts" className="hover:text-foreground">Kiểm kê</Link><span>›</span>
          <span className="font-medium text-foreground">{code}</span>
        </nav>
      </div>

      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2.5"><FileText className="size-7 text-[#e67a08]" aria-hidden="true" />Phiếu kiểm kê {code}</span>}
        badge={<StockDocumentStatusBadge status={count.status} label={STATUS_LABELS[count.status] ?? count.status} size="large" />}
        actions={(
          <div className="flex flex-col items-end gap-1">
            <Button variant="outline" onClick={() => { setActionError(null); void reload(); }} disabled={lock.locked} className="h-9 gap-2 text-sm font-medium">
              <RefreshCw className="size-4" aria-hidden="true" />Làm mới
            </Button>
            {updated && <span className="text-xs text-muted-foreground">Cập nhật: {updated}</span>}
          </div>
        )}
      />

      {!editing && hasActions && (
        <StockDocumentActionPanel>
          {actions.edit && (
            <Button variant="outline" onClick={() => setEditing(true)} disabled={lock.locked} className="gap-2">
              <Pencil className="size-4" aria-hidden="true" />Sửa nháp
            </Button>
          )}
          {actions.cancel && (
            <Button variant="outline" onClick={() => void cancelCount()} disabled={lock.locked} className="gap-2 text-muted-foreground hover:text-destructive">
              <X className="size-4" aria-hidden="true" />Hủy phiếu
            </Button>
          )}
          {actions.submit && (
            <StockDocumentReview kind="stock-counts" farmId={farmId} id={id} code={code} canSubmit canReject={false} lock={lock} onChanged={reload} onError={setActionError} buttonClassName={managementPrimaryActionClassName} />
          )}
          {actions.confirm && (
            <Button onClick={() => void confirmCount()} disabled={lock.locked} className={`gap-2 ${managementPrimaryActionClassName}`}>
              <Check className="size-4" aria-hidden="true" />Xác nhận phiếu
            </Button>
          )}
          {actions.reject && (
            <StockDocumentReview kind="stock-counts" farmId={farmId} id={id} code={code} canSubmit={false} canReject lock={lock} onChanged={reload} onError={setActionError} />
          )}
        </StockDocumentActionPanel>
      )}

      <CountSummary lines={detail.items} />

      <CountInfo
        count={count}
        warehouse={warehouse}
        createdBy={createdBy}
        code={code}
      />

      {actionError && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{actionError}</div>}
      {count.status === 'REJECTED' && <RejectionNotice reason={count.rejectionReason} />}

      {editing ? (
        <StockDocumentLines
          kind="stock-counts"
          farmId={farmId}
          id={id}
          viewer={viewer}
          items={current.catalog}
          revision={historyRevision}
          lock={lock}
          onChanged={reload}
          onError={setActionError}
          onClose={() => setEditing(false)}
          title="Kết quả kiểm kê"
        />
      ) : (
        <>
          <CountResults lines={detail.items} />
          <HistoryPanel farmId={farmId} entityType="STOCK_COUNT" entityId={id} revision={historyRevision} compactItems />
        </>
      )}
    </div>
  );
}
