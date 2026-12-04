'use client';

import { useEffect, useState } from 'react';

import { useAuthContext, useAuthenticatedRequest } from '@/features/auth';
import { getWarehouses } from '@/features/warehouses/api/warehouses.api';
import type { PageInfo } from '@/shared/api/contracts';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { ErrorAlert } from '@/shared/components/ui/error-alert';
import { FormDialog } from '@/shared/components/ui/form-dialog';
import { Input } from '@/shared/components/ui/input';
import { PageHeader } from '@/shared/components/ui/page-header';
import { Pagination } from '@/shared/components/ui/pagination';
import { Select } from '@/shared/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';
import { getCatalogRecords, saveCatalogRecord } from '../api/catalog.api';
import { canWriteCatalog, catalogError, catalogFieldValue, catalogPayload, withCurrentOption } from '../catalog.logic';
import type { CatalogField, CatalogRecord, CatalogResource, CatalogResourceKey } from '../types/catalog';
import { BeeLoader } from '@/shared/components/ui/bee-loader';
import {
  Archive,
  Ban,
  Building2,
  Boxes,
  CheckCircle2,
  Edit,
  Layers,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  Tags,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

const LOCATION_TYPES = [
  ['WAREHOUSE', 'Kho'],
  ['WAREHOUSE_ZONE', 'Khu trong kho'],
  ['APIARY', 'Bãi ong'],
  ['SITE', 'Địa điểm'],
  ['IN_USE', 'Đang sử dụng'],
  ['MAINTENANCE', 'Bảo trì'],
  ['OTHER', 'Khác'],
].map(([value, label]) => ({ value, label }));

const ITEM_TYPES = [{ value: 'EQUIPMENT', label: 'Thiết bị' }, { value: 'TOOL', label: 'Dụng cụ' }];
const TRACKING_MODES = [{ value: 'ASSET', label: 'Từng cá thể (serial/QR)' }, { value: 'QUANTITY', label: 'Theo số lượng' }];

const RESOURCE_ICONS: Record<CatalogResourceKey, LucideIcon> = {
  suppliers: Building2,
  locations: MapPin,
  items: Wrench,
  categories: Tags,
  units: Ruler,
};

const RESOURCE_TONES: Record<CatalogResourceKey, string> = {
  suppliers: 'text-blue-700 dark:text-blue-400',
  locations: 'text-sky-700 dark:text-sky-400',
  items: 'text-amber-700 dark:text-amber-400',
  categories: 'text-violet-700 dark:text-violet-400',
  units: 'text-teal-700 dark:text-teal-400',
};

const PILL_TONES = {
  neutral: 'border-border bg-muted text-muted-foreground',
  amber: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  blue: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
  purple: 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-400',
  green: 'border-success/20 bg-success/10 text-success',
} as const;

function CatalogPill({
  label,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string;
  icon: LucideIcon;
  tone?: keyof typeof PILL_TONES;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-sm font-medium ${PILL_TONES[tone]}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

function CatalogStatusBadge({ status }: { status: CatalogRecord['status'] }) {
  const isActive = status === 'ACTIVE';
  const Icon = isActive ? CheckCircle2 : Archive;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-sm font-medium ${isActive ? PILL_TONES.green : PILL_TONES.neutral}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {isActive ? 'Đang dùng' : 'Ngưng'}
    </span>
  );
}

function CatalogValue({
  resource,
  record,
  column,
  value,
}: {
  resource: CatalogResource;
  record: CatalogRecord;
  column: string;
  value: string;
}) {
  if (!value || value === '—') return <span className="text-muted-foreground">{value || '—'}</span>;
  if (column === 'code') {
    return <span className="inline-flex rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground">{value}</span>;
  }
  if (column === 'name') {
    const Icon = RESOURCE_ICONS[resource.key];
    return <span className="inline-flex items-center gap-2 text-base font-semibold text-foreground"><Icon className={`size-4 shrink-0 ${RESOURCE_TONES[resource.key]}`} aria-hidden="true" />{value}</span>;
  }
  if (column === 'phone') return <span className="inline-flex items-center gap-1.5 text-base"><Phone className="size-4 text-muted-foreground" aria-hidden="true" />{value}</span>;
  if (column === 'email') return <span className="inline-flex items-center gap-1.5 text-base"><Mail className="size-4 text-muted-foreground" aria-hidden="true" />{value}</span>;
  if (column === 'itemType') {
    const isEquipment = record.itemType === 'EQUIPMENT';
    return <CatalogPill label={value} icon={isEquipment ? Wrench : Package} tone={isEquipment ? 'blue' : 'purple'} />;
  }
  if (column === 'trackingMode') {
    const isAsset = record.trackingMode === 'ASSET';
    return <CatalogPill label={value} icon={isAsset ? Boxes : Layers} tone={isAsset ? 'blue' : 'neutral'} />;
  }
  if (column === 'type' && resource.key === 'locations') {
    const locationIcon = record.type === 'WAREHOUSE' || record.type === 'WAREHOUSE_ZONE' ? Building2 : MapPin;
    const tone = record.type === 'MAINTENANCE' ? 'amber' : record.type === 'IN_USE' ? 'green' : 'neutral';
    return <CatalogPill label={value} icon={record.type === 'MAINTENANCE' ? Wrench : locationIcon} tone={tone} />;
  }
  if (column === 'warehouseId') return <span className="inline-flex items-center gap-1.5 text-base"><Building2 className="size-4 text-muted-foreground" aria-hidden="true" />{value}</span>;
  if (column === 'categoryName') return <span className="inline-flex items-center gap-1.5 text-base text-muted-foreground"><Layers className="size-4" aria-hidden="true" />{value}</span>;
  if (column === 'unitName' || column === 'symbol') return <span className="inline-flex items-center gap-1.5 text-base text-muted-foreground"><Ruler className="size-4" aria-hidden="true" />{value}</span>;
  return <span className="text-base text-foreground">{value}</span>;
}

const code = (maxLength: number): CatalogField => ({ name: 'code', label: 'Mã', required: true, maxLength });
const name = (maxLength: number): CatalogField => ({ name: 'name', label: 'Tên', required: true, maxLength });

const RESOURCES: readonly CatalogResource[] = [
  {
    key: 'suppliers', label: 'Nhà cung cấp', path: '/suppliers', shared: false,
    fields: [code(50), name(255), { name: 'phone', label: 'Điện thoại', maxLength: 10 }, { name: 'email', label: 'Email', type: 'email', maxLength: 255 }, { name: 'address', label: 'Địa chỉ', maxLength: 4000 }, { name: 'note', label: 'Ghi chú', maxLength: 4000 }],
    columns: [{ name: 'code', label: 'Mã' }, { name: 'name', label: 'Tên' }, { name: 'phone', label: 'Điện thoại' }, { name: 'email', label: 'Email' }],
  },
  {
    key: 'locations', label: 'Vị trí', path: '/locations', shared: false,
    fields: [code(50), name(255), { name: 'type', label: 'Loại vị trí', required: true, type: 'select', options: LOCATION_TYPES }, { name: 'warehouseId', label: 'Thuộc kho', type: 'select' }, { name: 'description', label: 'Mô tả', maxLength: 4000 }],
    columns: [{ name: 'code', label: 'Mã' }, { name: 'name', label: 'Tên' }, { name: 'type', label: 'Loại' }, { name: 'warehouseId', label: 'Kho' }],
  },
  {
    // Equipment/tool templates only; materials live on /materials. A template adds no stock.
    key: 'items', label: 'Thiết bị/dụng cụ', path: '/items', shared: false, query: { itemType: 'EQUIPMENT,TOOL' },
    fields: [
      code(50), name(255),
      { name: 'itemType', label: 'Loại', required: true, type: 'select', options: ITEM_TYPES },
      { name: 'trackingMode', label: 'Cách theo dõi (không đổi được khi đã có tồn)', required: true, type: 'select', options: TRACKING_MODES },
      { name: 'categoryId', label: 'Nhóm hàng', required: true, type: 'select' },
      { name: 'unitId', label: 'Đơn vị tính', required: true, type: 'select' },
      { name: 'minStockLevel', label: 'Tồn tối thiểu', required: true, defaultValue: '0', maxLength: 19 },
      { name: 'maintenanceIntervalDays', label: 'Chu kỳ bảo trì (ngày)', type: 'number' },
      // Customer warranty from delivery; snapshotted onto each order line when sold.
      { name: 'warrantyMonths', label: 'Bảo hành cho khách (tháng, để trống = không bảo hành)', type: 'number' },
      { name: 'description', label: 'Mô tả', maxLength: 4000 },
    ],
    columns: [{ name: 'code', label: 'Mã' }, { name: 'name', label: 'Tên' }, { name: 'itemType', label: 'Loại' }, { name: 'trackingMode', label: 'Theo dõi' }, { name: 'categoryName', label: 'Nhóm hàng' }, { name: 'unitName', label: 'Đơn vị' }],
  },
  {
    key: 'categories', label: 'Nhóm hàng', path: '/categories', shared: true,
    fields: [code(50), name(255), { name: 'description', label: 'Mô tả', maxLength: 4000 }],
    columns: [{ name: 'code', label: 'Mã' }, { name: 'name', label: 'Tên' }, { name: 'description', label: 'Mô tả' }],
  },
  {
    key: 'units', label: 'Đơn vị tính', path: '/units', shared: true,
    fields: [code(30), name(100), { name: 'symbol', label: 'Ký hiệu', maxLength: 30 }],
    columns: [{ name: 'code', label: 'Mã' }, { name: 'name', label: 'Tên' }, { name: 'symbol', label: 'Ký hiệu' }],
  },
];

export function CatalogScreen() {
  const { selectedFarmId, data, isLoading, error } = useAuthContext();
  const [tab, setTab] = useState<CatalogResourceKey>('suppliers');
  if (isLoading) return <BeeLoader label="Đang tải thông tin trang trại…" />;
  if (error) return <ErrorAlert message="Không thể tải quyền truy cập trang trại. Vui lòng tải lại trang." />;
  if (!selectedFarmId) return <p role="status">Vui lòng chọn trang trại để xem danh mục.</p>;
  const roles = data.memberships.find(({ farm }) => farm.id === selectedFarmId)?.roles ?? [];
  const resource = RESOURCES.find(({ key }) => key === tab)!;
  return (
    <div className="space-y-6">
      <PageHeader title="Danh mục" description="Nhà cung cấp, vị trí và mẫu thiết bị/dụng cụ theo trang trại; nhóm hàng và đơn vị tính dùng chung, chỉ quản trị viên được sửa." />
      <div role="tablist" aria-label="Loại danh mục" className="flex flex-wrap gap-2">
        {RESOURCES.map(({ key, label }) => {
          const Icon = RESOURCE_ICONS[key];
          return (
            <Button
              key={key}
              role="tab"
              aria-selected={tab === key}
              variant={tab === key ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setTab(key)}
              className={`h-10 gap-2 px-4 text-base font-medium transition-colors ${tab === key ? 'border-primary bg-primary text-primary-foreground shadow-xs hover:bg-primary/90' : 'hover:border-primary/40 hover:bg-primary/5 hover:text-primary'}`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{label}</span>
            </Button>
          );
        })}
      </div>
      <CatalogTable key={`${selectedFarmId}:${tab}`} farmId={selectedFarmId} resource={resource} canWrite={canWriteCatalog(resource, roles)} />
    </div>
  );
}

function CatalogTable({ farmId, resource, canWrite }: { farmId: string; resource: CatalogResource; canWrite: boolean }) {
  const request = useAuthenticatedRequest();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ rows: CatalogRecord[]; page: PageInfo; error?: string } | null>(null);
  // null until warehouses/categories/units load, so a form never mounts without its options.
  const [runtimeOptions, setRuntimeOptions] = useState<Record<string, { value: string; label: string }[]> | null>(
    () => (resource.key === 'locations' || resource.key === 'items' ? null : {}),
  );
  const [editing, setEditing] = useState<CatalogRecord | 'new' | null>(null);
  const [viewing, setViewing] = useState<CatalogRecord | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void getCatalogRecords(request, resource, farmId, page, search)
        .then((response) => { if (!cancelled) setResult({ rows: response.data, page: response.page }); })
        .catch((failure: unknown) => { if (!cancelled) setResult({ rows: [], page: { number: 1, size: 0, totalItems: 0, totalPages: 0 }, error: catalogError(failure) }); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [request, resource, farmId, page, search, revision]);

  useEffect(() => {
    let cancelled = false;
    const toOptions = (rows: { id: string; code: string; name: string; status?: string }[]) =>
      rows.filter((row) => (row.status ?? 'ACTIVE') === 'ACTIVE').map((row) => ({ value: row.id, label: `${row.code} - ${row.name}` }));
    const load = resource.key === 'locations'
      ? getWarehouses(request, { farmId, page: 1, pageSize: 100, status: 'ACTIVE' }).then((response) => ({ warehouseId: toOptions(response.data) }))
      : resource.key === 'items'
        ? Promise.all([request<{ data: CatalogRecord[] }>('/categories'), request<{ data: CatalogRecord[] }>('/units')])
          .then(([categories, units]) => ({ categoryId: toOptions(categories.data), unitId: toOptions(units.data) }))
        : null;
    void load?.then((options) => { if (!cancelled) setRuntimeOptions(options); }).catch(() => { if (!cancelled) setRuntimeOptions({}); });
    return () => { cancelled = true; };
  }, [request, resource.key, farmId]);

  const optionsFor = (field: CatalogField) => runtimeOptions?.[field.name] ?? field.options ?? [];
  // Keep a record's inactive category/unit/warehouse selectable so other edits still save.
  const formOptions = (field: CatalogField, current: CatalogRecord | null) =>
    current ? withCurrentOption(optionsFor(field), catalogFieldValue(current, field.name), catalogFieldValue(current, field.name.replace(/Id$/, 'Name'))) : optionsFor(field);
  const display = (record: CatalogRecord, column: string) => {
    const value = catalogFieldValue(record, column);
    const field = resource.fields.find(({ name }) => name === column);
    if (field?.type === 'select') return optionsFor(field).find((option) => option.value === value)?.label ?? (value ? '—' : 'Không gắn kho');
    return value || '—';
  };

  async function toggleStatus(record: CatalogRecord) {
    setActionError(null);
    try {
      await saveCatalogRecord(request, resource, farmId, record.id, { status: record.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      setRevision((value) => value + 1);
    } catch (failure) { setActionError(catalogError(failure)); }
  }

  const record = editing === 'new' ? null : editing;
  const ResourceIcon = RESOURCE_ICONS[resource.key];
  return (
    <section aria-label={`Danh sách ${resource.label.toLowerCase()}`} className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-2xs sm:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            aria-label={`Tìm ${resource.label.toLowerCase()}`}
            placeholder="Tìm theo mã hoặc tên"
            value={search}
            onChange={(event) => { setPage(1); setSearch(event.target.value); }}
            className="h-10 pl-9 text-base"
          />
        </div>
        {canWrite ? (
          <Button
            disabled={!runtimeOptions}
            onClick={() => setEditing('new')}
            className={`h-10 gap-1.5 text-sm font-semibold ${managementPrimaryActionClassName}`}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Thêm {resource.label.toLowerCase()}</span>
          </Button>
        ) : (
          <p className="inline-flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-base text-muted-foreground">
            <Building2 className="size-4 shrink-0" aria-hidden="true" />
            {resource.shared ? 'Chỉ quản trị viên (ADMIN) được sửa danh mục dùng chung.' : 'Chỉ quản trị viên, chủ trang trại hoặc quản lý kho được sửa.'}
          </p>
        )}
      </div>
      {actionError && <ErrorAlert message={actionError} />}
      {!result ? <BeeLoader label="Đang tải…" size="sm" /> : result.error ? <ErrorAlert message={result.error} /> : result.rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-12 text-center">
          <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground"><ResourceIcon className="size-5" aria-hidden="true" /></span>
          <p className="mt-3 text-base font-semibold text-foreground">Chưa có {resource.label.toLowerCase()} nào</p>
          <p className="mt-1 text-sm text-muted-foreground">Dùng ô tìm kiếm để kiểm tra lại hoặc thêm bản ghi mới.</p>
        </div>
      ) : (
        <Table className="min-w-[760px] text-base">
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider hover:bg-muted/60">
              {resource.columns.map((column) => <TableHead key={column.name} className="py-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{column.label}</TableHead>)}
              <TableHead className="py-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Trạng thái</TableHead>
              {canWrite && <TableHead className="py-3 text-right text-sm font-semibold uppercase tracking-wider text-muted-foreground">Thao tác</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {result.rows.map((row) => (
              <TableRow
                key={row.id}
                tabIndex={0}
                aria-label={`${canWrite ? 'Chỉnh sửa' : 'Xem chi tiết'} ${resource.label.toLowerCase()}: ${row.code} — ${row.name}`}
                onClick={() => canWrite ? setEditing(row) : setViewing(row)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    canWrite ? setEditing(row) : setViewing(row);
                  }
                }}
                className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"
              >
                {resource.columns.map((column) => (
                  <TableCell key={column.name} className="py-3 text-base">
                    <CatalogValue resource={resource} record={row} column={column.name} value={display(row, column.name)} />
                  </TableCell>
                ))}
                <TableCell className="whitespace-nowrap py-3"><CatalogStatusBadge status={row.status} /></TableCell>
                {canWrite && (
                  <TableCell className="whitespace-nowrap py-3 text-right" onClick={(event) => event.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" disabled={!runtimeOptions} onClick={() => setEditing(row)} className="h-9 gap-1 px-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-primary">
                        <Edit className="size-3.5" aria-hidden="true" /><span>Sửa</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void toggleStatus(row)}
                        className={`h-9 gap-1 px-2 text-sm font-medium ${row.status === 'ACTIVE' ? 'text-destructive hover:bg-destructive/10 hover:text-destructive' : 'text-success hover:bg-success/10 hover:text-success'}`}
                      >
                        {row.status === 'ACTIVE' ? <Ban className="size-3.5" aria-hidden="true" /> : <RotateCcw className="size-3.5" aria-hidden="true" />}
                        <span>{row.status === 'ACTIVE' ? 'Ngưng' : 'Dùng lại'}</span>
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {result && !resource.shared && <Pagination pageInfo={result.page} errorMessage={result.error} onPageChange={setPage} />}
      {viewing && !canWrite && (
        <Dialog open onOpenChange={(open) => { if (!open) setViewing(null); }}>
          <DialogContent className="max-h-[90dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-xl">
            <DialogHeader>
              <DialogTitle className="pr-6">Chi tiết {resource.label.toLowerCase()}</DialogTitle>
              <DialogDescription>Thông tin hiện có trong danh mục.</DialogDescription>
            </DialogHeader>
            <dl className="grid gap-3 sm:grid-cols-2">
              {resource.fields.map((field) => {
                const rawValue = catalogFieldValue(viewing, field.name);
                const value = field.type === 'select'
                  ? formOptions(field, viewing).find((option) => option.value === rawValue)?.label ?? rawValue
                  : rawValue;
                return (
                  <div key={field.name} className="min-w-0 rounded-lg border border-border bg-muted/20 p-3">
                    <dt className="text-sm font-medium text-muted-foreground">{field.label}</dt>
                    <dd className="mt-1 break-words text-base font-semibold text-foreground">{value || '—'}</dd>
                  </div>
                );
              })}
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <dt className="text-sm font-medium text-muted-foreground">Trạng thái</dt>
                <dd className="mt-1"><CatalogStatusBadge status={viewing.status} /></dd>
              </div>
            </dl>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setViewing(null)}>Đóng</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <FormDialog
          title={record ? `Sửa ${resource.label.toLowerCase()}` : `Thêm ${resource.label.toLowerCase()}`}
          description={resource.shared ? 'Thay đổi áp dụng cho mọi trang trại.' : 'Chỉ áp dụng cho trang trại đang chọn.'}
          errorMessage={catalogError}
          onClose={() => setEditing(null)}
          onSubmit={async (data) => {
            await saveCatalogRecord(request, resource, farmId, record?.id ?? null, catalogPayload(resource.fields, data));
            setRevision((value) => value + 1);
          }}
        >
          {resource.fields.map((field) => (
            <label key={field.name} className="block space-y-1 text-base">
              <span className="font-medium">{field.label}{field.required && ' *'}</span>
              {field.type === 'select' ? (
                <Select name={field.name} required={field.required} defaultValue={record ? catalogFieldValue(record, field.name) : field.defaultValue} className="h-11 text-base">
                  <option value="">{field.required ? 'Chọn…' : 'Không chọn'}</option>
                  {formOptions(field, record).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </Select>
              ) : (
                <Input
                  name={field.name}
                  type={field.name === 'phone' ? 'tel' : field.type ?? 'text'}
                  inputMode={field.name === 'phone' ? 'numeric' : undefined}
                  pattern={field.name === 'phone' ? '0[35789][0-9]{8}' : undefined}
                  title={field.name === 'phone' ? 'Điện thoại phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.' : undefined}
                  required={field.required}
                  maxLength={field.maxLength}
                  min={field.type === 'number' ? 1 : undefined}
                  defaultValue={record ? catalogFieldValue(record, field.name) : field.defaultValue}
                  className="h-11 text-base"
                />
              )}
            </label>
          ))}
        </FormDialog>
      )}
    </section>
  );
}
