import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  MapPin,
  Truck,
  UserRound,
  Wrench,
  XCircle,
} from "lucide-react";
import { RejectionNotice } from "@/features/stock-documents";
import { Badge } from "@/shared/components/ui/badge";
import {
  REQUEST_MAINTENANCE_LABELS,
  REQUEST_STATUS_LABELS,
  transferDestination,
} from "../requests.logic";
import type { RequestRow, RequestDetail } from "../types/request";

function RequestTime({ value }: { value: string | null }) {
  return value ? <time dateTime={value}>{new Date(value).toLocaleString("vi-VN")}</time> : <>—</>;
}

function maintenanceProgress(row: RequestRow | RequestDetail): string | null {
  if (!("maintenanceType" in row)) return null;
  if (row.status !== "CONFIRMED" || !row.maintenanceRecordStatus) return REQUEST_STATUS_LABELS[row.status];
  if (row.maintenanceReturnStatus === "PENDING_APPROVAL") return "Chờ duyệt nhập lại kho";
  if (row.maintenanceReturnStatus === "REJECTED") return "Phiếu nhập lại bị từ chối";
  if (row.maintenanceReturnStatus === "CONFIRMED") {
    if (row.maintenanceRecordStatus === "FAILED") return "Bảo trì không đạt";
    if (row.maintenanceFinalDecision === "REUSE") return "Hoàn tất · được dùng lại";
    if (row.maintenanceFinalDecision === "HOLD") return "Đã nhập kho · tạm giữ";
    if (row.maintenanceRecordStatus === "COMPLETED") return "Chờ quyết định cho dùng lại";
  }
  return ({ SCHEDULED: "Đã lên lịch", IN_PROGRESS: "Đang bảo trì", RECEIVED: "Đã nhận về · chờ nghiệm thu", COMPLETED: "Chờ nhập lại kho", FAILED: "Bảo trì không đạt", CANCELLED: "Lịch bảo trì đã hủy" } as Record<string, string>)[row.maintenanceRecordStatus] ?? row.maintenanceRecordStatus;
}

function RequestStatusBadge({ row }: { row: RequestRow | RequestDetail }) {
  const maintenance = "maintenanceType" in row;
  const label = maintenanceProgress(row) ?? REQUEST_STATUS_LABELS[row.status];
  let tone = "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400";
  let Icon = Clock3;

  if (maintenance && row.status === "CONFIRMED" && row.maintenanceRecordStatus) {
    const recordStatus = row.maintenanceRecordStatus;
    const finalDecision = row.maintenanceFinalDecision;
    if (row.maintenanceReturnStatus === "REJECTED" || recordStatus === "FAILED" || recordStatus === "CANCELLED") {
      tone = "border-destructive/20 bg-destructive/10 text-destructive";
      Icon = XCircle;
    } else if (row.maintenanceReturnStatus === "PENDING_APPROVAL") {
      tone = "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400";
      Icon = Clock3;
    } else if (row.maintenanceReturnStatus === "CONFIRMED" && finalDecision === "REUSE") {
      tone = "border-emerald-200/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
      Icon = CheckCircle2;
    } else if (recordStatus === "SCHEDULED") {
      tone = "border-border bg-transparent text-foreground";
      Icon = CalendarClock;
    } else if (recordStatus === "IN_PROGRESS") {
      tone = "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400";
      Icon = Wrench;
    } else if (recordStatus === "RECEIVED" || recordStatus === "COMPLETED" || finalDecision === "HOLD") {
      tone = "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400";
      Icon = recordStatus === "RECEIVED" ? Clock3 : AlertTriangle;
    }
  } else if (row.status === "REJECTED") {
    tone = "border-destructive/20 bg-destructive/10 text-destructive";
    Icon = XCircle;
  } else if (row.status === "DISCREPANCY") {
    tone = "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400";
    Icon = AlertTriangle;
  } else if (row.status === "IN_TRANSIT") {
    tone = "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400";
    Icon = Truck;
  } else if (row.status === "CONFIRMED") {
    tone = "border-emerald-200/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    Icon = CheckCircle2;
  }
  return <Badge variant="outline" className={`shrink-0 gap-1.5 px-3 py-1.5 text-[13px] ${tone}`}>
    <Icon className="size-3.5" aria-hidden="true" />{label}
  </Badge>;
}

function Info({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <div className={`min-w-0 ${className}`}>
    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-foreground">{children}</dd>
  </div>;
}

export function RequestCard({ row, href, detail = false, onOpen }: {
  row: RequestRow | RequestDetail;
  href?: string;
  detail?: boolean;
  onOpen?: () => void;
}) {
  const maintenance = "maintenanceType" in row;
  const maintenanceStatus = maintenanceProgress(row);
  const person = (name: string | null | undefined, email: string | null | undefined) =>
    name || email || "Chưa có tên";
  const TypeIcon = maintenance ? Wrench : ArrowRightLeft;
  const assetHeading = <>
    <span className="font-mono text-[13px] font-semibold text-primary">{row.assetCode}</span>
    <span className="text-muted-foreground"> — </span>
    <span>{row.itemName}</span>
  </>;

  if (!detail) {
    return <tr
      tabIndex={onOpen ? 0 : undefined}
      aria-label={onOpen ? `Mở chi tiết yêu cầu cho ${row.assetCode}` : undefined}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        onOpen?.();
      }}
      onKeyDown={(event) => {
        if (!onOpen || event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onOpen();
      }}
      className={`group transition-colors hover:bg-muted/40 ${onOpen ? "cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary" : ""}`}
    >
      <td className="whitespace-nowrap px-4 py-3">
        <span className="inline-flex rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
          {row.assetCode}
        </span>
      </td>
      <td className="min-w-[220px] px-4 py-3">
        <div className="max-w-[340px] break-words text-sm font-semibold text-foreground">{row.itemName}</div>
      </td>
      <td className="min-w-[260px] px-4 py-3">
        <div className="flex items-start gap-2">
          <TypeIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-medium text-foreground">
              {maintenance ? REQUEST_MAINTENANCE_LABELS[row.maintenanceType] : "Chuyển tài sản"}
            </div>
            <div className="mt-0.5 max-w-[320px] line-clamp-2 break-words text-xs text-muted-foreground">
              {maintenance ? row.description : transferDestination(row)}
            </div>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <RequestTime value={row.createdAt} />
        </div>
      </td>
      <td className="min-w-[160px] px-4 py-3 text-sm text-foreground">
        <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />{person(row.requestedByName, row.requestedByEmail)}</span>
      </td>
      <td className="whitespace-nowrap px-4 py-3"><RequestStatusBadge row={row} /></td>
      <td className="whitespace-nowrap px-4 py-3 text-center">
        {href && <Link href={href} className="inline-flex h-9 items-center justify-center gap-1 rounded-md px-3 text-sm font-medium text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`Chi tiết yêu cầu cho ${row.assetCode}`}>
          Chi tiết <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>}
      </td>
    </tr>;
  }

  return <div className="min-w-0 space-y-5">
    <article className="min-w-0 space-y-5 overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <header className="flex flex-col gap-4 rounded-xl bg-muted/25 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">
              <TypeIcon className="size-3.5" aria-hidden="true" />{maintenance ? "Yêu cầu bảo trì" : "Yêu cầu chuyển tài sản"}
            </span>
            <RequestStatusBadge row={row} />
          </div>
          <h2 className="break-words text-lg font-semibold leading-7 sm:text-xl">{assetHeading}</h2>
        </div>
        {maintenance && row.status === "CONFIRMED" && row.maintenanceRecordId && <Link href={`/maintenance?id=${encodeURIComponent(row.maintenanceRecordId)}`} className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-border bg-card px-3.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Mở hồ sơ bảo trì</Link>}
      </header>
      <section aria-labelledby="request-info-heading" className="space-y-3">
        <h3 id="request-info-heading" className="text-sm font-semibold">Thông tin yêu cầu</h3>
        <dl className="grid gap-x-6 gap-y-4 rounded-xl bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Người gửi">{person(row.requestedByName, row.requestedByEmail)}</Info>
          <Info label="Thời gian gửi"><RequestTime value={row.createdAt} /></Info>
          {row.status !== "PENDING_APPROVAL" && <>
            <Info label="Người xử lý">{person(row.reviewedByName, row.reviewedByEmail)}</Info>
            <Info label="Thời gian xử lý"><RequestTime value={row.reviewedAt} /></Info>
          </>}
          {maintenance ? <>
            <Info label="Hình thức">{REQUEST_MAINTENANCE_LABELS[row.maintenanceType]}</Info>
            {row.maintenanceScheduledAt && <Info label="Lịch bảo trì đã duyệt"><RequestTime value={row.maintenanceScheduledAt} /></Info>}
            {row.maintenanceRecordStatus && <Info label="Tiến độ bảo trì">{maintenanceStatus}</Info>}
            {row.maintenanceRecordStatus && <Info label="Kết quả bảo trì" className="sm:col-span-2 lg:col-span-3">{row.maintenanceResultNote || "Chưa có kết quả nghiệm thu."}{row.maintenanceReturnRejectionReason ? ` · Phiếu nhập lại bị từ chối: ${row.maintenanceReturnRejectionReason}` : ""}{row.maintenanceFinalDecisionNote ? ` · ${row.maintenanceFinalDecisionNote}` : ""}</Info>}
          </> : <>
            <Info label="Vị trí nguồn"><span className="inline-flex items-start gap-1.5"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{row.fromLocationName || row.fromLocationCode || "Chưa có tên"}</span></Info>
            <Info label="Kho / vị trí nhận"><span className="inline-flex items-start gap-1.5"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{transferDestination(row)}</span></Info>
            {row.receivedAt && <Info label="Kho đích đã nhận"><RequestTime value={row.receivedAt} />{row.receivedCondition === "DAMAGED" ? " · Hỏng, chưa dùng được" : " · Tốt"}{row.receiveNote ? ` · ${row.receiveNote}` : ""}</Info>}
            {row.resolvedAt && <Info label="Đã xử lý sai lệch"><RequestTime value={row.resolvedAt} />{row.resolutionNote ? ` · ${row.resolutionNote}` : ""}</Info>}
          </>}
        </dl>
      </section>

      <section aria-labelledby="request-note-heading" className="rounded-xl border border-border p-4">
        <h3 id="request-note-heading" className="mb-2 text-sm font-semibold">{maintenance ? "Mô tả nhu cầu bảo trì" : "Ghi chú chuyển tài sản"}</h3>
        <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{maintenance ? row.description : row.note || "Không có ghi chú."}</p>
      </section>

      {row.status === "REJECTED" && <RejectionNotice reason={row.rejectionReason} />}
    </article>
  </div>;
}

