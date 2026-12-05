"use client";

import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import {
  getStoreShippingFees,
  type StoreShippingFees,
} from "@/features/commerce/orders/shipping-fees.api";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { FieldError } from "@/shared/components/ui/field-error";
import { Input } from "@/shared/components/ui/input";
import { formatVndCurrency } from "@/shared/lib/currency";
import { saveStoreShippingFees } from "../api/store-admin.api";
import {
  isVndAmount,
  storeAdminError,
  storeRegionLabels,
} from "../store-admin.logic";
import type { StoreRegion } from "../types/store-admin";

const regions = Object.keys(storeRegionLabels) as StoreRegion[];

/** Store-wide delivery fee per region; everyone on the page sees it, only ADMIN edits (D09). */
export function StoreShippingFeesCard({
  farmId,
  canEdit,
}: {
  farmId: string;
  canEdit: boolean;
}) {
  const request = useAuthenticatedRequest();
  const [fees, setFees] = useState<StoreShippingFees>();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<StoreRegion, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getStoreShippingFees()
      .then((data) => !cancelled && setFees(data))
      .catch(() => !cancelled && setError("Không tải được phí giao hàng."));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!fees) return error ? <ErrorAlert message={error} /> : null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = Object.fromEntries(
      regions.map((region) => [region, String(data.get(region) ?? "").trim()]),
    ) as StoreShippingFees;
    const nextErrors: Partial<Record<StoreRegion, string>> = {};
    for (const region of regions) {
      if (!input[region]) {
        nextErrors[region] = "Vui lòng nhập phí giao hàng.";
      } else if (!isVndAmount(input[region])) {
        nextErrors[region] = "Phí giao hàng phải là số tiền VNĐ nguyên, không âm.";
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(null);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      setFees((await saveStoreShippingFees(request, farmId, input)).data);
      setSaved(true);
    } catch (failure) {
      setError(storeAdminError(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5" key={JSON.stringify(fees)}>
      <h3 className="text-lg font-bold text-foreground">2. Phí giao hàng theo miền</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Dùng chung cho mọi trại. Phí được cộng vào tổng đơn lúc khách đặt; đơn đã đặt giữ nguyên phí cũ. Chỉ quản trị viên (ADMIN) được sửa.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-3">
            {regions.map((region) => (
              <label key={region} className="block min-w-0 space-y-1 text-sm">
                <span className="font-semibold">{storeRegionLabels[region]}</span>
                {canEdit ? (
                  <span className="relative block">
                    <Input
                      name={region}
                      inputMode="numeric"
                      required
                      hasError={!!fieldErrors[region]}
                      defaultValue={fees[region]}
                      onChange={() => {
                        if (fieldErrors[region]) {
                          setFieldErrors((prev) => ({ ...prev, [region]: undefined }));
                        }
                      }}
                      aria-describedby={`fee-${region}`}
                      className="pr-8"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">₫</span>
                  </span>
                ) : null}
                <FieldError message={fieldErrors[region]} />
                <span
                  id={`fee-${region}`}
                  className={canEdit ? "sr-only" : "block rounded-md border border-border bg-muted/30 px-3 py-2.5 font-medium"}
                >
                  {canEdit ? "Đang áp dụng: " : ""}{formatVndCurrency(Number(fees[region]))}
                </span>
              </label>
            ))}
        </div>
        {canEdit && <Button type="submit" isLoading={saving}>Lưu phí giao hàng</Button>}
      </div>
      {saved && <span role="status" className="mt-2 block text-sm text-emerald-700">Đã lưu.</span>}
      {error && <div className="mt-4"><ErrorAlert message={error} /></div>}
    </form>
  );
}
