"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Banknote, Check, CheckCircle2, Clock3, FileText, Info, Package, RotateCcw } from "lucide-react";
import { useFarmMembership } from "@/features/auth";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Textarea } from "@/shared/components/ui/textarea";
import { useConfirm } from "@/shared/components/ui/confirm-dialog";
import { cn } from "@/shared/lib/utils";
import { COD_SETTLEMENT_STATUS_LABELS, COD_SETTLEMENT_STATUS_VARIANTS, formatCodMoney, formatSignedCodMoney } from "../cod-settlements.logic";
import { useCodReconciliation } from "../hooks/use-cod-reconciliation";
import { useCodSettlementDetail } from "../hooks/use-cod-settlement-detail";
import type { CodSettlementOrderItem } from "../types/cod-settlement";

const EMPTY_ORDERS: CodSettlementOrderItem[] = [];

export function CodSettlementDetailPage({ id, backTab = "review" }: { id: string; backTab?: "submit" | "mine" | "review" }) {
  const { selectedFarmId, canAccessCodSettlements } = useFarmMembership();
  if (!selectedFarmId || !canAccessCodSettlements) return <ErrorAlert message="Bạn không có quyền truy cập chức năng kết toán COD trong trại đang chọn." />;
  return <SettlementDetail key={`${selectedFarmId}:${id}`} farmId={selectedFarmId} id={id} backTab={backTab} />;
}

function SettlementDetail({ farmId, id, backTab }: { farmId: string; id: string; backTab: "submit" | "mine" | "review" }) {
  const [ask, confirmDialog] = useConfirm();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const {
    detail, loadError, actionError, setActionError, isBusy,
    canReviewThis, canCancelThis, canManageStore, reload, confirm, reject, cancel,
  } = useCodSettlementDetail(farmId, id, () => undefined);
  const orders = detail?.orders ?? EMPTY_ORDERS;
  const {
    checkedIds, searchQuery, setSearchQuery, checkFilter, setCheckFilter,
    summary, filteredOrders, allVisibleChecked, someVisibleChecked,
    toggleOrder, toggleAllVisible,
  } = useCodReconciliation(orders);
  const isPending = detail?.status === "PENDING_APPROVAL";

  async function handleConfirm() {
    if (!detail) return;
    const hasUnchecked = summary.uncheckedCount > 0;
    const ok = await ask({
      title: hasUnchecked ? `Cảnh báo: còn ${summary.uncheckedCount} đơn chưa tick đối chiếu` : `Xác nhận nhận tiền ${detail.code}`,
      description: hasUnchecked
        ? `Bạn mới tick đối chiếu ${summary.checkedCount}/${summary.totalCount} đơn (${formatCodMoney(summary.checkedAmount)}). Còn ${summary.uncheckedCount} đơn chưa tick với số tiền ${formatCodMoney(summary.uncheckedAmount)}. Bạn vẫn chắc chắn xác nhận đã nhận đủ ${formatCodMoney(detail.totalAmount)} từ ${detail.shipperName}?`
        : `Bạn đã đối chiếu đủ ${detail.orderCount} đơn (${formatCodMoney(detail.totalAmount)}) từ ${detail.shipperName} và chuyển toàn bộ sang trạng thái đã nhận tiền COD?`,
      confirmLabel: hasUnchecked ? "Vẫn xác nhận nhận đủ tiền" : "Xác nhận đã nhận tiền",
      variant: hasUnchecked ? "destructive" : "default",
    });
    if (ok) await confirm();
  }

  async function handleReject(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) { setActionError("Vui lòng nhập lý do từ chối."); return; }
    if (await reject(trimmed)) { setRejecting(false); setReason(""); }
  }

  async function handleCancel() {
    if (!detail) return;
    const ok = await ask({
      title: `Hủy phiếu ${detail.code}`,
      description: "Phiếu kết toán sẽ bị hủy và các đơn COD sẽ quay về danh sách chờ kết toán để bạn gửi lại.",
      confirmLabel: "Hủy phiếu",
      variant: "destructive",
    });
    if (ok) await cancel();
  }

  if (!detail && !loadError) return <div className="flex min-h-80 items-center justify-center"><BeeLoader label="Đang tải phiếu kết toán…" /></div>;
  if (loadError || !detail) return <div className="space-y-4"><BackLink tab={backTab} /><ErrorAlert message={loadError ?? "Không tìm thấy phiếu kết toán."} onRetry={reload} /></div>;

  const discrepancy = summary.diffAmount;
  const filters = [
    { key: "all" as const, label: `Tất cả (${summary.totalCount})` },
    { key: "unchecked" as const, label: `Chưa tick (${summary.uncheckedCount})` },
    { key: "checked" as const, label: `Đã tick (${summary.checkedCount})` },
  ];

  return (
    <div className="space-y-4">
      {confirmDialog}
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-stone-600"><Link href="/" aria-label="Trang chủ" className="hover:text-orange-800">⌂</Link><span>›</span><Link href="/store-orders" className="hover:text-orange-800">Cửa hàng</Link><span>›</span><Link href={`/cod-settlements?tab=${backTab}`} className="hover:text-orange-800">Kết toán COD</Link><span>›</span><span className="font-semibold text-[#54240f]">Chi tiết phiếu {detail.code}</span></nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3"><BackLink tab={backTab} /><span className="hidden text-stone-300 sm:inline">|</span><h1 className="text-2xl font-bold tracking-tight text-[#54240f] sm:text-3xl">Phiếu nộp COD: {detail.code}</h1><Badge variant={COD_SETTLEMENT_STATUS_VARIANTS[detail.status]} className="font-semibold">{COD_SETTLEMENT_STATUS_LABELS[detail.status]}</Badge></div>
        {(canReviewThis || canCancelThis) && <div className="flex flex-wrap gap-2">{canReviewThis && !rejecting && <><Button isLoading={isBusy} onClick={() => void handleConfirm()} className="bg-orange-600 text-white hover:bg-orange-700"><Check className="size-4" />Xác nhận phiếu</Button><Button variant="outline" disabled={isBusy} onClick={() => { setRejecting(true); setActionError(null); }} className="border-red-300 text-red-700 hover:bg-red-50"><RotateCcw className="size-4" />Trả lại kèm lý do</Button></>}{canCancelThis && <Button variant="destructive" isLoading={isBusy} onClick={() => void handleCancel()}>Hủy phiếu</Button>}</div>}
      </div>
      <p className="-mt-2 text-sm text-stone-600">Được nộp lúc: {formatDate(detail.submittedAt)}</p>
      {actionError && <ErrorAlert message={actionError} />}

      {rejecting && <form onSubmit={(event) => void handleReject(event)} className="grid gap-3 rounded-xl border border-red-200 bg-red-50/50 p-4 md:grid-cols-[1fr_auto]"><label className="space-y-1 text-sm font-medium text-red-900">Lý do trả lại phiếu *<Textarea value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={1000} placeholder="Nhập lý do sai lệch để nhân viên kiểm tra và nộp lại." disabled={isBusy} /></label><div className="flex items-end gap-2"><Button type="button" variant="outline" disabled={isBusy} onClick={() => { setRejecting(false); setReason(""); setActionError(null); }}>Hủy</Button><Button type="submit" variant="destructive" isLoading={isBusy}>Xác nhận trả lại</Button></div></form>}

      <div className="grid gap-3 xl:grid-cols-2">
        <InfoCard title="Thông tin phiếu" icon={<FileText className="size-5 text-orange-700" />}>
          <InfoRow label="Mã phiếu" value={<strong>{detail.code}</strong>} />
          <InfoRow label="Người nộp" value={detail.shipperName} />
          <InfoRow label="Kho bán hàng" value={`${detail.warehouseCode} — ${detail.warehouseName}`} />
          <InfoRow label="Nhân viên giao hàng" value={detail.shipperName} />
          <InfoRow label="Ngày kết toán dự kiến" value={detail.settlementDate} />
          <InfoRow label="Thời gian nộp phiếu" value={formatDate(detail.submittedAt)} />
          {detail.note && <InfoRow label="Ghi chú" value={detail.note} />}
          {detail.rejectionReason && <InfoRow label="Lý do trả lại" value={<span className="font-medium text-red-700">{detail.rejectionReason}</span>} />}
        </InfoCard>
        <InfoCard title="Tổng quan đối soát" icon={<Banknote className="size-5 text-orange-700" />}>
          <InfoRow label="Tổng số đơn hàng" value={`${detail.orderCount} đơn`} strongValue />
          <InfoRow label="Tổng tiền đơn hàng" value={formatCodMoney(detail.totalAmount)} strongValue />
          <InfoRow label="Số tiền COD kê khai" value={formatCodMoney(detail.totalAmount)} strongValue />
          <InfoRow label="Số tiền COD dự kiến (theo hệ thống)" value={formatCodMoney(summary.totalAmount)} strongValue />
          <InfoRow label="Chênh lệch đã đối chiếu" value={<span className={summary.isMatched ? "text-green-700" : "text-red-700"}>{summary.isMatched ? formatCodMoney("0") : formatSignedCodMoney(discrepancy)}</span>} emphasized />
        </InfoCard>
      </div>

      <InfoCard title={`Danh sách đơn hàng trong phiếu (${detail.orderCount})`} icon={<Package className="size-5 text-orange-700" />}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Tìm mã đơn, khách hàng, số điện thoại..." className="h-10 min-w-64 flex-1 rounded-lg border border-orange-200 bg-white px-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" />
          {isPending && <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc trạng thái đối chiếu">{filters.map((filter) => <Button key={filter.key} size="sm" type="button" variant={checkFilter === filter.key ? "default" : "outline"} onClick={() => setCheckFilter(filter.key)}>{filter.label}</Button>)}</div>}
        </div>
        <div className="overflow-x-auto rounded-lg border border-orange-100"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-orange-50 text-[#54240f]"><tr>{isPending && <th className="w-10 px-3 py-2"><input type="checkbox" className="size-4 accent-orange-600" aria-label="Chọn tất cả đơn đang hiển thị" checked={allVisibleChecked} disabled={!filteredOrders.length} ref={(el) => { if (el) el.indeterminate = someVisibleChecked; }} onChange={toggleAllVisible} /></th>}{["Mã đơn hàng", "Khách hàng", "Phương thức thanh toán", "Tổng tiền đơn hàng", "Tiền COD (thu hộ)", "Trạng thái giao hàng"].map((label) => <th key={label} className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-orange-100">
          {filteredOrders.map((order) => { const checked = checkedIds.has(order.id); return <tr key={order.id} onClick={(event) => { if (!isPending) return; if (event.target instanceof Element && event.target.closest("a, button, input, label")) return; toggleOrder(order.id); }} onKeyDown={(event) => { if (!isPending || event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleOrder(order.id); } }} tabIndex={isPending ? 0 : undefined} className={cn("transition-colors", isPending && "cursor-pointer hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-500", checked && "bg-green-50/60")}>
            {isPending && <td className="px-3 py-2"><input type="checkbox" className="size-4 accent-orange-600" aria-label={`Đối chiếu đơn ${order.code}`} checked={checked} onChange={() => toggleOrder(order.id)} /></td>}
            <td className="px-3 py-2 font-semibold">{canManageStore ? <Link href={`/store-orders/${encodeURIComponent(order.id)}`} className="text-orange-800 underline">{order.code}</Link> : order.code}</td>
            <td className="px-3 py-2"><span className="block font-medium">{order.recipientName}</span><span className="text-xs text-stone-600">{order.phone}</span></td>
            <td className="px-3 py-2">Thanh toán khi nhận hàng (COD)</td><td className="px-3 py-2 text-right">{formatCodMoney(order.total)}</td><td className="px-3 py-2 text-right font-semibold">{formatCodMoney(order.amount)}</td><td className="px-3 py-2"><Badge variant="success">Đã giao hàng</Badge></td>
          </tr>; })}
          {filteredOrders.length === 0 && <tr><td colSpan={isPending ? 7 : 6} className="px-4 py-8 text-center text-stone-500">Không có đơn hàng khớp với bộ lọc.</td></tr>}
          </tbody><tfoot><tr className="bg-orange-50 font-bold text-[#54240f]"><td colSpan={isPending ? 4 : 3} className="px-3 py-2">Tổng cộng</td><td className="px-3 py-2 text-right">{formatCodMoney(detail.totalAmount)}</td><td className="px-3 py-2 text-right">{formatCodMoney(detail.totalAmount)}</td><td /></tr></tfoot></table></div>
      </InfoCard>

      <div className="grid gap-3 xl:grid-cols-2">
        <InfoCard title="Lịch sử xử lý" icon={<Clock3 className="size-5 text-orange-700" />}>
          <HistoryRow date={detail.submittedAt} title="Nhân viên nộp phiếu" detail={`${detail.shipperName} đã nộp phiếu, kê khai ${formatCodMoney(detail.totalAmount)} (${detail.orderCount} đơn hàng).`} color="blue" />
          <HistoryRow date={detail.submittedAt} title="Phiếu được ghi nhận" detail="Hệ thống ghi nhận phiếu và chờ quản lý xác nhận." color="green" />
          {detail.reviewedAt && <HistoryRow date={detail.reviewedAt} title={detail.status === "CONFIRMED" ? "Đã xác nhận phiếu" : "Đã trả lại phiếu"} detail={`Xử lý bởi ${detail.reviewerName ?? "quản lý"}${detail.rejectionReason ? ` · ${detail.rejectionReason}` : ""}`} color={detail.status === "CONFIRMED" ? "green" : "red"} />}
        </InfoCard>
        <InfoCard title="Giải thích xác nhận / trả lại phiếu" icon={<Info className="size-5 text-orange-700" />}>
          <div className="space-y-2"><div className="flex gap-3 rounded-lg bg-orange-50 p-3"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-orange-700" /><p className="text-sm"><strong className="block text-orange-900">Xác nhận phiếu</strong><span className="text-stone-700">Xác nhận số tiền COD kê khai khớp với danh sách đơn hàng. Sau khi xác nhận, phiếu chuyển sang trạng thái đã xác nhận.</span></p></div><div className="flex gap-3 rounded-lg bg-red-50 p-3"><RotateCcw className="mt-0.5 size-5 shrink-0 text-red-700" /><p className="text-sm"><strong className="block text-red-800">Trả lại kèm lý do</strong><span className="text-stone-700">Trả phiếu khi có sai lệch thông tin hoặc số tiền để người nộp kiểm tra và gửi lại.</span></p></div></div>
        </InfoCard>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-orange-200 bg-white p-3"><span className="text-sm text-stone-600">{summary.checkedCount} / {summary.totalCount} đơn đã đối chiếu · {formatCodMoney(summary.checkedAmount)}</span><BackLink tab={backTab} /></div>
    </div>
  );
}

function BackLink({ tab }: { tab: "submit" | "mine" | "review" }) {
  return <Link href={`/cod-settlements?tab=${tab}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-orange-200 bg-white px-4 text-sm font-semibold text-[#54240f] hover:bg-orange-50"><ArrowLeft className="size-4" />Quay lại danh sách</Link>;
}

function InfoCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="rounded-xl border border-orange-200 bg-white p-4 shadow-sm"><h2 className="mb-2 flex items-center gap-2 text-base font-bold text-[#54240f]">{icon}{title}</h2><div className="divide-y divide-orange-100">{children}</div></section>;
}

function InfoRow({ label, value, emphasized = false, strongValue = false }: { label: string; value: ReactNode; emphasized?: boolean; strongValue?: boolean }) {
  return <div className={cn("grid grid-cols-[minmax(190px,.95fr)_minmax(0,1.05fr)] items-center gap-3 py-2 text-sm", emphasized && "rounded-lg bg-orange-50 px-3 font-bold text-[#54240f]")}><dt className="text-stone-600">{label}</dt><dd className={cn("min-w-0 break-words text-stone-900", strongValue && "font-semibold", emphasized && "font-bold")}>{value}</dd></div>;
}

function HistoryRow({ date, title, detail, color }: { date: string; title: string; detail: string; color: "green" | "blue" | "red" }) {
  return <div className="grid gap-1 py-2 sm:grid-cols-[165px_minmax(0,1fr)] sm:gap-3"><span className="text-xs text-stone-600">{formatDate(date)}</span><span className="relative pl-4"><span className={cn("absolute left-0 top-1.5 size-2 rounded-full", color === "green" ? "bg-green-600" : color === "blue" ? "bg-blue-500" : "bg-red-500")} /><strong className="block text-sm text-[#54240f]">{title}</strong><span className="text-xs text-stone-600">{detail}</span></span></div>;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("vi-VN");
}
