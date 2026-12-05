"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChartColumnIncreasing, CircleDollarSign, FileText, Info, Package, ShoppingCart, Trophy, Users } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import type { StoreOrderStats } from "@/features/commerce/orders/types/order";
import { formatOrderMoney, orderErrorMessage } from "@/features/commerce/orders/order.logic";
import { getStoreProducts } from "@/features/store-admin/api/store-admin.api";
import { DateInput } from "@/shared/components/ui/date-input";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { getStoreOrderStats } from "../store-orders.api";

type Preset = "today" | "7d" | "30d" | "thisMonth" | "lastMonth";
type Range = { from: string; to: string };

function hcmToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

function shiftDay(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function presetRange(preset: Preset): Range {
  const today = hcmToday();
  if (preset === "today") return { from: today, to: today };
  if (preset === "7d") return { from: shiftDay(today, -6), to: today };
  if (preset === "30d") return { from: shiftDay(today, -29), to: today };
  if (preset === "thisMonth") return { from: `${today.slice(0, 7)}-01`, to: today };
  const firstThisMonth = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  firstThisMonth.setUTCDate(0);
  const to = firstThisMonth.toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}

function previousRange(range: Range): Range {
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86400000) + 1;
  const to = shiftDay(range.from, -1);
  return { from: shiftDay(to, 1 - days), to };
}

function shortDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function comparison(current: number, previous?: number) {
  if (previous === undefined || previous === 0) return null;
  const change = ((current - previous) / previous) * 100;
  return { up: change >= 0, label: `${change >= 0 ? "+" : ""}${change.toFixed(1).replace(".", ",")}%` };
}

function reportErrorMessage(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  if (status === 401 || status === 403) return orderErrorMessage(error);
  if (status === 400) return "Khoảng thời gian báo cáo không hợp lệ. Hãy kiểm tra lại ngày bắt đầu và ngày kết thúc.";
  return "Không tải được dữ liệu báo cáo lúc này. Vui lòng thử lại.";
}

export function StoreOrderReports({ farmId }: { farmId: string }) {
  const request = useAuthenticatedRequest();
  const [preset, setPreset] = useState<Preset | "custom">("30d");
  const [range, setRange] = useState<Range>(() => presetRange("30d"));
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; stats?: StoreOrderStats; previous?: StoreOrderStats; error?: string } | null>(null);
  const [productImages, setProductImages] = useState<Record<string, string | null>>({});
  const { from, to } = range;
  const rangeKey = `${from}|${to}|${reload}`;
  const valid = Boolean(from && to && from <= to);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const controller = new AbortController();
    const prev = previousRange({ from, to });
    const loadStats = async (start: string, end: string) => {
      try {
        return await getStoreOrderStats(request, farmId, start, end, controller.signal);
      } catch (error) {
        const status = (error as { status?: number } | null)?.status;
        if (controller.signal.aborted || (status !== 0 && (!status || status < 500))) throw error;
        return getStoreOrderStats(request, farmId, start, end, controller.signal);
      }
    };
    void (async () => {
      try {
        const current = await loadStats(from, to);
        if (cancelled) return;
        setResult({ key: rangeKey, stats: current.data });
        try {
          const previous = await loadStats(prev.from, prev.to);
          if (!cancelled) setResult({ key: rangeKey, stats: current.data, previous: previous.data });
        } catch {
          // Current-period data remains usable when the comparison period fails.
        }
      } catch (error) {
        if (!cancelled) setResult({ key: rangeKey, error: reportErrorMessage(error) });
      }
    })();
    return () => { cancelled = true; controller.abort(); };
  }, [request, farmId, from, to, rangeKey, valid]);

  const current = result?.key === rangeKey ? result : null;
  const topIds = current?.stats?.topProducts.slice(0, 5).map((item) => item.productId).join("|") ?? "";
  useEffect(() => {
    if (!topIds) return;
    let cancelled = false;
    const wanted = new Set(topIds.split("|"));
    void (async () => {
      const images: Record<string, string | null> = {};
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages && wanted.size) {
        const response = await getStoreProducts(request, farmId, { page });
        totalPages = response.page.totalPages;
        for (const product of response.data) if (wanted.delete(product.id)) images[product.id] = product.imageUrl;
        page += 1;
      }
      if (!cancelled) setProductImages(images);
    })().catch(() => { if (!cancelled) setProductImages({}); });
    return () => { cancelled = true; };
  }, [request, farmId, topIds]);

  const stats = current?.stats;
  const daily = useMemo(() => {
    if (!stats || !valid) return [];
    const byDate = new Map(stats.daily.map((item) => [item.date, item]));
    const rows: StoreOrderStats["daily"] = [];
    for (let date = range.from; date <= range.to; date = shiftDay(date, 1)) {
      const day = byDate.get(date);
      rows.push({ date, revenue: day?.revenue ?? "0", completedOrders: day?.completedOrders ?? 0 });
    }
    return rows;
  }, [stats, valid, range.from, range.to]);
  const peak = useMemo(() => daily.reduce<(typeof daily)[number] | null>((best, item) => Number(item.revenue) > Number(best?.revenue ?? 0) ? item : best, null), [daily]);
  const totalOrders = stats ? Object.values(stats.counts).reduce((sum, count) => sum + count, 0) : 0;
  const previousOrders = current?.previous ? Object.values(current.previous.counts).reduce((sum, count) => sum + count, 0) : undefined;

  return <div className="space-y-4 text-[#54240f]">
    <section aria-label="Khoảng thời gian báo cáo" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ecd8c8] bg-white p-3.5 shadow-sm">
      <span className="mr-1 whitespace-nowrap text-sm font-semibold">Khoảng thời gian</span>
      <div className="flex flex-wrap gap-2">{([
        ["today", "Hôm nay"], ["7d", "7 ngày qua"], ["30d", "30 ngày qua"], ["thisMonth", "Tháng này"], ["lastMonth", "Tháng trước"],
      ] as [Preset, string][]).map(([value, label]) => <button key={value} type="button" onClick={() => { setPreset(value); setRange(presetRange(value)); }} className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${preset === value ? "border-orange-600 bg-orange-600 font-semibold text-white" : "border-[#ecd8c8] bg-white hover:bg-orange-50"}`}>{label}</button>)}</div>
      <div className="flex max-w-full items-center gap-2 overflow-x-auto lg:ml-auto"><div className="w-40 shrink-0"><DateInput aria-label="Từ ngày" value={range.from} onValueChange={(from) => { setPreset("custom"); setRange({ ...range, from }); }} /></div><span aria-hidden="true">–</span><div className="w-40 shrink-0"><DateInput aria-label="Đến ngày" value={range.to} onValueChange={(to) => { setPreset("custom"); setRange({ ...range, to }); }} /></div></div>
      {!valid && <p role="alert" className="w-full text-sm text-red-700">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
    </section>

    <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950"><Info className="mt-0.5 size-5 shrink-0 text-blue-600" /><p>Số đơn hàng được tính theo ngày đặt đơn, trong khi doanh thu thực tế, đơn hàng hoàn tất và xếp hạng được tính theo ngày hoàn tất đơn hàng. Thời gian thống kê theo múi giờ Việt Nam (UTC+7).</p></div>
    {!current && valid && <BeeLoader label="Đang tổng hợp báo cáo bán hàng…" />}
    {current?.error && <ErrorAlert message={current.error} onRetry={() => setReload((value) => value + 1)} />}
    {stats && <>
      <section aria-label="Chỉ số bán hàng" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<CircleDollarSign />} color="green" title="Doanh thu hoàn tất" value={formatOrderMoney(stats.revenue)} compare={comparison(Number(stats.revenue), current?.previous ? Number(current.previous.revenue) : undefined)} />
        <Metric icon={<Package />} color="blue" title="Đơn hàng hoàn tất" value={`${stats.completedOrders}`} compare={comparison(stats.completedOrders, current?.previous?.completedOrders)} />
        <Metric icon={<ShoppingCart />} color="orange" title="AOV đơn hoàn tất" value={formatOrderMoney(stats.averageOrderValue)} compare={comparison(Number(stats.averageOrderValue), current?.previous ? Number(current.previous.averageOrderValue) : undefined)} />
        <Metric icon={<FileText />} color="stone" title="Tổng số đơn" value={`${totalOrders}`} compare={comparison(totalOrders, previousOrders)} />
      </section>

      <section aria-label="Doanh thu hoàn tất theo ngày" className="rounded-xl border border-[#ecd8c8] bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-xl font-bold"><ChartColumnIncreasing className="size-6 text-[#763b23]" />Doanh thu hoàn tất theo ngày</h2>{peak && Number(peak.revenue) > 0 && <span className="rounded-full bg-[#fff0d6] px-3 py-1 text-sm"><Trophy className="mr-1 inline size-4 text-orange-600" />Doanh thu cao nhất: <b>{formatOrderMoney(peak.revenue)}</b> vào ngày {shortDate(peak.date)}</span>}</div>
        <RevenueChart daily={daily} peakDate={peak?.date} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Sản phẩm bán chạy" className="rounded-xl border border-[#ecd8c8] bg-white p-4 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-bold"><Package className="size-6 text-orange-700" />Sản phẩm bán chạy</h2><p className="mb-3 ml-8 text-sm text-stone-600">Theo doanh thu hoàn tất (đã hoàn thành giao hàng)</p><div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead className="bg-orange-50 text-left"><tr><th className="px-3 py-2">Sản phẩm</th><th className="px-3 py-2 text-center">Đã bán</th><th className="px-3 py-2 text-right">Doanh thu</th></tr></thead><tbody>{stats.topProducts.slice(0, 5).map((item) => <tr key={item.productId} className="border-b border-orange-100 last:border-0"><td className="px-3 py-2"><div className="flex items-center gap-3">{productImages[item.productId] ? <img src={productImages[item.productId]!} alt="" className="size-11 rounded-lg object-cover" /> : <span className="flex size-11 items-center justify-center rounded-lg bg-orange-50 text-orange-700"><Package className="size-5" /></span>}<span className="font-semibold">{item.name}</span></div></td><td className="px-3 py-2 text-center">{item.quantity}</td><td className="px-3 py-2 text-right font-bold whitespace-nowrap">{formatOrderMoney(item.revenue)}</td></tr>)}{!stats.topProducts.length && <tr><td colSpan={3} className="py-7 text-center text-stone-500">Chưa có sản phẩm bán trong khoảng thời gian này.</td></tr>}</tbody></table></div></section>
        <section aria-label="Khách hàng mua nhiều" className="rounded-xl border border-[#ecd8c8] bg-white p-4 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-bold"><Users className="size-6 text-orange-700" />Khách hàng mua nhiều</h2><p className="mb-3 ml-8 text-sm text-stone-600">Theo số đơn hoàn tất và doanh thu</p><div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead className="bg-orange-50 text-left"><tr><th className="px-3 py-2">Khách hàng</th><th className="px-3 py-2 text-center">Đơn hoàn tất</th><th className="px-3 py-2 text-right">Doanh thu</th></tr></thead><tbody>{stats.topCustomers.slice(0, 5).map((item) => <tr key={item.userId} className="border-b border-orange-100 last:border-0"><td className="px-3 py-2"><Link href={`/store-orders/customers/${encodeURIComponent(item.userId)}`} className="flex items-center gap-3 font-semibold hover:text-orange-700"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-800">{(item.name || item.email).slice(0, 2).toUpperCase()}</span><span className="truncate">{item.name || item.email}</span></Link></td><td className="px-3 py-2 text-center">{item.orderCount}</td><td className="px-3 py-2 text-right font-bold whitespace-nowrap">{formatOrderMoney(item.revenue)}</td></tr>)}{!stats.topCustomers.length && <tr><td colSpan={3} className="py-7 text-center text-stone-500">Chưa có khách hàng trong khoảng thời gian này.</td></tr>}</tbody></table></div></section>
      </div>
    </>}
  </div>;
}

function Metric({ icon, color, title, value, compare }: { icon: ReactNode; color: "green" | "blue" | "orange" | "stone"; title: string; value: string; compare: ReturnType<typeof comparison> }) {
  const colors = { green: "bg-green-50 text-green-700", blue: "bg-blue-50 text-blue-600", orange: "bg-orange-50 text-orange-600", stone: "bg-stone-100 text-stone-700" };
  return <div className="flex min-w-0 gap-3 rounded-xl border border-[#ecd8c8] bg-white p-4 shadow-sm"><span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${colors[color]}`}>{icon}</span><div className="min-w-0"><p className="text-sm font-medium">{title}</p><strong className="block truncate text-2xl font-bold">{value}</strong>{compare && <p className={`mt-1 text-xs ${compare.up ? "text-green-700" : "text-red-700"}`}>{compare.up ? "↑" : "↓"} {compare.label} <span className="text-stone-600">so với kỳ trước</span></p>}</div></div>;
}

function dailyAov(day: StoreOrderStats["daily"][number]) {
  return day.completedOrders > 0
    ? formatOrderMoney(String(Math.round(Number(day.revenue) / day.completedOrders)))
    : "—";
}

function RevenueChart({ daily, peakDate }: { daily: StoreOrderStats["daily"]; peakDate?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(1160);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const maxRevenue = Math.max(0, ...daily.map((item) => Number(item.revenue)));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    observer.observe(container);
    return () => observer.disconnect();
  }, [maxRevenue]);

  if (!maxRevenue) return <div className="flex h-56 items-center justify-center text-sm text-stone-500">Chưa có doanh thu hoàn tất trong khoảng thời gian này.</div>;

  const width = Math.max(760, containerWidth);
  const height = 230;
  const left = 86;
  const right = 18;
  const top = 39;
  const baseline = 197;
  const targetStep = maxRevenue / 8;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const candidates = [1, 2, 2.5, 5, 10, 20].map((value) => value * magnitude);
  let step = candidates.reduce((best, value) => Math.abs(value - targetStep) < Math.abs(best - targetStep) ? value : best);
  if (Math.ceil(maxRevenue / step) > 9) step = candidates.find((value) => value > step) ?? step;
  const tickCount = Math.floor(maxRevenue / step) + 1;
  const axisMax = tickCount * step;
  const x = (index: number) => daily.length === 1 ? (left + width - right) / 2 : left + index * (width - left - right) / (daily.length - 1);
  const y = (value: number) => baseline - (value / axisMax) * (baseline - top);
  const barWidth = Math.min(27, (width - left - right) / daily.length * .62);
  const labelEvery = Math.max(1, Math.ceil(daily.length * 35 / (width - left - right)));
  const peakIndex = daily.findIndex((item) => item.date === peakDate);
  const activeIndex = daily.findIndex((item) => item.date === activeDate);
  const tooltipIndex = activeIndex >= 0 ? activeIndex : peakIndex;
  const tooltipDay = tooltipIndex >= 0 ? daily[tooltipIndex] : null;
  const expandedTooltip = activeIndex >= 0;
  const tooltipWidth = expandedTooltip ? 230 : tooltipDay ? Math.max(100, formatOrderMoney(tooltipDay.revenue).length * 8 + 20) : 100;
  const tooltipX = !tooltipDay ? 0 : expandedTooltip
    ? x(tooltipIndex) + barWidth / 2 + 12 + tooltipWidth <= width - right
      ? x(tooltipIndex) + barWidth / 2 + 12
      : Math.max(left, x(tooltipIndex) - barWidth / 2 - 12 - tooltipWidth)
    : Math.max(left, Math.min(width - right - tooltipWidth, x(tooltipIndex) - tooltipWidth / 2));
  const tooltipY = !tooltipDay ? 0 : expandedTooltip
    ? Math.max(4, Math.min(baseline - 98, y(Number(tooltipDay.revenue)) - 49))
    : Math.max(3, y(Number(tooltipDay.revenue)) - 41);
  const revenueLine = daily.flatMap((item, index) =>
    Number(item.revenue) > 0 ? [`${x(index)},${y(Number(item.revenue))}`] : [],
  );

  return <div>
    <p className="mb-1 text-xs font-medium text-[#664638]">Doanh thu (đ)</p>
    <div ref={containerRef} className="overflow-x-auto">
      <svg role="img" aria-label="Biểu đồ doanh thu hoàn tất theo ngày" viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block" preserveAspectRatio="xMinYMin meet">
        <defs><linearGradient id="store-revenue-column" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffad58" stopOpacity=".58" /><stop offset="1" stopColor="#ffe2c4" stopOpacity=".78" /></linearGradient></defs>
        {Array.from({ length: tickCount + 1 }, (_, index) => { const value = index * step; return <g key={index}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="#e9e4df" strokeWidth="1" /><text x={left - 10} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#60453a">{Math.round(value).toLocaleString("vi-VN")}</text></g>; })}
        {daily.map((item, index) => { const value = Number(item.revenue); return value > 0 && <rect key={item.date} x={x(index) - barWidth / 2} y={y(value)} width={barWidth} height={baseline - y(value)} rx="2" fill="url(#store-revenue-column)" stroke={activeDate === item.date ? "#ed6900" : "none"} strokeWidth="1.5" className="cursor-help focus:outline-none" tabIndex={0} aria-label={`${shortDate(item.date)}: doanh thu ${formatOrderMoney(item.revenue)}, ${item.completedOrders} đơn hoàn tất, AOV ${dailyAov(item)}`} onPointerEnter={() => setActiveDate(item.date)} onPointerLeave={() => setActiveDate(null)} onFocus={() => setActiveDate(item.date)} onBlur={() => setActiveDate(null)} />; })}
        {revenueLine.length > 1 && <polyline points={revenueLine.join(" ")} fill="none" stroke="#f97316" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />}
        {daily.map((item, index) => <g key={item.date}>{Number(item.revenue) > 0 && <circle cx={x(index)} cy={y(Number(item.revenue))} r={item.date === peakDate ? 4.5 : 3.5} fill="white" stroke="#f97316" strokeWidth="2" pointerEvents="none" />}{(index % labelEvery === 0 || index === daily.length - 1) && <text x={x(index)} y={height - 10} textAnchor="middle" fontSize="10" fill="#60453a">{shortDate(item.date).slice(0, 5)}</text>}</g>)}
        {tooltipDay && (expandedTooltip ? <g pointerEvents="none">
          <rect x={tooltipX} y={tooltipY} width={tooltipWidth} height="98" rx="9" fill="#fffdf9" stroke="#e9c8ad" />
          <text x={tooltipX + 11} y={tooltipY + 19} fontSize="12" fontWeight="700" fill="#54240f">{shortDate(tooltipDay.date)}</text>
          <line x1={tooltipX + 10} x2={tooltipX + tooltipWidth - 10} y1={tooltipY + 27} y2={tooltipY + 27} stroke="#f0dfd0" />
          <text x={tooltipX + 11} y={tooltipY + 45} fontSize="11" fill="#664638">Doanh thu hoàn tất</text>
          <text x={tooltipX + tooltipWidth - 11} y={tooltipY + 45} textAnchor="end" fontSize="11" fontWeight="700" fill="#a84a00">{formatOrderMoney(tooltipDay.revenue)}</text>
          <text x={tooltipX + 11} y={tooltipY + 65} fontSize="11" fill="#664638">Đơn hoàn tất</text>
          <text x={tooltipX + tooltipWidth - 11} y={tooltipY + 65} textAnchor="end" fontSize="11" fontWeight="700" fill="#54240f">{tooltipDay.completedOrders}</text>
          <text x={tooltipX + 11} y={tooltipY + 85} fontSize="11" fill="#664638">AOV ngày</text>
          <text x={tooltipX + tooltipWidth - 11} y={tooltipY + 85} textAnchor="end" fontSize="11" fontWeight="700" fill="#54240f">{dailyAov(tooltipDay)}</text>
        </g> : <g pointerEvents="none"><rect x={tooltipX} y={tooltipY} width={tooltipWidth} height="26" rx="5" fill="#ed6900" /><path d={`M ${x(tooltipIndex) - 5} ${tooltipY + 26} L ${x(tooltipIndex) + 5} ${tooltipY + 26} L ${x(tooltipIndex)} ${tooltipY + 33} Z`} fill="#ed6900" /><text x={tooltipX + tooltipWidth / 2} y={tooltipY + 18} textAnchor="middle" fontSize="12" fontWeight="700" fill="white">{formatOrderMoney(tooltipDay.revenue)}</text></g>)}
      </svg>
    </div>
  </div>;
}
