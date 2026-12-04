"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useIssueDetail } from "../hooks/use-issue-detail";
import { useCancelIssue } from "../hooks/use-cancel-issue";
import { useConfirmIssue } from "../hooks/use-confirm-issue";
import {
  ISSUE_STATUS_LABELS,
  type IssueDetail as IssueDetailData,
} from "../types/issue";
import { supportsIssueDraftEdit } from "./issue-draft.logic";
import { formatInventoryQuantity } from "@/features/inventory/inventory.logic";
import { InventoryTrackingBadge } from "@/features/inventory/components/inventory-tracking-badge";
import { IssueTypeBadge } from "./issue-type-badge";
import { IssueMaintenancePicker } from "./issue-maintenance-picker";
import { IssueReceipt } from "./issue-receipt";
import { IssueReturn } from "./issue-return";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Button } from "@/shared/components/ui/button";
import { HistoryPanel } from "@/features/history";
import {
  RejectionNotice,
  StockDocumentReview,
  StockDocumentActionPanel,
  stockDocumentActions,
  documentCodeLabel,
  NumberingDetails,
} from "@/features/stock-documents";
import type { StockDocumentViewer } from "@/features/stock-documents/stock-document.logic";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { type ConfirmOptions, useConfirm } from "@/shared/components/ui/confirm-dialog";
import { ArrowLeft, Ban, CalendarDays, Pencil, RefreshCw, Send, Warehouse } from "lucide-react";
import { StockDocumentStatusBadge } from "@/features/stock-documents/stock-document-status-badge";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";

const dateTime = (value: string) => {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
};

export function IssueDetail({
  farmId,
  id,
  onBack,
  viewer,
  onEdit,
  onChanged,
}: {
  farmId: string;
  id: string;
  onBack: () => void;
  viewer: StockDocumentViewer;
  onEdit: (detail: IssueDetailData) => void;
  onChanged?: () => void;
}) {
  const { detail, isLoading, error, reload, revision } = useIssueDetail(farmId, id);
  const actionPending = useRef(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const refresh = () => {
    reload();
    onChanged?.();
  };
  const actions = stockDocumentActions(
    viewer,
    detail?.issue ?? { status: "CANCELLED", createdByMemberId: null },
  );
  const { confirm, isConfirming, confirmError } = useConfirmIssue(
    farmId,
    actions.confirm,
    id,
    detail?.issue.status,
    refresh,
  );
  const { cancel, isCancelling, cancelError } = useCancelIssue(
    farmId,
    actions.cancel,
    id,
    detail?.issue.status,
    refresh,
  );
  const isProcessing = isCancelling || isConfirming;
  const [ask, confirmDialog] = useConfirm();
  async function runAction(
    action: () => Promise<void>,
    options: ConfirmOptions,
  ) {
    if (actionPending.current || isProcessing) return;
    actionPending.current = true;
    if (!(await ask(options))) {
      actionPending.current = false;
      return;
    }
    try {
      await action();
    } finally {
      actionPending.current = false;
    }
  }
  return (
    <section className="space-y-6" aria-label="Chi tiết phiếu xuất">
      {confirmDialog}
      <div className="flex min-w-0 flex-wrap items-center gap-4">
        <Button variant="outline"
          onClick={() => {
            if (!actionPending.current) onBack();
          }}
          disabled={isProcessing}
          className="h-9 gap-2 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại danh sách
        </Button>
        {detail && (
          <nav aria-label="Đường dẫn phiếu" className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
            <span>Kho hàng</span><span>›</span><span>Phiếu xuất</span><span>›</span>
            <span className="font-medium text-foreground">{documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")}</span>
          </nav>
        )}
      </div>
      {isCancelling && <p role="status">Đang hủy phiếu xuất...</p>}
      {isConfirming && <p role="status">Đang xác nhận phiếu xuất...</p>}
      {confirmError && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {confirmError}
        </p>
      )}
      {reviewError && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {reviewError}
        </p>
      )}
      {cancelError && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {cancelError}
        </p>
      )}
      {isLoading ? (
        <BeeLoader label="Đang tải chi tiết phiếu xuất..." />
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <p>{error}</p>
          <button type="button" onClick={reload} className="mt-2 underline">
            Thử lại
          </button>
        </div>
      ) : (
        detail && (
          <>
            <PageHeader
              title={`Phiếu xuất ${documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")}`}
              actions={
                <div className="flex flex-col items-end gap-1">
                  <Button variant="outline" onClick={() => { if (!actionPending.current) reload(); }} disabled={isLoading || isProcessing} className="h-9 gap-2 text-sm font-medium">
                    <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                    Làm mới
                  </Button>
                  {detail.issue.updatedAt && <span className="text-xs text-muted-foreground">Cập nhật: {dateTime(detail.issue.updatedAt)}</span>}
                </div>
              }
              badge={<StockDocumentStatusBadge status={detail.issue.status} label={ISSUE_STATUS_LABELS[detail.issue.status]} size="large" />}
            />
            {(actions.edit && supportsIssueDraftEdit(detail) || actions.submit || actions.reject || actions.confirm || actions.cancel) && (
              <StockDocumentActionPanel>
                  {actions.edit && supportsIssueDraftEdit(detail) && (
                    <Button
                      onClick={() => {
                        if (!actionPending.current) onEdit(detail);
                      }}
                      disabled={isProcessing}
                      variant="outline"
                      className="gap-2"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      Sửa phiếu nháp
                    </Button>
                  )}
                  <StockDocumentReview
                    kind="stock-issues"
                    farmId={farmId}
                    id={id}
                    code={documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")}
                    canSubmit={actions.submit}
                    canReject={actions.reject}
                    disabled={isProcessing}
                    onChanged={refresh}
                    onError={setReviewError}
                  />
                  {actions.confirm && (
                    <Button
                      disabled={isProcessing}
                      className={`gap-2 ${managementPrimaryActionClassName}`}
                      onClick={() =>
                        void runAction(confirm, {
                          title: "Xác nhận phiếu xuất",
                          confirmLabel: "Xác nhận xuất kho",
                          description: `Xác nhận phiếu xuất ${documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")} từ kho ${detail.issue.warehouseName ?? detail.issue.warehouseId} (${detail.items.length} dòng hàng)? Thao tác này sẽ trừ tồn kho và cập nhật trạng thái tài sản liên quan.`,
                        })
                      }
                    >
                      <Send className="size-4" aria-hidden="true" />
                      Xác nhận xuất
                    </Button>
                  )}
                  {actions.cancel && (
                    <Button
                      disabled={isProcessing}
                      onClick={() =>
                        void runAction(cancel, {
                          title: "Hủy phiếu xuất nháp",
                          confirmLabel: "Hủy phiếu",
                          cancelLabel: "Giữ phiếu",
                          variant: "destructive",
                          description: `Hủy phiếu xuất nháp ${documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")}? Thao tác này không thay đổi tồn kho.`,
                        })
                      }
                      variant="outline"
                      className="gap-2 border-destructive/40 text-destructive hover:bg-destructive/10"
                    >
                      <Ban className="size-4" aria-hidden="true" />
                      Hủy phiếu
                    </Button>
                  )}
              </StockDocumentActionPanel>
            )}
            <RejectionNotice reason={detail.issue.rejectionReason} />
            {actions.edit && !supportsIssueDraftEdit(detail) && (
                <p className="text-sm text-muted-foreground">
                  Phiếu có dữ liệu không tương thích nên chưa thể chỉnh sửa trên
                  màn hình này.
                </p>
              )}
            {detail.issue.maintenanceRecordId && (
              <IssueMaintenancePicker
                farmId={farmId}
                selectedId={detail.issue.maintenanceRecordId}
              />
            )}
            {detail.issue.orderId && (
              <p className="rounded-xl border bg-card p-4 text-sm">
                Phiếu xuất liên kết với đơn hàng. {" "}
                <Link
                  className="text-primary underline"
                  href={`/store-orders/${encodeURIComponent(detail.issue.orderId)}`}
                >
                  Mở đơn hàng
                </Link>
                {actions.confirm && detail.issue.status === "DRAFT" && (
                  <span> · Hãy hủy đơn hàng từ màn hình đơn để hủy phiếu này.</span>
                )}
              </p>
            )}
            <section aria-labelledby="issue-overview-heading" className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5">
              <h2 id="issue-overview-heading" className="text-lg font-semibold text-foreground">Thông tin chung</h2>
            <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] md:gap-8">
            <dl className="space-y-3 [&>div]:grid [&>div]:min-w-0 [&>div]:grid-cols-[minmax(7rem,0.45fr)_minmax(0,1fr)] [&>div]:gap-3 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-muted-foreground">
              <div>
                <dt>Kho xuất</dt>
                <dd className="flex min-w-0 items-start gap-2">
                  {detail.issue.warehouseName && <Warehouse className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  <span className="min-w-0 break-words">
                    {detail.issue.warehouseName
                      ? `${detail.issue.warehouseName}${detail.issue.warehouseCode ? ` (${detail.issue.warehouseCode})` : ""}`
                      : "Không có thông tin kho"}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Loại phiếu</dt>
                <dd><IssueTypeBadge type={detail.issue.issueType} size="large" /></dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Lý do</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {detail.issue.reason || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Ghi chú</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {detail.issue.note || "—"}
                </dd>
              </div>
              <NumberingDetails document={detail.issue} />
            </dl>
            <div className="flex items-start gap-4 border-t border-border/70 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <CalendarDays className="mt-0.5 size-5 shrink-0 text-[#e67a08]" aria-hidden="true" />
              <div><p className="text-sm text-muted-foreground">Ngày xuất</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{detail.issue.issueDate.split("-").reverse().join("/")}</p></div>
            </div>
            </div>
            </section>
            <section aria-labelledby="issue-lines-heading" className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="issue-lines-heading" className="text-lg font-semibold text-foreground">Hàng hóa xuất</h2>
              </div>
              <span className="rounded-full border border-border bg-card px-3 py-1 text-base font-medium text-muted-foreground">
                {detail.items.length} mặt hàng
              </span>
            </div>
            {detail.items.length === 0 ? (
              <p role="status" className="rounded-2xl border border-border bg-card p-5 text-base text-muted-foreground">Phiếu xuất chưa có dòng hàng.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full min-w-[900px] text-left text-base">
                  <caption className="sr-only">
                    Các dòng hàng trong phiếu xuất {documentCodeLabel(detail.issue.issueCode, detail.issue.id, "PX")}
                  </caption>
                  <thead className="border-b bg-muted/50">
                    <tr>
                      {[
                        "Vật tư / thiết bị",
                        "Theo dõi",
                        "Lô / tài sản",
                        "Số lượng",
                        "Đơn vị",
                        "Ghi chú",
                      ].map((label) => (
                        <th
                          key={label}
                          scope="col"
                          className={`px-4 py-3${label === "Số lượng" ? " text-right" : ""}`}
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {detail.items.map((line) => (
                      <tr key={line.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {line.itemName || "Không có thông tin vật tư"}
                          </p>
                          <p className="break-all text-sm text-muted-foreground">
                            {line.itemCode || line.itemId}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {line.trackingMode
                            ? <InventoryTrackingBadge mode={line.trackingMode} size="large" />
                            : "Chưa có thông tin"}
                        </td>
                        <td className="px-4 py-3">
                          {line.lotId && (
                            <>
                              <p>{line.lotCode || "Không có thông tin lô"}</p>
                              {!line.lotCode && (
                                <p className="break-all text-sm text-muted-foreground">
                                  {line.lotId}
                                </p>
                              )}
                              <p className="text-sm text-muted-foreground">
                                Hạn dùng:{" "}
                                {line.lotExpiryDate
                                  ? line.lotExpiryDate
                                      .split("-")
                                      .reverse()
                                      .join("/")
                                  : "Không có thông tin"}
                              </p>
                            </>
                          )}
                          {line.assetId && (
                            <>
                              <p>
                                {line.assetCode || "Không có thông tin tài sản"}
                              </p>
                              {!line.assetCode && (
                                <p className="break-all text-sm text-muted-foreground">
                                  {line.assetId}
                                </p>
                              )}
                              {line.serialNumber && (
                                <p className="text-sm text-muted-foreground">
                                  Serial: {line.serialNumber}
                                </p>
                              )}
                            </>
                          )}
                          {!line.lotId && !line.assetId && "—"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatInventoryQuantity(line.quantity)}
                          {Number(line.returnedQuantity ?? 0) > 0 && (
                            <p className="text-sm text-muted-foreground">
                              Đã hoàn trả {formatInventoryQuantity(line.returnedQuantity!)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {line.unitSymbol || line.unitName || "—"}
                        </td>
                        <td className="max-w-sm whitespace-pre-wrap break-words px-4 py-3">
                          {line.note || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </section>
            <IssueReceipt
              farmId={farmId}
              issue={detail.issue}
              viewer={viewer}
              onChanged={refresh}
            />
            <IssueReturn farmId={farmId} detail={detail} roles={viewer.roles} />
          </>
        )
      )}
      <HistoryPanel key={`${farmId}:${id}`} farmId={farmId} entityType="STOCK_ISSUE" entityId={id} revision={revision} />
    </section>
  );
}
