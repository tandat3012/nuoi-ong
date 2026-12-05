"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { imageLoader } from "@/shared/lib/cloudinary-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Check, ChevronLeft, ChevronRight, Clock3, ImageOff, MoreHorizontal, Plus, Search } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card } from "@/shared/components/ui/card";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Input } from "@/shared/components/ui/input";
import { PageHeader } from "@/shared/components/ui/page-header";
import { Select } from "@/shared/components/ui/select";
import { formatVndCurrency } from "@/shared/lib/currency";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  createStoreCategory,
  createStoreProduct,
  getStoreCategories,
  getStoreProduct,
  getStoreProducts,
} from "../api/store-admin.api";
import { storeAdminError, storeStatusLabels } from "../store-admin.logic";
import type {
  StoreCategory,
  StoreProduct,
  StoreProductFilters,
  StoreProductRow,
  StoreProductStatus,
} from "../types/store-admin";
import { StoreCategoryForm, StoreProductForm } from "./store-product-form";
import { StoreSalesSettings } from "./store-sales-settings";
import { StoreShippingFeesCard } from "./store-shipping-fees";

export const statusVariant = {
  DRAFT: "secondary",
  PUBLISHED: "success",
  ARCHIVED: "outline",
} as const;

export function StoreProductList({ farmId }: { farmId: string }) {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const { canEditCatalog, canManageFarm } = useFarmMembership();
  const [filters, setFilters] = useState<StoreProductFilters>({ page: 1 });
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResponse<StoreProductRow>>();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>();
  const [dialog, setDialog] = useState<"product" | "category" | null>(null);
  const [reload, setReload] = useState(0);
  const [configStep, setConfigStep] = useState<1 | 2>(1);
  const detailCache = useRef<Record<string, StoreProduct | null>>({});
  const [details, setDetails] = useState<Record<string, StoreProduct | null>>({});

  const key = `${JSON.stringify(filters)}:${reload}`;
  const loading = loadedKey !== key;
  const pageInfo = result?.page;
  const pageNumbers = pageInfo
    ? Array.from({ length: Math.min(5, pageInfo.totalPages) }, (_, index) =>
        Math.max(1, Math.min(pageInfo.number - 2, pageInfo.totalPages - 4)) + index,
      )
    : [];

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getStoreProducts(request, farmId, filters),
      getStoreCategories(request, farmId),
    ])
      .then(([products, categoryResponse]) => {
        if (cancelled) return;
        setResult(products);
        setCategories(categoryResponse.data);
        setError(null);
      })
      .catch((failure) => !cancelled && setError(storeAdminError(failure)))
      .finally(() => !cancelled && setLoadedKey(key));
    return () => {
      cancelled = true;
    };
  }, [request, farmId, filters, key]);

  useEffect(() => {
    if (!result) return;
    let cancelled = false;
    const missing = result.data.filter((product) => !(product.id in detailCache.current));
    if (missing.length === 0) return;

    void (async () => {
      for (let index = 0; index < missing.length; index += 5) {
        const batch = missing.slice(index, index + 5);
        const responses = await Promise.allSettled(
          batch.map((product) => getStoreProduct(request, farmId, product.id)),
        );
        if (cancelled) return;
        const next = { ...detailCache.current };
        responses.forEach((response, batchIndex) => {
          next[batch[batchIndex].id] = response.status === "fulfilled" ? response.value.data : null;
        });
        detailCache.current = next;
        setDetails(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [result, request, farmId]);

  return (
    <div className="store-products-page space-y-5">
      <PageHeader
        title="Sản phẩm cửa hàng"
        description="Quản lý sản phẩm, cấu hình bán hàng online và phí giao hàng cho trại."
        className="border-b border-border pb-5"
        actions={
          canEditCatalog && (
            <>
              <Button variant="outline" onClick={() => setDialog("category")} className="border-primary/30 text-primary">
                Danh mục
              </Button>
              <Button
                onClick={() => setDialog("product")}
                disabled={categories.length === 0}
                className="px-5"
                title={
                  categories.length === 0 ? "Cần tạo danh mục trước" : undefined
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                Thêm sản phẩm
              </Button>
            </>
          )
        }
      />
      <section aria-labelledby="store-settings-title" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="store-settings-title" className="text-xl font-bold text-foreground">Cấu hình trại</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">Thiết lập theo dải thao tác</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Thiết lập nhanh cấu hình bán hàng online và phí giao hàng theo miền cho toàn trại.</p>
        <div className="mt-4 grid overflow-hidden rounded-xl border border-orange-100 bg-orange-50/70 md:grid-cols-2" aria-label="Các bước cấu hình">
          <button type="button" aria-expanded={configStep === 1} aria-controls="store-config-step-panel" onClick={() => setConfigStep(1)} className={`flex cursor-pointer items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-primary ${configStep === 1 ? "bg-amber-100/80" : "bg-transparent"}`}>
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-full font-bold ${configStep === 1 ? "bg-primary text-primary-foreground" : "bg-orange-100 text-foreground"}`}>1</span>
            <span><strong className="block text-sm text-foreground">Bán hàng online</strong><span className="text-xs text-muted-foreground">Chọn kho, miền và bật bán online</span></span>
          </button>
          <button type="button" aria-expanded={configStep === 2} aria-controls="store-config-step-panel" onClick={() => setConfigStep(2)} className={`flex cursor-pointer items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-primary ${configStep === 2 ? "bg-amber-100/80" : "bg-transparent"}`}>
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-full font-bold ${configStep === 2 ? "bg-primary text-primary-foreground" : "bg-orange-100 text-foreground"}`}>2</span>
            <span><strong className="block text-sm text-foreground">Phí giao hàng</strong><span className="text-xs text-muted-foreground">Thiết lập phí theo miền cho mọi trại</span></span>
          </button>
        </div>
        </div>
        <div id="store-config-step-panel" aria-live="polite">
          {configStep === 1 && canManageFarm && <StoreSalesSettings farmId={farmId} />}
          {configStep === 2 && <StoreShippingFeesCard farmId={farmId} canEdit={canEditCatalog} />}
        </div>
      </section>

      <form
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters((current) => ({ ...current, page: 1, search }));
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Tìm theo tên"
            placeholder="Tìm theo tên sản phẩm"
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-10"
          />
        </div>
        <div className="shrink-0 sm:w-64">
          <Select
            aria-label="Trạng thái"
            value={filters.status ?? ""}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                page: 1,
                status: (event.target.value || undefined) as
                  StoreProductStatus | undefined,
              }))
            }
          >
            <option value="">Mọi trạng thái</option>
            {Object.entries(storeStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" className="border-primary/40 px-6 text-primary">
          Tìm
        </Button>
      </form>

      {error && (
        <ErrorAlert message={error} onRetry={() => setReload((n) => n + 1)} />
      )}

      <Card className="overflow-hidden border-border">
        <div className="overflow-x-auto">
          <Table className="min-w-[980px]">
            <TableHeader className="bg-orange-50/80 [&_th]:text-foreground">
              <TableRow>
                <TableHead className="w-[35%] text-foreground">Sản phẩm</TableHead>
                <TableHead>Danh mục</TableHead>
                <TableHead>Biến thể / Giá</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result?.data.map((product) => {
                const detail = details[product.id];
                const variants = detail?.variants ?? [];
                const variantPrices = variants.map((variant) =>
                  `${variant.name}: ${formatVndCurrency(Number(variant.price)) ?? "—"}`,
                );
                const productCode = detail?.variants
                  .map((variant) => variant.item?.code)
                  .filter((code): code is string => Boolean(code));
                const code = productCode?.length && new Set(productCode).size === 1
                  ? productCode[0]
                  : product.slug;

                return <TableRow
                  key={product.id}
                  tabIndex={0}
                  aria-label={`Mở chi tiết sản phẩm ${product.name}`}
                  className="cursor-pointer transition-colors hover:bg-orange-50/70 focus-visible:bg-orange-50/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  onClick={(event) => {
                    const target = event.target;
                    if (target instanceof Element && target.closest("a, button, input, select, summary, details")) return;
                    router.push(`/store-products/${product.id}`);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(`/store-products/${product.id}`);
                    }
                  }}
                >
                  <TableCell className="py-2.5">
                    <div className="flex items-center gap-3">
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          loader={imageLoader(product.imageUrl)}
                          alt=""
                          width={60}
                          height={60}
                          className="size-15 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="flex size-15 shrink-0 items-center justify-center rounded-lg bg-muted" aria-label="Chưa có ảnh">
                          <ImageOff className="size-5 text-muted-foreground" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <Link href={`/store-products/${product.id}`} className="font-semibold text-foreground hover:text-primary hover:underline">
                          {product.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">Mã: {code}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{product.category.name}</TableCell>
                  <TableCell className="max-w-[330px]">
                    <span className="block font-semibold">{product.variantCount} biến thể</span>
                    {detail && variantPrices.length > 0 ? (
                      <p className="line-clamp-2 text-xs text-muted-foreground" title={variantPrices.join(" · ")}>{variantPrices.join(" · ")}</p>
                    ) : detail === undefined && product.variantCount > 0 ? (
                      <span className="text-xs text-muted-foreground">Đang tải giá…</span>
                    ) : (
                      <Link href={`/store-products/${product.id}`} className="text-xs text-muted-foreground hover:text-primary hover:underline">Xem giá trong chi tiết</Link>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={product.status === "DRAFT" ? "warning" : statusVariant[product.status]} className="gap-1.5">
                      {product.status === "PUBLISHED" ? <Check className="size-3" aria-hidden="true" /> : product.status === "DRAFT" ? <Clock3 className="size-3" aria-hidden="true" /> : <Archive className="size-3" aria-hidden="true" />}
                      {product.status === "PUBLISHED" ? "Đang bán online" : product.status === "DRAFT" ? "Bản nháp" : "Đã lưu trữ"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/store-products/${product.id}`} className="inline-flex h-8 items-center rounded-md border border-primary/35 px-3 text-xs font-medium text-foreground transition-colors hover:bg-primary/10 hover:text-primary">Chi tiết</Link>
                      <details className="group relative text-left">
                        <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden" aria-label={`Thao tác với ${product.name}`}><MoreHorizontal className="size-4" aria-hidden="true" /></summary>
                        <div className="mt-1 min-w-36 rounded-lg border border-border bg-card p-1 shadow-lg">
                          <Link href={`/store-products/${product.id}`} className="block rounded-md px-3 py-2 text-sm text-foreground hover:bg-muted">Xem chi tiết</Link>
                        </div>
                      </details>
                    </div>
                  </TableCell>
                </TableRow>;
              })}
              {result && result.data.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    Chưa có sản phẩm phù hợp.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {pageInfo && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4 text-sm sm:px-5">
            <span className="text-muted-foreground">
              Hiển thị {pageInfo.totalItems === 0 ? 0 : (pageInfo.number - 1) * pageInfo.size + 1} – {Math.min(pageInfo.number * pageInfo.size, pageInfo.totalItems)} của {pageInfo.totalItems} sản phẩm
            </span>
            <nav aria-label="Phân trang sản phẩm" className="flex items-center gap-1">
              <Button type="button" size="icon" variant="outline" className="size-8" disabled={loading || pageInfo.number <= 1} aria-label="Trang trước" onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft className="size-4" /></Button>
              {pageNumbers.map((page) => (
                <Button key={page} type="button" size="icon" variant={page === pageInfo.number ? "default" : "outline"} className="size-8" aria-label={`Trang ${page}`} aria-current={page === pageInfo.number ? "page" : undefined} disabled={loading} onClick={() => setFilters((current) => ({ ...current, page }))}>{page}</Button>
              ))}
              <Button type="button" size="icon" variant="outline" className="size-8" disabled={loading || pageInfo.number >= pageInfo.totalPages} aria-label="Trang sau" onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}><ChevronRight className="size-4" /></Button>
            </nav>
          </div>
        )}
      </Card>

      {dialog === "product" && (
        <StoreProductForm
          categories={categories}
          onClose={() => setDialog(null)}
          onSubmit={async (input) => {
            const { data } = await createStoreProduct(request, farmId, input);
            router.push(`/store-products/${data.id}`);
          }}
        />
      )}
      {dialog === "category" && (
        <StoreCategoryForm
          onClose={() => setDialog(null)}
          onSubmit={async (input) => {
            await createStoreCategory(request, farmId, input);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
