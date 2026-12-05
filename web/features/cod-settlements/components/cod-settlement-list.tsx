"use client";

import { ClipboardCheck, Coins, FileCheck2, Package } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { DateInput } from "@/shared/components/ui/date-input";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Pagination } from "@/shared/components/ui/pagination";
import { Select } from "@/shared/components/ui/select";
import {
  COD_SETTLEMENT_STATUS_LABELS,
  COD_SETTLEMENT_STATUS_VARIANTS,
  formatCodMoney,
} from "../cod-settlements.logic";
import { useCodSettlementList } from "../hooks/use-cod-settlement-list";
import type { CodSettlementStatus } from "../types/cod-settlement";

export function CodSettlementList({
  farmId,
  mode,
  revision,
  onOpenDetail,
}: {
  farmId: string;
  mode: "mine" | "review";
  revision: number;
  onOpenDetail: (id: string) => void;
}) {
  const {
    filters,
    isLoading,
    response,
    error,
    updateFilters,
    changePage,
    reload,
  } = useCodSettlementList(farmId, mode, revision);
  const pageAmount = response?.data.reduce((sum, item) => sum + Number(item.totalAmount), 0) ?? 0;
  const pageOrderCount = response?.data.reduce((sum, item) => sum + item.orderCount, 0) ?? 0;
  const openList = (status?: CodSettlementStatus) => {
    updateFilters({ status });
    requestAnimationFrame(() => document.getElementById("cod-settlement-list")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm">
          <span>Trạng thái</span>
          <Select
            value={filters.status ?? ""}
            onChange={(event) =>
              updateFilters({
                status: (event.target.value || undefined) as
                  | CodSettlementStatus
                  | undefined,
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(COD_SETTLEMENT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Từ ngày kết toán</span>
          <DateInput
            value={filters.from ?? ""}
            onValueChange={(value) =>
              updateFilters({ from: value || undefined })
            }
          />
        </label>
        <label className="space-y-1 text-sm">
          <span>Đến ngày kết toán</span>
          <DateInput
            value={filters.to ?? ""}
            onValueChange={(value) =>
              updateFilters({ to: value || undefined })
            }
          />
        </label>
        <div className="flex items-end">
          <Button variant="outline" className="w-full" onClick={reload}>
            Tải lại
          </Button>
        </div>
      </div>

      {mode === "review" && response && filters.status === "PENDING_APPROVAL" && (
        <div className="grid gap-3 md:grid-cols-3">
          <button type="button" onClick={() => openList("PENDING_APPROVAL")} className="group flex items-center gap-3 rounded-2xl border border-orange-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700 group-hover:bg-orange-100"><FileCheck2 className="size-6" /></span>
            <span><span className="block text-sm text-stone-600">Phiếu chờ xác nhận</span><span className="mt-0.5 block text-xl font-bold text-[#54240f]">{response.page.totalItems} phiếu</span></span>
          </button>
          <button type="button" onClick={() => openList("PENDING_APPROVAL")} className="group flex items-center gap-3 rounded-2xl border border-orange-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700 group-hover:bg-orange-100"><Coins className="size-6" /></span>
            <span><span className="block text-sm text-stone-600">Tổng tiền COD{response.page.totalPages > 1 ? " trên trang" : " chờ xác nhận"}</span><span className="mt-0.5 block text-xl font-bold text-[#54240f]">{formatCodMoney(String(pageAmount))}</span></span>
          </button>
          <button type="button" onClick={() => openList(undefined)} className="group flex items-center gap-3 rounded-2xl border border-orange-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700 group-hover:bg-orange-100"><Package className="size-6" /></span>
            <span><span className="block text-sm text-stone-600">Số đơn COD{response.page.totalPages > 1 ? " trên trang" : " chờ xác nhận"}</span><span className="mt-0.5 block text-xl font-bold text-[#54240f]">{pageOrderCount} đơn</span></span>
          </button>
        </div>
      )}

      {isLoading && <BeeLoader label="Đang tải danh sách phiếu kết toán…" />}
      {error && <ErrorAlert message={error} onRetry={reload} />}
      {response && response.data.length === 0 && (
        <EmptyState
          icon={ClipboardCheck}
          title="Chưa có phiếu kết toán nào"
          description={
            filters.status === "PENDING_APPROVAL"
              ? "Hiện không có phiếu kết toán COD nào đang chờ xác nhận."
              : "Không tìm thấy phiếu kết toán phù hợp với bộ lọc hiện tại."
          }
        />
      )}
      {response && response.data.length > 0 && (
        <section id="cod-settlement-list" className="overflow-hidden rounded-xl border bg-card scroll-mt-6">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã phiếu</th>
                  <th className="px-4 py-3 font-medium">Ngày kết toán</th>
                  {mode === "review" && (
                    <th className="px-4 py-3 font-medium">Nhân viên giao</th>
                  )}
                  <th className="px-4 py-3 font-medium">Kho bán</th>
                  <th className="px-4 py-3 font-medium">Số đơn</th>
                  <th className="px-4 py-3 font-medium">Tổng tiền COD</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium">Gửi lúc</th>
                  <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {response.data.map((item) => (
                  <tr key={item.id} tabIndex={0} aria-label={`Mở chi tiết phiếu ${item.code}`} onClick={(event) => { if (event.target instanceof Element && event.target.closest("a, button, input")) return; onOpenDetail(item.id); }} onKeyDown={(event) => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenDetail(item.id); } }} className="cursor-pointer transition-colors hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500">
                    <td className="px-4 py-3 font-semibold">{item.code}</td>
                    <td className="px-4 py-3">{item.settlementDate}</td>
                    {mode === "review" && (
                      <td className="px-4 py-3">
                        <p className="font-medium">{item.shipperName}</p>
                      </td>
                    )}
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.warehouseCode} — {item.warehouseName}
                    </td>
                    <td className="px-4 py-3">{item.orderCount} đơn</td>
                    <td className="px-4 py-3 font-semibold">
                      {formatCodMoney(item.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={COD_SETTLEMENT_STATUS_VARIANTS[item.status]}>
                        {COD_SETTLEMENT_STATUS_LABELS[item.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(item.submittedAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant={
                          mode === "review" && item.status === "PENDING_APPROVAL"
                            ? "default"
                            : "outline"
                        }
                        onClick={() => onOpenDetail(item.id)}
                      >
                        {mode === "review" && item.status === "PENDING_APPROVAL"
                          ? "Kiểm tra & Xác nhận"
                          : "Xem chi tiết"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pageInfo={response.page}
            itemLabel="phiếu kết toán"
            onPageChange={changePage}
          />
        </section>
      )}
    </div>
  );
}

