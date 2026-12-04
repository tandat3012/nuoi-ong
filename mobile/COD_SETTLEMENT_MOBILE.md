# Bàn giao mobile: Kết toán COD cuối ngày cho nhân viên giao hàng

## Phạm vi

Module **Kết toán COD (`cod-settlements`)** đã được triển khai cho **API + Web** trên nhánh `feature/shipper-cod-settlement` (migration `0050_cod-settlements`). Mã nguồn trong `mobile/` chưa thay đổi.

## Luồng nghiệp vụ & phân quyền (Phương án B)

1. **Nhân viên giao hàng (`DELIVERY_STAFF`)**:
   - Xem danh sách đơn COD đã giao xong (`COMPLETED`, `paymentMethod = 'COD'`) của chính mình mà chưa nộp tiền (`codRemittedAt IS NULL`) và chưa nằm trong phiếu kết toán nào (`codSettlementId IS NULL`).
   - Chọn các đơn cần nộp (mặc định chọn tất cả, chia nhóm "Hôm nay" và "Ngày trước còn tồn"), nhập ngày kết toán (`YYYY-MM-DD`, mặc định hôm nay theo giờ `Asia/Ho_Chi_Minh`) và ghi chú tuỳ chọn → **Gửi kết toán**.
   - Phiếu tạo ra ở trạng thái `PENDING_APPROVAL`, mã dạng `KT000001`. Các đơn thuộc phiếu tạm khoá khỏi danh sách chờ và khỏi nút `cod-remit` lẻ.
   - Có thể **Huỷ phiếu** khi phiếu vẫn đang `PENDING_APPROVAL` để trả các đơn về hàng chờ.

2. **Người duyệt phiếu (`COD_SETTLEMENT_APPROVE_ROLES`)**:
   - Bao gồm: `ADMIN`, `FARM_OWNER`, `STORE_MANAGER`, và `WAREHOUSE_MANAGER` (riêng `WAREHOUSE_MANAGER` chỉ thấy & duyệt phiếu thuộc kho mình được gán qua `farm_member_warehouses`).
   - Không cho phép non-admin (`WAREHOUSE_MANAGER`, `STORE_MANAGER`) tự duyệt phiếu do chính mình gửi (`403`).
   - **Xác nhận đã nhận tiền (`confirm`)**: trong cùng 1 transaction, chuyển phiếu sang `CONFIRMED` và cập nhật `cod_remitted_at`, `cod_remitted_by_member_id` cho toàn bộ đơn COD trong phiếu.
   - **Từ chối (`reject`)**: bắt buộc nhập lý do (`1–1000` ký tự), chuyển phiếu sang `REJECTED` và mở khoá `cod_settlement_id = NULL` trên các đơn để shipper nộp lại.

## API Endpoints (Clerk JWT + `?farmId=<uuid>`)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| GET | `/cod-settlements/eligible-orders` | `DELIVERY_STAFF` | Danh sách đơn COD chưa kết toán của shipper đang đăng nhập |
| GET | `/cod-settlements` | `COD_SETTLEMENT_ACCESS_ROLES` | Danh sách phiếu kết toán (`page`, `pageSize`, `status`, `from`, `to`, `scope=all\|mine`, `shipperMemberId`) |
| POST | `/cod-settlements` | `DELIVERY_STAFF` | Tạo & gửi phiếu `{ orderIds: string[], settlementDate?: string, note?: string }` |
| GET | `/cod-settlements/:id` | `COD_SETTLEMENT_ACCESS_ROLES` | Chi tiết phiếu + danh sách đơn trong phiếu |
| POST | `/cod-settlements/:id/confirm` | `COD_SETTLEMENT_APPROVE_ROLES` | Xác nhận đã nhận đủ tiền COD |
| POST | `/cod-settlements/:id/reject` | `COD_SETTLEMENT_APPROVE_ROLES` | Từ chối phiếu `{ reason: string }` |
| POST | `/cod-settlements/:id/cancel` | `DELIVERY_STAFF` (người tạo) | Huỷ phiếu khi đang `PENDING_APPROVAL` |

### Mã lỗi chính cần xử lý
- `COD_ALREADY_REMITTED` (`409`): Có đơn đã được xác nhận nhận tiền trước đó.
- `ORDER_ALREADY_IN_SETTLEMENT` (`409`): Có đơn đã nằm trong phiếu kết toán khác.
- `ORDER_NOT_COD_COMPLETED` (`409`): Đơn không phải COD đã giao xong.
- `MIXED_WAREHOUSE_ORDERS` (`400`): Các đơn trong 1 phiếu phải thuộc cùng 1 kho bán.
- `SETTLEMENT_NOT_PENDING` (`409`): Phiếu không còn ở trạng thái chờ xác nhận.
- `ORDER_IN_COD_SETTLEMENT` (`409`, trên `POST /store-orders/:id/cod-remit`): Đơn đang nằm trong phiếu kết toán COD chờ xác nhận.

## Thông báo & Lịch sử hoạt động (Mobile cần bổ sung nhãn nếu hiển thị)

1. **Thông báo (`entityType = 'COD_SETTLEMENT'`)**:
   - Prefix mã: `KT`, loại tài liệu: `'Phiếu kết toán COD'`.
   - Các `type`: `COD_SETTLEMENT_PENDING_APPROVAL`, `COD_SETTLEMENT_CONFIRMED`, `COD_SETTLEMENT_REJECTED`.
   - Deep-link web tương ứng: `/cod-settlements?id=<entityId>`.

2. **Lịch sử hoạt động (`/audit-logs`, `entityType = 'COD_SETTLEMENT'`)**:
   - `COD_SETTLEMENT_SUBMIT`: `'Gửi kết toán COD'`
   - `COD_SETTLEMENT_CONFIRM`: `'Xác nhận kết toán COD'`
   - `COD_SETTLEMENT_REJECT`: `'Từ chối kết toán COD'`
   - `COD_SETTLEMENT_CANCEL`: `'Hủy kết toán COD'`

