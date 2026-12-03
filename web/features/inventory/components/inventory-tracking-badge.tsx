import { Boxes, Layers, Wrench } from "lucide-react";
import type { InventoryTrackingMode } from "../types/inventory";

export function InventoryTrackingBadge({ mode, size = "small" }: { mode: InventoryTrackingMode; size?: "small" | "large" }) {
  const sharedClass = `inline-flex items-center gap-1 rounded-md border font-medium ${size === "large" ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs"}`;
  const iconClass = size === "large" ? "size-4 shrink-0" : "size-3 shrink-0";

  if (mode === "LOT") {
    return (
      <span className={`${sharedClass} border-purple-200/50 bg-purple-500/10 text-purple-700 dark:text-purple-300`}>
        <Layers className={iconClass} aria-hidden="true" />
        Theo lô
      </span>
    );
  }

  if (mode === "ASSET") {
    return (
      <span className={`${sharedClass} border-blue-200/50 bg-blue-500/10 text-blue-700 dark:text-blue-300`}>
        <Wrench className={iconClass} aria-hidden="true" />
        Theo tài sản
      </span>
    );
  }

  return (
    <span className={`${sharedClass} border-border bg-muted text-muted-foreground`}>
      <Boxes className={iconClass} aria-hidden="true" />
      Số lượng
    </span>
  );
}
