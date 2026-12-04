"use client";

import {
  MATERIAL_KIND_LABELS,
  RECORD_STATUS_LABELS,
  type MaterialKind,
  type MaterialTrackingMode,
  type RecordStatus,
} from "../types/material";
import { Archive, Boxes, CheckCircle2, Layers } from "lucide-react";

export function MaterialStatusBadge({
  status,
  size = "default",
}: {
  status: RecordStatus;
  size?: "default" | "medium";
}) {
  const isActive = status === "ACTIVE";
  const Icon = isActive ? CheckCircle2 : Archive;

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border font-medium ${size === "medium" ? "gap-1.5 px-2.5 py-1 text-sm" : "gap-1.5 px-2.5 py-0.5 text-xs"} ${
        isActive
          ? "border-success/20 bg-success/10 text-success"
          : "border-border bg-muted text-muted-foreground"
      }`}
    >
      <Icon className={`${size === "medium" ? "size-3.5" : "size-3"} shrink-0`} aria-hidden="true" />
      {RECORD_STATUS_LABELS[status] ?? status}
    </span>
  );
}

const KIND_CONFIG: Record<MaterialKind, { badgeClass: string; dotClass: string }> = {
  FEED: {
    badgeClass: "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    dotClass: "bg-amber-500",
  },
  TREATMENT: {
    badgeClass: "border-purple-500/20 bg-purple-500/10 text-purple-700 dark:text-purple-400",
    dotClass: "bg-purple-500",
  },
  PACKAGING: {
    badgeClass: "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400",
    dotClass: "bg-blue-500",
  },
  MAINTENANCE_SUPPLY: {
    badgeClass: "border-cyan-500/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400",
    dotClass: "bg-cyan-500",
  },
  CONSUMABLE: {
    badgeClass: "border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-400",
    dotClass: "bg-orange-500",
  },
  OTHER: {
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
    dotClass: "bg-zinc-400",
  },
};

export function MaterialKindBadge({ kind }: { kind?: MaterialKind | null }) {
  if (!kind) {
    return <span className="text-muted-foreground text-xs">—</span>;
  }

  const cfg = KIND_CONFIG[kind] ?? KIND_CONFIG.OTHER;
  const label = MATERIAL_KIND_LABELS[kind] ?? kind;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${cfg.dotClass}`} aria-hidden="true" />
      {label}
    </span>
  );
}

export function MaterialTrackingBadge({ mode }: { mode: MaterialTrackingMode }) {
  const isLot = mode === "LOT";

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${
        isLot
          ? "border-purple-200/50 bg-purple-500/10 text-purple-700 dark:text-purple-300"
          : "border-border bg-muted/40 text-muted-foreground"
      }`}
    >
      {isLot ? (
        <Layers className="size-3 shrink-0" aria-hidden="true" />
      ) : (
        <Boxes className="size-3 shrink-0" aria-hidden="true" />
      )}
      <span>{isLot ? "Theo lô" : "Số lượng"}</span>
    </span>
  );
}

