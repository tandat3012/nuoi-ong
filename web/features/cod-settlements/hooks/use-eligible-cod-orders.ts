"use client";

import { useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import {
  createCodSettlement,
  getEligibleCodOrders,
} from "../api/cod-settlements.api";
import {
  codSettlementErrorMessage,
  splitEligibleOrders,
  summarizeSelectedOrders,
} from "../cod-settlements.logic";
import type {
  CodSettlementDetail,
  EligibleCodOrdersResponse,
} from "../types/cod-settlement";

export function useEligibleCodOrders(farmId: string, revision: number) {
  const request = useAuthenticatedRequest();
  const pending = useRef(false);

  const [result, setResult] = useState<{
    key: string;
    data?: EligibleCodOrdersResponse;
    error?: string;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [settlementDate, setSettlementDate] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const key = `${farmId}:${revision}`;

  useEffect(() => {
    let cancelled = false;
    getEligibleCodOrders(request, farmId)
      .then(({ data: payload }) => {
        if (cancelled) return;
        setResult({ key, data: payload });
        setSelectedIds(new Set(payload.orders.map((order) => order.id)));
        setSettlementDate((current) => current || payload.todayDate);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setResult({ key, error: codSettlementErrorMessage(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, key]);

  const current = result?.key === key ? result : null;
  const data = current?.data ?? null;
  const orders = data?.orders ?? [];
  const { todayOrders, earlierOrders } = splitEligibleOrders(orders);
  const selectedSummary = summarizeSelectedOrders(orders, selectedIds);
  const allChecked = orders.length > 0 && selectedIds.size === orders.length;

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allChecked) setSelectedIds(new Set());
    else setSelectedIds(new Set(orders.map((order) => order.id)));
  }

  async function submit(): Promise<CodSettlementDetail | null> {
    if (pending.current) return null;
    if (!selectedSummary.count) {
      setSubmitError("Vui lòng chọn ít nhất một đơn COD để gửi kết toán.");
      return null;
    }
    pending.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const response = await createCodSettlement(request, farmId, {
        orderIds: [...selectedIds],
        settlementDate: settlementDate || undefined,
        note: note.trim() || undefined,
      });
      setNote("");
      return response.data;
    } catch (error) {
      setSubmitError(codSettlementErrorMessage(error));
      return null;
    } finally {
      pending.current = false;
      setIsSubmitting(false);
    }
  }

  return {
    isLoading: !current,
    loadError: current?.error ?? null,
    data,
    todayOrders,
    earlierOrders,
    selectedIds,
    selectedSummary,
    allChecked,
    settlementDate,
    setSettlementDate,
    note,
    setNote,
    isSubmitting,
    submitError,
    setSubmitError,
    toggleOne,
    toggleAll,
    submit,
  };
}

