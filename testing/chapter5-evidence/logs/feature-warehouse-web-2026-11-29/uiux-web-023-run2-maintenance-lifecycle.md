# Run `FW-WEB-20261129-05` — `UIUX-WEB-023`

- **Thời gian:** 2026-11-29, khoảng 16:03–16:21 (+07:00).
- **Kết quả:** **PASS** cho các luồng/trạng thái và Expected Result của case.
- **Branch / HEAD:** `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4`.
- **Working tree:** dirty trước run do các thay đổi có sẵn; run không sửa source code.
- **Nền tảng:** Web QA `http://localhost:3000`, ChatGPT in-app browser trên Windows.
- **API / DB:** API QA `:5051`; DB Docker `nuoi_ong_qa_mobile` (port `5436`), FARM-DEMO. Readback dùng transaction PostgreSQL `READ ONLY` và `ROLLBACK`; không sửa DB trực tiếp.
- **Role:** Nhân viên bảo trì, Quản lý kho, Chủ trại.
- **Thiết bị:** Không áp dụng; đây là case Web. Không chạy Mobile.
- **Expected Result:** Người thực hiện từng bước được thể hiện; hoàn thành sửa không bị nhầm với kho đã nhận; `FAILED` không hiển thị như khả dụng; nhãn/giá trị chi phí không bị cắt.

## Fixture và pre-state

- Fixture gốc `QA-WEB023-20261129`, asset `AST-EQ-002-001`, record `bff2b2dc-f05c-492b-88cc-740ff7b831dd`, ban đầu `SCHEDULED`.
- Tạo thêm fixture qua Web workflow để kiểm tra nhánh không đạt: `QA-WEB023-20261129-FAILED`, record `aa493a17-6fa4-4ed4-9ca8-172e168b95dd`, cùng asset.
- Pre-state: 7 maintenance records trong farm; fixture gốc `SCHEDULED`; chưa có fixture `FAILED` phù hợp.

## Thao tác và actual result

1. **Nhân viên bảo trì / fixture đạt:** xác nhận nhà cung cấp và ngày hẹn trả. Sau khi Quản lý kho xác nhận xuất, UI hiện `Đang bảo trì bên ngoài`, thời điểm và người xác nhận xuất.
2. **Nhân viên bảo trì:** xác nhận nhận lại lúc `16:06 29/11/2026`, nghiệm thu `Đạt`, ghi chú `QA-WEB023-20261129: kiểm tra thử nghiệm đạt; xác nhận đủ điều kiện vận hành.` UI hiện `Bảo trì đạt`, kết quả, kỳ kế tiếp `29/05/2027` và action `Lập phiếu nhập lại kho`.
3. **Nhân viên bảo trì:** lập phiếu nhập lại vào `Kho điểm nuôi số 1 · Kệ A - kho điểm nuôi`. Trước khi duyệt, UI ghi `Chờ duyệt nhập kho` và `Chờ quản lý kho duyệt phiếu nhập lại`.
4. **Quản lý kho:** mở chi tiết và duyệt nhập. UI chuyển sang `Đã nhập kho · Chờ chủ trại quyết định cho dùng lại`; hiện kho/vị trí, người duyệt và thời gian `16:08 29/11/2026`.
5. **Chủ trại:** thấy hai action `Cho dùng lại` / `Chưa cho dùng lại`, chọn `Cho dùng lại` với ghi chú QA. UI chuyển thành `Đã nhập kho · Thiết bị sẵn sàng sử dụng`.
6. **Nhánh không đạt:** qua workflow Web hợp lệ tạo fixture `QA-WEB023-20261129-FAILED`; Quản lý kho xác nhận xuất lúc `16:19`, Nhân viên bảo trì nhận lúc `16:20` và nghiệm thu `Bảo trì không thành công` với ghi chú `QA-WEB023-20261129-FAILED: thiết bị không đạt kiểm tra an toàn, tạm ngừng sử dụng.` UI hiện kết quả không đạt và action nhập lại. Trang chi tiết tài sản hiện trạng thái `Bảo trì` cùng cảnh báo `Bảo trì không thành công. Thiết bị chưa được cấp phát hoặc sử dụng.`; tài sản không được hiển thị như sẵn sàng/khả dụng.
7. **Hủy dialog:** mở dialog `Lập phiếu nhập lại` cho fixture thất bại rồi bấm `Đóng`. Dialog đóng; UI vẫn ở `Bảo trì không thành công`, chờ lập phiếu nhập lại; không phát sinh phiếu do thao tác hủy.
8. **Chi tiết và chi phí:** card/panel chi tiết hiện lịch, nhà cung cấp, serial, vị trí, chu kỳ, người lập lịch, người xác nhận xuất, người nhận/nghiệm thu, tiền công, vật tư và chi phí khác. Ảnh viewport thật xác nhận các nhãn và giá trị `0 đ` không bị cắt trong bố cục đã kiểm tra.

## Đối chiếu DB QA (chỉ đọc)

- `bff2b2dc-f05c-492b-88cc-740ff7b831dd`: `COMPLETED`, `received_at=2026-11-29 09:06:00+00`, `completed_at=2026-11-29 09:06:44.138+00`, `return_status=CONFIRMED`, `final_decision=REUSE`, `interval_months=6`; readback khớp UI.
- `aa493a17-6fa4-4ed4-9ca8-172e168b95dd`: `FAILED`, `received_at=2026-11-29 09:20:00+00`, `completed_at=2026-11-29 09:20:22.988+00`, `return_status=NULL`, `final_decision=NULL` tại thời điểm kiểm tra.
- Asset `AST-EQ-002-001`: `status=MAINTENANCE`, `current_location_id=NULL`; readback khớp cảnh báo không khả dụng trên UI.
- Các lần đọc DB xác nhận `current_database=nuoi_ong_qa_mobile`, `transaction_read_only=on`; kết thúc bằng `ROLLBACK`.

## Evidence và giới hạn

- Accessibility state và ảnh màn hình thật đã được quan sát trong phiên CUA; **ảnh chưa được lưu thành PNG trong repo**.
- DB read-only evidence được ghi ở trên; API request/response log không được lưu riêng.
- Không sửa source, không chạy migration/seed/reset, không cập nhật trạng thái trực tiếp bằng SQL.
- Fixture đạt kết thúc `REUSE`; fixture không đạt được giữ ở `FAILED`, chưa nhập lại kho và chưa có final decision để thể hiện trạng thái không khả dụng.
