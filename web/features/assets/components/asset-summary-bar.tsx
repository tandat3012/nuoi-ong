'use client';

import type { AssetListSummary, AssetView } from '../types/asset';
import {
  Package,
  CheckCircle2,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';

export function AssetSummaryBar({
  assets,
  totalItems,
  summary,
}: {
  assets: AssetView[];
  totalItems?: number;
  summary?: AssetListSummary;
}) {
  const total = totalItems ?? assets.length;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {/* Total Assets */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Package className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Tổng tài sản / thiết bị</p>
          <p className="text-lg font-bold tabular-nums text-foreground">{total}</p>
          <p className="text-[0.6875rem] text-muted-foreground">Thiết bị quản lý trong trại</p>
        </div>
      </div>

      {/* Available */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Sẵn sàng sử dụng</p>
          <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{summary?.available ?? '—'}</p>
          <p className="text-[0.6875rem] text-muted-foreground">Đang ở kho, sẵn sàng cấp phát</p>
        </div>
      </div>

      {/* In Use / Assigned */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
          <UserCheck className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đang cấp phát / Dùng</p>
          <p className="text-lg font-bold tabular-nums text-blue-700 dark:text-blue-400">{summary?.inUse ?? '—'}</p>
          <p className="text-[0.6875rem] text-muted-foreground">Nhân viên / tổ đội đang giữ</p>
        </div>
      </div>

      {/* Attention Needed */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Cần xử lý / Bảo trì</p>
          <p className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">{summary?.attention ?? '—'}</p>
          <p className="text-[0.6875rem] text-muted-foreground">Đang bảo trì, hỏng hoặc thất lạc</p>
        </div>
      </div>
    </div>
  );
}
