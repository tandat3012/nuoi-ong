'use client';

import Link from 'next/link';
import { BrandMark } from './brand-mark';

export function DashboardSidebarBrand() {
  return (
    <div className="flex h-14 shrink-0 items-center justify-center border-b border-[#f0e2cf] px-3">
      <Link
        href="/dashboard"
        aria-label="Quản lý kho trại ong - Trang tổng quan"
        className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-foreground"
      >
        <BrandMark />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight">Nuôi Ong</p>
          <p className="truncate text-[0.65rem] font-medium text-muted-foreground">Quản lý nông trại</p>
        </div>
      </Link>
    </div>
  );
}
