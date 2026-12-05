'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Star, Truck, ShieldCheck, RotateCcw } from 'lucide-react';
import type {
  StorefrontProductDetail,
  StorefrontProductVariant,
} from '../types/product';
import {
  computeDetailDiscount,
  resolveActiveProductSnapshot,
  resolveProductQualityBadge,
} from './product-detail.logic';
import { formatProductCardPriceRange, getProductCardRating } from './product-card.logic';
import { ProductQuantitySelector } from './product-quantity-selector';
import { ProductPurchaseActions } from './product-purchase-actions';
import { ProductGallery } from './product-gallery';
import { ProductDetailInfo } from './product-detail-info';
import { formatVndCurrency } from '@/shared/lib/currency';
import { cn } from '@/shared/lib/utils';
import { resolveCartInput } from '../../cart/components/cart.logic';
import { useCart } from '@/features/commerce/cart/hooks/use-cart';
import { getProductStore } from '../api/product.api';
import { availabilityLabel } from '../../region/region.logic';
import { useStoreRegion } from '../../region/region-context';

export interface ProductDetailSummaryProps {
  product: StorefrontProductDetail;
  onVariantChange?: (variant?: StorefrontProductVariant) => void;
  className?: string;
}

export function ProductDetailSummary({
  product,
  onVariantChange,
  className,
}: ProductDetailSummaryProps) {
  const variantGroupId = React.useId();
  const hasMultipleVariants =
    Array.isArray(product.variants) && product.variants.length > 1;
  const [selectedVariantId, setSelectedVariantId] = React.useState<
    string | undefined
  >(undefined);
  const [quantity, setQuantity] = React.useState<number>(1);

  const baseVariant =
    product.variants?.length === 1
      ? product.variants[0]
      : product.variants?.find((variant) => variant.id === selectedVariantId);
  const { region } = useStoreRegion();
  // Labels for the chosen quantity; the page itself was rendered for one step.
  const labelKey = `${product.slug}|${region}|${quantity}`;
  const [quantityLabels, setQuantityLabels] = React.useState<{
    key: string;
    variants: StorefrontProductVariant[] | null;
  } | null>(null);
  React.useEffect(() => {
    if (!region || quantity <= 1) return;
    let active = true;
    const timer = setTimeout(() => {
      getProductStore(product.slug, { region, quantity })
        .then((result) => {
          if (active && result)
            setQuantityLabels({
              key: `${product.slug}|${region}|${quantity}`,
              variants: result.data.variants ?? [],
            });
        })
        .catch(() => {
          if (active)
            setQuantityLabels({
              key: `${product.slug}|${region}|${quantity}`,
              variants: null,
            });
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [product.slug, region, quantity]);
  const quantityVariant =
    quantity > 1 && region && baseVariant && quantityLabels?.key === labelKey
      ? quantityLabels.variants?.find((v) => v.id === baseVariant.id)
      : undefined;
  const selectedVariant = quantityVariant ?? baseVariant;
  React.useEffect(() => {
    onVariantChange?.(selectedVariant);
  }, [onVariantChange, selectedVariant]);
  const snapshot = resolveActiveProductSnapshot(product, selectedVariant);
  const availability =
    quantity <= 1 || !region || !baseVariant
      ? snapshot.availability
      : quantityLabels?.key === labelKey
        ? quantityVariant?.availability
        : undefined;
  const checkingQuantity =
    quantity > 1 && region && baseVariant && availability === undefined;
  const canDeliver =
    snapshot.inStock &&
    !checkingQuantity &&
    availability !== 'INSUFFICIENT_IN_REGION';
  const discount = computeDetailDiscount(
    snapshot.price,
    snapshot.originalPrice,
  );
  const qualityBadge = resolveProductQualityBadge(snapshot);
  const ratingInfo = getProductCardRating(product.rating);

  const { addItem, isCheckoutSubmitting } = useCart();
  const router = useRouter();

  const handleSelectVariant = (variant: StorefrontProductVariant) => {
    setSelectedVariantId(variant.id);
    onVariantChange?.(variant);
  };

  const purchaseInput = resolveCartInput(
    product,
    selectedVariant?.id,
    quantity,
  );
  const handleAddToCart = () => {
    return purchaseInput ? addItem(purchaseInput) : false;
  };

  return (
    <div className={cn('flex flex-col gap-5 text-left', className)}>
      {/* 1. Optional verified badge */}
      {product.badge && (
        <span className="inline-block w-fit rounded-md bg-[#ebb02d] text-[#451a03] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide shadow-2xs">
          {product.badge}
        </span>
      )}

      {/* 2. Product name as the page's single H1 */}
      <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#2d241e] dark:text-foreground leading-snug">
        {product.name}
      </h1>

      {/* 3. Optional SKU, unit and brand */}
      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-muted-foreground">
        {snapshot.sku && (
          <>
            <span>SKU: {snapshot.sku}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span>Thương hiệu: {product.brand || 'Mộc Ong'}</span>
        {snapshot.unitName && (
          <>
            <span aria-hidden="true">·</span>
            <span>Đơn vị tính: {snapshot.unitName}</span>
          </>
        )}
      </div>

      {/* 4. Rating summary only when data exists */}
      {ratingInfo && (
        <div
          className="flex items-center gap-2 text-xs sm:text-sm"
          aria-label={ratingInfo.ariaLabel}
        >
          <div className="flex items-center gap-0.5" aria-hidden="true">
            {ratingInfo.fillPercentages.map((percentage, i) => (
              <div key={i} className="relative inline-block size-4">
                <Star className="size-4 fill-store-rating-empty-fill text-store-rating-empty-stroke" />
                {percentage > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 overflow-hidden"
                    style={{ width: `${percentage}%` }}
                  >
                    <Star className="size-4 fill-store-rating-fill text-store-rating-stroke" />
                  </div>
                )}
              </div>
            ))}
          </div>
          <span className="font-semibold text-foreground">
            {ratingInfo.score.toFixed(1)}
          </span>
          <span className="text-muted-foreground">
            ({ratingInfo.reviewCount} đánh giá)
          </span>
        </div>
      )}

      {/* 5. Current price, valid previous price, and calculated savings */}
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="text-2xl sm:text-3xl font-bold text-[#2d241e] dark:text-foreground">
          {formatVndCurrency(snapshot.price) ?? 'Chưa có giá'}
        </span>

        {discount.hasDiscount && snapshot.originalPrice && (
          <>
            <span className="text-sm sm:text-base text-muted-foreground line-through">
              {formatVndCurrency(snapshot.originalPrice)}
            </span>
            <span className="inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40">
              Tiết kiệm {formatVndCurrency(discount.savings)}
            </span>
          </>
        )}
      </div>

      {/* 6. Availability & Quality / Warranty badge */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-block size-2 rounded-full',
              canDeliver
                ? 'bg-emerald-500'
                : 'bg-muted-foreground/60',
            )}
            aria-hidden="true"
          />
          <span
            className={cn(
              'text-xs sm:text-sm font-medium',
              canDeliver
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-muted-foreground',
            )}
            role="status"
          >
            {!checkingQuantity
              ? availabilityLabel({ inStock: snapshot.inStock, availability })
              : quantityLabels?.key === labelKey
                ? 'Chưa kiểm tra được số lượng tại khu vực'
                : 'Đang kiểm tra số lượng tại khu vực…'}
          </span>
        </div>

        {qualityBadge && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/70 bg-amber-50/80 dark:border-amber-800/50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-medium text-amber-900 dark:text-amber-200">
            <ShieldCheck className="size-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>{qualityBadge}</span>
          </span>
        )}
      </div>

      {/* 7. Product-specific short description */}
      {product.description && (
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          {product.description}
        </p>
      )}

      {/* 8. Variants, if supported by data */}
      {selectedVariant && !hasMultipleVariants && (
        <p className="text-sm text-foreground">
          <span className="text-muted-foreground">Quy cách: </span>
          {selectedVariant.name}
        </p>
      )}
      {hasMultipleVariants && product.variants && (
        <fieldset aria-label="Chọn quy cách sản phẩm" className="min-w-0 pt-1">
          <legend className="mb-3 text-sm font-semibold text-foreground">
            Chọn quy cách
          </legend>
          <div
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
          >
            {product.variants.map((v) => {
              const isSelected = v.id === selectedVariantId;
              return (
                <label key={v.id} className="min-w-0 cursor-pointer">
                  <input
                    type="radio"
                    name={variantGroupId}
                    value={v.id}
                    checked={isSelected}
                    onChange={() => handleSelectVariant(v)}
                    className="peer sr-only"
                  />
                  <span className="flex h-full min-h-20 flex-col gap-2 rounded-xl border border-border bg-card p-3 text-foreground transition-colors hover:bg-muted/50 peer-checked:border-foreground peer-checked:bg-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words text-sm font-medium">{v.name}</span>
                      <Check className={cn('mt-0.5 size-4 shrink-0', !isSelected && 'invisible')} aria-hidden="true" />
                    </span>
                    <span className="mt-auto break-words text-sm font-semibold tabular-nums">
                      {formatProductCardPriceRange(v.price) ?? 'Chưa có giá'}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* 9. Quantity control */}
      <div className="pt-1">
        <ProductQuantitySelector
          quantity={quantity}
          onChange={setQuantity}
          purchaseLimit={product.purchaseLimit}
          disabled={!purchaseInput || isCheckoutSubmitting}
        />
      </div>

      {/* 10. Purchase controls */}
      {!purchaseInput && (
        <p role="status" className="text-sm text-muted-foreground">
          {hasMultipleVariants && !selectedVariant
            ? 'Vui lòng chọn quy cách trước khi thêm vào giỏ.'
            : 'Chưa xác minh được quy cách/giá bán hoặc quy cách đã hết hàng.'}
        </p>
      )}
      <ProductPurchaseActions
        inStock={snapshot.inStock}
        canAdd={Boolean(purchaseInput) && canDeliver && !isCheckoutSubmitting}
        onAddToCart={handleAddToCart}
        onBuyNow={() => {
          if (handleAddToCart()) router.push('/checkout');
        }}
      />

      {/* 11. Concise service information */}
      <div className="mt-4 pt-6 border-t border-[#ede6dc] dark:border-border/80 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <Truck className="size-4 text-primary shrink-0" aria-hidden="true" />
          <span>Giao hàng toàn quốc</span>
        </div>
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="size-4 text-primary shrink-0"
            aria-hidden="true"
          />
          <span>
            {typeof snapshot.warrantyMonths === 'number' &&
            snapshot.warrantyMonths > 0
              ? `Bảo hành ${snapshot.warrantyMonths} tháng`
              : 'Chính hãng'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <RotateCcw
            className="size-4 text-primary shrink-0"
            aria-hidden="true"
          />
          <span>Đổi trả 7 ngày</span>
        </div>
      </div>
    </div>
  );
}

export function ProductDetailContent({
  product,
}: {
  product: StorefrontProductDetail;
}) {
  const [selectedVariant, setSelectedVariant] = React.useState<
    StorefrontProductVariant | undefined
  >(() => (product.variants?.length === 1 ? product.variants[0] : undefined));

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 xl:gap-16 items-start">
        <ProductGallery
          productName={product.name}
          image={product.image}
          images={product.images}
          preferredImage={selectedVariant?.image}
        />
        <ProductDetailSummary
          product={product}
          onVariantChange={setSelectedVariant}
        />
      </div>

      <ProductDetailInfo
        product={product}
        selectedVariant={selectedVariant}
      />
    </>
  );
}
