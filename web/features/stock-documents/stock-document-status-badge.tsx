import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileEdit,
  Truck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

type StatusPresentation = {
  icon: LucideIcon;
  className: string;
};

const STATUS_PRESENTATION: Record<string, StatusPresentation> = {
  CONFIRMED: {
    icon: CheckCircle2,
    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/50 font-semibold',
  },
  DRAFT: {
    icon: FileEdit,
    className: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200/50 font-medium',
  },
  PENDING_APPROVAL: {
    icon: Clock3,
    className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20 font-medium',
  },
  IN_TRANSIT: {
    icon: Truck,
    className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20 font-medium',
  },
  DISCREPANCY: {
    icon: AlertTriangle,
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 font-medium',
  },
  COUNTING: {
    icon: Clock3,
    className: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20 font-medium',
  },
  REJECTED: {
    icon: XCircle,
    className: 'bg-destructive/10 text-destructive border-destructive/20 font-medium',
  },
  CANCELLED: {
    icon: XCircle,
    className: 'bg-muted text-muted-foreground border-border font-medium',
  },
};

export function StockDocumentStatusBadge({
  status,
  label,
  size = 'default',
}: {
  status: string;
  label: string;
  size?: 'default' | 'medium' | 'large';
}) {
  const presentation = STATUS_PRESENTATION[status] ?? {
    icon: XCircle,
    className: 'bg-destructive/10 text-destructive border-destructive/20 font-medium',
  };
  const Icon = presentation.icon;

  return (
    <span
      className={`inline-flex items-center rounded-full border ${size === 'large' ? 'gap-2 px-3.5 py-1.5 text-base' : size === 'medium' ? 'gap-1.5 px-2.5 py-1 text-sm' : 'gap-1.5 px-2.5 py-0.5 text-xs'} ${presentation.className}`}
    >
      <Icon className={`${size === 'large' ? 'size-4' : size === 'medium' ? 'size-3.5' : 'size-3'} shrink-0`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
