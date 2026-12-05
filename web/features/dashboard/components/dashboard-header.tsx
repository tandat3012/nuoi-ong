'use client';

import * as React from 'react';
import Link from 'next/link';
import { RefreshCw, Plus, ScanLine, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, CalendarDays } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { managementPrimaryActionClassName } from '@/shared/lib/management-ui';
import { FarmSwitcher } from '@/features/auth/components/farm-switcher';
import { NotificationBell } from '@/features/notifications';
import { UserButton } from '@clerk/nextjs';
import { formatRoleName } from '../types/dashboard';

interface DashboardHeaderProps {
  roleCode?: string;
  isStoreFarm?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  canManageWarehouse?: boolean;
}

export function DashboardHeader({
  roleCode,
  onRefresh,
  isRefreshing = false,
  canManageWarehouse = false,
}: DashboardHeaderProps) {
  const [quickMenuOpen, setQuickMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setQuickMenuOpen(false);
      }
    }
    if (quickMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [quickMenuOpen]);

  // Current date formatted in Vietnamese
  const todayFormatted = React.useMemo(() => {
    try {
      const now = new Date();
      return new Intl.DateTimeFormat('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(now);
    } catch {
      return '';
    }
  }, []);

  return (
    <header className="border-b border-[#ead8c4] pb-4">
      <div className="flex min-w-0 items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-[#492615] sm:text-[2.5rem]">Tổng quan</h1>
          {roleCode && (
            <Badge variant="outline" className="rounded-full border-[#efcfaa] bg-[#fff3df] px-3 py-1 text-xs font-semibold text-[#8d4a11]">
              {formatRoleName(roleCode)}
            </Badge>
          )}
        </div>
        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          <NotificationBell />
          <UserButton />
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 sm:max-w-md">
          <FarmSwitcher className="max-w-full" wide />
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#efd9c1] bg-white/80 px-3 text-sm text-[#755b49] capitalize">
            <CalendarDays className="size-4 text-[#a16207]" aria-hidden="true" />
            {todayFormatted}
          </span>
        {onRefresh && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="h-10 gap-2 rounded-lg border-[#e8d4bd] bg-white px-3 text-sm font-semibold text-[#6c4328] hover:bg-[#fff2dc] hover:text-[#8d4a11]"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </Button>
        )}

        {/* Quick action popup */}
        {canManageWarehouse && (
          <div className="relative" ref={menuRef}>
            <Button
              variant="default"
              size="sm"
              onClick={() => setQuickMenuOpen((prev) => !prev)}
              className={`h-10 gap-2 rounded-lg px-4 text-sm font-semibold ${managementPrimaryActionClassName}`}
              aria-expanded={quickMenuOpen}
              aria-haspopup="menu"
            >
              <Plus className="size-4" />
              <span>Thao tác nhanh</span>
            </Button>

            {quickMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-card p-1.5 shadow-lg z-50 animate-in fade-in zoom-in-95 duration-100"
              >
                <div className="px-2.5 py-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground">
                  Lập chứng từ kho
                </div>
                <Link
                  href="/receipts"
                  onClick={() => setQuickMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary/60 transition-colors"
                >
                  <ArrowDownToLine className="size-4 text-primary" />
                  <span>Tạo phiếu nhập kho</span>
                </Link>
                <Link
                  href="/issues"
                  onClick={() => setQuickMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary/60 transition-colors"
                >
                  <ArrowUpFromLine className="size-4 text-primary" />
                  <span>Tạo phiếu xuất kho</span>
                </Link>
                <Link
                  href="/counts"
                  onClick={() => setQuickMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary/60 transition-colors"
                >
                  <ClipboardCheck className="size-4 text-primary" />
                  <span>Phiếu kiểm kê kho</span>
                </Link>
                <div className="my-1 border-t border-border/50" />
                <Link
                  href="/scan"
                  onClick={() => setQuickMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary/60 transition-colors"
                >
                  <ScanLine className="size-4 text-primary" />
                  <span>Quét mã QR tra cứu</span>
                </Link>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </header>
  );
}

