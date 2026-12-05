# Design QA — Chi tiết phiếu bảo trì

- Source visual truth: `C:/Users/LEGION/AppData/Local/Temp/codex-clipboard-18ca4128-e191-4438-848c-6961a1fc0bfb.png` (phương án 2 người dùng chọn; 1487 × 1024 px).
- Implementation screenshot: ảnh chụp trực tiếp trong IAB, tab 1, route `http://localhost:3000/maintenance?id=7cbac7e8-f774-4a06-b5be-4aab7bbb1d1c`; ảnh được hiển thị trong phiên Codex, không có file ảnh cục bộ để dẫn.
- Implementation viewport: 697 × 873 px (ảnh chụp 697 × 873 px; mật độ 1× theo viewport trình duyệt).
- State: phiếu đã hủy; đã xem thêm phiếu bảo trì hoàn tất để rà nội dung nghiệm thu, nhập lại kho và chi phí.
- Full-view evidence: sau lần chỉnh bố cục, phiếu hoàn tất được mở tại IAB. Ở viewport hẹp, các nhóm xếp dọc; chi phí đứng ngay trước mô tả/kết quả, sau đó là lịch sử.
- Focused-region evidence: ảnh sau sửa cho thấy kết quả nghiệm thu, kỳ bảo trì tiếp theo và trạng thái nhập lại kho nằm trong nhóm dưới Chi phí. Phiếu hủy giữ badge đỏ và không hiện thao tác.
- Typography: kế thừa thang chữ hiện có; tiêu đề nhóm nổi bật, nhãn dịu hơn, giá trị đậm vừa.
- Spacing/layout: dùng hai cột từ breakpoint `lg`; lịch và người phụ trách bên trái, chi phí bên phải, lịch sử toàn chiều ngang. Ở viewport hẹp, các nhóm xếp dọc.
- Colors/tokens: dùng token `border`, `card`, `muted`, `foreground` và `primary`; badge hủy/hoàn tất giữ màu trạng thái ngữ nghĩa.
- Images/assets: không có ảnh nội dung trong mock; icon giao diện dùng thư viện hiện có.
- Copy/content: các trường nghiệp vụ đang có được giữ nguyên; không đổi luồng thao tác hoặc dữ liệu.

## Comparison History

- Lượt đầu: ảnh người dùng cho thấy kết quả bị đẩy sang cột thứ ba, tạo khoảng trống lớn.
- Đã sửa: bỏ span hàng/cột gây xung đột; đặt người phụ trách ở cột trái, chi phí ở cột phải hàng đầu, kết quả ngay bên dưới chi phí ở cột phải.
- Sau sửa: ảnh IAB xác nhận thứ tự này trên màn hình hẹp. Chưa có ảnh sau sửa ở viewport desktop.

## Finding

- [P2] Chưa xác nhận trực quan cân bằng hai cột sau sửa ở viewport desktop.
  - Evidence: source mock là 1487 × 1024 px; IAB hiện cung cấp viewport 697 × 873 px nên chỉ xác nhận được thứ tự responsive xếp dọc.
  - Impact: chưa thể đối chiếu chính xác khoảng cách và tỷ lệ hai cột ở breakpoint desktop.
  - Fix: chụp lại cùng phiếu ở viewport desktop để xác nhận không còn cột ngầm hoặc khoảng trống lớn.

## Implementation Checklist

- [x] Chia thông tin thành form có tiêu đề nhóm, icon và màu nhấn.
- [x] Chuyển chi phí thành các dòng nhãn–giá trị và nhấn nhẹ tổng chi phí.
- [x] Giữ lịch sử toàn chiều ngang bên dưới và giữ logic trạng thái.
- [x] Rà phiếu đã hủy và phiếu đã hoàn tất trên giao diện.
- [ ] So sánh lại ở viewport desktop cùng kích thước với source.

final result: blocked
