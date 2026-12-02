"use client";

import { useState } from "react";
import { DateInput } from "./date-input";
import { Button } from "./button";

export function DateRangeFilter({
  onApply,
  layout = "default",
}: {
  onApply: (range: { dateFrom: string; dateTo: string }) => void;
  layout?: "default" | "expanded";
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const invalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  return (
    <div className={layout === "expanded" ? "w-full space-y-2" : "space-y-2"}>
      <div className={layout === "expanded" ? "grid items-end gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]" : "flex flex-wrap items-end gap-2"}>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Từ ngày
          <DateInput
            value={dateFrom}
            onValueChange={setDateFrom}
            className={layout === "expanded" ? "w-full" : "w-44"}
          />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Đến ngày
          <DateInput
            value={dateTo}
            onValueChange={setDateTo}
            className={layout === "expanded" ? "w-full" : "w-44"}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={invalid}
          onClick={() => onApply({ dateFrom, dateTo })}
        >
          Lọc ngày
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setDateFrom("");
            setDateTo("");
            onApply({ dateFrom: "", dateTo: "" });
          }}
        >
          Xóa ngày
        </Button>
      </div>
      {invalid && (
        <p role="alert" className="text-sm text-destructive">
          Từ ngày phải trước hoặc bằng đến ngày.
        </p>
      )}
    </div>
  );
}
