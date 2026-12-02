'use client';

import { useMemo } from 'react';
import {
  ArrowLeftRight,
  Truck,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

type Transfer = {
  id: string;
  status:
    | 'DRAFT'
    | 'PENDING_APPROVAL'
    | 'IN_TRANSIT'
    | 'DISCREPANCY'
    | 'CONFIRMED'
    | 'REJECTED'
    | 'CANCELLED';
};

export function TransferSummaryBar({
  transfers,
  totalItems,
}: {
  transfers: Transfer[];
  totalItems?: number;
}) {
  const summary = useMemo(() => {
    const total = totalItems ?? transfers.length;
    let inTransit = 0;
    let discrepancy = 0;
    let confirmed = 0;

    for (const t of transfers) {
      if (t.status === 'IN_TRANSIT') inTransit++;
      else if (t.status === 'DISCREPANCY') discrepancy++;
      else if (t.status === 'CONFIRMED') confirmed++;
    }

    return { total, inTransit, discrepancy, confirmed };
  }, [transfers, totalItems]);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {/* Total */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <ArrowLeftRight className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Tổng phiếu chuyển</p>
        <p className="text-lg font-bold tabular-nums text-foreground">
          {summary.total}
        </p>
        </div>
      </div>

      {/* In Transit */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <Truck className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đang vận chuyển</p>
        <p className="text-lg font-bold tabular-nums text-sky-700 dark:text-sky-400">
          {summary.inTransit}
        </p>
        </div>
      </div>

      {/* Discrepancy */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Lệch số lượng</p>
        <p className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
          {summary.discrepancy}
        </p>
        </div>
      </div>

      {/* Confirmed */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đã nhận hàng</p>
        <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
          {summary.confirmed}
        </p>
        </div>
      </div>
    </div>
  );
}

