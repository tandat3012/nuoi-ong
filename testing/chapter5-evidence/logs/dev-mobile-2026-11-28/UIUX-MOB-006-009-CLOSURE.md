# UIUX-MOB-006 và UIUX-MOB-009 — kiểm tra khép ca

## Phạm vi và kết luận

| Case | Kết luận | Căn cứ |
| --- | --- | --- |
| UIUX-MOB-006 | **PASS trên bản QA đã chạy** | Run #6 kiểm tra sửa quantity/note/location, lưu, mở lại, submit. Run #7 bổ sung lỗi PATCH có kiểm soát, chặn submit khi lưu thất bại, lưu lại thành công, mở lại, submit, đối chiếu Web/API/DB. |
| UIUX-MOB-009 | **PASS trên bản QA đã chạy** | Run #6 đã quan sát Android trước/sau resolve, API và DB/ledger; Run #7 chỉ kiểm tra lại trạng thái và ledger cuối, không chạy lại luồng. |

Các kết luận áp dụng cho `feature/warehouse@77a227651291fd2e9b8b06a95fac59bb236422c4` với working tree dirty và JS nạp từ Metro QA. APK Dev Client `com.nuoi.ong.mobile` versionName 1.0.0, versionCode 4, cài 11/11/2026; SHA build native chưa xác minh. Không gán kết quả cho một APK release hoặc nhánh `dev` khác.

## UIUX-MOB-006 — Run #7

- Ngày: 28/11/2026, khoảng 13:28–13:32 +07, Huawei P30 lite MAR-LX2, Android 10.
- Clerk Development, EMPLOYEE Quốc Khánh trên Mobile; FARM_OWNER Quốc Duy trên Web QA. API QA 5051, Metro 8082, Web QA localhost:3000, DB `nuoi_ong_qa_mobile` bản sao riêng trên Docker local port 5436.
- Fixture `QA-MOB006-RUN7-20261128`, Receipt `72ba3bcd-f7d1-4ea7-987c-eff4d800cca3`, mã `PN-72ba3bcd`, WH-FIELD. Pre-state DRAFT: `SURV-078=5`, `SURV-001=1`, vị trí tài sản `LOC-FIELD-A`, ghi chú `QA-MOB006-RUN7-20261128-INITIAL`; ledger 0.
- Expected Result giữ nguyên từ test case: Submit chỉ dùng dữ liệu sau PATCH/lưu thành công; nếu save thất bại thì không submit dữ liệu cũ như mới; Web thấy nội dung giống Mobile.

| Thao tác thực tế | Actual Result | Kết quả |
| --- | --- | --- |
| Mobile sửa SURV-078 từ 5 lên 6; bấm Lưu nháp khi proxy QA chặn đúng PATCH của fixture | App báo “Không thể lưu nháp / QA: lưu nháp tạm thời thất bại”; proxy ghi một PATCH `INJECT_503` | PASS |
| Giữ chặn, bấm Gửi duyệt | App báo “Không thể gửi phiếu / QA: lưu nháp tạm thời thất bại”; proxy ghi PATCH thứ hai `INJECT_503`, **không có POST submit**. API/DB vẫn DRAFT, quantity 5, ghi chú cũ, updated_at giữ `2026-11-28T06:28:26.256Z`, ledger 0 | PASS |
| Bỏ chặn, bấm Lưu nháp lại | Proxy ghi PATCH forwarded trả 200; Mobile báo Đã lưu nháp. API/DB DRAFT, quantity 6, vị trí và ghi chú giữ đúng | PASS |
| Rời và mở lại detail Mobile | Android hiển thị lại SURV-078 bằng 6, không lấy quantity 5 cũ | PASS |
| Gửi duyệt sau khi lưu thành công | Proxy ghi PATCH 200 rồi mới POST submit 201; Mobile hiện màn thành công với SURV-078 `6 cái`, SURV-001 `1 bộ` | PASS |
| Đọc Web QA bằng FARM_OWNER | Danh sách `/receipts` có đúng `PN-72ba3bcd` trạng thái Chờ duyệt. Detail `/receipts?id=72ba3bcd-f7d1-4ea7-987c-eff4d800cca3` hiển thị SURV-078 `6 cái`, SURV-001 `1 bộ`, vị trí `LOC-FIELD-A — Kệ A - kho điểm nuôi`, đúng ghi chú | PASS |
| API/DB QA kiểm tra cuối | `PENDING_APPROVAL`, quantity 6, đúng location/note; audit SUBMIT=1, inventory ledger của receipt=0. DB gốc không có fixture này | PASS |

Proxy chạy tại localhost 5052, chỉ trả lỗi với PATCH của Receipt fixture trên; không sửa code sản phẩm, không đổi status trực tiếp trong DB, không ghi header/body/token vào log. Sau khi thử, đã khôi phục ADB reverse `5051→5051` và tắt proxy.

**Evidence thực tế:** [log proxy không chứa token](receipt-006-run7-proxy.redacted.json), [API/DB readback](receipt-006-run7-api-db.redacted.json), [assertions DB cuối](run7-final-checks.redacted.json), [màn trước sửa](../../screenshots/dev-mobile-2026-11-28/006-run7-items.png), [lỗi lưu](../../screenshots/dev-mobile-2026-11-28/006-run7-save-failed.png), [lỗi gửi](../../screenshots/dev-mobile-2026-11-28/006-run7-submit-blocked.png), [retry lưu thành công](../../screenshots/dev-mobile-2026-11-28/006-run7-save-retry.png), [mở lại còn số 6](../../screenshots/dev-mobile-2026-11-28/006-run7-reopen.png), [submit thành công](../../screenshots/dev-mobile-2026-11-28/006-run7-submit-success.png). Web được kiểm tra trực tiếp trong trình duyệt QA, ghi lại DOM hiển thị ở bảng trên; không có ảnh Web lưu file. Không suy diễn ảnh hoặc log chưa thu được.

## UIUX-MOB-009 — kiểm tra khép lại

Chi tiết thao tác và ảnh Android của Run #6 ở [báo cáo Run #6](UIUX-MOB-006-009-RUN6.md). Run #7 không tạo thêm phiếu điều chuyển và không chạy lại thao tác resolve. [Kiểm tra DB chỉ đọc cuối Run #7](run7-final-checks.redacted.json) xác nhận fixture `QA-MOB009-20261128` vẫn `CONFIRMED`, resolution `RETURN_TO_SOURCE`, ledger đúng `TRANSFER_OUT -10`, `TRANSFER_IN +8`, `RETURN_IN +2`; DB gốc không có fixture này.

Không kiểm giao push, đường bấm notification, đồng thời/retry hoặc nhánh WRITE_OFF. Test case gốc cho phép vào notification **hoặc** detail; Run #6 đã kiểm detail thật trên Mobile. Những phạm vi khác không được gán PASS từ lượt này.
