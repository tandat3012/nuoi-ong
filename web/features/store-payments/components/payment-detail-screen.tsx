"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Check, CheckCircle2, Clock3, ExternalLink, FileText, Home, Package } from "lucide-react";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { STORE_MANAGE_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import type { OrderDetail, PaymentTransaction } from "@/features/commerce/orders/types/order";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { OrderStatusBadge, PaymentResultBadge, paymentMethodLabel } from "@/features/commerce/orders/components/order-presentation";
import { getStoreOrder } from "@/features/store-orders/store-orders.api";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PAYMENT_PROVIDER_LABELS, PAYMENT_RESULT_LABELS } from "@/features/commerce/orders/types/order";
import { getStorePayments } from "../store-payments.api";

export function PaymentDetailScreen({ id }: { id: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  if (!membership || !hasAnyRole(membership.roles, STORE_MANAGE_ROLES)) return <ErrorAlert message="Bạn không có quyền xem thanh toán trong trại đang chọn." />;
  return <PaymentDetail key={`${membership.farm.id}:${id}`} farmId={membership.farm.id} id={id} />;
}

function PaymentDetail({ farmId, id }: { farmId: string; id: string }) {
  const request = useAuthenticatedRequest();
  const [transaction, setTransaction] = useState<PaymentTransaction | null>(null);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setTransaction(null);
    setError(null);
    void (async () => {
      try {
        const first = await getStorePayments(request, farmId, { page: 1, pageSize: 20 });
        let found = first.data.find((payment) => payment.id === id) ?? null;
        for (let page = 2; !found && page <= first.page.totalPages; page++) {
          const next = await getStorePayments(request, farmId, { page, pageSize: 20 });
          found = next.data.find((payment) => payment.id === id) ?? null;
        }
        if (!cancelled) setTransaction(found);
      } catch (failure) {
        if (!cancelled) setError(orderErrorMessage(failure));
      }
    })();
    return () => { cancelled = true; };
  }, [request, farmId, id, attempt]);

  useEffect(() => {
    if (!transaction?.orderId) { setOrder(null); return; }
    let cancelled = false;
    setOrder(null);
    setOrderError(null);
    void getStoreOrder(request, farmId, transaction.orderId)
      .then(({ data: detail }) => { if (!cancelled) setOrder(detail); })
      .catch((failure: unknown) => { if (!cancelled) setOrderError(orderErrorMessage(failure)); });
    return () => { cancelled = true; };
  }, [request, farmId, transaction?.orderId]);

  if (error) return <div className="space-y-4"><BackLink /><ErrorAlert message={error} onRetry={() => setAttempt((value) => value + 1)} /></div>;
  if (!transaction) return <div className="flex min-h-80 items-center justify-center"><BeeLoader label="Đang tải chi tiết giao dịch…" /></div>;

  const resultTone = transaction.result === "MATCHED" ? "green" : transaction.result === "AMOUNT_MISMATCH" ? "amber" : "red";
  const reconciliationSucceeded = transaction.result === "MATCHED";
  const historySteps = [
    {
      title: "Tiếp nhận giao dịch",
      description: `Hệ thống ghi nhận giao dịch chuyển khoản ${transaction.providerTxId} từ ${PAYMENT_PROVIDER_LABELS[transaction.provider]}.`,
      at: transaction.transactionAt,
      failed: false,
    },
    {
      title: "Đối soát tự động",
      description: reconciliationSucceeded
        ? `Phát hiện và khớp với đơn hàng ${transaction.orderCode ?? "liên kết"} (đúng số tiền và tài khoản nhận).`
        : reasons[transaction.result] ?? PAYMENT_RESULT_LABELS[transaction.result],
      at: transaction.createdAt,
      failed: !reconciliationSucceeded,
    },
    {
      title: reconciliationSucceeded ? "Hoàn tất đối soát" : "Đối soát không thành công",
      description: reconciliationSucceeded
        ? `Giao dịch đã được xác nhận thanh toán cho đơn hàng ${transaction.orderCode ?? "liên kết"}.`
        : "Giao dịch chưa được xác nhận thanh toán cho đơn hàng.",
      at: transaction.createdAt,
      failed: !reconciliationSucceeded,
    },
  ];
  const orderAmountMatches = order && Number(transaction.amount) === Number(order.order.total);
  const reasons: Record<string, string> = {
    MATCHED: `Giao dịch đã được khớp với đơn hàng ${transaction.orderCode ?? "liên kết"} theo kết quả đối soát từ hệ thống.`,
    AMOUNT_MISMATCH: "Đã nhận diện được đơn hàng nhưng số tiền chuyển khoản không khớp với tổng tiền đơn.",
    ORDER_NOT_FOUND: "Không tìm thấy mã đơn hàng phù hợp trong nội dung chuyển khoản.",
    ORDER_NOT_PAYABLE: "Đơn hàng không ở trạng thái được phép nhận thanh toán chuyển khoản.",
    ALREADY_PAID: "Đơn hàng đã được ghi nhận thanh toán trước giao dịch này.",
    WRONG_ACCOUNT: "Giao dịch được chuyển vào tài khoản không hợp lệ của cửa hàng.",
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-stone-600"><Link href="/" aria-label="Trang chủ" className="hover:text-orange-800"><Home className="size-4" /></Link><span>›</span><Link href="/store-orders" className="hover:text-orange-800">Cửa hàng</Link><span>›</span><Link href="/store-payments" className="hover:text-orange-800">Thanh toán cửa hàng</Link><span>›</span><span className="font-semibold text-[#54240f]">Chi tiết giao dịch {transaction.providerTxId}</span></nav>
      <div className="flex flex-wrap items-center gap-3"><BackLink /><span className="hidden text-stone-300 sm:inline">|</span><h1 className="text-3xl font-bold tracking-tight text-[#54240f] sm:text-4xl">Chi tiết giao dịch {transaction.providerTxId}</h1><PaymentResultBadge result={transaction.result} /></div>
      <p className="-mt-2 text-base text-stone-600">Thông tin chi tiết giao dịch chuyển khoản và kết quả đối soát với đơn hàng.</p>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_.8fr]">
        <div className="space-y-3">
          <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm"><h2 className="mb-3 flex items-center gap-2 border-b border-orange-200 pb-3 text-xl font-bold text-[#54240f]"><FileText className="size-6 text-orange-700" />Thông tin giao dịch</h2><InfoRow label="Thời gian giao dịch" value={formatDateTime(transaction.transactionAt)} /><InfoRow label="Ngân hàng / Nhà cung cấp" value={PAYMENT_PROVIDER_LABELS[transaction.provider]} /><InfoRow label="Mã giao dịch" value={transaction.providerTxId} /><InfoRow label="Số tiền" value={formatOrderMoney(transaction.amount)} emphasis /><InfoRow label="Tài khoản nhận" value={transaction.accountNumber} /><InfoRow label="Nội dung chuyển khoản" value={transaction.content || "—"} /><InfoRow label="Đơn hàng đối soát" value={transaction.orderId && transaction.orderCode ? <Link className="inline-flex items-center gap-1 font-semibold text-orange-700 underline" href={`/store-orders/${encodeURIComponent(transaction.orderId)}`}>{transaction.orderCode}<ExternalLink className="size-4" /></Link> : "—"} /></section>
          <section className={`rounded-2xl border p-5 shadow-sm ${resultTone === "green" ? "border-green-200 bg-green-50/70" : resultTone === "amber" ? "border-amber-200 bg-amber-50/70" : "border-rose-200 bg-rose-50/70"}`}><h2 className={`mb-1 flex items-center gap-2 text-xl font-bold ${resultTone === "green" ? "text-green-800" : resultTone === "amber" ? "text-amber-800" : "text-rose-800"}`}><CheckCircle2 className="size-6" />Giải thích đối soát</h2><p className="mb-4 text-base text-stone-700">{reasons[transaction.result] ?? PAYMENT_RESULT_LABELS[transaction.result]}</p>{transaction.result === "MATCHED" ? <div className="space-y-3">{[["Tìm thấy mã đơn hàng", transaction.orderCode ? `Mã đơn ${transaction.orderCode} được liên kết với giao dịch.` : "Hệ thống đã liên kết giao dịch với đơn hàng."], ["Số tiền trùng khớp", orderAmountMatches ? `Số tiền ${formatOrderMoney(transaction.amount)} đúng bằng tổng tiền đơn hàng.` : "Giao dịch đã được đối soát khớp theo dữ liệu API."], ["Tài khoản nhận hợp lệ", `Giao dịch đã được tiếp nhận từ tài khoản ${transaction.accountNumber}.`]].map(([title, description]) => <div key={title} className="flex gap-3 rounded-xl border border-green-200 bg-white/80 p-4"><span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700"><Check className="size-5" /></span><span><strong className="block text-base text-green-800">{title}</strong><span className="text-base text-stone-700">{description}</span></span></div>)}</div> : <div className="rounded-xl border border-current/15 bg-white/70 p-4 text-base text-stone-700"><strong>Kết quả:</strong> {PAYMENT_RESULT_LABELS[transaction.result]}</div>}</section>
        </div>

        <div className="space-y-3">
          <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm"><h2 className="mb-3 flex items-center gap-2 border-b border-orange-200 pb-3 text-xl font-bold text-[#54240f]"><Package className="size-6 text-orange-700" />Thông tin đơn hàng liên kết</h2>{order ? <><InfoRow label="Mã đơn hàng" value={<Link className="inline-flex items-center gap-1 font-semibold text-orange-700 underline" href={`/store-orders/${encodeURIComponent(order.order.id)}`}>{order.order.code}<ExternalLink className="size-4" /></Link>} /><InfoRow label="Khách hàng" value={order.customer.fullName ?? order.order.recipientName} /><InfoRow label="Ngày đặt hàng" value={formatDateTime(order.order.createdAt)} /><InfoRow label="Tổng tiền" value={formatOrderMoney(order.order.total)} emphasis /><InfoRow label="Trạng thái đơn hàng" value={<OrderStatusBadge status={order.order.status} />} /><InfoRow label="Phương thức thanh toán" value={paymentMethodLabel(order.order.paymentMethod)} /></> : transaction.orderId ? orderError ? <ErrorAlert message={orderError} /> : <BeeLoader label="Đang tải đơn hàng liên kết…" /> : <p className="py-5 text-base text-stone-500">Giao dịch chưa khớp với đơn hàng.</p>}</section>
          <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm"><h2 className="mb-3 flex items-center gap-2 border-b border-orange-200 pb-3 text-xl font-bold text-[#54240f]"><Clock3 className="size-6 text-orange-700" />Lịch sử xử lý giao dịch</h2><ol className="space-y-0">{historySteps.map((step, index) => <li key={step.title} className="relative grid grid-cols-[32px_minmax(0,1fr)] gap-4 py-3"><span aria-hidden="true" className={`relative z-10 flex size-8 items-center justify-center rounded-full text-white shadow-sm ${step.failed ? "bg-rose-600" : "bg-green-600"}`}>{step.failed ? <CircleX className="size-5" strokeWidth={2.5} /> : <Check className="size-5" strokeWidth={2.5} />}</span>{index < historySteps.length - 1 && <span aria-hidden="true" className={`absolute -bottom-7 left-[15px] top-7 z-0 w-0.5 ${step.failed ? "bg-rose-300" : "bg-green-300"}`} />}<span className="min-w-0"><strong className={`block text-base font-bold ${step.failed ? "text-rose-800" : "text-[#54240f]"}`}>{step.title}</strong><span className="mt-0.5 block text-sm text-stone-600">{formatDateTime(step.at)}</span><span className="mt-1 block text-base leading-6 text-stone-700">{step.description}</span></span></li>)}</ol></section>
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  return <Link href="/store-payments" className="inline-flex h-11 items-center gap-2 rounded-lg border border-orange-200 bg-white px-4 text-base font-semibold text-orange-700 hover:bg-orange-50"><ArrowLeft className="size-4" />Quay lại danh sách</Link>;
}

function InfoRow({ label, value, emphasis = false }: { label: string; value: ReactNode; emphasis?: boolean }) {
  return <div className={`grid grid-cols-[minmax(160px,.8fr)_minmax(0,1.2fr)] items-center gap-3 border-b border-orange-100 px-2 py-3 text-base last:border-0 ${emphasis ? "rounded-lg bg-orange-50 font-bold text-[#54240f]" : ""}`}><dt className="text-stone-600">{label}</dt><dd className="min-w-0 break-words text-stone-900">{value}</dd></div>;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
