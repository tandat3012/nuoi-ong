# Minh chứng kiểm thử API Integration/E2E — KLCN289

**Dự án:** Hệ thống quản lý nuôi ong

**Ngày kiểm thử:** 30/11/2026

**Nhánh chia sẻ:** `fix-klcn289-api-e2e`

## 1. Kết quả có thể sử dụng trên slide

> Sau khi chuẩn hóa assertion thông báo, thống nhất fixture quyền ADMIN và cập nhật test theo dữ liệu ảnh hiện hành, bộ API E2E đạt **767/767 ca, 0 lỗi**, thuộc **41/41 suite**. Kết quả được xác nhận qua **hai lượt chạy trên hai database kiểm thử mới**.

| Phạm vi | PASS | FAIL | Tổng | Kết quả |
| --- | ---: | ---: | ---: | --- |
| Ca thông báo điều chuyển chạy riêng | 3 lượt | 0 lượt | 3 lượt | PASS cả ba lượt sạch |
| Bộ nhân sự chạy riêng | 18 | 0 | 18 | PASS |
| Bộ seed storefront sau cập nhật một ảnh | 7 | 0 | 7 | PASS |
| Toàn bộ API E2E — lượt xác nhận 1 | 767 | 0 | 767 | 41/41 suite PASS |
| Toàn bộ API E2E — lượt xác nhận 2 | 767 | 0 | 767 | 41/41 suite PASS |

Thời gian Jest báo cáo cho hai lượt toàn bộ: **59,660 giây** và **61,604 giây**. Hai ca KLCN289 đều PASS trong cả hai lượt này.

## 2. Vấn đề và cách xử lý

| Vấn đề | Nguyên nhân được đối chiếu trong mã | Thay đổi | Điều kiện vẫn được kiểm tra |
| --- | --- | --- | --- |
| Thứ tự thông báo điều chuyển không ổn định | Truy vấn chỉ sắp xếp theo `created_at`; hai thông báo có thể cùng thời điểm. Nhánh duyệt trực tiếp vẫn so sánh mảng theo thứ tự. | Chuẩn hóa thứ tự hai mảng trước khi so sánh; kiểm tra toàn bộ loại thông báo. | Đúng người nhận, loại, số lượng; phát hiện bản ghi thừa, thiếu, trùng và actor tự nhận thông báo ngoài kỳ vọng. |
| ADMIN bị mất khi thay vai trò nhân sự trong lượt chạy chung | Một số fixture tạo ADMIN với scope FARM, khác scope SYSTEM của seed; `ON CONFLICT DO NOTHING` giữ lại scope cũ. | Thống nhất ba fixture tạo ADMIN về SYSTEM; xác nhận scope ngay khi chuẩn bị suite nhân sự. | Đổi vai trò FARM vẫn bảo toàn quyền SYSTEM; giữ các kiểm tra chống nâng quyền và bảo vệ chính mình/chủ trại. |
| Test seed mong 23 nhưng nhận 22 bản ghi | Nhóm đã chủ động đổi sản phẩm máy quay mật ong từ hai ảnh thành một ảnh trong thay đổi Cloudinary; test còn dùng số cũ. | Đổi kỳ vọng thành 22; sửa thông báo seed thành 6 ảnh; chia sẻ cùng thay đổi seed dùng URL ảnh của item. | Seed hai lần giữ nguyên ID, không thay số lượng dữ liệu kho, giữ đúng thiết lập kho bán hàng. |

**Cấu trúc 22 bản ghi được test đếm:** 4 danh mục + 6 sản phẩm + 6 biến thể + 6 ảnh. Thiết lập kho bán hàng được kiểm tra riêng và không nằm trong tổng 22 này.

## 3. Môi trường và cách chạy

- PostgreSQL 18 trong container kiểm thử tạm, chỉ mở cổng loopback `55439`, lưu dữ liệu bằng tmpfs.
- Node.js 26.13.1; Jest theo cấu hình `api/test/jest-e2e.json`, chạy `--runInBand`.
- Mỗi lượt tạo database mới, xác nhận `current_database()`, rồi migrate trước khi chạy test. Fixture được các suite tự tạo; không chạy core/catalog seed để chuẩn bị dữ liệu.
- Hai lượt xác nhận toàn bộ dùng `klcn289_test_imagefix_full1` và `klcn289_test_imagefix_full2`.
- `DATABASE_URL` được ghi đè cho tiến trình kiểm thử. Database dự án và file `.env` không bị chỉnh sửa. Container tạm được dừng sau khi kiểm thử.

Lệnh Jest tương đương, chạy từ `api/` với `DATABASE_URL` đã trỏ vào database test mới và đã migrate:

```bash
# Bộ seed storefront
node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand --runTestsByPath test/storefront-seed.integration.e2e-spec.ts

# Toàn bộ API E2E; chạy trên hai database mới riêng biệt
node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand
```

## 4. Gợi ý nội dung cho ba slide

### Slide 1 — Phạm vi và phương pháp

- Kiểm thử API E2E theo cấu hình Jest hiện tại: 41 suite, 767 ca.
- Các suite tích hợp sử dụng PostgreSQL kiểm thử riêng theo fixture của từng suite.
- Mỗi lượt xác nhận dùng database mới; kiểm tra cả chạy riêng và chạy chung.

### Slide 2 — Các vấn đề đã xử lý

- Loại bỏ phụ thuộc thứ tự dòng trong assertion thông báo.
- Đồng nhất scope ADMIN giữa các fixture và seed.
- Đồng bộ kỳ vọng test với dữ liệu một ảnh theo thay đổi của nhóm.

### Slide 3 — Kết quả xác nhận

- Lượt 1: **767 PASS / 0 FAIL**.
- Lượt 2: **767 PASS / 0 FAIL**.
- **41/41 suite PASS** trong cả hai lượt.
- Database dự án được giữ nguyên.

## 5. Nguồn bằng chứng và phạm vi số liệu

- [Báo cáo chi tiết](REPORT.md) lưu cả kết quả trước sửa và các lượt xác nhận mới.
- Log/JSON local trong cùng thư mục: `imagefix-storefront.log/.json`, `imagefix-full1.log/.json`, `imagefix-full2.log/.json`. Dữ liệu thô được giữ tại máy; không đưa vào commit vì có ID fixture và thông tin đường dẫn local.
- Bản sửa hai ca ban đầu: commit `bc542b1`; kết quả cuối được chạy trên checkout local có bản cập nhật seed một ảnh và test tương ứng. Các thay đổi local khác, bao gồm script migrate, vẫn tồn tại khi chạy. Đây không phải kết quả CI của một clean checkout.
- Phạm vi chính xác là toàn bộ các test khớp `api/test/jest-e2e.json`; không dùng số 767 để khẳng định kết quả kiểm thử frontend/mobile.
- Báo cáo ngày 11/11/2026 tại commit `fbdd89c0157eed704d1b3cc91f26ce10a1103426` ghi nhận **750 PASS, 2 FAIL, tổng 752 ca**. Lượt hiện tại có tổng **767 ca**; hai mốc thuộc hai phiên bản/phạm vi khác nhau, không trình bày thành cùng một bộ 752 ca.
- Bộ **40 ca ưu tiên của Chương 5** là số liệu riêng trong tài liệu lịch sử; lượt này không xác nhận lại bộ đó theo danh sách ưu tiên.
