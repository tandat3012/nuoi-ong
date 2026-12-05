"use client";

import { useEffect, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { useAuthContext, useAuthenticatedRequest } from "@/features/auth";
import { getWarehouses } from "@/features/warehouses/api/warehouses.api";
import type { Warehouse } from "@/features/warehouses/types/warehouse";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Select } from "@/shared/components/ui/select";
import { getStoreSettings, saveStoreSettings } from "../api/store-admin.api";
import { storeAdminError, storeRegionLabels } from "../store-admin.logic";
import type { StoreRegion, StoreSettings } from "../types/store-admin";

const regions = Object.keys(storeRegionLabels) as StoreRegion[];

/** The farm's own sales warehouse and served regions; owners and admins only. */
export function StoreSalesSettings({ farmId }: { farmId: string }) {
  const request = useAuthenticatedRequest();
  // storeFarmIds in /auth/me gates the order, payment and report screens.
  const { refresh } = useAuthContext();
  const [settings, setSettings] = useState<StoreSettings>();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [salesWarehouseId, setSalesWarehouseId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getStoreSettings(request, farmId),
      getWarehouses(request, {
        farmId,
        status: "ACTIVE",
        page: 1,
        pageSize: 100,
      }),
    ])
      .then(([settingsResponse, warehouseResponse]) => {
        if (cancelled) return;
        setSettings(settingsResponse.data);
        setWarehouses(warehouseResponse.data);
        setSalesWarehouseId(settingsResponse.data.salesWarehouse?.id ?? "");
      })
      .catch((failure) => !cancelled && setError(storeAdminError(failure)));
    return () => {
      cancelled = true;
    };
  }, [request, farmId]);

  if (!settings) return error ? <ErrorAlert message={error} /> : null;

  const submit = async (data: FormData) => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const response = await saveStoreSettings(request, farmId, {
        salesWarehouseId: String(data.get("salesWarehouseId")) || undefined,
        salesEnabled: data.get("salesEnabled") === "on",
        regions: data.getAll("regions").map(String) as StoreRegion[],
      });
      setSettings(response.data);
      setSalesWarehouseId(response.data.salesWarehouse?.id ?? "");
      setSaved(true);
      refresh();
    } catch (failure) {
      setError(storeAdminError(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      action={submit}
      className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
      key={JSON.stringify(settings)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-foreground">1. Cấu hình bán hàng online</h3>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          Trạng thái bán:
          <Badge variant={settings.salesEnabled ? "success" : "outline"}>
            {settings.salesEnabled ? "Đang bán online" : "Chưa bán online"}
          </Badge>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-8">
            <label className="block space-y-1.5 text-sm">
              <span className="font-semibold">Kho bán hàng</span>
              <span className="block text-xs text-muted-foreground sm:text-sm">
                Kho đang lưu: {settings.salesWarehouse
                  ? `${settings.salesWarehouse.code} — ${settings.salesWarehouse.name}`
                  : "Chưa chọn"}.
              </span>
              <Select
                name="salesWarehouseId"
                value={salesWarehouseId}
                disabled={saved}
                onChange={(event) => setSalesWarehouseId(event.target.value)}
              >
                <option value="">Chưa chọn</option>
                {settings.salesWarehouse && !warehouses.some(({ id }) => id === settings.salesWarehouse?.id) && (
                  <option value={settings.salesWarehouse.id}>
                    {settings.salesWarehouse.code} — {settings.salesWarehouse.name}
                    {settings.salesWarehouse.status !== "ACTIVE" && " (không hoạt động)"}
                  </option>
                )}
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code} — {warehouse.name}
                  </option>
                ))}
              </Select>
            </label>
            <fieldset className="space-y-1.5 text-sm">
              <legend className="font-semibold">Miền phục vụ</legend>
              <p className="text-xs text-muted-foreground sm:text-sm">Chọn khu vực nhận đơn online.</p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {regions.map((region) => (
                  <label key={region} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/5">
                    <input
                      type="checkbox"
                      name="regions"
                      value={region}
                      defaultChecked={settings.regions.includes(region)}
                      disabled={saved}
                      className="size-4 accent-primary"
                    />
                    {storeRegionLabels[region]}
                  </label>
                ))}
              </div>
            </fieldset>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
          <span>Bật bán online</span>
          <input
            type="checkbox"
            name="salesEnabled"
            role="switch"
            defaultChecked={settings.salesEnabled}
            disabled={saved}
            className="peer sr-only"
          />
          <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-muted-foreground/40 transition-colors peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
        </label>
        <span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Cần chọn kho bán hàng và ít nhất một miền phục vụ.</p>
        {saved ? (
          <>
            <span role="status" className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
              <Check className="size-4" aria-hidden="true" />
              Cấu hình đã được lưu
            </span>
            <Button type="button" variant="outline" className="ml-auto" onClick={() => setSaved(false)}>
              <Pencil className="size-4" aria-hidden="true" />
              Chỉnh sửa cấu hình
            </Button>
          </>
        ) : (
          <Button type="submit" isLoading={saving} className="ml-auto">Lưu cấu hình</Button>
        )}
      </div>
      {error && <div className="mt-4"><ErrorAlert message={error} /></div>}
    </form>
  );
}
