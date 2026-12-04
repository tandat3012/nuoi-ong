"use client";

import {
  Boxes,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { MaterialListRow, MaterialListSummary } from "../types/material";

interface MaterialSummaryBarProps {
  materials: MaterialListRow[];
  totalItems?: number;
  summary?: MaterialListSummary;
}

export function MaterialSummaryBar({
  materials,
  totalItems,
  summary,
}: MaterialSummaryBarProps) {
  const total = totalItems ?? materials.length;

  const cards = [
    {
      title: "Tổng danh mục vật tư",
      value: total,
      subtext: "Mặt hàng đã đăng ký",
      icon: Boxes,
      iconClass: "bg-primary/10 text-primary",
      valueClass: "text-foreground",
    },
    {
      title: "Theo dõi theo Lô (Lot)",
      value: summary?.lotCount ?? "—",
      subtext: "Kiểm soát hạn dùng & xuất xứ",
      icon: Layers,
      iconClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
      valueClass: "text-foreground",
    },
    {
      title: "Đang hoạt động",
      value: summary?.activeCount ?? "—",
      subtext: "Sẵn sàng nhập / xuất kho",
      icon: CheckCircle2,
      iconClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      valueClass: "text-emerald-600 dark:text-emerald-400",
    },
    {
      title: "Cần chú ý tồn kho",
      value: summary?.lowStockCount ?? "—",
      subtext: "Hết hàng hoặc dưới định mức",
      icon: AlertTriangle,
      iconClass: (summary?.lowStockCount ?? 0) > 0
        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
        : "bg-muted/60 text-muted-foreground",
      valueClass: (summary?.lowStockCount ?? 0) > 0
        ? "text-amber-700 dark:text-amber-300"
        : "text-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className={`flex items-center gap-3 rounded-xl border p-3 shadow-2xs ${card.title === "Cần chú ý tồn kho" && (summary?.lowStockCount ?? 0) > 0 ? "border-amber-500/30 bg-amber-500/5" : "border-border bg-card"}`}
          >
            <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${card.iconClass}`}>
              <Icon className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
                {card.title}
              </p>
              <p className={`text-lg font-bold tabular-nums ${card.valueClass}`}>
                {card.value}
              </p>
              <p className="truncate text-[0.7rem] text-muted-foreground">{card.subtext}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

