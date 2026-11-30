# Run FW-WEB-20261129-02 — UIUX-WEB-032, role Guest

- **Thời điểm:** 2026-11-29 14:10 (+07:00).
- **Branch / HEAD:** `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty).
- **Web:** `http://localhost:3000`, Web QA trên trình duyệt Codex.
- **API QA:** `http://127.0.0.1:5051/api/v1`; health check `200 {"status":"ok"}`.
- **DB:** `nuoi_ong_qa_mobile`; chỉ tạo fixture qua checkout workflow.
- **Role:** Guest (`Nguyễn Duy` theo UI), không phải farm member khi đặt đơn; storefront/Miền Nam. Khi kiểm tra luồng cửa hàng, dashboard hiển thị tài khoản `Quốc Duy` với role **Chủ trang trại** (không phải WAREHOUSE_MANAGER).
- **Case:** `UIUX-WEB-032` — đơn hàng/payment/delivery status và action nhất quán.

## Steps and actual result

1. Storefront tải được; sản phẩm đường tinh luyện hiển thị giá mẫu `25.000 ₫`, còn hàng, lựa chọn COD khả dụng. Chuyển khoản ngân hàng bị vô hiệu hóa vì chưa cấu hình hướng dẫn thanh toán.
2. `/orders` ban đầu hiển thị empty state `Bạn chưa có đơn hàng nào` và `0 đơn hàng`.
3. Qua checkout tạo một fixture COD synthetic bằng UI: `DH000001`, UUID `b9900f89-b1dc-4479-9743-77dfbe8aa262`, 1 sản phẩm, tiền hàng `25.000 ₫`, phí giao `30.000 ₫`, tổng `55.000 ₫`. Ghi chú đơn nêu rõ fixture QA; không thanh toán.
4. Danh sách đơn hiển thị `CHỜ XÁC NHẬN | COD`, chưa thanh toán, đúng tổng/ghi chú. Chi tiết hiển thị tiến trình: xác nhận/thanh toán đang chờ, vận chuyển chờ giao, hoàn tất chờ nhận; thông tin sản phẩm, khu vực Miền Nam, người nhận/địa chỉ QA và tổng tiền khớp.
5. Mở hộp thoại hủy đơn, kiểm tra lý do bắt buộc và đóng bằng **Quay lại**. Đơn vẫn giữ trạng thái chờ xác nhận.
6. Sau khi chuyển sang phiên cửa hàng/chủ trại, hàng chờ có đơn mới `DH000001`. Mở chi tiết và bấm **Xác nhận đơn** qua workflow. Đơn chuyển `Đã xác nhận / Chưa thanh toán`, tạo phiếu xuất liên kết `PX-be545aa2` ở `DRAFT`; nút **Nhận giao** bị vô hiệu hóa đến khi phiếu xuất được xác nhận.
7. Đăng nhập WAREHOUSE_MANAGER và mở phiếu xuất liên kết: hiển thị mặt hàng `MAT-FEED-SUGAR`, lô `LOT-000000001`, lượng xuất `0,1 kg`; bấm xác nhận qua workflow, phiếu chuyển thành `PX-2026-000001` — `Đã xác nhận`. Đơn đặt 1 kg, nhưng phiếu xuất liên kết chỉ có 0,1 kg. WAREHOUSE_MANAGER mở URL chi tiết `/store-orders/:id` thì bị chặn quyền `Không có quyền truy cập`.

## Result and limits

- **Actual:** Guest xem được order list/detail; chủ trại xác nhận COD chưa thanh toán; WAREHOUSE_MANAGER xác nhận được phiếu xuất. UI chặn WAREHOUSE_MANAGER khỏi order detail. Không phát sinh thanh toán.
- **Status:** **BLOCKED (đã chạy một phần)**. Chưa kiểm tra PAID/SHIPPING/COMPLETED/cancelled, payment simulator/refund hoặc giao hàng; tài khoản WAREHOUSE_MANAGER không vào được chi tiết đơn. Thêm sai khác cần đánh giá: đơn đặt 1 kg nhưng phiếu xuất liên kết được tạo/xác nhận chỉ 0,1 kg.
- **Data changes:** Đã tạo một đơn synthetic COD trong DB QA và xác nhận bằng workflow. Đơn `DH000001` đã được chủ trại xác nhận; phiếu xuất `PX-2026-000001` cũng đã xác nhận với lượng `0,1 kg`. Đây không phải đơn hàng thật; không thanh toán.
- **Evidence:** Accessibility state quan sát trực tiếp trong phiên UI. Ảnh PNG/API response/DB readback chưa lưu vào thư mục evidence; không tạo bằng chứng giả.
