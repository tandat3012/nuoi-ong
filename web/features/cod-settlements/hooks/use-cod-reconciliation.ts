"use client";

import { useMemo, useState } from "react";
import {
  type CodCheckFilter,
  filterSettlementOrders,
  summarizeReconciliation,
} from "../cod-settlements.logic";
import type { CodSettlementOrderItem } from "../types/cod-settlement";

export function useCodReconciliation(
  orders: readonly CodSettlementOrderItem[],
) {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [checkFilter, setCheckFilter] = useState<CodCheckFilter>("all");

  const summary = useMemo(
    () => summarizeReconciliation(orders, checkedIds),
    [orders, checkedIds],
  );

  const filteredOrders = useMemo(
    () => filterSettlementOrders(orders, searchQuery, checkFilter, checkedIds),
    [orders, searchQuery, checkFilter, checkedIds],
  );

  const visibleCheckedCount = useMemo(() => {
    let count = 0;
    for (const order of filteredOrders) {
      if (checkedIds.has(order.id)) count += 1;
    }
    return count;
  }, [filteredOrders, checkedIds]);

  const allVisibleChecked =
    filteredOrders.length > 0 && visibleCheckedCount === filteredOrders.length;
  const someVisibleChecked = visibleCheckedCount > 0 && !allVisibleChecked;

  function toggleOrder(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        for (const order of filteredOrders) next.delete(order.id);
      } else {
        for (const order of filteredOrders) next.add(order.id);
      }
      return next;
    });
  }

  return {
    checkedIds,
    searchQuery,
    setSearchQuery,
    checkFilter,
    setCheckFilter,
    summary,
    filteredOrders,
    allVisibleChecked,
    someVisibleChecked,
    toggleOrder,
    toggleAllVisible,
  };
}

