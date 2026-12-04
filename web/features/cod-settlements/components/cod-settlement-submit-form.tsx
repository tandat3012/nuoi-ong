"use client";

import { Banknote, CheckCircle2 } from "lucide-react";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { useConfirm } from "@/shared/components/ui/confirm-dialog";
import { DateInput } from "@/shared/components/ui/date-input";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Textarea } from "@/shared/components/ui/textarea";
import { formatCodMoney } from "../cod-settlements.logic";
import { useEligibleCodOrders } from "../hooks/use-eligible-cod-orders";
import type { EligibleCodOrder } from "../types/cod-settlement";

export function CodSettlementSubmitForm({
  farmId,
  revision,
  onSubmitted,
}: {
  farmId: string;
  revision: number;
  onSubmitted: (settlementId: string) => void;
}) {
  const [ask, confirmDialog] = useConfirm();
  const {
    isLoading,
    loadError,
    data,
    todayOrders,
    earlierOrders,
    selectedIds,
    selectedSummary,
    allChecked,
    settlementDate,
    setSettlementDate,
    note,
    setNote,
    isSubmitting,
    submitError,
    setSubmitError,
    toggleOne,
    toggleAll,
    submit,
  } = useEligibleCodOrders(farmId, revision);

  if (isLoading) return <BeeLoader label="Đang tải đơn COD chưa kết toán…" />;
  if (loadError) return <ErrorAlert message={loadError} />;
  if (!data || data.orders.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="Không có đơn COD chờ kết toán"
        description="Mọi đơn COD bạn đã giao xong đều đã được nộp tiền hoặc đang nằm trong phiếu chờ xác nhận."
      />
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedSummary.count) {
      setSubmitError("Vui lòng chọn ít nhất một đơn COD để gửi kết toán.");
      return;
    }
    const ok = await ask({
      title: "Gửi phiếu kết toán COD",
      description: `Bạn gửi ${selectedSummary.count} đơn COD với tổng số tiền ${formatCodMoney(selectedSummary.totalAmount)} cho quản lý kiểm tra và xác nhận?`,
      confirmLabel: "Gửi kết toán",
    });
    if (!ok) return;
    const created = await submit();
    if (created) onSubmitted(created.id);
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
      {confirmDialog}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Đơn COD chưa kết toán</p>
          <p className="mt-1 text-2xl font-bold">{data.orderCount} đơn</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Tổng tiền COD đang giữ</p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {formatCodMoney(data.totalAmount)}
          </p>
        </div>
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
          <p className="text-xs text-muted-foreground">Đang chọn để nộp</p>
          <p className="mt-1 text-2xl font-bold text-primary">
            {selectedSummary.count} đơn · {formatCodMoney(selectedSummary.totalAmount)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={allChecked}
            onChange={toggleAll}
          />
          Chọn tất cả ({data.orders.length} đơn)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Ngày kết toán:</span>
          <DateInput value={settlementDate} onValueChange={setSettlementDate} />
        </label>
      </div>

      {todayOrders.length > 0 && (
        <EligibleOrderGroup
          title={`Giao hôm nay (${todayOrders.length} đơn)`}
          orders={todayOrders}
          selectedIds={selectedIds}
          onToggle={toggleOne}
        />
      )}

      {earlierOrders.length > 0 && (
        <EligibleOrderGroup
          title={`Ngày trước còn tồn (${earlierOrders.length} đơn)`}
          orders={earlierOrders}
          selectedIds={selectedIds}
          onToggle={toggleOne}
        />
      )}

      <div className="space-y-4 rounded-xl border bg-card p-5">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Ghi chú nộp tiền (không bắt buộc)</span>
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            placeholder="Ví dụ: Nộp tiền mặt ca chiều tại quầy kho"
            disabled={isSubmitting}
          />
        </label>
        {submitError && <ErrorAlert message={submitError} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Sau khi gửi, các đơn đã chọn sẽ tạm khóa chờ quản lý xác nhận đã nhận tiền.
          </p>
          <Button
            type="submit"
            disabled={isSubmitting || selectedSummary.count === 0}
            isLoading={isSubmitting}
          >
            <Banknote className="size-4" aria-hidden="true" />
            Gửi kết toán ({selectedSummary.count} đơn ·{" "}
            {formatCodMoney(selectedSummary.totalAmount)})
          </Button>
        </div>
      </div>
    </form>
  );
}

function EligibleOrderGroup({
  title,
  orders,
  selectedIds,
  onToggle,
}: {
  title: string;
  orders: EligibleCodOrder[];
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <h2 className="border-b bg-muted/40 px-4 py-3 text-sm font-semibold">
        {title}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b bg-muted/20">
            <tr>
              <th className="w-10 px-4 py-2.5" aria-label="Chọn" />
              <th className="px-4 py-2.5 font-medium">Mã đơn</th>
              <th className="px-4 py-2.5 font-medium">Khách nhận</th>
              <th className="px-4 py-2.5 font-medium">Kho bán</th>
              <th className="px-4 py-2.5 font-medium">Giao xong lúc</th>
              <th className="px-4 py-2.5 text-right font-medium">Tiền COD</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {orders.map((order) => {
              const checked = selectedIds.has(order.id);
              return (
                <tr
                  key={order.id}
                  className={checked ? "bg-primary/[0.03]" : undefined}
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      aria-label={`Chọn đơn ${order.code}`}
                      checked={checked}
                      onChange={() => onToggle(order.id)}
                    />
                  </td>
                  <td className="px-4 py-3 font-semibold">{order.code}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{order.recipientName}</p>
                    <p className="text-xs text-muted-foreground">{order.phone}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {order.warehouseName}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {order.completedAt
                      ? new Date(order.completedAt).toLocaleString("vi-VN")
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatCodMoney(order.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

