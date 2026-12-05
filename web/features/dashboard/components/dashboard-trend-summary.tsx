'use client';

import * as React from 'react';
import Link from 'next/link';
import { BarChart3, ArrowRight, RefreshCw } from 'lucide-react';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip, type ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useAuthenticatedRequest } from '@/features/auth';
import { formatVndCurrency } from '@/shared/lib/currency';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Button } from '@/shared/components/ui/button';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

interface TrendSummaryProps {
  farmId: string;
  canManageWarehouse?: boolean;
}

type TimeseriesResponse = {
  data: {
    granularity: 'day' | 'week' | 'month';
    periods: Array<{
      period: string;
      inboundValue: string;
      outboundValue: string;
      inboundDocuments: number;
      outboundDocuments: number;
    }>;
  };
};

function formatPeriodLabel(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function DashboardTrendSummary({ farmId, canManageWarehouse = true }: TrendSummaryProps) {
  const request = useAuthenticatedRequest();
  const [data, setData] = React.useState<TimeseriesResponse['data'] | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!canManageWarehouse) {
      return;
    }

    let cancelled = false;

    const now = new Date();
    const dateTo = now.toISOString().slice(0, 10);
    const past = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
    const dateFrom = past.toISOString().slice(0, 10);

    request<TimeseriesResponse>('/dashboard/timeseries', {
      params: { farmId, dateFrom, dateTo },
    })
      .then((res) => {
        if (!cancelled) {
          setData(res.data);
          setError(false);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [request, farmId, canManageWarehouse, attempt]);

  if (!canManageWarehouse) return null;

  const periods = data?.periods ?? [];
  const labels = periods.map((p) => formatPeriodLabel(p.period));
  const inboundData = periods.map((p) => Number(p.inboundValue) || 0);
  const outboundData = periods.map((p) => Number(p.outboundValue) || 0);
  const hasTrendValues = inboundData.some((value) => value > 0) || outboundData.some((value) => value > 0);

  const series = [
    { label: 'Nhập kho', data: inboundData, color: '#d97706' },
    { label: 'Xuất kho', data: outboundData, color: '#78350f' },
  ];

  const chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'bottom', labels: { color: '#806b59', usePointStyle: true, boxWidth: 10, padding: 18 } },
      tooltip: {
        callbacks: {
          label: (item) => `${item.dataset.label}: ${formatVndCurrency(Number(item.raw)) ?? '0 ₫'}`,
        },
      },
    },
    scales: {
      x: { ticks: { color: '#806b59', maxRotation: 0, autoSkip: true }, grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: {
          color: '#806b59',
          precision: 0,
          callback: (value) => {
            const amount = Number(value);
            if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)} tr`;
            if (amount >= 1_000) return `${(amount / 1_000).toFixed(0)} k`;
            return `${amount}`;
          },
        },
        grid: { color: 'rgba(143, 103, 67, 0.12)' },
      },
    },
  };

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#ead8c4] bg-[#fffefd] p-5 shadow-[0_2px_10px_rgba(93,55,27,0.06)] sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efe1d1] pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-[#512b17] sm:text-lg">
              <BarChart3 className="size-5 text-[#d97706]" />
              <span>Biến động nhập - xuất</span>
            </h3>
            <p className="mt-1 text-sm text-[#806b59]">
              Giá trị nhập và xuất theo ngày · 14 ngày gần nhất · VND
            </p>
          </div>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#a6530c] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97706]"
          >
            <span>Báo cáo chi tiết</span>
            <ArrowRight className="size-3" />
          </Link>
        </div>

        <div className="mt-4 w-full">
          {isLoading ? (
            <div className="flex h-64 items-end gap-2 px-4 pb-2 sm:h-72">
              {Array.from({ length: 10 }, (_, i) => (
                <Skeleton key={i} className="flex-1 rounded-t-md" style={{ height: `${20 + (i % 5) * 15}%` }} />
              ))}
            </div>
          ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center sm:h-72">
              <p role="alert" className="text-sm text-destructive">Không tải được dữ liệu biến động nhập xuất.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => { setIsLoading(true); setError(false); setAttempt((value) => value + 1); }}><RefreshCw className="size-4" />Thử lại</Button>
            </div>
          ) : periods.length === 0 || !hasTrendValues ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-sm text-[#806b59] sm:h-72">
              <span className="font-semibold text-[#5b3d27]">Chưa có biến động nhập hoặc xuất kho</span>
              <span>trong 14 ngày gần nhất.</span>
            </div>
          ) : (
            <div className="h-64 w-full sm:h-72" role="img" aria-label="Biểu đồ giá trị nhập và xuất kho trong 14 ngày gần nhất">
              <Line
                options={chartOptions}
                data={{
                  labels,
                  datasets: series.map(({ label, data: values, color }) => ({
                    label,
                    data: values,
                    borderColor: color,
                    backgroundColor: `${color}20`,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 2.5,
                    pointHoverRadius: 5,
                    borderWidth: 2.5,
                  })),
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

