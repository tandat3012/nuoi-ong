"use client";

import { useState } from "react";
import { useAuthContext } from "@/features/auth";
import { STORE_MANAGE_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PageHeader } from "@/shared/components/ui/page-header";
import { PaymentSimulator } from "./components/payment-simulator";
import { StorePaymentsList } from "./components/store-payments-list";
import { PaymentDetailScreen } from "./components/payment-detail-screen";

export function StorePaymentsScreen() {
  const { data, selectedFarmId } = useAuthContext();
  const [refresh, setRefresh] = useState(0);
  const membership = data.memberships.find(
    ({ farm }) => farm.id === selectedFarmId,
  );
  if (!membership || !hasAnyRole(membership.roles, STORE_MANAGE_ROLES))
    return (
      <ErrorAlert message="Bạn không có quyền xem thanh toán trong trại đang chọn." />
    );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Thanh toán cửa hàng"
        description="Quản lý các giao dịch chuyển khoản từ khách hàng vào tài khoản cửa hàng và đối soát, khớp với đơn hàng."
      />
      <PaymentSimulator
        key={`sim:${membership.farm.id}`}
        farmId={membership.farm.id}
        onRecorded={() => setRefresh((value) => value + 1)}
      />
      <StorePaymentsList
        key={membership.farm.id}
        farmId={membership.farm.id}
        refresh={refresh}
      />
    </div>
  );
}

export { PaymentDetailScreen };
