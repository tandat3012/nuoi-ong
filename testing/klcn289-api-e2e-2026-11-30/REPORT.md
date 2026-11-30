# KLCN289 — Kết quả sửa và chạy lại hai ca API E2E

Ngày chạy: 30/11/2026 (Asia/Ho_Chi_Minh).

- Nhánh kiểm thử ban đầu: `fix/klcn289-api-e2e`; đổi thành `fix-klcn289-api-e2e` khi push vì remote đã có nhánh `fix`, không cho tạo tên `fix/*`.
- HEAD: `d653c347ecb31c329ef477d238b532103d03a5a5` cộng các thay đổi chưa commit.
- Tại thời điểm kiểm thử, checkout có thay đổi của người dùng từ trước; chưa commit hoặc push. Kết quả dưới đây phản ánh checkout đó, không phải một clean checkout của riêng bản sửa test.
- Môi trường: Node.js 26.13.1; Jest theo `api/test/jest-e2e.json`, `--runInBand`; PostgreSQL 18 trong container tạm `nuoi-ong-klcn289-e2e-20261130`, cổng loopback 55439, dữ liệu tmpfs.
- Mỗi lượt dùng database mới, xác nhận `current_database()` trước khi migrate bằng `api/scripts/migrate.cjs`. Không chạy core/catalog seed; các test tạo fixture riêng. Không thay `.env` hay database dự án.

## Kết quả mới nhất sau khi kết hợp dev 6116a9f

Bản mã kiểm thử: `2d1cc43` trên nhánh `fix-klcn289-api-e2e`, đã merge `origin/dev` tại `6116a9f`. Xung đột fixture được giải quyết bằng cách giữ cả ADMIN/SYSTEM và DELIVERY_STAFF mới.

Lượt đầu sau kết hợp phát hiện 11 ca bảo hành dùng quản lý cửa hàng để giao đơn, không còn hợp lệ theo phân quyền mới. Đã sửa riêng fixture `api/test/store-warranties.integration.e2e-spec.ts` tại ba chỗ: quản lý phân công nhân viên DELIVERY_STAFF, nhân viên được phân công thực hiện ship/complete. Giữ nguyên assertion nghiệp vụ bảo hành. Hai matcher được khai báo kiểu `unknown` để đáp ứng ESLint, không đổi hành vi assertion.

| Kiểm tra mới | PASS | FAIL | Tổng | Suite |
| --- | ---: | ---: | ---: | --- |
| Unit test API liên quan | 13 | 0 | 13 | 3/3 PASS |
| Bộ bảo hành riêng sau sửa fixture | 11 | 0 | 11 | 1/1 PASS |
| Toàn bộ API E2E lần 1 | 769 | 0 | 769 | 41/41 PASS |
| Toàn bộ API E2E lần 2 | 769 | 0 | 769 | 41/41 PASS |

Thời gian Jest: 113.106 giây và 88.89 giây. Hai database mới: `klcn289_test_pr_fixed_full1`, `klcn289_test_pr_fixed_full2`, PostgreSQL tạm cổng 55439. Không thay database dự án. Code được chạy từ worktree riêng, dùng dependency hiện có; helper migrate local được chép sang để chuẩn bị database rỗng, không nằm trong commit. Các thay đổi chưa commit khác của checkout người dùng không được đưa sang worktree. Log/JSON local: `pr-fixed-full1.log/.json`, `pr-fixed-full2.log/.json`; lỗi phát hiện trước sửa có trong `pr-full1.log/.json` và lượt bảo hành đã sửa trong `pr-warranty-fixed.log/.json`.

Prettier, ESLint các file test/seed thuộc bản sửa và `git diff --check`: PASS. Tổng 769 cao hơn lượt trước 767 vì dev có thêm hai ca E2E; không thay thế số liệu lịch sử 752 bằng cách cộng gộp. Lỗi phục hồi danh sách nhân viên giao hàng chưa được sửa trong PR này.

## Cập nhật sau khi thống nhất dữ liệu một ảnh

Thành viên nhóm xác nhận việc mỗi sản phẩm dùng một ảnh là có chủ đích trong thay đổi Cloudinary. Đã cập nhật test storefront từ 23 thành 22 bản ghi (4 danh mục + 6 sản phẩm + 6 biến thể + 6 ảnh), và thông báo CLI từ 7 thành 6 ảnh. Bản cập nhật chia sẻ cùng thay đổi seed một ảnh sẵn có, lấy URL từ `items.image_url` và dùng ảnh dự phòng khi thiếu URL.

| Lượt sau sửa | PASS | FAIL | Tổng | Suite |
| --- | ---: | ---: | ---: | --- |
| Storefront seed riêng, database mới | 7 | 0 | 7 | 1/1 PASS |
| Toàn bộ API E2E, database sạch lần 1 | 767 | 0 | 767 | 41/41 PASS |
| Toàn bộ API E2E, database sạch lần 2 | 767 | 0 | 767 | 41/41 PASS |

Log/JSON local: `imagefix-storefront`, `imagefix-full1`, `imagefix-full2` (đuôi `.log`/`.json`). Database lần lượt là `klcn289_test_imagefix_storefront`, `klcn289_test_imagefix_full1`, `klcn289_test_imagefix_full2`, cùng PostgreSQL tạm cổng 55439; migrate từ rỗng trước từng lượt. Hai lượt toàn bộ mất 59.660 giây và 61.604 giây theo Jest. Hai ca KLCN289 tiếp tục PASS trong cả hai lượt. Kết quả cũ bên dưới được giữ làm lịch sử, đã được thay thế bằng kết quả mới này.

Prettier và ESLint trên test storefront/script seed, cùng `git diff --check`: PASS. Bản minh chứng cho slide: [MINH_CHUNG_KIEM_THU_SLIDE.md](MINH_CHUNG_KIEM_THU_SLIDE.md).

## Thay đổi

1. `api/test/stock-document-approval.integration.e2e-spec.ts`: chuẩn hóa thứ tự cả mảng thực tế và kỳ vọng, gồm cả nhánh duyệt trực tiếp từng bị so sánh theo thứ tự `created_at`. So sánh chính xác người nhận và **toàn bộ type**, giữ kiểm tra số lượng; không loại bỏ bản ghi trùng khi chuẩn hóa. Vẫn kiểm tra approver, creator và actor như hợp đồng hiện hành.
2. Thống nhất `ADMIN` scope `SYSTEM` theo seed tại ba nơi có thể tạo role đó: `api/test/store-orders.fixture.ts`, `api/test/stock-document-approval.integration.e2e-spec.ts`, `api/test/notification-outbox.integration.e2e-spec.ts`.
3. `api/test/personnel.integration.e2e-spec.ts`: kiểm tra scope `ADMIN` ngay trong bước chuẩn bị để phát hiện fixture nhiễm từ suite khác. Giữ nguyên assertion bảo toàn ADMIN khi đổi sang GUEST/EMPLOYEE.

Không thay đổi code nghiệp vụ, schema hoặc migration.

## Kết quả trước khi cập nhật test seed một ảnh

| Lượt | PASS | FAIL | SKIP | Tổng |
| --- | ---: | ---: | ---: | ---: |
| Ca thông báo transfer, database sạch lần 1 | 1 | 0 | 58 | 59 |
| Ca thông báo transfer, database sạch lần 2 | 1 | 0 | 58 | 59 |
| Ca thông báo transfer, database sạch lần 3 | 1 | 0 | 58 | 59 |
| Riêng suite nhân sự | 18 | 0 | 0 | 18 |
| Toàn bộ E2E lần 1 | 758 | 9 | 0 | 767 |
| Toàn bộ E2E lần 2, sửa tên database test | 766 | 1 | 0 | 767 |
| Riêng suite seed storefront để đối chiếu lỗi còn lại | 6 | 1 | 0 | 7 |

Hai ca được yêu cầu đều PASS trong **cả hai** lượt toàn bộ. Hai suite chứa chúng đạt 59/59 và 18/18 trong cả hai lượt; thứ tự hai suite giữa hai lượt cũng đảo nhau (xem JSON).

Lần toàn bộ đầu dùng database `klcn289_full1` riêng nhưng tên thiếu chữ `test`, khiến 7 ca seed bị guard từ chối. Hai ca khác báo `ECONNRESET` tại kiểm thử chuyển kho đồng thời; chúng PASS trong lần toàn bộ thứ hai. Lần thứ hai dùng `klcn289_test_full2`.

Lỗi còn lại của lần thứ hai: `Storefront seed — upserts all five tables twice with stable IDs and unchanged warehouse data`, tại `api/test/storefront-seed.integration.e2e-spec.ts:124`, kỳ vọng 23 bản ghi nhưng nhận 22. Chạy riêng suite này trên database mới cũng tái hiện cùng lỗi (6 PASS, 1 FAIL). Không sửa phần seed storefront đang có thay đổi sẵn của người dùng trong công việc sửa hai ca này. Vì bộ đầy đủ chưa PASS nên runner dừng trước lượt `full3`; không tuyên bố toàn bộ bộ test xanh.

Tổng 767 ca thuộc checkout hiện tại, khác số lịch sử 752 ca của commit `fbdd89c0157eed704d1b3cc91f26ce10a1103426`. Suite nhân sự hiện tại có 18 ca, khác con số lịch sử 31.

Prettier check, ESLint trên bốn file đã sửa, và `git diff --check`: PASS.

## Lệnh và bằng chứng

Bản commit đầu (`bc542b1`) gồm bốn file test/fixture đã sửa và báo cáo này. Runner, log/JSON thô và script migration local được giữ tại máy, không nằm trong commit. Các lệnh runner dưới đây ghi lại cách đã chạy ở checkout local; kết quả toàn bộ (bao gồm lỗi seed storefront) phụ thuộc cả những thay đổi chưa commit của checkout đó.

Chạy từ thư mục gốc dự án, sau khi tạo PostgreSQL tạm:

```bash
docker run -d --name nuoi-ong-klcn289-e2e-20261130 --tmpfs /var/lib/postgresql -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=klcn289_test -p 127.0.0.1:55439:5432 postgres:18-bookworm
node testing/klcn289-api-e2e-2026-11-30/run.cjs
node testing/klcn289-api-e2e-2026-11-30/run.cjs full
node testing/klcn289-api-e2e-2026-11-30/run.cjs storefront
```

Runner đặt DATABASE_URL riêng cho child process, gọi migration rồi Jest. Lệnh Jest cho hai ca:

```bash
node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand --runTestsByPath test/stock-document-approval.integration.e2e-spec.ts -t 'transfer notifies approvers on submit and the creator on review, but never the actor'
node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand --runTestsByPath test/personnel.integration.e2e-spec.ts
```

Lệnh Jest chạy từ `api/`, với DATABASE_URL được runner ghi đè. Tại máy chạy test, log stdout/stderr, log migration và JSON kết quả nằm cùng thư mục báo cáo. Lần đầu runner dùng tên database `klcn289_notification1/2/3`, `klcn289_personnel`, `klcn289_full1`; runner hiện dùng tiền tố `klcn289_test_` để đáp ứng guard. Tái chạy runner cần container mới hoặc tên database mới. Container tạm được dừng sau khi kiểm tra; dữ liệu tmpfs được giải phóng, log vẫn được giữ.
