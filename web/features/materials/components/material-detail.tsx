"use client";

import React from "react";
import Link from "next/link";
import type { MaterialDetail } from "../types/material";
import { Card, CardHeader, CardTitle, CardContent } from "@/shared/components/ui/card";
import { ItemQrButton } from "@/features/qr/item-qr-dialog";
import { Button } from "@/shared/components/ui/button";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";
import {
  ArrowLeft,
  Edit,
  ExternalLink,
  Layers,
  Scale,
  Boxes,
  ShieldAlert,
  Clock,
  Calendar,
  CalendarClock,
} from "lucide-react";
import {
  MaterialKindBadge,
  MaterialStatusBadge,
  MaterialTrackingBadge,
} from "./material-badges";

interface MaterialDetailViewProps {
  material: MaterialDetail;
  canWrite: boolean;
  onBack: () => void;
  onEdit: () => void;
}

function safeHref(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function MaterialDetailView({
  material,
  canWrite,
  onBack,
  onEdit,
}: MaterialDetailViewProps) {
  const { item, profile, categoryName, unitName, unitSymbol } = material;
  const imageHref = safeHref(item.imageUrl);
  const sourceHref = safeHref(item.sourceUrl);

  const formatDate = (isoString?: string | null) => {
    if (!isoString) return "—";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          aria-label="Quay lại danh sách vật tư"
          className="h-9 gap-1.5 px-3 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Quay lại danh sách vật tư</span>
        </Button>

        {/* Material title and actions */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-2xs sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="min-w-0 text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl">
                  {item.name}
                </h2>
                <MaterialStatusBadge status={item.status} size="medium" />
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                <span>Mã vật tư:</span>
                <span className="inline-flex items-center rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                  {item.code}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <Link
                href={`/inventory?itemId=${item.id}`}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-input bg-card px-3 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Xem tồn kho</span>
              </Link>
              <ItemQrButton itemId={item.id} />
              {canWrite && (
                <Button
                  size="sm"
                  onClick={onEdit}
                  className={`h-9 gap-1.5 text-xs font-semibold shadow-xs ${managementPrimaryActionClassName}`}
                >
                  <Edit className="size-3.5" aria-hidden="true" />
                  <span>Chỉnh sửa</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Metric Overview Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Layers className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
              Danh mục
            </p>
            <p className="mt-1 truncate text-sm font-bold text-foreground">{categoryName || "—"}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <Scale className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
              Đơn vị tính
            </p>
            <p className="mt-1 text-sm font-bold text-foreground">{unitName ? `${unitName} (${unitSymbol ?? "—"})` : "—"}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
          <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${item.trackingMode === "LOT" ? "bg-purple-500/10 text-purple-600 dark:text-purple-400" : "bg-muted/60 text-muted-foreground"}`}>
            {item.trackingMode === "LOT" ? <Layers className="size-4.5" aria-hidden="true" /> : <Boxes className="size-4.5" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
              Theo dõi
            </p>
            <div className="mt-1"><MaterialTrackingBadge mode={item.trackingMode} /></div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
              Tồn tối thiểu
            </p>
            <p className="mt-1 text-sm font-bold tabular-nums text-foreground">{item.minStockLevel ? `${item.minStockLevel} ${unitSymbol ?? ""}` : "0"}</p>
          </div>
        </div>
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Basic Information Card */}
        <Card className="rounded-xl border border-border bg-card shadow-2xs">
          <CardHeader className="border-b border-border bg-muted/20 px-5 py-4">
            <CardTitle className="text-sm font-semibold text-foreground">
              Thông tin cơ bản
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Nhận diện và phân loại của vật tư trong nông trại
            </p>
          </CardHeader>
          <CardContent className="p-5">
            <dl className="divide-y divide-border text-xs">
              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Mã vật tư</dt>
                <dd className="col-span-2 font-mono font-bold text-foreground">
                  {item.code}
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Tên vật tư</dt>
                <dd className="col-span-2 font-semibold text-foreground">
                  {item.name}
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Mã vạch (Barcode)</dt>
                <dd className="col-span-2 font-mono text-foreground">
                  {item.barcode || "—"}
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Trạng thái</dt>
                <dd className="col-span-2">
                  <MaterialStatusBadge status={item.status} />
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Mô tả</dt>
                <dd className="col-span-2 whitespace-pre-line text-foreground">
                  {item.description || "—"}
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Ảnh đính kèm</dt>
                <dd className="col-span-2">
                  {imageHref ? (
                    <a
                      href={imageHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                    >
                      <span>Xem hình ảnh</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>

              <div className="grid grid-cols-3 py-3">
                <dt className="font-medium text-muted-foreground">Nguồn / Nhà cung cấp</dt>
                <dd className="col-span-2">
                  {sourceHref ? (
                    <a
                      href={sourceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                    >
                      <span>Mở liên kết nguồn</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {/* Profile & Shelf Life Card */}
        <Card className="rounded-xl border border-border bg-card shadow-2xs">
          <CardHeader className="border-b border-border bg-muted/20 px-5 py-4">
            <CardTitle className="text-sm font-semibold text-foreground">
              Hồ sơ quản lý & Hạn dùng
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Chi tiết bảo quản, an toàn và theo dõi hạn sử dụng
            </p>
          </CardHeader>
          <CardContent className="p-5">
            {profile ? (
              <dl className="divide-y divide-border text-xs">
                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Loại vật tư</dt>
                  <dd className="col-span-2">
                    <MaterialKindBadge kind={profile.kind} />
                  </dd>
                </div>

                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Theo dõi hạn dùng</dt>
                  <dd className="col-span-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
                        profile.requiresExpiryTracking
                          ? "border-info/20 bg-info/10 text-info"
                          : "border-border bg-muted/40 text-muted-foreground"
                      }`}
                    >
                      <CalendarClock className="size-3 shrink-0" aria-hidden="true" />
                      {profile.requiresExpiryTracking
                        ? "Bắt buộc theo dõi hạn theo lô"
                        : "Không theo dõi hạn"}
                    </span>
                  </dd>
                </div>

                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Cảnh báo trước hạn</dt>
                  <dd className="col-span-2 text-foreground font-semibold tabular-nums">
                    {profile.expiryWarningDays} ngày
                  </dd>
                </div>

                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Hạn dùng tiêu chuẩn</dt>
                  <dd className="col-span-2 text-foreground tabular-nums">
                    {profile.defaultShelfLifeDays
                      ? `${profile.defaultShelfLifeDays} ngày`
                      : "—"}
                  </dd>
                </div>

                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Hướng dẫn bảo quản</dt>
                  <dd className="col-span-2 whitespace-pre-line text-foreground">
                    {profile.storageInstructions || "—"}
                  </dd>
                </div>

                <div className="grid grid-cols-3 py-3">
                  <dt className="font-medium text-muted-foreground">Lưu ý an toàn</dt>
                  <dd className="col-span-2 whitespace-pre-line text-foreground">
                    {profile.safetyNotes || "—"}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center">
                <p className="text-sm font-medium text-muted-foreground">
                  Chưa có hồ sơ bổ sung
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Vật tư này hiện chưa được thiết lập thông tin bảo quản và theo
                  dõi hạn sử dụng.
                </p>
                {canWrite && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={onEdit}
                    className="mt-3 text-xs"
                  >
                    + Thiết lập hồ sơ vật tư
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Metadata Audit Card */}
      <div className="rounded-xl border border-border bg-muted/20 px-5 py-3 text-xs text-muted-foreground shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-1.5">
            <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Ngày tạo: <span className="font-medium text-foreground">{formatDate(item.createdAt)}</span></span>
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Cập nhật lần cuối: <span className="font-medium text-foreground">{formatDate(item.updatedAt)}</span></span>
          </span>
        </div>
      </div>
    </div>
  );
}
