"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ChevronDown, FlaskConical, RefreshCw, Send } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { FieldError } from "@/shared/components/ui/field-error";
import { orderErrorMessage } from "@/features/commerce/orders/order.logic";
import type { PaymentTransaction } from "@/features/commerce/orders/types/order";
import { PaymentResultBadge } from "@/features/commerce/orders/components/order-presentation";
import { getStoreOrders } from "@/features/store-orders/store-orders.api";
import {
  getPaymentSimulator,
  simulatePayment,
  type SimulatePaymentInput,
} from "../store-payments.api";

/** Posts fake bank transfers through the same verification as the SePay webhook; hidden unless the API enables it. */
export function PaymentSimulator({
  farmId,
  onRecorded,
}: {
  farmId: string;
  onRecorded: () => void;
}) {
  const request = useAuthenticatedRequest();
  const [config, setConfig] = useState<{
    enabled: boolean;
    accountNumber: string | null;
  } | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [fields, setFields] = useState({
    orderCode: "",
    content: "",
    amount: "",
    accountNumber: "",
  });
  const [last, setLast] = useState<{
    input: SimulatePaymentInput;
    transaction: PaymentTransaction;
    duplicate: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void getPaymentSimulator(request, farmId)
      .then(({ data }) => {
        if (cancelled) return;
        setConfig(data);
        setConfigError(false);
        setFields((current) => ({
          ...current,
          accountNumber: data.accountNumber ?? "",
        }));
      })
      .catch(() => {
        if (!cancelled) setConfigError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, configAttempt]);

  if (!config?.enabled) {
    if (!configError) return null;
    return <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><span>Không tải được cấu hình công cụ giả lập thanh toán. Hãy thử lại.</span><Button type="button" variant="outline" onClick={() => setConfigAttempt((value) => value + 1)}><RefreshCw className="size-4" />Thử lại</Button></section>;
  }

  async function fillFromOrder() {
    const code = fields.orderCode.trim().toUpperCase();
    if (!code) return;
    setError(null);
    try {
      const { data } = await getStoreOrders(request, farmId, {
        page: 1,
        pageSize: 5,
        q: code,
      });
      const order = data.find((candidate) => candidate.code === code);
      if (!order) {
        setError(`Không tìm thấy đơn ${code}.`);
        return;
      }
      setFields((current) => ({
        ...current,
        content: order.code,
        amount: order.total,
      }));
    } catch (caught: unknown) {
      setError(orderErrorMessage(caught));
    }
  }

  async function send(input: SimulatePaymentInput) {
    setBusy(true);
    setError(null);
    try {
      const { data } = await simulatePayment(request, farmId, input);
      setLast({ input, ...data });
      onRecorded();
    } catch (caught: unknown) {
      setError(orderErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = fields.amount.trim();
    if (!amount) {
      setAmountError("Vui lòng nhập số tiền.");
      return;
    }
    if (!/^(?:0|[1-9][0-9]*)$/.test(amount)) {
      setAmountError("Số tiền phải là số nguyên VNĐ không âm (không chứa dấu chấm hoặc chữ).");
      return;
    }
    setAmountError(null);
    void send({
      amount,
      content: fields.content,
      accountNumber: fields.accountNumber.trim() || undefined,
    });
  }

  return (
    <section className="rounded-2xl border border-dashed border-orange-400 bg-orange-50/30 p-4">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex w-full items-start justify-between gap-4 text-left">
        <span className="flex items-start gap-3"><FlaskConical className="mt-0.5 size-6 shrink-0 text-orange-700" /><span><span className="flex flex-wrap items-center gap-2 font-bold text-[#54240f]">Giả lập giao dịch ngân hàng<span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Chỉ dùng cho demo / kiểm thử</span></span><span className="mt-1 block text-sm text-stone-600">Tạo nhanh một giao dịch chuyển khoản mẫu để kiểm thử quy trình ghi nhận và đối soát thanh toán.</span></span></span>
        <ChevronDown className={`mt-1 size-5 shrink-0 text-[#54240f] transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {expanded && <div className="mt-3 space-y-3">
        <form noValidate onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[1.1fr_1.3fr_.7fr_1.2fr_auto]">
          <label className="min-w-0 space-y-1 text-sm font-semibold text-[#54240f]"><span>Mã đơn (tùy chọn)</span><span className="flex gap-1"><Input value={fields.orderCode} placeholder="Ví dụ: DH-20250118-0042" onChange={(event) => setFields({ ...fields, orderCode: event.target.value })} /><Button type="button" variant="outline" aria-label="Điền nội dung và số tiền từ đơn" title="Điền nội dung và số tiền từ đơn" onClick={() => void fillFromOrder()} className="shrink-0 border-orange-200 px-2 text-orange-800">Điền</Button></span></label>
          <label className="min-w-0 space-y-1 text-sm font-semibold text-[#54240f]"><span>Nội dung chuyển khoản</span><Input value={fields.content} placeholder="Ví dụ: Thanh toán DH-20250118-0042" maxLength={1000} onChange={(event) => setFields({ ...fields, content: event.target.value })} /></label>
          <label className="min-w-0 space-y-1 text-sm font-semibold text-[#54240f]"><span>Số tiền <span className="text-destructive">*</span></span><Input required inputMode="numeric" hasError={!!amountError} value={fields.amount} placeholder="0 ₫" onChange={(event) => { setFields({ ...fields, amount: event.target.value }); setAmountError(null); }} /><FieldError message={amountError} /></label>
          <label className="min-w-0 space-y-1 text-sm font-semibold text-[#54240f]"><span>Tài khoản nhận</span><Input value={fields.accountNumber} onChange={(event) => setFields({ ...fields, accountNumber: event.target.value })} /></label>
          <Button type="submit" disabled={busy} isLoading={busy} className="h-10 whitespace-nowrap bg-orange-600 text-white hover:bg-orange-700 xl:mt-6"><Send className="size-4" />Gửi giao dịch</Button>
        </form>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        {last && <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-stone-700">{last.duplicate ? "Giao dịch trùng mã — không ghi thêm, kết quả cũ:" : "Đã ghi nhận giao dịch:"}<PaymentResultBadge result={last.transaction.result} />{last.transaction.orderCode && <span>· {last.transaction.orderCode}</span>}<Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send({ ...last.input, providerTxId: last.transaction.providerTxId })}>Gửi lại giao dịch vừa rồi</Button></p>}
      </div>}
    </section>
  );
}
