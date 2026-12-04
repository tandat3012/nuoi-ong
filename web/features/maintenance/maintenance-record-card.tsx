"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Building2,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  CircleX,
  Clock3,
  Coins,
  ExternalLink,
  FileText,
  MapPin,
  Package,
  PackageCheck,
  Repeat2,
  UserRound,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Badge, type BadgeProps } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { formatAssetPrice } from "@/features/assets/asset.logic";
import { HISTORY_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import { HistoryPanel } from "@/features/history";
import {
  MAINTENANCE_STATUSES,
  MAINTENANCE_TYPES,
  RETURN_STATUSES,
  maintenanceDate,
  maintenanceCountdown,
  maintenanceNextStep,
  type MaintenanceWorkflow,
} from "./maintenance.logic";

export type MaintenanceRecord = MaintenanceWorkflow & {
  id: string;
  assetId: string;
  assetCode: string | null;
  serialNumber?: string | null;
  itemName?: string | null;
  assetWarehouseName?: string | null;
  assetLocationName?: string | null;
  maintenanceType: string;
  scheduledAt: string | null;
  completedAt?: string | null;
  intervalMonths?: number | null;
  description: string | null;
  laborCost?: string | null;
  materialCost?: string | null;
  otherCost?: string | null;
  totalCost: string | null;
  supplierId: string | null;
  supplierName?: string | null;
  expectedReturnAt: string | null;
  receivedAt: string | null;
  startedAt: string | null;
  performedByName?: string | null;
  issuedByMemberId: string | null;
  issuedByName: string | null;
  receivedByName?: string | null;
  inspectedByName?: string | null;
  scheduledByName?: string | null;
  returnReviewedByName?: string | null;
  returnReviewedAt?: string | null;
  returnWarehouseName: string | null;
  returnLocationName: string | null;
  resultNote: string | null;
  returnRejectionReason: string | null;
  nextDueDate: string | null;
  alert: string | null;
  returnCode: string;
};

const tones: Record<string, BadgeProps["variant"]> = {
  SCHEDULED: "outline",
  IN_PROGRESS: "info",
  RECEIVED: "warning",
  COMPLETED: "success",
  FAILED: "destructive",
  CANCELLED: "destructive",
};

const statusIcons: Record<string, typeof Clock3> = {
  SCHEDULED: CalendarClock,
  IN_PROGRESS: Wrench,
  RECEIVED: Clock3,
  COMPLETED: CheckCircle2,
  FAILED: AlertCircle,
  CANCELLED: CircleX,
};

export function MaintenanceStatusBadge({
  status,
  size = "default",
}: {
  status: string;
  size?: "default" | "large";
}) {
  const StatusIcon = statusIcons[status] ?? Clock3;
  return (
    <Badge
      variant={tones[status] ?? "outline"}
      className={size === "large" ? "gap-2 px-3.5 py-1.5 text-base font-semibold" : "gap-1.5 px-2.5 py-1"}
    >
      <StatusIcon className={size === "large" ? "size-4 shrink-0" : "size-3.5 shrink-0"} aria-hidden="true" />
      {MAINTENANCE_STATUSES[status] ?? status}
    </Badge>
  );
}

function cleanPrice(value: string | null | undefined) {
  return formatAssetPrice(value?.replace(/\.0+$/, "") ?? null);
}

function MaintenanceFieldLabel({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {children}
    </dt>
  );
}

export function MaintenanceRecordCard({
  record,
  farmId,
  roles,
  now,
  defaultExpanded = false,
  detailView = false,
  showActionPanel = false,
  actions,
}: {
  record: MaintenanceRecord;
  farmId?: string;
  roles: readonly string[];
  now: number;
  defaultExpanded?: boolean;
  detailView?: boolean;
  showActionPanel?: boolean;
  actions?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const terminal = ["COMPLETED", "FAILED", "CANCELLED"].includes(record.status);
  const currentLocation = [record.assetWarehouseName, record.assetLocationName]
    .filter(Boolean)
    .join(" · ");
  const hasResultDetails = Boolean(
    record.description || record.resultNote || record.nextDueDate || record.returnStatus,
  );

  return (
    <article
      aria-labelledby={`maintenance-${record.id}`}
      className="min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs"
    >
      {detailView && showActionPanel && (
        <div className="flex flex-col gap-4 border-b border-border bg-muted/20 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Thao tác phiếu</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {maintenanceNextStep(record, roles)}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        </div>
      )}
      <div className={detailView ? "grid gap-4 p-4 sm:p-5 lg:grid-cols-2" : "space-y-4 p-4 sm:p-5"}>
        {!detailView && <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-muted-foreground">
              <Wrench className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2
                id={`maintenance-${record.id}`}
                className="break-words text-base font-semibold leading-snug"
              >
                <Link
                  className="rounded-sm text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href={`/assets/${encodeURIComponent(record.assetId)}`}
                >
                  {record.assetCode || "Tài sản chưa có mã"}
                  {record.itemName ? ` — ${record.itemName}` : ""}
                </Link>
              </h2>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
                <span>
                  {MAINTENANCE_TYPES[record.maintenanceType] ??
                    record.maintenanceType}
                </span>
                <span>·</span>
                <span className="font-mono text-xs">{record.returnCode}</span>
                {record.serialNumber && (
                  <>
                    <span>·</span>
                    <span>SN: {record.serialNumber}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <MaintenanceStatusBadge status={record.status} />
            {record.alert && (
              <Badge variant="warning" className="gap-1.5 px-2.5 py-1">
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                {record.alert}
              </Badge>
            )}
          </div>
        </div>}
        {detailView && (
          <div className="order-1 flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4 lg:col-span-2">
            <div className="min-w-0">
              <h2 id={`maintenance-${record.id}`} className="break-words text-lg font-semibold leading-snug">
                <Link
                  className="rounded-sm text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href={`/assets/${encodeURIComponent(record.assetId)}`}
                >
                  {record.assetCode || "Tài sản chưa có mã"}
                  {record.itemName ? ` — ${record.itemName}` : ""}
                </Link>
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                <span>{MAINTENANCE_TYPES[record.maintenanceType] ?? record.maintenanceType}</span>
                {record.serialNumber && <><span aria-hidden="true">·</span><span>SN: {record.serialNumber}</span></>}
              </p>
            </div>
            {record.alert && (
              <Badge variant="warning" className="gap-1.5 px-2.5 py-1">
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                {record.alert}
              </Badge>
            )}
          </div>
        )}
        <section className={detailView
          ? "order-2 overflow-hidden rounded-xl border border-border bg-card lg:col-start-1 lg:row-start-2"
          : "space-y-3"} aria-label="Lịch và thiết bị">
          {detailView && (
            <h3 className="flex items-center gap-2 bg-muted/40 px-4 py-3 text-base font-semibold text-foreground">
              <CalendarDays className="size-4 text-primary" aria-hidden="true" />
              Lịch & thiết bị
            </h3>
          )}
        <dl className={detailView
          ? "divide-y divide-border px-4 text-sm"
          : "grid gap-4 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-2 lg:grid-cols-4"}>
          <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
            <MaintenanceFieldLabel icon={CalendarDays}>
              Lịch bảo trì
            </MaintenanceFieldLabel>
            <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium tabular-nums`}>
              {maintenanceDate(record.scheduledAt)}
            </dd>
          </div>
          {record.supplierName && (
            <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
              <MaintenanceFieldLabel icon={Building2}>Đơn vị bảo trì</MaintenanceFieldLabel>
              <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium`}>
                {record.supplierName}
              </dd>
            </div>
          )}
          {currentLocation && (
            <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
              <MaintenanceFieldLabel icon={MapPin}>Vị trí thiết bị</MaintenanceFieldLabel>
              <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium`}>
                {currentLocation}
              </dd>
            </div>
          )}
          {record.expectedReturnAt && (
            <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
              <MaintenanceFieldLabel icon={CalendarClock}>
                Hẹn trả thiết bị
              </MaintenanceFieldLabel>
              <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium tabular-nums`}>
                {maintenanceDate(record.expectedReturnAt)}
              </dd>
            </div>
          )}
          {record.startedAt && (
            <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
              <MaintenanceFieldLabel icon={record.issuedByMemberId ? Warehouse : Wrench}>
                {/* Records started before T05 have no warehouse confirmation. */}
                {record.issuedByMemberId ? "Kho xác nhận xuất" : "Gửi sửa"}
              </MaintenanceFieldLabel>
              <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium tabular-nums`}>
                {maintenanceDate(record.startedAt)}
                {record.issuedByName && ` · ${record.issuedByName}`}
              </dd>
            </div>
          )}
          {record.receivedAt && (
            <div className={detailView ? "grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5" : ""}>
              <MaintenanceFieldLabel icon={PackageCheck}>
                Nhận lại thực tế
              </MaintenanceFieldLabel>
              <dd className={`${detailView ? "text-right" : "mt-1.5"} break-words font-medium tabular-nums`}>
                {maintenanceDate(record.receivedAt)}
              </dd>
            </div>
          )}
          {detailView && <div className="grid grid-cols-[minmax(7rem,0.8fr)_minmax(0,1.2fr)] items-center gap-3 py-2.5">
            <MaintenanceFieldLabel icon={Repeat2}>Chu kỳ định kỳ</MaintenanceFieldLabel>
            <dd className="break-words text-right font-medium">
              {record.intervalMonths ? `${record.intervalMonths} tháng` : "Không lặp lại"}
            </dd>
          </div>}
          {!detailView && <div>
            <MaintenanceFieldLabel icon={Coins}>Tổng chi phí</MaintenanceFieldLabel>
            <dd className="mt-1.5 break-words font-semibold tabular-nums">
              {cleanPrice(record.totalCost)}
            </dd>
          </div>}
        </dl>
        </section>
        {hasResultDetails && <section className={detailView
          ? "order-5 space-y-3 rounded-xl border border-border bg-card p-4 lg:col-start-2 lg:row-start-3"
          : "space-y-3"} aria-label="Mô tả và kết quả bảo trì">
          {detailView && (
            <h3 className="-mx-4 -mt-4 mb-3 flex items-center gap-2 bg-muted/40 px-4 py-3 text-base font-semibold text-foreground">
              <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
              Mô tả & kết quả
            </h3>
          )}
        {record.description && (
          <div className="rounded-lg border border-border bg-card px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <FileText className="size-3.5 text-primary" aria-hidden="true" />
              Mô tả bảo trì
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
              {record.description}
            </p>
          </div>
        )}
        {record.resultNote && (
          <div className="rounded-lg border border-border bg-card px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ClipboardCheck className="size-3.5 text-primary" aria-hidden="true" />
              Kết quả nghiệm thu
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
              {record.resultNote}
            </p>
          </div>
        )}
        {record.nextDueDate && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <CalendarClock className="size-3.5 text-primary" aria-hidden="true" />
            Kỳ bảo trì tiếp theo
          </span>
            <span className="font-medium tabular-nums">
              {maintenanceDate(record.nextDueDate, false)}
            </span>
            <span className="text-muted-foreground">
              {maintenanceCountdown(record.nextDueDate, now)}
            </span>
          </div>
        )}
        {record.returnStatus && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium">
                <PackageCheck className="size-4 shrink-0" aria-hidden="true" />
                Nhập lại kho
              </p>
              <Badge
                variant={
                  record.returnStatus === "CONFIRMED"
                    ? "success"
                    : record.returnStatus === "REJECTED"
                      ? "destructive"
                      : "warning"
                }
                className="gap-1.5"
              >
                {record.returnStatus === "CONFIRMED" ? (
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                ) : record.returnStatus === "REJECTED" ? (
                  <CircleX className="size-3.5" aria-hidden="true" />
                ) : (
                  <Clock3 className="size-3.5" aria-hidden="true" />
                )}
                {RETURN_STATUSES[record.returnStatus] ?? record.returnStatus}
              </Badge>
            </div>
            {record.returnWarehouseName && (
              <p className="break-words text-sm">
                {[record.returnWarehouseName, record.returnLocationName]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {record.returnReviewedByName && (
              <p className="break-words text-sm">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <UserRound className="size-3.5 text-primary" aria-hidden="true" />
                  {record.returnStatus === "REJECTED"
                    ? "Người từ chối"
                    : "Người duyệt"}
                </span>{" "}
                <span className="font-medium">
                  {record.returnReviewedByName}
                </span>
                {record.returnReviewedAt &&
                  ` · ${maintenanceDate(record.returnReviewedAt)}`}
              </p>
            )}
            <p className="break-all text-xs text-muted-foreground">
              Phiếu {record.returnCode}
            </p>
            {record.returnRejectionReason && (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="whitespace-pre-wrap break-words">
                  Lý do từ chối: {record.returnRejectionReason}
                </span>
              </p>
            )}
          </div>
        )}
        </section>}
        {(expanded || detailView) && (
          <div className={detailView ? "contents" : "space-y-4 rounded-xl border border-border bg-muted/20 p-4"}>
            <section className={detailView
              ? "order-3 space-y-3 overflow-hidden rounded-xl border border-border bg-card lg:col-start-1 lg:row-start-3"
              : ""}>
            {detailView ? (
              <h3 className="flex items-center gap-2 bg-muted/40 px-4 py-3 text-base font-semibold text-foreground">
                <UserRound className="size-4 text-primary" aria-hidden="true" />
                Người phụ trách
              </h3>
            ) : <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h3 className="text-sm font-semibold">{detailView ? "Thông tin xử lý" : "Chi tiết hồ sơ bảo trì"}</h3>
              <Link
                href={`/assets/${encodeURIComponent(record.assetId)}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                Mở chi tiết thiết bị
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            </div>}
            <dl className={detailView
              ? "divide-y divide-border px-4 text-sm"
              : "grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3"}>
              {!detailView && <div>
                <dt className="text-xs text-muted-foreground">Mã hồ sơ</dt>
                <dd className="mt-1 font-mono text-xs font-medium">
                  {record.returnCode}
                </dd>
              </div>}
              {!detailView && <div>
                <dt className="text-xs text-muted-foreground">Thiết bị</dt>
                <dd className="mt-1 break-words font-medium">
                  {[record.assetCode, record.itemName]
                    .filter(Boolean)
                    .join(" — ") || "—"}
                </dd>
              </div>}
              {!detailView && <div>
                <dt className="text-xs text-muted-foreground">Số serial</dt>
                <dd className="mt-1 break-words font-medium">
                  {record.serialNumber || "—"}
                </dd>
              </div>}
              {!detailView && <div>
                <dt className="text-xs text-muted-foreground">
                  Kho / vị trí hiện tại
                </dt>
                <dd className="mt-1 break-words font-medium">
                  {currentLocation || "—"}
                </dd>
              </div>}
              {!detailView && <div>
                <dt className="text-xs text-muted-foreground">
                  Đơn vị bảo trì
                </dt>
                <dd className="mt-1 break-words font-medium">
                  {record.supplierName || "Chưa chọn đơn vị"}
                </dd>
              </div>}
              {!detailView && <div>
                <MaintenanceFieldLabel icon={Repeat2}>
                  Chu kỳ định kỳ
                </MaintenanceFieldLabel>
                <dd className="mt-1 break-words font-medium">
                  {record.intervalMonths
                    ? `${record.intervalMonths} tháng`
                    : "Không lặp lại"}
                </dd>
              </div>}
              <div className={detailView ? "grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1.15fr)] items-center gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={UserRound}>
                  Người lập lịch
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium`}>
                  {record.scheduledByName || "—"}
                </dd>
              </div>
              <div className={detailView ? "grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1.15fr)] items-center gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={UserRound}>
                  Nhân sự phụ trách
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium`}>
                  {record.performedByName || "—"}
                </dd>
              </div>
              <div className={detailView ? "grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1.15fr)] items-center gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={Warehouse}>
                  Người xác nhận xuất kho
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium`}>
                  {record.issuedByName || "—"}
                </dd>
              </div>
              <div className={detailView ? "grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1.15fr)] items-center gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={PackageCheck}>
                  Người nhận lại / nghiệm thu
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium`}>
                  {[record.receivedByName, record.inspectedByName]
                    .filter(
                      (name, index, arr) =>
                        Boolean(name) && arr.indexOf(name) === index,
                    )
                    .join(" · ") || "—"}
                </dd>
              </div>
            </dl>
            </section>
            <section className={detailView
              ? "order-4 space-y-3 overflow-hidden rounded-xl border border-border bg-card lg:col-start-2 lg:row-start-2"
              : ""}>
            {detailView && (
              <h3 className="flex items-center gap-2 bg-muted/40 px-4 py-3 text-base font-semibold text-foreground">
                <Coins className="size-4 text-primary" aria-hidden="true" />
                Chi phí
              </h3>
            )}
            <dl className={detailView ? "divide-y divide-border px-4 text-sm" : "grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-4"}>
              <div className={detailView ? "flex items-center justify-between gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={Coins}>Tổng chi phí</MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right text-primary" : "mt-1"} break-words font-semibold tabular-nums`}>
                  {cleanPrice(record.totalCost)}
                </dd>
              </div>
              <div className={detailView ? "flex items-center justify-between gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={Banknote}>
                  Tiền công sửa chữa
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium tabular-nums`}>
                  {cleanPrice(record.laborCost)}
                </dd>
              </div>
              <div className={detailView ? "flex items-center justify-between gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={Package}>
                  Tiền linh kiện / vật tư
                </MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium tabular-nums`}>
                  {cleanPrice(record.materialCost)}
                </dd>
              </div>
              <div className={detailView ? "flex items-center justify-between gap-3 py-2.5" : ""}>
                <MaintenanceFieldLabel icon={Coins}>Chi phí khác</MaintenanceFieldLabel>
                <dd className={`${detailView ? "text-right" : "mt-1"} break-words font-medium tabular-nums`}>
                  {cleanPrice(record.otherCost)}
                </dd>
              </div>
            </dl>
            </section>
            <div className={detailView ? "order-6 space-y-3 lg:col-span-2" : ""}>
            {farmId && !hasAnyRole(roles, HISTORY_ROLES) && (
              // Mirrors the audit-logs guard: these roles get 403, so say why instead of calling it.
              <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
                Vai trò của bạn không xem được lịch sử thay đổi. Người thực
                hiện từng bước được ghi ở các mục phía trên.
              </p>
            )}
            {farmId && hasAnyRole(roles, HISTORY_ROLES) && (
              <HistoryPanel
                key={`${farmId}:ASSET:${record.assetId}`}
                farmId={farmId}
                // Maintenance steps are audited on the asset (MaintenanceService.audit).
                entityType="ASSET"
                entityId={record.assetId}
                revision={now}
              />
            )}
            </div>
          </div>
        )}
      </div>
      {!detailView && <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="flex min-w-0 items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          {terminal && !record.receivedAt ? (
            <CheckCircle2
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <ArrowRight
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{maintenanceNextStep(record, roles)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!detailView && <Button
            type="button"
            variant="ghost"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Ẩn chi tiết" : "Xem chi tiết"}
            <ChevronDown
              className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </Button>}
          {actions}
        </div>
      </div>}
    </article>
  );
}
