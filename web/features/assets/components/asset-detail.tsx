"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Layers3,
  MapPin,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import { getWarehouseById } from "@/features/warehouses/api/warehouses.api";
import { AssetRequestDialog } from "@/features/requests";
import { assetRequestActions } from "@/features/requests/requests.logic";
import type { RequestType } from "@/features/requests/types/request";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { getAsset, getAssetByCode } from "../api/assets.api";
import {
  assetError,
  canReturnAsset,
  formatAssetDate,
  formatAssetPrice,
  validAssetIdentity,
  canWriteAssets,
  assetActions,
} from "../asset.logic";
import { type AssetView } from "../types/asset";
import { AssetStatusBadge } from "./asset-status-badge";
import { AssetReturnDialog } from "./asset-return-dialog";
import { AssetEditor } from "./asset-editor";
import {
  AssetActionDialog,
  ASSET_ACTION_LABELS,
  type AssetActionKind,
} from "./asset-action-dialog";
import { AssetHistory } from "./asset-history";
import { AssetHolderCard } from "./asset-holder";
import { AssetLabelDialog } from "./asset-label-dialog";
import { BeeLoader } from "@/shared/components/ui/bee-loader";

export function AssetDetail({
  farmId,
  identity,
  byCode,
  roles,
  initialTransfer,
}: {
  farmId: string;
  identity: string;
  byCode: boolean;
  roles: readonly string[];
  initialTransfer?: { warehouse: { id: string; label: string } };
}) {
  const router = useRouter();
  const request = useAuthenticatedRequest();
  const [attempt, setAttempt] = useState(0);
  const [returnOpen, setReturnOpen] = useState(false);
  // Start-use opened by the assignee from the holder card, not recorded for them.
  const [selfReceipt, setSelfReceipt] = useState(false);
  const [success, setSuccess] = useState(false);
  const [requestType, setRequestType] = useState<RequestType | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSuccess, setRequestSuccess] = useState<RequestType | null>(
    null,
  );
  const [action, setAction] = useState<
    AssetActionKind | "edit" | "label" | null
  >(null);
  const [returnError, setReturnError] = useState<ReturnType<
    typeof assetError
  > | null>(null);
  const returnTrigger = useRef<HTMLButtonElement>(null);
  const refreshTrigger = useRef<HTMLButtonElement>(null);
  const operationTrigger = useRef<HTMLButtonElement | null>(null);
  const initialTransferOpened = useRef(false);
  const [result, setResult] = useState<{
    attempt: number;
    view?: AssetView;
    error?: string;
  } | null>(null);
  const [warehouse, setWarehouse] = useState<{
    id: string;
    attempt: number;
    label?: string;
    error?: string;
  } | null>(null);
  const valid = validAssetIdentity(identity, byCode);
  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    void (
      byCode
        ? getAssetByCode(request, farmId, identity)
        : getAsset(request, farmId, identity)
    )
      .then(({ data }) => {
        if (!cancelled) setResult({ attempt, view: data });
      })
      .catch((error) => {
        if (!cancelled)
          setResult({ attempt, error: assetError(error).message });
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, identity, byCode, attempt, valid]);
  const current = result?.attempt === attempt ? result : null;
  const warehouseId = current?.view?.locationWarehouseId;
  useEffect(() => {
    if (!warehouseId) return;
    let cancelled = false;
    void getWarehouseById(request, warehouseId, farmId)
      .then(({ data }) => {
        if (!cancelled)
          setWarehouse({
            id: warehouseId,
            attempt,
            label: `${data.code} — ${data.name}`,
          });
      })
      .catch((error) => {
        if (!cancelled)
          setWarehouse({
            id: warehouseId,
            attempt,
            error: assetError(error).message,
          });
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, warehouseId, attempt]);
  const currentWarehouse =
    warehouse && warehouse.id === warehouseId && warehouse.attempt === attempt
      ? warehouse
      : null;
  const reload = () => {
    setRequestType(null);
    setReturnOpen(false);
    setAction(null);
    setReturnError(null);
    setAttempt((value) => value + 1);
  };
  const view = current?.view;
  const asset = view?.asset;
  const writable = canWriteAssets(roles);
  useEffect(() => {
    const availableActions: readonly string[] = asset ? assetActions(asset.status) : [];
    if (
      !initialTransfer ||
      !asset ||
      !writable ||
      initialTransferOpened.current ||
      !availableActions.includes("transfer")
    ) return;
    initialTransferOpened.current = true;
    setAction("transfer");
    const params = new URLSearchParams(window.location.search);
    params.delete("startTransfer");
    params.delete("transferWarehouseId");
    params.delete("transferWarehouseLabel");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
  }, [initialTransfer, asset, writable]);
  if (!valid)
    return (
      <div className="space-y-4">
        <Link href="/assets" className="text-primary underline">
          Về danh sách tài sản
        </Link>
        <ErrorAlert
          message={
            byCode
              ? "Mã tài sản phải có từ 1 đến 100 ký tự và không được chỉ có khoảng trắng."
              : "ID tài sản không hợp lệ."
          }
        />
      </div>
    );
  const canScheduleMaintenance = roles.some((role) =>
    ["ADMIN", "FARM_OWNER", "WAREHOUSE_MANAGER", "MAINTENANCE_STAFF"].includes(
      role,
    ),
  );
  const requestActions = assetRequestActions(roles, asset?.status ?? "");
  const feedback = {
    error: returnError,
    onError: setReturnError,
    onClose: () => setAction(null),
    onCloseFocus: () => {
      if (
        operationTrigger.current?.isConnected &&
        !operationTrigger.current.disabled
      )
        operationTrigger.current.focus();
      else refreshTrigger.current?.focus();
    },
    onReload: reload,
    onSaved: () => {
      setSuccess(true);
      reload();
    },
    onUnavailable: (error: string) => {
      setAction(null);
      setResult({ attempt, error });
    },
  };
  return (
    <div className="min-w-0 space-y-6">
      <Button
        variant="outline"
        onClick={() => router.push("/assets")}
        className="h-9 w-fit gap-2 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Về danh sách tài sản
      </Button>
      <header className="flex min-w-0 flex-col gap-4 rounded-xl border border-primary/40 bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <FileText
            className="size-8 shrink-0 text-primary sm:size-9"
            aria-hidden="true"
          />
          <h1 className="min-w-0 break-all text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {asset?.assetCode ?? "Chi tiết tài sản"}
          </h1>
          {asset && <AssetStatusBadge status={asset.status} size="medium" />}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            ref={refreshTrigger}
            variant="outline"
            onClick={reload}
            disabled={!current}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Tải lại tài sản
          </Button>
          {asset && canReturnAsset(roles, asset.status) && (
            <Button
              ref={returnTrigger}
              disabled={returnError?.reloadRequired}
              onClick={() => setReturnOpen(true)}
            >
              Trả về kho
            </Button>
          )}
        </div>
      </header>
      {success && (
        <p role="status" className="rounded-lg border bg-muted p-4 text-sm">
          Đã ghi nhận thao tác. Thông tin được tải lại từ hệ thống.
        </p>
      )}
      {requestSuccess && (
        <p role="status" className="rounded-lg border bg-muted p-4 text-sm">
          Đã gửi yêu cầu{" "}
          {requestSuccess === "maintenance" ? "bảo trì" : "chuyển tài sản"}.{" "}
          <Link
            href={`/requests?type=${requestSuccess}`}
            className="text-primary underline"
          >
            Xem yêu cầu
          </Link>
        </p>
      )}
      {requestError && <ErrorAlert message={requestError} />}
      {returnError?.reloadRequired && !returnOpen && (
        <ErrorAlert
          message={returnError.message}
          onRetry={reload}
          retryLabel="Tải lại tài sản"
        />
      )}
      {!current ? (
        <BeeLoader label="Đang tải tài sản…" />
      ) : current.error ? (
        <ErrorAlert message={current.error} onRetry={reload} />
      ) : (
        asset &&
        view && (
          <>
            <section
              className="flex flex-wrap gap-2 rounded-xl border bg-card p-4"
              aria-label="Thao tác tài sản"
            >
              <Button
                variant="outline"
                onClick={(event) => {
                  operationTrigger.current = event.currentTarget;
                  setAction("label");
                }}
              >
                Nhãn QR / in
              </Button>
              {writable && (
                <Button
                  variant="outline"
                  disabled={returnError?.reloadRequired}
                  onClick={(event) => {
                    operationTrigger.current = event.currentTarget;
                    setAction("edit");
                  }}
                >
                  Sửa thông tin
                </Button>
              )}
              {(writable || canScheduleMaintenance) &&
                assetActions(asset.status)
                  .filter((value) => writable || value === "maintenance")
                  .map((value) => (
                    <Button
                      key={value}
                      variant="outline"
                      disabled={returnError?.reloadRequired}
                      onClick={(event) => {
                        operationTrigger.current = event.currentTarget;
                        setSelfReceipt(false);
                        setAction(value);
                      }}
                    >
                      {ASSET_ACTION_LABELS[value]}
                    </Button>
                  ))}
              {requestActions.maintenance && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setRequestSuccess(null);
                    setRequestType("maintenance");
                  }}
                >
                  Báo cần sửa
                </Button>
              )}
              {requestActions.transfer && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setRequestSuccess(null);
                    setRequestType("transfer");
                  }}
                >
                  Yêu cầu chuyển
                </Button>
              )}
            </section>
            {(view.latestMaintenanceStatus === "FAILED" ||
              view.maintenanceRetryEligible) && (
              <div
                role="status"
                className="rounded border border-amber-600 p-4"
              >
                <p>
                  Bảo trì không thành công. Thiết bị chưa được cấp phát hoặc sử
                  dụng.
                </p>
                {view.maintenanceRetryEligible && canScheduleMaintenance && (
                  <Button
                    variant="outline"
                    onClick={() => setAction("maintenance")}
                  >
                    Lập lịch bảo trì lại
                  </Button>
                )}
                {/* Received back after a failed repair: retire straight from here (AC28). */}
                {view.maintenanceRetryEligible && writable && (
                  <Button
                    variant="outline"
                    className="ml-2"
                    onClick={(event) => {
                      operationTrigger.current = event.currentTarget;
                      setAction("retire");
                    }}
                  >
                    Ngừng sử dụng
                  </Button>
                )}
              </div>
            )}
            <section aria-label="Thông tin tài sản" className="space-y-3">
              <div className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 md:grid-cols-3">
                <AssetQuickFact
                  icon={MapPin}
                  label="Vị trí hiện tại"
                  value={
                    [view.locationCode, view.locationName]
                      .filter(Boolean)
                      .join(" — ") || "Chưa ghi nhận vị trí"
                  }
                />
                <AssetQuickFact
                  icon={Warehouse}
                  label="Kho hiện tại"
                  value={
                    warehouseId
                      ? (currentWarehouse?.label ??
                        (currentWarehouse?.error
                          ? "Không tải được tên kho"
                          : "Đang tải tên kho…"))
                      : "Chưa ghi nhận kho"
                  }
                />
                <AssetQuickFact
                  icon={Layers3}
                  label="Vật tư (liên kết)"
                  value={`${view.itemCode} — ${view.itemName}`}
                />
              </div>

              <div className="rounded-xl border bg-card p-3 sm:p-4">
                <div className="grid gap-4 xl:grid-cols-3">
                  <AssetDetailGroup
                    icon={Tag}
                    title="Thông tin tài sản"
                    fields={[
                      ["Mã tài sản", asset.assetCode],
                      ["Serial", asset.serialNumber || "—"],
                      ["Giá mua", formatAssetPrice(asset.purchasePrice)],
                    ]}
                  />
                  <AssetDetailGroup
                    icon={ShoppingCart}
                    title="Mua & giá trị"
                    className="xl:border-l xl:border-border xl:pl-4"
                    fields={[
                      ["Ngày mua", formatAssetDate(asset.purchaseDate)],
                      [
                        "Ngày tạo",
                        new Date(asset.createdAt).toLocaleString("vi-VN"),
                      ],
                      [
                        "Cập nhật lần cuối",
                        new Date(asset.updatedAt).toLocaleString("vi-VN"),
                      ],
                    ]}
                  />
                  <AssetDetailGroup
                    icon={ShieldCheck}
                    title="Bảo hành & bảo trì"
                    className="xl:border-l xl:border-border xl:pl-4"
                    fields={[
                      [
                        "Hết hạn bảo hành",
                        formatAssetDate(asset.warrantyExpiryDate),
                      ],
                      [
                        "Bảo trì gần nhất",
                        formatAssetDate(asset.lastMaintenanceDate),
                      ],
                      [
                        "Bảo trì tiếp theo",
                        formatAssetDate(asset.nextMaintenanceDate),
                      ],
                    ]}
                  />
                </div>
                <div className="mt-4 flex min-w-0 gap-3 rounded-lg bg-muted/60 px-3 py-3 sm:px-4">
                  <FileText
                    className="mt-0.5 size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 sm:flex sm:items-baseline sm:gap-4">
                    <p className="shrink-0 text-sm font-semibold">Ghi chú</p>
                    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground sm:text-foreground">
                      {asset.note || "—"}
                    </p>
                  </div>
                </div>
              </div>
            </section>
            {currentWarehouse?.error && (
              <ErrorAlert message={currentWarehouse.error} onRetry={reload} />
            )}
            <AssetHolderCard
              key={`holder:${attempt}`}
              farmId={farmId}
              assetId={asset.id}
              onConfirmReceipt={
                asset.status === "ASSIGNED" && !returnError?.reloadRequired
                  ? (trigger) => {
                      operationTrigger.current = trigger;
                      setSelfReceipt(true);
                      setAction("start-use");
                    }
                  : undefined
              }
            />
            <AssetHistory
              key={`history:${attempt}`}
              farmId={farmId}
              assetId={asset.id}
              writable={writable}
              {...feedback}
            />
            {requestType && requestActions[requestType] && (
              <AssetRequestDialog
                farmId={farmId}
                asset={asset}
                type={requestType}
                onClose={() => setRequestType(null)}
                onReload={reload}
                onError={setRequestError}
                onSent={() => setRequestSuccess(requestType)}
              />
            )}
            {action === "edit" && (
              <AssetEditor farmId={farmId} asset={asset} {...feedback} />
            )}
            {action === "label" && (
              <AssetLabelDialog
                farmId={farmId}
                asset={asset}
                onClose={() => setAction(null)}
                onCloseFocus={feedback.onCloseFocus}
              />
            )}
            {action && action !== "edit" && action !== "label" && (
              <AssetActionDialog
                key={action}
                farmId={farmId}
                asset={asset}
                action={action}
                selfReceipt={selfReceipt}
                initialWarehouse={action === "transfer" ? initialTransfer?.warehouse : undefined}
                {...feedback}
              />
            )}
            {returnOpen && canReturnAsset(roles, asset.status) && (
              <AssetReturnDialog
                farmId={farmId}
                asset={asset}
                onClose={() => setReturnOpen(false)}
                error={returnError}
                onError={setReturnError}
                onCloseFocus={() => {
                  if (returnTrigger.current && !returnTrigger.current.disabled)
                    returnTrigger.current.focus();
                  else refreshTrigger.current?.focus();
                }}
                onUnavailable={(error) => {
                  setReturnOpen(false);
                  setResult({ attempt, error });
                }}
                onReload={reload}
                onReturned={() => {
                  setSuccess(true);
                  reload();
                }}
              />
            )}
          </>
        )
      )}
    </div>
  );
}

function AssetQuickFact({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-1 py-1 md:border-r md:border-border md:px-3 md:last:border-r-0">
      <Icon className="size-6 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="break-words text-sm font-medium sm:text-base">{value}</p>
      </div>
    </div>
  );
}

function AssetDetailGroup({
  icon: Icon,
  title,
  fields,
  className,
}: {
  icon: LucideIcon;
  title: string;
  fields: [string, string][];
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-lg bg-muted/35 p-3 xl:bg-transparent xl:p-0 ${className ?? ""}`}
    >
      <h2 className="mb-2 flex items-center gap-2 rounded-md bg-primary/5 px-2.5 py-2 text-base font-semibold text-foreground">
        <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
        {title}
      </h2>
      <dl className="divide-y divide-border/70 px-1 xl:px-2">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid min-w-0 grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3 py-2"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm font-medium text-foreground">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
