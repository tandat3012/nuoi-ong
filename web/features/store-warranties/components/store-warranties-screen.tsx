"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { createElement, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CalendarDays, CheckCircle2, CircleX, Clock3, ExternalLink, PackageCheck, Plus, RefreshCw, Search, ShieldCheck, Truck, Wrench } from "lucide-react";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { STORE_MANAGE_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import { formatOrderMoney } from "@/features/commerce/orders/order.logic";
import type { OrderDetail } from "@/features/commerce/orders/types/order";
import { getStoreOrder, getStoreOrders } from "@/features/store-orders/store-orders.api";
import { Badge } from "@/shared/components/ui/badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { FieldError } from "@/shared/components/ui/field-error";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
import { Pagination } from "@/shared/components/ui/pagination";
import { cn } from "@/shared/lib/utils";
import { createWarranty, getWarranties, runWarrantyAction } from "../warranties.api";
import {
  lineAssets,
  nextSteps,
  WARRANTY_KIND_LABELS,
  WARRANTY_STATUS_LABELS,
  warrantyCoverage,
  warrantyErrorMessage,
  type ActionStep,
  type WarrantyKind,
  type WarrantyRequest,
  type WarrantyStatus,
} from "../warranty.logic";

const date = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("vi-VN") : "—";
const SUMMARY_STATUSES: WarrantyStatus[] = ["RECEIVED", "AT_PARTNER", "AWAITING_CUSTOMER", "IN_REPAIR", "BACK_FROM_PARTNER", "EXCHANGING", "CLOSED"];

export function StoreWarrantiesScreen() {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  if (!membership || !hasAnyRole(membership.roles, STORE_MANAGE_ROLES))
    return <ErrorAlert message="Chỉ quản lý cửa hàng, chủ trại hoặc quản trị viên được xử lý bảo hành." />;
  return <FarmWarranties key={membership.farm.id} farmId={membership.farm.id} />;
}

export function StoreWarrantyDetailScreen({ id }: { id: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(({ farm }) => farm.id === selectedFarmId);
  if (!membership || !hasAnyRole(membership.roles, STORE_MANAGE_ROLES))
    return <ErrorAlert message="Chỉ quản lý cửa hàng, chủ trại hoặc quản trị viên được xử lý bảo hành." />;
  return <WarrantyDetailRoute key={`${membership.farm.id}:${id}`} farmId={membership.farm.id} id={id} />;
}

function FarmWarranties({ farmId }: { farmId: string }) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState<WarrantyStatus | "">("");
  const [query, setQuery] = useState("");
  const [sortNewest, setSortNewest] = useState(true);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<WarrantyRequest[] | null>(null);
  const [customerNames, setCustomerNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const first = await getWarranties(request, farmId, { page: 1 });
        const all = [...first.data];
        for (let currentPage = 2; currentPage <= first.page.totalPages; currentPage++) {
          const next = await getWarranties(request, farmId, { page: currentPage });
          all.push(...next.data);
        }
        if (!cancelled) setRows(all);
      } catch (failure) {
        if (!cancelled) setError(warrantyErrorMessage(failure));
      }
    })()
    return () => {
      cancelled = true;
    };
  }, [request, farmId, revision]);

  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    return [...(rows ?? [])]
      .filter((row) => (!status || row.status === status))
      .filter((row) => !normalized || [row.code, row.orderCode, row.productName, row.variantName, row.customerApproved === null ? "" : row.customerApproved ? "đồng ý" : "từ chối"].some((value) => value.toLocaleLowerCase("vi").includes(normalized)))
      .sort((a, b) => (new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime()) * (sortNewest ? -1 : 1));
  }, [rows, status, query, sortNewest]);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const statusCounts = useMemo(() => Object.fromEntries(Object.keys(WARRANTY_STATUS_LABELS).map((key) => [key, (rows ?? []).filter((row) => row.status === key).length])) as Record<WarrantyStatus, number>, [rows]);
  useEffect(() => { setPage(1); }, [query, status]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);
  useEffect(() => {
    const orderIds = [...new Set(pageRows.map((row) => row.orderId).filter((id) => !customerNames[id]))];
    if (!orderIds.length) return;
    let cancelled = false;
    void Promise.all(orderIds.map(async (orderId) => {
      try {
        const { data: detail } = await getStoreOrder(request, farmId, orderId);
        return [orderId, detail.customer.fullName ?? detail.order.recipientName ?? "—"] as const;
      } catch {
        return [orderId, "—"] as const;
      }
    })).then((entries) => {
      if (!cancelled) setCustomerNames((current) => ({ ...current, ...Object.fromEntries(entries) }));
    });
    return () => { cancelled = true; };
  }, [pageRows, customerNames, request, farmId]);
  const refresh = () => { setRows(null); setError(null); setRevision((value) => value + 1); };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bảo hành sau bán"
        description="Tiếp nhận sản phẩm từ khách, gửi đối tác sửa chữa, ghi nhận quyết định của khách và theo dõi kết quả xử lý."
        actions={<Button onClick={() => setCreateOpen((value) => !value)}>{createOpen ? "Ẩn tiếp nhận" : <><Plus className="size-4" />Tiếp nhận bảo hành</>}</Button>}
      />
      {createOpen && <CreateWarranty farmId={farmId} initialOrderId={params.get("orderId")} onCreated={() => { setCreateOpen(false); refresh(); }} />}
      {error && <ErrorAlert message={error} onRetry={refresh} />}

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-7">
        {SUMMARY_STATUSES.map((current) => {
          const label = WARRANTY_STATUS_LABELS[current];
          const CardIcon = warrantyStatusIcon(current);
          const tone = warrantyStatusTone(current);
          return <button type="button" key={current} aria-pressed={status === current} onClick={() => setStatus(status === current ? "" : current)} className={cn("min-h-24 rounded-2xl border border-orange-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-orange-500", status === current ? cn("ring-2", tone.ring, tone.selectedBg) : "hover:border-orange-300")}>
            <span className="flex h-full min-h-16 items-center gap-3"><span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", tone.iconBg)}><CardIcon className={cn("size-6", tone.text)} /></span><span className="min-w-0"><span className="block text-xs font-semibold leading-4 text-[#54240f] sm:text-sm">{label}</span><strong className="mt-1 block text-xl leading-6 text-[#54240f]">{rows ? statusCounts[current] : "—"}</strong></span></span>
          </button>;
        })}
      </div>

      <div className="grid gap-3 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(260px,1fr)_220px_260px] md:items-end">
        <label className="space-y-1.5 text-sm font-medium text-[#54240f]">Tìm yêu cầu<span className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" /><Input type="search" className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mã bảo hành, đơn hàng, sản phẩm..." /></span></label>
        <label className="space-y-1.5 text-sm font-medium text-[#54240f]">Trạng thái<Select value={status} onChange={(event) => setStatus(event.target.value as WarrantyStatus | "")}><option value="">Tất cả trạng thái</option>{Object.entries(WARRANTY_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
        <div className="space-y-1.5 text-sm font-medium text-[#54240f]">Sắp xếp<Button variant="outline" className="w-full justify-between border-orange-200" onClick={() => setSortNewest((value) => !value)}>Ngày tiếp nhận ({sortNewest ? "mới nhất" : "cũ nhất"}){sortNewest ? <ArrowDown className="size-4" /> : <ArrowUp className="size-4" />}</Button></div>
      </div>

      {!rows && !error && <BeeLoader label="Đang tải yêu cầu bảo hành..." />}
      {rows && filteredRows.length === 0 && <section className="rounded-2xl border border-orange-200 bg-white p-8 text-center text-sm text-stone-600">{rows.length === 0 ? "Chưa có yêu cầu bảo hành." : "Không tìm thấy yêu cầu phù hợp với bộ lọc."}</section>}
      {rows && filteredRows.length > 0 && <section id="warranty-list" className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4">
          <h2 className="text-base font-semibold text-foreground">Danh sách yêu cầu bảo hành</h2>
          <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-sm text-muted-foreground">{filteredRows.length} yêu cầu</span>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1360px] text-left text-base"><caption className="sr-only">Danh sách yêu cầu bảo hành</caption>
          <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><tr>{["Mã yêu cầu bảo hành", "Sản phẩm / Biến thể", "Mã đơn hàng", "Khách hàng", "Ngày tiếp nhận", "Loại yêu cầu", "Phạm vi", "Trạng thái", "Thao tác"].map((label) => <th key={label} scope="col" className="px-4 py-3.5">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-border/50">{pageRows.map((row) => {
            const detailHref = `/store-warranties/${encodeURIComponent(row.id)}`;
            const coverage = warrantyCoverage(row.completedAt, row.warrantyMonths);
            const KindIcon = row.kind === "WARRANTY" ? ShieldCheck : Wrench;
            return <tr key={row.id} role="link" tabIndex={0} aria-label={`Mở chi tiết yêu cầu ${row.code}`} onClick={(event) => { if (event.target instanceof Element && event.target.closest("a, button")) return; router.push(detailHref); }} onKeyDown={(event) => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); router.push(detailHref); } }} className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary">
              <td className="whitespace-nowrap px-4 py-3"><span className="rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">{row.code}</span></td>
              <td className="max-w-[280px] px-4 py-3"><span className="line-clamp-1 text-sm font-semibold text-foreground">{row.productName}</span><span className="line-clamp-1 text-sm text-muted-foreground">{row.variantName}{row.assetCode ? ` · ${row.assetCode}` : ""}</span></td>
              <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-foreground">{row.orderCode}</td>
              <td className="max-w-[180px] px-4 py-3 text-sm text-foreground"><span className="line-clamp-2">{customerNames[row.orderId] ?? "Đang tải..."}</span></td>
              <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-foreground"><span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />{formatDateTime(row.receivedAt)}</span></td>
              <td className="whitespace-nowrap px-4 py-3 text-sm text-foreground"><span className="inline-flex items-center gap-1.5"><KindIcon className="size-4 text-primary" aria-hidden="true" />{WARRANTY_KIND_LABELS[row.kind]}</span></td>
              <td className={cn("whitespace-nowrap px-4 py-3 text-sm font-medium", coverage.inWarranty ? "text-success" : "text-warning")}>{coverage.inWarranty ? "Trong thời hạn" : "Ngoài thời hạn"}</td>
              <td className="whitespace-nowrap px-4 py-3"><WarrantyStatusBadge status={row.status} showIcon /></td>
              <td className="whitespace-nowrap px-4 py-3 text-center"><Link href={detailHref} aria-label={`Chi tiết yêu cầu ${row.code}`} className="inline-flex h-9 items-center gap-1 rounded-md px-3 text-sm font-medium text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-primary">Chi tiết<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></Link></td>
            </tr>;
          })}</tbody></table></div>
        <Pagination pageInfo={{ number: page, size: pageSize, totalItems: filteredRows.length, totalPages }} itemLabel="yêu cầu" onPageChange={setPage} />
      </section>}
    </div>
  );
}

function WarrantyDetailRoute({ farmId, id }: { farmId: string; id: string }) {
  const request = useAuthenticatedRequest();
  const [warranty, setWarranty] = useState<WarrantyRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setWarranty(null);
    setError(null);
    void (async () => {
      try {
        const first = await getWarranties(request, farmId, { page: 1 });
        let found = first.data.find((item) => item.id === id) ?? null;
        for (let page = 2; !found && page <= first.page.totalPages; page++) {
          const result = await getWarranties(request, farmId, { page });
          found = result.data.find((item) => item.id === id) ?? null;
        }
        if (!cancelled) setWarranty(found);
      } catch (failure) {
        if (!cancelled) setError(warrantyErrorMessage(failure));
      }
    })();
    return () => { cancelled = true; };
  }, [request, farmId, id, revision]);
  if (error) return <div className="space-y-4"><Link href="/store-warranties" className="font-semibold text-orange-700 hover:underline">← Quay lại danh sách</Link><ErrorAlert message={error} onRetry={() => setRevision((value) => value + 1)} /></div>;
  if (!warranty) return <div className="flex min-h-80 items-center justify-center"><BeeLoader label="Đang tải chi tiết bảo hành..." /></div>;
  return <WarrantyDetail key={`${warranty.id}:${warranty.status}`} farmId={farmId} warranty={warranty} onChanged={setWarranty} onRefresh={() => setRevision((value) => value + 1)} />;
}

function WarrantyStatusBadge({ status, showIcon = false }: { status: WarrantyStatus; showIcon?: boolean }) {
  const color = warrantyStatusTone(status);
  return <Badge className={cn("inline-flex items-center gap-1.5 whitespace-nowrap border px-2.5 py-1 font-semibold", color.pill)}>{showIcon ? createElement(warrantyStatusIcon(status), { className: "size-3.5 shrink-0", "aria-hidden": true }) : <span className={cn("size-1.5 rounded-full", color.dot)} />}{WARRANTY_STATUS_LABELS[status]}</Badge>;
}

function warrantyStatusTone(status: WarrantyStatus) {
  if (status === "RECEIVED" || status === "CLOSED") return { pill: "border-green-200 bg-green-100 text-green-800", dot: "bg-green-600", text: "text-green-700", iconBg: "bg-green-50", ring: "ring-green-300", selectedBg: "bg-green-50" };
  if (status === "AT_PARTNER" || status === "IN_REPAIR") return { pill: "border-blue-200 bg-blue-100 text-blue-800", dot: "bg-blue-600", text: "text-blue-700", iconBg: "bg-blue-50", ring: "ring-blue-300", selectedBg: "bg-blue-50" };
  if (status === "AWAITING_CUSTOMER" || status === "EXCHANGING") return { pill: "border-amber-200 bg-amber-100 text-amber-800", dot: "bg-amber-600", text: "text-amber-700", iconBg: "bg-amber-50", ring: "ring-amber-300", selectedBg: "bg-amber-50" };
  if (status === "CANCELLED") return { pill: "border-red-200 bg-red-100 text-red-800", dot: "bg-red-600", text: "text-red-700", iconBg: "bg-red-50", ring: "ring-red-300", selectedBg: "bg-red-50" };
  if (status === "BACK_FROM_PARTNER") return { pill: "border-teal-200 bg-teal-100 text-teal-800", dot: "bg-teal-600", text: "text-teal-700", iconBg: "bg-teal-50", ring: "ring-teal-300", selectedBg: "bg-teal-50" };
  return { pill: "border-emerald-200 bg-emerald-100 text-emerald-800", dot: "bg-emerald-600", text: "text-emerald-700", iconBg: "bg-emerald-50", ring: "ring-emerald-300", selectedBg: "bg-emerald-50" };
}

function warrantyStatusIcon(status: WarrantyStatus) {
  if (status === "RECEIVED" || status === "CLOSED") return CheckCircle2;
  if (status === "CANCELLED") return CircleX;
  if (status === "AT_PARTNER" || status === "BACK_FROM_PARTNER") return Truck;
  if (status === "AWAITING_CUSTOMER") return Clock3;
  if (status === "IN_REPAIR") return Wrench;
  if (status === "EXCHANGING") return PackageCheck;
  return ShieldCheck;
}

function formatDateTime(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "—";
}

/** Find a delivered order by code (or the ?orderId link from the order page), then claim one line. */
function CreateWarranty({
  farmId,
  initialOrderId,
  onCreated,
}: {
  farmId: string;
  initialOrderId: string | null;
  onCreated: (created: WarrantyRequest) => void;
}) {
  const request = useAuthenticatedRequest();
  const [code, setCode] = useState("");
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [form, setForm] = useState({ lineId: "", assetId: "", quantity: "1", kind: "WARRANTY" as WarrantyKind, issueDescription: "", intakeNote: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialOrderId) return;
    let cancelled = false;
    void getStoreOrder(request, farmId, initialOrderId)
      .then(({ data }) => {
        if (!cancelled) setOrder(data);
      })
      .catch((failure: unknown) => {
        if (!cancelled) setError(warrantyErrorMessage(failure));
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, initialOrderId]);

  async function find() {
    setError(null);
    setOrder(null);
    try {
      const found = await getStoreOrders(request, farmId, { page: 1, pageSize: 5, status: "COMPLETED", q: code });
      const match = found.data.find((row) => row.code.toUpperCase() === code.trim().toUpperCase()) ?? found.data[0];
      if (!match) {
        setError("Không tìm thấy đơn đã giao với mã này trong trại.");
        return;
      }
      setOrder((await getStoreOrder(request, farmId, match.id)).data);
    } catch (failure) {
      setError(warrantyErrorMessage(failure));
    }
  }

  const line = order?.items.find((item) => item.id === form.lineId);
  // An asset-tracked line is claimed one delivered unit at a time.
  const units = lineAssets(order?.deliveredAssets, line);
  const coverage = line ? warrantyCoverage(order?.order.completedAt, line.warrantyMonths) : null;

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const clearFormError = (field: string) => {
    setFormErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order || busy) return;
    const nextErrors: Record<string, string> = {};
    if (!line) {
      nextErrors.lineId = "Vui lòng chọn sản phẩm trong đơn.";
    }
    if (units.length > 0 && !form.assetId) {
      nextErrors.assetId = "Vui lòng chọn tài sản (mã/serial) khách mang đến.";
    } else if (!units.length && line) {
      const qty = Number(form.quantity);
      if (!form.quantity.trim() || !Number.isInteger(qty) || qty < 1) {
        nextErrors.quantity = "Số lượng phải là số nguyên từ 1 trở lên.";
      } else if (qty > line.quantity) {
        nextErrors.quantity = `Số lượng không được vượt quá số đã mua (${line.quantity}).`;
      }
    }
    if (!form.issueDescription.trim()) {
      nextErrors.issueDescription = "Vui lòng nhập mô tả lỗi khách báo.";
    } else if (form.issueDescription.trim().length > 4000) {
      nextErrors.issueDescription = "Mô tả lỗi không được quá 4.000 ký tự.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError(null);
      return;
    }
    setFormErrors({});
    if (!line) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await createWarranty(request, farmId, {
        orderId: order.order.id,
        orderItemId: line.id,
        quantity: units.length ? 1 : Number(form.quantity),
        assetId: units.length ? form.assetId : undefined,
        kind: coverage?.inWarranty ? form.kind : "PAID_REPAIR",
        issueDescription: form.issueDescription.trim(),
        intakeNote: form.intakeNote.trim() || undefined,
      });
      setOrder(null);
      setForm({ lineId: "", assetId: "", quantity: "1", kind: "WARRANTY", issueDescription: "", intakeNote: "" });
      onCreated(data);
    } catch (failure) {
      setError(warrantyErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">Tiếp nhận yêu cầu</h2>
      <div className="flex flex-wrap gap-3">
        <Input aria-label="Mã đơn" placeholder="Mã đơn đã giao, ví dụ DH000123" value={code} onChange={(event) => setCode(event.target.value)} className="max-w-xs" />
        <Button variant="outline" disabled={!code.trim()} onClick={() => void find()}>Tìm đơn</Button>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {order && (
        <form noValidate onSubmit={submit} className="grid gap-3 md:grid-cols-2">
          <p className="text-sm md:col-span-2">
            Đơn <strong>{order.order.code}</strong> · {order.customer.fullName ?? order.order.recipientName} · giao thành công {date(order.order.completedAt)}{" "}
            <Link href={`/store-orders/${order.order.id}`} className="underline">Xem đơn</Link>
          </p>
          <div className="space-y-1">
            <Select
              aria-label="Dòng sản phẩm"
              required
              hasError={!!formErrors.lineId}
              value={form.lineId}
              onChange={(event) => {
                setForm({ ...form, lineId: event.target.value, assetId: "" });
                clearFormError("lineId");
                clearFormError("assetId");
                clearFormError("quantity");
              }}
            >
              <option value="">Chọn sản phẩm trong đơn</option>
              {order.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.productName} — {item.variantName} (đã mua {item.quantity})
                </option>
              ))}
            </Select>
            <FieldError message={formErrors.lineId} />
          </div>
          {units.length ? (
            <div className="space-y-1">
              <Select
                aria-label="Tài sản đã giao"
                required
                hasError={!!formErrors.assetId}
                value={form.assetId}
                onChange={(event) => {
                  setForm({ ...form, assetId: event.target.value });
                  clearFormError("assetId");
                }}
              >
                <option value="">Chọn tài sản (mã/serial) khách mang đến</option>
                {units.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.assetCode}{asset.serialNumber ? ` · Serial ${asset.serialNumber}` : ""}
                  </option>
                ))}
              </Select>
              <FieldError message={formErrors.assetId} />
            </div>
          ) : (
            <div className="space-y-1">
              <Input
                aria-label="Số lượng"
                type="number"
                min={1}
                max={line?.quantity}
                required
                hasError={!!formErrors.quantity}
                value={form.quantity}
                onChange={(event) => {
                  setForm({ ...form, quantity: event.target.value });
                  clearFormError("quantity");
                }}
              />
              <FieldError message={formErrors.quantity} />
            </div>
          )}
          {coverage && <p className="text-sm text-muted-foreground md:col-span-2">{coverage.label}</p>}
          <Select aria-label="Loại yêu cầu" value={coverage?.inWarranty ? form.kind : "PAID_REPAIR"} disabled={!coverage?.inWarranty} onChange={(event) => setForm({ ...form, kind: event.target.value as WarrantyKind })}>
            <option value="WARRANTY">Bảo hành (còn hạn, chờ đối tác kiểm tra)</option>
            <option value="PAID_REPAIR">Sửa có phí</option>
          </Select>
          <Input aria-label="Cách nhận sản phẩm" placeholder="Cách nhận sản phẩm (khách mang đến, shipper nhận…)" value={form.intakeNote} onChange={(event) => setForm({ ...form, intakeNote: event.target.value })} />
          <div className="space-y-1 md:col-span-2">
            <Textarea
              aria-label="Mô tả lỗi"
              required
              maxLength={4000}
              hasError={!!formErrors.issueDescription}
              placeholder="Mô tả lỗi khách báo"
              value={form.issueDescription}
              onChange={(event) => {
                setForm({ ...form, issueDescription: event.target.value });
                clearFormError("issueDescription");
              }}
            />
            <FieldError message={formErrors.issueDescription} />
          </div>
          <Button type="submit" disabled={busy} className="md:col-span-2">
            {busy ? "Đang lưu..." : "Tạo yêu cầu"}
          </Button>
        </form>
      )}
    </section>
  );
}

function WarrantyDetail({
  farmId,
  warranty,
  onChanged,
  onRefresh,
}: {
  farmId: string;
  warranty: WarrantyRequest;
  onChanged: (updated: WarrantyRequest) => void;
  onRefresh: () => void;
}) {
  const request = useAuthenticatedRequest();
  const [step, setStep] = useState<ActionStep | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(chosen: ActionStep, approved?: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, string | boolean | undefined> = { action: chosen.action };
      for (const field of chosen.fields)
        if (field !== "approved") body[field] = values[field]?.trim() || undefined;
      if (approved !== undefined) body.approved = approved;
      const { data } = await runWarrantyAction(request, farmId, warranty.id, body as { action: ActionStep["action"] });
      onChanged(data);
    } catch (failure) {
      setError(warrantyErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<string, string> = {
    partnerName: "Đối tác sửa chữa",
    quoteAmount: "Báo giá (VND)",
    result: "Kết quả đối tác báo",
    actualCost: "Chi phí thực tế (VND)",
    note: step?.action === "cancel" ? "Lý do hủy" : "Ghi chú",
  };

  const steps: WarrantyStatus[] = ["RECEIVED", "AT_PARTNER", "AWAITING_CUSTOMER", "IN_REPAIR", "BACK_FROM_PARTNER", "EXCHANGING", "CLOSED"];
  const activeStep = steps.indexOf(warranty.status);
  const isCancelled = warranty.status === "CANCELLED";
  const candidates = nextSteps(warranty);
  const coverage = warrantyCoverage(warranty.completedAt, warranty.warrantyMonths);
  const cardClass = "rounded-2xl border border-orange-200 bg-white p-4 shadow-sm";

  return (
    <div className="space-y-4">
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-stone-600"><Link href="/" aria-label="Trang chủ" className="hover:text-orange-800">⌂</Link><span>›</span><Link href="/store-orders" className="hover:text-orange-800">Cửa hàng</Link><span>›</span><Link href="/store-warranties" className="hover:text-orange-800">Bảo hành</Link><span>›</span><span className="font-semibold text-[#54240f]">Chi tiết {warranty.code}</span></nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/store-warranties" className="inline-flex h-10 items-center gap-2 rounded-lg border border-orange-200 bg-white px-4 text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"><ArrowLeft className="size-4" aria-hidden="true" />Quay lại danh sách</Link>
        <Button type="button" variant="outline" onClick={onRefresh} className="h-10 gap-2 border-orange-200 text-[#54240f] hover:bg-orange-50"><RefreshCw className="size-4" aria-hidden="true" />Tải lại</Button>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold tracking-tight text-[#54240f] sm:text-3xl">Chi tiết {warranty.code}</h1><WarrantyStatusBadge status={warranty.status} /></div>
        <p className="mt-1 text-sm text-stone-600">Tiếp nhận lúc: {formatDateTime(warranty.receivedAt)} <span className="mx-2 text-stone-300">|</span> Loại: {WARRANTY_KIND_LABELS[warranty.kind]}</p>
      </div>

      <section className={cn(cardClass, "space-y-4")}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {steps.map((current, index) => {
            const Icon = warrantyStatusIcon(current);
            const done = !isCancelled && index < activeStep;
            const active = !isCancelled && index === activeStep;
            return <div key={current} className="relative flex flex-col items-center text-center">
              {index > 0 && <span className={cn("absolute right-1/2 top-5 hidden h-0.5 w-full md:block", done || active ? "bg-orange-400" : "bg-stone-200")} />}
              <span className={cn("relative z-10 flex size-10 items-center justify-center rounded-full border-2", done ? "border-green-600 bg-green-600 text-white" : active ? "border-orange-500 bg-orange-100 text-orange-700 ring-4 ring-orange-50" : "border-stone-300 bg-white text-stone-400")}><Icon className="size-5" /></span>
              <span className={cn("mt-2 text-xs font-semibold leading-4 sm:text-sm", done ? "text-green-700" : active ? "text-orange-800" : "text-stone-500")}>{WARRANTY_STATUS_LABELS[current]}</span>
              <span className="mt-1 text-xs text-stone-500">{index === 0 ? formatDateTime(warranty.receivedAt) : active && warranty.closedAt ? formatDateTime(warranty.closedAt) : ""}</span>
            </div>;
          })}
        </div>
        {isCancelled && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">Yêu cầu bảo hành đã bị hủy{warranty.cancelReason ? `: ${warranty.cancelReason}` : "."}</div>}
        {candidates.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3"><p className="text-sm text-[#54240f]"><strong className="mr-2">Bước tiếp theo:</strong>{candidates.map((candidate) => candidate.label).join(" · ")}</p><div className="flex flex-wrap gap-2">{candidates.map((candidate) => <Button key={candidate.action} size="sm" variant={step?.action === candidate.action ? "default" : "outline"} disabled={busy} onClick={() => (candidate.fields.length ? setStep(candidate) : void run(candidate))}>{candidate.label}</Button>)}</div></div>}
      </section>

      {error && <ErrorAlert message={error} />}
      {step && <section className={cn(cardClass, "space-y-3")}><h2 className="font-semibold text-[#54240f]">{step.label}</h2><div className="grid gap-3 md:grid-cols-2">{step.fields.filter((field) => field !== "approved").map((field) => <Input key={field} aria-label={labels[field]} placeholder={labels[field]} inputMode={field === "quoteAmount" || field === "actualCost" ? "numeric" : undefined} value={values[field] ?? ""} onChange={(event) => setValues({ ...values, [field]: event.target.value })} />)}{step.fields.includes("approved") ? <div className="flex gap-2 md:col-span-2"><Button disabled={busy} onClick={() => void run(step, true)}>Khách đồng ý</Button><Button variant="outline" disabled={busy} onClick={() => void run(step, false)}>Khách từ chối</Button></div> : <Button disabled={busy} onClick={() => void run(step)} className="md:col-span-2">Lưu: {step.label}</Button>}</div></section>}

      <div className="grid gap-3 xl:grid-cols-3">
        <DetailCard title="Thông tin yêu cầu bảo hành" icon={<ShieldCheck className="size-5 text-orange-700" />}><DetailRow label="Mã yêu cầu" value={<strong>{warranty.code}</strong>} /><DetailRow label="Loại bảo hành" value={WARRANTY_KIND_LABELS[warranty.kind]} /><DetailRow label="Thời điểm tiếp nhận" value={formatDateTime(warranty.receivedAt)} /></DetailCard>
        <DetailCard title="Thông tin sản phẩm" icon={<PackageCheck className="size-5 text-orange-700" />}><DetailRow label="Sản phẩm" value={warranty.productName} /><DetailRow label="Biến thể" value={warranty.variantName} /><DetailRow label="Số lượng" value={String(warranty.quantity)} />{warranty.assetCode && <DetailRow label="Mã tài sản" value={`${warranty.assetCode}${warranty.assetSerialNumber ? ` · SN ${warranty.assetSerialNumber}` : ""}`} />}</DetailCard>
        <DetailCard title="Thông tin đơn hàng" icon={<ExternalLink className="size-5 text-orange-700" />}><DetailRow label="Mã đơn hàng" value={<Link className="font-semibold text-orange-700 hover:underline" href={`/store-orders/${warranty.orderId}`}>{warranty.orderCode}</Link>} /><DetailRow label="Ngày mua" value={formatDateTime(warranty.completedAt)} /><DetailRow label="Thời hạn bảo hành" value={warranty.warrantyMonths == null ? "Chưa ghi nhận" : warranty.warrantyMonths === 0 ? "Không áp dụng" : `${warranty.warrantyMonths} tháng`} /></DetailCard>
        <DetailCard title="Vấn đề & phạm vi bảo hành" icon={<Clock3 className="size-5 text-orange-700" />}><DetailRow label="Mô tả vấn đề" value={warranty.issueDescription} /><DetailRow label="Phạm vi" value={<Badge className={cn("border", coverage.inWarranty ? "border-green-200 bg-green-100 text-green-800" : "border-amber-200 bg-amber-100 text-amber-800")}>{coverage.inWarranty ? "Thuộc phạm vi bảo hành" : "Sửa chữa tính phí"}</Badge>} /><p className="pt-1 text-xs text-stone-600">{coverage.label}</p>{warranty.intakeNote && <DetailRow label="Cách nhận" value={warranty.intakeNote} />}</DetailCard>
        <DetailCard title="Thông tin đối tác & báo giá" icon={<Wrench className="size-5 text-orange-700" />}><DetailRow label="Đối tác sửa chữa" value={warranty.partnerName ?? "Chưa chỉ định"} /><DetailRow label="Báo giá sửa chữa" value={warranty.quoteAmount ? formatOrderMoney(warranty.quoteAmount) : "Chưa có báo giá"} /><DetailRow label="Nội dung báo giá / kết quả" value={warranty.result ?? "—"} />{warranty.actualCost && <DetailRow label="Chi phí thực tế" value={formatOrderMoney(warranty.actualCost)} />}{warranty.exchangeIssue && <DetailRow label="Phiếu xuất đổi" value={<Link className="text-orange-700 hover:underline" href={`/issues?id=${warranty.exchangeIssue.id}`}>{warranty.exchangeIssue.issueCode ?? "Mở phiếu"} · {warranty.exchangeIssue.status === "CONFIRMED" ? "Kho đã xuất" : "Chờ kho xác nhận"}</Link>} />}</DetailCard>
        <DetailCard title="Quyết định của khách" icon={<CheckCircle2 className="size-5 text-orange-700" />}><DetailRow label="Trạng thái" value={<Badge className={cn("border", warranty.customerApproved === true ? "border-green-200 bg-green-100 text-green-800" : warranty.customerApproved === false ? "border-red-200 bg-red-100 text-red-800" : "border-amber-200 bg-amber-100 text-amber-800")}>{warranty.customerApproved === true ? "Đồng ý" : warranty.customerApproved === false ? "Từ chối" : "Chưa có phản hồi"}</Badge>} /><DetailRow label="Ghi chú" value={warranty.customerDecisionNote ?? "Đang chờ khách phản hồi"} /></DetailCard>
      </div>
      <DetailCard title="Lịch sử xử lý" icon={<Clock3 className="size-5 text-orange-700" />}><ol className="space-y-0">{[[formatDateTime(warranty.receivedAt), "Tiếp nhận yêu cầu bảo hành", `Nhận sản phẩm ${warranty.productName} từ khách và lập yêu cầu.`], ...(warranty.closedAt ? [[formatDateTime(warranty.closedAt), WARRANTY_STATUS_LABELS[warranty.status], warranty.result ?? "Đã hoàn tất xử lý yêu cầu."]] : [])].map(([time, title, description], index) => <li key={`${time}-${index}`} className="grid grid-cols-[24px_140px_1fr] gap-3 border-b border-orange-100 py-3 last:border-0"><span className={cn("mt-1 size-3 rounded-full", index === 0 ? "bg-sky-500" : "bg-green-600")} /><span className="text-sm text-stone-600">{time}</span><span><strong className="block text-sm text-[#54240f]">{title}</strong><span className="text-sm text-stone-700">{description}</span></span></li>)}</ol></DetailCard>
    </div>
  );
}

function DetailCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm"><h2 className="mb-2 flex items-center gap-2 border-b border-orange-100 pb-2 font-bold text-[#54240f]">{icon}{title}</h2><div className="divide-y divide-orange-100">{children}</div></section>;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(105px,.8fr)_minmax(0,1.2fr)] gap-3 py-2 text-sm"><dt className="text-stone-600">{label}</dt><dd className="min-w-0 break-words font-medium text-stone-900">{value}</dd></div>;
}
