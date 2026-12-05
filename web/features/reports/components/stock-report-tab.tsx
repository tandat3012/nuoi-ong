"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/components/ui/badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { Select } from "@/shared/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatVnd } from "../reports.logic";
import {
  ITEM_TYPE_LABELS,
  STOCK_COLUMNS,
  STOCK_COLUMN_LABELS,
  formatQuantity,
  formatSignedQuantity,
  stockReportCsv,
  stockReportView,
  type StockColumn,
  type StockReportFilters,
} from "../stock-report.logic";
import type { ItemType, StockReport } from "../types/reports";

type Query = { dateFrom: string; dateTo: string; warehouseId: string };
const SIGNED = new Set<StockColumn>(["transfer", "asset"]);
const MOVEMENTS = new Set<StockColumn>(["inbound", "outbound", "transfer", "asset"]);

export function StockReportTab({
  farmName,
  warehouseName,
  query,
  itemId,
  data,
  loading,
  error,
  onRetry,
}: {
  farmName: string;
  warehouseName: string;
  query: Query;
  /** Show only this row, from a "Mở báo cáo gốc" link. */
  itemId?: string;
  data?: StockReport;
  loading: boolean;
  error?: string;
  onRetry: () => void;
}) {
  const [filters, setFilters] = useState<StockReportFilters>({ search: "", itemType: "", itemId });
  const view = useMemo(() => (data ? stockReportView(data.rows, filters) : null), [data, filters]);

  function download() {
    if (!view) return;
    const applied = [
      filters.itemType && `Loại: ${ITEM_TYPE_LABELS[filters.itemType]}`,
      filters.search.trim() && `Tìm: ${filters.search.trim()}`,
      filters.itemId && "Một mặt hàng (từ Hỏi dữ liệu)",
    ].filter(Boolean);
    const csv = stockReportCsv(view, {
      farmName,
      warehouseName,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      filters: applied.length ? applied.join(", ") : null,
    });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `nhap-xuat-ton_${query.dateFrom}_${query.dateTo}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <BeeLoader label="Đang tải báo cáo…" />;
  if (error) return <ErrorAlert message={error} onRetry={onRetry} />;
  if (!view) return null;
  const lineCount = view.groups.reduce((sum, group) => sum + group.lines.length, 0);

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm font-medium">
          Tìm vật tư
          <Input
            type="search"
            value={filters.search}
            placeholder="Tên hoặc mã"
            onChange={(event) => setFilters((value) => ({ ...value, search: event.target.value }))}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Loại
          <Select
            value={filters.itemType}
            className="w-44"
            onChange={(event) => setFilters((value) => ({ ...value, itemType: event.target.value as ItemType | "" }))}
          >
            <option value="">Tất cả loại</option>
            {(Object.keys(ITEM_TYPE_LABELS) as ItemType[]).map((type) => (
              <option key={type} value={type}>
                {ITEM_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </label>
        {filters.itemId && (
          <Button type="button" variant="ghost" onClick={() => setFilters((value) => ({ ...value, itemId: undefined }))}>
            Đang xem một mặt hàng · Hiện tất cả
          </Button>
        )}
        <Button type="button" variant="outline" onClick={download} disabled={lineCount === 0}>
          <Download className="size-4" aria-hidden="true" />
          Tải CSV
        </Button>
      </div>

      {lineCount === 0 ? (
        <EmptyState
          title="Không có dòng nào"
          description={
            data?.rows.length
              ? "Không có vật tư khớp bộ lọc."
              : "Không có vật tư nào có tồn hoặc phát sinh trong kỳ."
          }
        />
      ) : (
        <div className="space-y-4">
          {view.groups.map((group) => (
            <section key={group.warehouseId} aria-label={`Báo cáo kho ${group.warehouseName}`} className="overflow-hidden rounded-2xl border border-border bg-card">
              <header className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-foreground">{group.warehouseName}</h3>
                    <Badge variant="secondary">{group.lines.length} mặt hàng</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">Tóm tắt giá trị tồn của kho trong kỳ</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:min-w-[22rem]">
                  <div className="rounded-xl border border-border bg-card px-3 py-2">
                    <p className="text-xs font-medium text-muted-foreground">Tồn đầu</p>
                    <p className="mt-1 font-semibold tabular-nums">{formatVnd(group.subtotal.opening)}</p>
                  </div>
                  <div className="rounded-xl border border-border px-3 py-2">
                    <p className="text-xs font-medium text-muted-foreground">Tồn cuối</p>
                    <p className="mt-1 font-semibold tabular-nums text-primary">{formatVnd(group.subtotal.closing)}</p>
                  </div>
                </div>
              </header>
              <div className="overflow-x-auto">
                <Table className="min-w-[1080px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3">Vật tư</TableHead>
                      <TableHead className="px-3">ĐVT</TableHead>
                      {STOCK_COLUMNS.map((column) => (
                        <TableHead key={column} className={cn(
                          "px-3 text-right font-semibold text-foreground",
                          column === "opening" && "bg-muted/30",
                          column === "closing" && "bg-primary/10 text-primary",
                        )}>
                          {STOCK_COLUMN_LABELS[column]}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.lines.map((line) => (
                      <TableRow key={line.row.itemId}>
                        <TableCell className="px-3 py-2">
                          <p className="font-medium">{line.row.itemName}</p>
                          <p className="text-xs text-muted-foreground">
                            {line.row.itemCode} · {ITEM_TYPE_LABELS[line.row.itemType]}
                            {line.row.unpriced && (
                              <Badge variant="warning" className="ml-2">
                                chưa có giá
                              </Badge>
                            )}
                          </p>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground">{line.row.unit}</TableCell>
                        {STOCK_COLUMNS.map((column) => (
                          <AmountCell
                            key={column}
                            quantity={line[column].quantity}
                            value={line[column].value}
                            signed={SIGNED.has(column)}
                            dashWhenZero={MOVEMENTS.has(column)}
                            emphasize={column === "closing"}
                          />
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TotalRow label={`Cộng ${group.warehouseName} (VND)`} values={group.subtotal} />
                  </TableFooter>
                </Table>
              </div>
            </section>
          ))}
          <section aria-label={`Tổng ${warehouseName}`} className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold text-foreground">Tổng {warehouseName}</h3>
              <p className="text-xs text-muted-foreground">Cộng theo phạm vi kho đang chọn (VND)</p>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {STOCK_COLUMNS.map((column) => (
                <div key={column} className={cn("rounded-xl border border-border bg-card px-3 py-2", column === "closing" && "border-primary/20 bg-card")}>
                  <dt className="text-xs font-medium text-muted-foreground">{STOCK_COLUMN_LABELS[column]}</dt>
                  <dd className={cn("mt-1 font-semibold tabular-nums", column === "closing" && "text-primary")}>{formatVnd(view.total[column])}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

      <p className="rounded-xl bg-muted/70 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        Nhập gồm phiếu nhập và điều chỉnh tăng; xuất gồm phiếu xuất (kể cả vật tư cho bảo trì) và điều chỉnh giảm (kể cả
        tài sản mất, thanh lý). Chuyển kho ± = chuyển đến − chuyển đi. Cấp phát/thu hồi ± = thu hồi và nhận lại sau bảo
        trì − cấp phát và mang đi bảo trì. Giá trị theo giá bình quân gia quyền di động của từng kho; dòng tổng chỉ cộng
        tiền vì các vật tư khác đơn vị.
        {view.unpriced > 0 && ` ${view.unpriced} dòng có hàng chưa có giá: giá trị của các dòng này (và dòng tổng) chỉ gồm phần đã định giá, chưa đầy đủ.`}
      </p>
    </section>
  );
}

function AmountCell({
  quantity,
  value,
  signed,
  dashWhenZero,
  emphasize,
}: {
  quantity: number;
  value: number;
  signed: boolean;
  dashWhenZero: boolean;
  emphasize: boolean;
}) {
  return (
    <TableCell className={cn("px-3 py-2 text-right tabular-nums", emphasize && "bg-primary/5 font-semibold text-foreground")}>
      {dashWhenZero && quantity === 0 && value === 0 ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <>
          <p>{signed ? formatSignedQuantity(quantity) : formatQuantity(quantity)}</p>
          <p className="text-xs text-muted-foreground">{formatVnd(value)}</p>
        </>
      )}
    </TableCell>
  );
}

function TotalRow({ label, values }: { label: string; values: Record<StockColumn, number> }) {
  return (
    <TableRow className="font-medium">
      <TableCell colSpan={2} className="px-3 py-2">
        {label}
      </TableCell>
      {STOCK_COLUMNS.map((column) => (
        <TableCell key={column} className="px-3 py-2 text-right tabular-nums">
          {formatVnd(values[column])}
        </TableCell>
      ))}
    </TableRow>
  );
}
