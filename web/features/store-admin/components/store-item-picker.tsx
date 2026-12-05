"use client";

import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import { Badge } from "@/shared/components/ui/badge";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { cn } from "@/shared/lib/utils";
import {
  searchStoreItems,
  type StoreItemLookupRow,
} from "../api/store-admin.api";
import { storeAdminError } from "../store-admin.logic";

const PAGE_SIZE = 20;

/** Inline searchable list of farm items (unmapped first, mapped-elsewhere disabled), submitted as `itemId`. */
export function StoreItemPicker({
  farmId,
  unitId,
  variantId,
  currentItem,
  excludeMapped = false,
}: {
  farmId: string;
  unitId?: string;
  variantId?: string;
  currentItem?: { id: string; code: string; name: string } | null;
  excludeMapped?: boolean;
}) {
  const request = useAuthenticatedRequest();
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<StoreItemLookupRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedId, setSelectedId] = useState(currentItem?.id ?? "");
  const [itemError, setItemError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setItemError(null);
      searchStoreItems(request, farmId, search, {
        unitId,
        variantId,
        excludeMapped,
        page: 1,
        pageSize: PAGE_SIZE,
      })
        .then((response) => {
          if (cancelled) return;
          setItems(response.data);
          setTotal(response.total ?? response.data.length);
          setPage(1);
          setItemError(null);
        })
        .catch(
          (failure) => !cancelled && setItemError(storeAdminError(failure)),
        )
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [request, farmId, search, unitId, variantId, excludeMapped]);

  const loadMore = async () => {
    if (loadingMore || items.length >= total) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    setItemError(null);
    try {
      const response = await searchStoreItems(request, farmId, search, {
        unitId,
        variantId,
        excludeMapped,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      setItems((current) => {
        const seen = new Set(current.map((entry) => entry.item.id));
        const extra = response.data.filter((entry) => !seen.has(entry.item.id));
        return [...current, ...extra];
      });
      setTotal(response.total ?? total);
      setPage(nextPage);
    } catch (failure) {
      setItemError(storeAdminError(failure));
    } finally {
      setLoadingMore(false);
    }
  };

  const selectedEntry = items.find((entry) => entry.item.id === selectedId);
  const selectedLabel = selectedEntry
    ? `${selectedEntry.item.code} — ${selectedEntry.item.name}`
    : currentItem && currentItem.id === selectedId
      ? `${currentItem.code} — ${currentItem.name}`
      : null;

  return (
    <div className="space-y-3">
      {/* Keeps FormData('itemId') + native required check without a visible input */}
      <input
        type="text"
        name="itemId"
        value={selectedId}
        onChange={() => {}}
        required
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />

      {currentItem && (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Đang gắn:{" "}
          <span className="font-mono text-foreground">{currentItem.code}</span>{" "}
          — <span className="font-medium text-foreground">{currentItem.name}</span>
        </div>
      )}

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Tìm vật tư"
          placeholder="Tìm theo mã hoặc tên vật tư..."
          value={search}
          maxLength={100}
          className="pl-9"
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <div
        role="radiogroup"
        aria-label="Danh sách vật tư phù hợp"
        className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card"
      >
        {loading ? (
          <div className="py-6">
            <BeeLoader size="sm" label="Đang tải vật tư…" />
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {search.trim()
              ? "Không tìm thấy vật tư cùng đơn vị khớp từ khóa."
              : "Trại chưa có vật tư đang hoạt động nào cùng đơn vị với quy cách này."}
          </p>
        ) : (
          items.map(({ item, unitName, mappedTo }) => {
            const isCurrent =
              currentItem?.id === item.id ||
              (Boolean(variantId) && mappedTo?.variantId === variantId);
            const mappedElsewhere = Boolean(mappedTo && !isCurrent);
            const isSelected = selectedId === item.id && !mappedElsewhere;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={mappedElsewhere}
                onClick={() => !mappedElsewhere && setSelectedId(item.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors",
                  mappedElsewhere
                    ? "cursor-not-allowed bg-muted/30 opacity-60"
                    : isSelected
                      ? "cursor-pointer bg-primary/10 text-foreground"
                      : "cursor-pointer hover:bg-muted/60",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-muted-foreground">
                      {item.code}
                    </span>
                    <span className="truncate font-medium">{item.name}</span>
                    {isCurrent && <Badge variant="secondary">Đang gắn</Badge>}
                  </div>
                  {mappedElsewhere && mappedTo && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      Đã gắn: {mappedTo.productName} — {mappedTo.variantName}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {unitName}
                  </span>
                  <Check
                    className={cn(
                      "size-4 text-primary",
                      !isSelected && "invisible",
                    )}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {loading
            ? "Đang tìm…"
            : selectedLabel
              ? `Đã chọn: ${selectedLabel}`
              : total > 0
                ? `Hiển thị ${items.length}/${total} vật tư phù hợp — chọn 1 dòng`
                : "Chưa chọn vật tư"}
        </span>
        {!loading && items.length < total && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={loadingMore}
            onClick={() => void loadMore()}
          >
            Tải thêm ({items.length}/{total})
          </Button>
        )}
      </div>

      {itemError && (
        <p className="text-sm text-destructive" role="alert">
          {itemError}
        </p>
      )}
    </div>
  );
}
