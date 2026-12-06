'use client';

import * as React from 'react';
import Link from 'next/link';
import { History, ArrowRight, User } from 'lucide-react';
import { useAuthenticatedRequest } from '@/features/auth';
import { ApiError } from '@/shared/api/client';
import { HISTORY_ACTION_LABELS, HISTORY_ENTITY_LABELS } from '@/features/history/history.logic';
import type { AuditLogPage } from '@/features/history/types/history';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { ErrorAlert } from '@/shared/components/ui/error-alert';
import { Button } from '@/shared/components/ui/button';

interface ActivityFeedProps {
  farmId: string;
}

function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSeconds < 60) return 'Vừa xong';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes} phút trước`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays} ngày trước`;

    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return dateString;
  }
}

export function DashboardActivityFeed({ farmId }: ActivityFeedProps) {
  const request = useAuthenticatedRequest();
  const [data, setData] = React.useState<AuditLogPage | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);
  const [isForbidden, setIsForbidden] = React.useState(false);
  const [retry, setRetry] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    request<AuditLogPage>('/audit-logs', {
      params: { farmId, page: 1, pageSize: 5 },
    })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setHasError(false);
          setIsForbidden(false);
          setIsLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          if (error instanceof ApiError && error.status === 403) {
            setIsForbidden(true);
            setHasError(false);
          } else {
            setHasError(true);
          }
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [request, farmId, retry]);

  if (isForbidden) return null;

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#ead8c4] bg-[#fffefd] p-5 shadow-[0_2px_10px_rgba(93,55,27,0.06)] sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-3 border-b border-[#efe1d1] pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-[#512b17] sm:text-lg">
              <History className="size-5 text-[#d97706]" />
              <span>Hoạt động gần đây</span>
            </h3>
            <p className="mt-1 text-sm text-[#806b59]">Nhật ký thay đổi mới nhất</p>
          </div>
          <Link
            href="/history"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#a6530c] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706]"
          >
            <span>Tất cả</span>
            <ArrowRight className="size-3" />
          </Link>
        </div>

        <div className="mt-2 divide-y divide-[#f0e5d9]">
          {isLoading ? (
            Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 py-3">
                <Skeleton className="size-9 shrink-0 rounded-xl" />
                <div className="space-y-1 flex-1">
                  <Skeleton className="h-4 w-3/4 rounded-md" />
                  <Skeleton className="h-3 w-1/3 rounded-md" />
                </div>
              </div>
            ))
          ) : hasError ? (
            <div className="space-y-2 py-4">
              <ErrorAlert message="Không tải được hoạt động gần đây." />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsLoading(true);
                  setRetry((value) => value + 1);
                }}
              >
                Thử tải lại
              </Button>
            </div>
          ) : !data || data.data.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Chưa có hoạt động nào được ghi nhận.
            </div>
          ) : (
            data.data.map((item) => {
              const entityName = HISTORY_ENTITY_LABELS[item.entityType] ?? item.entityType;
              const actionName = HISTORY_ACTION_LABELS[item.action] ?? item.action;
              const refCode = item.entityId ? data.references[item.entityId] : undefined;
              const actorName = item.actor?.name || item.actor?.email?.split('@')[0] || 'Nhân viên';

              return (
                <div key={item.id} className="flex items-start gap-3 py-3 text-sm">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#fff1dc] text-[#c9670c] font-medium">
                    <User className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 leading-relaxed">
                    <p className="text-[#52321e]">
                      <span className="font-semibold">{actorName}</span>{' '}
                      <span className="text-[#806b59]">{actionName.toLowerCase()}</span>{' '}
                      <span className="font-medium">{entityName}</span>
                      {refCode && (
                        <span className="ml-1 inline-block rounded bg-[#f8efe3] px-1.5 py-0.5 font-mono text-xs font-medium text-[#674526]">
                          {refCode}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-[#8b7663]">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-[#efe1d1] pt-3 text-center">
        <Link
          href="/history"
          className="text-sm font-medium text-[#806b59] transition-colors hover:text-[#a6530c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706]"
        >
          Xem chi tiết lịch sử thay đổi →
        </Link>
      </div>
    </div>
  );
}

