import { validationErrorMessage } from "../../shared/api/validation-error.ts";
import type { StoreProductStatus } from "./types/store-admin";
export { storeRegionLabels } from "../commerce/orders/order.logic.ts";
import { STORE_MANAGE_ROLES, hasAnyRole } from "../auth/farm-roles.ts";

export const STORE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const STORE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

export const storeStatusLabels: Record<StoreProductStatus, string> = {
  DRAFT: "Nháp",
  PUBLISHED: "Đang bán",
  ARCHIVED: "Lưu trữ",
};

/** Whole VND within the API's safe-integer limit, as the money DTOs require. */
export function isVndAmount(value: string) {
  return /^(0|[1-9]\d{0,15})$/.test(value) && Number.isSafeInteger(Number(value));
}

export function canManageStore(roles: readonly string[]) {
  return hasAnyRole(roles, STORE_MANAGE_ROLES);
}

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Returns an error message, or null when the file can be uploaded. */
export function validateStoreImage(file: { type: string; size: number }) {
  if (!STORE_IMAGE_TYPES.includes(file.type))
    return "Chỉ nhận ảnh JPEG, PNG hoặc WebP.";
  if (file.size <= 0) return "Tệp ảnh bị rỗng (0 byte), vui lòng chọn ảnh khác.";
  if (file.size > STORE_IMAGE_MAX_BYTES) return "Ảnh tối đa 10MB.";
  return null;
}

export function moveItem<T>(list: readonly T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function storeAdminError(error: unknown): string {
  const validation = validationErrorMessage(error);
  if (validation) return validation;
  if (!error || typeof error !== "object" || !("status" in error))
    return "Không thể xử lý yêu cầu. Vui lòng thử lại.";
  const { status } = error;
  const message = "message" in error ? String(error.message) : "";
  if (status === 401)
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (status === 403)
    return "Bạn không có quyền với thao tác này. Quản lý cửa hàng, chủ trại hoặc quản trị viên được sửa sản phẩm; chỉ quản trị viên tạo mới hoặc sửa phí giao hàng chung.";
  if (status === 404) return "Dữ liệu không tồn tại hoặc đã bị xóa.";
  if (status === 409)
    return message.includes("Kho bán")
      ? "Kho bán không còn khả dụng. Hãy tải lại cài đặt kho bán và thử lại."
      : "Slug đã tồn tại hoặc vật tư đã gắn với quy cách bán khác.";
  if (status === 413) return "Ảnh tối đa 10MB.";
  if (status === 502)
    return "Không tải được ảnh lên Cloudinary. Vui lòng thử lại.";
  if (status === 503) return "Cửa hàng chưa được cấu hình kho bán.";
  if (status === 400) {
    if (message.includes("file must be a JPEG, PNG or WebP image")) {
      return "Tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ (có thể bị hỏng hoặc đổi đuôi giả mạo).";
    }
    return "Thông tin sản phẩm chưa hợp lệ. Hãy kiểm tra tên, mã, giá, quy cách và ảnh.";
  }
  return "Không thể tải dữ liệu. Vui lòng kiểm tra kết nối và thử lại.";
}

export type SalesStockState = "ON" | "OUT" | "OFF";

/** OFF = not sold online; OUT = sold online but nothing available. */
export function salesStockState(row: {
  saleable: boolean;
  available: string;
}): SalesStockState {
  if (!row.saleable) return "OFF";
  return Number(row.available) > 0 ? "ON" : "OUT";
}

export function summarizeSalesStock(
  rows: { saleable: boolean; available: string; held: string }[],
) {
  const summary = { total: rows.length, ON: 0, OUT: 0, OFF: 0, held: 0 };
  for (const row of rows) {
    summary[salesStockState(row)]++;
    if (Number(row.held) > 0) summary.held++;
  }
  return summary;
}
