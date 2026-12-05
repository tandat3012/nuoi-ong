import { validationErrorMessage } from "../../../shared/api/validation-error.ts";
import type {
  CreateReceiptInput,
  ReceiptDetail,
  ReceiptLine,
} from '../types/receipt';

const ASSET_QUANTITY = /^1(?:\.0{1,3})?$/;

export function validateReceiptDraft(
  input: CreateReceiptInput,
  orderReturn = false,
): string | null {
  if (!input.warehouseId) return 'Vui lòng chọn kho nhập.';
  if ((input.note?.length ?? 0) > 4000)
    return 'Ghi chú không được quá 4.000 ký tự.';
  if (input.receiptDate) {
    const date = new Date(`${input.receiptDate}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.receiptDate) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== input.receiptDate
    )
      return 'Ngày nhập không hợp lệ.';
  }
  // A failed delivery may bring back nothing usable.
  if (!input.items.length && !orderReturn)
    return 'Vui lòng thêm ít nhất một vật tư.';
  const seenAssets = new Set<string>();
  const seenSerials = new Set<string>();
  for (const [index, line] of input.items.entries()) {
    if (!line.itemId) return `Dòng ${index + 1}: chưa chọn vật tư.`;
    if (
      !/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/.test(line.quantity) ||
      !/[1-9]/.test(line.quantity)
    )
      return `Dòng ${index + 1}: số lượng phải lớn hơn 0, tối đa 15 chữ số nguyên và 3 chữ số thập phân.`;
    if (
      line.unitPrice !== undefined &&
      !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(line.unitPrice)
    )
      return `Dòng ${index + 1}: đơn giá phải không âm, tối đa 16 chữ số nguyên và 2 chữ số thập phân.`;
    if ((line.note?.length ?? 0) > 4000)
      return `Dòng ${index + 1}: ghi chú không được quá 4.000 ký tự.`;
    if (line.lotId !== undefined) {
      if (!line.lotId) return `Dòng ${index + 1}: chưa chọn lô có sẵn.`;
      if (
        line.supplierLotNumber !== undefined ||
        line.manufacturedDate ||
        line.expiryDate
      )
        return `Dòng ${index + 1}: lô có sẵn không nhận số lô trên hàng hoặc ngày mới.`;
    } else {
      // Supplier numbers are optional and may repeat, even within one receipt.
      if ((line.supplierLotNumber?.trim().length ?? 0) > 100)
        return `Dòng ${index + 1}: số lô trên hàng không được quá 100 ký tự.`;
      for (const value of [line.manufacturedDate, line.expiryDate]) {
        if (value && !isValidDate(value))
          return `Dòng ${index + 1}: ngày của lô không hợp lệ.`;
      }
      if (expiryBeforeManufactured(line))
        return `Dòng ${index + 1}: hạn sử dụng phải từ ngày sản xuất trở đi.`;
    }
    if (line.assetCode !== undefined) {
      const assetCode = line.assetCode.trim();
      if (!assetCode || assetCode.length > 100)
        return `Dòng ${index + 1}: mã tài sản phải có từ 1 đến 100 ký tự.`;
      if (!ASSET_QUANTITY.test(line.quantity))
        return `Dòng ${index + 1}: tài sản phải có số lượng bằng 1.`;
      if (!line.locationId)
        return `Dòng ${index + 1}: chọn vị trí trong kho cho tài sản.`;
      if (seenAssets.has(assetCode))
        return `Dòng ${index + 1}: mã tài sản bị trùng trong phiếu.`;
      seenAssets.add(assetCode);
    }
    if (line.assetCondition === '')
      return `Dòng ${index + 1}: chọn kết quả kiểm nhận của tài sản trả về.`;
    if (line.serialNumber) {
      if (line.serialNumber.length > 255)
        return `Dòng ${index + 1}: số serial không được quá 255 ký tự.`;
      if (seenSerials.has(line.serialNumber))
        return `Dòng ${index + 1}: số serial bị trùng trong phiếu.`;
      seenSerials.add(line.serialNumber);
    }
  }
  return null;
}

export type ReceiptLineFieldErrors = {
  quantity?: string;
  unitPrice?: string;
  lotId?: string;
  supplierLotNumber?: string;
  manufacturedDate?: string;
  expiryDate?: string;
  assetCode?: string;
  serialNumber?: string;
  locationId?: string;
  assetCondition?: string;
  note?: string;
};

export type ReceiptDraftFieldErrors = {
  warehouseId?: string;
  receiptDate?: string;
  note?: string;
  items?: string;
  lines: Record<number, ReceiptLineFieldErrors>;
};

export function validateReceiptDraftFields(
  input: CreateReceiptInput,
  orderReturn = false,
): ReceiptDraftFieldErrors {
  const errors: ReceiptDraftFieldErrors = { lines: {} };
  if (!input.warehouseId) errors.warehouseId = 'Vui lòng chọn kho nhập.';
  if ((input.note?.length ?? 0) > 4000)
    errors.note = 'Ghi chú không được quá 4.000 ký tự.';
  if (input.receiptDate && !isValidDate(input.receiptDate))
    errors.receiptDate = 'Ngày nhập không hợp lệ.';
  if (!input.items.length && !orderReturn)
    errors.items = 'Vui lòng thêm ít nhất một vật tư.';
  const seenAssets = new Set<string>();
  const seenSerials = new Set<string>();
  for (const [index, line] of input.items.entries()) {
    const row: ReceiptLineFieldErrors = {};
    if (
      !/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/.test(line.quantity) ||
      !/[1-9]/.test(line.quantity)
    ) {
      row.quantity = 'Số lượng phải lớn hơn 0, tối đa 3 chữ số thập phân.';
    }
    if (
      line.unitPrice !== undefined &&
      !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(line.unitPrice)
    ) {
      row.unitPrice = 'Đơn giá phải không âm, tối đa 2 chữ số thập phân.';
    }
    if ((line.note?.length ?? 0) > 4000) {
      row.note = 'Ghi chú dòng không được quá 4.000 ký tự.';
    }
    if (line.lotId !== undefined) {
      if (!line.lotId) row.lotId = 'Vui lòng chọn lô có sẵn.';
    } else {
      if ((line.supplierLotNumber?.trim().length ?? 0) > 100)
        row.supplierLotNumber = 'Số lô trên hàng không được quá 100 ký tự.';
      if (line.manufacturedDate && !isValidDate(line.manufacturedDate))
        row.manufacturedDate = 'Ngày sản xuất không hợp lệ.';
      if (line.expiryDate && !isValidDate(line.expiryDate))
        row.expiryDate = 'Hạn sử dụng không hợp lệ.';
      else if (expiryBeforeManufactured(line))
        row.expiryDate = 'Hạn sử dụng phải từ ngày sản xuất trở đi.';
    }
    if (line.assetCode !== undefined) {
      const assetCode = line.assetCode.trim();
      if (!assetCode || assetCode.length > 100)
        row.assetCode = 'Mã tài sản phải có từ 1 đến 100 ký tự.';
      else if (seenAssets.has(assetCode))
        row.assetCode = 'Mã tài sản bị trùng trong phiếu.';
      else seenAssets.add(assetCode);
      if (!line.locationId)
        row.locationId = 'Vui lòng chọn vị trí trong kho cho tài sản.';
    }
    if (line.assetCondition === '')
      row.assetCondition = 'Vui lòng chọn kết quả kiểm nhận của tài sản trả về.';
    if (line.serialNumber) {
      if (line.serialNumber.length > 255)
        row.serialNumber = 'Số serial không được quá 255 ký tự.';
      else if (seenSerials.has(line.serialNumber))
        row.serialNumber = 'Số serial bị trùng trong phiếu.';
      else seenSerials.add(line.serialNumber);
    }
    if (Object.keys(row).length > 0) errors.lines[index] = row;
  }
  return errors;
}

export function hasReceiptDraftFieldErrors(errors: ReceiptDraftFieldErrors) {
  return Boolean(
    errors.warehouseId ||
      errors.receiptDate ||
      errors.note ||
      errors.items ||
      Object.keys(errors.lines).length > 0,
  );
}

export function expiryBeforeManufactured(line: {
  manufacturedDate?: string;
  expiryDate?: string;
}) {
  return Boolean(
    line.manufacturedDate &&
      line.expiryDate &&
      line.expiryDate < line.manufacturedDate,
  );
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

// An order return may hold the shipped assets themselves, or nothing usable at all.
const supportedLines = (detail: ReceiptDetail) =>
  (detail.items.length > 0 || Boolean(detail.orderReturn)) &&
  detail.items.every((line) => supportedLine(line, Boolean(detail.orderReturn)));

// An internal return is not edited: cancel it and record it again from the issue.
export function supportsQuantityDraftEdit(detail: ReceiptDetail) {
  return (
    detail.receipt.status === 'DRAFT' &&
    !detail.receipt.sourceIssueId &&
    supportedLines(detail)
  );
}

export function supportsQuantityDraftConfirm(detail: ReceiptDetail) {
  return (
    ['DRAFT', 'PENDING_APPROVAL'].includes(detail.receipt.status) &&
    supportedLines(detail)
  );
}

function supportedLine(line: ReceiptLine, orderReturn: boolean) {
  const mode = line.trackingMode;
  if (!mode || (line.assetId && !(orderReturn && mode === 'ASSET')))
    return false;
  if (mode === 'QUANTITY')
    return (
      !line.lotId &&
      !line.supplierLotNumber &&
      !line.manufacturedDate &&
      !line.expiryDate &&
      !line.assetCode &&
      !line.serialNumber &&
      !line.locationId
    );
  if (mode === 'ASSET')
    return Boolean(
      !line.lotId &&
        line.assetCode?.trim() &&
        ASSET_QUANTITY.test(line.quantity) &&
        !line.supplierLotNumber &&
        !line.manufacturedDate &&
        !line.expiryDate &&
        (line.serialNumber?.length ?? 0) <= 255,
    );
  if (line.assetCode || line.serialNumber || line.locationId) return false;
  // An existing lot carries its own numbers and dates.
  if (line.lotId)
    return (
      !line.supplierLotNumber && !line.manufacturedDate && !line.expiryDate
    );
  // A new lot needs no supplier number: its internal code is assigned on confirmation.
  return Boolean(
    (!line.manufacturedDate || isValidDate(line.manufacturedDate)) &&
      (!line.expiryDate || isValidDate(line.expiryDate)) &&
      (!line.manufacturedDate ||
        !line.expiryDate ||
        line.expiryDate >= line.manufacturedDate),
  );
}

const SAVE_ERRORS: [RegExp, string][] = [
  [
    /Selected lot not found/,
    'Lô đã chọn không còn tồn tại cho vật tư này. Hãy chọn lại lô.',
  ],
  [
    /return receipt cannot receive more/,
    'Phiếu hàng trả về chỉ nhận tối đa đúng mặt hàng, lô, tài sản và số lượng đơn đã xuất.',
  ],
  [
    /keep the lineId of a shipped asset/,
    'Phiếu hàng trả chỉ nhận lại đúng các tài sản đơn đã xuất. Tải lại phiếu rồi sửa.',
  ],
  [
    /returned asset needs its inspected condition/,
    'Chọn kết quả kiểm nhận (đạt/hỏng) cho từng tài sản trả về.',
  ],
  [
    /asset that left the farm can be received back/,
    'Tài sản này không ở trạng thái đã bán ra nên không nhận trả về được.',
  ],
  [
    /assetCondition is only for assets returned/,
    'Kết quả kiểm nhận chỉ dùng cho tài sản trả về từ đơn hàng.',
  ],
  [
    /lotId only selects/,
    'Lô có sẵn chỉ dùng cho vật tư theo lô và không kèm số lô trên hàng hoặc ngày mới.',
  ],
  [/Expiry date cannot be earlier/, 'Hạn sử dụng phải từ ngày sản xuất trở đi.'],
  [
    /ASSET receipt lines require a location/,
    'Tài sản phải có vị trí trong kho. Sửa phiếu và chọn vị trí cho từng tài sản.',
  ],
];

/** Vietnamese text for an API rejection this module knows, else `null`. */
export function knownReceiptError(message: string) {
  return SAVE_ERRORS.find(([pattern]) => pattern.test(message))?.[1] ?? null;
}

/** Vietnamese message for a failed draft save; `null` status means no response. */
export function receiptSaveErrorMessage(
  status: number | null,
  message: string,
  action: 'tạo' | 'cập nhật',
) {
  if (status === 400) {
    const validation = validationErrorMessage(message);
    if (validation) return validation;
  }
  if (status === 403)
    return `Bạn không có quyền ${action} phiếu nhập trong trang trại này.`;
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 409) {
    if (/Selected lot not found/i.test(message)) return 'Lô đã chọn không còn tồn tại cho vật tư này. Hãy chọn lại lô.';
    if (/warehouse.*active|warehouse.*exist/i.test(message)) return 'Kho nhập không còn hoạt động. Hãy chọn kho khác.';
    if (/can be|status|state/i.test(message)) return 'Phiếu đã đổi trạng thái và không thể lưu thao tác này. Hãy tải lại chi tiết phiếu.';
    return `Không thể ${action} phiếu nhập vì dữ liệu đã thay đổi. Hãy tải lại phiếu rồi thử lại.`;
  }
  if (status === 400 || status === 404)
    return (
      knownReceiptError(message) ??
      'Dữ liệu phiếu không hợp lệ hoặc không còn khả dụng. Kiểm tra mặt hàng, số lượng, lô và vị trí tài sản.'
    );
  return `Chưa xác nhận được kết quả ${action}. Hãy tải lại danh sách trước khi gửi lại.`;
}

/** A new draft opened already filled in, e.g. from the sales-stock "Nhập thêm" link. */
export type ReceiptPreset = {
  warehouse: { id: string; label: string };
  item?: { id: string; label: string; trackingMode: 'QUANTITY' | 'LOT' | 'ASSET' };
};

export function receiptPresetHref({ warehouse, item }: ReceiptPreset) {
  const query = new URLSearchParams({
    new: '1',
    warehouseId: warehouse.id,
    warehouseLabel: warehouse.label,
    ...(item && {
      itemId: item.id,
      itemLabel: item.label,
      trackingMode: item.trackingMode,
    }),
  });
  return `/receipts?${query}`;
}

export function receiptPresetFromQuery(
  params: Pick<URLSearchParams, 'get'>,
): ReceiptPreset | null {
  const warehouseId = params.get('warehouseId');
  // An open document wins, so reloading after a save does not reopen the form.
  if (params.get('new') !== '1' || !warehouseId || params.get('id')) return null;
  const itemId = params.get('itemId');
  const trackingMode = params.get('trackingMode');
  return {
    warehouse: { id: warehouseId, label: params.get('warehouseLabel') || 'Kho' },
    ...(itemId &&
      (trackingMode === 'QUANTITY' || trackingMode === 'LOT' || trackingMode === 'ASSET') && {
        item: { id: itemId, label: params.get('itemLabel') || 'Vật tư', trackingMode },
      }),
  };
}
