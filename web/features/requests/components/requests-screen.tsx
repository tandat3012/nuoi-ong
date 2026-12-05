"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, ClipboardList, RefreshCw, SlidersHorizontal, Wrench } from "lucide-react";
import { useAuthContext, useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { useNotificationRefresh } from "@/features/notifications";
import { HistoryPanel } from "@/features/history";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { Button } from "@/shared/components/ui/button";
import { EmptyState } from "@/shared/components/ui/empty-state";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Pagination } from "@/shared/components/ui/pagination";
import { Select } from "@/shared/components/ui/select";
import { DateRangeFilter } from "@/shared/components/ui/date-range-filter";
import { getRequestById, getRequests } from "../api/requests.api";
import { parseRequestsQuery, REQUEST_STATUS_LABELS, requestActions, requestsHref } from "../requests.logic";
import type { RequestDetail, RequestRow, RequestStatusFilter } from "../types/request";
import { RequestCard } from "./request-card";
import { requestFailureMessage } from "./request-error";
import { RequestReview } from "./request-review";
import { BeeLoader } from "@/shared/components/ui/bee-loader";

export function RequestsScreen() {
  const { selectedFarmId, isLoading, error } = useAuthContext();
  const notificationRevision = useNotificationRefresh();
  const { membership } = useFarmMembership();
  if (isLoading) return <BeeLoader label="Đang tải thông tin trang trại…" />;
  if (error) return <ErrorAlert message="Không thể tải quyền truy cập trang trại. Vui lòng tải lại trang." />;
  if (!selectedFarmId || !membership) return <p role="status">Vui lòng chọn trang trại để xem yêu cầu.</p>;
  return <FarmRequestsScreen key={`${selectedFarmId}:${membership.roles.join(",")}:${notificationRevision}`} farmId={selectedFarmId} roles={membership.roles} />;
}

function FarmRequestsScreen({ farmId, roles }: { farmId: string; roles: readonly string[] }) {
  const request = useAuthenticatedRequest();
  const params = useSearchParams();
  const router = useRouter();
  const query = parseRequestsQuery(params, roles);
  const { type, status, page, id } = query;
  const [revision, setRevision] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [list, setList] = useState<{
    key: string;
    response?: PaginatedResponse<RequestRow>;
    error?: string;
  } | null>(null);
  const [detail, setDetail] = useState<{
    key: string;
    row?: RequestDetail;
    error?: string;
  } | null>(null);
  const { dateFrom, dateTo } = query;
  const listKey = `${type}:${status}:${page}:${dateFrom ?? ""}:${dateTo ?? ""}:${revision}`;
  const detailKey = `${type}:${id}:${revision}`;
  const reload = () => setRevision((value) => value + 1);

  useEffect(() => {
    let cancelled = false;
    void getRequests(request, farmId, type, { status, page, dateFrom, dateTo })
      .then((response) => {
        if (cancelled) return;
        const lastPage = Math.max(1, response.page.totalPages);
        if (page > lastPage) {
          router.replace(requestsHref({ type, status, page: lastPage, id }), { scroll: false });
          return;
        }
        setList({ key: listKey, response });
      })
      .catch((failure) => {
        if (!cancelled) setList({ key: listKey, error: requestFailureMessage(failure) });
      });
    return () => { cancelled = true; };
  }, [request, farmId, type, status, page, dateFrom, dateTo, listKey, router, id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void getRequestById(request, farmId, type, id)
      .then(({ data }) => {
        if (!cancelled) setDetail({ key: detailKey, row: data });
      })
      .catch((failure) => {
        if (!cancelled) setDetail({ key: detailKey, error: requestFailureMessage(failure) });
      });
    return () => { cancelled = true; };
  }, [request, farmId, type, id, detailKey]);

  const currentList = list?.key === listKey ? list : null;
  const currentDetail = detail?.key === detailKey ? detail : null;
  const listHref = requestsHref({ ...query, id: undefined });

  if (id) {
    const row = currentDetail?.row;
    const maintenance = row ? "maintenanceType" in row : type === "maintenance";
    const canAct = row ? Object.values(requestActions(roles, row.status, maintenance)).some(Boolean) : false;
    return <div className="min-w-0 space-y-5 sm:space-y-6">
      <Link href={listHref} className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <ArrowLeft className="size-4" aria-hidden="true" /> Danh sách yêu cầu
      </Link>
      <PageHeader
        title="Chi tiết yêu cầu"
        description="Thông tin tài sản, diễn biến xử lý và lịch sử thay đổi."
        actions={<Button variant="outline" onClick={reload}><RefreshCw className="size-4" aria-hidden="true" />Tải lại</Button>}
      />
      {actionError && <ErrorAlert message={actionError} />}
      {!currentDetail ? <BeeLoader label="Đang tải yêu cầu…" />
        : currentDetail.error ? <ErrorAlert message={currentDetail.error} onRetry={reload} />
          : row && <>
            {canAct && row.status === "PENDING_APPROVAL" && <section aria-labelledby="request-actions-heading" className="flex flex-col gap-4 rounded-2xl border border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <h3 id="request-actions-heading" className="font-semibold">Thao tác yêu cầu</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Chọn thao tác phù hợp với thông tin và trạng thái yêu cầu.</p>
                </div>
                <RequestReview farmId={farmId} row={row} roles={roles} onChanged={reload} onError={setActionError} />
              </section>}
            <RequestCard row={row} detail />
            <HistoryPanel key={`${type}:${id}`} farmId={farmId} entityType={type === "maintenance" ? "MAINTENANCE_REQUEST" : "ASSET_TRANSFER_REQUEST"} entityId={id} revision={revision} />
          </>}
    </div>;
  }

  return <div className="min-w-0 space-y-5 sm:space-y-6">
    <PageHeader title="Yêu cầu" description="Theo dõi và xử lý yêu cầu bảo trì hoặc chuyển tài sản trong trang trại."
      actions={<Button variant="outline" onClick={reload}><RefreshCw className="size-4" aria-hidden="true" />Tải lại</Button>} />

    <section aria-label="Loại yêu cầu" className="grid gap-3 sm:grid-cols-2">
      {(["maintenance", "transfer"] as const).map((value) => {
        const active = type === value;
        const Icon = value === "maintenance" ? Wrench : ArrowRightLeft;
        const label = value === "maintenance" ? "Yêu cầu bảo trì" : "Yêu cầu chuyển tài sản";
        return <Link key={value} href={requestsHref({ ...query, type: value, page: 1, id: undefined })}
          aria-current={active ? "page" : undefined}
          className={`group flex min-h-20 items-center justify-between gap-4 rounded-xl border px-4 py-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-5 ${active ? "border-primary/50 bg-primary/5 shadow-xs" : "border-border bg-card hover:border-primary/30 hover:bg-muted/30"}`}>
          <span className="flex min-w-0 items-center gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><Icon className="size-5" aria-hidden="true" /></span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{value === "maintenance" ? "Tạo lịch sửa chữa hoặc kiểm tra tài sản" : "Điều phối tài sản giữa các vị trí"}</span></span>
          </span>
          {active && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Đang chọn" />}
        </Link>;
      })}
    </section>

    <section aria-labelledby="requests-filter-heading" className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <div className="mb-4 flex items-center gap-2 border-b border-border pb-3">
        <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 id="requests-filter-heading" className="text-sm font-semibold">Bộ lọc tìm kiếm</h2>
      </div>
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,0.9fr)_minmax(12rem,1fr)_minmax(12rem,1fr)_auto_auto]">
        <label className="grid min-w-0 gap-1 text-sm font-medium text-foreground">
          <span>Trạng thái hồ sơ</span>
          <Select value={status} onChange={(event) => router.push(requestsHref({
            ...query, status: event.target.value as RequestStatusFilter, page: 1, id: undefined,
          }), { scroll: false })}>
            <option value="ALL">Tất cả trạng thái</option>
            {Object.entries(REQUEST_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </label>
        <DateRangeFilter
          key={`${type}:${dateFrom ?? ""}:${dateTo ?? ""}`}
          layout="inline"
          initialRange={{ dateFrom: dateFrom ?? "", dateTo: dateTo ?? "" }}
          onApply={(range) => router.push(requestsHref({ ...query, ...range, page: 1, id: undefined }), { scroll: false })}
        />
      </div>
    </section>

    {actionError && <ErrorAlert message={actionError} />}
    <section aria-label="Danh sách yêu cầu" className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <header className="flex flex-col gap-2 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="size-5 text-primary" aria-hidden="true" />
          <h2 className="font-semibold">Danh sách {type === "maintenance" ? "bảo trì" : "chuyển tài sản"}</h2>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {currentList?.response ? <><strong className="font-semibold text-foreground">{currentList.response.page.totalItems}</strong> yêu cầu phù hợp</> : "Đang cập nhật danh sách"}
        </p>
      </header>
      {!currentList ? <BeeLoader label="Đang tải danh sách…" />
        : currentList.error ? <ErrorAlert className="m-4" message={currentList.error} onRetry={reload} />
          : currentList.response && <>
            {!currentList.response.data.length
              ? <EmptyState icon={ClipboardList} title="Chưa có yêu cầu phù hợp" description="Thử đổi trạng thái lọc hoặc quay lại sau khi có yêu cầu mới." className="py-12" />
              : <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-left text-base">
                  <caption className="sr-only">Danh sách {type === "maintenance" ? "yêu cầu bảo trì" : "yêu cầu chuyển tài sản"}</caption>
                  <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3.5">Mã tài sản</th>
                      <th scope="col" className="px-4 py-3.5">Vật tư / thiết bị</th>
                      <th scope="col" className="px-4 py-3.5">Loại yêu cầu / nội dung</th>
                      <th scope="col" className="px-4 py-3.5">Ngày gửi</th>
                      <th scope="col" className="px-4 py-3.5">Người gửi</th>
                      <th scope="col" className="px-4 py-3.5">Trạng thái</th>
                      <th scope="col" className="w-28 px-4 py-3.5 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {currentList.response.data.map((row) => {
                      const detailHref = requestsHref({ ...query, id: row.id });
                      return <RequestCard key={row.id} row={row} href={detailHref} onOpen={() => router.push(detailHref)} />;
                    })}
                  </tbody>
                </table>
              </div>}
            <Pagination pageInfo={currentList.response.page} itemLabel="yêu cầu" onPageChange={(nextPage) => router.push(
              requestsHref({ ...query, page: nextPage, id: undefined }), { scroll: false },
            )} />
          </>}
    </section>
  </div>;
}
