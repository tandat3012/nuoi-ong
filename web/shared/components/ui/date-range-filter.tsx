"use client";

import { useState } from "react";
import { DateInput } from "./date-input";
import { Button } from "./button";

export function DateRangeFilter({
  onApply,
  layout = "default",
  initialRange,
}: {
  onApply: (range: { dateFrom: string; dateTo: string }) => void;
  layout?: "default" | "expanded" | "inline";
  initialRange?: { dateFrom: string; dateTo: string };
}) {
  const [dateFrom, setDateFrom] = useState(initialRange?.dateFrom ?? "");
  const [dateTo, setDateTo] = useState(initialRange?.dateTo ?? "");
  const invalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const wrapperClass =
    layout === "inline"
      ? "contents"
      : layout === "expanded"
        ? "w-full space-y-2"
        : "space-y-2";
  const controlsClass =
    layout === "inline"
      ? "contents"
      : layout === "expanded"
        ? "grid items-end gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
        : "flex flex-wrap items-end gap-2";
  const inputClass =
    layout === "expanded" || layout === "inline" ? "w-full" : "w-44";
  return (
    <div className={wrapperClass}>
      <div className={controlsClass}>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Từ ngày
          <DateInput
            value={dateFrom}
            onValueChange={setDateFrom}
            className={inputClass}
          />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Đến ngày
          <DateInput
            value={dateTo}
            onValueChange={setDateTo}
            className={inputClass}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          className={layout === "inline" ? "w-full xl:w-auto" : undefined}
          disabled={invalid}
          onClick={() => onApply({ dateFrom, dateTo })}
        >
          Lọc ngày
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={layout === "inline" ? "w-full xl:w-auto" : undefined}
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
        <p
          role="alert"
          className={`text-sm text-destructive ${layout === "inline" ? "col-span-full" : ""}`}
        >
          Từ ngày phải trước hoặc bằng đến ngày.
        </p>
      )}
    </div>
  );
}
