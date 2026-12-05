"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Banknote, CalendarDays, ChevronRight, MapPin, Phone, Search, Truck, UserRound } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { formatOrderMoney, storeRegionLabels } from "@/features/commerce/orders/order.logic";
import { PAYMENT_STATUS_LABELS, type PaymentStatus, type StoreRegion } from "@/features/commerce/orders/types/order";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { PageHeader } from "@/shared/components/ui/page-header";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Pagination } from "@/shared/components/ui/pagination";
import { Select } from "@/shared/components/ui/select";
import { cn } from "@/shared/lib/utils";
import { getDeliveries } from "../deliveries.api";
import { deliveryErrorMessage } from "../deliveries.logic";
import type { DeliveryOrder, DeliveryScope } from "../types";

const tabs: { scope: DeliveryScope; label: string }[] = [
  { scope: "available", label: "Đơn giao (chờ nhận)" },
  { scope: "mine", label: "Đang giao" },
];
const pageSize = 8;

export function DeliveriesScreen({ initialScope = "available" }: { initialScope?: DeliveryScope }) {
  const { selectedFarmId, canDeliver, membership } = useFarmMembership();
  const canAct = !!membership?.roles.includes("DELIVERY_STAFF") && !membership.roles.some((role) => ["ADMIN", "FARM_OWNER", "STORE_MANAGER"].includes(role));
  if (!selectedFarmId || !canDeliver)
    return <ErrorAlert message="Bạn không có quyền giao hàng trong trại đang chọn." />;
  return <DeliveriesList key={selectedFarmId} farmId={selectedFarmId} canAct={canAct} initialScope={initialScope} />;
}

function DeliveriesList({ farmId, canAct, initialScope }: { farmId: string; canAct: boolean; initialScope: DeliveryScope }) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const [scope, setScope] = useState<DeliveryScope>(initialScope);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<StoreRegion | "">("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; orders?: DeliveryOrder[]; error?: string }>();
  const key = `${scope}:${reload}`;

  useEffect(() => {
    let cancelled = false;
    getDeliveries(request, farmId, scope)
      .then(({ data }) => !cancelled && setResult({ key, orders: data }))
      .catch((error: unknown) => !cancelled && setResult({ key, error: deliveryErrorMessage(error) }));
    return () => { cancelled = true; };
  }, [request, farmId, scope, key]);

  const current = result?.key === key ? result : undefined;
  const filteredOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    return (current?.orders ?? []).filter((order) => {
      const matchesQuery = !normalizedQuery || [order.code, order.recipientName, order.phone].some((value) => value.toLocaleLowerCase("vi").includes(normalizedQuery));
      return matchesQuery && (!region || order.region === region) && (!paymentStatus || order.paymentStatus === paymentStatus);
    });
  }, [current?.orders, query, region, paymentStatus]);
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const pageOrders = filteredOrders.slice((page - 1) * pageSize, page * pageSize);
  const refresh = () => setReload((value) => value + 1);

  useEffect(() => { setScope(initialScope); }, [initialScope]);
  useEffect(() => { setPage(1); }, [query, region, paymentStatus, scope]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Giao hàng"
        description="Quản lý các đơn giao hàng, theo dõi trạng thái vận chuyển và tình trạng thanh toán COD."
        actions={canAct ? <Link href="/cod-settlements" className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-orange-200 bg-white px-4 py-2 text-sm font-medium text-[#54240f] hover:bg-orange-50"><Banknote className="size-4 text-orange-700" aria-hidden="true" />Kết toán COD</Link> : undefined}
      />

      <div role="tablist" aria-label="Phân loại đơn giao" className="flex flex-wrap gap-2 border-b border-orange-200">
        {tabs.map((tab) => <Button key={tab.scope} role="tab" aria-selected={scope === tab.scope} variant={scope === tab.scope ? "default" : "outline"} onClick={() => setScope(tab.scope)} className={cn("h-11 rounded-t-xl rounded-b-none border-orange-200 px-5", scope === tab.scope ? "bg-orange-600 text-white hover:bg-orange-700" : "bg-white text-[#54240f]")}><Truck className="size-4" />{tab.label}{scope === tab.scope && current?.orders && <Badge variant="secondary" className="bg-white/20 text-inherit">{current.orders.length}</Badge>}</Button>)}
      </div>

      <div className="grid gap-3 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm lg:grid-cols-[minmax(260px,1.6fr)_minmax(190px,.9fr)_minmax(200px,1fr)]">
        <label className="space-y-1.5 text-sm font-medium text-[#54240f]">Tìm đơn giao<span className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" /><Input type="search" className="pl-9" value={query} placeholder="Tìm đơn giao (mã đơn, tên người nhận, SĐT...)" onChange={(event) => setQuery(event.target.value)} /></span></label>
        <label className="space-y-1.5 text-sm font-medium text-[#54240f]">Khu vực giao<Select value={region} onChange={(event) => setRegion(event.target.value as StoreRegion | "")}><option value="">Tất cả khu vực</option>{Object.entries(storeRegionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
        <label className="space-y-1.5 text-sm font-medium text-[#54240f]">Trạng thái thanh toán<Select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value as PaymentStatus | "")}><option value="">Tất cả trạng thái</option>{Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
      </div>

      {!current && <BeeLoader label="Đang tải đơn giao…" />}
      {current?.error && <ErrorAlert message={current.error} onRetry={refresh} />}
      {current?.orders?.length === 0 && <EmptyState icon={Truck} title={scope === "available" ? "Chưa có đơn chờ giao" : "Bạn chưa nhận đơn nào"} description={scope === "available" ? "Đơn xuất hiện ở đây khi đã xác nhận và phiếu xuất đã được duyệt." : "Nhận đơn ở tab Đơn giao để bắt đầu giao."} />}
      {current?.orders && current.orders.length > 0 && !filteredOrders.length && <EmptyState icon={Search} title="Không tìm thấy đơn giao" description="Thử đổi từ khóa hoặc bộ lọc để xem thêm đơn." />}

      {current?.orders && filteredOrders.length > 0 && <section className="overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-sm">
            <caption className="sr-only">Danh sách đơn giao</caption>
            <thead className="bg-orange-50 text-[#54240f]"><tr>{["Đơn giao", "Người nhận", "Địa chỉ giao", "Khu vực", scope === "available" ? "Ngày xác nhận" : "Ngày nhận giao", "COD / Thanh toán", "Trạng thái giao", "Thao tác"].map((label) => <th key={label} scope="col" className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-orange-100">
              {pageOrders.map((order, index) => {
                const detailHref = `/deliveries/${encodeURIComponent(order.id)}?scope=${scope}`;
                return <tr key={order.id} tabIndex={0} aria-label={`Mở chi tiết đơn ${order.code}`} onClick={(event) => { if (event.target instanceof Element && event.target.closest("a, button")) return; router.push(detailHref); }} onKeyDown={(event) => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); router.push(detailHref); } }} className={cn("cursor-pointer transition-colors hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500", index % 2 === 1 ? "bg-orange-50/50" : "bg-white")}>
                <td className="px-3 py-3 font-bold text-[#54240f]">{order.code}</td>
                <td className="px-3 py-3"><div className="flex items-start gap-2"><UserRound className="mt-0.5 size-4 shrink-0 text-stone-500" /><span><span className="block font-medium">{order.recipientName}</span><a className="mt-0.5 flex items-center gap-1 text-xs text-stone-600 hover:text-orange-800" href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}><Phone className="size-3.5" />{order.phone}</a></span></div></td>
                <td className="max-w-56 px-3 py-3 text-xs leading-5 text-stone-700">{order.address}</td>
                <td className="px-3 py-3 text-xs">{order.region ? storeRegionLabels[order.region] : "—"}</td>
                <td className="px-3 py-3 text-xs">{formatDate(order.confirmedAt ?? order.shippedAt)}</td>
                <td className="px-3 py-3"><strong className="block whitespace-nowrap text-[#54240f]">{formatOrderMoney(order.total)}</strong><Badge variant={order.paymentStatus === "PAID" ? "success" : "warning"} className="mt-1">{order.paymentStatus === "PAID" ? "Đã thanh toán" : order.paymentMethod === "COD" ? "Chưa thanh toán" : "Chưa ghi nhận"}</Badge></td>
                <td className="px-3 py-3"><DeliveryStatusBadge order={order} scope={scope} /></td>
                <td className="px-3 py-3"><div className="flex items-center gap-1"><Link href={detailHref} className="inline-flex h-8 items-center justify-center rounded-md border border-orange-200 bg-white px-3 text-xs font-semibold text-[#54240f] hover:bg-orange-50">Chi tiết</Link><Link href={detailHref} aria-label={`Mở chi tiết đơn ${order.code}`} className="inline-flex size-8 items-center justify-center rounded-md text-[#54240f] hover:bg-orange-50"><ChevronRight className="size-4" /></Link></div></td>
              </tr>;
              })}
            </tbody>
          </table>
        </div>
        <Pagination pageInfo={{ number: page, size: pageSize, totalItems: filteredOrders.length, totalPages }} itemLabel="đơn giao" onPageChange={setPage} className="border-t-orange-100" />
      </section>}
    </div>
  );
}

function DeliveryStatusBadge({ order, scope }: { order: DeliveryOrder; scope: DeliveryScope }) {
  const variant = order.status === "COMPLETED" ? "success" : order.status === "RETURNED" || order.status === "RETURNING" ? "destructive" : scope === "available" ? "warning" : "info";
  const label = order.status === "COMPLETED" ? "Đã giao" : order.status === "RETURNED" || order.status === "RETURNING" ? "Đã trả" : scope === "available" ? "Chờ nhận" : "Đang giao";
  return <Badge variant={variant} className="inline-flex items-center gap-1 whitespace-nowrap font-medium"><span className="size-1.5 rounded-full bg-current" />{label}</Badge>;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}
