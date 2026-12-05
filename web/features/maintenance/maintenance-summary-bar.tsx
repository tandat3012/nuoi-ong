import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Wrench,
} from "lucide-react";

export type MaintenanceSummary = {
  total: number;
  scheduled: number;
  inProgress: number;
  closed: number;
};

export function MaintenanceSummaryBar({
  summary,
}: {
  summary?: MaintenanceSummary;
}) {
  const cards = [
    {
      label: "Tổng hồ sơ bảo trì",
      value: summary?.total,
      hint: "Hồ sơ trong phạm vi được xem",
      Icon: ClipboardList,
      iconClass: "bg-primary/10 text-primary",
      valueClass: "text-foreground",
    },
    {
      label: "Đã lên lịch",
      value: summary?.scheduled,
      hint: "Chờ đến lịch bảo trì",
      Icon: CalendarClock,
      iconClass: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
      valueClass: "text-blue-700 dark:text-blue-400",
    },
    {
      label: "Đang xử lý",
      value: summary?.inProgress,
      hint: "Đang sửa hoặc chờ nghiệm thu",
      Icon: Wrench,
      iconClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      valueClass: "text-amber-700 dark:text-amber-400",
    },
    {
      label: "Đã kết thúc",
      value: summary?.closed,
      hint: "Hoàn tất, không đạt hoặc đã hủy",
      Icon: CheckCircle2,
      iconClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      valueClass: "text-emerald-700 dark:text-emerald-400",
    },
  ];

  return (
    <section
      aria-label="Thống kê hồ sơ bảo trì"
      className="grid grid-cols-2 gap-3 xl:grid-cols-4"
    >
      {cards.map(({ label, value, hint, Icon, iconClass, valueClass }) => (
        <article
          key={label}
          className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs"
        >
          <span
            className={`grid size-9 shrink-0 place-items-center rounded-lg ${iconClass}`}
          >
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <p className={`text-lg font-bold tabular-nums ${valueClass}`}>
              {value ?? "—"}
            </p>
            <p className="text-[0.6875rem] text-muted-foreground">{hint}</p>
          </div>
        </article>
      ))}
    </section>
  );
}
