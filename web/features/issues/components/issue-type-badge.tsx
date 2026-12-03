import {
  AlertTriangle,
  Ellipsis,
  Package,
  ShoppingCart,
  Trash2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ISSUE_TYPE_LABELS, type IssueType } from "../types/issue";

const TYPE_CONFIG: Record<IssueType, { badgeClass: string; icon: LucideIcon }> = {
  CONSUMPTION: {
    badgeClass: "bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20",
    icon: Package,
  },
  SALE: {
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20",
    icon: ShoppingCart,
  },
  MAINTENANCE: {
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
    icon: Wrench,
  },
  DAMAGE: {
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
    icon: AlertTriangle,
  },
  DISPOSAL: {
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20",
    icon: Trash2,
  },
  OTHER: {
    badgeClass: "bg-muted text-muted-foreground border-border",
    icon: Ellipsis,
  },
};

export function IssueTypeBadge({ type, size = "small" }: { type: IssueType; size?: "small" | "medium" | "large" }) {
  const config = TYPE_CONFIG[type] ?? TYPE_CONFIG.OTHER;
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${size === "large" ? "px-3 py-1 text-sm" : size === "medium" ? "px-2.5 py-1 text-sm" : "px-2.5 py-0.5 text-xs"} ${config.badgeClass}`}>
      <Icon className={size === "large" ? "size-4 shrink-0" : size === "medium" ? "size-3.5 shrink-0" : "size-3 shrink-0"} aria-hidden="true" />
      {ISSUE_TYPE_LABELS[type] ?? type}
    </span>
  );
}
