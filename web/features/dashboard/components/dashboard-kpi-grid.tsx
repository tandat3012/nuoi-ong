'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CalendarClock, PackageSearch, ShoppingCart, Wrench } from 'lucide-react';
import { formatOrderMoney } from '@/features/commerce/orders/order.logic';
import { Skeleton } from '@/shared/components/ui/skeleton';
import type { DashboardSummary } from '../types/dashboard';

interface DashboardKpiGridProps {
  summary: DashboardSummary | null;
  isLoading: boolean;
  showOrders?: boolean;
}

type Metric = {
  title: string;
  value: string;
  detail: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

export function DashboardKpiGrid({
  summary,
  isLoading,
  showOrders = false,
}: DashboardKpiGridProps) {
  if (isLoading || !summary) {
    return (
      <section aria-label="Đang tải chỉ số" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="min-h-36 rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32 rounded-md" />
              <Skeleton className="size-10 rounded-xl" />
            </div>
            <Skeleton className="h-8 w-36 rounded-md" />
            <Skeleton className="h-3.5 w-28 rounded-md" />
          </div>
        ))}
      </section>
    );
  }

  const isUnpriced = (summary.unpricedItems ?? 0) > 0;
  const metrics: Metric[] = [];

  if (summary.stockValue !== null) {
    metrics.push({
      title: isUnpriced ? 'Giá trị tồn đã định giá' : 'Giá trị tồn kho',
      value: formatOrderMoney(summary.stockValue),
      detail: isUnpriced
        ? `${summary.unpricedItems} mặt hàng chưa có đơn giá`
        : 'Theo giá bình quân gia quyền di động',
      href: '/inventory',
      icon: PackageSearch,
    });
  }
  if (summary.belowMinimum !== null) {
    metrics.push({
      title: 'Dưới định mức',
      value: summary.belowMinimum.toLocaleString('vi-VN'),
      detail: 'Mặt hàng cần theo dõi',
      href: '/materials',
      icon: PackageSearch,
    });
  }
  if (summary.expiringLots !== null) {
    metrics.push({
      title: 'Lô sắp hết hạn',
      value: summary.expiringLots.toLocaleString('vi-VN'),
      detail: 'Trong vòng 30 ngày',
      href: '/inventory',
      icon: CalendarClock,
    });
  }
  if (summary.assetsInMaintenance !== null) {
    metrics.push({
      title: 'Tài sản bảo trì',
      value: summary.assetsInMaintenance.toLocaleString('vi-VN'),
      detail: 'Đang trong quá trình bảo trì',
      href: '/maintenance',
      icon: Wrench,
    });
  }
  if (showOrders && summary.ordersToday !== null) {
    metrics.push({
      title: 'Đơn hàng hôm nay',
      value: summary.ordersToday.toLocaleString('vi-VN'),
      detail: typeof summary.ordersPending === 'number' && summary.ordersPending > 0
        ? `${summary.ordersPending} đơn đang chờ xử lý`
        : 'Không có đơn chờ xử lý',
      href: '/store-orders',
      icon: ShoppingCart,
    });
  }

  return (
    <section aria-label="Chỉ số vận hành">
      <div className={`grid gap-4 sm:grid-cols-2 ${metrics.length > 4 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link
              key={metric.title}
              href={metric.href}
              className="group relative grid min-h-48 grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-3 overflow-hidden rounded-2xl border border-[#ead8c4] bg-[#fffefd] p-3 shadow-[0_2px_10px_rgba(93,55,27,0.06)] transition hover:-translate-y-0.5 hover:border-[#e6ad65] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706] sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-x-3 sm:p-4"
            >
              <Image
                src="/assets/dashboard/kpi-honey-wave-transparent.png"
                alt=""
                aria-hidden="true"
                width={378}
                height={63}
                unoptimized
                className="pointer-events-none absolute inset-x-0 bottom-0 h-auto w-full object-fill"
              />
              <span className="relative z-10 mt-5 grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff5e5] text-[#e27600] transition-colors group-hover:bg-[#d97706] group-hover:text-white sm:size-11">
                  <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="relative z-10 grid min-w-0 grid-rows-[2.5rem_2.25rem_2.5rem] content-start gap-y-1 self-stretch pt-4 pb-8">
                <p className="line-clamp-2 text-sm font-semibold leading-tight text-[#71533e]" title={metric.title}>{metric.title}</p>
                <p className={`font-bold leading-tight tracking-tight text-[#4c2815] tabular-nums group-hover:text-[#b85f08] ${metric.title === 'Giá trị tồn đã định giá' || metric.title === 'Giá trị tồn kho' ? (metrics.length > 4 ? 'text-lg min-[1440px]:text-xl' : 'text-2xl sm:text-[1.75rem]') : 'text-2xl sm:text-[1.75rem]'}`}>
                  {metric.value}
                </p>
                <p className="line-clamp-2 text-[0.8125rem] leading-5 text-[#856d5b]" title={metric.detail}>{metric.detail}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
