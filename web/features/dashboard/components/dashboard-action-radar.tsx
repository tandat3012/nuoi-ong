'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import type { DashboardSummary } from '../types/dashboard';

interface DashboardActionRadarProps {
  summary: DashboardSummary;
  showOrders?: boolean;
}

export function DashboardActionRadar({ summary, showOrders = false }: DashboardActionRadarProps) {
  // Collect actionable items
  const items: Array<{
    id: string;
    title: string;
    count: number;
    unit: string;
    description: string;
    href: string;
    severity: 'critical' | 'warning' | 'info' | 'store';
  }> = [];

  // Critical: Expired lots still in stock
  if (typeof summary.expiredLots === 'number' && summary.expiredLots > 0) {
    items.push({
      id: 'expired-lots',
      title: 'Lô hàng đã hết hạn còn tồn',
      count: summary.expiredLots,
      unit: 'lô',
      description: 'Cần cách ly hoặc lập phiếu xuất hủy để tránh thất thoát chất lượng.',
      href: '/inventory',
      severity: 'critical',
    });
  }

  // Warning: Below minimum threshold
  if (typeof summary.belowMinimum === 'number' && summary.belowMinimum > 0) {
    items.push({
      id: 'below-minimum',
      title: 'Vật tư dưới mức an toàn',
      count: summary.belowMinimum,
      unit: 'mặt hàng',
      description: 'Tồn kho thực tế thấp hơn định mức tối thiểu, cần lập kế hoạch nhập hàng.',
      href: '/materials',
      severity: 'warning',
    });
  }

  // Warning: Expiring within 30 days
  if (typeof summary.expiringLots === 'number' && summary.expiringLots > 0) {
    items.push({
      id: 'expiring-lots',
      title: 'Lô sắp hết hạn trong 30 ngày',
      count: summary.expiringLots,
      unit: 'lô',
      description: 'Ưu tiên xuất dùng trước (FEFO) để đảm bảo tuổi thọ và chất lượng.',
      href: '/inventory',
      severity: 'warning',
    });
  }

  // Pending adjustments requiring approval
  if (typeof summary.pendingAdjustments === 'number' && summary.pendingAdjustments > 0) {
    items.push({
      id: 'pending-adjustments',
      title: 'Điều chỉnh tồn kho chờ duyệt',
      count: summary.pendingAdjustments,
      unit: 'phiếu',
      description: 'Có chênh lệch kiểm kê cần người quản lý kho rà soát và phê duyệt.',
      href: '/inventory',
      severity: 'info',
    });
  }

  // Pending store orders
  if (showOrders && typeof summary.ordersPending === 'number' && summary.ordersPending > 0) {
    items.push({
      id: 'pending-orders',
      title: 'Đơn hàng mới chờ xác nhận',
      count: summary.ordersPending,
      unit: 'đơn',
      description: 'Khách hàng đã đặt đơn mới trên cửa hàng, cần duyệt và chuẩn bị hàng.',
      href: '/store-orders',
      severity: 'store',
    });
  }

  // Assets under maintenance
  if (typeof summary.assetsInMaintenance === 'number' && summary.assetsInMaintenance > 0) {
    items.push({
      id: 'assets-maintenance',
      title: 'Thiết bị đang bảo trì',
      count: summary.assetsInMaintenance,
      unit: 'thiết bị',
      description: 'Đang trong quá trình sửa chữa hoặc bảo dưỡng định kỳ.',
      href: '/maintenance',
      severity: 'info',
    });
  }

  const heading = (
    <div className="flex shrink-0 items-center gap-3 pr-2">
      <span className="grid size-10 place-items-center rounded-xl bg-[#fff0d8] text-[#c9670c]">
        <AlertTriangle className="size-5" />
      </span>
      <h2 className="text-base font-bold tracking-tight text-[#512b17] sm:text-lg">Cảnh báo ưu tiên</h2>
    </div>
  );

  if (items.length === 0) {
    return (
      <section aria-label="Cảnh báo vận hành" className="flex flex-col gap-3 rounded-xl border border-[#efd5b8] bg-[#fff4e8] p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3">
        {heading}
        <p className="inline-flex items-center gap-2 rounded-full border border-[#bde8ca] bg-[#effaf2] px-3 py-2 text-sm font-semibold text-[#237542]">
          <ShieldCheck className="size-4" />
          Không có cảnh báo cần xử lý
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Cảnh báo vận hành" className="rounded-xl border border-[#f3caa7] bg-[#fff3e9] px-4 py-3 shadow-[0_2px_10px_rgba(93,55,27,0.04)] sm:px-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-5">
        {heading}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 xl:justify-between">
          {items.map((item) => {
            const dotColor = item.severity === 'critical'
              ? 'bg-red-500'
              : item.severity === 'warning'
                ? 'bg-amber-500'
                : item.severity === 'store'
                  ? 'bg-orange-500'
                  : 'bg-sky-600';
            return (
              <Link
                key={item.id}
                href={item.href}
                title={item.description}
                aria-label={`${item.count} ${item.unit}: ${item.title}. ${item.description}`}
                className="group inline-flex min-h-9 items-center gap-2 rounded-md px-1.5 text-sm text-[#65391f] transition-colors hover:bg-white/70 hover:text-[#a6530c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706]"
              >
                <span className={`size-2.5 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
                <span className="font-bold tabular-nums">{item.count}</span>
                <span className="truncate">{item.unit} {item.title.toLowerCase()}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

