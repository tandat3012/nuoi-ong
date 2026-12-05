import { validationErrorMessage } from "@/shared/api/validation-error";
import { ApiError } from "@/shared/api/client";

export function formatApiError(error: unknown, writing = false): string {
  const validation = validationErrorMessage(error);
  if (validation) return validation;
  if (!(error instanceof ApiError))
    return "Không thể xử lý yêu cầu. Vui lòng thử lại.";
  if (error.status === 401)
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.status === 403)
    return "Bạn không có quyền thực hiện thao tác này trong trang trại.";
  if (error.status === 404)
    return "Vật tư không tồn tại hoặc không còn khả dụng trong trang trại.";
  if (error.status === 409) {
    const constraint = (error.details as { constraint?: string } | null)
      ?.constraint;
    if (constraint === "uq_item_code_per_farm")
      return "Mã vật tư đã tồn tại trong trại. Hãy nhập mã khác.";
    if (constraint === "ux_item_barcode_per_farm")
      return "Mã vạch đã được dùng cho vật tư khác trong trại.";
    if (constraint === "uq_material_profile_item")
      return "Mặt hàng này đã có hồ sơ vật tư. Hãy sửa hồ sơ hiện có.";
    return error.message.includes("Tracking mode")
      ? "Không thể đổi phương thức theo dõi vì vật tư đã có dữ liệu tồn kho hoặc lô."
      : "Mã vật tư, mã vạch hoặc hồ sơ đã tồn tại. Vui lòng kiểm tra lại.";
  }
  if (error.status === 400)
    return "Dữ liệu vật tư chưa hợp lệ. Hãy kiểm tra mã, tên, đơn vị tính và cách theo dõi.";
  if (writing)
    return "Chưa xác nhận được kết quả lưu. Hãy kiểm tra lại danh sách trước khi gửi lại để tránh tạo trùng.";
  return "Không thể tải dữ liệu. Vui lòng kiểm tra kết nối và thử lại.";
}
