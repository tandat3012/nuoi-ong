"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarDays, Check, ChevronLeft, ChevronRight, CircleX, RotateCw } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import type { PaymentResult, PaymentTransaction } from "@/features/commerce/orders/types/order";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { PaymentResultBadge } from "@/features/commerce/orders/components/order-presentation";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Select } from "@/shared/components/ui/select";
import { cn } from "@/shared/lib/utils";
import { PAYMENT_PROVIDER_LABELS, PAYMENT_RESULT_LABELS } from "@/features/commerce/orders/types/order";
import { getStorePayments } from "../store-payments.api";

type ResultFilter = PaymentResult | "ISSUES" | "";
const PAGE_SIZES = [10, 20, 50];

export function StorePaymentsList({ farmId, refresh }: { farmId: string; refresh: number }) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const [rows, setRows] = useState<PaymentTransaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [resultFilter, setResultFilter] = useState<ResultFilter>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    void (async () => {
      try {
        const first = await getStorePayments(request, farmId, { page: 1, pageSize: 20 });
        const all = [...first.data];
        for (let currentPage = 2; currentPage <= first.page.totalPages; currentPage++) {
          const next = await getStorePayments(request, farmId, { page: currentPage, pageSize: 20 });
          all.push(...next.data);
        }
        if (!cancelled) setRows(all);
      } catch (failure) {
        if (!cancelled) setError(orderErrorMessage(failure));
      }
    })();
    return () => { cancelled = true; };
  }, [request, farmId, refresh, attempt]);

  const counts = useMemo(() => {
    const all = rows ?? [];
    return {
      matched: all.filter((item) => item.result === "MATCHED").length,
      mismatch: all.filter((item) => item.result === "AMOUNT_MISMATCH").length,
      issues: all.filter((item) => item.result !== "MATCHED" && item.result !== "AMOUNT_MISMATCH").length,
    };
  }, [rows]);
  const filtered = useMemo(() => (rows ?? []).filter((payment) => {
    if (resultFilter === "ISSUES" && (payment.result === "MATCHED" || payment.result === "AMOUNT_MISMATCH")) return false;
    if (resultFilter && resultFilter !== "ISSUES" && payment.result !== resultFilter) return false;
    const day = localDateKey(payment.transactionAt);
    return (!from || day >= from) && (!to || day <= to);
  }), [rows, resultFilter, from, to]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [resultFilter, from, to, pageSize]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  return (
    <section className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.1fr_auto] xl:items-end rounded-2xl border border-orange-200 bg-white p-3 shadow-sm">
        <label className="space-y-1 text-sm font-semibold text-[#54240f]">Kết quả đối soát<Select value={resultFilter} onChange={(event) => setResultFilter(event.target.value as ResultFilter)}><option value="">Tất cả giao dịch</option>{Object.entries(PAYMENT_RESULT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}<option value="ISSUES">Không tìm thấy đơn / lỗi</option></Select></label>
        <label className="space-y-1 text-sm font-semibold text-[#54240f]">Từ ngày<span className="relative block"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" /><input aria-label="Từ ngày" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="h-10 w-full rounded-lg border border-orange-200 bg-white pl-9 pr-3 text-sm font-normal text-[#54240f] outline-none focus-visible:ring-2 focus-visible:ring-orange-400" /></span></label>
        <label className="space-y-1 text-sm font-semibold text-[#54240f]">Đến ngày<span className="relative block"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" /><input aria-label="Đến ngày" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="h-10 w-full rounded-lg border border-orange-200 bg-white pl-9 pr-3 text-sm font-normal text-[#54240f] outline-none focus-visible:ring-2 focus-visible:ring-orange-400" /></span></label>
        <Button variant="outline" onClick={() => setAttempt((value) => value + 1)} className="h-10 border-orange-200 text-[#54240f] hover:bg-orange-50"><RotateCw className="size-4" />Tải lại</Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <SummaryCard active={resultFilter === "MATCHED"} tone="green" icon={<Check className="size-6" />} label="Khớp đơn" count={counts.matched} suffix="giao dịch" onClick={() => setResultFilter(resultFilter === "MATCHED" ? "" : "MATCHED")} />
        <SummaryCard active={resultFilter === "AMOUNT_MISMATCH"} tone="amber" icon={<AlertTriangle className="size-6" />} label="Sai số tiền" count={counts.mismatch} suffix="giao dịch" onClick={() => setResultFilter(resultFilter === "AMOUNT_MISMATCH" ? "" : "AMOUNT_MISMATCH")} />
        <SummaryCard active={resultFilter === "ISSUES"} tone="red" icon={<CircleX className="size-6" />} label="Không tìm thấy đơn / lỗi" count={counts.issues} suffix="giao dịch" onClick={() => setResultFilter(resultFilter === "ISSUES" ? "" : "ISSUES")} />
      </div>

      {!rows && !error && <div className="rounded-2xl border border-orange-200 bg-white"><BeeLoader label="Đang tải giao dịch…" /></div>}
      {error && <ErrorAlert message={error} onRetry={() => setAttempt((value) => value + 1)} />}
      {rows && <section id="store-payment-list" className="overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-sm">
        <h2 className="px-4 pb-2 pt-3 text-lg font-bold text-[#54240f]">Danh sách giao dịch ({filtered.length})</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-sm"><caption className="sr-only">Danh sách giao dịch thanh toán cửa hàng</caption>
          <thead className="bg-orange-50 text-[#54240f]"><tr>{["Thời gian", "Nhà cung cấp + Mã giao dịch", "Số tiền", "Nội dung chuyển khoản", "Tài khoản nhận", "Đơn hàng liên kết", "Kết quả", "Chi tiết"].map((heading) => <th key={heading} scope="col" className="px-3 py-2.5 font-semibold">{heading}</th>)}</tr></thead>
          <tbody className="divide-y divide-orange-100">{pageRows.map((payment, index) => {
            const href = `/store-payments/${encodeURIComponent(payment.id)}`;
            return <tr key={payment.id} tabIndex={0} aria-label={`Mở chi tiết giao dịch ${payment.providerTxId}`} onClick={(event) => { if (event.target instanceof Element && event.target.closest("a, button")) return; router.push(href); }} onKeyDown={(event) => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); router.push(href); } }} className={cn("cursor-pointer transition-colors hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500", index % 2 ? "bg-orange-50/40" : "bg-white")}>
              <td className="whitespace-nowrap px-3 py-2.5">{formatDateTime(payment.transactionAt)}</td><td className="px-3 py-2.5"><strong className="block text-[#54240f]">{PAYMENT_PROVIDER_LABELS[payment.provider]}</strong><span className="font-mono text-xs text-stone-600">{payment.providerTxId}</span></td><td className="whitespace-nowrap px-3 py-2.5 text-right font-bold text-[#54240f]">{formatOrderMoney(payment.amount)}</td><td className="max-w-52 px-3 py-2.5">{payment.content || "—"}</td><td className="px-3 py-2.5">{payment.accountNumber}</td><td className="px-3 py-2.5">{payment.orderCode ?? "—"}</td><td className="px-3 py-2.5"><PaymentResultBadge result={payment.result} /></td><td className="px-3 py-2.5"><Link href={href} className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-orange-700 hover:underline">Chi tiết <ChevronRight className="size-4" /></Link></td>
            </tr>;
          })}
          {!pageRows.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-stone-500">Không có giao dịch phù hợp với bộ lọc.</td></tr>}</tbody>
        </table></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-orange-100 px-4 py-3 text-sm text-stone-600"><span>{filtered.length ? `${(page - 1) * pageSize + 1} – ${Math.min(page * pageSize, filtered.length)} trên ${filtered.length} giao dịch` : "0 giao dịch"}</span><div className="flex items-center gap-2"><Select aria-label="Số giao dịch mỗi trang" value={String(pageSize)} onChange={(event) => setPageSize(Number(event.target.value))} className="h-9 w-28">{PAGE_SIZES.map((size) => <option key={size} value={size}>{size} / trang</option>)}</Select><div className="flex items-center gap-1"><button type="button" aria-label="Trang trước" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="flex size-8 items-center justify-center rounded-lg border border-orange-200 text-[#54240f] disabled:opacity-40"><ChevronLeft className="size-4" /></button>{Array.from({ length: totalPages }, (_, i) => i + 1).filter((value) => value === 1 || value === totalPages || Math.abs(value - page) <= 1).map((value, index, visible) => <span key={value} className="contents">{index > 0 && visible[index - 1] !== value - 1 && <span className="px-1">…</span>}<button type="button" aria-current={page === value ? "page" : undefined} onClick={() => setPage(value)} className={cn("size-8 rounded-lg border border-orange-200 font-medium text-[#54240f] hover:bg-orange-50", page === value && "border-orange-600 bg-orange-600 text-white hover:bg-orange-700")}>{value}</button></span>)}<button type="button" aria-label="Trang kế" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="flex size-8 items-center justify-center rounded-lg border border-orange-200 text-[#54240f] disabled:opacity-40"><ChevronRight className="size-4" /></button></div></div></div>
      </section>}
    </section>
  );
}

function SummaryCard({ active, tone, icon, label, count, suffix, onClick }: { active: boolean; tone: "green" | "amber" | "red"; icon: ReactNode; label: string; count: number; suffix: string; onClick: () => void }) {
  const colors = tone === "green" ? "border-green-200 bg-green-50/70 text-green-700" : tone === "amber" ? "border-amber-200 bg-amber-50/70 text-amber-700" : "border-rose-200 bg-rose-50/70 text-rose-700";
  const iconBg = tone === "green" ? "bg-green-100 text-green-700" : tone === "amber" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700";
  return <button type="button" aria-pressed={active} onClick={onClick} className={cn("flex min-h-[72px] items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-orange-500", colors, active && "ring-2 ring-offset-1", active && (tone === "green" ? "ring-green-400" : tone === "amber" ? "ring-amber-400" : "ring-rose-400"))}><span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", iconBg)}>{icon}</span><span><span className="block text-sm font-semibold leading-5">{label}</span><strong className="mr-2 text-2xl leading-7 text-[#54240f]">{count}</strong><span className="text-xs text-stone-600">{suffix}</span></span></button>;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function localDateKey(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
