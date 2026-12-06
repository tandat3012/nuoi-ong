"use client";

import { useAuthContext, useFarmMembership } from "@/features/auth";
import { ReportQuestion } from "@/features/reports";
import { useCallback, useState } from "react";
import { STORE_MANAGE_ROLES, hasAnyRole } from "@/features/auth/farm-roles";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { Badge } from "@/shared/components/ui/badge";
import { PageHeader } from "@/shared/components/ui/page-header";
import Link from "next/link";
import { Eye } from "lucide-react";
import { StoreOrderCustomer } from "./components/store-order-customer";
import { StoreOrderReports } from "./components/store-order-reports";
import { StoreOrdersList } from "./components/store-orders-list";
import { StoreOrderDetail } from "./components/store-order-detail";

export function StoreOrdersScreen() {
  const { data, selectedFarmId } = useAuthContext();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const selectOrder = useCallback((id: string | null) => setSelectedOrderId(id), []);
  const membership = data.memberships.find(
    ({ farm }) => farm.id === selectedFarmId,
  );
  if (!membership || !canManageOrders(membership.roles))
    return (
      <ErrorAlert message="Bạn không có quyền xử lý đơn hàng trong trại đang chọn." />
    );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Đơn hàng"
        description="Quản lý toàn bộ đơn hàng của trang trại; theo dõi trạng thái, thông tin giao hàng và thanh toán."
        actions={
          selectedOrderId ? (
            <Link
              href={`/store-orders/${encodeURIComponent(selectedOrderId)}`}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-orange-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-700"
            >
                <Eye className="size-4" />
                Chi tiết
            </Link>
          ) : undefined
        }
      />
      <StoreOrdersList
        key={membership.farm.id}
        farmId={membership.farm.id}
        layout="master-detail"
        selectedOrderId={selectedOrderId}
        onSelectOrder={selectOrder}
      />
    </div>
  );
}

export function StoreOrderDetailScreen({ id }: { id: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(
    ({ farm }) => farm.id === selectedFarmId,
  );
  if (!membership || !canManageOrders(membership.roles))
    return (
      <ErrorAlert message="Bạn không có quyền xử lý đơn hàng trong trại đang chọn." />
    );
  return (
    <StoreOrderDetail
      key={`${membership.farm.id}:${id}`}
      farmId={membership.farm.id}
      id={id}
      canWrite
    />
  );
}

export function StoreOrderCustomerScreen({ userId }: { userId: string }) {
  const { data, selectedFarmId } = useAuthContext();
  const membership = data.memberships.find(
    ({ farm }) => farm.id === selectedFarmId,
  );
  if (!membership || !canManageOrders(membership.roles))
    return (
      <ErrorAlert message="Bạn không có quyền xem lịch sử mua hàng của khách." />
    );
  return (
    <StoreOrderCustomer
      key={`${membership.farm.id}:${userId}`}
      farmId={membership.farm.id}
      userId={userId}
    />
  );
}

export function StoreOrderReportsScreen() {
  const { membership, canManageStore, isStoreFarm } = useFarmMembership();
  if (!membership || !canManageStore)
    return (
      <ErrorAlert message="Chỉ quản trị viên, chủ trại hoặc quản lý cửa hàng mới được xem báo cáo bán hàng." />
    );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Báo cáo bán hàng"
        badge={
          <Badge variant="secondary" className="border border-green-200 bg-green-50 text-xs font-semibold text-green-800">
            {membership.farm.name}
          </Badge>
        }
        description="Tổng quan hiệu quả bán hàng của cửa hàng theo thời gian."
      />
      <ReportQuestion
        key={`ai-${membership.farm.id}`}
        farmId={membership.farm.id}
        warehouses={[]}
        canManageWarehouse={false}
        canManageStore={canManageStore}
        isStoreFarm={isStoreFarm}
        mode="store"
      />
      <StoreOrderReports key={membership.farm.id} farmId={membership.farm.id} />
    </div>
  );
}

function canManageOrders(roles: string[]) {
  return hasAnyRole(roles, STORE_MANAGE_ROLES);
}
