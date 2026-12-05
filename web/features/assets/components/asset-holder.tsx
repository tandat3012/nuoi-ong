"use client";

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { getAssetHolder } from "../api/assets.api";
import { assetError } from "../asset.logic";
import type { AssetHolder } from "../types/asset";
import { BeeLoader } from "@/shared/components/ui/bee-loader";

export function AssetHolderCard({
  farmId,
  assetId,
  onConfirmReceipt,
}: {
  farmId: string;
  assetId: string;
  /** Set while the asset waits for its assignee to confirm receipt. */
  onConfirmReceipt?: (trigger: HTMLButtonElement) => void;
}) {
  const request = useAuthenticatedRequest();
  const { membership } = useFarmMembership();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    holder?: AssetHolder | null;
    error?: string;
  } | null>(null);
  useEffect(() => {
    let alive = true;
    void getAssetHolder(request, farmId, assetId)
      .then(({ data }) => {
        if (alive) setResult({ attempt, holder: data });
      })
      .catch((error) => {
        if (alive) setResult({ attempt, error: assetError(error).message });
      });
    return () => {
      alive = false;
    };
  }, [request, farmId, assetId, attempt]);
  const current = result?.attempt === attempt ? result : null;
  return (
    <section
      className="min-w-0 rounded-xl border bg-card p-4"
      aria-label="Người đang giữ tài sản"
    >
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
        <UserRound
          className="size-5 text-primary"
          aria-hidden="true"
        />
        Người đang giữ
      </h2>
      {!current ? (
        <BeeLoader label="Đang tải cấp phát…" size="sm" />
      ) : current.error ? (
        <ErrorAlert
          message={current.error}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      ) : current.holder ? (
        <div className="space-y-1 text-sm sm:text-base">
          <p className="font-medium break-words">{current.holder.memberName}</p>
          <p className="text-muted-foreground">
            Nhận ngày{" "}
            {new Date(current.holder.assignedAt).toLocaleString("vi-VN")}
          </p>
          {current.holder.expectedReturnAt && (
            <p className="text-muted-foreground">
              Dự kiến trả{" "}
              {new Date(current.holder.expectedReturnAt).toLocaleString(
                "vi-VN",
              )}
            </p>
          )}
          {current.holder.note && (
            <p className="whitespace-pre-wrap break-words">
              {current.holder.note}
            </p>
          )}
          {onConfirmReceipt &&
            current.holder.assignedToMemberId === membership?.memberId && (
              <Button
                className="mt-2"
                onClick={(event) => onConfirmReceipt(event.currentTarget)}
              >
                Tôi đã nhận tài sản
              </Button>
            )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground sm:text-base">
          Chưa có cấp phát đang hoạt động.
        </p>
      )}
    </section>
  );
}
