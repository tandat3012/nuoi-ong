"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { DateInput } from "@/shared/components/ui/date-input";
import { Pagination } from "@/shared/components/ui/pagination";
import { Select } from "@/shared/components/ui/select";
import { getStoreOrders } from "../store-orders.api";
import {
  formatOrderMoney,
  orderErrorMessage,
} from "@/features/commerce/orders/order.logic";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type StoreOrderFilters,
} from "@/features/commerce/orders/types/order";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/features/commerce/orders/components/order-presentation";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { StoreOrderPreviewPanel } from "./store-order-preview-panel";
import { ChevronRight, UserRound, CalendarDays } from "lucide-react";

export function StoreOrdersList({
  farmId,
  customerId,
  customerName,
  layout = "table",
  selectedOrderId,
  onSelectOrder,
}: {
  farmId: string;
  customerId?: string;
  customerName?: string;
  layout?: "table" | "master-detail";
  selectedOrderId?: string | null;
  onSelectOrder?: (id: string | null) => void;
}) {
  const request = useAuthenticatedRequest();
  const [filters, setFilters] = useState<StoreOrderFilters>({
    page: 1,
    pageSize: layout === "master-detail" ? 8 : 20,
    customerId,
  });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    filters: StoreOrderFilters;
    response?: PaginatedResponse<Order>;
    error?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getStoreOrders(request, farmId, filters)
      .then((response) => {
        if (cancelled) return;
        if (filters.page > Math.max(1, response.page.totalPages)) {
          setFilters((current) => ({
            ...current,
            page: Math.max(1, response.page.totalPages),
          }));
          return;
        }
        setResult({ filters, response });
      })
      .catch((error: unknown) => {
        if (!cancelled) setResult({ filters, error: orderErrorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, filters, attempt]);

  const current = result?.filters === filters ? result : null;
  const orders = current?.response?.data ?? [];
  useEffect(() => {
    if (layout !== "master-detail" || !current?.response || !onSelectOrder) return;
    if (!orders.length) {
      if (selectedOrderId) onSelectOrder(null);
      return;
    }
    if (!selectedOrderId || !orders.some((order) => order.id === selectedOrderId)) {
      onSelectOrder(orders[0].id);
    }
  }, [layout, current?.response, onSelectOrder, orders, selectedOrderId]);
  const change = (patch: Partial<StoreOrderFilters>) =>
    setFilters((previous) => ({ ...previous, ...patch, page: 1 }));

  return (
    <div className="space-y-5">
      <div className={`grid gap-3 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:grid-cols-2 ${layout === "master-detail" ? "lg:grid-cols-[minmax(280px,1.7fr)_minmax(180px,.8fr)_minmax(190px,.9fr)_minmax(250px,1fr)]" : "lg:grid-cols-4"}`}>
        <label className="space-y-1 text-sm">
          <span>{layout === "master-detail" ? "Tìm đơn hàng" : "Tìm đơn, người nhận hoặc điện thoại"}</span>
          <Input
            type="search"
            value={filters.q ?? ""}
            placeholder="Tìm đơn hàng (mã đơn, tên khách, SĐT...)"
            onChange={(event) => change({ q: event.target.value })}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span>Trạng thái đơn</span>
          <Select
            value={filters.status ?? ""}
            onChange={(event) =>
              change({
                status: (event.target.value || undefined) as
                  OrderStatus | undefined,
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(ORDER_STATUS_LABELS).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm">
          <span>{layout === "master-detail" ? "Trạng thái thanh toán" : "Thanh toán"}</span>
          <Select
            value={filters.paymentStatus ?? ""}
            onChange={(event) =>
              change({
                paymentStatus: (event.target.value || undefined) as
                  PaymentStatus | undefined,
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(PAYMENT_STATUS_LABELS).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        {layout !== "master-detail" && <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={Boolean(filters.codPending)}
            onChange={(event) =>
              change({ codPending: event.target.checked || undefined })
            }
          />
          COD chưa nộp tiền
        </label>}
        <div className={`grid grid-cols-2 gap-2 ${layout === "master-detail" ? "lg:col-span-1" : ""}`}>
          <label className="space-y-1 text-sm">
            <span>Từ ngày</span>
            <DateInput
              value={filters.from ?? ""}
              onValueChange={(value) =>
                change({ from: value || undefined })
              }
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Đến ngày</span>
            <DateInput
              value={filters.to ?? ""}
              onValueChange={(value) =>
                change({ to: value || undefined })
              }
            />
          </label>
        </div>
        {layout !== "master-detail" && <Button
          variant="outline"
          onClick={() => setAttempt((value) => value + 1)}
          className="sm:col-span-2 lg:col-span-4"
        >
          Tải lại
        </Button>}
      </div>
      {!current && <BeeLoader label="Đang tải đơn hàng…" />}
      {current?.error && (
        <ErrorAlert
          message={current.error}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      )}
      {current?.response && (
        layout === "master-detail" ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(360px,0.72fr)_minmax(0,1.28fr)]">
            <section className="flex min-h-[700px] flex-col overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-orange-100 px-4 py-3">
                <h2 className="font-bold text-[#54240f]">Danh sách đơn hàng ({current.response.page.totalItems})</h2>
                <label className="flex items-center gap-2 text-xs text-stone-600">
                  Sắp xếp:
                  <span className="font-semibold text-stone-800">Mới nhất</span>
                </label>
              </div>
              <div className="min-h-0 flex-1 divide-y divide-orange-100 overflow-y-auto">
                {orders.map((order) => {
                  const selected = selectedOrderId === order.id;
                  return (
                    <Link
                      key={order.id}
                      href={`/store-orders/${encodeURIComponent(order.id)}`}
                      onMouseEnter={() => onSelectOrder?.(order.id)}
                      onFocus={() => onSelectOrder?.(order.id)}
                      aria-current={selected ? "true" : undefined}
                      className={`group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-orange-500 ${selected ? "bg-orange-50" : "bg-white"}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="truncate font-bold text-[#54240f]">{order.code}</span>
                          <span className="shrink-0 font-bold text-[#54240f]">{formatOrderMoney(order.total)}</span>
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-xs text-stone-600">
                          <UserRound className="size-3.5 shrink-0" />
                          <span className="truncate">{order.recipientName}</span>
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-stone-600">
                            <CalendarDays className="size-3.5 shrink-0" />
                            {new Date(order.createdAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
                          </span>
                          <OrderStatusBadge status={order.status} />
                        </span>
                      </span>
                      <ChevronRight className={`size-5 shrink-0 text-stone-600 transition-transform group-hover:translate-x-0.5 ${selected ? "text-orange-700" : ""}`} />
                    </Link>
                  );
                })}
                {!orders.length && <p className="p-8 text-center text-sm text-muted-foreground">Không có đơn hàng phù hợp.</p>}
              </div>
              <Pagination
                pageInfo={current.response.page}
                itemLabel="đơn hàng"
                onPageChange={(page) => setFilters((previous) => ({ ...previous, page }))}
                className="flex-col gap-2 px-3 py-3 sm:items-stretch sm:px-3"
              />
            </section>
            <StoreOrderPreviewPanel farmId={farmId} orderId={selectedOrderId ?? null} />
          </div>
        ) : (
        <section className="overflow-hidden rounded-xl border bg-card">
          {customerName && (
            <h2 className="border-b p-4 font-semibold">
              Đơn hàng của {customerName}
            </h2>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <caption className="sr-only">Danh sách đơn hàng cửa hàng</caption>
              <thead className="border-b bg-muted/50">
                <tr>
                  {[
                    "Mã đơn",
                    "Người nhận",
                    "Ngày đặt",
                    "Trạng thái",
                    "Thanh toán",
                    "Tổng",
                  ].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-3 font-medium"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {current.response.data.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3">
                      <Link
                        className="font-semibold text-primary underline"
                        href={`/store-orders/${encodeURIComponent(order.id)}`}
                      >
                        {order.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{order.recipientName}</p>
                      <p className="text-xs text-muted-foreground">
                        {order.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {new Date(order.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentStatusBadge order={order} />
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {formatOrderMoney(order.total)}
                    </td>
                  </tr>
                ))}
                {!current.response.data.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-muted-foreground"
                    >
                      Không có đơn hàng phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            pageInfo={current.response.page}
            itemLabel="đơn hàng"
            onPageChange={(page) =>
              setFilters((previous) => ({ ...previous, page }))
            }
          />
        </section>
        )
      )}
    </div>
  );
}
