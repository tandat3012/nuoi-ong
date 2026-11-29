const labels: Record<string, string> = {
  email: "Email",
  fullName: "Họ và tên",
  phone: "Số điện thoại",
  initialPassword: "Mật khẩu ban đầu",
  currentPassword: "Mật khẩu hiện tại",
  newPassword: "Mật khẩu mới",
  name: "Tên",
  code: "Mã",
  barcode: "Mã vạch",
  description: "Mô tả",
  note: "Ghi chú",
  reason: "Lý do",
  rejectionReason: "Lý do từ chối",
  status: "Trạng thái",
  employeeCode: "Mã nhân viên",
  jobTitle: "Chức danh",
  roleCodes: "Quyền trong trại",
  warehouseIds: "Nơi làm việc",
  warehouseId: "Kho",
  locationId: "Vị trí",
  itemId: "Mặt hàng",
  categoryId: "Danh mục",
  unitId: "Đơn vị tính",
  supplierId: "Nhà cung cấp",
  sourceWarehouseId: "Kho nguồn",
  destinationWarehouseId: "Kho nhận",
  fromWarehouseId: "Kho nguồn",
  toWarehouseId: "Kho nhận",
  assetId: "Tài sản",
  assetCode: "Mã tài sản",
  serialNumber: "Số sê-ri",
  quantity: "Số lượng",
  quantityChange: "Số lượng điều chỉnh",
  actualQuantity: "Số lượng thực tế",
  unitPrice: "Đơn giá",
  price: "Giá",
  cost: "Chi phí",
  amount: "Số tiền",
  minStockLevel: "Tồn tối thiểu",
  trackingMode: "Cách theo dõi",
  kind: "Loại",
  receiptDate: "Ngày nhập",
  issueDate: "Ngày xuất",
  transferDate: "Ngày chuyển",
  countDate: "Ngày kiểm kê",
  scheduledAt: "Ngày bảo trì",
  expectedReturnDate: "Ngày hẹn trả",
  expiryDate: "Hạn sử dụng",
  manufactureDate: "Ngày sản xuất",
  lotCode: "Mã lô",
  imageUrl: "Ảnh",
  sourceUrl: "Liên kết nguồn",
  slug: "Đường dẫn sản phẩm",
  address: "Địa chỉ",
  recipientName: "Tên người nhận",
  shippingFee: "Phí giao hàng",
  items: "Danh sách hàng",
  lines: "Dòng hàng",
  dateFrom: "Ngày bắt đầu",
  dateTo: "Ngày kết thúc",
};

/** Translate known validation failures without displaying submitted values or raw server text. */
export function validationErrorMessage(error: unknown): string | null {
  const failure = error as {
    status?: number;
    details?: { message?: unknown };
    message?: unknown;
  } | null;
  if (typeof error !== "string" && failure?.status !== 400) return null;
  const raw =
    typeof error === "string"
      ? error
      : (failure?.details?.message ?? failure?.message);
  const knownRules: Record<string, string> = {
    "Category does not exist or is inactive":
      "Danh mục không tồn tại hoặc đã ngừng hoạt động. Hãy chọn danh mục khác.",
    "Unit does not exist or is inactive":
      "Đơn vị tính không tồn tại hoặc đã ngừng hoạt động. Hãy chọn đơn vị khác.",
    "Expiry-tracked material must use LOT tracking mode":
      "Vật tư theo dõi hạn sử dụng phải chọn cách theo dõi theo lô.",
    "A damaged return needs a note":
      "Tài sản trả về bị hỏng: phải ghi chú tình trạng hỏng.",
    "At least one field must be provided":
      "Chưa có thông tin để cập nhật. Hãy nhập ít nhất một trường.",
  };
  if (typeof raw === "string" && Object.hasOwn(knownRules, raw))
    return knownRules[raw];
  const messages = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/, (?=[a-zA-Z][a-zA-Z0-9_.]* )/)
      : [];
  const translated: string[] = [];
  for (const message of messages) {
    if (typeof message !== "string") continue;
    const match =
      /^(?:items\.\d+\.|lines\.\d+\.)?([a-zA-Z][a-zA-Z0-9]*) (must .+|should .+|phải gồm .+)$/.exec(
        message,
      );
    if (!match || !Object.hasOwn(labels, match[1])) continue;
    const [, field, rule] = match;
    const numbers = rule.match(/\d+/g) ?? [];
    const reason =
      field === "phone" && /phải gồm/.test(rule)
        ? "phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09."
        : /email/.test(rule)
          ? "phải đúng định dạng email."
          : /longer than or equal to/.test(rule)
            ? `tối thiểu ${numbers[0]} ký tự.`
            : /shorter than or equal to/.test(rule)
              ? `tối đa ${numbers[0]} ký tự.`
              : /longer than/.test(rule)
                ? `tối thiểu ${numbers[0]} ký tự.`
                : /shorter than/.test(rule)
                  ? `tối đa ${numbers[0]} ký tự.`
                  : /not be empty|not be null|should not be empty/.test(rule)
                    ? "không được để trống."
                    : /UUID/.test(rule)
                      ? "lựa chọn không hợp lệ. Hãy chọn lại."
                      : /integer/.test(rule)
                        ? "phải là số nguyên."
                        : /number/.test(rule)
                          ? "phải là số hợp lệ."
                          : /Date|ISO 8601|date/.test(rule)
                            ? "phải là ngày hợp lệ."
                            : /URL/.test(rule)
                              ? "phải là liên kết hợp lệ."
                              : /string/.test(rule)
                                ? "phải là văn bản."
                                : /boolean/.test(rule)
                                  ? "phải là giá trị bật hoặc tắt."
                                  : "giá trị không hợp lệ. Vui lòng kiểm tra lại.";
    translated.push(`${labels[field]}: ${reason}`);
  }
  return translated.length ? [...new Set(translated)].join(" ") : null;
}
