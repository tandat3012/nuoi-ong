"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Search } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { useConfirm } from "@/shared/components/ui/confirm-dialog";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { FieldError } from "@/shared/components/ui/field-error";
import { Input } from "@/shared/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import { Textarea } from "@/shared/components/ui/textarea";
import { cn } from "@/shared/lib/utils";
import {
  COD_SETTLEMENT_STATUS_LABELS,
  COD_SETTLEMENT_STATUS_VARIANTS,
  type CodCheckFilter,
  formatCodMoney,
  formatSignedCodMoney,
} from "../cod-settlements.logic";
import { useCodReconciliation } from "../hooks/use-cod-reconciliation";
import { useCodSettlementDetail } from "../hooks/use-cod-settlement-detail";
import type { CodSettlementOrderItem } from "../types/cod-settlement";

const EMPTY_ORDERS: CodSettlementOrderItem[] = [];

export function CodSettlementDetailDialog({
  farmId,
  settlementId,
  onChanged,
  onClose,
}: {
  farmId: string;
  settlementId: string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [ask, confirmDialog] = useConfirm();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const {
    detail,
    loadError,
    actionError,
    setActionError,
    isBusy,
    canReviewThis,
    canCancelThis,
    canManageStore,
    reload,
    confirm,
    reject,
    cancel,
  } = useCodSettlementDetail(farmId, settlementId, onChanged);

  const orders = detail?.orders ?? EMPTY_ORDERS;
  const {
    checkedIds,
    searchQuery,
    setSearchQuery,
    checkFilter,
    setCheckFilter,
    summary,
    filteredOrders,
    allVisibleChecked,
    someVisibleChecked,
    toggleOrder,
    toggleAllVisible,
  } = useCodReconciliation(orders);

  const isPendingApproval = detail?.status === "PENDING_APPROVAL";

  async function handleConfirm() {
    if (!detail) return;
    const hasUnchecked = summary.uncheckedCount > 0;
    const ok = await ask({
      title: hasUnchecked
        ? `Cảnh báo: còn ${summary.uncheckedCount} đơn chưa tick đối chiếu`
        : `Xác nhận nhận tiền ${detail.code}`,
      description: hasUnchecked
        ? `Bạn mới tick đối chiếu ${summary.checkedCount}/${summary.totalCount} đơn (${formatCodMoney(summary.checkedAmount)}). Còn ${summary.uncheckedCount} đơn chưa tick với số tiền ${formatCodMoney(summary.uncheckedAmount)}. Bạn vẫn chắc chắn xác nhận đã nhận đủ ${formatCodMoney(detail.totalAmount)} từ ${detail.shipperName}?`
        : `Bạn đã đối chiếu đủ ${detail.orderCount} đơn (${formatCodMoney(detail.totalAmount)}) từ ${detail.shipperName} và chuyển toàn bộ sang trạng thái đã nhận tiền COD?`,
      confirmLabel: hasUnchecked
        ? "Vẫn xác nhận nhận đủ tiền"
        : "Xác nhận đã nhận tiền",
      variant: hasUnchecked ? "destructive" : "default",
    });
    if (ok) await confirm();
  }

  async function handleReject(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setActionError("Vui lòng nhập lý do từ chối.");
      return;
    }
    if (await reject(trimmed)) {
      setRejecting(false);
      setReason("");
    }
  }

  async function handleCancel() {
    if (!detail) return;
    const ok = await ask({
      title: `Hủy phiếu ${detail.code}`,
      description:
        "Phiếu kết toán sẽ bị hủy và các đơn COD sẽ quay về danh sách chờ kết toán để bạn gửi lại.",
      confirmLabel: "Hủy phiếu",
      variant: "destructive",
    });
    if (ok) await cancel();
  }

  const filterButtons: { key: CodCheckFilter; label: string }[] = [
    { key: "all", label: `Tất cả (${summary.totalCount})` },
    { key: "unchecked", label: `Chưa tick (${summary.uncheckedCount})` },
    { key: "checked", label: `Đã tick (${summary.checkedCount})` },
  ];

  return (
    <>
      {confirmDialog}
      <Sheet
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent
          side="right"
          className="flex h-dvh w-full max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl lg:max-w-5xl"
        >
          {/* Tier 1: Fixed Header */}
          <div className="shrink-0 space-y-4 border-b bg-card px-6 py-4">
            <SheetHeader className="pr-8 text-left">
              <div className="flex flex-wrap items-center gap-2.5">
                <SheetTitle>
                  {detail
                    ? `Phiếu kết toán ${detail.code}`
                    : "Chi tiết phiếu kết toán COD"}
                </SheetTitle>
                {detail && (
                  <Badge
                    variant={COD_SETTLEMENT_STATUS_VARIANTS[detail.status]}
                  >
                    {COD_SETTLEMENT_STATUS_LABELS[detail.status]}
                  </Badge>
                )}
              </div>
              {detail && (
                <SheetDescription className="text-left">
                  Người giao: <span className="font-medium text-foreground">{detail.shipperName}</span>
                  {" · "}Ngày kết toán: <span className="font-medium text-foreground">{detail.settlementDate}</span>
                  {" · "}Kho bán: {detail.warehouseCode} — {detail.warehouseName}
                  {" · "}Gửi lúc {new Date(detail.submittedAt).toLocaleString("vi-VN")}
                  {detail.reviewedAt && (
                    <>
                      {" · "}Xử lý bởi{" "}
                      <span className="font-medium text-foreground">
                        {detail.reviewerName ?? "Quản lý"}
                      </span>{" "}
                      ({new Date(detail.reviewedAt).toLocaleString("vi-VN")})
                    </>
                  )}
                </SheetDescription>
              )}
            </SheetHeader>

            {detail && isPendingApproval && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-xs text-muted-foreground">Tổng tiền phiếu</p>
                  <p className="mt-0.5 text-base font-bold text-foreground">
                    {formatCodMoney(summary.totalAmount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {summary.totalCount} đơn COD
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-xs text-muted-foreground">
                    Đã tick đối chiếu
                  </p>
                  <p className="mt-0.5 text-base font-bold text-primary">
                    {formatCodMoney(summary.checkedAmount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {summary.checkedCount}/{summary.totalCount} đơn
                  </p>
                </div>
                <div
                  className={cn(
                    "rounded-lg border px-3.5 py-2.5",
                    summary.isMatched
                      ? "border-success/30 bg-success/10"
                      : "border-destructive/30 bg-destructive/10",
                  )}
                >
                  <p className="text-xs text-muted-foreground">Chênh lệch</p>
                  <p
                    className={cn(
                      "mt-0.5 flex items-center gap-1.5 text-base font-bold",
                      summary.isMatched ? "text-success" : "text-destructive",
                    )}
                  >
                    {summary.isMatched ? (
                      <>
                        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                        Khớp · {formatCodMoney("0")}
                      </>
                    ) : (
                      formatSignedCodMoney(summary.diffAmount)
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {summary.isMatched
                      ? "Đã đối chiếu đủ tất cả đơn"
                      : `Còn ${summary.uncheckedCount} đơn chưa tick`}
                  </p>
                </div>
              </div>
            )}

            {detail && !isPendingApproval && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-muted/30 px-4 py-2.5 text-sm">
                <span>
                  Số đơn: <strong className="font-semibold">{detail.orderCount} đơn</strong>
                </span>
                <span>
                  Tổng tiền COD:{" "}
                  <strong className="font-bold text-primary">
                    {formatCodMoney(detail.totalAmount)}
                  </strong>
                </span>
              </div>
            )}

            {detail && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Tìm mã đơn, tên khách, SĐT hoặc số tiền (vd: 380000)…"
                    className="pl-9"
                    aria-label="Tìm đơn hàng trong phiếu kết toán"
                  />
                </div>
                {isPendingApproval && (
                  <div
                    role="group"
                    aria-label="Lọc theo trạng thái đối chiếu"
                    className="flex flex-wrap gap-1.5"
                  >
                    {filterButtons.map((item) => (
                      <Button
                        key={item.key}
                        type="button"
                        size="sm"
                        variant={checkFilter === item.key ? "default" : "outline"}
                        onClick={() => setCheckFilter(item.key)}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tier 2: Scrollable Body */}
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-6 py-4 text-sm">
            {loadError && (
              <div className="shrink-0">
                <ErrorAlert message={loadError} onRetry={reload} />
              </div>
            )}
            {!detail && !loadError && (
              <div className="shrink-0">
                <BeeLoader label="Đang tải phiếu kết toán…" />
              </div>
            )}

            {detail?.note && (
              <div className="max-h-24 shrink-0 overflow-y-auto rounded-lg border p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Ghi chú của nhân viên giao hàng
                </p>
                <p className="mt-1 whitespace-pre-line">{detail.note}</p>
              </div>
            )}

            {detail?.rejectionReason && (
              <div className="max-h-24 shrink-0 overflow-y-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-xs font-medium text-destructive">
                  Lý do từ chối
                </p>
                <p className="mt-1 whitespace-pre-line">
                  {detail.rejectionReason}
                </p>
              </div>
            )}

            {detail && (
              <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-card">
                <table className="w-full border-separate border-spacing-0 text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-muted">
                    <tr>
                      {isPendingApproval && (
                        <th className="w-10 border-b border-border bg-muted px-3 py-2.5">
                          <input
                            type="checkbox"
                            className="size-4 cursor-pointer accent-primary"
                            aria-label="Chọn tất cả đơn đang hiển thị"
                            checked={allVisibleChecked}
                            disabled={filteredOrders.length === 0}
                            ref={(el) => {
                              if (el) el.indeterminate = someVisibleChecked;
                            }}
                            onChange={toggleAllVisible}
                          />
                        </th>
                      )}
                      <th className="border-b border-border bg-muted px-3 py-2.5 font-medium">
                        Mã đơn
                      </th>
                      <th className="border-b border-border bg-muted px-3 py-2.5 font-medium">
                        Khách nhận
                      </th>
                      <th className="border-b border-border bg-muted px-3 py-2.5 font-medium">
                        Giao xong lúc
                      </th>
                      <th className="border-b border-border bg-muted px-3 py-2.5 text-right font-medium">
                        Tiền COD
                      </th>
                      <th className="border-b border-border bg-muted px-3 py-2.5 font-medium">
                        Trạng thái nộp
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const isChecked = checkedIds.has(order.id);
                      return (
                        <tr
                          key={order.id}
                          onClick={(event) => {
                            if (!isPendingApproval) return;
                            const target = event.target as HTMLElement;
                            if (target.closest("a, button, input, label")) {
                              return;
                            }
                            toggleOrder(order.id);
                          }}
                          className={cn(
                            "group transition-colors",
                            isPendingApproval && "cursor-pointer hover:bg-muted/30",
                            isPendingApproval && isChecked && "bg-muted/40",
                          )}
                        >
                          {isPendingApproval && (
                            <td className="border-b border-border px-3 py-2.5 group-last:border-b-0">
                              <input
                                type="checkbox"
                                className="size-4 cursor-pointer accent-primary"
                                aria-label={`Đối chiếu đơn ${order.code}`}
                                checked={isChecked}
                                onChange={() => toggleOrder(order.id)}
                              />
                            </td>
                          )}
                          <td className="border-b border-border px-3 py-2.5 font-semibold group-last:border-b-0">
                            {canManageStore ? (
                              <Link
                                href={`/store-orders/${encodeURIComponent(order.id)}`}
                                className="text-primary underline"
                              >
                                {order.code}
                              </Link>
                            ) : (
                              order.code
                            )}
                          </td>
                          <td className="border-b border-border px-3 py-2.5 group-last:border-b-0">
                            <p className="font-medium">{order.recipientName}</p>
                            <p className="text-xs text-muted-foreground">
                              {order.phone}
                            </p>
                          </td>
                          <td className="border-b border-border px-3 py-2.5 text-muted-foreground group-last:border-b-0">
                            {order.completedAt
                              ? new Date(order.completedAt).toLocaleString(
                                  "vi-VN",
                                )
                              : "—"}
                          </td>
                          <td className="border-b border-border px-3 py-2.5 text-right font-semibold group-last:border-b-0">
                            {formatCodMoney(order.amount)}
                          </td>
                          <td className="border-b border-border px-3 py-2.5 group-last:border-b-0">
                            {order.codRemittedAt ? (
                              <Badge variant="success">Đã nhận tiền COD</Badge>
                            ) : detail.status === "PENDING_APPROVAL" ? (
                              <Badge variant="warning">Chờ xác nhận</Badge>
                            ) : (
                              <Badge variant="secondary">Chưa nhận tiền</Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td
                          colSpan={isPendingApproval ? 6 : 5}
                          className="px-4 py-8 text-center text-muted-foreground"
                        >
                          Không tìm thấy đơn hàng nào khớp với tìm kiếm hoặc bộ lọc hiện tại.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Tier 3: Fixed Footer */}
          <div className="shrink-0 space-y-3 border-t bg-card px-6 py-4 text-sm">
            {actionError && <ErrorAlert message={actionError} />}

            {rejecting && (
              <form
                noValidate
                onSubmit={(event) => void handleReject(event)}
                className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5"
              >
                <label className="block space-y-1">
                  <span className="font-medium">
                    Lý do từ chối <span className="text-destructive">*</span>
                  </span>
                  <Textarea
                    value={reason}
                    hasError={Boolean(actionError && !reason.trim())}
                    onChange={(event) => {
                      setReason(event.target.value);
                      if (actionError) setActionError(null);
                    }}
                    required
                    minLength={1}
                    maxLength={1000}
                    placeholder="Ví dụ: Thiếu tiền mặt đơn DH000012, vui lòng kiểm tra lại"
                    disabled={isBusy}
                  />
                  <FieldError
                    message={actionError && !reason.trim() ? actionError : null}
                  />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => {
                      setRejecting(false);
                      setReason("");
                      setActionError(null);
                    }}
                  >
                    Hủy nhập lý do
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    isLoading={isBusy}
                  >
                    Xác nhận từ chối
                  </Button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {canReviewThis && !rejecting && (
                  <>
                    <Button
                      isLoading={isBusy}
                      onClick={() => void handleConfirm()}
                    >
                      Xác nhận đã nhận tiền
                    </Button>
                    <Button
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => {
                        setRejecting(true);
                        setActionError(null);
                      }}
                    >
                      Từ chối
                    </Button>
                  </>
                )}
                {canCancelThis && (
                  <Button
                    variant="destructive"
                    isLoading={isBusy}
                    onClick={() => void handleCancel()}
                  >
                    Hủy phiếu
                  </Button>
                )}
              </div>
              <Button variant="ghost" disabled={isBusy} onClick={onClose}>
                Đóng
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
