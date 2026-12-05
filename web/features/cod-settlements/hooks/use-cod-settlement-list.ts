"use client";

import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { getCodSettlements } from "../api/cod-settlements.api";
import { codSettlementErrorMessage } from "../cod-settlements.logic";
import type {
  CodSettlementFilters,
  CodSettlementSummary,
} from "../types/cod-settlement";

export function useCodSettlementList(
  farmId: string,
  mode: "mine" | "review",
  revision: number,
) {
  const request = useAuthenticatedRequest();
  const [filters, setFilters] = useState<CodSettlementFilters>({
    page: 1,
    pageSize: 20,
    status: mode === "review" ? "PENDING_APPROVAL" : undefined,
    scope: mode === "mine" ? "mine" : "all",
  });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    response?: PaginatedResponse<CodSettlementSummary>;
    error?: string;
  } | null>(null);

  const key = JSON.stringify({ farmId, filters, revision, attempt });

  useEffect(() => {
    let cancelled = false;
    void getCodSettlements(request, farmId, filters)
      .then((response) => {
        if (cancelled) return;
        if (filters.page > Math.max(1, response.page.totalPages)) {
          setFilters((current) => ({
            ...current,
            page: Math.max(1, response.page.totalPages),
          }));
          return;
        }
        setResult({ key, response });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setResult({ key, error: codSettlementErrorMessage(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, farmId, filters, key]);

  const current = result?.key === key ? result : null;

  return {
    filters,
    isLoading: !current,
    response: current?.response ?? null,
    error: current?.error ?? null,
    updateFilters: (patch: Partial<CodSettlementFilters>) =>
      setFilters((previous) => ({ ...previous, ...patch, page: 1 })),
    changePage: (page: number) =>
      setFilters((previous) => ({ ...previous, page })),
    reload: () => setAttempt((value) => value + 1),
  };
}

