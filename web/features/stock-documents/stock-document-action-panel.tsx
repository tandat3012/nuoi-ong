import type { ReactNode } from "react";

/** Shared presentation for state- and permission-dependent stock document actions. */
export function StockDocumentActionPanel({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <section
      aria-label="Thao tác phiếu"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      {!compact && <div className="min-w-0 space-y-1">
        <h2 className="text-base font-semibold text-foreground">Thao tác phiếu</h2>
        <p className="text-sm text-muted-foreground">
          Các thao tác hiển thị theo quyền và trạng thái hiện tại.
        </p>
      </div>}
      <div className={`flex flex-wrap items-center gap-2 sm:justify-end [&>button]:min-h-10 [&>button]:px-4 [&>button]:text-sm [&>button]:font-semibold ${compact ? "sm:ml-auto" : ""}`}>
        {children}
      </div>
    </section>
  );
}
