"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Archive, ArrowDownToLine, ArrowUpFromLine, BadgeDollarSign, Boxes, Wrench } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { getWarehouses, type Warehouse } from "@/features/warehouses";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { DateRangeFilter } from "@/shared/components/ui/date-range-filter";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { cn } from "@/shared/lib/utils";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Select } from "@/shared/components/ui/select";
import { getStockReport, getStockTimeseries } from "../api/reports.api";
import {
  GRANULARITY_LABELS,
  REPORT_MONTHS,
  REPORT_PRESETS,
  costSeries,
  formatCompactVnd,
  formatDay,
  formatVnd,
  maintenanceScopeNote,
  monthRange,
  periodLabel,
  presetRange,
  rangeError,
  reportErrorMessage,
  reportTotals,
  reportYears,
  stockSeries,
  vietnamToday,
  type ReportPreset,
  type StockMode,
} from "../reports.logic";
import { parseReportLink, reportLinkQuery, type ReportLink } from "../report-question.logic";
import type { StockTimeseries } from "../types/reports";
import { stockReportView } from "../stock-report.logic";
import type { StockReport } from "../types/reports";
import { ReportBarChart } from "./report-bar-chart";
import { ReportQuestion } from "./report-question";
import { StockReportTab } from "./stock-report-tab";

const TABS = [
  { key: "charts", label: "Biểu đồ" },
  { key: "stock", label: "Nhập – xuất – tồn" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const COLORS = {
  inbound: "#d97706",
  outbound: "#0284c7",
  purchase: "#d97706",
  labor: "#0891b2",
  material: "#7c3aed",
  other: "#64748b",
};

export function ReportsScreen() {
  const { membership, canManageWarehouse, canManageFarm, canManageStore, isStoreFarm } = useFarmMembership();
  if (!membership || !canManageWarehouse)
    return <ErrorAlert message="Chỉ quản trị viên, chủ trại hoặc quản lý kho mới xem được thống kê." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Thống kê" description={`Nhập – xuất – tồn kho và chi phí theo thời gian · ${membership.farm.name}`} />
      <ReportsWorkspace
        key={membership.farm.id}
        farmId={membership.farm.id}
        farmName={membership.farm.name}
        allLabel={canManageFarm ? "Tất cả kho" : "Tất cả kho được phân"}
        canManageWarehouse={canManageWarehouse}
        canManageStore={canManageStore}
        isStoreFarm={isStoreFarm}
      />
    </div>
  );
}

type Range = { dateFrom: string; dateTo: string };
type ReportsProps = {
  farmId: string;
  farmName: string;
  allLabel: string;
  canManageWarehouse: boolean;
  canManageStore: boolean;
  isStoreFarm: boolean;
};

/** The question box and the report share one warehouse list; a report link (?tab=stock&…) remounts the report on it. */
function ReportsWorkspace(props: ReportsProps) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const link = useMemo(() => parseReportLink(new URLSearchParams(search), props.farmId), [search, props.farmId]);
  const [warehouses, setWarehouses] = useState<Warehouse[] | null>(null);
  const [warehouseLoadState, setWarehouseLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [warehouseAttempt, setWarehouseAttempt] = useState(0);
  // Each "Mở báo cáo gốc" click resets the report to the link, even when the URL is already that link.
  const [opened, setOpened] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void getWarehouses(request, { farmId: props.farmId, page: 1, pageSize: 100 })
      .then(({ data }) => {
        if (cancelled) return;
        setWarehouses(data);
        setWarehouseLoadState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setWarehouses([]);
        setWarehouseLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [request, props.farmId, warehouseAttempt]);

  function openReport(next: ReportLink) {
    router.push(`${pathname}${reportLinkQuery(next)}`, { scroll: false });
    setOpened((value) => value + 1);
    document.getElementById("report-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <ReportQuestion
        farmId={props.farmId}
        warehouses={warehouses}
        canManageWarehouse={props.canManageWarehouse}
        canManageStore={props.canManageStore}
        isStoreFarm={props.isStoreFarm}
        onOpenReport={openReport}
      />
      <StockReports
        key={link ? `${search}#${opened}` : ""}
        {...props}
        warehouses={warehouses ?? []}
        warehouseLoadState={warehouseLoadState}
        onRetryWarehouses={() => {
          setWarehouseLoadState("loading");
          setWarehouseAttempt((value) => value + 1);
        }}
        link={link}
      />
    </>
  );
}

/** `allLabel`: warehouse managers only see the warehouses they are assigned to. */
function StockReports({
  farmId,
  farmName,
  allLabel,
  warehouses,
  warehouseLoadState,
  onRetryWarehouses,
  link,
}: ReportsProps & {
  warehouses: Warehouse[];
  warehouseLoadState: "loading" | "ready" | "error";
  onRetryWarehouses: () => void;
  link: ReportLink | null;
}) {
  const request = useAuthenticatedRequest();
  const today = vietnamToday();
  const years = useMemo(() => reportYears(today), [today]);
  const [preset, setPreset] = useState<ReportPreset | null>(link ? null : "3m");
  const [selectedYear, setSelectedYear] = useState(() => years[0]);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [custom, setCustom] = useState<Range | null>(link && { dateFrom: link.dateFrom, dateTo: link.dateTo });
  const [customError, setCustomError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState(link?.warehouseId ?? "");
  const [mode, setMode] = useState<StockMode>("value");
  const [tab, setTab] = useState<Tab>(link?.tab ?? "charts");
  const [attempt, setAttempt] = useState(0);
  const [stockAttempt, setStockAttempt] = useState(0);
  const range = useMemo(
    () =>
      custom ??
      (selectedMonth !== null
        ? monthRange(selectedYear, selectedMonth)
        : presetRange(preset ?? "3m", today)),
    [custom, selectedYear, selectedMonth, preset, today],
  );
  const query = useMemo(() => ({ ...range, warehouseId }), [range, warehouseId]);
  const [result, setResult] = useState<{ query: typeof query; data?: StockTimeseries; error?: string } | null>(null);
  const [stockResult, setStockResult] = useState<{ query: typeof query; data?: StockReport; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getStockTimeseries(request, { farmId, ...query })
      .then(({ data }) => !cancelled && setResult({ query, data }))
      .catch((error: unknown) => !cancelled && setResult({ query, error: reportErrorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [request, farmId, query, attempt]);

  useEffect(() => {
    let cancelled = false;
    void getStockReport(request, { farmId, ...query })
      .then(({ data }) => !cancelled && setStockResult({ query, data }))
      .catch((error: unknown) => !cancelled && setStockResult({ query, error: reportErrorMessage(error) }));
    return () => {
      cancelled = true;
    };
  }, [request, farmId, query, stockAttempt]);

  const current = result?.query === query ? result : null;
  const currentStock = stockResult?.query === query ? stockResult : null;
  const data = current?.data;
  const labels = data?.periods.map((p) => periodLabel(p.period, data.granularity)) ?? [];
  const totals = data ? reportTotals(data.periods) : null;
  const stockTotals = currentStock?.data
    ? stockReportView(currentStock.data.rows, { search: "", itemType: "" }).total
    : null;
  const stock = data ? stockSeries(data.periods, mode) : null;
  const cost = data ? costSeries(data.periods) : null;
  const formatStock = mode === "value" ? formatVnd : (value: number) => `${value} phiếu`;

  return (
    <div className="space-y-6">
      <section aria-label="Bộ lọc" className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <span className="text-sm font-semibold text-foreground">Khoảng thời gian</span>
            <div role="group" aria-label="Khoảng thời gian nhanh" className="inline-flex w-fit flex-wrap gap-1 rounded-xl bg-muted p-1">
              {REPORT_PRESETS.map(({ key, label }) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={!custom && selectedMonth === null && preset === key ? "default" : "ghost"}
                  aria-pressed={!custom && selectedMonth === null && preset === key}
                  onClick={() => {
                    setPreset(key);
                    setSelectedMonth(null);
                    setCustom(null);
                    setCustomError(null);
                  }}
                  className="min-w-[5.25rem]"
                >
                  {label}
                </Button>
              ))}
            </div>
            <div role="group" aria-label="Lọc nhanh theo tháng" className="flex items-center gap-2">
              <div className="w-36">
                <Select
                  aria-label="Chọn tháng"
                  value={selectedMonth === null ? "" : String(selectedMonth)}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSelectedMonth(value ? Number(value) : null);
                    setCustom(null);
                    setCustomError(null);
                  }}
                  className={cn(selectedMonth !== null && !custom && "border-primary ring-1 ring-primary/30")}
                >
                  <option value="">Chọn tháng</option>
                  {REPORT_MONTHS.map((month) => (
                    <option key={month} value={month}>
                      Tháng {month}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-24">
                <Select
                  aria-label="Chọn năm"
                  value={String(selectedYear)}
                  onChange={(event) => {
                    setSelectedYear(Number(event.target.value));
                    if (selectedMonth !== null) {
                      setCustom(null);
                      setCustomError(null);
                    }
                  }}
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
          <label className="grid w-full gap-1.5 text-sm font-medium sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-3 xl:w-auto">
            <span>Kho</span>
            <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} disabled={warehouseLoadState !== "ready"} className="w-full sm:w-64">
              <option value="">{allLabel}</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {warehouseLoadState === "error" && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <span>Không tải được danh sách kho. Bộ lọc kho chưa sẵn sàng.</span>
            <Button type="button" size="sm" variant="outline" onClick={onRetryWarehouses}>Thử tải lại</Button>
          </div>
        )}
        {warehouseLoadState === "ready" && warehouses.length === 0 && <p role="status" className="text-sm text-muted-foreground">Không có kho nào khả dụng trong trang trại.</p>}
        <div className="flex flex-col gap-3 border-t border-border pt-4 lg:flex-row lg:items-end lg:justify-between">
          <DateRangeFilter
            onApply={({ dateFrom, dateTo }) => {
              if (!dateFrom && !dateTo) {
                setCustom(null);
                setCustomError(null);
                return;
              }
              const error = rangeError(dateFrom, dateTo);
              setCustomError(error);
              if (!error) {
                setCustom({ dateFrom, dateTo });
                setSelectedMonth(null);
              }
            }}
          />
          <div className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground lg:max-w-[34rem] lg:justify-end">
            <span className="whitespace-nowrap font-semibold tabular-nums text-foreground">
              {formatDay(range.dateFrom)} – {formatDay(range.dateTo)}
            </span>
            {data && (
              <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                {GRANULARITY_LABELS[data.granularity]}
              </span>
            )}
            <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
              Giờ Việt Nam
            </span>
          </div>
        </div>
        {customError && (
          <p role="alert" className="text-sm text-destructive">
            {customError}
          </p>
        )}
      </section>

      {!current && <BeeLoader label="Đang tải thống kê…" />}
      {current?.error && <ErrorAlert message={current.error} onRetry={() => setAttempt((value) => value + 1)} />}
      {currentStock?.error && tab === "charts" && <ErrorAlert message={currentStock.error} onRetry={() => setStockAttempt((value) => value + 1)} />}
      <section aria-label="Tổng giá trị nhập xuất tồn trong kỳ" aria-busy={!stockTotals} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<Archive />} label="Giá trị tồn đầu" value={stockTotals ? formatVnd(stockTotals.opening) : "Đang tải…"} note="Theo ngày bắt đầu kỳ" />
        <Metric icon={<ArrowDownToLine />} label="Giá trị nhập" value={stockTotals ? formatVnd(stockTotals.inbound) : "Đang tải…"} note="Nhập kho và điều chỉnh tăng" />
        <Metric icon={<ArrowUpFromLine />} label="Giá trị xuất" value={stockTotals ? formatVnd(stockTotals.outbound) : "Đang tải…"} note="Xuất kho và điều chỉnh giảm" />
        <Metric icon={<Boxes />} label="Giá trị tồn cuối" value={stockTotals ? formatVnd(stockTotals.closing) : "Đang tải…"} note="Theo ngày kết thúc kỳ" />
      </section>
      <p className="-mt-3 text-sm text-muted-foreground">
        Chuyển kho và cấp phát/thu hồi được tách riêng trong bảng chi tiết; tổng tiền chỉ cộng giá trị VND, không cộng chéo đơn vị.
      </p>
      {totals && (
        <section aria-label="Chi phí trong kỳ" className="grid gap-3 sm:grid-cols-2">
          <Metric icon={<BadgeDollarSign />} label="Chi phí mua hàng" value={formatVnd(totals.purchaseCost)} note={`${totals.inboundDocuments} phiếu nhập`} compact />
          <Metric
            icon={<Wrench />}
            label={data?.maintenanceScope === "ASSIGNED_WAREHOUSES" ? "Chi phí bảo trì · kho được phân công" : "Chi phí bảo trì · toàn trang trại"}
            value={formatVnd(totals.maintenanceCost)}
            note={`Tổng chi phí ${formatVnd(totals.totalCost)}${warehouseId ? " · không lọc theo kho" : ""}`}
            compact
          />
        </section>
      )}

      <div id="report-tabs" role="tablist" aria-label="Nội dung thống kê" className="inline-flex scroll-mt-4 flex-wrap gap-1 rounded-xl border border-border bg-muted p-1">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`report-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`report-panel-${key}`}
            onClick={() => setTab(key)}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              tab === key ? "bg-secondary text-secondary-foreground shadow-xs" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "stock" && (
        <div role="tabpanel" id="report-panel-stock" aria-labelledby="report-tab-stock">
          <StockReportTab
            farmName={farmName}
            warehouseName={warehouses.find((warehouse) => warehouse.id === warehouseId)?.name ?? allLabel}
            query={query}
            itemId={link?.itemId}
            data={currentStock?.data}
            loading={!currentStock}
            error={currentStock?.error}
            onRetry={() => setStockAttempt((value) => value + 1)}
          />
        </div>
      )}
      {tab === "charts" && data && totals && stock && cost && (
        <div role="tabpanel" id="report-panel-charts" aria-labelledby="report-tab-charts" className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Nhập – xuất kho</h2>
                <p className="mt-1 text-sm text-muted-foreground">Biến động theo {data.granularity === "day" ? "ngày" : data.granularity === "week" ? "tuần" : "tháng"}</p>
              </div>
              <div role="group" aria-label="Đơn vị" className="flex gap-1">
                <Button type="button" variant={mode === "value" ? "default" : "outline"} aria-pressed={mode === "value"} onClick={() => setMode("value")}>
                  Giá trị (VND)
                </Button>
                <Button type="button" variant={mode === "documents" ? "default" : "outline"} aria-pressed={mode === "documents"} onClick={() => setMode("documents")}>
                  Số phiếu
                </Button>
              </div>
            </div>
            <ReportBarChart
              labels={labels}
              series={[
                { label: "Nhập", data: stock.inbound, color: COLORS.inbound },
                { label: "Xuất", data: stock.outbound, color: COLORS.outbound },
              ]}
              formatValue={formatStock}
              formatTick={mode === "value" ? formatCompactVnd : String}
              ariaLabel={`Biểu đồ nhập xuất kho: nhập ${formatStock(mode === "value" ? totals.inboundValue : totals.inboundDocuments)}, xuất ${formatStock(mode === "value" ? totals.outboundValue : totals.outboundDocuments)}`}
            />
            <p className="rounded-xl bg-muted/70 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
              Nhập gồm phiếu nhập và điều chỉnh tăng; xuất gồm phiếu xuất và điều chỉnh giảm.{" "}
              {warehouseId ? "Đang xem một kho nên tính cả điều chuyển đến/đi." : "Toàn trang trại nên không tính điều chuyển giữa các kho."}{" "}
              Không tính cấp phát, hoàn trả thiết bị. Giá trị theo giá bình quân gia quyền di động của từng kho.
              {data.unpricedMovements > 0 && ` ${data.unpricedMovements} biến động có hàng chưa có giá: giá trị chỉ gồm phần đã định giá, chưa đầy đủ.`}
            </p>
          </section>

          <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
            <div>
              <h2 className="text-lg font-semibold">Chi phí theo thời gian</h2>
              <p className="mt-1 text-sm text-muted-foreground">Phân bổ chi phí mua hàng và bảo trì trong kỳ</p>
            </div>
            <ReportBarChart
              stacked
              labels={labels}
              series={[
                { label: "Mua hàng (phiếu nhập)", data: cost.purchase, color: COLORS.purchase },
                { label: "Bảo trì – nhân công", data: cost.labor, color: COLORS.labor },
                { label: "Bảo trì – vật tư", data: cost.material, color: COLORS.material },
                { label: "Bảo trì – khác", data: cost.other, color: COLORS.other },
              ]}
              formatValue={formatVnd}
              formatTick={formatCompactVnd}
              ariaLabel={`Biểu đồ chi phí: tổng ${formatVnd(totals.totalCost)}`}
            />
            <p className="rounded-xl bg-muted/70 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
              Mua hàng tính theo ngày duyệt phiếu nhập{warehouseId ? " của kho đã chọn" : ""}.{" "}
              {maintenanceScopeNote(data.maintenanceScope, Boolean(warehouseId))}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, note, icon, compact = false }: { label: string; value: string; note?: string; icon: React.ReactNode; compact?: boolean }) {
  return (
    <div className={cn("flex min-w-0 items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5", compact && "items-center")}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className={cn("mt-2 break-words text-xl font-bold tabular-nums tracking-tight text-foreground", compact && "text-2xl")}>{value}</p>
        {note && <p className="mt-2 text-sm leading-snug text-muted-foreground">{note}</p>}
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5" aria-hidden="true">
        {icon}
      </span>
    </div>
  );
}
