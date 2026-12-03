'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';

export function DashboardSidebarArtwork() {
  const pathname = usePathname();

  if (pathname !== '/dashboard' && pathname !== '/') return null;

  return (
    <div className="relative z-0 shrink-0 border-t border-[#f0e2cf] bg-[#fffaf2] px-2 pt-2">
      <Image
        src="/assets/dashboard/sidebar-apiary.png"
        alt="Minh họa thùng ong và hoa trong vườn"
        width={232}
        height={275}
        className="h-44 w-full object-contain object-bottom"
        priority={false}
      />
    </div>
  );
}
