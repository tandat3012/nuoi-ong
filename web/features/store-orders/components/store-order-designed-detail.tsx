"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, CalendarDays, Check, Circle, CreditCard, FileText, Home, MapPin, Package, UserRound, X } from "lucide-react";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { STORE_MANAGE_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import type { OrderDetail, OrderStatus } from "@/features/commerce/orders/types/order";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { OrderStatusBadge, PaymentStatusBadge, paymentMethodLabel } from "@/features/commerce/orders/components/order-presentation";
import { getStoreOrder } from "../store-orders.api";
import { deliveryActionLabels } from "@/features/deliveries";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { ErrorAlert } from "@/shared/components/ui/error-alert";

const steps: { label: string; dateKey: "createdAt" | "confirmedAt" | "shippedAt" | "completedAt" }[] = [
  { label: "Đã đặt hàng", dateKey: "createdAt" },
  { label: "Đang xử lý", dateKey: "confirmedAt" },
  { label: "Đang giao", dateKey: "shippedAt" },
  { label: "Hoàn thành", dateKey: "completedAt" },
];

export function StoreOrderDesignedDetailScreen({ id }: { id: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  if (!membership || !hasAnyRole(membership.roles, STORE_MANAGE_ROLES)) {
    return <ErrorAlert message="Bạn không có quyền xem đơn hàng trong trại đang chọn." />;
  }
  return <StoreOrderDesignedDetail key={`${membership.farm.id}:${id}`} farmId={membership.farm.id} id={id} />;
}

function StoreOrderDesignedDetail({ farmId, id }: { farmId: string; id: string }) {
  const request = useAuthenticatedRequest();
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setError(null);
    void getStoreOrder(request, farmId, id)
      .then(({ data }) => { if (!cancelled) setDetail(data); })
      .catch((failure: unknown) => { if (!cancelled) setError(orderErrorMessage(failure)); });
    return () => { cancelled = true; };
  }, [request, farmId, id, attempt]);

  if (error) return <div className="space-y-4"><BackLink /><ErrorAlert message={error} onRetry={() => setAttempt((value) => value + 1)} /></div>;
  if (!detail) return <div className="flex min-h-80 items-center justify-center"><BeeLoader label="Đang tải chi tiết đơn hàng…" /></div>;

  const { order, items, deliveryLog } = detail;
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const stageIndex = orderStage(order.status);
  const failedIndex = failureStage(order.status, order.confirmedAt, order.shippedAt);
  const failed = failedIndex >= 0;
  const completed = order.status === "COMPLETED";
  const recentHistory = [...deliveryLog].reverse().slice(0, 5);

  return (
    <div className="space-y-5">
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-stone-600">
        <Link href="/" aria-label="Trang chủ" className="hover:text-orange-800"><Home className="size-4" /></Link><span>›</span>
        <Link href="/store-orders" className="hover:text-orange-800">Cửa hàng</Link><span>›</span>
        <Link href="/store-orders" className="hover:text-orange-800">Đơn hàng</Link><span>›</span>
        <span className="font-semibold text-[#54240f]">Chi tiết {order.code}</span>
      </nav>

      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <BackLink />
        <h1 className="text-3xl font-bold tracking-tight text-[#54240f] sm:text-4xl">Đơn hàng {order.code}</h1>
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge order={order} />
        <p className="flex basis-full items-center gap-2 text-base text-stone-600"><CalendarDays className="size-4" />Đặt lúc {formatDateTime(order.createdAt)}</p>
      </header>

      <section aria-label="Tiến trình đơn hàng" className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="mb-4 text-xl font-bold text-[#54240f]">Tiến trình đơn hàng</h2>
        <div className="grid grid-cols-4">
          {steps.map((step, index) => {
            const isFailedStep = failed && index === failedIndex;
            const reached = completed || (failed ? index < failedIndex : index <= stageIndex);
            const active = !failed && !completed && index === stageIndex;
            const stamp = order[step.dateKey];
            return (
              <div key={step.label} className="relative flex min-w-0 flex-col items-center text-center">
                {index > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-4 h-0.5 w-full ${isFailedStep ? "bg-rose-500" : reached ? "bg-green-500" : "bg-stone-200"}`} />}
                <span className={`relative z-10 flex size-8 items-center justify-center rounded-full border-2 ${isFailedStep ? "border-rose-600 bg-rose-50 text-rose-600" : reached ? "border-green-600 bg-green-600 text-white" : active ? "border-blue-500 bg-blue-50 text-blue-700" : "border-stone-300 bg-white text-stone-400"}`}>
                  {isFailedStep ? <X className="size-4 stroke-[2.5]" /> : reached ? <Check className="size-4 stroke-[2.5]" /> : active ? <Package className="size-4" /> : <Circle className="size-4" />}
                </span>
                <span className={`mt-2 text-xs font-semibold sm:text-sm ${isFailedStep ? "text-rose-700" : reached ? "text-green-800" : active ? "text-blue-700" : "text-stone-500"}`}>{stepLabel(order.status, index, failedIndex)}</span>
                <span className="mt-1 text-[11px] text-stone-500">{stamp ? formatDateTime(stamp, true) : "—"}</span>
              </div>
            );
          })}
        </div>
        {failed && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{order.status === "CANCELLED" ? "Đơn hàng đã hủy" : "Đơn giao không thành công"}{order.cancelReason ? `: ${order.cancelReason}` : ""}</p>}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={<FileText className="size-5" />} title="Tổng quan đơn hàng" />
          <InfoRow label="Mã đơn hàng" value={order.code} /><InfoRow label="Số lượng sản phẩm" value={`${totalUnits}`} /><InfoRow label="Tiền sản phẩm" value={formatOrderMoney(order.subtotal)} /><InfoRow label="Phí giao hàng" value={formatOrderMoney(order.shippingFee)} /><InfoRow label="Thành tiền" value={formatOrderMoney(order.total)} emphasis />
        </section>

        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={<MapPin className="size-5" />} title="Người nhận & giao hàng" />
          <InfoRow label="Người nhận" value={order.recipientName} /><InfoRow label="Số điện thoại" value={order.phone} /><InfoRow label="Địa chỉ giao hàng" value={order.address} /><InfoRow label="Khu vực" value={regionLabel(order.region)} /><InfoRow label="Người giao" value={detail.shipper?.fullName ?? "Chưa phân công"} />
        </section>

        <section className="overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-sm">
          <div className="px-4 pt-4"><SectionHeading icon={<Package className="size-5" />} title={`Sản phẩm (${items.length})`} /></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="bg-orange-50 text-[#54240f]"><tr>{["Sản phẩm", "Đơn giá", "Số lượng", "Thành tiền"].map((label) => <th key={label} className="px-3 py-2.5 font-semibold">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-orange-100">{items.map((item) => <tr key={item.id} className="align-middle"><td className="px-3 py-2.5"><span className="font-semibold text-[#54240f]">{item.productName}</span><span className="mt-0.5 block text-sm text-stone-600">{item.variantName}</span></td><td className="whitespace-nowrap px-3 py-2.5">{formatOrderMoney(item.unitPrice)}</td><td className="px-3 py-2.5">{item.quantity} <span className="text-stone-500">({item.stockQuantity})</span></td><td className="whitespace-nowrap px-3 py-2.5 font-bold text-[#54240f]">{formatOrderMoney(item.lineTotal)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={<CreditCard className="size-5" />} title="Thanh toán" />
          <InfoRow label="Phương thức" value={paymentMethodLabel(order.paymentMethod)} /><InfoRow label="Trạng thái thanh toán" value={<PaymentStatusBadge order={order} />} />{order.paidAt && <InfoRow label="Đã thanh toán lúc" value={formatDateTime(order.paidAt)} />}{order.refundAmount && <InfoRow label="Tiền đã hoàn" value={formatOrderMoney(order.refundAmount)} emphasis />}
        </section>

        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={<UserRound className="size-5" />} title="Thông tin khách hàng" />
          <InfoRow label="Tên khách hàng" value={detail.customer.fullName ?? order.recipientName} /><InfoRow label="Email" value={detail.customer.email || "—"} />
        </section>

        <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading icon={<ClockIcon />} title="Lịch sử đơn hàng" />
          {recentHistory.length ? <ol className="divide-y divide-orange-100">{recentHistory.map((event, index) => <li key={`${event.action}:${event.createdAt}:${index}`} className="grid gap-1.5 py-2.5 first:pt-1 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-3"><time className="text-sm text-stone-600">{formatDateTime(event.createdAt)}</time><span><strong className="block text-sm text-[#54240f]">{deliveryActionLabels[event.action] ?? event.action}</strong><span className="text-sm text-stone-600">{event.actorName ?? "Hệ thống"}{event.data?.reason ? ` · ${event.data.reason}` : ""}</span></span></li>)}</ol> : <p className="text-sm text-stone-500">Đơn hàng chưa có lịch sử xử lý.</p>}
        </section>
      </div>
    </div>
  );
}

function BackLink() {
  return <Link href="/store-orders" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-orange-200 bg-white px-4 text-sm font-semibold text-orange-800 hover:bg-orange-50"><ArrowLeft className="size-4" />Quay lại danh sách</Link>;
}

function SectionHeading({ icon, title }: { icon: ReactNode; title: string }) {
  return <h2 className="mb-2 flex items-center gap-2 border-b border-orange-200 pb-2.5 text-lg font-bold text-[#54240f]"><span className="text-orange-700">{icon}</span>{title}</h2>;
}

function InfoRow({ label, value, emphasis = false }: { label: string; value: ReactNode; emphasis?: boolean }) {
  return <div className={`grid grid-cols-[minmax(125px,.85fr)_minmax(0,1.15fr)] items-center gap-3 border-b border-orange-100 px-1 py-2.5 text-sm last:border-0 ${emphasis ? "rounded-lg bg-orange-50 px-3 font-bold text-[#54240f]" : ""}`}><dt className="text-stone-600">{label}</dt><dd className="min-w-0 break-words text-stone-900">{value}</dd></div>;
}

function orderStage(status: OrderStatus) {
  if (["COMPLETED", "RETURNING", "RETURNED"].includes(status)) return 3;
  if (status === "SHIPPING") return 2;
  if (["PREPARING", "CONFIRMED"].includes(status)) return 1;
  return 0;
}

function failureStage(status: OrderStatus, confirmedAt: string | null, shippedAt: string | null) {
  if (status === "CANCELLED") return shippedAt ? 2 : confirmedAt ? 1 : 0;
  if (status === "RETURNING" || status === "RETURNED") return 2;
  return -1;
}

function stepLabel(status: OrderStatus, index: number, failedIndex: number) {
  if (index === failedIndex) return status === "CANCELLED" ? "Đã hủy" : "Không hoàn thành";
  if (index === 1 && ["CONFIRMED", "SHIPPING", "COMPLETED", "RETURNING", "RETURNED"].includes(status)) return "Đã xử lý";
  if (index === 2 && ["COMPLETED", "RETURNING", "RETURNED"].includes(status)) return status === "COMPLETED" ? "Đã giao" : "Không hoàn thành";
  if (index === 3 && failedIndex >= 0) return "Không hoàn thành";
  return steps[index].label;
}

function regionLabel(region: string | null) {
  return region === "NORTH" ? "Miền Bắc" : region === "CENTRAL" ? "Miền Trung" : region === "SOUTH" ? "Miền Nam" : "—";
}

function formatDateTime(value: string, short = false) {
  return new Date(value).toLocaleString("vi-VN", short ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function ClockIcon() {
  return <CalendarDays className="size-5" />;
}
