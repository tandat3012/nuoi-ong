# UIUX-MOB-006 và UIUX-MOB-009 — Run #6, Android thật

## Kết quả

| Ca | Kết luận lượt này | Phạm vi đã kiểm chứng |
| --- | --- | --- |
| UIUX-MOB-006 | BLOCKED đối với nghiệm thu đầy đủ; luồng chính PASS | Sửa quantity/note/location, lưu nháp, rời/mở lại, cảnh báo chưa lưu, bỏ thay đổi, submit và API/DB readback đạt. Nhánh PATCH thất bại chưa thực thi do thiếu harness QA có sẵn. |
| UIUX-MOB-009 | PASS | Workflow tạo/submit/xuất 10/nhận 8/DISCREPANCY/resolve hợp lệ; Android hiển thị đúng trước và sau resolve; tồn và ledger khớp. |

Đây là kết quả quan sát mới, không kế thừa kết luận PASS thủ công của Run #5. Không đổi Expected Result hoặc lịch sử cũ.

## Môi trường và cách thực thi

- Ngày chạy: 28/11/2026, múi giờ Asia/Ho_Chi_Minh (+07:00).
- Repo: `nuoi-ong`, branch `feature/warehouse`, HEAD `77a227651291fd2e9b8b06a95fac59bb236422c4`.
- Working tree dirty ở `mobile/app/_layout.tsx`, `MaintenanceRequestDetailScreen.tsx`, `AuthScreen.tsx`, `MobileShell.tsx`; có untracked từ trước và evidence mới. Không gán kết quả này cho nhánh `dev` hoặc APK được build từ HEAD trên.
- Thiết bị: HUAWEI P30 lite / MAR-LX2, Android 10. ADB USB đã được người dùng cấp quyền.
- APK: `com.nuoi.ong.mobile`, versionName `1.0.0`, versionCode `4`, lastUpdateTime `2026-11-11 18:34:01`; SHA build native của APK chưa xác minh. JavaScript hiện tại tải từ Metro QA, không build APK mới.
- API QA: `http://127.0.0.1:5051/api/v1`, chạy từ source qua ts-node. Health database trả `{"status":"ok"}`.
- Metro QA: `127.0.0.1:8082`; app nhận `hostUri=127.0.0.1:8082`, API port được đặt `5051` trong môi trường tiến trình. Hai cổng được nối qua `adb reverse`.
- Web QA: `http://localhost:3000`, launcher `start-web-qa.cjs`, API 5051 và Clerk Development. Người dùng đăng nhập các tài khoản xử lý tại đây; thao tác nghiệp vụ của fixture 009 thực hiện qua API với Clerk session JWT hợp lệ.
- DB: `nuoi_ong_qa_mobile`, PostgreSQL local cổng 5436, được người dùng tạo và restore từ bản sao `nuoi_ong_local`. Không migration/reset/seed/truncate. Các trạng thái phiếu được tạo qua workflow, không UPDATE status trực tiếp.
- Push worker API QA bị tắt: không kiểm thử giao push; thông báo trong DB QA vẫn có thể được tạo bởi nghiệp vụ.
- Chỉ sửa script/evidence kiểm thử trong lượt này; không sửa product source để làm test đạt.
- JWT/key chỉ dùng trong bộ nhớ tiến trình, không ghi ra log. Script sử dụng SDK Clerk lấy token của phiên Development đang hoạt động, không tắt guard hay đổi role.

## UIUX-MOB-006

**Expected Result gốc:** Submit chỉ dùng dữ liệu sau PATCH/lưu thành công; nếu save thất bại thì không submit dữ liệu cũ như mới; Web thấy nội dung giống Mobile.

- Fixture tag: `QA-MOB006-20261128`.
- Receipt ID: `09e6b66f-2957-4376-b486-7ca80ef8910c`, nhãn Mobile `PN-09e6b66f`.
- Actor Mobile: Quốc Khánh, EMPLOYEE, FARM-DEMO, WH-FIELD.
- Pre-state: tạo DRAFT qua API lúc 12:54:52+07, `SURV-078=5`, `SURV-001=1`, asset code synthetic `QA-MOB006-20261128-AST-01`, location null, note `QA-MOB006-20261128-INITIAL`. Ledger của phiếu bằng 0.

| Bước thực chạy | Actual Result | Kết quả |
| --- | --- | --- |
| Mở đúng Receipt DRAFT trên Android | Hiện hai dòng ban đầu, đúng chủ phiếu/kho/trạng thái | PASS |
| Sửa số lượng, vị trí và ghi chú | Nhập SURV-078=7, chọn LOC-FIELD-A cho dòng ASSET, note thành `QA-MOB006-20261128-EDITED` | PASS |
| Bấm Lưu nháp trên UI | Hiện Đã lưu nháp. API/DB readback có quantity=7, location_id=a3c1dee2-4bac-4504-8320-7b965436a6a4 và note EDITED, trạng thái DRAFT. updated_at=2026-11-28T05:57:38.186Z | PASS |
| Rời màn, mở lại detail | Android hiển thị lại quantity=7 và ghi chú EDITED; API đọc lại đúng location | PASS |
| Kiểm tra thay đổi chưa lưu | Tăng tạm từ 7 lên 8 rồi bấm back: hiện hộp thoại Lưu nháp/Thoát không lưu. Chọn Thoát không lưu; DB vẫn là 7 và note EDITED | PASS |
| Mở lại và bấm Gửi duyệt Nhập kho | Android hiện Phiếu nhập đã gửi duyệt, summary đúng 7 cái và 1 bộ | PASS |
| API và DB sau submit | PENDING_APPROVAL, quantity=7, location/note giữ nguyên; updated_at=2026-11-28T05:59:24.704Z | PASS |
| Kiểm tra trùng | Một Receipt theo tag; audit CREATE=1, UPDATE=2, SUBMIT=1. Ledger bằng 0, phù hợp phiếu mới gửi duyệt | PASS |
| Save/PATCH thất bại rồi submit | Không có fault-injection harness QA sẵn có được xác định; không mô phỏng trong lượt này | NOT RUN |
| Đối chiếu qua Web UI | Không mở Receipt trên web để quan sát. Đã đối chiếu bằng API và DB, là hai kênh readback thực chạy | NOT RUN riêng Web UI |

**Kết luận:** luồng lưu thành công và submit đã đạt. Giữ BLOCKED cho kết luận đầy đủ của Expected Result vì hành vi khi Save/PATCH thất bại chưa được chứng minh. Không suy diễn unit test hoặc kiểm tra source thành PASS nhánh này. Không thu riêng HTTP response PATCH/submit của điện thoại; bằng chứng cho hai thao tác là UI thực tế, readback và audit. Log API kèm theo là các request setup/GET đã thực gọi, không phải bản ghi giả các request Mobile.

**Evidence:**

- [API/DB thực tế](receipt-006-api-db.redacted.json).
- [Pre-state](../../screenshots/dev-mobile-2026-11-28/006-before.png).
- [Dòng hàng ban đầu](../../screenshots/dev-mobile-2026-11-28/006-before-items.png).
- [Số lượng đã sửa](../../screenshots/dev-mobile-2026-11-28/006-edited-quantity.png).
- [Trước lưu](../../screenshots/dev-mobile-2026-11-28/006-before-save.png).
- [Lưu nháp thành công](../../screenshots/dev-mobile-2026-11-28/006-save-settled.png).
- [Mở lại vẫn giữ dữ liệu](../../screenshots/dev-mobile-2026-11-28/006-reopened-quantity.png).
- [Cảnh báo chưa lưu](../../screenshots/dev-mobile-2026-11-28/006-unsaved-exit-prompt.png).
- [Gửi duyệt thành công](../../screenshots/dev-mobile-2026-11-28/006-submit-action.png).

## UIUX-MOB-009

**Expected Result gốc:** DISCREPANCY được hiểu là đang chờ xử lý; hiển thị số đã xuất/nhận/lệch khi có; không nói tồn kho không đổi/phiếu kết thúc khi nguồn đã giảm và đích đã nhận một phần.

- Fixture tag: `QA-MOB009-20261128`.
- Transfer ID: `c2348af5-9a1f-4904-a42b-be4cee9d1eec`, mã `CK-2026-000002`.
- Creator: EMPLOYEE Quốc Khánh. Actor xuất/nhận/resolve thực tế: FARM_OWNER Nguyễn Quốc Duy. Phiên WAREHOUSE_MANAGER đã hết trước khi xuất, nên không gán thao tác xuất/nhận cho quản lý kho.
- Kho nguồn WH-FIELD, kho đích WH-MAIN; mặt hàng SURV-078, QUANTITY.
- Pre-state snapshot trước tạo: nguồn 194, đích chưa có balance (tương đương 0), chưa có ledger của fixture.
- Tạo DRAFT/submit qua API lúc khoảng 13:05+07; lúc đó chưa có phiên quản lý để tiếp tục. Đọc lại cùng ID trước khi resume, không tạo phiếu trùng.
- Sau người dùng đăng nhập Chủ trại: `/confirm` và `/receive` qua API hợp lệ lúc 13:20:20+07, nhận 8 trên dòng xuất 10, reason `QA: thieu 2 don vi khi van chuyen`.

| Bước thực chạy | Actual Result | Kết quả |
| --- | --- | --- |
| Tạo DISCREPANCY bằng workflow | DRAFT → PENDING_APPROVAL → IN_TRANSIT → DISCREPANCY, không sửa status bằng SQL | PASS |
| Mở detail trên Android bằng app deep link | Hiện CHỜ XỬ LÝ CHÊNH LỆCH, badge amber, đúng kho nguồn/đích | PASS |
| Đọc dòng vật tư và thông điệp | Đã xuất 10, thực nhận 8, chênh lệch thiếu 2, đúng lý do. Thông điệp nói nguồn đã xuất, đích nhận một phần và chờ chủ trại xử lý | PASS |
| Đối chiếu DB ở DISCREPANCY | Nguồn 184, đích 8; ledger TRANSFER_OUT=-10, TRANSFER_IN=+8 | PASS |
| Resolve hợp lệ | FARM_OWNER POST `/resolve` với RETURN_TO_SOURCE và note; status CONFIRMED, resolution RETURN_TO_SOURCE lúc 13:21:51+07 | PASS |
| Refresh Mobile sau resolve | Badge xanh ĐÃ XỬ LÝ LỆCH, có kết quả xử lý/căn cứ/thời gian. Thông điệp nói phần thiếu đã hoàn trả về nguồn; vẫn hiển thị đúng lịch sử xuất 10, nhận 8, thiếu 2 | PASS |
| Đối chiếu số dư và ledger cuối | Nguồn 186, đích 8; thêm đúng RETURN_IN=+2, tổng ba dòng ledger. Tổng tồn cuối 194 bằng tổng đầu | PASS |

**Kết luận:** PASS trong phạm vi detail Mobile, workflow API và readback DB. Không thử đường bấm notification hay giao push trong lượt này; precondition cho phép mở notification/detail. Không thử lại resolve/receive đồng thời. Ghi nhận phụ: mã CK dài bị xuống dòng cạnh badge; không sửa UI trong lượt QA này.

**Evidence:**

- [Log workflow API và DB](transfer-009-api-db.redacted.json).
- [Badge và hai kho trước resolve](../../screenshots/dev-mobile-2026-11-28/009-before-resolve.png).
- [Xuất/nhận/thiếu/lý do/thông điệp](../../screenshots/dev-mobile-2026-11-28/009-quantities-notice.png).
- [Badge sau resolve](../../screenshots/dev-mobile-2026-11-28/009-after-resolve-top.png).
- [Kết quả resolve](../../screenshots/dev-mobile-2026-11-28/009-after-resolve-result.png).
- [Thông điệp sau resolve](../../screenshots/dev-mobile-2026-11-28/009-after-resolve-notice.png).

## Kiểm tra cuối và trạng thái môi trường

- [Final checks chỉ đọc](final-checks.redacted.json), thời điểm 13:23:09+07: tất cả assertions trong script đạt. Đây là kiểm tra dữ liệu cuối ca, không phải bộ unit test hoặc số lượng UI tests tự động.
- DB local gốc `nuoi_ong_local`: không có hai fixture QA, tồn SURV-078 tại WH-FIELD vẫn là 194.000. Kiểm tra này chứng minh các fixture/số dư được đối chiếu tách khỏi DB gốc; không khẳng định mọi bảng DB gốc bất biến nếu có hoạt động khác của người dùng.
- DB QA giữ lại Receipt PENDING_APPROVAL và Transfer CONFIRMED để xem lại evidence; không xóa fixture hoặc reset.
- API QA 5051, Metro QA 8082 và Web QA 3000 được giữ chạy cho người dùng kiểm tra. API local gốc 5050 không bị đổi file env.
- Chưa chạy bộ Jest/build mới trong lượt này; không dùng số test lịch sử làm kết quả hiện tại.

Muốn khép lại 006 đầy đủ: chuẩn bị/phê duyệt harness lỗi PATCH trong QA rồi chạy fixture mới, chứng minh save thất bại không gửi state cũ. Không sửa kết quả hiện tại thành PASS trước khi có evidence đó.
