# Run FW-WEB-20261129-04 — UIUX-WEB-032, retest nhãn đơn vị

- **Thời điểm:** 2026-11-29 khoảng 15:10 (+07:00).
- **Branch / HEAD:** `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty; có nhiều thay đổi source và tài liệu chưa commit).
- **Web:** `http://localhost:3000`, Codex in-app browser.
- **API QA:** `http://localhost:5051/api/v1`, health `ok`.
- **DB QA:** `nuoi_ong_qa_mobile`; connection string của tiến trình API đặt `default_transaction_read_only=on`. Không chạy SQL trong lượt retest này.
- **Role / farm:** `FARM_OWNER` / `FARM-DEMO`.
- **Test case:** `UIUX-WEB-032` — đối chiếu trạng thái, lượng đặt và lượng kho cần xuất trong chi tiết đơn.
- **Fixture:** Synthetic COD order `DH000001`, UUID `b9900f89-b1dc-4479-9743-77dfbe8aa262`; linked stock issue `PX-2026-000001`.
- **Pre-state:** Đơn `COMPLETED / PAID`; PX liên kết `CONFIRMED`. Run 3 đã xác minh read-only `stock_quantity = 0.100 kg` và tổng lượng PX `0.100 kg`.
- **Source SHA:** `77a227651291fd2e9b8b06a95fac59bb236422c4`; không tạo APK vì test Web QA.

## Expected

- Lượng đặt quy đổi phải hiện số lượng vật lý kèm đơn vị tồn kho.
- Số lượt mua theo quy cách phải được tách khỏi lượng vật lý.
- Lượng kho cần xuất phải hiện số và đơn vị tương ứng với phiếu xuất.

## Steps and actual result

1. Mở trang chi tiết Web QA của `DH000001` bằng browser UI; không thực hiện thao tác ghi.
2. Đọc accessibility state của bảng hàng hóa:
   - `Lượng đặt (quy đổi)`: **`0,1 kg`**.
   - Dòng quy cách: **`1 lượt mua theo quy cách`**.
   - `Lượng kho cần xuất`: **`0,1 kg`**.
3. Đối chiếu với trạng thái PX `PX-2026-000001 · CONFIRMED` và kết quả DB read-only đã ghi ở Run 3: đơn và phiếu xuất đều tương ứng `0,100 kg`.
4. Các kiểm tra tự động của cùng working tree đã chạy trước lượt UI: API `pnpm run build` pass; Web `pnpm test` **228/228 pass**.

## Result

- **Status:** **PASS** cho retest lỗi nhãn đơn vị. Cùng với workflow đã thực thi và qua ở Run 3, `UIUX-WEB-032` đạt Expected Result trong phạm vi luồng này.
- **Display issue:** Đã hết. UI không còn hiển thị số `1` như thể là 1 kg; số lượng vật lý hiển thị `0,1 kg`, còn `1` được ghi rõ là lượt mua theo quy cách.
- **DB effect:** Không có. DB QA được cấu hình chỉ đọc; Run 4 chỉ mở trang/đọc giao diện. Không sửa `DH000001`, phiếu xuất, tồn kho hoặc `.env`.
- **Evidence:** Accessibility state trực tiếp của trình duyệt ghi nhận ba chuỗi hiển thị ở trên. Không lưu ảnh PNG hoặc raw API payload vào repo.
