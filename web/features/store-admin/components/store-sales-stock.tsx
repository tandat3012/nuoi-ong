"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { formatInventoryQuantity } from "@/features/inventory/inventory.logic";
import { getInventoryTransactions } from "@/features/inventory/api/inventory.api";
import type { InventoryTransaction } from "@/features/inventory/types/inventory";
import { imageLoader } from "@/shared/lib/cloudinary-image";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/shared/lib/utils";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleX,
  History,
  Home,
  Package,
  Search,
  Warehouse,
} from "lucide-react";
import { PageHeader } from "@/shared/components/ui/page-header";
import { getStoreProducts, getStoreSalesStock } from "../api/store-admin.api";
import {
  salesStockState,
  storeAdminError,
  storeRegionLabels,
  summarizeSalesStock,
  type SalesStockState,
} from "../store-admin.logic";
import type { StoreSalesStock, StoreSalesStockRow } from "../types/store-admin";
import { receiptPresetHref } from "@/features/receipts/components/receipt-draft.logic";
import { useRouter } from "next/navigation";

const PAGE_SIZE = 8;

/** Staff-only view of the sales warehouse; customers only ever see labels. */
export function StoreSalesStockScreen() {
  const { selectedFarmId } = useAuthContext();
  const request = useAuthenticatedRequest();
  const [stock, setStock] = useState<{ farmId: string; data: StoreSalesStock }>();
  const [productImages, setProductImages] = useState<{
    farmId: string;
    sources: Record<string, string | null>;
    categories: Record<string, { id: string; name: string }>;
  }>();
  const [error, setError] = useState<{ farmId: string; message: string }>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"ALL" | SalesStockState>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedVariantId, setSelectedVariantId] = useState<string>();
  const [page, setPage] = useState(1);
  const [ledger, setLedger] = useState<{
    itemId: string;
    transactions: InventoryTransaction[];
    loading: boolean;
    error?: boolean;
  }>();
  const router = useRouter();

  useEffect(() => {
    if (!selectedFarmId) return;
    let cancelled = false;
    getStoreSalesStock(request, selectedFarmId)
      .then((response) => {
        if (cancelled) return;
        setError((old) => (old?.farmId === selectedFarmId ? undefined : old));
        setStock({ farmId: selectedFarmId, data: response.data });
      })
      .catch(
        (failure) =>
          !cancelled &&
          setError({ farmId: selectedFarmId, message: storeAdminError(failure) }),
      );
    return () => {
      cancelled = true;
    };
  }, [request, selectedFarmId]);

  const currentStock = stock?.farmId === selectedFarmId ? stock.data : undefined;
  const rows = currentStock?.rows ?? [];
  const productIdsKey = [...new Set(rows.map((row) => row.productId))].sort().join("|");
  const salesWarehouse = currentStock?.salesWarehouse;
  const summary = summarizeSalesStock(rows);
  const categories = productImages?.farmId === selectedFarmId ? productImages.categories : {};
  const categoryOptions = [...new Map(Object.values(categories).map((category) => [category.id, category])).values()]
    .sort((first, second) => first.name.localeCompare(second.name, "vi"));
  const keyword = query.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (filter === "ALL" || salesStockState(row) === filter) &&
      (categoryFilter === "ALL" || categories[row.productId]?.id === categoryFilter) &&
      [row.productName, row.variantName, row.itemCode, row.itemName].some((text) =>
        text.toLowerCase().includes(keyword),
      ),
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedRow =
    pageRows.find((row) => row.variantId === selectedVariantId) ?? pageRows[0];
  const productVariants = selectedRow
    ? rows.filter((row) => row.productId === selectedRow.productId)
    : [];

  useEffect(() => {
    if (!selectedFarmId || !productIdsKey) {
      setProductImages(undefined);
      return;
    }
    let cancelled = false;
    const wanted = new Set(productIdsKey.split("|"));
    const loadImages = async () => {
      const sources: Record<string, string | null> = {};
      const productCategories: Record<string, { id: string; name: string }> = {};
      let pageNumber = 1;
      let totalPages = 1;
      while (pageNumber <= totalPages && wanted.size > 0) {
        const result = await getStoreProducts(request, selectedFarmId, { page: pageNumber });
        totalPages = result.page.totalPages;
        for (const product of result.data) {
          if (wanted.delete(product.id)) {
            sources[product.id] = product.imageUrl;
            productCategories[product.id] = product.category;
          }
        }
        pageNumber += 1;
      }
      if (!cancelled) setProductImages({ farmId: selectedFarmId, sources, categories: productCategories });
    };
    void loadImages().catch(() => {
      if (!cancelled) setProductImages({ farmId: selectedFarmId, sources: {}, categories: {} });
    });
    return () => {
      cancelled = true;
    };
  }, [request, selectedFarmId, productIdsKey]);

  useEffect(() => {
    if (!selectedFarmId || !salesWarehouse || !selectedRow) {
      setLedger(undefined);
      return;
    }
    let cancelled = false;
    const itemId = selectedRow.itemId;
    setLedger({ itemId, transactions: [], loading: true });
    getInventoryTransactions(request, selectedFarmId, {
      warehouseId: salesWarehouse.id,
      itemId,
      page: 1,
      pageSize: 4,
    })
      .then((response) => {
        if (!cancelled)
          setLedger({ itemId, transactions: response.data, loading: false });
      })
      .catch(() => {
        if (!cancelled) setLedger({ itemId, transactions: [], loading: false, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [request, salesWarehouse?.id, selectedFarmId, selectedRow?.itemId]);

  if (error?.farmId === selectedFarmId)
    return <ErrorAlert message={error.message} />;
  if (!currentStock) return <BeeLoader label="Đang tải tồn bán hàng…" />;

  const filterOptions: { key: "ALL" | SalesStockState; label: string }[] = [
    { key: "ALL", label: "Tất cả trạng thái" },
    { key: "ON", label: "Đủ hàng" },
    { key: "OUT", label: "Hết hàng" },
    { key: "OFF", label: "Không bán" },
  ];

  const openReceipt = (row: StoreSalesStockRow) => {
    if (!salesWarehouse) return;
    router.push(
      receiptPresetHref({
        warehouse: {
          id: salesWarehouse.id,
          label: `${salesWarehouse.code} – ${salesWarehouse.name}`,
        },
        item: {
          id: row.itemId,
          label: `${row.itemCode} — ${row.itemName} (${row.unitSymbol})`,
          trackingMode: row.trackingMode,
        },
      }),
    );
  };

  const openTransfer = (row: StoreSalesStockRow) => {
    if (!salesWarehouse) return;
    if (row.trackingMode === "ASSET") {
      const params = new URLSearchParams({
        itemId: row.itemId,
        itemCode: row.itemCode,
        itemName: row.itemName,
        startTransfer: "1",
        transferWarehouseId: salesWarehouse.id,
        transferWarehouseLabel: `${salesWarehouse.code} — ${salesWarehouse.name}`,
      });
      router.push(`/assets?${params.toString()}`);
      return;
    }
    const params = new URLSearchParams({
      fromStoreStock: "1",
      toWarehouseId: salesWarehouse.id,
      itemId: row.itemId,
      itemCode: row.itemCode,
      itemName: row.itemName,
      trackingMode: row.trackingMode,
      quantity: "",
    });
    router.push(`/transfers?${params.toString()}`);
  };

  return (
    <div className="space-y-5 text-[#45291b]">
      <nav aria-label="Đường dẫn" className="flex items-center gap-2 text-sm text-[#78685d]">
        <Home className="size-4" aria-hidden="true" />
        <span>Cửa hàng</span>
        <ChevronRight className="size-4" aria-hidden="true" />
        <span className="font-semibold text-[#542810]">Tồn bán hàng</span>
      </nav>
      <PageHeader
        title="Tồn bán hàng"
        description="Theo dõi số lượng tồn kho của sản phẩm tại các kho bán hàng, nắm bắt tình trạng đủ hàng, sắp hết và hết hàng."
        className="text-[#542810]"
      />

      {!salesWarehouse ? (
        <ErrorAlert message="Chưa cấu hình kho bán hàng. Vào Sản phẩm cửa hàng để chọn kho bán." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#f0dfcf] bg-white px-4 py-3 text-sm">
            <Warehouse className="size-4 text-[#ba5a00]" aria-hidden="true" />
            <span className="font-semibold text-[#542810]">Kho bán hàng</span>
            <span className="text-[#765d4f]">{salesWarehouse.code} — {salesWarehouse.name}</span>
            <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-[#e9f8e6] px-3 py-1 text-xs font-semibold text-[#18752c]">
              <span className="size-2 rounded-full bg-[#188238]" aria-hidden="true" />
              {currentStock.salesEnabled
                ? `Đang bán · ${currentStock.regions.map((region) => storeRegionLabels[region]).join(", ")}`
                : "Đang tắt bán online"}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard icon={Package} label="Tổng số SKU" value={summary.total} tone="orange" />
            <SummaryCard icon={AlertTriangle} label="Còn hàng" value={summary.ON} tone="green" />
            <SummaryCard icon={CircleX} label="Hết hàng" value={summary.OUT} tone="red" />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[#f0dfcf] bg-white p-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 sm:max-w-4xl">
              <span className="mb-1.5 block text-xs font-semibold text-[#6e4530]">Tìm sản phẩm</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#806b5e]" aria-hidden="true" />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                  placeholder="Tìm sản phẩm hoặc SKU…"
                  aria-label="Tìm sản phẩm hoặc SKU"
                  className="h-10 border-[#e8d6c4] pl-9 text-sm"
                />
              </span>
            </label>
            <label className="w-full sm:w-52">
              <span className="mb-1.5 block text-xs font-semibold text-[#6e4530]">Danh mục</span>
              <select
                value={categoryFilter}
                onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}
                className="h-10 w-full rounded-lg border border-[#e8d6c4] bg-white px-3 text-sm text-[#45291b] outline-none focus:border-[#c96905] focus:ring-2 focus:ring-[#f5d5ad]"
                aria-label="Lọc theo danh mục"
              >
                <option value="ALL">Tất cả danh mục</option>
                {categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="w-full sm:w-56">
              <span className="mb-1.5 block text-xs font-semibold text-[#6e4530]">Trạng thái tồn kho</span>
              <select
                value={filter}
                onChange={(event) => { setFilter(event.target.value as "ALL" | SalesStockState); setPage(1); }}
                className="h-10 w-full rounded-lg border border-[#e8d6c4] bg-white px-3 text-sm text-[#45291b] outline-none focus:border-[#c96905] focus:ring-2 focus:ring-[#f5d5ad]"
                aria-label="Lọc theo trạng thái tồn kho"
              >
                {filterOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
              </select>
            </label>
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.9fr)]">
            <section className="overflow-hidden rounded-xl border border-[#f0dfcf] bg-white" aria-label="Danh sách tồn bán hàng">
              <div className="flex items-center justify-between border-b border-[#ead4c0] bg-[#fff5e8] px-4 py-3">
                <h2 className="font-bold text-[#542810]">Sản phẩm (biến thể)</h2>
                <span className="text-sm text-[#78685d]">{visible.length} SKU</span>
              </div>
              {pageRows.length === 0 ? (
                <p className="px-4 py-12 text-center text-sm text-[#78685d]">
                  {rows.length === 0 ? "Trại chưa gắn vật tư nào vào quy cách bán." : "Không có sản phẩm phù hợp."}
                </p>
              ) : (
                <div className="divide-y divide-[#f0e4d8]">
                  {pageRows.map((row) => {
                    const state = salesStockState(row);
                    const selected = row.variantId === selectedRow?.variantId;
                    return (
                      <button
                        key={row.variantId}
                        type="button"
                        onClick={() => setSelectedVariantId(row.variantId)}
                        aria-pressed={selected}
                        className={cn(
                          "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-left transition-colors sm:px-4",
                          selected ? "bg-[#fff2df]" : "bg-white hover:bg-[#fffaf3]",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <ProductThumbnail
                            source={productImages?.farmId === selectedFarmId ? productImages.sources[row.productId] : null}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-[#45291b]">{row.productName}</span>
                            <span className="block truncate text-sm text-[#765d4f]">{row.variantName}</span>
                            <span className="block truncate text-xs text-[#8a7568]">SKU: {row.itemCode}</span>
                          </span>
                        </span>
                        <span className="flex items-center gap-3 sm:gap-5">
                          <span className="hidden text-right sm:block">
                            <span className="block text-xs text-[#78685d]">Khả dụng</span>
                            <span className={cn("font-bold tabular-nums", state === "OUT" ? "text-[#c62828]" : "text-[#45291b]")}>{formatInventoryQuantity(row.available)}</span>
                          </span>
                          <span className="hidden text-right md:block">
                            <span className="block text-xs text-[#78685d]">Giữ chỗ</span>
                            <span className="font-semibold tabular-nums text-[#a35b00]">{formatInventoryQuantity(row.held)}</span>
                          </span>
                          <StockBadge state={state} />
                          <ChevronRight className="size-4 shrink-0 text-[#8a7568]" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ead4c0] px-4 py-3 text-sm text-[#78685d]">
                <span>{visible.length === 0 ? "0 SKU" : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, visible.length)} / ${visible.length} SKU`}</span>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline">8 / trang</span>
                  <Button variant="outline" size="icon" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </Button>
                  <span className="min-w-8 text-center font-semibold text-[#542810]">{currentPage}</span>
                  <Button variant="outline" size="icon" aria-label="Trang tiếp" disabled={currentPage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <p className="border-t border-[#f0e4d8] bg-[#fffaf4] px-4 py-2.5 text-xs text-[#78685d]">
                Khả dụng = Tồn vật lý − Đang giữ chỗ.
              </p>
            </section>

            <aside className="space-y-4 rounded-xl border border-[#f0dfcf] bg-white p-4" aria-label="Chi tiết tồn kho">
              {selectedRow ? (
                <>
                  <div className="flex items-start gap-3 border-b border-[#ead4c0] pb-4">
                    <ProductThumbnail
                      large
                      source={productImages?.farmId === selectedFarmId ? productImages.sources[selectedRow.productId] : null}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold leading-snug text-[#542810]">{selectedRow.productName}</h2>
                        <StockBadge state={salesStockState(selectedRow)} />
                      </div>
                      <p className="mt-1 break-all text-sm leading-6"><span className="font-medium text-[#78685d]">SKU:</span> <span className="font-semibold text-[#45291b]">{selectedRow.itemCode}</span></p>
                      <p className="text-sm leading-6"><span className="font-medium text-[#78685d]">Biến thể:</span> <span className="font-medium text-[#45291b]">{selectedRow.variantName}</span></p>
                    </div>
                  </div>

                  <section aria-labelledby="stock-variants-title">
                    <h3 id="stock-variants-title" className="mb-2 flex items-center gap-2 text-lg font-bold text-[#542810]">
                      <Package className="size-5 text-[#9c4a16]" aria-hidden="true" />Tồn kho theo biến thể
                    </h3>
                    <div className="overflow-hidden rounded-lg border border-[#f0dfcf]">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(64px,auto)_minmax(64px,auto)_minmax(72px,auto)] gap-x-3 bg-[#fff3e2] px-3 py-2.5 text-xs font-semibold text-[#6e4530]">
                        <span>Biến thể</span><span className="whitespace-nowrap text-right">Khả dụng</span><span className="whitespace-nowrap text-right">Giữ chỗ</span><span className="whitespace-nowrap text-right">Tồn vật lý</span>
                      </div>
                      {productVariants.map((row) => (
                        <button key={row.variantId} type="button" onClick={() => setSelectedVariantId(row.variantId)} className="grid w-full grid-cols-[minmax(0,1fr)_minmax(64px,auto)_minmax(64px,auto)_minmax(72px,auto)] gap-x-3 border-t border-[#f0e4d8] px-3 py-3 text-left text-sm hover:bg-[#fffaf3]">
                          <span className="truncate text-[#45291b]">{row.variantName}</span>
                          <span className="text-right font-semibold tabular-nums text-[#45291b]">{formatInventoryQuantity(row.available)}</span>
                          <span className="text-right font-medium tabular-nums text-[#a35b00]">{formatInventoryQuantity(row.held)}</span>
                          <span className="text-right font-semibold tabular-nums text-[#542810]">{formatInventoryQuantity(row.onHand)}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section aria-labelledby="stock-history-title">
                    <h3 id="stock-history-title" className="mb-2 flex items-center gap-2 text-lg font-bold text-[#542810]">
                      <History className="size-5 text-[#9c4a16]" aria-hidden="true" />Lịch sử biến động tồn kho
                    </h3>
                    {ledger?.itemId !== selectedRow.itemId || ledger.loading ? (
                      <p className="py-3 text-sm text-[#78685d]">Đang tải lịch sử…</p>
                    ) : ledger.error ? (
                      <p className="py-3 text-sm text-[#78685d]">Chưa tải được lịch sử biến động.</p>
                    ) : ledger.transactions.length === 0 ? (
                      <p className="py-3 text-sm text-[#78685d]">Chưa có biến động tồn kho cho vật tư này.</p>
                    ) : (
                      <ol className="divide-y divide-[#f0e4d8]">
                        {ledger.transactions.map((transaction) => <StockHistoryItem key={transaction.id} transaction={transaction} />)}
                      </ol>
                    )}
                  </section>

                  <div className="flex flex-wrap gap-2 border-t border-[#ead4c0] pt-3">
                    <Button size="sm" onClick={() => openReceipt(selectedRow)}>Nhập thêm</Button>
                    <Button size="sm" variant="outline" onClick={() => openTransfer(selectedRow)}>Chuyển từ kho</Button>
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-sm text-[#78685d]">Chọn một biến thể để xem chi tiết tồn kho.</p>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function ProductThumbnail({ source, large = false }: { source?: string | null; large?: boolean }) {
  const size = large ? 80 : 56;
  const dimensions = large ? "size-20" : "size-14";
  return source ? (
    <Image
      src={source}
      loader={imageLoader(source)}
      alt=""
      width={size}
      height={size}
      className={cn(dimensions, "shrink-0 rounded-xl object-cover")}
    />
  ) : (
    <span className={cn(dimensions, "flex shrink-0 items-center justify-center rounded-xl bg-[#fff1dc] text-[#be5b00]")} aria-hidden="true">
      <Package className={cn(large ? "size-9" : "size-7")} aria-hidden="true" />
    </span>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Package;
  label: string;
  value: number;
  tone: "orange" | "green" | "red";
}) {
  const colors = {
    orange: "bg-[#fff1dc] text-[#b65300]",
    green: "bg-[#e9f8e6] text-[#18752c]",
    red: "bg-[#feebea] text-[#c62828]",
  }[tone];
  const valueColor = {
    orange: "text-[#542810]",
    green: "text-[#18752c]",
    red: "text-[#c62828]",
  }[tone];
  return (
    <div className="flex items-center gap-4 rounded-xl border border-[#f0dfcf] bg-white p-4">
      <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl", colors)}>
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-sm text-[#765d4f]">{label}</span>
        <span className={cn("block text-2xl font-bold tabular-nums", valueColor)}>{value}</span>
      </span>
    </div>
  );
}

function StockBadge({ state }: { state: SalesStockState }) {
  const label = state === "ON" ? "Đủ hàng" : state === "OUT" ? "Hết hàng" : "Không bán";
  const tone = state === "ON"
    ? "border-[#cce9c5] bg-[#e9f8e6] text-[#18752c]"
    : state === "OUT"
      ? "border-[#f3c9c5] bg-[#feebea] text-[#c62828]"
      : "border-[#e2dbd5] bg-[#f2efec] text-[#665d57]";
  const dot = state === "ON" ? "bg-[#188238]" : state === "OUT" ? "bg-[#d32f2f]" : "bg-[#81776f]";
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap gap-1.5 border px-2.5 py-1 text-[0.8125rem] font-semibold", tone)}>
      <span className={cn("size-2 rounded-full", dot)} aria-hidden="true" />{label}
    </Badge>
  );
}

function StockHistoryItem({ transaction }: { transaction: InventoryTransaction }) {
  const change = Number(transaction.quantityChange);
  const positive = change > 0;
  const eventName: Record<string, string> = {
    RECEIPT: "Nhập hàng",
    ISSUE: "Xuất hàng",
    MAINTENANCE_ISSUE: "Xuất bảo trì",
    TRANSFER_OUT: "Chuyển đi",
    TRANSFER_IN: "Nhập điều chuyển",
    ADJUSTMENT_IN: "Điều chỉnh tăng",
    ADJUSTMENT_OUT: "Điều chỉnh giảm",
    RETURN_IN: "Nhập hàng trả",
    ASSIGNMENT_OUT: "Xuất sử dụng",
  };
  const time = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(transaction.createdAt));
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 py-2.5">
      <span className={cn("mt-0.5 flex size-6 items-center justify-center rounded-full", positive ? "bg-[#e9f8e6] text-[#18752c]" : "bg-[#fff1dc] text-[#ba5a00]")}>
        {positive ? <ArrowDownRight className="size-4" aria-hidden="true" /> : <ArrowUpRight className="size-4" aria-hidden="true" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-[#78685d]">{time}</span>
        <span className="block text-base font-semibold text-[#542810]">{eventName[transaction.transactionType] ?? transaction.transactionType}</span>
        <span className="block break-words text-sm text-[#765d4f]">{transaction.reason || transaction.source.code || transaction.warehouse.name}</span>
      </span>
      <span className={cn("whitespace-nowrap text-base font-bold tabular-nums", positive ? "text-[#18752c]" : "text-[#c62828]")}>
        {positive ? "+" : "−"}{formatInventoryQuantity(String(Math.abs(change)))}
      </span>
    </li>
  );
}
