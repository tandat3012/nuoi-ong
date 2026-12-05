import { validationErrorMessage } from "../../shared/api/validation-error.ts";
import {
  STOCK_WRITE_ROLES,
  WAREHOUSE_MANAGE_ROLES,
  hasAnyRole,
} from "../auth/farm-roles.ts";

export type StockDocumentStatus =
  | "DRAFT"
  | "COUNTING"
  | "PENDING_APPROVAL"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED"
  // Transfers only: dispatched by the source, not yet received.
  | "IN_TRANSIT"
  // Transfers only: received short, waiting for the owner to settle the rest.
  | "DISCREPANCY";

export type StockDocumentKind =
  "stock-receipts" | "stock-issues" | "stock-transfers" | "stock-counts";

export interface StockDocumentViewer {
  roles: readonly string[];
  memberId?: string;
}

export interface StockDocumentState {
  status: StockDocumentStatus;
  createdByMemberId: string | null;
  /** Order-linked issues move with their order (store order screen), never on their own. */
  orderId?: string | null;
}

/** One edit or mutation at a time: list reloads also remount the open lines panel. */
export function createStockDocumentLock(onChange: (locked: boolean) => void) {
  let locked = false;
  return {
    get locked() { return locked; },
    acquire() {
      if (locked) return false;
      locked = true;
      onChange(true);
      return true;
    },
    release() {
      locked = false;
      onChange(false);
    },
  };
}

export function canApproveStockDocuments(roles: readonly string[]) {
  return hasAnyRole(roles, WAREHOUSE_MANAGE_ROLES);
}

export function canCreateStockDocuments(roles: readonly string[]) {
  return hasAnyRole(roles, STOCK_WRITE_ROLES);
}

/** Receipts and transfers: a store manager also drafts them, for the sales warehouse. */
export function canCreateRestock(roles: readonly string[]) {
  return canCreateStockDocuments(roles) || roles.includes("STORE_MANAGER");
}

/** A store manager with no stock role: transfers go from a source warehouse into the sales warehouse. */
export function isSalesRestockOnly(roles: readonly string[]) {
  return !canCreateStockDocuments(roles) && roles.includes("STORE_MANAGER");
}

/**
 * Mirrors the API rules: approvers confirm drafts directly and review submitted
 * documents; employees edit, cancel and submit only their own drafts.
 */
export function stockDocumentActions(
  viewer: StockDocumentViewer,
  document: StockDocumentState,
  canCreate = canCreateStockDocuments(viewer.roles),
) {
  const approver = canApproveStockDocuments(viewer.roles);
  const own =
    Boolean(viewer.memberId) && document.createdByMemberId === viewer.memberId;
  const ownWriter = canCreate && own;
  const draft = document.status === "DRAFT" || document.status === "COUNTING";
  const pending = document.status === "PENDING_APPROVAL";
  return {
    edit: draft && (approver || ownWriter),
    cancel: draft && (approver || ownWriter) && !document.orderId,
    submit: draft && ownWriter && !approver && !document.orderId,
    confirm: approver && (draft || pending),
    reject: approver && pending && !document.orderId,
  };
}

const CONFLICTS: [RegExp, string][] = [
  [
    /Cancel the linked order instead/,
    "Phiếu gắn với đơn hàng: hãy hủy đơn hàng thay vì từ chối phiếu.",
  ],
  [
    /can be submitted/,
    "Phiếu không còn ở trạng thái nháp nên không gửi duyệt được.",
  ],
  [/can be rejected/, "Phiếu không còn chờ duyệt nên không từ chối được."],
  [/can be confirmed/, "Phiếu không còn chờ xác nhận."],
  [/can be received/, "Phiếu không còn ở trạng thái đang chuyển."],
  [/can be cancelled/, "Phiếu không còn ở trạng thái nháp nên không hủy được."],
  [
    /held for (a )?customer order/,
    "Hàng đang được giữ cho đơn của khách nên không xuất/chuyển được phần này.",
  ],
  [
    /PAYMENT_NOT_VERIFIED|bank transfer order must be PAID/,
    "Đơn chuyển khoản chưa được xác nhận đã thanh toán nên chưa xuất kho được.",
  ],
  [
    /Exchange issue must match|Warranty exchange issue/,
    "Phiếu đổi bảo hành phải đúng mặt hàng, số lượng và kho đã duyệt trong yêu cầu bảo hành.",
  ],
  [
    /STOCK_COUNT_STALE/,
    "Tồn kho đã thay đổi từ lúc lập phiếu kiểm kê (có phiếu nhập/xuất/chuyển mới). Hãy kiểm lại và lập phiếu mới.",
  ],
];

/** Vietnamese message for a failed submit/reject; `null` status means no response. */
export function stockDocumentErrorMessage(
  status: number | null,
  message: string,
) {
  if (status === 400) {
    const validation = validationErrorMessage(message);
    if (validation) return validation;
  }
  if (status === 401)
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (status === 403)
    return /own documents/.test(message)
      ? "Bạn chỉ thao tác được phiếu do chính mình tạo."
      : /other than its author/.test(message)
        ? "Phiếu có chênh lệch phải do người khác (không phải người lập) duyệt."
        : "Bạn không có quyền thực hiện thao tác này trong trang trại.";
  if (status === 404)
    return "Phiếu không tồn tại hoặc không thuộc trang trại này.";
  if (status === 409)
    return (
      CONFLICTS.find(([pattern]) => pattern.test(message))?.[1] ??
      "Phiếu hoặc tồn kho đã thay đổi. Hãy tải lại dữ liệu, kiểm tra trạng thái và thử lại nếu thao tác còn được phép."
    );
  if (status === 400)
    return /at least one item/.test(message)
      ? "Phiếu chưa có dòng hàng nên chưa gửi duyệt được."
      : /reason/i.test(message)
        ? "Hãy nhập lý do từ chối."
        : "Thông tin phiếu chưa hợp lệ. Hãy kiểm tra các trường bắt buộc và tải lại dữ liệu tham chiếu.";
  return "Chưa nhận được kết quả. Hãy kiểm tra trạng thái phiếu đã tải lại trước khi thử tiếp.";
}

/** Reloads after every answered request (state may have changed), except auth failures. */
export function shouldReloadAfterFailure(status: number | null) {
  return status !== 401 && status !== 403;
}

export function normalizeRejectionReason(value: string) {
  const reason = value.trim();
  if (!reason) return { error: "Hãy nhập lý do từ chối." } as const;
  if (reason.length > 4000)
    return { error: "Lý do từ chối tối đa 4000 ký tự." } as const;
  return { reason } as const;
}

export function stockDocumentQueryId(params: Pick<URLSearchParams, "get">) {
  const id = params.get("id") ?? "";
  // Same UUID validation as features/requests/requests.logic.ts.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    ? id : null;
}

export function stockDocumentHref(
  pathname: string,
  params: Pick<URLSearchParams, "toString">,
  id: string | null,
) {
  const next = new URLSearchParams(params.toString());
  if (id) next.set("id", id);
  else next.delete("id");
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export const DOCUMENT_CODE_HINT =
  "Mã phiếu được cấp tự động khi phiếu được xác nhận.";

export type DocumentCodePrefix = "PN" | "PX" | "KK" | "CK" | "MNT" | "ATR" | "BT";

/** Documents without a confirmed code yet use their document prefix and short id. */
export function documentCodeLabel(
  code: string | null | undefined,
  id: string,
  prefix: DocumentCodePrefix,
) {
  return code ?? `${prefix}-${id.slice(0, 8)}`;
}

/** Only the farm owner may set document numbering options; the API enforces it too. */
export function isFarmOwner(roles: readonly string[]) {
  return roles.includes("FARM_OWNER");
}

export interface NumberingOptions {
  externalReference?: string | null;
  requestedCode?: string | null;
  requestedCodeReason?: string | null;
}

export interface NumberingDraft {
  externalReference: string;
  requestedCode: string;
  requestedCodeReason: string;
}

export function numberingDraft(saved?: NumberingOptions | null): NumberingDraft {
  return {
    externalReference: saved?.externalReference ?? "",
    requestedCode: saved?.requestedCode ?? "",
    requestedCodeReason: saved?.requestedCodeReason ?? "",
  };
}

/** Normalized like the API: trimmed, code uppercased, empty clears; a reason only goes with a code. */
export function numberingOptionsPayload(draft: NumberingDraft): NumberingOptions {
  const requestedCode = draft.requestedCode.trim().toUpperCase() || null;
  return {
    externalReference: draft.externalReference.trim() || null,
    requestedCode,
    ...(requestedCode ? { requestedCodeReason: draft.requestedCodeReason.trim() } : {}),
  };
}

export function numberingOptionsError(options: NumberingOptions): string | null {
  if ((options.externalReference?.length ?? 0) > 100)
    return "Số chứng từ giấy không được quá 100 ký tự.";
  if ((options.requestedCode?.length ?? 0) > 50)
    return "Mã phiếu yêu cầu không được quá 50 ký tự.";
  if (options.requestedCode && !options.requestedCodeReason)
    return "Cần nhập lý do khi yêu cầu mã phiếu.";
  if ((options.requestedCodeReason?.length ?? 0) > 500)
    return "Lý do yêu cầu mã không được quá 500 ký tự.";
  return null;
}
