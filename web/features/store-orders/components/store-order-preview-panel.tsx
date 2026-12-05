"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import type { OrderDetail, OrderStatus } from "@/features/commerce/orders/types/order";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { OrderStatusBadge, PaymentStatusBadge, paymentMethodLabel } from "@/features/commerce/orders/components/order-presentation";
import { deliveryActionLabels } from "@/features/deliveries";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { getStoreOrder } from "../store-orders.api";
import { Check, Circle, Clock3, CreditCard, MapPin, Package, UserRound, X } from "lucide-react";

const stages: { label: string; status: OrderStatus; dateKey: "createdAt" | "confirmedAt" | "shippedAt" | "completedAt" }[] = [
  { label: "Đã đặt hàng", status: "PENDING", dateKey: "createdAt" },
  { label: "Đang xử lý", status: "CONFIRMED", dateKey: "confirmedAt" },
  { label: "Đang giao", status: "SHIPPING", dateKey: "shippedAt" },
  { label: "Hoàn thành", status: "COMPLETED", dateKey: "completedAt" },
];

const statusStage: Record<OrderStatus, number> = {
  PENDING: 0,
  PREPARING: 1,
  CONFIRMED: 1,
  SHIPPING: 2,
  COMPLETED: 3,
  CANCELLED: 0,
  RETURNING: 3,
  RETURNED: 3,
};

export function StoreOrderPreviewPanel({ farmId, orderId }: { farmId: string; orderId: string | null }) {
  const request = useAuthenticatedRequest();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; detail?: OrderDetail; error?: string } | null>(null);
  const key = `${farmId}:${orderId ?? ""}:${attempt}`;
  const current = result?.key === key ? result : null;

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    void getStoreOrder(request, farmId, orderId)
      .then(({ data }) => { if (!cancelled) setResult({ key, detail: data }); })
      .catch((error: unknown) => { if (!cancelled) setResult({ key, error: orderErrorMessage(error) }); });
    return () => { cancelled = true; };
  }, [request, farmId, orderId, key]);

  if (!orderId) return <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-orange-200 bg-white p-8 text-center text-sm text-stone-500 shadow-sm">Chọn một đơn hàng để xem thông tin chi tiết.</div>;
  if (!current) return <div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-orange-200 bg-white shadow-sm"><BeeLoader label="Đang tải chi tiết đơn hàng…" /></div>;
  if (current.error) return <div className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm"><ErrorAlert message={current.error} onRetry={() => setAttempt((value) => value + 1)} /></div>;
  if (!current.detail) return null;

  const { order, items, deliveryLog } = current.detail;
  const activeStage = statusStage[order.status];
  const isCompleted = order.status === "COMPLETED";
  const isFailed = order.status === "CANCELLED" || order.status === "RETURNING" || order.status === "RETURNED";
  const failedStage = order.status === "CANCELLED"
    ? order.shippedAt ? 2 : order.confirmedAt ? 1 : 0
    : order.status === "RETURNING" || order.status === "RETURNED" ? 2 : -1;
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const latestEvents = [...deliveryLog].reverse().slice(0, 3);
  const failureReason = order.status === "CANCELLED"
    ? order.cancelReason
    : deliveryLog.find((entry) => entry.data?.reason)?.data?.reason;

  return (
    <section className="space-y-3 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm xl:max-h-[790px] xl:overflow-y-auto">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="break-all text-lg font-bold text-[#54240f]">Đơn hàng {order.code}</h2>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-stone-600">Đặt lúc: {formatDate(order.createdAt)}</p>
        </div>
        <PaymentStatusBadge order={order} />
      </header>

      <section aria-label="Tiến trình đơn hàng" className="rounded-xl border border-orange-100 px-2 py-4 sm:px-4">
        <div className="grid grid-cols-4">
          {stages.map((stage, index) => {
            const failed = isFailed && index === failedStage;
            const reached = isCompleted || (!isFailed && index <= activeStage) || (isFailed && index < failedStage);
            const active = !isFailed && !isCompleted && index === activeStage;
            const timestamp = order[stage.dateKey];
            return (
              <div key={stage.label} className="relative flex flex-col items-center text-center">
                {index > 0 && <span className={`absolute right-1/2 top-4 h-0.5 w-full ${failed && failedStage === index ? "bg-red-500" : reached ? "bg-green-500" : "bg-stone-200"}`} aria-hidden="true" />}
                <span className={`relative z-10 flex size-8 items-center justify-center rounded-full border-2 ${failed ? "border-red-600 bg-red-50 text-red-600" : active ? "border-blue-500 bg-blue-50 text-blue-700" : reached ? "border-green-600 bg-green-600 text-white" : "border-stone-300 bg-white text-stone-400"}`}>
                  {failed ? <X className="size-4 stroke-[2.5]" /> : reached && !active ? <Check className="size-4" /> : active ? <Package className="size-4" /> : <Circle className="size-4" />}
                </span>
                <span className={`mt-1.5 text-xs font-semibold sm:text-sm ${failed ? "text-red-700" : active ? "text-blue-700" : reached ? "text-green-800" : "text-stone-500"}`}>{stageLabel(order, index, failedStage)}</span>
                <span className="mt-0.5 text-[11px] text-stone-500">{timestamp ? formatDate(timestamp, true) : "—"}</span>
              </div>
            );
          })}
        </div>
        {isFailed && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{order.status === "CANCELLED" ? "Đơn hàng đã hủy" : "Đơn giao không thành công"}{failureReason ? `: ${failureReason}` : "."}</p>}
      </section>

      <InfoCard title="Tổng quan đơn hàng" icon={<Package className="size-5" />}>
        <div className="grid gap-x-5 sm:grid-cols-2">
          <InfoRow label="Mã đơn hàng" value={order.code} />
          <InfoRow label="Số lượng sản phẩm" value={`${totalQuantity}`} />
          <InfoRow label="Tổng tiền hàng" value={formatOrderMoney(order.subtotal)} />
          <InfoRow label="Phí giao hàng" value={formatOrderMoney(order.shippingFee)} />
          <InfoRow label="Thành tiền" value={formatOrderMoney(order.total)} emphasized className="sm:col-span-2" />
        </div>
      </InfoCard>

      <InfoCard title="Thông tin người nhận & giao hàng" icon={<MapPin className="size-5" />}>
        <div className="grid gap-x-5 sm:grid-cols-2">
          <InfoRow label="Người nhận" value={order.recipientName} icon={<UserRound className="size-3.5" />} />
          <InfoRow label="Số điện thoại" value={order.phone} />
          <InfoRow label="Địa chỉ giao hàng" value={order.address} className="sm:col-span-2" />
          <InfoRow label="Khu vực" value={regionLabel(order.region)} />
        </div>
      </InfoCard>

      <InfoCard title="Thanh toán" icon={<CreditCard className="size-5" />}>
        <InfoRow label="Phương thức" value={paymentMethodLabel(order.paymentMethod)} />
        <InfoRow label="Trạng thái thanh toán" value={<PaymentStatusBadge order={order} />} />
      </InfoCard>

      <InfoCard title="Lịch sử đơn hàng" icon={<Clock3 className="size-5" />}>
        <div className="divide-y divide-orange-100">
          {latestEvents.length ? latestEvents.map((entry, index) => (
            <div key={`${entry.action}:${entry.createdAt}:${index}`} className="grid gap-1 py-2 first:pt-0 sm:grid-cols-[145px_minmax(0,1fr)] sm:gap-3">
              <span className="text-xs text-stone-600">{formatDate(entry.createdAt)}</span>
              <span>
                <span className="block text-sm font-semibold text-[#54240f]">{deliveryActionLabels[entry.action] ?? entry.action}</span>
                <span className="text-xs text-stone-600">{entry.actorName ?? "Hệ thống"}{entry.data?.reason ? ` · ${entry.data.reason}` : ""}</span>
              </span>
            </div>
          )) : (
            <div className="grid gap-1 py-2 sm:grid-cols-[145px_minmax(0,1fr)] sm:gap-3">
              <span className="text-xs text-stone-600">{formatDate(order.createdAt)}</span>
              <span><span className="block text-sm font-semibold text-[#54240f]">Đã đặt hàng</span><span className="text-xs text-stone-600">Khách hàng {order.recipientName} đã đặt đơn.</span></span>
            </div>
          )}
        </div>
      </InfoCard>
    </section>
  );
}

function InfoCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="rounded-xl border border-orange-200 bg-white p-3"><h3 className="mb-1.5 flex items-center gap-2 text-sm font-bold text-[#54240f]">{icon}{title}</h3><div className="divide-y divide-orange-100">{children}</div></section>;
}

function InfoRow({ label, value, icon, emphasized = false, className = "" }: { label: string; value: ReactNode; icon?: ReactNode; emphasized?: boolean; className?: string }) {
  return <div className={`grid min-w-0 grid-cols-[minmax(120px,180px)_minmax(0,1fr)] items-center gap-2 py-1.5 text-xs sm:text-[13px] ${emphasized ? "rounded-md bg-orange-50 px-2 font-bold text-[#54240f]" : ""} ${className}`}><dt className="flex min-w-0 items-center gap-1.5 text-stone-600">{icon}{label}</dt><dd className="min-w-0 break-words font-medium text-stone-900">{value}</dd></div>;
}

function formatDate(value: string, short = false) {
  return new Date(value).toLocaleString("vi-VN", short ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { dateStyle: "short", timeStyle: "short" });
}

function stageLabel(order: OrderDetail["order"], index: number, failedStage: number) {
  const failed = order.status === "CANCELLED" || order.status === "RETURNING" || order.status === "RETURNED";
  if (index === failedStage && order.status === "CANCELLED") return "Đã hủy";
  if (index === 0) return "Đã đặt hàng";
  if (index === 1) {
    if (order.status === "PREPARING") return "Đang xử lý";
    if (order.confirmedAt || ["CONFIRMED", "SHIPPING", "COMPLETED", "RETURNING", "RETURNED"].includes(order.status)) return "Đã xử lý";
    return "Đang xử lý";
  }
  if (index === 2) {
    if (order.status === "CANCELLED" && failedStage === index) return "Đã hủy";
    if (order.status === "RETURNING" || order.status === "RETURNED") return "Không hoàn thành";
    if (order.status === "COMPLETED") return "Đã giao";
    return "Đang giao";
  }
  if (order.status === "COMPLETED") return "Hoàn thành";
  if (failed) return "Không hoàn thành";
  return "Hoàn thành";
}

function regionLabel(region: string | null) {
  return region === "NORTH" ? "Miền Bắc" : region === "CENTRAL" ? "Miền Trung" : region === "SOUTH" ? "Miền Nam" : "—";
}
