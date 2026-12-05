export type OrderStatus =
  | "PENDING"
  | "PREPARING"
  | "CONFIRMED"
  | "SHIPPING"
  | "COMPLETED"
  | "CANCELLED"
  | "RETURNING"
  | "RETURNED";
export type PaymentMethod = "COD" | "BANK_TRANSFER";
export type PaymentStatus = "UNPAID" | "PAID";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Chờ xác nhận",
  PREPARING: "Đang chuẩn bị hàng",
  CONFIRMED: "Đã xác nhận",
  SHIPPING: "Đang giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  RETURNING: "Đang trả về kho",
  RETURNED: "Đã trả về kho",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Chưa thanh toán",
  PAID: "Đã thanh toán",
};

export interface Order {
  id: string;
  orderNumber: number;
  code: string;
  userId: string;
  farmId: string;
  warehouseId: string;
  recipientName: string;
  phone: string;
  address: string;
  /** Null on orders placed before delivery regions existed. */
  region: StoreRegion | null;
  note: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: string;
  shippingFee: string;
  total: string;
  stockIssueId: string | null;
  cancelReason: string | null;
  confirmedAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  paidAt: string | null;
  paidByMemberId: string | null;
  paymentTransactionId: string | null;
  handledByMemberId: string | null;
  /** Who took the order out for delivery; cleared when the delivery is returned. */
  shipperMemberId: string | null;
  /** A store manager received the COD cash from the shipper. */
  codRemittedAt: string | null;
  codRemittedByMemberId: string | null;
  /** Daily COD settlement batch this order belongs to while pending or confirmed. */
  codSettlementId: string | null;
  /** Manual refund of a paid order that was cancelled or returned. */
  refundAmount: string | null;
  refundReference: string | null;
  refundedAt: string | null;
  refundedByMemberId: string | null;
  /** Stock receipt bringing a failed delivery back into the sales warehouse. */
  returnReceiptId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  productId: string;
  itemId: string;
  productName: string;
  variantName: string;
  unitPrice: string;
  quantity: number;
  stockQuantity: string;
  lineTotal: string;
  /** Equipment/tool warranty when sold (0 = none); null for materials and pre-warranty orders. */
  warrantyMonths?: number | null;
}

/** Fields only staff endpoints return. */
type StaffOrderField =
  | "farmId"
  | "warehouseId"
  | "stockIssueId"
  | "paidByMemberId"
  | "paymentTransactionId"
  | "handledByMemberId"
  | "shipperMemberId"
  | "codRemittedByMemberId"
  | "codSettlementId"
  | "refundedByMemberId"
  | "returnReceiptId";
export interface CustomerDeliveredAsset {
  assetCode: string;
  serialNumber: string | null;
}

export type CustomerOrder = Omit<Order, StaffOrderField>;
export type CustomerOrderItem = Omit<OrderItem, "itemId"> & {
  /** Base inventory unit used to render the converted order quantity. */
  unitSymbol?: string | null;
  unitName?: string | null;
  productSlug?: string | null;
  imageUrl?: string | null;
  deliveredAssets?: CustomerDeliveredAsset[];
};

export interface OrderCustomer {
  id: string;
  fullName: string | null;
  email: string;
}

export type PaymentProvider = "SEPAY" | "SIMULATOR" | "MANUAL";
export type PaymentResult =
  | "MATCHED"
  | "AMOUNT_MISMATCH"
  | "ORDER_NOT_FOUND"
  | "ORDER_NOT_PAYABLE"
  | "ALREADY_PAID"
  | "WRONG_ACCOUNT";

export const PAYMENT_RESULT_LABELS: Record<PaymentResult, string> = {
  MATCHED: "Khớp đơn",
  AMOUNT_MISMATCH: "Sai số tiền",
  ORDER_NOT_FOUND: "Không tìm thấy đơn",
  ORDER_NOT_PAYABLE: "Đơn không nhận chuyển khoản",
  ALREADY_PAID: "Đơn đã thanh toán",
  WRONG_ACCOUNT: "Sai tài khoản nhận",
};

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProvider, string> = {
  SEPAY: "SePay",
  SIMULATOR: "Giả lập",
  MANUAL: "Đối soát tay",
};

/** A bank transfer reported to the store, matched to an order or not. */
export interface PaymentTransaction {
  id: string;
  farmId: string;
  provider: PaymentProvider;
  providerTxId: string;
  accountNumber: string;
  amount: string;
  content: string;
  transactionAt: string;
  orderId: string | null;
  orderCode: string | null;
  result: PaymentResult;
  createdByMemberId: string | null;
  createdAt: string;
}

export type OrderPaymentTransaction = Pick<
  PaymentTransaction,
  | "id"
  | "provider"
  | "amount"
  | "content"
  | "result"
  | "transactionAt"
  | "createdAt"
>;

/** VietQR and account details while a bank-transfer order awaits payment. */
export interface OrderTransferInstructions {
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  content: string;
  qrSvg: string;
}

export interface OrderDetail {
  order: Order;
  items: OrderItem[];
  stockIssue: { id: string; issueCode: string | null; status: string } | null;
  customer: OrderCustomer;
  payments: OrderPaymentTransaction[];
  /** Top-up transfers from source warehouses into the sales warehouse. */
  replenishments: OrderReplenishment[];
  shipper: { memberId: string; fullName: string } | null;
  codSettlement?: { id: string; code: string; status: string } | null;
  /** Take, return and delivered steps, oldest first. */
  deliveryLog: OrderDeliveryLogEntry[];
  /** Serialised units handed over (sale + confirmed warranty exchanges); staff only. */
  deliveredAssets?: DeliveredAsset[];
}

export interface DeliveredAsset {
  id: string;
  itemId: string;
  assetCode: string;
  serialNumber: string | null;
}

export type DeliveryAction =
  | "DELIVERY_ASSIGN"
  | "DELIVERY_HANDOVER"
  | "DELIVERY_CLAIM"
  | "DELIVERY_RETURN"
  | "DELIVERY_COMPLETE"
  | "PAYMENT_RECONCILE"
  | "COD_REMIT"
  | "REFUND"
  | "RETURN_TO_WAREHOUSE"
  | "RETURN_RECEIVED"
  | "RETURN_REJECTED";

export interface OrderDeliveryLogEntry {
  action: DeliveryAction;
  actorName: string | null;
  data: {
    reason?: string;
    collectedCod?: boolean;
    reference?: string;
    amount?: string;
  } | null;
  createdAt: string;
}

export interface OrderReplenishment {
  id: string;
  transferCode: string | null;
  status: string;
  fromWarehouseName: string;
}

export interface CustomerOrderDetail {
  order: CustomerOrder;
  items: CustomerOrderItem[];
  customer: OrderCustomer;
  payment: OrderTransferInstructions | null;
  /** After-sales requests staff recorded for this order (read only). */
  warranties?: CustomerWarranty[];
}

export interface CustomerWarranty {
  id: string;
  code: string;
  productName: string;
  variantName: string;
  quantity: number;
  assetCode?: string | null;
  assetSerialNumber?: string | null;
  kind: "WARRANTY" | "PAID_REPAIR";
  status: string;
  result: string | null;
  quoteAmount: string | null;
  resolution: "RETURN" | "EXCHANGE" | null;
  receivedAt: string;
  closedAt: string | null;
}

export type StoreRegion = "NORTH" | "CENTRAL" | "SOUTH";

export interface CreateOrderInput {
  idempotencyKey: string;
  recipientName: string;
  phone: string;
  address: string;
  region: StoreRegion;
  note?: string;
  paymentMethod: PaymentMethod;
  /** The fee shown at checkout; the API rejects the order if the region's fee changed. */
  expectedShippingFee?: string;
  items: { variantId: string; quantity: number; expectedUnitPrice?: string }[];
}

export interface StoreOrderFilters {
  page: number;
  pageSize: number;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  from?: string;
  to?: string;
  q?: string;
  customerId?: string;
  /** Delivered COD orders whose cash no manager has received yet. */
  codPending?: boolean;
}

export interface StoreOrderCustomerProfile {
  customer: OrderCustomer;
  orderCount: number;
  completedCount: number;
  totalSpent: string;
  products: {
    variantId: string;
    productName: string;
    variantName: string;
    quantity: number;
    total: string;
  }[];
}

export interface StoreOrderStats {
  counts: Record<OrderStatus, number>;
  revenue: string;
  shippingFees: string;
  completedOrders: number;
  averageOrderValue: string;
  daily: { date: string; revenue: string; completedOrders: number }[];
  topProducts: {
    productId: string;
    name: string;
    quantity: number;
    revenue: string;
  }[];
  topCustomers: {
    userId: string;
    name: string | null;
    email: string;
    orderCount: number;
    revenue: string;
  }[];
}
