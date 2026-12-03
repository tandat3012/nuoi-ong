import * as React from 'react';
import { SidebarNavigation } from './sidebar-navigation';
import { HeaderBar } from './header-bar';
import { RouteAccessGate } from './route-access-gate';
import { DashboardSidebarBrand } from './dashboard-sidebar-brand';

export function AppShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-md focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Đi tới nội dung chính
      </a>

      <div className="management-shell min-h-screen bg-background lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)]">
        {/* Desktop persistent sidebar */}
        <aside className="relative isolate hidden border-r border-border bg-background lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <DashboardSidebarBrand />

          <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-3.5 pt-4 pb-8">
            <SidebarNavigation />
          </div>
        </aside>

        {/* Content area */}
        <div className="flex min-w-0 flex-col">
          <HeaderBar />
          <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8">
            <RouteAccessGate>{children}</RouteAccessGate>
          </main>
        </div>
      </div>
    </>
  );
}
