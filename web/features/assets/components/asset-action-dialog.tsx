"use client";

import { useState } from "react";
import { useAuthenticatedRequest } from "@/features/auth";
import { DateInput } from "@/shared/components/ui/date-input";
import { Select } from "@/shared/components/ui/select";
import { Textarea } from "@/shared/components/ui/textarea";
import { assetAction, maintenanceAction } from "../api/assets.api";
import type { Asset, AssetChoice } from "../types/asset";
import { AssetLookup } from "./asset-lookup";
import {
  AssetMutationDialog,
  type AssetMutationFeedback,
} from "./asset-mutation-dialog";

export const ASSET_ACTION_LABELS = {
  assign: "Cấp phát / bàn giao",
  "start-use": "Xác nhận đã nhận",
  incidents: "Báo sự cố",
  maintenance: "Lên lịch bảo trì",
  recover: "Ghi nhận tìm lại",
  transfer: "Chuyển kho / vị trí",
  retire: "Ngừng sử dụng",
} as const;
export type AssetActionKind = keyof typeof ASSET_ACTION_LABELS;

export function AssetActionDialog({
  farmId,
  asset,
  action,
  selfReceipt = false,
  initialWarehouse,
  ...feedback
}: AssetMutationFeedback & {
  farmId: string;
  asset: Asset;
  action: AssetActionKind;
  initialWarehouse?: AssetChoice;
  /** Start-use by the assignee; otherwise a manager records it and must give the basis. */
  selfReceipt?: boolean;
}) {
  const request = useAuthenticatedRequest();
  const [member, setMember] = useState<AssetChoice | null>(null);
  const [warehouse, setWarehouse] = useState<AssetChoice | null>(initialWarehouse ?? null);
  const [location, setLocation] = useState<AssetChoice | null>(null);
  const [incidentType, setIncidentType] = useState("DAMAGE");
  const description =
    action === "assign"
      ? `${asset.assetCode} · Cấp phát từ kho giảm tồn 1. Bàn giao tài sản đang sử dụng chỉ đổi người giữ và vị trí.`
      : action === "retire"
        ? `${asset.assetCode} · Tài sản sẽ ngừng sử dụng, tồn kho giảm 1. Hồ sơ và lịch sử được giữ lại. Thao tác không thể hoàn tác tại đây.`
        : action === "transfer"
          ? `${asset.assetCode} · Cùng kho: đổi vị trí ngay. Khác kho: kho nguồn xuất (trừ tồn) và tài sản ở trạng thái đang chuyển; kho đích xác nhận nhận tại trang Yêu cầu mới cộng tồn.`
          : action === "recover"
            ? `${asset.assetCode} · Xác nhận đã tìm lại thực tế, nhập lại 1 tài sản vào kho và vị trí bạn chọn.`
            : action === "maintenance"
              ? `${asset.assetCode} · Lập lịch gửi thiết bị đi bảo trì. Nhân viên bảo trì sẽ nhập chi phí theo báo giá của đơn vị bảo trì khi nhận lại và nghiệm thu.`
              : action === "incidents"
                ? `${asset.assetCode} · Báo mất sẽ đưa tài sản sang Thất lạc, kết thúc cấp phát và giảm tồn nếu đang ở kho. Báo hỏng không tự chuyển trạng thái; hãy lên lịch bảo trì để xử lý.`
                : selfReceipt
                  ? `${asset.assetCode} · Xác nhận bạn đã nhận tài sản và bắt đầu sử dụng. Tồn kho không thay đổi.`
                  : `${asset.assetCode} · Ghi nhận thay người được giao rằng họ đã nhận tài sản. Cần ghi căn cứ (biên bản, chữ ký…). Tồn kho không thay đổi.`;
  return (
    <AssetMutationDialog
      {...feedback}
      maintenanceAssetId={action === "maintenance" ? asset.id : undefined}
      title={ASSET_ACTION_LABELS[action]}
      description={description}
      destructive={
        action === "retire" ||
        (action === "incidents" && incidentType === "LOSS")
      }
      disabled={
        (action === "assign" && (!member || !location)) ||
        (["recover", "transfer"].includes(action) && (!warehouse || !location))
      }
      perform={(data) => {
        const text = (name: string) => String(data.get(name) ?? "").trim();
        const note = text("note") || null;
        if (action === "assign")
          return assetAction(request, farmId, asset.id, action, {
            assignedToMemberId: member!.id,
            locationId: location!.id,
            expectedReturnAt: text("expectedReturnAt")
              ? new Date(text("expectedReturnAt")).toISOString()
              : null,
            note,
          });
        if (action === "incidents")
          return assetAction(request, farmId, asset.id, action, {
            incidentType,
            description: text("description"),
            severity: text("severity"),
          });
        if (action === "maintenance")
          return maintenanceAction(request, farmId, null, "create", {
            assetId: asset.id,
            maintenanceType: text("maintenanceType"),
            scheduledAt: text("scheduledAt")
              ? new Date(text("scheduledAt")).toISOString()
              : null,
            description: text("description") || null,
          });
        if (action === "recover" || action === "transfer")
          return assetAction(request, farmId, asset.id, action, {
            warehouseId: warehouse!.id,
            locationId: location!.id,
            note,
          });
        return assetAction(
          request,
          farmId,
          asset.id,
          action,
          action === "retire" || action === "start-use" ? { note } : {},
        );
      }}
    >
      {action === "assign" && (
        <>
          <AssetLookup
            farmId={farmId}
            kind="member"
            selected={member}
            onSelect={setMember}
          />
          <AssetLookup
            farmId={farmId}
            kind="location"
            activeOnly
            selected={location}
            onSelect={setLocation}
          />
          <label className="block space-y-2 text-sm font-medium">
            Dự kiến trả (không bắt buộc)
            <DateInput name="expectedReturnAt" mode="datetime" />
          </label>
          {member && location && (
            <p className="rounded-lg bg-muted p-3 text-sm break-words">
              Giao <strong>{asset.assetCode}</strong> cho{" "}
              <strong>{member.label}</strong> tại{" "}
              <strong>{location.label}</strong>.
            </p>
          )}
        </>
      )}
      {(action === "recover" || action === "transfer") && (
        <>
          <AssetLookup
            farmId={farmId}
            kind="warehouse"
            activeOnly
            destination={action === "transfer"}
            selected={warehouse}
            onSelect={(value) => {
              setWarehouse(value);
              setLocation(null);
            }}
          />
          <AssetLookup
            key={warehouse?.id ?? "none"}
            farmId={farmId}
            kind="location"
            activeOnly
            selected={location}
            warehouseId={warehouse?.id}
            disabled={!warehouse}
            onSelect={setLocation}
          />
        </>
      )}
      {action === "incidents" && (
        <>
          <label className="block space-y-2 text-sm font-medium">
            Loại sự cố
            <Select
              name="incidentType"
              value={incidentType}
              onChange={(event) => setIncidentType(event.target.value)}
            >
              <option value="DAMAGE">Hư hỏng</option>
              <option value="LOSS">Thất lạc / mất</option>
              <option value="OTHER">Khác</option>
            </Select>
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Mức độ
            <Select name="severity" defaultValue="MEDIUM">
              <option value="LOW">Thấp</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="HIGH">Cao</option>
              <option value="CRITICAL">Nghiêm trọng</option>
            </Select>
          </label>
        </>
      )}
      {action === "maintenance" && (
        <>
          <label className="block space-y-2 text-sm font-medium">
            Loại bảo trì
            <Select name="maintenanceType" data-maintenance-field="maintenanceType">
              <option value="PREVENTIVE">Bảo dưỡng định kỳ</option>
              <option value="CORRECTIVE">Sửa chữa</option>
              <option value="INSPECTION">Kiểm tra</option>
            </Select>
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Lịch dự kiến (không bắt buộc)
            <DateInput name="scheduledAt" mode="datetime" data-maintenance-field="scheduledAt" />
          </label>
        </>
      )}
      {(action === "incidents" || action === "maintenance") && (
        <label className="block space-y-2 text-sm font-medium">
          Mô tả{action === "incidents" ? " (bắt buộc)" : ""}
          <Textarea
            name="description"
            data-maintenance-field="description"
            required={action === "incidents"}
            maxLength={4000}
            rows={3}
          />
        </label>
      )}
      {!["incidents", "maintenance"].includes(action) && (
        <label className="block space-y-2 text-sm font-medium">
          {action === "retire"
            ? "Lý do ngừng sử dụng (bắt buộc)"
            : action === "start-use" && !selfReceipt
              ? "Căn cứ ghi nhận thay (bắt buộc)"
              : "Ghi chú"}
          <Textarea
            name="note"
            required={
              action === "retire" || (action === "start-use" && !selfReceipt)
            }
            maxLength={4000}
            rows={3}
          />
        </label>
      )}
    </AssetMutationDialog>
  );
}
