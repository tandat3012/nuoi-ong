import type { WarehouseStatus } from "../types/warehouse";
import { WAREHOUSE_STATUS_LABELS } from "../types/warehouse";
import { Archive, CheckCircle2 } from "lucide-react";

export function WarehouseStatusBadge({
  status,
}: {
  status: WarehouseStatus;
}) {
  const isActive = status === "ACTIVE";
  const Icon = isActive ? CheckCircle2 : Archive;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-sm font-medium ${
        isActive
          ? "border-success/20 bg-success/10 text-success"
          : "border-border bg-muted text-muted-foreground"
      }`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {WAREHOUSE_STATUS_LABELS[status] ?? status}
    </span>
  );
}
