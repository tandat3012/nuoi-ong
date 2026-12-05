"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Box, ExternalLink, Image as ImageIcon, Layers3, Link2, Pencil, Plus, Radio, Tag } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { ConfirmDialog } from "@/shared/components/ui/confirm-dialog";
import { FormDialog } from "@/shared/components/ui/form-dialog";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Card, CardContent } from "@/shared/components/ui/card";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { formatVndCurrency } from "@/shared/lib/currency";
import {
  getStoreCategories,
  getStoreProduct,
  removeStoreVariantItem,
  saveStoreVariant,
  setStoreVariantItem,
  updateStoreProduct,
  updateStoreProductStatus,
  updateStoreVariantPrice,
} from "../api/store-admin.api";
import { isVndAmount, storeAdminError, storeStatusLabels } from "../store-admin.logic";
import type {
  StoreCategory,
  StoreImage,
  StoreProduct,
  StoreProductStatus,
  StoreVariant,
} from "../types/store-admin";
import { StoreProductForm } from "./store-product-form";
import { StoreProductImages } from "./store-product-images";
import { StoreItemPicker } from "./store-item-picker";
import { StoreVariantForm } from "./store-variant-form";
import { formatInventoryQuantity } from "@/features/inventory";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { imageLoader } from "@/shared/lib/cloudinary-image";

const statusActions: Record<
  StoreProductStatus,
  { status: StoreProductStatus; label: string }[]
> = {
  DRAFT: [
    { status: "PUBLISHED", label: "Xuất bản" },
    { status: "ARCHIVED", label: "Lưu trữ" },
  ],
  PUBLISHED: [
    { status: "DRAFT", label: "Chuyển về nháp" },
    { status: "ARCHIVED", label: "Lưu trữ" },
  ],
  ARCHIVED: [{ status: "DRAFT", label: "Khôi phục về nháp" }],
};

const statusColors: Record<StoreProductStatus, { badge: string; dot: string }> = {
  DRAFT: { badge: "border-[#f3d49b] bg-[#fff0cf] text-[#985000]", dot: "bg-[#df7600]" },
  PUBLISHED: { badge: "border-[#cce9c5] bg-[#e9f8e6] text-[#18752c]", dot: "bg-[#188238]" },
  ARCHIVED: { badge: "border-[#ddd7d2] bg-[#f1efed] text-[#625b56]", dot: "bg-[#78716c]" },
};

export function StoreProductDetail({
  farmId,
  id,
}: {
  farmId: string;
  id: string;
}) {
  const request = useAuthenticatedRequest();
  const { canEditCatalog, canManageFarm, canManageStore } = useFarmMembership();
  const [mapping, setMapping] = useState<StoreVariant | null>(null);
  const [unmapping, setUnmapping] = useState<StoreVariant | null>(null);
  const [product, setProduct] = useState<StoreProduct>();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<StoreProductStatus>();
  const [editing, setEditing] = useState(false);
  const [priceVariant, setPriceVariant] = useState<StoreVariant | null>(null);
  const [variant, setVariant] = useState<StoreVariant | "new" | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getStoreProduct(request, farmId, id),
      getStoreCategories(request, farmId),
    ])
      .then(([productResponse, categoryResponse]) => {
        if (cancelled) return;
        setProduct(productResponse.data);
        setCategories(categoryResponse.data);
        setError(null);
      })
      .catch((failure) => !cancelled && setError(storeAdminError(failure)));
    return () => {
      cancelled = true;
    };
  }, [request, farmId, id, reload]);

  if (error)
    return (
      <ErrorAlert message={error} onRetry={() => setReload((n) => n + 1)} />
    );
  if (!product) return <BeeLoader label="Đang tải sản phẩm…" />;

  const changeStatus = async (status: StoreProductStatus) => {
    setPendingStatus(status);
    setActionError(null);
    try {
      setProduct(
        (await updateStoreProductStatus(request, farmId, id, status)).data,
      );
    } catch (failure) {
      setActionError(storeAdminError(failure));
    } finally {
      setPendingStatus(undefined);
    }
  };

  const handleImagesChange = (images: StoreImage[]) => {
    const ids = new Set(images.map((image) => image.id));
    setProduct((current) =>
      current
        ? {
            ...current,
            images,
            variants: current.variants.map((item) =>
              item.imageId && !ids.has(item.imageId)
                ? { ...item, imageId: null }
                : item,
            ),
          }
        : current,
    );
  };

  const mappedCount = product.variants.filter((v) => v.item).length;
  const productCode = product.variants.find((item) => item.item?.code)?.item?.code ?? product.slug;
  const categoryName = categories.find((c) => c.id === product.categoryId)?.name ?? "Chưa có danh mục";
  const coverImage = product.images[0];

  return (
    <div className="space-y-5 text-foreground">
      <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link href="/store-products" className="hover:text-primary">Cửa hàng</Link><span aria-hidden="true">/</span>
        <Link href="/store-products" className="hover:text-primary">Sản phẩm cửa hàng</Link><span aria-hidden="true">/</span>
        <span className="font-semibold text-foreground">{product.name}</span>
      </nav>
      <Card className="border-orange-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-5 p-5 sm:p-6">
          {coverImage ? (
            <Image src={coverImage.url} loader={imageLoader(coverImage.url)} alt={coverImage.alt || product.name} width={160} height={160} className="size-32 shrink-0 rounded-xl object-cover sm:size-36" />
          ) : (
            <div className="flex size-32 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:size-36"><ImageIcon className="size-8" aria-hidden="true" /></div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">{product.name}</h1>
              <Badge variant="outline" className={`gap-1.5 px-3 py-1 text-sm ${statusColors[product.status].badge}`}>
                <span className={`size-2 rounded-full ${statusColors[product.status].dot}`} aria-hidden="true" />
                {storeStatusLabels[product.status]}
              </Badge>
            </div>
            <p className="text-base text-muted-foreground">Mã: {productCode}<span className="mx-3 text-border">|</span>Slug: {product.slug}</p>
          </div>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Link href={`/products/${product.slug}`} target="_blank" className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"><ExternalLink className="size-4" aria-hidden="true" />Xem trên cửa hàng</Link>
            {canEditCatalog && <Button onClick={() => setEditing(true)}><Pencil className="size-4" aria-hidden="true" />Chỉnh sửa</Button>}
          </div>
        </div>
        <div className="mx-5 border-t border-border sm:mx-6" />
        <div className="flex items-start gap-3 bg-blue-50 px-5 py-3 text-sm text-blue-950 sm:mx-5 sm:mb-5 sm:mt-4 sm:rounded-lg sm:border sm:border-blue-200">
          <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-blue-600 font-bold text-blue-700">i</span>
          <p><strong className="block">Bạn đang xem thông tin sản phẩm (chế độ chỉ xem).</strong><span className="text-blue-900">Nhấn “Chỉnh sửa” để mở biểu mẫu chỉnh sửa thông tin sản phẩm.</span></p>
        </div>
      </Card>
      {actionError && <ErrorAlert message={actionError} />}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="space-y-6" aria-label="Thông tin và ảnh sản phẩm">
          <div className="border-t border-[#e8c9aa] pt-4">
            <h2 className="mb-3 flex items-center gap-3 text-2xl font-bold text-[#542810]"><Box className="size-7" aria-hidden="true" />Thông tin sản phẩm</h2>
            <dl className="divide-y divide-[#ead4c0]">
              {[
                ["Mã sản phẩm", productCode],
                ["Tên sản phẩm", product.name],
                ["Danh mục", categoryName],
                ["Mô tả ngắn", product.description || "—"],
              ].map(([label, value]) => <div key={label} className="grid gap-2 py-3 sm:grid-cols-[minmax(9rem,0.7fr)_1fr]"><dt className="text-base font-medium text-[#78685d]">{label}</dt><dd className="whitespace-pre-line text-base font-medium text-[#211a15]">{label === "Danh mục" ? <Badge variant="outline" className="gap-2 border-[#f2d58f] bg-[#fff0c7] px-3 py-1 text-sm font-semibold text-[#593014]"><Tag className="size-4 text-[#c96b08]" aria-hidden="true" />{value}</Badge> : value}</dd></div>)}
            </dl>
          </div>
          <section className="border-t border-[#e8c9aa] pt-4" aria-labelledby="store-images-title">
            <h2 id="store-images-title" className="mb-3 flex items-center gap-3 text-xl font-bold text-[#542810]"><ImageIcon className="size-6" aria-hidden="true" />Ảnh sản phẩm</h2>
            {product.images.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{product.images.map((image) => <Image key={image.id} src={image.url} loader={imageLoader(image.url)} alt={image.alt || product.name} width={240} height={200} className="aspect-square w-full rounded-xl object-cover" />)}</div> : <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">Chưa có ảnh sản phẩm.</p>}
            {canEditCatalog && <div className="mt-4"><StoreProductImages farmId={farmId} productId={id} images={product.images} onChange={handleImagesChange} /></div>}
          </section>
        </section>
        <section className="space-y-6" aria-label="Giá bán và trạng thái sản phẩm">
          <div className="border-t border-[#e8c9aa] pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-3 text-xl font-bold text-[#542810]"><Layers3 className="size-6" aria-hidden="true" />Quy cách &amp; giá bán</h2>
              {canEditCatalog && <Button onClick={() => setVariant("new")}><Plus className="size-4" aria-hidden="true" />Thêm quy cách</Button>}
            </div>
          <Card className="border-orange-200 shadow-sm">
            <CardContent className="p-3 sm:p-4">
              {product.variants.length > 0 ? (
                <div className="space-y-3">
                  {product.variants.map((row) => {
                    const variantImage = product.images.find((image) => image.id === row.imageId);
                    const displayImage = variantImage ?? product.images[0];
                    return <div key={row.id} className="rounded-xl border border-[#ead4c0] bg-white p-3 text-[#45291b] sm:p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#ead4c0] pb-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {displayImage ? <Image src={displayImage.url} loader={imageLoader(displayImage.url)} alt={displayImage.alt || row.name} width={48} height={48} className="size-12 shrink-0 rounded-lg border border-[#ead4c0] object-cover" /> : <span className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-[#ead4c0] bg-orange-50 text-[#a65b24]"><ImageIcon className="size-5" aria-hidden="true" /></span>}
                          <div className="min-w-0"><h3 className="font-semibold text-[#542810]">{row.name}</h3>{variantImage && <span className="text-xs text-[#78685d]">Ảnh riêng của quy cách</span>}</div>
                        </div>
                        <Badge variant="outline" className={`whitespace-nowrap gap-1.5 ${row.active ? "border-[#cce9c5] bg-[#e9f8e6] text-[#18752c]" : "border-[#ddd7d2] bg-[#f1efed] text-[#625b56]"}`}>
                          <span className={`size-2 rounded-full ${row.active ? "bg-[#188238]" : "bg-[#78716c]"}`} aria-hidden="true" />
                          {row.active ? "Đang bán" : "Tạm ngừng"}
                        </Badge>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                        <div>
                          <p className="text-sm font-medium text-[#78685d]">Giá bán</p>
                          <p className="mt-1 font-bold tabular-nums text-[#813b0c]">{formatVndCurrency(Number(row.price))}</p>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-[#78685d]">Bước bán</p>
                          <p className="mt-1 text-sm text-[#45291b]">{formatInventoryQuantity(row.quantityStep)} {row.unit?.symbol ?? row.unit?.name}</p>
                        </div>
                        <div className="col-span-2 min-w-0 sm:col-span-1">
                          <p className="text-sm font-medium text-[#78685d]">Vật tư của trại</p>
                          {row.item ? (
                            <div className="mt-1 min-w-0 break-words">
                              <span className="block font-mono text-sm text-[#45291b]">{row.item.code}</span>
                              <span className="block text-sm text-[#765d4f]">{row.item.name}</span>
                              <span className="mt-0.5 block text-sm text-[#765d4f]">{row.farmCount} trại cung cấp</span>
                            </div>
                          ) : (
                            <div className="mt-1">
                              <Badge variant="outline" className="border-[#f3d49b] bg-[#fff0cf] text-[#985000]">Chưa gắn vật tư</Badge>
                              <span className="mt-0.5 block text-sm text-[#765d4f]">{row.farmCount} trại cung cấp</span>
                            </div>
                          )}
                        </div>
                      </div>
                      {(canManageFarm || canManageStore || canEditCatalog) && (
                        <div className="mt-3 flex flex-wrap justify-end gap-1 border-t border-[#ead4c0] pt-2">
                          {canManageFarm && (
                            <Button size="sm" variant="ghost" onClick={() => setMapping(row)}>
                              <Link2 className="size-3.5" aria-hidden="true" />
                              {row.item ? "Đổi vật tư" : "Gắn vật tư"}
                            </Button>
                          )}
                          {canManageFarm && row.item && (
                            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setUnmapping(row)}>Gỡ</Button>
                          )}
                          {canManageStore && <Button size="sm" variant="ghost" onClick={() => setPriceVariant(row)}>Sửa giá</Button>}
                          {canEditCatalog && (
                            <Button size="sm" variant="ghost" onClick={() => setVariant(row)}>
                              <Pencil className="size-3.5" aria-hidden="true" />Sửa
                            </Button>
                          )}
                        </div>
                      )}
                    </div>;
                  })}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-[#ead4c0] px-4 py-8 text-center text-sm text-[#78685d]">Chưa có quy cách bán.</p>
              )}
            </CardContent>
          </Card>
          </div>
          <div className="border-t border-[#e8c9aa] pt-4">
            <h2 className="mb-3 flex items-center gap-3 text-xl font-bold text-[#542810]"><Radio className="size-6 text-[#542810]" aria-hidden="true" />Trạng thái &amp; hiển thị</h2>
            <dl className="divide-y divide-[#ead4c0]">
              <div className="grid grid-cols-[minmax(9rem,0.8fr)_1fr] items-center gap-3 py-3"><dt className="text-sm font-medium text-[#78685d]">Trạng thái bán</dt><dd><Badge variant="outline" className={`gap-1.5 ${statusColors[product.status].badge}`}><span className={`size-2 rounded-full ${statusColors[product.status].dot}`} aria-hidden="true" />{storeStatusLabels[product.status]}</Badge></dd></div>
              <div className="grid grid-cols-[minmax(9rem,0.8fr)_1fr] items-center gap-3 py-3"><dt className="text-sm font-medium text-[#78685d]">Hiển thị trên cửa hàng</dt><dd className="text-sm font-medium text-[#211a15]">{product.status === "PUBLISHED" ? "Có" : "Không"}</dd></div>
              <div className="grid grid-cols-[minmax(9rem,0.8fr)_1fr] items-center gap-3 py-3"><dt className="text-sm font-medium text-[#78685d]">Vật tư đã gắn</dt><dd className="text-sm font-medium text-[#211a15]">{mappedCount} / {product.variants.length}</dd></div>
            </dl>
            {canEditCatalog && <div className="mt-3 flex flex-wrap gap-2">{statusActions[product.status].map((action) => <Button key={action.status} size="sm" variant={action.status === "PUBLISHED" ? "default" : "outline"} isLoading={pendingStatus === action.status} disabled={pendingStatus !== undefined} onClick={() => void changeStatus(action.status)}>{action.label}</Button>)}</div>}
          </div>
        </section>
      </div>

      {editing && (
        <StoreProductForm
          farmId={farmId}
          product={product}
          categories={categories}
          onImagesChange={handleImagesChange}
          onClose={() => setEditing(false)}
          onSubmit={async (input) =>
            setProduct(
              (await updateStoreProduct(request, farmId, id, input)).data,
            )
          }
        />
      )}
      {mapping && (
        <FormDialog
          errorMessage={storeAdminError}
          title={`Vật tư cung cấp "${mapping.name}"`}
          description={`Chọn vật tư của trại, cùng đơn vị ${mapping.unit?.name ?? "với quy cách"}.`}
          onClose={() => setMapping(null)}
          onSubmit={async (data) =>
            setProduct(
              (
                await setStoreVariantItem(
                  request,
                  farmId,
                  id,
                  mapping.id,
                  String(data.get("itemId")),
                )
              ).data,
            )
          }
        >
          <StoreItemPicker
            farmId={farmId}
            unitId={mapping.unitId}
            variantId={mapping.id}
            currentItem={mapping.item}
          />
        </FormDialog>
      )}
      <ConfirmDialog
        open={unmapping !== null}
        onOpenChange={(open) => !open && setUnmapping(null)}
        title={`Ngừng cung cấp "${unmapping?.name ?? ""}" từ trại này?`}
        description="Các trại khác vẫn bán quy cách này nếu đã gắn vật tư."
        confirmLabel="Gỡ"
        variant="destructive"
        onConfirm={async () => {
          if (!unmapping) return;
          setActionError(null);
          try {
            await removeStoreVariantItem(request, farmId, id, unmapping.id);
            setReload((n) => n + 1);
          } catch (failure) {
            setActionError(storeAdminError(failure));
          }
          setUnmapping(null);
        }}
      />
      {priceVariant && (
        <FormDialog
          title={`Sửa giá bán "${priceVariant.name}"`}
          description="Giá dùng chung cho tất cả các trại; đơn đã đặt giữ giá tại thời điểm đặt."
          errorMessage={(failure) => {
            const status = failure && typeof failure === "object" && "status" in failure ? failure.status : null;
            if (status === 403) return "Bạn không có quyền sửa giá bán sản phẩm.";
            if (status === 400) return "Giá bán phải là số nguyên từ 0 đến 9.007.199.254.740.991 đồng.";
            return storeAdminError(failure);
          }}
          onClose={() => setPriceVariant(null)}
          onSubmit={async (data) => {
            const price = String(data.get("price") ?? "").trim();
            if (!isVndAmount(price)) throw { status: 400, message: "Giá bán phải là số nguyên từ 0 đến 9.007.199.254.740.991 đồng." };
            await updateStoreVariantPrice(request, farmId, id, priceVariant.id, price);
            setReload((n) => n + 1);
          }}
        >
          <label className="block space-y-2 text-sm font-medium">
            Giá bán (VNĐ)
            <Input name="price" required inputMode="numeric" defaultValue={priceVariant.price} />
          </label>
        </FormDialog>
      )}
      {variant && (
        <StoreVariantForm
          farmId={farmId}
          productId={id}
          variant={variant === "new" ? undefined : variant}
          images={product.images}
          onImageUploaded={(image) =>
            setProduct((current) =>
              current ? { ...current, images: [...current.images, image] } : current,
            )
          }
          onClose={() => setVariant(null)}
          onSubmit={async (input) => {
            await saveStoreVariant(
              request,
              farmId,
              id,
              input,
              variant === "new" ? undefined : variant.id,
            );
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
