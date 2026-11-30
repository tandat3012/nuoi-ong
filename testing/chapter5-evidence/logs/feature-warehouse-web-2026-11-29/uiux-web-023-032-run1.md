# Run FW-WEB-20261129-01 — UIUX-WEB-023 & UIUX-WEB-032

- **Thời điểm:** 2026-11-29, Asia/Saigon (run kết thúc khoảng 13:25).
- **Branch / HEAD:** `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4`.
- **Working tree trước run:** dirty; nhiều thay đổi source/tài liệu có sẵn. Run không sửa source code.
- **Web:** `http://localhost:3000`, ChatGPT in-app browser trên Windows.
- **API QA:** `http://localhost:5051/api/v1`; `GET /health/database` trả `status: ok`.
- **DB QA:** Docker `nuoi-ong-db-local`, database `nuoi_ong_qa_mobile` (port 5436). Không dùng `nuoi_ong_local`.
- **Farm:** `FARM-DEMO`.
- **Role nhìn thấy trong phiên Web hiện tại:** `FARM_OWNER` (Quốc Duy). Phiên WAREHOUSE_MANAGER ở lần kiểm tra trước truy cập `/store-orders` bị từ chối quyền.
- **Test UI:** Thực hiện trên Web; không chạy Mobile trong Run này.
- **Push worker:** không kích hoạt bởi thao tác trong Run này.

## UIUX-WEB-023 — Bảo trì

- **Expected:** Xem hồ sơ theo trạng thái, người thực hiện/từng bước, kết quả nghiệm thu và quyết định cuối; các trạng thái Đang bảo trì/Chờ quyết định phải được phân biệt, thao tác đúng role.
- **Pre-state:** QA DB có 6 hồ sơ: 3 `SCHEDULED`, 2 `COMPLETED`, 1 `CANCELLED`. Có một hồ sơ `COMPLETED`, nhập lại `CONFIRMED`, quyết định `REUSE`; không có hồ sơ đang `IN_PROGRESS` hoặc chờ quyết định cuối.
- **Đã thực hiện:** Mở hồ sơ `BT-37e745c9-0e42-41d7-9e8b-a6c0d29ce99b` của `AST-SURV-076-001`, xem chi tiết và mở lịch sử. UI thể hiện người lập lịch, người xác nhận xuất kho, người nhận lại/nghiệm thu, chi phí, thời gian, nhập lại kho và quyết định cho dùng lại. Chủ trại thấy 8 sự kiện audit; thứ tự và actor được hiển thị.
- **Fixture tạo qua Web workflow:** `QA-WEB023-20261129`, asset `AST-EQ-002-001`, maintenance record `bff2b2dc-f05c-492b-88cc-740ff7b831dd`, lịch `2026-12-01 09:00`, status `SCHEDULED`. UI hiển thị fixture; DB read-only xác nhận cùng asset/status/description.
- **Actual / giới hạn:** Các trường của hồ sơ hoàn tất/REUSE và lịch sử đã được nhìn thấy. Fixture mới chỉ ở `SCHEDULED`; chưa có `IN_PROGRESS`, `RECEIVED` hoặc chờ quyết định cuối để chạy đủ các bước case.
- **Kết quả:** **BLOCKED (đã chạy một phần)** — thiếu fixture ở các trạng thái còn lại và phiên nhân viên bảo trì để đi tiếp vòng đời. Không sửa trạng thái DB trực tiếp.
- **Bằng chứng:** Accessibility state và một screenshot thật đã được quan sát trong phiên CUA nhưng chưa lưu thành PNG trong repo. DB read-only readback nằm trong transcript Run; không có API log được lưu.

## UIUX-WEB-032 — Đơn hàng/thanh toán/giao hàng

- **Expected:** Kiểm tra đơn ở nhiều trạng thái, COD/chuyển khoản, thông tin khách và các nút theo role/state; đơn chuyển khoản chưa thanh toán không được coi là sẵn giao.
- **Pre-state:** DB QA có `0` đơn hàng. DB cũng không có user không thuộc farm membership để tạo đơn khách hàng.
- **Đã thực hiện:** Chủ trại mở `/store-orders`; trang tải được, hiển thị bộ lọc trạng thái/thanh toán, bảng rỗng `0 đơn hàng`. Đã chọn `Chờ xác nhận` và `Chưa thanh toán`; không có bản ghi để đối chiếu kết quả lọc. Ở lần kiểm tra role WAREHOUSE_MANAGER trước đó, UI báo không có quyền truy cập.
- **Rào cản tạo fixture:** Workflow `POST /store/orders` yêu cầu tài khoản khách không có farm membership; service từ chối tài khoản thành viên farm. QA hiện không có customer user không-membership, và không tạo thêm tài khoản Clerk trong Run này.
- **Actual / giới hạn:** Empty state và quyền truy cập theo role được quan sát; chưa thể kiểm tra detail/action, payment states, giao hàng hoặc customer snapshot do không có order fixture.
- **Kết quả:** **BLOCKED (đã chạy một phần)** — thiếu order fixtures và customer account phù hợp. Không tạo giao dịch/thanh toán thật.
- **Bằng chứng:** Accessibility state UI thật; DB read-only xác nhận `store_orders=0`. Không có screenshot PNG/API log được lưu.

## Data changes and safety

- Chỉ tạo **một** hồ sơ bảo trì synthetic qua Web UI trong `nuoi_ong_qa_mobile`.
- Không cập nhật trực tiếp status qua SQL; các truy vấn DB đều read-only.
- Không tạo đơn hàng, thanh toán, shipment, hoặc ghi dữ liệu vào DB gốc.
- Chưa xóa fixture; nó vẫn ở trạng thái `SCHEDULED` để tiếp tục Run sau.

