"use client";

import { useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest, useFarmMembership } from "@/features/auth";
import {
  cancelCodSettlement,
  confirmCodSettlement,
  getCodSettlement,
  rejectCodSettlement,
} from "../api/cod-settlements.api";
import {
  canCancelCodSettlement,
  canReviewCodSettlement,
  codSettlementErrorMessage,
} from "../cod-settlements.logic";
import type { CodSettlementDetail } from "../types/cod-settlement";

export function useCodSettlementDetail(
  farmId: string,
  settlementId: string,
  onChanged: () => void,
) {
  const request = useAuthenticatedRequest();
  const {
    membership,
    canApproveCodSettlements,
    canManageFarm,
    canManageStore,
  } = useFarmMembership();
  const pending = useRef(false);

  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    detail?: CodSettlementDetail;
    error?: string;
  } | null>(null);
  const [actionDetail, setActionDetail] = useState<CodSettlementDetail | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const key = `${farmId}:${settlementId}:${reloadCount}`;

  useEffect(() => {
    let cancelled = false;
    getCodSettlement(request, farmId, settlementId)
      .then(({ data }) => {
        if (cancelled) return;
        setActionDetail(null);
        setResult({ key, detail: data });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setResult({ key, error: codSettlementErrorMessage(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, settlementId, key]);

  const current = result?.key === key ? result : null;
  const detail =
    actionDetail?.id === settlementId ? actionDetail : (current?.detail ?? null);
  const loadError = current?.error ?? null;

  const canReviewThis = detail
    ? canReviewCodSettlement(detail, {
        memberId: membership?.memberId,
        canApprove: canApproveCodSettlements,
        isFarmAdmin: canManageFarm,
      })
    : false;
  const canCancelThis = detail
    ? canCancelCodSettlement(detail, { memberId: membership?.memberId })
    : false;

  async function runMutation(
    fn: () => Promise<{ data: CodSettlementDetail }>,
  ): Promise<boolean> {
    if (pending.current || !detail) return false;
    pending.current = true;
    setIsBusy(true);
    setActionError(null);
    try {
      const { data } = await fn();
      setActionDetail(data);
      onChanged();
      return true;
    } catch (error) {
      setActionError(codSettlementErrorMessage(error));
      return false;
    } finally {
      pending.current = false;
      setIsBusy(false);
    }
  }

  return {
    detail,
    isLoading: !current && !detail,
    loadError,
    actionError,
    setActionError,
    isBusy,
    canReviewThis,
    canCancelThis,
    canManageStore,
    reload: () => setReloadCount((value) => value + 1),
    confirm: () =>
      runMutation(() => confirmCodSettlement(request, farmId, detail!.id)),
    reject: (reason: string) =>
      runMutation(() =>
        rejectCodSettlement(request, farmId, detail!.id, reason),
      ),
    cancel: () =>
      runMutation(() => cancelCodSettlement(request, farmId, detail!.id)),
  };
}

