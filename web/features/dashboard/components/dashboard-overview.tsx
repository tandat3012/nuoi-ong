'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, Package, ScanLine, Wrench } from 'lucide-react';
import { useAuthenticatedRequest, useFarmMembership } from '@/features/auth';
import { ErrorAlert } from '@/shared/components/ui/error-alert';
import type { DashboardSummary } from '../types/dashboard';
import { DashboardHeader } from './dashboard-header';
import { DashboardActionRadar } from './dashboard-action-radar';
import { DashboardKpiGrid } from './dashboard-kpi-grid';
import { DashboardQuickActions } from './dashboard-quick-actions';
import { DashboardTrendSummary } from './dashboard-trend-summary';
import { DashboardActivityFeed } from './dashboard-activity-feed';

export function DashboardOverview() {
  const access = useFarmMembership();
  const {
    membership,
    selectedFarmId,
    isStoreFarm,
    canViewMetrics,
    canViewHistory,
    canAccessFarmArea,
    canManageStore,
    canManageWarehouse,
  } = access;

  const request = useAuthenticatedRequest();
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [result, setResult] = React.useState<{
    key: string;
    data: DashboardSummary | null;
  } | null>(null);

  const handleRefresh = React.useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  const requestKey = `${selectedFarmId}:${refreshKey}`;
  const canFetch = Boolean(selectedFarmId && canViewMetrics);

  React.useEffect(() => {
    if (!selectedFarmId || !canViewMetrics) return;

    let cancelled = false;
    request<{ data: DashboardSummary }>('/dashboard/summary', {
      params: { farmId: selectedFarmId },
    })
      .then(({ data }) => {
        if (!cancelled) setResult({ key: requestKey, data });
      })
      .catch(() => {
        if (!cancelled) setResult({ key: requestKey, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [request, selectedFarmId, canViewMetrics, requestKey]);

  const isLoading = canFetch && result?.key !== requestKey;
  const error = canFetch && result?.key === requestKey && result.data === null;
  const summary = result?.key.startsWith(`${selectedFarmId}:`) ? result.data : null;

  if (!membership || !selectedFarmId) {
    return (
      <div className="py-12 text-center">
        <h2 className="text-lg font-semibold text-foreground">Chọn trang trại để bắt đầu làm việc</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Vui lòng chọn trang trại từ thanh điều hướng trên cùng để truy cập bảng điều khiển vận hành.
        </p>
      </div>
    );
  }

  const primaryRole = membership.roles[0];
  const showOrders = isStoreFarm && canManageStore;

  return (
    <div className="dashboard-overview -mx-4 -mt-4 min-h-[calc(100vh-3.5rem)] space-y-5 bg-[#fffaf2] px-4 pb-8 pt-5 text-[#452515] sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-7">
      {/* Executive Header with Refresh & Quick Actions */}
      <DashboardHeader
        roleCode={primaryRole}
        onRefresh={handleRefresh}
        isRefreshing={isLoading}
        canManageWarehouse={canManageWarehouse}
        isStoreFarm={isStoreFarm}
      />

      {error && (
        <ErrorAlert message="Không tải được số liệu tổng quan của trang trại. Vui lòng thử bấm Làm mới lại." />
      )}

      {/* Cảnh báo và việc cần theo dõi */}
      {summary && canViewMetrics && (
        <DashboardActionRadar summary={summary} showOrders={showOrders} />
      )}

      {/* Chỉ số lấy trực tiếp từ API hiện tại */}
      {canViewMetrics && (
        <DashboardKpiGrid
          summary={summary}
          isLoading={isLoading}
          showOrders={showOrders}
        />
      )}

      {/* Phím tắt giữ nguyên liên kết và điều kiện quyền hiện hành */}
      <DashboardQuickActions canManageWarehouse={canManageWarehouse} />

      {/* Biến động kho và lịch sử thao tác */}
      {(canManageWarehouse || canViewHistory) && (
        <div className="grid gap-4 xl:grid-cols-12">
          {canManageWarehouse && (
            <div className={canViewHistory ? 'xl:col-span-7' : 'xl:col-span-12'}>
              <DashboardTrendSummary
                key={`trend-${selectedFarmId}-${refreshKey}`}
                farmId={selectedFarmId}
                canManageWarehouse={canManageWarehouse}
              />
            </div>
          )}
          {canViewHistory && (
            <div className={canManageWarehouse ? 'xl:col-span-5' : 'xl:col-span-12'}>
              <DashboardActivityFeed
                key={`feed-${selectedFarmId}-${refreshKey}`}
                farmId={selectedFarmId}
              />
            </div>
          )}
        </div>
      )}

      {/* Lối tắt cho vai trò không xem số liệu tổng quan / nhật ký (vd: Bảo trì, Khách) */}
      {!canViewMetrics && !canViewHistory && canAccessFarmArea && (
        <section
          aria-label="Lối tắt công việc"
          className="rounded-2xl border border-[#ead8c4] bg-[#fffefd] p-5 shadow-[0_2px_10px_rgba(93,55,27,0.06)] sm:p-6"
        >
          <h2 className="text-base font-bold tracking-tight text-[#512b17] sm:text-lg">
            Khu vực làm việc của bạn
          </h2>
          <p className="mt-1 text-sm text-[#806b59]">
            Chọn nhanh mục nghiệp vụ thuộc phạm vi vai trò hiện tại.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { href: '/maintenance', title: 'Bảo trì', description: 'Lịch bảo trì, chi phí và kết quả', icon: Wrench },
              { href: '/requests', title: 'Yêu cầu', description: 'Yêu cầu bảo trì và chuyển tài sản', icon: ClipboardList },
              { href: '/assets', title: 'Tài sản', description: 'Theo dõi thiết bị, người giữ và vòng đời', icon: Package },
              { href: '/scan', title: 'Tra cứu QR', description: 'Quét nhãn QR tài sản, mặt hàng hoặc tồn kho', icon: ScanLine },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-start gap-3 rounded-xl border border-[#ead8c4] bg-[#fffaf2] p-4 transition-all hover:-translate-y-0.5 hover:border-[#dfa85f] hover:bg-[#fff3df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706]"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff1dc] text-[#c9670c]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 font-semibold text-[#512b17] group-hover:text-[#a6530c]">
                      <span>{item.title}</span>
                      <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                    <span className="mt-0.5 block text-xs text-[#806b59]">
                      {item.description}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
