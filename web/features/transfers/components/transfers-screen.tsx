"use client";

import Link from "next/link";
import { startTransition, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import {
  useAuthenticatedRequest,
  useAuthContext,
  useFarmMembership,
} from "@/features/auth";
import { ApiError } from "@/shared/api/client";
import { validationErrorMessage } from "@/shared/api/validation-error";
import { PageHeader } from "@/shared/components/ui/page-header";
import type { PaginatedResponse } from "@/shared/api/contracts";
import { Select } from "@/shared/components/ui/select";
import { Input } from "@/shared/components/ui/input";
import { FieldError } from "@/shared/components/ui/field-error";
import { Button } from "@/shared/components/ui/button";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";
import { WarehouseLotSelect } from "@/features/inventory";
import {
  canCreateRestock,
  isSalesRestockOnly,
  StockDocumentLines,
  StockDocumentReview,
  StockDocumentActionPanel,
  stockDocumentActions,
  useStockDocumentLock,
  useStockDocumentQuery,
  DOCUMENT_CODE_HINT,
  documentCodeLabel,
  isFarmOwner,
  numberingDraft,
  numberingOptionsError,
  numberingOptionsPayload,
  NumberingOptionsFields,
} from "@/features/stock-documents";
import { shouldReloadAfterFailure } from "@/features/stock-documents/stock-document.logic";
import { useNotificationRefresh } from "@/features/notifications";
import { BeeLoader } from "@/shared/components/ui/bee-loader";
import { DateRangeFilter } from "@/shared/components/ui/date-range-filter";
import { StockDocumentStatusBadge } from "@/features/stock-documents/stock-document-status-badge";
import { canReceiveTransfer, canResolveTransfer } from "../transfer-receive.logic";
import { TransferReceivePanel } from "./transfer-receive-panel";
import { TransferResolvePanel } from "./transfer-resolve-panel";
import { TransferSummaryBar } from "./transfer-summary-bar";
import {
  Plus,
  X,
  Search,
  RefreshCw,
  RotateCcw,
  ArrowRight,
  Truck,
  Check,
  PackageCheck,
  AlertTriangle,
  Info,
  ArrowLeft,
  CalendarDays,
  Warehouse as WarehouseIcon,
  ArrowLeftRight,
} from "lucide-react";

type Warehouse = { id: string; code: string; name: string };
type Item = {
  id: string;
  code: string;
  name: string;
  trackingMode: "QUANTITY" | "LOT" | "ASSET";
};
type Transfer = {
  id: string;
  transferCode: string | null;
  externalReference?: string | null;
  requestedCode?: string | null;
  fromWarehouseId: string;
  toWarehouseId: string;
  transferDate: string;
  status:
    | "DRAFT"
    | "PENDING_APPROVAL"
    | "IN_TRANSIT"
    | "DISCREPANCY"
    | "CONFIRMED"
    | "REJECTED"
    | "CANCELLED";
  note: string | null;
  createdByMemberId: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
};
type TransferResponse = {
  transfer: Transfer;
  items: Array<{ id: string; itemId: string; quantity: string }>;
};

const STATUS_LABELS: Record<Transfer["status"], string> = {
  DRAFT: "Bản nháp",
  PENDING_APPROVAL: "Chờ duyệt",
  IN_TRANSIT: "Đang chuyển",
  DISCREPANCY: "Nhận thiếu, chờ xử lý",
  CONFIRMED: "Đã nhận hàng",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

const warehouseName = (warehouses: Warehouse[], id: string) =>
  warehouses.find((warehouse) => warehouse.id === id)?.name ?? id;
const warehouseCode = (warehouses: Warehouse[], id: string) =>
  warehouses.find((warehouse) => warehouse.id === id)?.code ?? id;

function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "Có lỗi xảy ra, vui lòng thử lại.";
  const details = error.details as { message?: string | string[] } | undefined;
  const message = Array.isArray(details?.message)
    ? details.message.join(", ")
    : (details?.message ?? error.message);
  const validation = validationErrorMessage(error);
  if (validation) return validation;
  if (/source.*destination|fromWarehouseId.*toWarehouseId|same warehouse|different warehouses/i.test(message))
    return "Kho nguồn và kho nhận phải là hai kho khác nhau.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này trong trang trại.";
  if (error.status === 404) return "Kho, vật tư hoặc phiếu điều chuyển không còn khả dụng. Hãy tải lại dữ liệu.";
  if (error.status === 409) {
    if (/quantity|stock|available/i.test(message)) return "Tồn kho không đủ cho số lượng này. Hãy tải lại tồn kho và nhập số lượng nhỏ hơn.";
    if (/same|different|source.*destination|fromWarehouseId.*toWarehouseId/i.test(message)) return "Kho nguồn và kho nhận phải là hai kho khác nhau.";
    if (/inactive|active|warehouse/i.test(message)) return "Kho nguồn hoặc kho nhận không còn hoạt động. Hãy chọn kho khác.";
    if (/lot/i.test(message)) return "Lô hàng không còn khả dụng trong kho nguồn. Hãy tải lại và chọn lô khác.";
    return "Không thể tạo phiếu vì dữ liệu tồn kho hoặc trạng thái kho đã thay đổi. Hãy tải lại rồi thử lại.";
  }
  if (error.status === 400) return "Thông tin phiếu chưa hợp lệ. Kiểm tra kho, mặt hàng, lô hàng và số lượng rồi thử lại.";
  return "Chưa xác nhận được kết quả. Hãy tải lại danh sách phiếu trước khi gửi lại.";
}

export function TransfersScreen() {
  const { selectedFarmId } = useAuthContext();
  const notificationRevision = useNotificationRefresh();
  return (
    <FarmTransfersScreen key={`${selectedFarmId}:${notificationRevision}`} />
  );
}

function FarmTransfersScreen() {
  const request = useAuthenticatedRequest();
  const searchParams = useSearchParams();
  const {
    selectedFarmId,
    isLoading: authLoading,
    error: authError,
  } = useAuthContext();
  const { membership } = useFarmMembership();
  const viewer = {
    roles: membership?.roles ?? [],
    memberId: membership?.memberId,
  };
  const canWrite = canCreateRestock(viewer.roles);
  // A store manager picks among the farm's other warehouses and sends into the sales warehouse.
  const salesOnly = isSalesRestockOnly(viewer.roles);
  const isOwner = isFarmOwner(viewer.roles);
  const lock = useStockDocumentLock();
  const reloadList = () => {
    setLoadedFarmId(null);
    setRevision((value) => value + 1);
  };
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  // Sources are the caller's warehouses; destinations (and labels) every warehouse of the farm.
  const [warehouseLists, setWarehouseLists] = useState<{
    sources: Warehouse[];
    destinations: Warehouse[];
  }>({ sources: [], destinations: [] });
  const { sources: warehouses, destinations } = warehouseLists;
  // Names for the list; a store manager's destinations alone would leave the source nameless.
  const labelled = salesOnly ? [...destinations, ...warehouses] : destinations;
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<
    | "ALL"
    | "DRAFT"
    | "PENDING_APPROVAL"
    | "IN_TRANSIT"
    | "DISCREPANCY"
    | "CONFIRMED"
    | "REJECTED"
    | "CANCELLED"
  >("ALL");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loadedFarmId, setLoadedFarmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Action failures live apart from `error`, which every list reload clears.
  const [actionError, setActionError] = useState<string | null>(null);
  const [openId, setOpenId] = useStockDocumentQuery();
  const [detailTransfer, setDetailTransfer] = useState<{ id: string; transfer: Transfer } | null>(null);
  const [detailError, setDetailError] = useState<{ id: string; message: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formOptionsLoaded, setFormOptionsLoaded] = useState(false);
  const [form, setForm] = useState({
    fromWarehouseId: "",
    toWarehouseId: "",
    itemId: "",
    lotId: "",
    quantity: "1",
    note: "",
  });

  useEffect(() => {
    if (!selectedFarmId) return;
    startTransition(() => {
      setFormOptionsLoaded(false);
      setPage(1);
      setLoadedFarmId(null);
      setTransfers([]);
      setError(null);
    });
    let cancelled = false;
    const warehouseList = (destination: boolean, source = false) =>
      request<{ data: Warehouse[] }>("/warehouses", {
        params: {
          farmId: selectedFarmId,
          page: 1,
          pageSize: 100,
          status: "ACTIVE",
          destination: destination || undefined,
          source: source || undefined,
        },
      });
    void Promise.all([
      warehouseList(false, salesOnly),
      request<PaginatedResponse<{ item: Item }>>("/items", {
        params: {
          farmId: selectedFarmId,
          page: 1,
          pageSize: 100,
          status: "ACTIVE",
        },
      }),
      warehouseList(true),
    ])
      .then(([warehouseResponse, itemResponse, destinationResponse]) => {
        if (cancelled) return;
        setWarehouseLists({
          sources: warehouseResponse.data,
          destinations: destinationResponse.data,
        });
        setItems(
          itemResponse.data
            .map(({ item }) => item)
            .filter((item) => item.trackingMode !== "ASSET"),
        );
        setForm((current) => ({
          ...current,
          fromWarehouseId: "",
          toWarehouseId:
            destinationResponse.data.length === 1 && salesOnly
              ? destinationResponse.data[0].id
              : "",
          itemId: "",
          lotId: "",
        }));
        setFormOptionsLoaded(true);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(errorMessage(requestError));
      });
    return () => {
      cancelled = true;
    };
  }, [request, selectedFarmId, salesOnly]);

  useEffect(() => {
    if (!formOptionsLoaded || searchParams.get("fromStoreStock") !== "1") return;
    const itemId = searchParams.get("itemId") ?? "";
    const toWarehouseId = searchParams.get("toWarehouseId") ?? "";
    const itemCode = searchParams.get("itemCode") ?? "";
    const itemName = searchParams.get("itemName") ?? "";
    const requestedTrackingMode = searchParams.get("trackingMode");
    const trackingMode =
      requestedTrackingMode === "LOT" ? "LOT" : "QUANTITY";
    if (!itemId || !toWarehouseId) return;

    startTransition(() => {
      setItems((current) =>
        current.some((item) => item.id === itemId)
          ? current
          : [...current, { id: itemId, code: itemCode, name: itemName, trackingMode }],
      );
    });
    startTransition(() => {
      setForm((current) => ({
        ...current,
        fromWarehouseId: "",
        toWarehouseId,
        itemId,
        lotId: "",
        quantity: searchParams.get("quantity") ?? "",
      }));
      setShowForm(true);
    });
    const routeParams = new URLSearchParams(window.location.search);
    routeParams.delete("fromStoreStock");
    routeParams.delete("itemId");
    routeParams.delete("itemCode");
    routeParams.delete("itemName");
    routeParams.delete("trackingMode");
    routeParams.delete("toWarehouseId");
    routeParams.delete("quantity");
    const remainingQuery = routeParams.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ""}${window.location.hash}`,
    );
  }, [formOptionsLoaded, searchParams]);

  // Keep after the other state hooks: stock-document-interaction.test.mjs seeds state by call order.
  const [numbering, setNumbering] = useState(numberingDraft);
  const [receiving, setReceiving] = useState<Transfer | null>(null);
  const [resolving, setResolving] = useState<Transfer | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState({ dateFrom: "", dateTo: "" });
  const [dateFilterResetKey, setDateFilterResetKey] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  useEffect(() => {
    if (!selectedFarmId) return;
    let cancelled = false;
    startTransition(() => {
      setLoading(true);
      setError(null);
    });
    void request<PaginatedResponse<Transfer>>("/stock-transfers", {
      params: {
        farmId: selectedFarmId,
        page,
        pageSize: 20,
        status: status === "ALL" ? undefined : status,
        search: debouncedSearch || undefined,
        dateFrom: dateRange.dateFrom || undefined,
        dateTo: dateRange.dateTo || undefined,
      },
    })
      .then((response) => {
        if (!cancelled) {
          setTransfers(response.data);
          setLoadedFarmId(selectedFarmId);
          setTotalPages(response.page.totalPages);
          setTotalItems(response.page.totalItems);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setTransfers([]);
          setError(errorMessage(requestError));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, request, selectedFarmId, status, revision, debouncedSearch, dateRange.dateFrom, dateRange.dateTo]);

  useEffect(() => {
    if (!openId || !selectedFarmId) return;
    let cancelled = false;
    void request<{ data: TransferResponse }>(`/stock-transfers/${openId}`, {
      params: { farmId: selectedFarmId },
    })
      .then(({ data }) => {
        if (!cancelled) {
          setDetailTransfer({ id: openId, transfer: data.transfer });
          setDetailError(null);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setDetailError({ id: openId, message: errorMessage(requestError) });
      });
    return () => {
      cancelled = true;
    };
  }, [request, openId, selectedFarmId, revision]);

  const selectedItem = items.find((item) => item.id === form.itemId);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const clearFormError = (field: string) => {
    setFormErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  async function createTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.fromWarehouseId) nextErrors.fromWarehouseId = "Vui lòng chọn kho nguồn.";
    if (!form.toWarehouseId) nextErrors.toWarehouseId = "Vui lòng chọn kho đích.";
    else if (form.fromWarehouseId && form.toWarehouseId === form.fromWarehouseId)
      nextErrors.toWarehouseId = "Kho đích phải khác kho nguồn.";
    if (!form.itemId) nextErrors.itemId = "Vui lòng chọn vật tư chuyển.";
    if (selectedItem?.trackingMode === "LOT" && !form.lotId)
      nextErrors.lotId = "Vui lòng chọn lô hàng xuất.";
    const qty = form.quantity.trim();
    if (!qty) nextErrors.quantity = "Vui lòng nhập số lượng chuyển.";
    else if (!/^(?=.*[1-9])(?:0|[1-9]\d{0,14})(?:\.\d{1,3})?$/.test(qty))
      nextErrors.quantity =
        "Số lượng phải lớn hơn 0, tối đa 15 chữ số nguyên và 3 chữ số thập phân (dùng dấu chấm).";
    const numberingOptions = isOwner ? numberingOptionsPayload(numbering) : {};
    const numberingError = numberingOptionsError(numberingOptions);
    if (numberingError) nextErrors.numbering = numberingError;
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      setError(null);
      return;
    }
    setFormErrors({});
    if (!selectedFarmId || !canWrite || !lock.acquire()) return;
    setSaving(true);
    setError(null);
    try {
      await request<TransferResponse>("/stock-transfers", {
        method: "POST",
        params: { farmId: selectedFarmId },
        data: {
          ...numberingOptions,
          fromWarehouseId: form.fromWarehouseId,
          toWarehouseId: form.toWarehouseId,
          note: form.note.trim() || undefined,
          items: [
            {
              itemId: form.itemId,
              lotId:
                selectedItem?.trackingMode === "LOT" ? form.lotId : undefined,
              quantity: form.quantity.trim(),
            },
          ],
        },
      });
      setShowForm(false);
      setNumbering(numberingDraft());
      setForm((current) => ({ ...current, quantity: "1", note: "" }));
      setPage(1);
      setLoadedFarmId(null);
      setRevision((value) => value + 1);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
      lock.release();
    }
  }

  async function changeTransfer(id: string, action: "confirm" | "cancel") {
    if (!selectedFarmId || !lock.acquire()) return;
    setActionError(null);
    try {
      await request<TransferResponse>(`/stock-transfers/${id}/${action}`, {
        method: "POST",
        params: { farmId: selectedFarmId },
      });
      setLoadedFarmId(null);
      setRevision((value) => value + 1);
      setPage(1);
    } catch (requestError) {
      setActionError(errorMessage(requestError));
      if (
        shouldReloadAfterFailure(
          requestError instanceof ApiError ? requestError.status : null,
        )
      )
        reloadList();
    } finally {
      lock.release();
    }
  }

  const visibleTransfers = loadedFarmId === selectedFarmId ? transfers : [];

  const displayedTransfers = visibleTransfers;

  if (authLoading) return <BeeLoader label="Đang tải trang trại..." />;
  if (authError) return <p role="alert">{authError.message}</p>;
  if (!selectedFarmId)
    return <p>Vui lòng chọn trang trại để xem điều chuyển kho.</p>;

  if (openId) {
    const transfer = detailTransfer?.id === openId ? detailTransfer.transfer : null;
    const detailErrorMessage = detailError?.id === openId ? detailError.message : null;
    const actions = transfer
      ? stockDocumentActions(viewer, transfer, canWrite)
      : null;
    const code = transfer
      ? documentCodeLabel(transfer.transferCode, transfer.id, "CK")
      : "";
    return (
      <div className="space-y-5" aria-label="Chi tiết phiếu điều chuyển">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" onClick={() => setOpenId(null)} className="gap-2">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Danh sách phiếu điều chuyển
          </Button>
          <Button variant="outline" onClick={() => { if (!lock.locked) reloadList(); }} disabled={loading || lock.locked} className="gap-2">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Làm mới
          </Button>
        </div>

        {detailErrorMessage && (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            <p>{detailErrorMessage}</p>
            <Button variant="outline" size="sm" onClick={reloadList} className="mt-2">Thử lại</Button>
          </div>
        )}

        {transfer && actions ? (
          <>
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[1.75rem]">
                  Phiếu điều chuyển {code}
                </h1>
                <StockDocumentStatusBadge status={transfer.status} label={STATUS_LABELS[transfer.status]} size="large" />
              </div>
              {transfer.updatedAt && (
                <p className="text-sm text-muted-foreground">
                  Cập nhật: {new Date(transfer.updatedAt).toLocaleString("vi-VN")}
                </p>
              )}
            </header>

            {(actions.confirm || actions.submit || actions.reject || actions.cancel ||
              canReceiveTransfer(viewer.roles, transfer) || canResolveTransfer(viewer.roles, transfer)) && (
              <StockDocumentActionPanel>
                {actions.confirm ? (
                  <Button disabled={lock.locked} onClick={() => void changeTransfer(transfer.id, "confirm")} className={managementPrimaryActionClassName}>
                    <Check className="size-4" aria-hidden="true" /> Xác nhận xuất
                  </Button>
                ) : canReceiveTransfer(viewer.roles, transfer) ? (
                  <Button disabled={lock.locked} onClick={() => setReceiving(transfer)} className="bg-sky-600 text-white hover:bg-sky-700">
                    <PackageCheck className="size-4" aria-hidden="true" /> Nhận hàng
                  </Button>
                ) : canResolveTransfer(viewer.roles, transfer) ? (
                  <Button variant="outline" disabled={lock.locked} onClick={() => setResolving(transfer)}>
                    <AlertTriangle className="size-4" aria-hidden="true" /> Xử lý chênh lệch
                  </Button>
                ) : actions.submit ? (
                  <StockDocumentReview kind="stock-transfers" farmId={selectedFarmId} id={transfer.id} code={code} canSubmit canReject={false} lock={lock} onChanged={reloadList} onError={setActionError} />
                ) : null}
                {actions.cancel ? (
                  <Button variant="outline" disabled={lock.locked} onClick={() => void changeTransfer(transfer.id, "cancel")}>Hủy phiếu</Button>
                ) : actions.reject ? (
                  <StockDocumentReview kind="stock-transfers" farmId={selectedFarmId} id={transfer.id} code={code} canSubmit={false} canReject lock={lock} onChanged={reloadList} onError={setActionError} />
                ) : null}
              </StockDocumentActionPanel>
            )}

            {actionError && (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{actionError}</p>
            )}

            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5" aria-labelledby="transfer-route-heading">
              <h2 id="transfer-route-heading" className="text-lg font-semibold">Thông tin điều chuyển</h2>
              <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr_auto] md:items-center">
                <div className="flex items-center gap-4 rounded-xl border border-border/70 bg-background/50 p-4">
                  <WarehouseIcon className="size-7 shrink-0 text-[#e67a08]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">Kho nguồn</p>
                    <p className="mt-1 font-semibold">{warehouseName(labelled, transfer.fromWarehouseId)}</p>
                    <p className="font-mono text-[0.8125rem] text-muted-foreground">{warehouseCode(labelled, transfer.fromWarehouseId)}</p>
                  </div>
                </div>
                <ArrowRight className="hidden size-5 text-primary md:block" aria-hidden="true" />
                <div className="flex items-center gap-4 rounded-xl border border-border/70 bg-background/50 p-4">
                  <WarehouseIcon className="size-7 shrink-0 text-[#e67a08]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">Kho đích</p>
                    <p className="mt-1 font-semibold">{warehouseName(labelled, transfer.toWarehouseId)}</p>
                    <p className="font-mono text-[0.8125rem] text-muted-foreground">{warehouseCode(labelled, transfer.toWarehouseId)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 md:border-l md:border-border md:pl-5">
                  <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div><p className="text-sm text-muted-foreground">Ngày điều chuyển</p><p className="font-semibold">{transfer.transferDate?.split("-").reverse().join("/") ?? "—"}</p></div>
                </div>
              </div>
            </section>

            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5" aria-labelledby="transfer-general-heading">
              <h2 id="transfer-general-heading" className="text-lg font-semibold">Thông tin chung</h2>
              <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 [&>div]:grid [&>div]:grid-cols-[minmax(7rem,0.7fr)_minmax(0,1.3fr)] [&_dt]:text-muted-foreground [&_dd]:break-words [&_dd]:font-medium">
                <div><dt>Mã phiếu</dt><dd className="font-mono">{code}</dd></div>
                <div><dt>Loại phiếu</dt><dd className="flex items-center gap-2"><ArrowLeftRight className="size-4 shrink-0 text-[#e67a08]" aria-hidden="true" />Điều chuyển kho</dd></div>
                <div><dt>Trạng thái</dt><dd><StockDocumentStatusBadge status={transfer.status} label={STATUS_LABELS[transfer.status]} size="medium" /></dd></div>
                <div><dt>Từ kho</dt><dd className="flex items-center gap-2"><WarehouseIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{warehouseName(labelled, transfer.fromWarehouseId)}</dd></div>
                <div><dt>Đến kho</dt><dd className="flex items-center gap-2"><WarehouseIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{warehouseName(labelled, transfer.toWarehouseId)}</dd></div>
                <div className="sm:col-span-2"><dt>Ghi chú</dt><dd className="whitespace-pre-wrap">{transfer.note || "—"}</dd></div>
                {transfer.rejectionReason && <div className="sm:col-span-2"><dt>Lý do từ chối</dt><dd className="text-destructive">{transfer.rejectionReason}</dd></div>}
              </dl>
            </section>

            <StockDocumentLines
              key={`lines-${openId}`}
              revision={revision}
              kind="stock-transfers"
              farmId={selectedFarmId}
              id={openId}
              viewer={viewer}
              items={items}
              lock={lock}
              onChanged={reloadList}
              onError={setActionError}
              onClose={() => setOpenId(null)}
              title="Hàng hóa điều chuyển"
            />
          </>
        ) : !detailErrorMessage ? (
          <BeeLoader label="Đang tải chi tiết phiếu điều chuyển..." />
        ) : null}

        {receiving && (
          <TransferReceivePanel key={`receive-${receiving.id}`} farmId={selectedFarmId} id={receiving.id} code={documentCodeLabel(receiving.transferCode, receiving.id, "CK")} lock={lock} onReceived={() => { setReceiving(null); reloadList(); }} onClose={() => setReceiving(null)} />
        )}
        {resolving && (
          <TransferResolvePanel key={resolving.id} farmId={selectedFarmId} id={resolving.id} code={documentCodeLabel(resolving.transferCode, resolving.id, "CK")} lock={lock} onResolved={() => { setResolving(null); reloadList(); }} onClose={() => setResolving(null)} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Điều chuyển kho"
        description="Kho nguồn xác nhận xuất (trừ tồn nguồn, hàng sang Đang chuyển); kho đích nhập số thực nhận mới được cộng tồn."
        className="pt-2"
        actions={
          <div className="flex items-center gap-2">
            {canWrite && (
              <Button
                onClick={() => setShowForm((value) => !value)}
                className={`h-9 gap-1.5 text-sm font-semibold ${showForm ? "" : managementPrimaryActionClassName}`}
              >
                {showForm ? (
                  <>
                    <X className="size-4" aria-hidden="true" />
                    <span>Đóng biểu mẫu</span>
                  </>
                ) : (
                  <>
                    <Plus className="size-4" aria-hidden="true" />
                    <span>Tạo phiếu điều chuyển</span>
                  </>
                )}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={reloadList}
              disabled={loading}
              className="h-9 gap-1.5 text-sm font-medium"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Tải lại</span>
            </Button>
          </div>
        }
      />

      {/* Summary KPI Bar */}
      <TransferSummaryBar transfers={visibleTransfers} totalItems={totalItems} />

      {canWrite && showForm && (
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs">
          <form
            noValidate
            onSubmit={createTransfer}
            className="space-y-4 p-4 sm:p-5"
          >
              <p className="font-mono text-sm text-muted-foreground">
                {DOCUMENT_CODE_HINT}
              </p>

              {isOwner && (
                <div className="space-y-1">
                  <NumberingOptionsFields
                    value={numbering}
                    onChange={(next) => {
                      setNumbering(next);
                      clearFormError("numbering");
                    }}
                  />
                  <FieldError message={formErrors.numbering} />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Kho nguồn <span className="text-destructive">*</span>
                  </label>
                  <Select
                    aria-label="Kho nguồn"
                    required
                    hasError={!!formErrors.fromWarehouseId}
                    value={form.fromWarehouseId}
                    onChange={(event) => {
                      setForm({
                        ...form,
                        fromWarehouseId: event.target.value,
                        lotId: "",
                      });
                      clearFormError("fromWarehouseId");
                      clearFormError("toWarehouseId");
                      clearFormError("lotId");
                    }}
                    className="h-9 text-sm"
                  >
                    <option value="">Chọn kho xuất</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.code} — {warehouse.name}
                      </option>
                    ))}
                  </Select>
                  <FieldError message={formErrors.fromWarehouseId} className="mt-1" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Kho đích <span className="text-destructive">*</span>
                  </label>
                  <Select
                    aria-label="Kho đích"
                    required
                    hasError={!!formErrors.toWarehouseId}
                    value={form.toWarehouseId}
                    onChange={(event) => {
                      setForm({ ...form, toWarehouseId: event.target.value });
                      clearFormError("toWarehouseId");
                    }}
                    className="h-9 text-sm"
                  >
                    <option value="">Chọn kho nhập</option>
                    {destinations.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.code} — {warehouse.name}
                      </option>
                    ))}
                  </Select>
                  <FieldError message={formErrors.toWarehouseId} className="mt-1" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Vật tư chuyển <span className="text-destructive">*</span>
                  </label>
                  <Select
                    aria-label="Mặt hàng"
                    required
                    hasError={!!formErrors.itemId}
                    value={form.itemId}
                    onChange={(event) => {
                      setForm({ ...form, itemId: event.target.value, lotId: "" });
                      clearFormError("itemId");
                      clearFormError("lotId");
                    }}
                    className="h-9 text-sm"
                  >
                    <option value="">Chọn vật tư</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.code} — {item.name} ({item.trackingMode === "LOT" ? "Theo lô" : "Số lượng"})
                      </option>
                    ))}
                  </Select>
                  <FieldError message={formErrors.itemId} className="mt-1" />
                </div>

                {selectedItem?.trackingMode === "LOT" ? (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-foreground">
                      Lô hàng xuất <span className="text-destructive">*</span>
                    </label>
                    <WarehouseLotSelect
                      farmId={selectedFarmId}
                      warehouseId={form.fromWarehouseId}
                      itemId={form.itemId}
                      value={form.lotId}
                      onChange={(lotId) => {
                        setForm({ ...form, lotId });
                        clearFormError("lotId");
                      }}
                      inStockOnly
                    />
                    <FieldError message={formErrors.lotId} className="mt-1" />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-foreground">
                      Số lượng chuyển <span className="text-destructive">*</span>
                    </label>
                    <Input
                      required
                      inputMode="decimal"
                      pattern="^(?=.*[1-9])(?:0|[1-9][0-9]{0,14})(?:[.][0-9]{1,3})?$"
                      hasError={!!formErrors.quantity}
                      value={form.quantity}
                      onChange={(event) => {
                        setForm({ ...form, quantity: event.target.value });
                        clearFormError("quantity");
                      }}
                      aria-label="Số lượng"
                      placeholder="Số lượng"
                      className="h-9 text-sm tabular-nums font-medium"
                    />
                    <FieldError message={formErrors.quantity} className="mt-1" />
                  </div>
                )}

                {selectedItem?.trackingMode === "LOT" && (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-foreground">
                      Số lượng chuyển <span className="text-destructive">*</span>
                    </label>
                    <Input
                      required
                      inputMode="decimal"
                      pattern="^(?=.*[1-9])(?:0|[1-9][0-9]{0,14})(?:[.][0-9]{1,3})?$"
                      hasError={!!formErrors.quantity}
                      value={form.quantity}
                      onChange={(event) => {
                        setForm({ ...form, quantity: event.target.value });
                        clearFormError("quantity");
                      }}
                      aria-label="Số lượng"
                      placeholder="Số lượng"
                      className="h-9 text-sm tabular-nums font-medium"
                    />
                    <FieldError message={formErrors.quantity} className="mt-1" />
                  </div>
                )}

                <div className={selectedItem?.trackingMode === "LOT" ? "sm:col-span-2" : "sm:col-span-2"}>
                  <label className="mb-1 block text-sm font-semibold text-foreground">
                    Ghi chú
                  </label>
                  <Input
                    value={form.note}
                    onChange={(event) =>
                      setForm({ ...form, note: event.target.value })
                    }
                    aria-label="Ghi chú"
                    placeholder="Lý do điều chuyển, ghi chú tài xế..."
                    className="h-9 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border pt-3">
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Tài sản (ASSET) được chuyển kho từ hồ sơ từng tài sản để giữ đúng vị trí.{" "}
                    <Link href="/assets" className="text-primary underline">
                      Mở hồ sơ tài sản
                    </Link>.
                  </span>
                </div>

                <Button
                  disabled={
                    saving ||
                    lock.locked ||
                    !form.fromWarehouseId ||
                    !form.toWarehouseId ||
                    !form.itemId ||
                    (selectedItem?.trackingMode === "LOT" && !form.lotId)
                  }
                  type="submit"
                  className={`h-9 self-end px-5 text-sm font-semibold ${managementPrimaryActionClassName}`}
                >
                  {saving ? "Đang tạo..." : "Tạo phiếu nháp"}
                </Button>
              </div>
          </form>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {receiving && (
        <TransferReceivePanel
          key={`receive-${receiving.id}`}
          farmId={selectedFarmId}
          id={receiving.id}
          code={documentCodeLabel(receiving.transferCode, receiving.id, "CK")}
          lock={lock}
          onReceived={() => {
            setReceiving(null);
            reloadList();
          }}
          onClose={() => setReceiving(null)}
        />
      )}

      {resolving && (
        <TransferResolvePanel
          key={resolving.id}
          farmId={selectedFarmId}
          id={resolving.id}
          code={documentCodeLabel(resolving.transferCode, resolving.id, "CK")}
          lock={lock}
          onResolved={() => {
            setResolving(null);
            reloadList();
          }}
          onClose={() => setResolving(null)}
        />
      )}

      {openId && (
        <StockDocumentLines
          key={`lines-${openId}`}
          revision={revision}
          kind="stock-transfers"
          farmId={selectedFarmId}
          id={openId}
          viewer={viewer}
          items={items}
          lock={lock}
          onChanged={reloadList}
          onError={setActionError}
          onClose={() => setOpenId(null)}
          title="Hàng hóa điều chuyển"
        />
      )}

      {/* Filters and search follow the receipt list's shared visual pattern. */}
      <section
        aria-label="Lọc danh sách phiếu điều chuyển"
        className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
          <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Bộ lọc &amp; Tìm kiếm chứng từ
          </span>
          {(status !== "ALL" || searchQuery.trim() || dateRange.dateFrom || dateRange.dateTo) && (
            <button
              type="button"
              onClick={() => {
                setStatus("ALL");
                setSearchQuery("");
                setDateRange({ dateFrom: "", dateTo: "" });
                setPage(1);
                setDateFilterResetKey((value) => value + 1);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(12rem,0.8fr)]">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground">
            Tìm kiếm phiếu điều chuyển
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                aria-label="Tìm phiếu điều chuyển theo mã phiếu, kho nguồn, kho đích hoặc ghi chú"
                type="text"
                placeholder="Mã phiếu, kho nguồn/đích hoặc ghi chú..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-9 text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </span>
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground">
            Trạng thái phiếu
            <Select
              aria-label="Trạng thái phiếu"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as typeof status);
              }}
              className="h-10 text-sm font-normal"
            >
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="border-t border-border/60 pt-4">
          <DateRangeFilter
            key={dateFilterResetKey}
            layout="expanded"
            onApply={(range) => {
              setPage(1);
              setDateRange(range);
            }}
          />
        </div>
      </section>

      {/* Transfers List Section */}
      <section aria-label="Danh sách phiếu điều chuyển" className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs">
        {loading || (!error && loadedFarmId !== selectedFarmId) ? (
          <BeeLoader label="Đang tải danh sách phiếu điều chuyển..." />
        ) : displayedTransfers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Truck className="size-10 text-muted-foreground/40" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-muted-foreground">
              {searchQuery || status !== "ALL" || dateRange.dateFrom || dateRange.dateTo
                ? "Không tìm thấy phiếu điều chuyển phù hợp với bộ lọc."
                : "Chưa có phiếu điều chuyển nào trong trang trại."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] text-left text-base">
              <caption className="sr-only">Danh sách phiếu điều chuyển</caption>
              <thead className="border-b border-border bg-muted/60 text-sm font-semibold uppercase tracking-wider whitespace-nowrap text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3.5">Mã phiếu</th>
                  <th scope="col" className="px-4 py-3.5">Ngày điều chuyển</th>
                  <th scope="col" className="px-4 py-3.5">Kho nguồn</th>
                  <th scope="col" className="px-4 py-3.5">Kho đích</th>
                  <th scope="col" className="px-4 py-3.5">Trạng thái</th>
                  <th scope="col" className="px-4 py-3.5">Ghi chú</th>
                  <th scope="col" className="w-28 px-4 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
            {displayedTransfers.map((transfer) => {
              const code = documentCodeLabel(transfer.transferCode, transfer.id, "CK");

              return (
                <tr
                  key={transfer.id}
                  tabIndex={0}
                  aria-label={`Mở chi tiết phiếu điều chuyển ${code}`}
                  onClick={() => setOpenId(transfer.id)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOpenId(transfer.id);
                    }
                  }}
                  className="group cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="rounded-md border border-border/80 bg-muted px-2.5 py-1 font-mono text-sm font-semibold text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                        {code}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="tabular-nums">{transfer.transferDate ? transfer.transferDate.split("-").reverse().join("/") : "—"}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <WarehouseIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{warehouseName(labelled, transfer.fromWarehouseId)}</span>
                    </div>
                    <div className="pl-5 font-mono text-[0.8125rem] text-muted-foreground">{warehouseCode(labelled, transfer.fromWarehouseId)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <WarehouseIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{warehouseName(labelled, transfer.toWarehouseId)}</span>
                    </div>
                    <div className="pl-5 font-mono text-[0.8125rem] text-muted-foreground">{warehouseCode(labelled, transfer.toWarehouseId)}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StockDocumentStatusBadge status={transfer.status} label={STATUS_LABELS[transfer.status] ?? transfer.status} size="medium" />
                  </td>
                  <td className="max-w-xs px-4 py-3 text-sm text-muted-foreground">
                    <span className="line-clamp-2" title={transfer.note ?? undefined}>{transfer.note || "—"}</span>
                    {(transfer.externalReference || (transfer.requestedCode && !transfer.transferCode)) && (
                      <span className="mt-1 block font-mono text-xs">
                        {transfer.externalReference ? `Chứng từ: ${transfer.externalReference}` : `Mã yêu cầu: ${transfer.requestedCode}`}
                      </span>
                    )}
                    {transfer.status === "REJECTED" && transfer.rejectionReason && (
                      <span className="mt-1 block line-clamp-2 font-medium text-destructive" title={transfer.rejectionReason}>Lý do từ chối: {transfer.rejectionReason}</span>
                    )}
                  </td>

                  <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReceiving(null);
                        setOpenId(transfer.id);
                      }}
                      className="mx-auto h-9 gap-1 whitespace-nowrap text-sm font-medium text-primary hover:bg-secondary/60"
                    >
                      <span>Chi tiết</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              );
            })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Navigation */}
        <div className="flex items-center justify-between border-t border-border p-4 text-sm font-medium sm:p-5">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => value - 1)}
            className="h-9 text-sm"
          >
            Trang trước
          </Button>
          <span className="text-muted-foreground">
            Trang {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => value + 1)}
            className="h-9 text-sm"
          >
            Trang sau
          </Button>
        </div>
      </section>
    </div>
  );
}
