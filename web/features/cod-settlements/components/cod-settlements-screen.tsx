"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFarmMembership } from "@/features/auth";
import { useNotificationRefresh } from "@/features/notifications/use-notification-refresh";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PageHeader } from "@/shared/components/ui/page-header";
import { CodSettlementList } from "./cod-settlement-list";
import { CodSettlementSubmitForm } from "./cod-settlement-submit-form";

type ViewTab = "submit" | "mine" | "review";

export function CodSettlementsScreen({ initialTab }: { initialTab?: "submit" | "mine" | "review" }) {
  const {
    selectedFarmId,
    canAccessCodSettlements,
    canApproveCodSettlements,
    isDeliveryStaff,
  } = useFarmMembership();
  if (!selectedFarmId || !canAccessCodSettlements) {
    return (
      <ErrorAlert message="Bạn không có quyền truy cập chức năng kết toán COD trong trại đang chọn." />
    );
  }
  return (
    <CodSettlementsWorkspace
      key={selectedFarmId}
      farmId={selectedFarmId}
      isDeliveryStaff={isDeliveryStaff}
      canApprove={canApproveCodSettlements}
      initialTab={initialTab}
    />
  );
}

function CodSettlementsWorkspace({
  farmId,
  isDeliveryStaff,
  canApprove,
  initialTab,
}: {
  farmId: string;
  isDeliveryStaff: boolean;
  canApprove: boolean;
  initialTab?: ViewTab;
}) {
  const router = useRouter();
  const notificationRevision = useNotificationRefresh();

  const defaultTab: ViewTab = isDeliveryStaff ? "submit" : "review";
  const [tab, setTab] = useState<ViewTab>(initialTab ?? defaultTab);
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerReload = () => setRefreshTick((value) => value + 1);
  const effectiveRevision = refreshTick + notificationRevision;
  useEffect(() => { setTab(initialTab ?? defaultTab); }, [initialTab, defaultTab]);

  const tabs: { id: ViewTab; label: string }[] = [
    ...(isDeliveryStaff
      ? [
          { id: "submit" as const, label: "Lập phiếu kết toán" },
          { id: "mine" as const, label: "Phiếu của tôi" },
        ]
      : []),
    ...(canApprove
      ? [{ id: "review" as const, label: "Chờ xác nhận" }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kết toán COD"
        description={
          canApprove && !isDeliveryStaff
            ? "Xem và xác nhận tiền COD do nhân viên giao hàng nộp cuối ngày."
            : "Tổng hợp các đơn COD đã giao xong, gửi phiếu kết toán để quản lý xác nhận nhận tiền."
        }
      />

      {tabs.length > 1 && (
        <div role="tablist" className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <Button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              variant={tab === item.id ? "default" : "outline"}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}

      {tab === "submit" && isDeliveryStaff && (
        <CodSettlementSubmitForm
          farmId={farmId}
          revision={effectiveRevision}
          onSubmitted={(id) => {
            triggerReload();
            router.push(`/cod-settlements/${encodeURIComponent(id)}?tab=mine`);
          }}
        />
      )}

      {(tab === "mine" || tab === "review") && (
        <CodSettlementList
          key={tab}
          farmId={farmId}
          mode={tab}
          revision={effectiveRevision}
          onOpenDetail={(id) => router.push(`/cod-settlements/${encodeURIComponent(id)}?tab=${tab}`)}
        />
      )}
    </div>
  );
}
