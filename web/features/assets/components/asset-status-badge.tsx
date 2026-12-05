import { ASSET_STATUS_LABELS, type AssetStatus } from "../types/asset";
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  CheckCircle2,
  Clock3,
  UserCheck,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react";

const STATUS_CONFIG: Record<
  AssetStatus,
  { label: string; icon: LucideIcon; badgeClass: string }
> = {
  AVAILABLE: {
    label: "Sẵn sàng",
    icon: CheckCircle2,
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
  },
  ASSIGNED: {
    label: "Đã cấp phát",
    icon: UserCheck,
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
  },
  IN_USE: {
    label: "Đang sử dụng",
    icon: CheckCircle2,
    badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  },
  MAINTENANCE: {
    label: "Bảo trì",
    icon: Wrench,
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  },
  TRANSFER_PENDING: {
    label: "Chờ chuyển kho",
    icon: ArrowLeftRight,
    badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20",
  },
  DAMAGED: {
    label: "Hư hỏng",
    icon: AlertTriangle,
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  },
  LOST: {
    label: "Thất lạc",
    icon: XCircle,
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
  },
  RETIRED: {
    label: "Thanh lý",
    icon: Archive,
    badgeClass: "bg-muted text-muted-foreground border-border",
  },
};

export function AssetStatusBadge({
  status,
  size = "default",
}: {
  status: AssetStatus;
  size?: "default" | "medium";
}) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: ASSET_STATUS_LABELS[status] ?? status,
    icon: Clock3,
    badgeClass: "bg-muted text-muted-foreground border-border",
  };
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border ${size === "medium" ? "gap-1.5 px-2.5 py-1 text-sm" : "gap-1.5 px-2.5 py-0.5 text-xs"} font-medium ${cfg.badgeClass}`}
    >
      <Icon className={`${size === "medium" ? "size-3.5" : "size-3"} shrink-0`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
