"use client";

import type { MaterialFilterParams, MaterialListRow } from "../types/material";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/shared/components/ui/table";
import { Button } from "@/shared/components/ui/button";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { Boxes, Eye, Edit, Plus, Barcode } from "lucide-react";
import { formatInventoryQuantity } from "@/features/inventory";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import {
  MaterialKindBadge,
  MaterialStatusBadge,
  MaterialTrackingBadge,
} from "./material-badges";

interface MaterialTableProps {
  materials: MaterialListRow[];
  filters: MaterialFilterParams;
  canWrite: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  onStartCreate: () => void;
  onViewDetail: (row: MaterialListRow) => void;
  onStartEdit: (row: MaterialListRow) => void;
}

export function MaterialTable({
  materials,
  filters,
  canWrite,
  isLoading,
  errorMessage,
  onStartCreate,
  onViewDetail,
  onStartEdit,
}: MaterialTableProps) {
  const hasFilters = Boolean(
    filters.search ||
    filters.status ||
    filters.kind ||
    filters.trackingMode ||
    filters.categoryId,
  );

  return (
    <div className="relative overflow-x-auto">
      <Table className="min-w-[1080px] text-left text-base">
        <TableHeader>
          <TableRow className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider hover:bg-muted/60">
            <TableHead className="w-36 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Mã vật tư
            </TableHead>
            <TableHead className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Tên vật tư
            </TableHead>
            <TableHead className="w-36 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Danh mục
            </TableHead>
            <TableHead className="w-36 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Phân loại
            </TableHead>
            <TableHead className="w-36 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Theo dõi
            </TableHead>
            <TableHead className="w-40 whitespace-nowrap text-right text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Tồn hiện tại
            </TableHead>
            <TableHead className="w-32 text-center text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Trạng thái
            </TableHead>
            <TableHead className="w-44 text-right text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Thao tác
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-border">
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                <BeeLoader label="Đang tải danh sách vật tư..." size="sm" />
              </TableCell>
            </TableRow>
          ) : errorMessage ? (
            <TableRow>
              <TableCell colSpan={8} className="py-16 text-center text-destructive">
                Không thể hiển thị danh sách vật tư. Vui lòng thử tải lại.
              </TableCell>
            </TableRow>
          ) : materials.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="p-0">
                <EmptyState
                  icon={Boxes}
                  title={
                    hasFilters
                      ? "Không tìm thấy vật tư phù hợp"
                      : "Chưa có vật tư nào trong nông trại"
                  }
                  description={
                    hasFilters
                      ? "Thử điều chỉnh lại từ khóa hoặc xóa bớt tiêu chí lọc."
                      : "Bắt đầu bằng cách thêm vật tư đầu tiên cho trang trại của bạn."
                  }
                  action={
                    canWrite && !filters.search ? (
                      <Button size="sm" onClick={onStartCreate} className="gap-1.5 shadow-xs">
                        <Plus className="size-3.5" aria-hidden="true" />
                        <span>Thêm vật tư mới</span>
                      </Button>
                    ) : undefined
                  }
                />
              </TableCell>
            </TableRow>
          ) : (
            materials.map((row) => {
              return (
                <TableRow
                  key={row.item.id}
                  tabIndex={0}
                  aria-label={`Mở chi tiết vật tư ${row.item.code} — ${row.item.name}`}
                  onClick={() => onViewDetail(row)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onViewDetail(row);
                    }
                  }}
                  className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {/* Code */}
                  <TableCell className="py-3">
                    <span className="inline-flex items-center rounded-md border border-border/60 bg-muted px-2 py-0.5 font-mono text-sm font-medium text-foreground transition-colors group-hover:border-primary/40 group-hover:bg-primary/5 group-hover:text-primary">
                      {row.item.code}
                    </span>
                  </TableCell>

                  {/* Name & Barcode */}
                  <TableCell className="py-3">
                    <div className="text-left font-semibold text-foreground transition-colors group-hover:text-primary">
                      <p className="text-sm font-semibold leading-snug">{row.item.name}</p>
                      {row.item.barcode && (
                        <span className="mt-1 inline-flex items-center gap-1 font-mono text-sm text-muted-foreground">
                          <Barcode className="size-3 shrink-0" aria-hidden="true" />
                          <span>{row.item.barcode}</span>
                        </span>
                      )}
                    </div>
                  </TableCell>

                  {/* Category */}
                  <TableCell className="py-3 text-sm text-muted-foreground">
                    {row.categoryName || "—"}
                  </TableCell>

                  {/* Kind */}
                  <TableCell className="py-3">
                    <MaterialKindBadge kind={row.profile?.kind} />
                  </TableCell>

                  {/* Tracking Mode */}
                  <TableCell className="py-3">
                    <MaterialTrackingBadge mode={row.item.trackingMode} />
                  </TableCell>

                  {/* Stock Quantity */}
                  <TableCell className="whitespace-nowrap py-3 text-right">
                    <div className="flex items-baseline justify-end gap-1.5">
                      <span className="text-base font-bold tabular-nums text-foreground">
                        {formatInventoryQuantity(row.quantityOnHand)}
                      </span>
                      <span className="text-sm font-medium text-muted-foreground">
                        {row.unitSymbol ?? row.unitName ?? ""}
                      </span>
                    </div>
                  </TableCell>

                  {/* Status */}
                  <TableCell className="py-3 text-center">
                    <MaterialStatusBadge status={row.item.status} />
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 gap-1 px-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-primary"
                        onClick={(event) => {
                          event.stopPropagation();
                          onViewDetail(row);
                        }}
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
                          onClick={(event) => {
                            event.stopPropagation();
                            onStartEdit(row);
                          }}
                        >
                          <Edit className="size-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
