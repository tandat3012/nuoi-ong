"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Banknote, Check, CheckCircle2, Circle, Clock3, CreditCard, FileText, Link2, Map, MapPin, Package, Phone, RotateCcw, Truck, UserRound } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { formatOrderMoney, storeRegionLabels } from "@/features/commerce/orders/order.logic";
import { PAYMENT_STATUS_LABELS } from "@/features/commerce/orders/types/order";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { cn } from "@/shared/lib/utils";
import { getDeliveries, runDeliveryAction } from "../deliveries.api";
import { canMarkDelivered, cashToCollect, deliveryErrorMessage } from "../deliveries.logic";
import type { DeliveryOrder, DeliveryScope } from "../types";
import { ReturnDeliveryDialog } from "./return-delivery-dialog";
import { useConfirm } from "@/shared/components/ui/confirm-dialog";

export function DeliveryDetailScreen({ id, scope }: { id: string; scope: DeliveryScope }) {
  const { selectedFarmId, canDeliver, membership } = useFarmMembership();
  const canAct = !!membership?.roles.includes("DELIVERY_STAFF") && !membership.roles.some((role) => ["ADMIN", "FARM_OWNER", "STORE_MANAGER"].includes(role));
  if (!selectedFarmId || !canDeliver) return <ErrorAlert message="Bạn không có quyền xem đơn giao trong trại đang chọn." />;
  return <DeliveryDetail key={`${selectedFarmId}:${id}:${scope}`} farmId={selectedFarmId} id={id} scope={scope} canAct={canAct} />;
}

function DeliveryDetail({ farmId, id, scope, canAct }: { farmId: string; id: string; scope: DeliveryScope; canAct: boolean }) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const [ask, confirmDialog] = useConfirm();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [result, setResult] = useState<{ key: string; order?: DeliveryOrder; error?: string } | null>(null);
  const key = `${farmId}:${id}:${scope}:${attempt}`;
  const current = result?.key === key ? result : null;

  useEffect(() => {
    let cancelled = false;
    getDeliveries(request, farmId, scope)
      .then(({ data }) => {
        if (!cancelled) {
          const order = data.find((delivery) => delivery.id === id);
          setResult(order ? { key, order } : { key, error: "Không tìm thấy đơn giao trong danh sách hiện tại." });
        }
      })
      .catch((error: unknown) => { if (!cancelled) setResult({ key, error: deliveryErrorMessage(error) }); });
    return () => { cancelled = true; };
  }, [request, farmId, id, scope, key]);

  async function act(action: "ship" | "complete") {
    if (!current?.order || busy || !canAct) return;
    const order = current.order;
    const cash = cashToCollect(order);
    const confirmed = await ask({
      title: action === "ship" ? "Nhận giao đơn" : "Báo đã giao xong",
      description: action === "ship"
        ? `Nhận giao đơn ${order.code}? Bạn sẽ được ghi nhận là người giao.`
        : `Đơn ${order.code} đã giao cho khách?${cash ? ` Bạn xác nhận đã thu ${formatOrderMoney(cash)} tiền mặt.` : ""}`,
    });
    if (!confirmed) return;
    setBusy(true);
    setActionError(null);
    try {
      await runDeliveryAction(request, farmId, order.id, action);
      if (action === "ship") router.replace(`/deliveries/${encodeURIComponent(order.id)}?scope=mine`);
      else router.replace(`/deliveries?scope=mine`);
    } catch (error) {
      setActionError(deliveryErrorMessage(error));
      setAttempt((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  if (!current) return <div className="flex min-h-80 items-center justify-center"><BeeLoader label="Đang tải chi tiết đơn giao…" /></div>;
  if (current.error || !current.order) return <div className="space-y-4"><BackLink scope={scope} /><ErrorAlert message={current.error ?? "Không tìm thấy đơn giao."} onRetry={() => setAttempt((value) => value + 1)} /></div>;

  const order = current.order;
  const cash = cashToCollect(order);
  const completed = order.status === "COMPLETED";
  const returnedStatus = order.status === "RETURNING" || order.status === "RETURNED";
  const isShipping = order.status === "SHIPPING";
  const currentStep = completed || returnedStatus ? 2 : isShipping ? 1 : 0;
  const paymentMethod = order.paymentMethod === "COD" ? "Thanh toán khi nhận hàng (COD)" : "Chuyển khoản ngân hàng";

  return (
    <div className="space-y-4">
      {confirmDialog}
      {returning && <ReturnDeliveryDialog farmId={farmId} order={order} onReturned={() => router.replace("/deliveries?scope=available")} onClose={() => setReturning(false)} />}
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-stone-600"><Link href="/" className="hover:text-orange-800" aria-label="Trang chủ">⌂</Link><span>›</span><Link href="/store-orders" className="hover:text-orange-800">Cửa hàng</Link><span>›</span><Link href={`/deliveries?scope=${scope}`} className="hover:text-orange-800">Đơn giao</Link><span>›</span><span className="font-semibold text-[#54240f]">Chi tiết đơn giao</span></nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2"><BackLink scope={scope} /><span className="hidden text-stone-300 sm:inline">|</span><Truck className="hidden size-7 text-[#54240f] sm:block" /><h1 className="text-2xl font-bold tracking-tight text-[#54240f] sm:text-3xl">Đơn giao {order.code}</h1><DeliveryStatusBadge order={order} scope={scope} /></div>
        {canAct && scope === "available" && <Button isLoading={busy} onClick={() => void act("ship")} className="h-12 bg-orange-600 px-7 text-base font-bold text-white hover:bg-orange-700"><Truck className="size-5" />Nhận giao</Button>}
      </div>
      <p className="-mt-2 text-sm text-stone-600">{order.confirmedAt ? "Xác nhận lúc:" : "Nhận giao lúc:"} {formatDate(order.confirmedAt ?? order.shippedAt)}</p>
      {actionError && <ErrorAlert message={actionError} />}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,.9fr)]">
        <div className="space-y-4">
          <InfoCard title="Trạng thái giao hàng" icon={<Truck className="size-5" />}>
            <div className="grid grid-cols-3 py-3">
              {[{ label: "Đã xác nhận", date: order.confirmedAt }, { label: "Đang giao", date: order.shippedAt }, { label: "Đã giao / Trả đơn", date: null }].map((step, index) => {
                const reached = index <= currentStep;
                const active = index === currentStep && !completed && !returnedStatus;
                return <div key={step.label} className="relative flex flex-col items-center text-center">
                  {index > 0 && <span className={cn("absolute right-1/2 top-4 h-0.5 w-full", reached ? "bg-green-500" : "bg-stone-200")} />}
                  <span className={cn("relative z-10 flex size-8 items-center justify-center rounded-full border-2", active ? "border-blue-500 bg-blue-50 text-blue-700" : reached ? "border-green-600 bg-green-600 text-white" : "border-stone-300 bg-white text-stone-400")}>{active ? <Truck className="size-4" /> : reached ? <Check className="size-4" /> : index === 1 ? <Truck className="size-4" /> : <Circle className="size-4" />}</span>
                  <span className={cn("mt-1.5 text-xs font-semibold sm:text-sm", active ? "text-blue-700" : reached ? "text-green-800" : "text-stone-500")}>{step.label}</span>
                  <span className="mt-0.5 text-[11px] text-stone-500">{step.date ? formatDate(step.date, true) : "—"}</span>
                </div>;
              })}
            </div>
          </InfoCard>

          <InfoCard title="Thông tin giao hàng" icon={<MapPin className="size-5" />}>
            <div className="divide-y divide-orange-100">
              <InfoRow label="Người nhận" icon={<UserRound className="size-4" />} value={order.recipientName} />
              <InfoRow label="Số điện thoại" icon={<Phone className="size-4" />} value={<a href={`tel:${order.phone.replace(/[^\d+]/g, "")}`} className="underline decoration-orange-300 underline-offset-2">{order.phone}</a>} />
              <InfoRow label="Địa chỉ giao hàng" icon={<MapPin className="size-4" />} value={order.address} />
              <InfoRow label="Khu vực giao hàng" icon={<Map className="size-4" />} value={order.region ? <Badge variant="secondary" className="bg-orange-100 text-orange-900">{storeRegionLabels[order.region]}</Badge> : "Chưa rõ miền"} />
              <InfoRow label="Ghi chú giao hàng" icon={<FileText className="size-4" />} value={order.note || "—"} />
            </div>
          </InfoCard>

          <InfoCard title={`Sản phẩm (${order.items.length})`} icon={<Package className="size-5" />}>
            <div className="overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm"><thead className="bg-orange-50 text-[#54240f]"><tr>{["Sản phẩm", "Quy cách", "Số lượng"].map((label) => <th key={label} className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-orange-100">{order.items.map((item, index) => <tr key={`${item.productName}:${index}`}><td className="px-3 py-2 font-semibold text-[#54240f]">{item.productName}</td><td className="px-3 py-2 text-stone-600">{item.variantName}</td><td className="px-3 py-2 font-semibold tabular-nums">{item.quantity}</td></tr>)}</tbody></table></div>
          </InfoCard>
        </div>

        <div className="space-y-4">
          <InfoCard title="Thanh toán đơn hàng" icon={<CreditCard className="size-5" />}>
            <div className="divide-y divide-orange-100">
              <InfoRow label={`Tổng đơn hàng (${order.items.length} sản phẩm)`} value={formatOrderMoney(order.total)} />
              <InfoRow label="Phương thức" value={paymentMethod} />
              <InfoRow label="Trạng thái thanh toán" value={<Badge variant={order.paymentStatus === "PAID" ? "success" : "warning"}>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>} />
              <InfoRow label={cash ? "Khách cần thanh toán (COD)" : "Khách cần thanh toán"} value={formatOrderMoney(order.paymentStatus === "PAID" ? "0" : order.total)} emphasized />
            </div>
            <div className={cn("mt-3 flex gap-3 rounded-lg p-3", cash ? "bg-amber-50 text-amber-950" : "bg-green-50 text-green-900")}><Banknote className="mt-0.5 size-5 shrink-0 text-orange-700" /><p className="text-sm"><strong className="block">{cash ? "Thu tiền khi giao hàng (COD)" : "Tình trạng thanh toán"}</strong><span>{cash ? <>Vui lòng thu đúng <strong>{formatOrderMoney(cash)}</strong> từ khách hàng khi giao hàng.</> : order.paymentStatus === "PAID" ? "Đơn hàng đã thanh toán, không cần thu tiền." : "Chuyển khoản chưa được ghi nhận thanh toán."}</span></p></div>
          </InfoCard>

          <InfoCard title="Lịch sử giao hàng" icon={<Clock3 className="size-5" />}>
            <div className="space-y-3">
              <HistoryRow date={order.confirmedAt} title="Đã xác nhận đơn giao" detail={`Đơn ${order.code} sẵn sàng để giao.`} color="green" />
              {order.shippedAt && <HistoryRow date={order.shippedAt} title="Đã nhận giao" detail="Đơn được ghi nhận cho nhân viên giao hàng." color="blue" />}
              {completed && <HistoryRow date={null} title="Đã giao xong" detail="Đơn đã được giao hoàn tất." color="green" />}
              {returnedStatus && <HistoryRow date={null} title="Đã trả đơn" detail="Đơn đã được ghi nhận trả lại." color="red" />}
            </div>
          </InfoCard>

          <InfoCard title="Liên kết liên quan" icon={<Link2 className="size-5" />}>
            <Link href={`/store-orders/${encodeURIComponent(order.id)}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm hover:bg-orange-50"><span className="flex items-center gap-2"><FileText className="size-4 text-orange-800" />Chi tiết đơn hàng</span><span className="font-semibold text-orange-800 underline underline-offset-2">{order.code}</span></Link>
          </InfoCard>

          {canAct && scope === "mine" && <div className="flex flex-wrap gap-2 rounded-xl border border-orange-200 bg-white p-3 shadow-sm"><Button isLoading={busy} disabled={busy || !canMarkDelivered(order)} onClick={() => void act("complete")} className="flex-1 bg-orange-600 text-white hover:bg-orange-700"><CheckCircle2 className="size-4" />Đã giao xong</Button><Button variant="outline" disabled={busy} onClick={() => setReturning(true)} className="border-orange-200 text-[#54240f]"><RotateCcw className="size-4" />Trả đơn</Button></div>}
        </div>
      </div>
    </div>
  );
}

function BackLink({ scope }: { scope: DeliveryScope }) {
  return <Link href={`/deliveries?scope=${scope}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-orange-200 bg-white px-3 text-sm font-semibold text-[#54240f] hover:bg-orange-50"><ArrowLeft className="size-4" />Quay lại danh sách</Link>;
}

function InfoCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="rounded-xl border border-orange-200 bg-white p-4 shadow-sm"><h2 className="mb-2 flex items-center gap-2 text-base font-bold text-[#54240f]">{icon}{title}</h2>{children}</section>;
}

function InfoRow({ label, value, icon, emphasized = false }: { label: string; value: ReactNode; icon?: ReactNode; emphasized?: boolean }) {
  return <div className={cn("grid grid-cols-[minmax(145px,.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2 text-sm", emphasized && "rounded-lg bg-orange-50 px-3 font-bold text-[#54240f]")}><dt className="flex min-w-0 items-center gap-2 text-stone-600">{icon}{label}</dt><dd className="min-w-0 break-words font-medium text-stone-900">{value}</dd></div>;
}

function DeliveryStatusBadge({ order, scope }: { order: DeliveryOrder; scope: DeliveryScope }) {
  const variant = order.status === "COMPLETED" ? "success" : order.status === "RETURNED" || order.status === "RETURNING" ? "destructive" : scope === "available" ? "warning" : "info";
  const label = order.status === "COMPLETED" ? "Đã giao" : order.status === "RETURNED" || order.status === "RETURNING" ? "Đã trả" : scope === "available" ? "Chờ nhận" : "Đang giao";
  return <Badge variant={variant} className="inline-flex items-center gap-1 whitespace-nowrap font-semibold"><span className="size-1.5 rounded-full bg-current" />{label}</Badge>;
}

function HistoryRow({ date, title, detail, color }: { date: string | null; title: string; detail: string; color: "green" | "blue" | "red" }) {
  return <div className="grid gap-2 sm:grid-cols-[145px_minmax(0,1fr)] sm:gap-3"><span className="text-xs text-stone-600">{formatDate(date)}</span><span className="relative pl-4"><span className={cn("absolute left-0 top-1.5 size-2 rounded-full", color === "green" ? "bg-green-600" : color === "blue" ? "bg-blue-500" : "bg-red-500")} /><strong className="block text-sm text-[#54240f]">{title}</strong><span className="text-xs text-stone-600">{detail}</span></span></div>;
}

function formatDate(value: string | null, short = false) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", short ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { dateStyle: "short", timeStyle: "short" });
}
