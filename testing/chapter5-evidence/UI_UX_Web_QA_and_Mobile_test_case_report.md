# UI/UX Web QA and Mobile Test Case Report

> **Loại tài liệu:** Kế hoạch kiểm thử kèm nhật ký Run; kết quả từng case được ghi ở Mục 10–13.  
> **Ngày lập:** 2026-11-29  
> **Phạm vi:** UI/UX trên Web QA, Mobile và luồng liên thông Web–Mobile–API/DB QA.  
> **Quy tắc:** Chỉ ghi nhận kết quả thực chạy; không sửa Expected Result, không tạo kết quả hoặc bằng chứng giả.

## 1. Mục tiêu

Lập kế hoạch kiểm thử giao diện và luồng nghiệp vụ trên Web QA và Mobile; xác nhận dữ liệu/trạng thái hiển thị nhất quán giữa hai nền tảng và API/DB QA.

## 2. Căn cứ và quy tắc lập test case

- Dùng mã test case, Expected Result và trạng thái đã có trong tài liệu hiện hành; rà soát trước khi thêm mã mới.
- `UIUX-MOB-006` và `UIUX-MOB-009` đã PASS và đóng theo hồ sơ hiện có; loại khỏi phạm vi chạy mới. Chỉ chạy hồi quy lại khi có thay đổi liên quan hoặc yêu cầu riêng.
- Phân biệt test tự động với kiểm thử UI/E2E trên thiết bị/trình duyệt. Unit test không thay thế bằng chứng UI.
- Giữ lịch sử cũ; mỗi lần chạy mới là một Run riêng, không ghi đè.

## 3. Phạm vi kiểm thử

| Nhóm nghiệp vụ/UI | Mobile | Web QA | Tiêu chí đối chiếu |
|---|---|---|---|
| Đăng nhập và phiên | Đăng nhập, khôi phục phiên, tải dữ liệu tài khoản, đăng xuất | Đăng nhập, hết phiên, điều hướng theo role | Đúng tài khoản, trang trại và quyền |
| Phân quyền và phạm vi | Đổi trang trại; kiểm tra màn hình/thao tác theo role | Kiểm tra trang và dữ liệu theo role/trang trại | Không lộ dữ liệu hoặc cho phép thao tác vượt quyền |
| Dashboard/báo cáo | Số liệu, làm mới, rỗng/lỗi | Bộ lọc, số liệu tổng hợp, làm mới | Số liệu đúng phạm vi và trạng thái dữ liệu |
| Danh mục/vật phẩm | Tìm kiếm, lọc, chi tiết, ảnh và trường dữ liệu | Danh sách, lọc, chi tiết, tạo/sửa nếu có | Mã, tên, kiểu quản lý, danh mục, đơn vị nhất quán |
| Tồn kho/tài sản | Tồn, lô/tài sản, vị trí, lịch sử | Tồn theo kho, chi tiết lô/tài sản, cảnh báo | Số liệu và hồ sơ khớp sau tải lại |
| QR | Camera, mã đúng/sai, mở chi tiết | Đối chiếu bản ghi tương ứng | QR dẫn đến đúng vật phẩm/tài sản |
| Phiếu nhập/xuất | Tạo/sửa nháp, lưu, gửi, xem trạng thái | Danh sách, duyệt/từ chối, chi tiết | Dữ liệu lưu đúng; không gửi state cũ hoặc tạo giao dịch trùng |
| Kiểm kê | Tạo phiếu, ghi số đếm, lưu/gửi, xem kết quả | Duyệt và xem kết quả xử lý | Kết quả đếm/đối chiếu chính xác |
| Điều chuyển | Xem phiếu, số xuất/nhận/lệch, trạng thái | Tạo/duyệt, nhận, xử lý chênh lệch | Chênh lệch chờ xử lý; trạng thái và ledger đúng sau xử lý |
| Bảo trì | Gửi yêu cầu, theo dõi tiến trình/kết quả | Tiếp nhận, lên lịch, thực hiện, nghiệm thu, nhập lại kho | Trạng thái và kết quả đồng bộ; đúng quyền |
| Thông báo | Danh sách, đã đọc, điều hướng, nội dung dài | Người nhận, trạng thái và liên kết phiếu | Nội dung mới nhất, đúng người nhận, không vỡ bố cục |
| Lịch sử/audit | Lịch sử phiếu và tài sản | Người thao tác, thời gian, thay đổi | Có dữ liệu đối chiếu phù hợp |
| Trạng thái UI/khả dụng | Loading, rỗng/lỗi, mất mạng, bàn phím, cuộn, quay lại | Responsive, bảng, modal, loading/rỗng/lỗi | Không vỡ bố cục hoặc mất thao tác chính |

Commerce/storefront chỉ đưa vào đợt chạy nếu thuộc phạm vi nghiệm thu của phiên bản hiện tại và có test case nguồn tương ứng.

## 4. Tổ chức và thứ tự thực hiện

### P0 — Khởi tạo và nghiệp vụ trọng yếu

1. Preflight môi trường, đăng nhập và phân quyền/phạm vi trang trại.
2. Bảo trì liên nền tảng: Mobile gửi yêu cầu → Web xử lý → Mobile đọc trạng thái/kết quả.
3. QR và chi tiết vật phẩm/tài sản; đối chiếu với Web.
4. Các test case còn mở về phiếu nhập/xuất, kiểm kê, điều chuyển; loại trừ `UIUX-MOB-006/009` đã đóng.

### P1 — Dữ liệu kho và quản trị

5. Danh mục, tồn kho, hồ sơ tài sản.
6. Dashboard, báo cáo, thông báo và lịch sử/audit.
7. Kiểm tra quyền trên các thao tác nghiệp vụ tương ứng.

### P2 — Trường hợp biên giao diện

8. Mạng chậm/mất mạng, API lỗi và thử lại.
9. Dữ liệu rỗng, văn bản dài, ảnh thiếu.
10. Màn hình hẹp, bàn phím, cuộn, modal và quay lại khi có thay đổi chưa lưu.

## 5. Quy trình chạy một test case

1. Ghi branch, HEAD SHA, trạng thái working tree, source/Metro SHA, APK/build và cấu hình môi trường.
2. Ghi thiết bị/trình duyệt, hệ điều hành, tài khoản/role và thời điểm chạy.
3. Tạo fixture synthetic qua UI hoặc workflow/API hợp lệ; ghi fixture tag và pre-state.
4. Thực hiện theo Expected Result trong test case nguồn.
5. Mở cùng bản ghi trên nền tảng còn lại và tải lại để kiểm tra đồng bộ.
6. Đối chiếu API/DB QA ở chế độ chỉ đọc khi cần.
7. Ghi Actual Result, trạng thái, lỗi phát hiện và đường dẫn bằng chứng thật.

## 6. Điều kiện môi trường

- Web và Mobile phải gọi cùng API QA; API QA phải kết nối `nuoi_ong_qa_mobile`.
- Không dùng production hoặc DB gốc `nuoi_ong_local` cho thao tác nghiệp vụ của test.
- Chỉ tạo dữ liệu synthetic trong DB QA qua giao diện/workflow/API; không cập nhật trạng thái trực tiếp trong DB.
- Không chạy migration, reset, seed hoặc truncate trong phạm vi kế hoạch này.
- Push worker QA hiện tắt để không tự phát thông báo ngoài ý muốn. Kiểm thử push cần một kịch bản riêng với fixture/người nhận QA được kiểm soát.

## 7. Quy tắc trạng thái

- **PASS:** đã chạy đủ các bước và Actual Result đáp ứng Expected Result.
- **FAIL:** đã chạy nhưng có sai khác; ghi bước tái hiện và bằng chứng.
- **BLOCKED:** không chạy tiếp được do thiếu môi trường/quyền/thiết bị; nêu nguyên nhân cụ thể.
- **NOT RUN:** chưa thực hiện; không tính là PASS.

Kết quả chạy thực tế được ghi tại các Mục 10–13; trạng thái BLOCKED phản ánh phần còn thiếu và không được tính là PASS.

## 8. Bằng chứng và lưu lịch sử

Mỗi Run cần lưu mã test, môi trường/SHA/build, thiết bị/trình duyệt, role, fixture/pre-state, Expected/Actual, trạng thái, ảnh màn hình thật, log đã che token và API/DB readback nếu có. Không dựng ảnh/log hoặc điền kết quả chưa chạy.

Lưu kết quả thực thi theo quy ước hiện hành trong `testing/chapter5-evidence/logs/` và ảnh trong `testing/chapter5-evidence/screenshots/`; bổ sung Run vào hồ sơ/nhật ký hiện có, không ghi đè lịch sử.

## 9. Tiêu chí hoàn tất

- Các test case còn mở trong phạm vi được chạy hoặc được đánh dấu `BLOCKED`/`NOT RUN` kèm lý do.
- Không còn lỗi P0 chưa xử lý trong các luồng đã chạy.
- Đối chiếu Web/Mobile/API/DB QA đạt; bằng chứng và SHA/build tương ứng được lưu.
- `UIUX-MOB-006` và `UIUX-MOB-009` vẫn giữ trạng thái đã đóng, không cộng vào số lượng test case của đợt mới.

## 10. Run 1 — 2026-11-29

| Test Case | Trạng thái | Kết quả thực tế |
|---|---|---|
| `UIUX-WEB-023` | **BLOCKED (đã chạy một phần)** | Đã xem hồ sơ COMPLETED/REUSE, các trường actor/cost và 8 sự kiện lịch sử; tạo fixture `QA-WEB023-20261129` ở `SCHEDULED`. Thiếu fixture `IN_PROGRESS`/`RECEIVED`/chờ quyết định cuối và phiên nhân viên bảo trì để hoàn tất case. |
| `UIUX-WEB-032` | **BLOCKED (đã chạy một phần)** | Chủ trại truy cập được trang, bộ lọc hoạt động và danh sách rỗng; role WAREHOUSE_MANAGER đã bị chặn trong lần kiểm tra trước. DB QA không có đơn hàng hoặc customer không thuộc farm membership, nên chưa kiểm tra được detail/action/payment/delivery. |

Run ID `FW-WEB-20261129-01`, branch `feature/warehouse`, HEAD `77a227651291fd2e9b8b06a95fac59bb236422c4`. Chi tiết, fixture tag, pre-state và giới hạn bằng chứng nằm ở [run log](logs/feature-warehouse-web-2026-11-29/uiux-web-023-032-run1.md). Không lưu screenshot PNG vào repo; chỉ ghi nhận UI state/screenshot thật trong phiên CUA. Không có kết quả PASS giả.

## 11. Run 2 — 2026-11-29, Guest và role Bảo trì

| Test Case | Trạng thái | Kết quả thực tế |
|---|---|---|
| `UIUX-WEB-023` | **BLOCKED (đã chạy một phần)** | Role Bảo trì xem list/detail và trường actor/cost của hồ sơ hoàn tất; action dialog trên fixture SCHEDULED mở rồi đóng mà không đổi dữ liệu. Thiếu fixture trạng thái trung gian; role không được xem audit history. |
| `UIUX-WEB-032` | **BLOCKED (đã chạy một phần)** | Guest tạo/xem đơn COD synthetic `DH000001`; Chủ trại xác nhận, WAREHOUSE_MANAGER xác nhận PX `PX-2026-000001`. Phiếu xuất chỉ có 0,1 kg khi đơn ghi 1 kg; WAREHOUSE_MANAGER bị chặn ở chi tiết đơn. Chưa kiểm fulfillment/payment states tiếp theo. |

Run ID `FW-WEB-20261129-02`, branch `feature/warehouse`, HEAD `77a227651291fd2e9b8b06a95fac59bb236422c4`. Chi tiết ở [maintenance-role log](logs/feature-warehouse-web-2026-11-29/uiux-web-023-run2-maintenance-role.md) và [guest log](logs/feature-warehouse-web-2026-11-29/uiux-web-032-run2-guest.md). Đã tạo đúng một đơn COD fixture trong DB QA; không thu tiền. Chưa lưu ảnh PNG/API response/DB readback vào repo, không bổ sung bằng chứng giả.


## 12. Run 3 — 2026-11-29, Chủ trại hoàn tất luồng COD synthetic

| Test Case | Trạng thái | Kết quả thực tế |
|---|---|---|
| `UIUX-WEB-032` | **FAIL (workflow và dữ liệu đúng; giao diện thiếu đơn vị)** | Với phiên Chủ trại, `DH000001` chuyển CONFIRMED → SHIPPING → COMPLETED/PAID; COD 55.000₫ được ghi nhận cửa hàng đã nhận. DB read-only xác nhận 1 lượt mua tương đương `0,100 kg`; phiếu xuất `PX-2026-000001` cũng ghi `0,100 kg`, trạng thái `CONFIRMED`. Nhật ký UI giữ nguyên sau reload. Lỗi còn lại: giao diện hiển thị `0,1` nhưng không hiện `kg` cạnh số. |

Run ID `FW-WEB-20261129-03`, branch `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty), Web `localhost:3000`, API QA `5051`, DB QA `nuoi_ong_qa_mobile`, role FARM_OWNER. Thao tác UI diễn ra 14:26–14:27 (+07:00); DB được đối chiếu bằng một transaction `READ ONLY` sau đó và rollback. Dùng fixture COD synthetic `DH000001`; không có tiền thật được chuyển hay DB ghi trực tiếp. Chi tiết tại [Run 3 log](logs/feature-warehouse-web-2026-11-29/uiux-web-032-run3-farm-owner.md). Chưa lưu ảnh/API response; không tạo bằng chứng giả.

## 13. Run 4 — 2026-11-29, retest nhãn đơn vị đơn hàng

| Test Case | Trạng thái | Kết quả thực tế |
|---|---|---|
| `UIUX-WEB-032` | **PASS (retest lỗi hiển thị)** | Mở chi tiết đơn đã hoàn tất `DH000001` trên Web QA. UI hiển thị `0,1 kg` ở cột lượng đặt quy đổi, `1 lượt mua theo quy cách`, và `0,1 kg` ở cột lượng kho cần xuất. Lỗi thiếu đơn vị trong Run 3 đã hết; số lượt mua không còn gây hiểu nhầm là khối lượng 1 kg. |

Run ID `FW-WEB-20261129-04`, branch `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty), Web QA `localhost:3000`, API QA `5051` health `ok`, DB QA `nuoi_ong_qa_mobile` với kết nối PostgreSQL ép `READ ONLY`, role FARM_OWNER/FARM-DEMO. Fixture `DH000001` giữ nguyên `COMPLETED/PAID`; lượt này chỉ đọc giao diện, không gọi mutation hay ghi DB. Kết quả UI được ghi từ accessibility state thực của trình duyệt; không lưu PNG hoặc raw API response. API build và Web test suite của working tree đã chạy trước lượt UI này: build pass, Web `228/228` pass. Chi tiết tại [Run 4 log](logs/feature-warehouse-web-2026-11-29/uiux-web-032-run4-unit-display.md). Kết hợp các bước workflow đã qua ở Run 3 và retest lỗi hiển thị ở Run 4, `UIUX-WEB-032` đạt Expected Result cho luồng đã thực hiện.

## 14. Run 5 — 2026-11-29, hoàn tất UIUX-WEB-023

| Test Case | Trạng thái | Kết quả thực tế |
|---|---|---|
| `UIUX-WEB-023` | **PASS** | Đã chạy nhánh đạt qua Nhân viên bảo trì → Quản lý kho → Chủ trại đến `COMPLETED/CONFIRMED/REUSE`; UI phân biệt `Đang bảo trì`, `Chờ nghiệm thu`, `Chờ duyệt nhập kho`, `Chờ chủ trại quyết định` và `Sẵn sàng sử dụng`. Chạy thêm nhánh `FAILED`; UI và DB xác nhận tài sản ở `MAINTENANCE`, không khả dụng. Chi phí/nhãn, actor, ngày và vị trí hiển thị; hủy dialog nhập lại không tạo phiếu. |

Run ID `FW-WEB-20261129-05`, branch `feature/warehouse` @ `77a227651291fd2e9b8b06a95fac59bb236422c4` (working tree dirty), Web QA `localhost:3000`, API QA `:5051`, DB QA `nuoi_ong_qa_mobile`, FARM-DEMO. Role lần lượt: Nhân viên bảo trì, Quản lý kho, Chủ trại. DB readback chạy `READ ONLY` và `ROLLBACK`; không sửa DB trực tiếp. Fixture đạt `bff2b2dc-f05c-492b-88cc-740ff7b831dd`; fixture thất bại `aa493a17-6fa4-4ed4-9ca8-172e168b95dd`. Ảnh giao diện thật đã được quan sát trong phiên CUA nhưng chưa lưu thành PNG; API request log không được lưu riêng. Chi tiết tại [Run 5 log](logs/feature-warehouse-web-2026-11-29/uiux-web-023-run2-maintenance-lifecycle.md).
