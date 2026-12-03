'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowRightLeft,
  ClipboardCheck,
  ScanLine,
  ChartColumnBig,
} from 'lucide-react';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';

interface QuickActionsProps {
  canManageWarehouse?: boolean;
}

export function DashboardQuickActions({ canManageWarehouse = true }: QuickActionsProps) {
  if (!canManageWarehouse) return null;

  const actions = [
    {
      title: 'Phiếu nhập',
      description: 'Nhập vật tư, mật ong hoặc thiết bị',
      href: '/receipts',
      icon: ArrowDownToLine,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
    {
      title: 'Phiếu xuất',
      description: 'Xuất sử dụng tại trại hoặc xuất bán',
      href: '/issues',
      icon: ArrowUpFromLine,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
    {
      title: 'Điều chuyển',
      description: 'Chuyển hàng giữa các kho trang trại',
      href: '/transfers',
      icon: ArrowRightLeft,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
    {
      title: 'Kiểm kê',
      description: 'Đối chiếu số lượng thực tế với hệ thống',
      href: '/counts',
      icon: ClipboardCheck,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
    {
      title: 'Quét QR',
      description: 'Tra cứu nhanh thùng ong, thiết bị, lô hàng',
      href: '/scan',
      icon: ScanLine,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
    {
      title: 'Báo cáo',
      description: 'Chi tiết biến động và giá trị theo kỳ',
      href: '/reports',
      icon: ChartColumnBig,
      color: 'text-primary',
      bg: 'bg-secondary group-hover:bg-primary group-hover:text-primary-foreground',
    },
  ];

  return (
    <section aria-label="Thao tác nghiệp vụ nhanh">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {actions.map((action, index) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.title}
              href={action.href}
              title={`${action.title}: ${action.description}`}
              className={`group flex min-h-[4.5rem] items-center justify-center gap-2.5 rounded-xl border px-3 py-3 text-center transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706] ${index === 0 ? managementPrimaryActionClassName : 'border-[#ead8c4] bg-[#fffefd] text-[#512d18] hover:border-[#dfa85f] hover:bg-[#fff3df]'}`}
            >
              <Icon className={`size-7 shrink-0 ${index === 0 ? 'text-white' : 'text-[#e27600]'}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold leading-tight ${index === 0 ? 'text-white' : 'text-[#512d18] group-hover:text-[#a6530c]'}`}>
                  {action.title}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

