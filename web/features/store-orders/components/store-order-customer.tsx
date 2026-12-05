"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ChartNoAxesCombined, CheckCircle2, ChevronRight, ClipboardList, History, Mail, Package, Search, ShoppingBag, UserRound } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Pagination } from "@/shared/components/ui/pagination";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { OrderStatusBadge, PaymentStatusBadge } from "@/features/commerce/orders/components/order-presentation";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { ORDER_STATUS_LABELS, type Order, type OrderStatus, type StoreOrderCustomerProfile } from "@/features/commerce/orders/types/order";
import { getStoreOrderCustomer, getStoreOrders } from "../store-orders.api";

const panel = "rounded-[22px] border border-[#ecd8c8] bg-white shadow-sm";
const dateLabel = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function StoreOrderCustomer({ farmId, userId }: { farmId: string; userId: string }) {
  const request = useAuthenticatedRequest();
  const [attempt, setAttempt] = useState(0);
  const [profileResult, setProfileResult] = useState<{ attempt: number; profile?: StoreOrderCustomerProfile; error?: string } | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [page, setPage] = useState(1);
  const [ordersResult, setOrdersResult] = useState<{ key: string; response?: PaginatedResponse<Order>; error?: string } | null>(null);
  const ordersKey = `${farmId}|${userId}|${search}|${status}|${page}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    void getStoreOrderCustomer(request, farmId, userId)
      .then(({ data }) => { if (!cancelled) setProfileResult({ attempt, profile: data }); })
      .catch((error: unknown) => { if (!cancelled) setProfileResult({ attempt, error: orderErrorMessage(error) }); });
    return () => { cancelled = true; };
  }, [request, farmId, userId, attempt]);

  useEffect(() => {
    let cancelled = false;
    void getStoreOrders(request, farmId, { customerId: userId, page, pageSize: 8, q: search || undefined, status: status || undefined })
      .then((response) => { if (!cancelled) setOrdersResult({ key: ordersKey, response }); })
      .catch((error: unknown) => { if (!cancelled) setOrdersResult({ key: ordersKey, error: orderErrorMessage(error) }); });
    return () => { cancelled = true; };
  }, [request, farmId, userId, page, search, status, attempt, ordersKey]);

  const currentProfile = profileResult?.attempt === attempt ? profileResult : null;
  const currentOrders = ordersResult?.key === ordersKey ? ordersResult : null;
  const profile = currentProfile?.profile;
  const name = profile?.customer.fullName || profile?.customer.email || "Khách hàng";

  return (
    <div className="space-y-5 pb-8 text-[#54240f]">
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-[#795c4e]">
        <Link href="/store-reports" className="hover:text-[#d65b00]">Cửa hàng</Link><ChevronRight className="size-4" />
        <Link href="/store-reports" className="hover:text-[#d65b00]">Báo cáo bán hàng</Link><ChevronRight className="size-4" />
        <span className="font-semibold text-[#54240f]">Khách hàng</span>
      </nav>
      <Link href="/store-reports" className="inline-flex items-center gap-2 rounded-xl border border-[#ecd8c8] bg-white px-4 py-2 text-sm font-semibold text-[#ba4a00] hover:bg-[#fff4e8]"><ArrowLeft className="size-4" /> Quay lại báo cáo</Link>
      {!currentProfile && <BeeLoader label="Đang tải hồ sơ khách hàng…" size="sm" />}
      {currentProfile?.error && <ErrorAlert message={currentProfile.error} onRetry={() => setAttempt((value) => value + 1)} />}
      {profile && (
        <>
          <header className={`${panel} flex flex-wrap items-center gap-4 p-5 sm:p-6`}>
            <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-[#fff0d9] text-[#d65b00]"><UserRound className="size-8" /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[#a65324]">Hồ sơ khách hàng</p><h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{name}</h1><p className="mt-1 flex items-center gap-2 break-all text-sm text-[#775c4e]"><Mail className="size-4 shrink-0" />{profile.customer.email}</p></div>
          </header>
          <section aria-label="Tổng quan khách hàng" className="grid gap-4 sm:grid-cols-3">
            {[
              { label: "Tổng số đơn", value: String(profile.orderCount), icon: ClipboardList, color: "text-[#d65b00]", background: "bg-[#fff0df]" },
              { label: "Đơn hoàn tất", value: String(profile.completedCount), icon: CheckCircle2, color: "text-[#128444]", background: "bg-[#e9f8eb]" },
              { label: "Doanh thu hoàn tất", value: formatOrderMoney(profile.totalSpent), icon: ChartNoAxesCombined, color: "text-[#1178c8]", background: "bg-[#e9f4ff]" },
            ].map(({ label, value, icon: Icon, color, background }) => <div key={label} className={`${panel} flex items-center gap-4 p-5`}><span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${background} ${color}`}><Icon className="size-7" /></span><div><p className="text-sm font-medium text-[#775c4e]">{label}</p><p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p></div></div>)}
          </section>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,.42fr)]">
            <section className={`${panel} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ecd8c8] px-5 py-4"><h2 className="flex items-center gap-2 text-xl font-bold"><History className="size-5 text-[#d65b00]" /> Lịch sử đơn hàng</h2><span className="rounded-full bg-[#fff0df] px-3 py-1 text-sm font-semibold text-[#9b3e00]">{profile.orderCount} đơn</span></div>
              <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_200px]">
                <label className="flex h-11 items-center gap-2 rounded-xl border border-[#ecd8c8] bg-white px-3 text-[#795c4e] focus-within:border-[#d65b00]"><Search className="size-4 shrink-0" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm mã đơn, người nhận, số điện thoại..." aria-label="Tìm đơn hàng" className="min-w-0 flex-1 bg-transparent text-sm text-[#54240f] outline-none placeholder:text-[#9b8b82]" /></label>
                <select value={status} onChange={(event) => { setStatus(event.target.value as OrderStatus | ""); setPage(1); }} aria-label="Lọc trạng thái đơn hàng" className="h-11 rounded-xl border border-[#ecd8c8] bg-white px-3 text-sm text-[#54240f] outline-none focus:border-[#d65b00]"><option value="">Tất cả trạng thái</option>{Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </div>
              {!currentOrders && <div className="px-5 pb-5"><BeeLoader label="Đang tải đơn hàng…" size="sm" /></div>}
              {currentOrders?.error && <div className="px-5 pb-5"><ErrorAlert message={currentOrders.error} onRetry={() => setAttempt((value) => value + 1)} /></div>}
              {currentOrders?.response && <>
                <div className="divide-y divide-[#f0e3d8] border-t border-[#f0e3d8]">
                  {currentOrders.response.data.map((order) => <Link key={order.id} href={`/store-orders/${encodeURIComponent(order.id)}`} className="group grid gap-3 px-5 py-4 transition-colors hover:bg-[#fff4e8] focus-visible:bg-[#fff4e8] focus-visible:outline-2 focus-visible:outline-[#d65b00] md:grid-cols-[minmax(135px,1fr)_minmax(120px,.8fr)_minmax(110px,.7fr)_minmax(100px,.7fr)_auto] md:items-center"><div><p className="font-bold text-[#54240f] group-hover:text-[#b84900]">{order.code}</p><p className="text-xs text-[#795c4e]">{dateLabel(order.createdAt)}</p></div><div><p className="font-medium text-[#54240f]">{order.recipientName}</p><p className="text-xs text-[#795c4e]">{order.phone}</p></div><OrderStatusBadge status={order.status} /><PaymentStatusBadge order={order} /><div className="flex items-center justify-between gap-2 font-bold text-[#54240f] md:justify-end">{formatOrderMoney(order.total)}<ChevronRight className="size-4 shrink-0 text-[#d65b00] transition-transform group-hover:translate-x-1" /></div></Link>)}
                  {!currentOrders.response.data.length && <p className="px-5 py-10 text-center text-sm text-[#795c4e]">Không có đơn hàng phù hợp.</p>}
                </div>
                <Pagination pageInfo={currentOrders.response.page} itemLabel="đơn hàng" onPageChange={setPage} className="border-[#ecd8c8]" />
              </>}
            </section>
            <section className={`${panel} overflow-hidden`}>
              <div className="border-b border-[#ecd8c8] px-5 py-4"><h2 className="flex items-center gap-2 text-xl font-bold"><Package className="size-5 text-[#d65b00]" /> Sản phẩm đã mua</h2><p className="mt-1 text-sm text-[#795c4e]">Từ các đơn hàng đã hoàn tất</p></div>
              {profile.products.length ? <ul className="divide-y divide-[#f0e3d8] px-5">{profile.products.map((product) => <li key={product.variantId} className="flex items-center gap-3 py-4"><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0df] text-[#d65b00]"><ShoppingBag className="size-5" /></span><div className="min-w-0 flex-1"><p className="font-semibold text-[#54240f]">{product.productName}</p><p className="text-sm text-[#795c4e]">{product.variantName} · {product.quantity} đã bán</p></div><span className="shrink-0 text-sm font-bold text-[#54240f]">{formatOrderMoney(product.total)}</span></li>)}</ul> : <p className="px-5 py-8 text-sm text-[#795c4e]">Chưa có sản phẩm trong đơn hoàn tất.</p>}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
