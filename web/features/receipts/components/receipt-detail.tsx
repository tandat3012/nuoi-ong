"use client";

import { useState } from "react";
import Link from "next/link";
import { useReceiptDetail } from "../hooks/use-receipt-detail";
import { useCancelReceipt } from "../hooks/use-cancel-receipt";
import { useConfirmReceipt } from "../hooks/use-confirm-receipt";
import {
  supportsQuantityDraftConfirm,
  supportsQuantityDraftEdit,
} from "./receipt-draft.logic";
import { RECEIPT_STATUS_LABELS } from "../types/receipt";
import type { ReceiptDraftInitial } from "../types/receipt";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Button } from "@/shared/components/ui/button";
import { HistoryPanel } from "@/features/history";
import {
  RejectionNotice,
  StockDocumentReview,
  canCreateRestock,
  stockDocumentActions,
} from "@/features/stock-documents";
import type { StockDocumentViewer } from "@/features/stock-documents/stock-document.logic";
import { documentCodeLabel, NumberingDetails } from '@/features/stock-documents';
import { formatInventoryQuantity } from "@/features/inventory";
import { InventoryTrackingBadge } from "@/features/inventory/components/inventory-tracking-badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { useConfirm } from "@/shared/components/ui/confirm-dialog";
import { ArrowLeft, Ban, Building2, CalendarDays, Pencil, RefreshCw, Send, Warehouse } from "lucide-react";
import { StockDocumentActionPanel } from "@/features/stock-documents";
import { StockDocumentStatusBadge } from "@/features/stock-documents/stock-document-status-badge";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";

const date = (value: string | null) =>
  value ? value.split("-").reverse().join("/") : "—";

const dateTime = (value: string) => {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
};

const displayReference = (value: string) => value.replace(/^([^—]+) — (.+)$/, (_, code: string, name: string) => `${name} (${code.trim()})`);

export function ReceiptDetail({
  farmId,
  id,
  viewer,
  onBack,
  onEdit,
  onCancelled,
  onConfirmed,
}: {
  farmId: string;
  id: string;
  viewer: StockDocumentViewer;
  onBack: () => void;
  onEdit: (initial: ReceiptDraftInitial) => void;
  onCancelled: () => void;
  onConfirmed: () => void;
}) {
  const [ask, confirmDialog] = useConfirm();
  const {
    detail,
    warehouse,
    supplier,
    warning,
    error,
    isLoading,
    reload,
    revision,
  } = useReceiptDetail(farmId, id);
  const actions = stockDocumentActions(
    viewer,
    detail?.receipt ?? { status: "CANCELLED", createdByMemberId: null },
    canCreateRestock(viewer.roles),
  );
  const [reviewError, setReviewError] = useState<string | null>(null);
  const refresh = () => {
    reload();
    onConfirmed();
  };
  const { cancel, isCancelling, cancelError } = useCancelReceipt(
    farmId,
    actions.cancel,
    id,
    onCancelled,
    refresh,
  );
  const canEdit = Boolean(
    detail && supportsQuantityDraftEdit(detail),
  );
  const canConfirm = Boolean(
    detail && supportsQuantityDraftConfirm(detail),
  );
  const { confirm, isConfirming, confirmError } = useConfirmReceipt(
    farmId,
    actions.confirm,
    id,
    refresh,
    refresh,
  );

  return (
    <section className="space-y-5" aria-label="Chi tiết phiếu nhập">
      {confirmDialog}
      <div className="flex min-w-0 flex-wrap items-center gap-4">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={isCancelling || isConfirming}
          className="h-9 gap-2 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại danh sách
        </Button>
        {detail && (
          <nav aria-label="Đường dẫn phiếu" className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
            <span>Kho hàng</span><span>›</span><span>Phiếu nhập</span><span>›</span>
            <span className="font-medium text-foreground">{documentCodeLabel(detail.receipt.receiptCode, detail.receipt.id, "PN")}</span>
          </nav>
        )}
      </div>
      {isLoading ? (
        <BeeLoader label="Đang tải chi tiết phiếu nhập..." />
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive"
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
              title={`Phiếu nhập ${documentCodeLabel(detail.receipt.receiptCode, detail.receipt.id, "PN")}`}
              actions={
                <div className="flex flex-col items-end gap-1">
                  <Button variant="outline" onClick={reload} disabled={isLoading || isCancelling || isConfirming} className="h-9 gap-2 text-sm font-medium">
                    <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                    Làm mới
                  </Button>
                  {detail.receipt.updatedAt && <span className="text-xs text-muted-foreground">Cập nhật: {dateTime(detail.receipt.updatedAt)}</span>}
                </div>
              }
              badge={<StockDocumentStatusBadge status={detail.receipt.status} label={RECEIPT_STATUS_LABELS[detail.receipt.status]} size="large" />}
            />
            {(actions.edit && canEdit || actions.cancel || actions.submit || actions.reject || actions.confirm && canConfirm) && (
              <StockDocumentActionPanel>
                {actions.edit && canEdit && (
                  <Button
                    onClick={() => onEdit({
                      detail,
                      warehouseLabel: warehouse,
                      supplierLabel: supplier,
                    })}
                    disabled={isCancelling || isConfirming}
                    className="gap-2"
                    variant="outline"
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                    Sửa phiếu nháp
                  </Button>
                )}
                <StockDocumentReview
                  kind="stock-receipts"
                  farmId={farmId}
                  id={id}
                  code={documentCodeLabel(detail.receipt.receiptCode, detail.receipt.id, "PN")}
                  canSubmit={actions.submit}
                  canReject={actions.reject}
                  disabled={isCancelling || isConfirming}
                  onChanged={refresh}
                  onError={setReviewError}
                />
                {actions.confirm && canConfirm && (
                  <Button
                    onClick={async () => {
                      if (
                        await ask({
                          title: "Xác nhận nhập kho",
                          description:
                            "Xác nhận phiếu nhập này? Sau khi xác nhận, hệ thống sẽ cập nhật tồn kho và không thể sửa hoặc hủy phiếu.",
                          confirmLabel: "Xác nhận nhập kho",
                        })
                      )
                        void confirm();
                    }}
                    disabled={isCancelling || isConfirming}
                    className={`gap-2 ${managementPrimaryActionClassName}`}
                  >
                    <Send className="size-4" aria-hidden="true" />
                    {isConfirming ? "Đang xác nhận..." : "Xác nhận nhập"}
                  </Button>
                )}
                {actions.cancel && (
                  <Button
                    onClick={async () => {
                      if (
                        await ask({
                          title: "Hủy phiếu nhập nháp",
                          description: "Bạn có chắc muốn hủy phiếu nhập nháp này?",
                          confirmLabel: "Hủy phiếu",
                          cancelLabel: "Giữ phiếu",
                          variant: "destructive",
                        })
                      )
                        void cancel();
                    }}
                    disabled={isCancelling || isConfirming}
                    variant="outline"
                    className="gap-2 border-destructive/40 text-destructive hover:bg-destructive/10"
                  >
                    <Ban className="size-4" aria-hidden="true" />
                    {isCancelling ? "Đang hủy..." : "Hủy phiếu"}
                  </Button>
                )}
              </StockDocumentActionPanel>
            )}
            {cancelError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive"
              >
                {cancelError}
              </div>
            )}
            {reviewError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive"
              >
                {reviewError}
              </div>
            )}
            {confirmError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-semibold text-destructive"
              >
                {confirmError}
              </div>
            )}
            <RejectionNotice reason={detail.receipt.rejectionReason} />
            {(actions.confirm || actions.submit) &&
              !canConfirm &&
              !warning && (
                <p role="status" className="rounded-xl border p-3 text-sm">
                  {detail.items.length === 0
                    ? "Phiếu chưa có dòng hàng nên chưa thể xác nhận."
                    : "Phiếu có dòng hàng thiếu thông tin lô hoặc tài sản nên chưa thể xác nhận."}
                </p>
              )}
            {detail.receipt.sourceIssueId ? (
              <p role="status" className="rounded-xl border p-3 text-sm">
                Phiếu nhập hoàn trả nội bộ từ{" "}
                <Link
                  className="text-primary underline"
                  href={`/issues/${encodeURIComponent(detail.receipt.sourceIssueId)}`}
                >
                  phiếu xuất nguồn
                </Link>
                . Chỉ lượng đạt được cộng tồn khi xác nhận; lượng không đạt chỉ
                ghi nhận.
                {actions.edit &&
                  " Muốn đổi số lượng: hủy phiếu này rồi lập lại từ phiếu xuất."}
              </p>
            ) : (
              actions.edit &&
              !canEdit && (
                <p role="status" className="rounded-xl border p-3 text-sm">
                  Phiếu nháp có dòng hàng không hợp lệ nên chưa thể sửa bằng
                  form hiện tại.
                </p>
              )
            )}
            {warning && (
              <p role="status" className="rounded-xl border p-3 text-sm">
                Không tải được thông tin kho hoặc nhà cung cấp. Mã tham chiếu
                được hiển thị thay thế.{" "}
                <button type="button" onClick={reload} className="underline">
                  Thử lại
                </button>
              </p>
            )}
            <section aria-labelledby="receipt-overview-heading" className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5">
              <h2 id="receipt-overview-heading" className="text-lg font-semibold text-foreground">Thông tin chung</h2>
              <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] md:gap-8">
              <dl className="space-y-3 [&>div]:grid [&>div]:min-w-0 [&>div]:grid-cols-[minmax(7rem,0.45fr)_minmax(0,1fr)] [&>div]:gap-3 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-muted-foreground">
              <div>
                <dt>Kho nhập</dt>
                <dd className="flex min-w-0 items-start gap-2">
                  <Warehouse className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    {warehouse ? displayReference(warehouse) :
                      `Không tải được thông tin kho (${detail.receipt.warehouseId})`}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Nhà cung cấp</dt>
                <dd className="flex min-w-0 items-start gap-2">
                  {detail.receipt.supplierId && <Building2 className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  <span className="min-w-0 break-words">
                    {detail.receipt.supplierId
                      ? (supplier ? displayReference(supplier) :
                        `Không tải được thông tin nhà cung cấp (${detail.receipt.supplierId})`)
                      : "—"}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Ghi chú</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {detail.receipt.note || "—"}
                </dd>
              </div>
              <NumberingDetails document={detail.receipt} />
              </dl>
              <div className="flex items-start gap-4 border-t border-border/70 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                <CalendarDays className="mt-0.5 size-5 shrink-0 text-[#e67a08]" aria-hidden="true" />
                <div><p className="text-sm text-muted-foreground">Ngày nhập</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{date(detail.receipt.receiptDate)}</p></div>
              </div>
              </div>
            </section>
            <section aria-labelledby="receipt-lines-heading" className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 id="receipt-lines-heading" className="text-lg font-semibold text-foreground">Hàng hóa nhập</h2>
                </div>
                <span className="rounded-full border border-border bg-card px-3 py-1 text-base font-medium text-muted-foreground">
                  {detail.items.length} mặt hàng
                </span>
              </div>
            {detail.items.length === 0 ? (
              <p className="rounded-xl border border-border p-5 text-base text-muted-foreground">Phiếu nhập chưa có dòng hàng.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full min-w-[900px] text-left text-base">
                  <caption className="sr-only">
                    Các dòng hàng của phiếu nhập {documentCodeLabel(detail.receipt.receiptCode, detail.receipt.id, "PN")}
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
                        <th key={label} scope="col" className="px-4 py-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {detail.items.map((line) => {
                      const supplierLotNumber =
                        line.lotSupplierLotNumber ?? line.supplierLotNumber;
                      const legacyLotNumber =
                        line.lotLegacyLotNumber ?? line.legacyLotNumber;
                      const isNewLot = line.trackingMode === "LOT" && !line.lotCode;
                      const hasLot = Boolean(line.lotCode || isNewLot);
                      const manufacturedDate =
                        line.manufacturedDate ?? line.lotManufacturedDate;
                      const expiryDate = line.expiryDate ?? line.lotExpiryDate;
                      const assetCode = line.assetCode ?? line.assetCodeFromAsset;
                      const serialNumber =
                        line.serialNumber ?? line.assetSerialNumber;
                      return (
                        <tr key={line.id}>
                          <td className="px-4 py-3">
                            {line.itemCode ? (
                              <>
                                <p className="font-medium">{line.itemName}</p>
                                <p className="font-mono text-sm text-muted-foreground">{line.itemCode}</p>
                              </>
                            ) : (
                              <span className="break-all">
                                Không tìm thấy hàng ({line.itemId})
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">{line.trackingMode ? <InventoryTrackingBadge mode={line.trackingMode} size="large" /> : "—"}</td>
                          <td className="px-4 py-3">
                            {line.lotCode && (
                              <p className="font-medium">Mã lô: {line.lotCode}</p>
                            )}
                            {isNewLot && (
                              <p className="text-muted-foreground">
                                Mã lô: tự cấp khi xác nhận phiếu
                              </p>
                            )}
                            {supplierLotNumber && (
                              <p>Số lô trên hàng: {supplierLotNumber}</p>
                            )}
                            {legacyLotNumber && (
                              <p className="text-muted-foreground">
                                Số lô cũ (tham khảo): {legacyLotNumber}
                              </p>
                            )}
                            {manufacturedDate && (
                              <p>Ngày sản xuất: {date(manufacturedDate)}</p>
                            )}
                            {expiryDate && <p>Hạn sử dụng: {date(expiryDate)}</p>}
                            {assetCode && <p>Mã tài sản: {assetCode}</p>}
                            {serialNumber && <p>Serial: {serialNumber}</p>}
                            {line.locationId && (
                              <p>
                                Vị trí:{" "}
                                {line.locationCode
                                  ? `${line.locationCode} — ${line.locationName}`
                                  : `Không tìm thấy vị trí (${line.locationId})`}
                              </p>
                            )}
                            {!hasLot && !manufacturedDate && !expiryDate && !assetCode && !serialNumber && !line.locationId && "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            {formatInventoryQuantity(line.quantity)}
                            <p className="text-sm text-muted-foreground">Đơn giá: {line.unitPrice}</p>
                            {Number(line.rejectedQuantity ?? 0) > 0 && (
                              <p className="whitespace-normal text-sm text-destructive">
                                Không đạt: {formatInventoryQuantity(line.rejectedQuantity!)}
                                {line.rejectionReason ? ` — ${line.rejectionReason}` : ""}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">{line.unitSymbol || line.unitName || "—"}</td>
                          <td className="whitespace-pre-wrap break-words px-4 py-3">
                            {line.note || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            </section>
          </>
        )
      )}
      <HistoryPanel key={`${farmId}:${id}`} farmId={farmId} entityType="STOCK_RECEIPT" entityId={id} revision={revision} />
    </section>
  );
}
