'use client';

import { useMemo } from 'react';
import {
  ClipboardCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

type Count = {
  id: string;
  status:
    | 'DRAFT'
    | 'COUNTING'
    | 'PENDING_APPROVAL'
    | 'CONFIRMED'
    | 'REJECTED'
    | 'CANCELLED';
};

export function CountSummaryBar({
  counts,
  totalItems,
}: {
  counts: Count[];
  totalItems?: number;
}) {
  const summary = useMemo(() => {
    const total = totalItems ?? counts.length;
    let counting = 0;
    let pendingOrDraft = 0;
    let confirmed = 0;

    for (const c of counts) {
      if (c.status === 'COUNTING') counting++;
      else if (c.status === 'DRAFT' || c.status === 'PENDING_APPROVAL') pendingOrDraft++;
      else if (c.status === 'CONFIRMED') confirmed++;
    }

    return { total, counting, pendingOrDraft, confirmed };
  }, [counts, totalItems]);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {/* Total */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <ClipboardCheck className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Tổng phiếu kiểm kê</p>
        <p className="text-lg font-bold tabular-nums text-foreground">
          {summary.total}
        </p>
        </div>
      </div>

      {/* Counting */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
          <Clock className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đang kiểm đếm</p>
        <p className="text-lg font-bold tabular-nums text-violet-700 dark:text-violet-400">
          {summary.counting}
        </p>
        </div>
      </div>

      {/* Pending / Draft */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertCircle className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Chờ duyệt / Bản nháp</p>
        <p className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
          {summary.pendingOrDraft}
        </p>
        </div>
      </div>

      {/* Confirmed */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đã xác nhận</p>
        <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
          {summary.confirmed}
        </p>
        </div>
      </div>
    </div>
  );
}

