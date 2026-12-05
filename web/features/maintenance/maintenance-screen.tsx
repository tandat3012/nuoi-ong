"use client";

import { MAINTENANCE_STATUSES, maintenanceActions, maintenanceDate, MAINTENANCE_TYPES } from "./maintenance.logic";
import {
  MaintenanceRecordCard,
  MaintenanceStatusBadge,
  type MaintenanceRecord,
} from "./maintenance-record-card";
import { Badge } from "@/shared/components/ui/badge";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ArrowLeft, ArrowRight, CalendarDays, RefreshCw, Plus, SlidersHorizontal, Wrench } from "lucide-react";
import {
  hasAnyRole,
  MAINTENANCE_SCHEDULE_ROLES,
} from "@/features/auth/farm-roles";
import { MaintenanceActions } from "./maintenance-actions";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { useNotificationRefresh } from "@/features/notifications";
import { assetError } from "@/features/assets/asset.logic";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Pagination } from "@/shared/components/ui/pagination";
import { Select } from "@/shared/components/ui/select";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { DateRangeFilter } from "@/shared/components/ui/date-range-filter";
import { formatAssetPrice } from "@/features/assets/asset.logic";
import { MaintenanceSummaryBar, type MaintenanceSummary } from "./maintenance-summary-bar";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";

type MaintenanceListResponse = PaginatedResponse<MaintenanceRecord> & {
  summary: MaintenanceSummary;
};

function MaintenanceList({
  farmId,
  roles,
  memberId,
  recordId,
  assetId,
}: {
  farmId: string;
  roles: readonly string[];
  memberId?: string;
  recordId?: string;
  assetId?: string;
}) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const [today, setToday] = useState(() => Date.now());
  const [rangeKey, setRangeKey] = useState(0);
  const [query, setQuery] = useState<{
    page: number;
    status: string;
    recordId?: string;
    assetId?: string;
    dateFrom?: string;
    dateTo?: string;
  }>({ page: 1, status: "", recordId, assetId });
  const [result, setResult] = useState<{
    query: typeof query;
    response?: MaintenanceListResponse;
    error?: string;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    void request<MaintenanceListResponse>("/maintenance-records", {
      params: {
        farmId,
        recordId: query.recordId,
        assetId: query.assetId,
        page: query.page,
        pageSize: 20,
        status: query.status || undefined,
        dateFrom: query.dateFrom || undefined,
        dateTo: query.dateTo || undefined,
      },
    })
      .then((response) => {
        if (!alive) return;
        if (query.page > Math.max(1, response.page.totalPages)) {
          setQuery({ ...query, page: Math.max(1, response.page.totalPages) });
          return;
        }
        setToday(Date.now());
        setResult({ query, response });
      })
      .catch((error) => {
        if (alive) setResult({ query, error: assetError(error).message });
      });
    return () => {
      alive = false;
    };
  }, [request, farmId, query]);
  const current = result?.query === query ? result : null;
  const hasActiveFilters = Boolean(
    query.status || query.recordId || query.assetId || query.dateFrom || query.dateTo,
  );

  const selectedRecord = query.recordId ? current?.response?.data[0] : undefined;
  if (query.recordId) {
    if (!current) return <BeeLoader label="Đang tải hồ sơ bảo trì…" />;
    if (current.error)
      return (
        <div className="space-y-5">
          <Link href="/maintenance" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <ArrowLeft className="size-4" aria-hidden="true" /> Danh sách bảo trì
          </Link>
          <ErrorAlert message={current.error} onRetry={() => setQuery({ ...query })} />
        </div>
      );
    if (!selectedRecord)
      return (
        <div className="space-y-5">
          <Link href="/maintenance" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <ArrowLeft className="size-4" aria-hidden="true" /> Danh sách bảo trì
          </Link>
          <EmptyState icon={Wrench} title="Không tìm thấy hồ sơ bảo trì" description="Hồ sơ có thể đã bị xóa hoặc bạn không có quyền xem." />
        </div>
      );

    return (
      <div className="min-w-0 space-y-6">
        <Link href="/maintenance" className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <ArrowLeft className="size-4" aria-hidden="true" /> Danh sách bảo trì
        </Link>
        <PageHeader
          title={`Phiếu bảo trì ${selectedRecord.returnCode}`}
          description="Thông tin lịch, quá trình sửa chữa, nghiệm thu và nhập lại thiết bị."
          badge={<MaintenanceStatusBadge status={selectedRecord.status} size="large" />}
          actions={
            <Button variant="outline" disabled={!current} onClick={() => setQuery({ ...query })}>
              <RefreshCw className="size-4" aria-hidden="true" /> Tải lại
            </Button>
          }
        />
        <MaintenanceRecordCard
          record={selectedRecord}
          roles={roles}
          now={today}
          farmId={farmId}
          defaultExpanded
          detailView
          showActionPanel={maintenanceActions(selectedRecord, roles, memberId).length > 0}
          actions={
            <MaintenanceActions
              record={selectedRecord}
              farmId={farmId}
              roles={roles}
              memberId={memberId}
              onSaved={() => setQuery({ ...query })}
            />
          }
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Bảo trì & sửa chữa"
        description="Theo dõi lịch bảo trì, kết quả nghiệm thu và nhập lại thiết bị."
        actions={
          <>
            <Link
              href="/assets"
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-md px-4 text-sm font-semibold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${managementPrimaryActionClassName}`}
            >
              <Plus className="size-4" aria-hidden="true" />
              {hasAnyRole(roles, MAINTENANCE_SCHEDULE_ROLES)
                ? "Chọn tài sản để lập lịch"
                : "Xem tài sản"}
            </Link>
            <Button
              variant="outline"
              disabled={!current}
              onClick={() => setQuery({ ...query })}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Tải lại
            </Button>
          </>
        }
      />
      <MaintenanceSummaryBar summary={current?.response?.summary} />
      <section
        aria-label="Bộ lọc tìm kiếm"
        className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-2xs sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/50 pb-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Bộ lọc tìm kiếm
          </h2>
          <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-muted-foreground">
            {current?.response && (
              <span aria-live="polite">
                <strong className="font-semibold text-foreground">
                  {current.response.page.totalItems}
                </strong>{" "}
                hồ sơ{query.status ? " phù hợp" : " trong trang trại"}
              </span>
            )}
            {query.assetId && <Badge variant="info">Đang xem lịch của tài sản</Badge>}
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  router.replace("/maintenance");
                  setQuery({ page: 1, status: "" });
                  setRangeKey((value) => value + 1);
                }}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                Xem tất cả
              </Button>
            )}
          </div>
        </div>

        <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,0.9fr)_minmax(12rem,1fr)_minmax(12rem,1fr)_auto_auto]">
          <label className="grid min-w-0 gap-1 text-sm font-medium text-foreground">
            <span>Trạng thái hồ sơ</span>
            <Select
              value={query.status}
              onChange={(event) =>
                setQuery({ ...query, page: 1, status: event.target.value })
              }
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(MAINTENANCE_STATUSES).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <DateRangeFilter
            key={rangeKey}
            layout="inline"
            onApply={(range) => setQuery({ ...query, ...range, page: 1 })}
          />
        </div>
      </section>
      <section className="min-w-0" aria-label="Danh sách bảo trì">
        {!current ? (
          <BeeLoader label="Đang tải bảo trì…" />
        ) : current.error ? (
          <ErrorAlert
            className="m-4"
            message={current.error}
            onRetry={() => setQuery({ ...query })}
          />
        ) : (
          <>
            {!current.response?.data.length ? (
              <div className="rounded-xl border border-border bg-card">
                <EmptyState
                  icon={Wrench}
                  title={
                    hasActiveFilters
                      ? "Không tìm thấy hồ sơ phù hợp"
                      : "Chưa có lịch bảo trì"
                  }
                  description={
                    hasActiveFilters
                      ? "Thử chọn trạng thái khác hoặc xem tất cả hồ sơ của trang trại."
                      : "Mở tài sản và chọn Lên lịch bảo trì để bắt đầu theo dõi."
                  }
                  action={
                    hasActiveFilters ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          router.replace("/maintenance");
                          setQuery({ page: 1, status: "" });
                          setRangeKey((value) => value + 1);
                        }}
                      >
                        Xem tất cả hồ sơ
                      </Button>
                    ) : (
                      <Link
                        href="/assets"
                        className="text-sm font-medium text-primary underline underline-offset-4"
                      >
                        Mở danh sách tài sản
                      </Link>
                    )
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4">
                  <h2 className="text-base font-semibold">Danh sách phiếu bảo trì</h2>
                  <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-sm text-muted-foreground">
                    {current.response?.page.totalItems ?? 0} hồ sơ
                  </span>
                </div>
                <table className="w-full min-w-[980px] text-left text-base">
                  <caption className="sr-only">Danh sách phiếu bảo trì</caption>
                  <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3.5">Mã phiếu</th>
                      <th scope="col" className="px-4 py-3.5">Vật tư / thiết bị</th>
                      <th scope="col" className="px-4 py-3.5">Lịch bảo trì</th>
                      <th scope="col" className="px-4 py-3.5">Đơn vị bảo trì</th>
                      <th scope="col" className="px-4 py-3.5">Trạng thái</th>
                      <th scope="col" className="px-4 py-3.5 text-right">Chi phí</th>
                      <th scope="col" className="px-4 py-3.5 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {current.response?.data.map((record) => (
                      <tr
                        key={record.id}
                        role="link"
                        tabIndex={0}
                        aria-label={`Mở chi tiết phiếu bảo trì ${record.returnCode}`}
                        onClick={() => router.push(`/maintenance?id=${encodeURIComponent(record.id)}`)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") router.push(`/maintenance?id=${encodeURIComponent(record.id)}`);
                        }}
                        className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary"
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                            {record.returnCode}
                          </span>
                        </td>
                        <td className="max-w-[280px] px-4 py-3">
                          <div className="line-clamp-1 text-sm font-semibold text-foreground">{record.assetCode || "—"}</div>
                          <div className="line-clamp-1 text-sm text-muted-foreground">{record.itemName || "Tài sản chưa rõ"}</div>
                          <div className="mt-0.5 text-xs text-muted-foreground">{MAINTENANCE_TYPES[record.maintenanceType] ?? record.maintenanceType}</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                          <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />{maintenanceDate(record.scheduledAt, false)}</span>
                        </td>
                        <td className="max-w-[190px] px-4 py-3 text-sm text-muted-foreground"><span className="line-clamp-2">{record.supplierName || "—"}</span></td>
                        <td className="whitespace-nowrap px-4 py-3"><MaintenanceStatusBadge status={record.status} /></td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium tabular-nums">{formatAssetPrice(record.totalCost)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(event) => { event.stopPropagation(); router.push(`/maintenance?id=${encodeURIComponent(record.id)}`); }}
                            className="h-9 gap-1 text-sm font-medium text-primary hover:bg-secondary/60"
                            aria-label={`Chi tiết phiếu ${record.returnCode}`}
                          >
                            Chi tiết <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {current.response && (
              <Pagination
                className="rounded-xl border border-border"
                pageInfo={current.response.page}
                itemLabel="hồ sơ"
                onPageChange={(page) => setQuery({ ...query, page })}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}

function MaintenanceContent() {
  const search = useSearchParams();
  const recordId = search.get("id") ?? undefined;
  const assetId = search.get("assetId") ?? undefined;
  const notificationRevision = useNotificationRefresh();
  const { selectedFarmId, isLoading, error, data } = useAuthContext();
  if (isLoading) return <BeeLoader label="Đang tải trang trại…" />;
  if (error)
    return (
      <ErrorAlert message="Không tải được quyền truy cập trang trại. Vui lòng tải lại trang." />
    );
  if (!selectedFarmId)
    return <p role="status">Vui lòng chọn trang trại để xem bảo trì.</p>;
  return (
    <MaintenanceList
      key={`${selectedFarmId}:${recordId ?? ""}:${assetId ?? ""}:${notificationRevision}`}
      farmId={selectedFarmId}
      recordId={recordId}
      assetId={assetId}
      roles={
        data?.memberships.find((m) => m.farm.id === selectedFarmId)?.roles ?? []
      }
      memberId={
        data?.memberships.find((m) => m.farm.id === selectedFarmId)?.memberId
      }
    />
  );
}

export function MaintenanceScreen() {
  return (
    <Suspense fallback={<BeeLoader label="Đang tải bảo trì…" />}>
      <MaintenanceContent />
    </Suspense>
  );
}
