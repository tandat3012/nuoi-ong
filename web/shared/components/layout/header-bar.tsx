'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { Show, SignInButton, UserButton } from '@clerk/nextjs';
import { FarmSwitcher } from '@/features/auth/components/farm-switcher';
import { NotificationBell } from '@/features/notifications';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/components/ui/sheet';
import { Button } from '@/shared/components/ui/button';
import { Breadcrumbs } from './breadcrumbs';
import { BrandMark } from './brand-mark';
import { SidebarNavigation } from './sidebar-navigation';

export function HeaderBar() {
  const pathname = usePathname();
  const isDashboard = pathname === '/dashboard' || pathname === '/';
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  return (
    <header className={`sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8 ${isDashboard ? 'lg:hidden' : ''}`}>
      {/* Mobile left: Hamburger trigger + Brand */}
      <div className="flex shrink-0 items-center gap-3 lg:hidden">
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="size-8.5 rounded-md"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="size-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="management-shell flex w-72 flex-col bg-background p-0">
            <SheetHeader className="border-b border-border bg-background p-4 text-left">
              <SheetTitle className="flex items-center gap-2.5">
                <BrandMark />
                <div>
                  <p className="font-semibold text-sm leading-tight text-foreground">Nuôi Ong</p>
                  <p className="text-[0.65rem] text-muted-foreground font-normal">Quản lý nông trại</p>
                </div>
              </SheetTitle>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto p-4">
              <SidebarNavigation onNavigate={() => setDrawerOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>

        <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-sm tracking-tight">
          <BrandMark className="size-7 rounded-md" />
          <span className="hidden font-semibold sm:inline">Nuôi Ong</span>
        </Link>
      </div>

      {/* Desktop left: Breadcrumbs */}
      <div className="hidden lg:flex lg:items-center">
        <Breadcrumbs />
      </div>

      {/* Right controls */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Show when="signed-out">
          <SignInButton>
            <Button variant="outline" size="sm">
              Đăng nhập
            </Button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <React.Suspense fallback={null}>
            <NotificationBell />
          </React.Suspense>
          <FarmSwitcher />
          <div className="size-8.5 flex items-center justify-center">
            <UserButton />
          </div>
        </Show>
      </div>
    </header>
  );
}
