'use client';

import * as React from 'react';
import type { Warehouse, WarehouseFilterParams } from '../types/warehouse';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/shared/components/ui/table';
import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/ui/empty-state';
import { Warehouse as WarehouseIcon, Eye, Edit, Plus, MapPin } from 'lucide-react';
import { BeeLoader } from '@/shared/components/ui/bee-loader';
import { WarehouseStatusBadge } from './warehouse-status-badge';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';

export function WarehouseTable({
  warehouses,
  filters,
  canWrite,
  limitedToAssigned,
  isLoading,
  errorMessage,
  onStartCreate,
  onViewDetail,
  onStartEdit,
}: {
  warehouses: Warehouse[];
  filters: WarehouseFilterParams;
  canWrite: boolean;
  /** Not an owner/admin: the API lists only the warehouses assigned to this member. */
  limitedToAssigned: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onStartCreate: () => void;
  onViewDetail: (warehouse: Warehouse) => void;
  onStartEdit: (warehouse: Warehouse) => void;
}) {
  const hasFilters = Boolean(filters.search || filters.status);

  return (
    <Table className="min-w-[760px] text-base">
      <caption className="sr-only">Danh sách kho của trang trại</caption>
      <TableHeader>
        <TableRow className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider hover:bg-muted/60">
          <TableHead scope="col" className="w-48 whitespace-nowrap py-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Mã kho
          </TableHead>
          <TableHead scope="col" className="py-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Tên kho
          </TableHead>
          <TableHead scope="col" className="py-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Địa chỉ
          </TableHead>
          <TableHead scope="col" className="w-32 py-3 text-center text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Trạng thái
          </TableHead>
          <TableHead scope="col" className="w-36 py-3 text-right text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Thao tác
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {isLoading ? (
          <TableRow>
            <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
              <BeeLoader label="Đang tải danh sách kho..." size="sm" />
            </TableCell>
          </TableRow>
        ) : errorMessage ? (
          <TableRow>
            <TableCell colSpan={5} className="py-12 text-center text-destructive">
              Không thể hiển thị danh sách kho.
            </TableCell>
          </TableRow>
        ) : warehouses.length === 0 ? (
          <TableRow>
            <TableCell colSpan={5} className="p-0">
              <EmptyState
                icon={WarehouseIcon}
                title={
                  hasFilters
                    ? 'Không tìm thấy kho phù hợp'
                    : limitedToAssigned
                      ? 'Bạn chưa được phân kho nào'
                      : 'Chưa có kho nào trong trang trại'
                }
                description={
                  hasFilters
                    ? 'Thử điều chỉnh từ khóa hoặc bộ lọc.'
                    : limitedToAssigned
                      ? 'Bạn chỉ xem và làm việc được với kho được phân. Liên hệ chủ trại để được phân kho.'
                      : 'Bắt đầu bằng cách thêm kho đầu tiên cho trang trại.'
                }
                action={
                  canWrite && !hasFilters && !limitedToAssigned ? (
                    <Button size="sm" onClick={onStartCreate} className={`h-10 gap-1.5 text-sm font-semibold ${managementPrimaryActionClassName}`}>
                      <Plus className="size-3.5" aria-hidden="true" />
                      <span>Thêm kho mới</span>
                    </Button>
                  ) : undefined
                }
              />
            </TableCell>
          </TableRow>
        ) : (
          warehouses.map((warehouse) => (
            <TableRow
              key={warehouse.id}
              tabIndex={0}
              aria-label={`Mở chi tiết kho ${warehouse.code} · ${warehouse.name}`}
              onClick={() => onViewDetail(warehouse)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onViewDetail(warehouse);
                }
              }}
              className="group cursor-pointer transition-colors hover:bg-muted/40 focus-within:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <TableCell className="w-48 whitespace-nowrap py-3">
                <span className="inline-flex whitespace-nowrap rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:bg-primary/5 group-hover:text-primary">
                  {warehouse.code}
                </span>
              </TableCell>
              <TableCell>
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); onViewDetail(warehouse); }}
                  aria-label={`Xem chi tiết kho ${warehouse.code} · ${warehouse.name}`}
                  className="inline-flex items-center gap-2 text-left text-base font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
                >
                  <WarehouseIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {warehouse.name}
                </button>
              </TableCell>
              <TableCell className="max-w-xs py-3 text-sm text-muted-foreground">
                {warehouse.address ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{warehouse.address}</span>
                  </span>
                ) : '—'}
              </TableCell>
              <TableCell className="py-3 text-center">
                <WarehouseStatusBadge status={warehouse.status} />
              </TableCell>
              <TableCell className="py-3 text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 gap-1 px-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-primary"
                    onClick={(event) => { event.stopPropagation(); onViewDetail(warehouse); }}
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    <span>Chi tiết</span>
                  </Button>
                  {canWrite && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 gap-1 px-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-primary"
                      onClick={(event) => { event.stopPropagation(); onStartEdit(warehouse); }}
                    >
                      <Edit className="size-3.5" aria-hidden="true" />
                      <span>Sửa</span>
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
