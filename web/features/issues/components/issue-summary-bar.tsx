'use client';

import { useMemo } from 'react';
import type { Issue } from '../types/issue';
import { ISSUE_TYPE_LABELS } from '../types/issue';
import {
  FileSpreadsheet,
  Clock,
  CheckCircle2,
  Layers,
} from 'lucide-react';

export function IssueSummaryBar({
  issues,
  totalItems,
}: {
  issues: Issue[];
  totalItems?: number;
}) {
  const summary = useMemo(() => {
    const total = totalItems ?? issues.length;
    let draftCount = 0;
    let confirmedCount = 0;
    const typeCountMap: Record<string, number> = {};

    for (const item of issues) {
      if (item.status === 'DRAFT' || item.status === 'PENDING_APPROVAL') {
        draftCount++;
      } else if (item.status === 'CONFIRMED') {
        confirmedCount++;
      }

      if (item.issueType) {
        typeCountMap[item.issueType] = (typeCountMap[item.issueType] ?? 0) + 1;
      }
    }

    // Find the most frequent issue type
    let topType = 'CONSUMPTION';
    let maxCount = 0;
    for (const [type, count] of Object.entries(typeCountMap)) {
      if (count > maxCount) {
        maxCount = count;
        topType = type;
      }
    }

    return {
      total,
      draftCount,
      confirmedCount,
      topTypeName: ISSUE_TYPE_LABELS[topType as keyof typeof ISSUE_TYPE_LABELS] ?? 'Xuất sử dụng',
      topTypeCount: maxCount,
    };
  }, [issues, totalItems]);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {/* Total Issues */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <FileSpreadsheet className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Tổng phiếu xuất</p>
        <p className="text-lg font-bold tabular-nums text-foreground">
          {summary.total}
        </p>
        </div>
      </div>

      {/* Pending / Drafts */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Clock className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Chờ xuất / Bản nháp</p>
        <p className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
          {summary.draftCount}
        </p>
        </div>
      </div>

      {/* Confirmed */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Đã xuất kho</p>
        <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
          {summary.confirmedCount}
        </p>
        </div>
      </div>

      {/* Top Issue Type */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
          <Layers className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
        <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">Loại xuất chính</p>
        <p className="truncate text-lg font-bold text-foreground">
          {summary.topTypeName}
        </p>
        <p className="text-[0.6875rem] text-muted-foreground">
          {summary.topTypeCount > 0 ? `${summary.topTypeCount} phiếu gần đây` : 'Chưa có phân loại'}
        </p>
        </div>
      </div>
    </div>
  );
}

