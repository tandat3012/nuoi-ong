"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Minus, Package, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import { useCart } from "@/features/commerce/cart/hooks/use-cart";
import { CartRegionCheck } from "@/features/commerce/cart/components/cart-region-check";
import { useStoreRegion } from "@/features/commerce/region/region-context";
import {
  parseSplitGroups,
  splitOrderSuggestions,
} from "@/features/commerce/region/region.logic";
import type { CartItem } from "@/features/commerce/cart/types/cart";
import {
  calculateCartTotals,
  isValidCartPrice,
} from "@/features/commerce/cart/components/cart.logic";
import { Button } from "@/shared/components/ui/button";
import { FieldError } from "@/shared/components/ui/field-error";
import { Input } from "@/shared/components/ui/input";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
import { formatVndCurrency } from "@/shared/lib/currency";
import { imageLoader } from "@/shared/lib/cloudinary-image";
import { ApiError } from "@/shared/api/client";
import {
  beginOrderAttempt,
  canonicalOrderPayload,
  isDefiniteOrderFailure,
  loadOrderAttempt,
  orderErrorMessage,
  parseOrderAttemptPayload,
  storeRegionLabels,
  updateOrderAttempt,
  type OrderAttempt,
} from "@/features/commerce/orders/order.logic";
import { createCustomerOrder } from "@/features/commerce/orders/orders.api";
import type {
  CreateOrderInput,
  PaymentMethod,
  StoreRegion,
} from "@/features/commerce/orders/types/order";
import {
  getStorePaymentMethods,
  type StorePaymentMethods,
} from "@/features/commerce/orders/payment-methods.api";
import {
  getStoreShippingFees,
  type StoreShippingFees,
} from "@/features/commerce/orders/shipping-fees.api";

type CheckoutFields = {
  recipientName: string;
  phone: string;
  address: string;
  note: string;
  paymentMethod: PaymentMethod;
};

function cartSnapshotKey(items: CartItem[]) {
  return JSON.stringify(
    items
      .map((item) => [
        item.variantId,
        item.quantity,
        item.unitPrice,
        item.verification,
        item.inStock,
        item.isUnavailable,
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
}

function priceSignature(items: CartItem[]) {
  return JSON.stringify(
    items
      .map((item) => [item.variantId, item.unitPrice])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
}

function canSubmitItems(items: CartItem[]) {
  return (
    items.length > 0 &&
    items.every(
      (item) =>
        item.verification === "verified" &&
        item.inStock &&
        !item.isUnavailable &&
        Boolean(item.variantId) &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 10000 &&
        isValidCartPrice(item.unitPrice),
    )
  );
}

function cartOrderItems(items: CartItem[]) {
  return items.map((item) => ({
    variantId: item.variantId!,
    quantity: item.quantity,
    expectedUnitPrice: String(item.unitPrice),
  }));
}

function sameCartContent(
  cart: CartItem[],
  submitted: Omit<CreateOrderInput, "idempotencyKey">["items"],
) {
  const normalize = (lines: { variantId: string; quantity: number }[]) =>
    lines
      .map(({ variantId, quantity }) => [variantId, quantity])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return (
    JSON.stringify(
      normalize(
        cart.map((item) => ({
          variantId: item.variantId ?? "",
          quantity: item.quantity,
        })),
      ),
    ) === JSON.stringify(normalize(submitted))
  );
}

/** Order errors, plus which cart lines could be separate orders after a CART_NOT_FULFILLABLE. */
function failureMessage(failure: unknown, items: CartItem[]) {
  const groups =
    failure instanceof ApiError ? parseSplitGroups(failure.details) : null;
  return groups
    ? `${orderErrorMessage(failure)} Gợi ý: ${splitOrderSuggestions(groups, items).join("; ")}.`
    : orderErrorMessage(failure);
}

function validateFields(
  fields: CheckoutFields,
  region: StoreRegion | null,
): Record<string, string> {
  // Mirrors CreateStoreOrderDto so most mistakes are caught before the request.
  const errors: Record<string, string> = {};
  const recipientName = fields.recipientName.trim();
  const phone = fields.phone.trim();
  const address = fields.address.trim();
  if (!recipientName) errors.recipientName = "Vui lòng nhập tên người nhận.";
  else if (recipientName.length > 255)
    errors.recipientName = "Tên người nhận không được quá 255 ký tự.";
  if (!phone) errors.phone = "Vui lòng nhập số điện thoại.";
  else if (!/^0[35789][0-9]{8}$/.test(phone))
    errors.phone =
      "Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.";
  if (!region) errors.region = "Vui lòng chọn miền giao hàng.";
  if (!address) errors.address = "Vui lòng nhập địa chỉ giao hàng.";
  else if (address.length < 5)
    errors.address = "Địa chỉ giao hàng quá ngắn, cần ít nhất 5 ký tự.";
  else if (address.length > 2000)
    errors.address = "Địa chỉ giao hàng không được quá 2.000 ký tự.";
  if (fields.note.trim().length > 2000)
    errors.note = "Ghi chú không được quá 2.000 ký tự.";
  return errors;
}

export function CheckoutPage() {
  const request = useAuthenticatedRequest();
  const router = useRouter();
  const { isLoaded, userId } = useAuth();
  const {
    items,
    isHydrated,
    isReconciling,
    isCheckoutSubmitting,
    reconcileCart,
    updateQuantity,
    removeItem,
    clearCart,
    setCheckoutSubmitting,
  } = useCart();
  const storeRegion = useStoreRegion();
  const { setRegion } = storeRegion;
  const [fields, setFields] = useState<CheckoutFields>({
    recipientName: "",
    phone: "",
    address: "",
    note: "",
    paymentMethod: "COD",
  });
  const [verified, setVerified] = useState<{
    key: string;
    items: CartItem[];
  } | null>(null);
  const [acceptedPrices, setAcceptedPrices] = useState("");
  const [attempt, setAttempt] = useState<OrderAttempt | null>(null);
  const [attemptReady, setAttemptReady] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };
  const submitPending = useRef(false);
  const autoVerifiedKey = useRef<string | null>(null);
  const currentKey = cartSnapshotKey(items);
  const verificationIsCurrent = verified?.key === currentKey;
  const checkoutItems =
    verificationIsCurrent && verified ? verified.items : items;
  const hasChangedPrices = checkoutItems.some((item) => item.isPriceChanged);
  const currentPriceSignature = priceSignature(checkoutItems);
  const [paymentMethods, setPaymentMethods] =
    useState<StorePaymentMethods | null>(null);
  const [paymentMethodsStatus, setPaymentMethodsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [paymentMethodsAttempt, setPaymentMethodsAttempt] = useState(0);
  const bankTransfer = paymentMethods?.bankTransfer ?? null;
  const bankTransferAvailable = Boolean(bankTransfer);
  const totals = useMemo(
    () => calculateCartTotals(checkoutItems),
    [checkoutItems],
  );
  const [shippingFees, setShippingFees] = useState<
    StoreShippingFees | "error" | null
  >(null);
  const [shippingFeesAttempt, setShippingFeesAttempt] = useState(0);
  const shippingFee =
    storeRegion.region && shippingFees && shippingFees !== "error"
      ? shippingFees[storeRegion.region]
      : undefined;
  const orderTotal =
    totals.subtotal !== null && shippingFee !== undefined
      ? totals.subtotal + Number(shippingFee)
      : null;

  function loadShippingFees() {
    return getStoreShippingFees()
      .then(setShippingFees)
      .catch(() => setShippingFees("error"));
  }

  useEffect(() => {
    void loadShippingFees();
  }, [shippingFeesAttempt]);

  useEffect(() => {
    let active = true;
    void getStorePaymentMethods()
      .then((methods) => {
        if (active) {
          setPaymentMethods(methods);
          setPaymentMethodsStatus("ready");
        }
      })
      .catch(() => {
        if (active) {
          setPaymentMethods(null);
          setPaymentMethodsStatus("error");
        }
      });
    return () => {
      active = false;
    };
  }, [paymentMethodsAttempt]);

  useEffect(() => {
    if (!isLoaded) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = userId
          ? loadOrderAttempt(window.sessionStorage, userId)
          : null;
        setAttempt(saved);
        const savedPayload = saved && parseOrderAttemptPayload(saved.payload);
        if (savedPayload) {
          setFields({
            recipientName: savedPayload.recipientName,
            phone: savedPayload.phone,
            address: savedPayload.address,
            note: savedPayload.note ?? "",
            paymentMethod: savedPayload.paymentMethod,
          });
          // A pending retry must resend its own region.
          setRegion(savedPayload.region);
        }
      } catch {
        setError(
          "Không thể đọc lần gửi đơn trước từ phiên trình duyệt. Hãy tải lại trang hoặc liên hệ cửa hàng.",
        );
      } finally {
        setAttemptReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, [isLoaded, userId, setRegion]);

  async function verifyCart() {
    if (
      !isHydrated ||
      !items.length ||
      attempt?.state === "pending" ||
      isVerifying ||
      isCheckoutSubmitting
    )
      return;
    setIsVerifying(true);
    setError(null);
    setVerified(null);
    setAcceptedPrices("");
    try {
      const snapshot = await reconcileCart();
      setVerified({ key: cartSnapshotKey(snapshot), items: snapshot });
    } catch {
      setError("Không thể cập nhật giá và tồn kho. Vui lòng thử lại.");
    } finally {
      setIsVerifying(false);
    }
  }

  // Re-check price and stock automatically whenever the cart content changes;
  // once per cart state, so a failed check waits for the manual retry.
  useEffect(() => {
    if (
      !isHydrated ||
      !items.length ||
      verificationIsCurrent ||
      isVerifying ||
      isReconciling ||
      isCheckoutSubmitting ||
      attempt?.state === "pending" ||
      autoVerifiedKey.current === currentKey
    )
      return;
    autoVerifiedKey.current = currentKey;
    queueMicrotask(() => void verifyCart());
  });

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitPending.current || isCheckoutSubmitting) return;
    if (!attemptReady) {
      setError("Đang kiểm tra lần gửi đơn trước. Vui lòng chờ.");
      return;
    }
    if (attempt?.state === "pending") {
      setError(
        "Hãy dùng “Kiểm tra lại lần đặt trước” để gửi lại đúng yêu cầu chưa xác định.",
      );
      return;
    }
    const nextFieldErrors = validateFields(fields, storeRegion.region);
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError("Vui lòng kiểm tra lại thông tin nhận hàng bị báo đỏ bên dưới.");
      return;
    }
    setFieldErrors({});
    if (!verificationIsCurrent || !verified) {
      setError(
        "Đang cập nhật giá và tồn kho mới nhất. Vui lòng chờ giây lát rồi đặt hàng.",
      );
      return;
    }
    if (!canSubmitItems(verified.items)) {
      setError(
        "Có sản phẩm đã hết hàng hoặc không còn bán. Hãy cập nhật giỏ rồi thử lại.",
      );
      return;
    }
    if (fields.paymentMethod === "BANK_TRANSFER" && !bankTransferAvailable) {
      setError(
        paymentMethodsStatus === "error"
          ? "Không tải được phương thức thanh toán. Hãy thử tải lại hoặc chọn COD."
          : "Chưa có hướng dẫn chuyển khoản. Vui lòng chọn COD hoặc liên hệ cửa hàng.",
      );
      return;
    }

    if (shippingFee === undefined) {
      setError(
        "Chưa tải được phí giao hàng. Vui lòng tải lại trang rồi đặt hàng.",
      );
      return;
    }

    const currentInput = {
      recipientName: fields.recipientName.trim(),
      phone: fields.phone.trim(),
      address: fields.address.trim(),
      region: storeRegion.region!,
      note: fields.note.trim() || undefined,
      paymentMethod: fields.paymentMethod,
      expectedShippingFee: shippingFee,
      items: cartOrderItems(verified.items),
    } satisfies Omit<CreateOrderInput, "idempotencyKey">;
    const input: Omit<CreateOrderInput, "idempotencyKey"> = currentInput;
    const payload = canonicalOrderPayload(currentInput);
    if (hasChangedPrices && acceptedPrices !== currentPriceSignature) {
      setError(
        "Giá đã thay đổi. Hãy kiểm tra giá mới và xác nhận trước khi đặt hàng.",
      );
      return;
    }
    if (!userId) {
      setError("Phiên đăng nhập chưa sẵn sàng. Vui lòng tải lại trang.");
      return;
    }

    submitPending.current = true;
    setIsSubmitting(true);
    setCheckoutSubmitting(true);
    setError(null);
    let activeAttempt: OrderAttempt | null = null;
    try {
      const orderAttempt = beginOrderAttempt(
        window.sessionStorage,
        userId,
        payload,
        () => {
          if (!globalThis.crypto?.randomUUID)
            throw new Error("Không thể tạo mã yêu cầu trong trình duyệt này.");
          return globalThis.crypto.randomUUID();
        },
      );
      activeAttempt = orderAttempt;
      updateOrderAttempt(
        window.sessionStorage,
        userId,
        orderAttempt,
        "pending",
      );
      setAttempt({ ...orderAttempt, state: "pending" });
      const { data } = await createCustomerOrder(request, {
        ...input,
        idempotencyKey: orderAttempt.key,
      });
      setCheckoutSubmitting(false);
      clearCart();
      updateOrderAttempt(
        window.sessionStorage,
        userId,
        orderAttempt,
        "succeeded",
        data.order.id,
      );
      setAttempt({
        ...orderAttempt,
        state: "succeeded",
        orderId: data.order.id,
      });
      router.push(`/orders/${encodeURIComponent(data.order.id)}`);
    } catch (failure: unknown) {
      const knownFailure =
        failure instanceof ApiError && isDefiniteOrderFailure(failure.status);
      const orderAttempt = activeAttempt;
      if (knownFailure && orderAttempt && userId)
        updateOrderAttempt(
          window.sessionStorage,
          userId,
          orderAttempt,
          "failed",
        );
      if (knownFailure && orderAttempt)
        setAttempt({ ...orderAttempt, state: "failed" });
      setError(
        failure instanceof Error &&
          failure.message.startsWith("UNRESOLVED_ATTEMPT")
          ? "Lần gửi trước chưa có kết quả xác định. Chỉ có thể gửi lại cùng nội dung đó; hãy mở Đơn hàng để kiểm tra trước."
          : failure instanceof Error &&
              failure.message.startsWith("STORAGE_UNAVAILABLE")
            ? "Không thể lưu mã chống tạo đơn trùng trong phiên này. Hãy bật session storage rồi thử lại."
            : failureMessage(failure, items),
      );
      const code =
        failure instanceof ApiError &&
        failure.details &&
        typeof failure.details === "object" &&
        "code" in failure.details
          ? failure.details.code
          : null;
      if (knownFailure && code === "PRICE_CHANGED") {
        try {
          const snapshot = await reconcileCart();
          setVerified({ key: cartSnapshotKey(snapshot), items: snapshot });
          setAcceptedPrices("");
        } catch {
          // The error above still explains why the order was not sent.
        }
      }
      if (knownFailure && code === "SHIPPING_FEE_CHANGED")
        await loadShippingFees();
    } finally {
      submitPending.current = false;
      setIsSubmitting(false);
      setCheckoutSubmitting(false);
    }
  }

  async function retrySavedOrder() {
    if (
      !attemptReady ||
      !attempt ||
      attempt.state !== "pending" ||
      !userId ||
      submitPending.current ||
      isCheckoutSubmitting
    )
      return;
    const input = parseOrderAttemptPayload(attempt.payload);
    if (!input) {
      setError(
        "Lần gửi trước bị lỗi dữ liệu trong phiên trình duyệt; không thể gửi lại an toàn.",
      );
      return;
    }
    const saved = attempt;
    submitPending.current = true;
    setIsSubmitting(true);
    setCheckoutSubmitting(true);
    setError(null);
    updateOrderAttempt(window.sessionStorage, userId, saved, "pending");
    try {
      const { data } = await createCustomerOrder(request, {
        ...input,
        idempotencyKey: saved.key,
      });
      setCheckoutSubmitting(false);
      if (sameCartContent(items, input.items)) clearCart();
      updateOrderAttempt(
        window.sessionStorage,
        userId,
        saved,
        "succeeded",
        data.order.id,
      );
      setAttempt({ ...saved, state: "succeeded", orderId: data.order.id });
      router.push(`/orders/${encodeURIComponent(data.order.id)}`);
    } catch (failure: unknown) {
      const knownFailure =
        failure instanceof ApiError && isDefiniteOrderFailure(failure.status);
      if (knownFailure) {
        updateOrderAttempt(window.sessionStorage, userId, saved, "failed");
        setAttempt({ ...saved, state: "failed" });
      }
      setError(failureMessage(failure, items));
      const code =
        failure instanceof ApiError &&
        failure.details &&
        typeof failure.details === "object" &&
        "code" in failure.details
          ? failure.details.code
          : null;
      if (knownFailure && code === "PRICE_CHANGED") {
        try {
          const snapshot = await reconcileCart();
          setVerified({ key: cartSnapshotKey(snapshot), items: snapshot });
          setAcceptedPrices("");
        } catch {
          // The error above still explains why the order was not sent.
        }
      }
    } finally {
      submitPending.current = false;
      setIsSubmitting(false);
      setCheckoutSubmitting(false);
    }
  }

  if (!isHydrated)
    return (
      <p className="mx-auto max-w-4xl px-4 py-12" role="status">
        Đang khôi phục giỏ hàng…
      </p>
    );
  if (!items.length && attempt?.state !== "pending")
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12">
        <h1 className="text-2xl font-bold">Đặt hàng</h1>
        <p>Giỏ hàng đang trống.</p>
        <Link className="text-primary underline" href="/products">
          Tiếp tục mua sắm
        </Link>
      </main>
    );

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Đặt hàng</h1>
        <p className="text-sm text-muted-foreground">
          Giá và tình trạng hàng được cập nhật tự động trước khi gửi đơn.
        </p>
      </div>
      {attempt?.state === "pending" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm"
        >
          <span>
            Có lần gửi đơn trước chưa xác định kết quả. Gửi lại đúng yêu cầu để
            nhận kết quả, hoặc mở{" "}
            <Link className="underline" href="/orders">
              Đơn hàng
            </Link>
            .
          </span>
          <Button
            type="button"
            disabled={!attemptReady || isSubmitting || isCheckoutSubmitting}
            isLoading={isSubmitting}
            onClick={() => void retrySavedOrder()}
          >
            Kiểm tra lại lần đặt trước
          </Button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error}
        </div>
      )}
      <form
        noValidate
        onSubmit={(event) => void submitOrder(event)}
        className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]"
      >
        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Thông tin nhận hàng</h2>
            <fieldset
              disabled={
                isSubmitting ||
                isCheckoutSubmitting ||
                attempt?.state === "pending"
              }
              className="space-y-4 disabled:opacity-70"
            >
              <label className="block space-y-1 text-sm">
                <span>Tên người nhận <span className="text-destructive">*</span></span>
                <Input
                  required
                  maxLength={200}
                  hasError={!!fieldErrors.recipientName}
                  aria-describedby={
                    fieldErrors.recipientName ? "checkout-recipient-error" : undefined
                  }
                  value={fields.recipientName}
                  onChange={(event) => {
                    setFields({ ...fields, recipientName: event.target.value });
                    clearFieldError("recipientName");
                  }}
                />
                <FieldError
                  id="checkout-recipient-error"
                  message={fieldErrors.recipientName}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span>Số điện thoại <span className="text-destructive">*</span></span>
                <Input
                  required
                  type="tel"
                  maxLength={10}
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="Ví dụ: 0912345678"
                  hasError={!!fieldErrors.phone}
                  aria-describedby={
                    fieldErrors.phone ? "checkout-phone-error" : undefined
                  }
                  value={fields.phone}
                  onChange={(event) => {
                    setFields({ ...fields, phone: event.target.value });
                    clearFieldError("phone");
                  }}
                />
                <FieldError id="checkout-phone-error" message={fieldErrors.phone} />
              </label>
              <label className="block space-y-1 text-sm">
                <span>Miền giao hàng <span className="text-destructive">*</span></span>
                <Select
                  required
                  hasError={!!fieldErrors.region}
                  aria-describedby={
                    fieldErrors.region ? "checkout-region-error" : undefined
                  }
                  value={storeRegion.region ?? ""}
                  onChange={(event) => {
                    storeRegion.setRegion(event.target.value as StoreRegion);
                    clearFieldError("region");
                  }}
                >
                  <option value="" disabled>
                    Chọn miền
                  </option>
                  {(Object.keys(storeRegionLabels) as StoreRegion[]).map(
                    (region) => (
                      <option key={region} value={region}>
                        {storeRegionLabels[region]}
                      </option>
                    ),
                  )}
                </Select>
                <FieldError id="checkout-region-error" message={fieldErrors.region} />
              </label>
              <CartRegionCheck />
              <label className="block space-y-1 text-sm">
                <span>Địa chỉ giao hàng <span className="text-destructive">*</span></span>
                <Textarea
                  required
                  maxLength={1000}
                  rows={3}
                  autoComplete="street-address"
                  hasError={!!fieldErrors.address}
                  aria-describedby={
                    fieldErrors.address ? "checkout-address-error" : undefined
                  }
                  value={fields.address}
                  onChange={(event) => {
                    setFields({ ...fields, address: event.target.value });
                    clearFieldError("address");
                  }}
                />
                <FieldError id="checkout-address-error" message={fieldErrors.address} />
              </label>
              <label className="block space-y-1 text-sm">
                <span>Ghi chú</span>
                <Textarea
                  maxLength={2000}
                  rows={2}
                  hasError={!!fieldErrors.note}
                  aria-describedby={
                    fieldErrors.note ? "checkout-note-error" : undefined
                  }
                  value={fields.note}
                  onChange={(event) => {
                    setFields({ ...fields, note: event.target.value });
                    clearFieldError("note");
                  }}
                />
                <FieldError id="checkout-note-error" message={fieldErrors.note} />
              </label>
            </fieldset>
          </section>

          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">Phương thức thanh toán</h2>
            <fieldset
              disabled={
                isSubmitting ||
                isCheckoutSubmitting ||
                attempt?.state === "pending"
              }
              className="space-y-3 disabled:opacity-70"
            >
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="COD"
                  checked={fields.paymentMethod === "COD"}
                  onChange={() =>
                    setFields({ ...fields, paymentMethod: "COD" })
                  }
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium">
                    Thanh toán khi nhận hàng (COD)
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Đơn được ghi nhận chưa thanh toán cho đến khi giao xong.
                  </span>
                </span>
              </label>
              <label
                className={`flex items-start gap-3 rounded-lg border p-3 ${bankTransferAvailable ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="BANK_TRANSFER"
                  disabled={!bankTransferAvailable}
                  checked={fields.paymentMethod === "BANK_TRANSFER"}
                  onChange={() =>
                    setFields({ ...fields, paymentMethod: "BANK_TRANSFER" })
                  }
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium">
                    Chuyển khoản ngân hàng
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {bankTransferAvailable
                      ? "Mã VietQR có sẵn số tiền hiện ngay sau khi đặt hàng; đơn tự xác nhận khi cửa hàng nhận được tiền."
                      : paymentMethodsStatus === "error"
                        ? "Không tải được phương thức chuyển khoản. COD vẫn có thể sử dụng."
                        : paymentMethodsStatus === "ready"
                        ? "Chưa cấu hình hướng dẫn chuyển khoản; vui lòng chọn COD hoặc liên hệ cửa hàng."
                        : "Đang kiểm tra phương thức chuyển khoản…"}
                  </span>
                  {paymentMethodsStatus === "error" && (
                    <button type="button" className="mt-1 text-xs font-semibold text-primary underline" onClick={() => setPaymentMethodsAttempt((value) => value + 1)}>Thử tải phương thức lại</button>
                  )}
                </span>
              </label>
              {fields.paymentMethod === "BANK_TRANSFER" && bankTransfer && (
                <dl className="grid gap-2 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Ngân hàng</dt>
                    <dd>{bankTransfer.bankName}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Số tài khoản</dt>
                    <dd className="font-mono">{bankTransfer.accountNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Chủ tài khoản</dt>
                    <dd>{bankTransfer.accountName}</dd>
                  </div>
                </dl>
              )}
            </fieldset>
          </section>
        </div>

        <aside className="h-fit space-y-4 rounded-xl border bg-card p-5 lg:sticky lg:top-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Đơn hàng</h2>
            {isVerifying || isReconciling ? (
              <span role="status" className="text-xs text-muted-foreground">
                Đang cập nhật giá…
              </span>
            ) : (
              !verificationIsCurrent &&
              attempt?.state !== "pending" && (
                <button
                  type="button"
                  disabled={isCheckoutSubmitting}
                  onClick={() => void verifyCart()}
                  className="text-xs text-primary underline disabled:opacity-50"
                >
                  Thử cập nhật lại
                </button>
              )
            )}
          </div>
          {checkoutItems.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 border-b pb-3 text-sm"
            >
              <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border bg-muted/30">
                {item.image?.src ? (
                  <Image
                    src={item.image.src}
                    loader={imageLoader(item.image.src)}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground/40">
                    <Package className="size-7 stroke-1" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {item.variantName || "Quy cách"} · bước bán
                </p>
                {item.isPriceChanged && (
                  <p className="text-xs font-medium text-warning">
                    Giá đã thay đổi
                  </p>
                )}
                {item.verification !== "verified" && (
                  <p className="text-xs text-destructive">
                    {item.verification === "pending"
                      ? "Đang kiểm tra…"
                      : "Không thể đặt dòng này"}
                  </p>
                )}
                <div className="mt-2 inline-flex items-center rounded-lg border bg-background">
                  <button
                    type="button"
                    disabled={
                      !attemptReady || isSubmitting || isCheckoutSubmitting ||
                      attempt?.state === "pending"
                    }
                    onClick={() =>
                      item.quantity === 1
                        ? removeItem(item.id)
                        : updateQuantity(item.id, item.quantity - 1)
                    }
                    aria-label={`${item.quantity === 1 ? "Xóa" : "Giảm số lượng"} ${item.productName}${item.variantName ? ` - ${item.variantName}` : ""}`}
                    className="flex size-9 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-8 text-center text-sm font-semibold" aria-label={`Số lượng ${item.productName}: ${item.quantity}`}>
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={
                      !attemptReady || isSubmitting || isCheckoutSubmitting ||
                      attempt?.state === "pending" || item.quantity >= 10000 ||
                      (item.purchaseLimit !== undefined && item.quantity >= item.purchaseLimit)
                    }
                    onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    aria-label={`Tăng số lượng ${item.productName}${item.variantName ? ` - ${item.variantName}` : ""}`}
                    className="flex size-9 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <span className="shrink-0 text-right">
                {formatVndCurrency(
                  isValidCartPrice(item.unitPrice)
                    ? item.unitPrice * item.quantity
                    : null,
                ) ?? "Chưa có giá"}
              </span>
            </div>
          ))}
          {hasChangedPrices && verificationIsCurrent && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={acceptedPrices === currentPriceSignature}
                onChange={(event) =>
                  setAcceptedPrices(
                    event.target.checked ? currentPriceSignature : "",
                  )
                }
                className="mt-1 accent-primary"
              />
              <span>
                Tôi đã kiểm tra và đồng ý với giá mới của các sản phẩm.
              </span>
            </label>
          )}
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Tạm tính sản phẩm</dt>
              <dd className="font-semibold">
                {items.length
                  ? (formatVndCurrency(totals.subtotal) ?? "Chưa xác định")
                  : "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Phí giao hàng</dt>
              <dd className="text-right font-semibold">
                {shippingFee !== undefined
                  ? formatVndCurrency(Number(shippingFee))
                  : shippingFees === "error"
                    ? <span className="inline-flex flex-col items-end gap-1"><span>Không tải được</span><button type="button" className="text-xs font-semibold text-primary underline" onClick={() => { setShippingFees(null); setShippingFeesAttempt((value) => value + 1); }}>Thử tải lại</button></span>
                    : storeRegion.region
                      ? "Đang tải…"
                      : "Chọn miền giao hàng"}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-2 text-base">
              <dt className="font-semibold">Tổng thanh toán</dt>
              <dd className="font-bold">
                {items.length && orderTotal !== null
                  ? (formatVndCurrency(orderTotal) ?? "Chưa xác định")
                  : "—"}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">
            Tổng đã gồm phí giao hàng; COD và mã QR chuyển khoản dùng đúng số
            tiền này.
          </p>
          <p className="text-xs text-muted-foreground">
            {storeRegion.region
              ? `Giao tới: ${storeRegionLabels[storeRegion.region]}. `
              : ""}
            Đơn sẽ chờ cửa hàng xác nhận; hàng chưa được giữ cho tới lúc đó.
          </p>
          <Button
            type="submit"
            className="w-full"
            isLoading={isSubmitting}
            disabled={
              !attemptReady ||
              isSubmitting ||
              isCheckoutSubmitting ||
              attempt?.state === "pending" ||
              !verificationIsCurrent ||
              !canSubmitItems(verified?.items ?? [])
            }
          >
            {isSubmitting
              ? "Đang gửi đơn hàng…"
              : !verificationIsCurrent && (isVerifying || isReconciling)
                ? "Đang cập nhật giá…"
                : "Đặt hàng"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {userId
              ? "Đơn hàng sẽ gắn với tài khoản hiện đang đăng nhập."
              : "Đang kiểm tra phiên đăng nhập…"}
          </p>
          <Link
            href="/cart"
            className="block text-center text-sm text-primary underline"
          >
            Quay lại giỏ hàng
          </Link>
        </aside>
      </form>
    </main>
  );
}
