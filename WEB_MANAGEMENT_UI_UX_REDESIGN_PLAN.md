# Kế hoạch nâng cấp UI/UX Web quản lý

## Mục tiêu và ranh giới

- Nâng cấp cách trình bày và khả năng thao tác của toàn bộ giao diện quản lý trên web.
- Giữ nguyên API, request/response, validation, trạng thái, phân quyền và quy tắc nghiệp vụ hiện tại.
- Dùng dữ liệu từ API hiện có. Dữ liệu minh họa trên frame phải ghi rõ là minh họa và không đưa vào ứng dụng.
- Storefront dành cho khách không thuộc phạm vi redesign; phải kiểm tra hồi quy để theme quản lý và storefront không ảnh hưởng lẫn nhau.
- Ưu tiên tái sử dụng component trong web/shared/components/ui và token trong web/app/globals.css.
- Route storefront cho khách và route xác thực được ghi là ngoài phạm vi thiết kế lần này vì không thuộc nghiệp vụ quản lý; vẫn dùng để kiểm tra cách ly theme và không làm thay đổi luồng đăng nhập.

### Route ngoài phạm vi thiết kế

Các route này được loại trừ có chủ đích; lý do là thuộc trải nghiệm mua hàng công khai hoặc xác thực, không thuộc giao diện nghiệp vụ quản lý. Chúng vẫn được dùng cho kiểm tra hồi quy phù hợp.

| Nhóm | Route loại trừ | Lý do |
|---|---|---|
| Xác thực | /sign-in/[[...sign-in]], /sign-up/[[...sign-up]], /auth/continue, /account/change-password | Giữ nguyên UX và logic đăng nhập/xác thực; không nằm trong đợt redesign nghiệp vụ quản lý. |
| Storefront công khai | /, /about, /blog, /cart, /checkout, /contact, /orders, /orders/[id], /policy/[slug], /products, /products/[slug], /track-order | Giao diện khách mua hàng; không redesign trong kế hoạch này. Chỉ kiểm tra không bị ảnh hưởng bởi CSS/theme quản lý. |

## Ma trận A — Route–state

Đối chiếu filesystem hiện có cho thấy 32 route trang quản lý. Trạng thái nền áp dụng khi route lấy dữ liệu: đang tải, lỗi/thử lại, rỗng, lọc không có kết quả, có dữ liệu, không quyền và không tìm thấy. Route có ghi dữ liệu còn có form sạch/đã sửa, validation, đang xử lý, thành công và thất bại. Trạng thái nghiệp vụ phải được lấy từ đúng module/API, không sao chép enum giữa các loại phiếu.

| ID | Route | Trạng thái riêng cần thiết kế |
|---|---|---|
| RT-01 | /dashboard | Tải số liệu, có dữ liệu, dữ liệu rỗng, lỗi tải. |
| RT-02 | /reports | Bộ lọc thời gian, có dữ liệu/không kết quả, lỗi tải. |
| RT-03 | /inventory | Tồn theo cách quản lý vật tư/lô/tài sản; tìm kiếm, lọc, phân trang; không kết quả; chi tiết tồn nếu mở bằng query/panel. |
| RT-04 | /receipts | Danh sách; nháp/chờ duyệt/đã xác nhận/từ chối/hủy theo response; tạo/sửa nháp, gửi, duyệt; lỗi ghi. Không áp dụng COUNTING. |
| RT-05 | /issues | Danh sách phiếu xuất và trạng thái hiện có; phiếu gắn đơn hàng; điều kiện thanh toán/giữ hàng; lọc không kết quả. |
| RT-06 | /issues/[id] | Tải chi tiết, không tìm thấy/không quyền, dòng hàng, hành động theo trạng thái, xác nhận và lỗi thao tác. |
| RT-07 | /transfers | Nháp/chờ duyệt, IN_TRANSIT, DISCREPANCY, nhận đủ/nhận lệch, xử lý sai lệch theo role và kho đích. |
| RT-08 | /counts | Nháp, COUNTING, chờ duyệt, kết quả; dòng QUANTITY/LOT/ASSET; dữ liệu kiểm kê cũ khi tồn thay đổi. |
| RT-09 | /warehouses | Danh sách, ACTIVE/INACTIVE, tìm kiếm/lọc, kho được phân công so với toàn trại, chi tiết, tạo/sửa/ngưng theo quyền; rỗng/lỗi. |
| RT-10 | /materials | Danh sách, ACTIVE/INACTIVE, QUANTITY/LOT, tìm kiếm/lọc, tạo/sửa và trạng thái danh mục/vật tư; rỗng/lỗi. |
| RT-11 | /catalog | Danh mục trại và danh mục shared; ACTIVE/INACTIVE; quyền ghi khác nhau theo loại danh mục; chọn nhóm, form, rỗng/lỗi. |
| RT-12 | /assets | Danh sách, lọc, phân trang, trạng thái rỗng/không kết quả. |
| RT-13 | /assets/[id] | Chi tiết/lịch sử theo trạng thái AVAILABLE, ASSIGNED, IN_USE, DAMAGED, LOST, RETIRED, MAINTENANCE, TRANSFER_PENDING; hành động đúng quyền. |
| RT-14 | /maintenance | SCHEDULED, IN_PROGRESS, RECEIVED, COMPLETED, FAILED, CANCELLED; nhập lại kho PENDING_APPROVAL/CONFIRMED/REJECTED; chờ quyết định REUSE/HOLD. |
| RT-15 | /requests | Hai loại bảo trì/điều chuyển; PENDING_APPROVAL, IN_TRANSIT, DISCREPANCY, CONFIRMED, REJECTED; chọn bản ghi và hành động theo loại/trạng thái/role. |
| RT-16 | /scan | Chưa cấp quyền camera, bị từ chối/không khả dụng, đang quét, QR sai, đang tra cứu, lỗi API, kết quả hợp lệ. |
| RT-17 | /scan/[assetCode] | Tài sản có/không tìm thấy, ngoài trại đang chọn, trạng thái và hành động phù hợp. |
| RT-18 | /scan/item/[itemId] | Vật tư có/không tìm thấy; không coi vật tư là tài sản định danh; hành động hiện có. |
| RT-19 | /scan/inventory/[balanceId] | Số dư tồn có/không tìm thấy; kho/lô/số lượng; phạm vi trại. |
| RT-20 | /store-products | Danh sách, tìm kiếm/lọc, phân trang; DRAFT/PUBLISHED/ARCHIVED; thông tin bán thiếu/đủ; lỗi tải. |
| RT-21 | /store-products/[id] | Chi tiết sản phẩm/quy cách/tồn liên quan; trạng thái sản phẩm và quy cách; gắn/gỡ vật tư, sửa, đổi trạng thái theo role; không tìm thấy/lỗi. |
| RT-22 | /store-stock | Tồn vật lý, held, available; ON/OUT/OFF; tìm kiếm/lọc; có dữ liệu/rỗng/lỗi; tải lại. |
| RT-23 | /store-orders | PENDING, PREPARING, CONFIRMED, SHIPPING, COMPLETED, CANCELLED, RETURNING, RETURNED; thanh toán UNPAID/PAID. |
| RT-24 | /store-orders/[id] | Chi tiết đơn, bổ sung kho, phiếu xuất; xác nhận/giao/hoàn tất/hủy/thanh toán/COD/hoàn trả theo điều kiện hiện có. |
| RT-25 | /store-orders/customers/[userId] | Tải, không tìm thấy, có/không có dữ liệu khách hàng theo response; không nhầm rỗng với lỗi. |
| RT-26 | /deliveries | Đơn có thể nhận/đơn của tôi; nhận giao, đang giao, giao xong, trả đơn/nhận hàng trả; điều kiện COD/chuyển khoản. |
| RT-27 | /store-warranties | RECEIVED, AT_PARTNER, AWAITING_CUSTOMER, IN_REPAIR, BACK_FROM_PARTNER, EXCHANGING, CLOSED, CANCELLED; bước và trường nhập theo trạng thái. |
| RT-28 | /store-payments | Danh sách/lọc giao dịch; MATCHED, AMOUNT_MISMATCH, ORDER_NOT_FOUND, ORDER_NOT_PAYABLE, ALREADY_PAID, WRONG_ACCOUNT; provider SEPAY/SIMULATOR/MANUAL; mô phỏng/đối soát theo chức năng hiện có. |
| RT-29 | /store-reports | Bộ lọc, có dữ liệu/rỗng/không kết quả/lỗi; giữ nguyên cách tính. |
| RT-30 | /personnel | Danh sách, tìm kiếm/lọc, tải/rỗng/lỗi; hành động theo guard hiện có. |
| RT-31 | /personnel/[memberId] | Chi tiết/không tìm thấy/không quyền; role và hành động theo guard hiện có. |
| RT-32 | /history | Có dữ liệu/rỗng/lỗi, lọc, chi tiết thay đổi; không suy diễn trường không có trong log. |

Mỗi route phải được đánh dấu: có frame/trạng thái; không áp dụng kèm lý do; hoặc bị loại trừ kèm lý do. Mọi enum/nhãn chưa xác minh phải được trích từ type, policy hoặc response trước khi thiết kế.

## Ma trận B — Role–action

### B1. Quyền route theo role

Quyền dưới đây phản ánh các cờ trong web/features/auth/farm-roles.ts và web/features/auth/hooks/use-farm-membership.ts. Dấu ✓ là navigation có thể mở route tương ứng, không đồng nghĩa quyền ghi. Mọi route storeOnly còn yêu cầu trại đang chọn có kho bán.

| Role | manageFarm | manageWarehouse | manageStore | deliver | farmArea | restock | masterData | history |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ADMIN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| FARM_OWNER | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| WAREHOUSE_MANAGER | — | ✓ | — | — | ✓ | ✓ | ✓ | ✓ |
| EMPLOYEE | — | — | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| MAINTENANCE_STAFF | — | — | — | — | ✓ | ✓ | — | — |
| STORE_MANAGER | — | — | ✓ | ✓ | — | ✓ | — | ✓ |
| DELIVERY_STAFF | — | — | — | ✓ | — | — | — | — |
| GUEST | — | — | — | — | ✓ | ✓ | ✓ | — |

Navigation item không có requires (ví dụ dashboard) không bị các cờ trên hạn chế. Cờ deliver chỉ cho route giao hàng; không tự cấp quyền quản lý đơn hàng. Role kết hợp trên một membership lấy hợp các quyền.

Role trên cùng membership có thể kết hợp. Quyền hiệu lực còn phụ thuộc trạng thái bản ghi, người tạo, kho/trại, người được phân công và API guard.

### B2. Hành động và điều kiện phải giữ

| Module | Role/policy đã xác định trong code | Hành động phải đối chiếu trên frame |
|---|---|---|
| Phiếu kho | Nhóm duyệt: ADMIN/FARM_OWNER/WAREHOUSE_MANAGER. Nhóm ghi: thêm EMPLOYEE. Người tạo có thể sửa/hủy nháp theo điều kiện. STORE_MANAGER có luồng nhập bổ sung cho kho bán. | Sửa/hủy nháp; gửi duyệt nháp của mình; quản lý kho xác nhận nháp/chờ duyệt; từ chối phiếu được phép. Phiếu gắn đơn hàng không xử lý độc lập khi logic yêu cầu xử lý qua đơn. |
| Yêu cầu bảo trì | PENDING_APPROVAL được nhóm MAINTENANCE_SCHEDULE_ROLES duyệt/từ chối. | Duyệt/từ chối, nhập lý do, đang xử lý, thành công và lỗi. |
| Yêu cầu điều chuyển | Nhóm quản lý kho duyệt/từ chối/nhận; chỉ ADMIN/FARM_OWNER giải quyết DISCREPANCY. Cần đúng kho đích; người lập không tự xử lý sai lệch của mình. | Duyệt, nhận ở kho đích, giải quyết sai lệch theo đúng role/trạng thái. |
| Tạo yêu cầu từ tài sản | EMPLOYEE không thuộc nhóm duyệt có thể tạo yêu cầu; chỉ AVAILABLE mới được yêu cầu chuyển. | Mở đúng form với định danh tài sản; ẩn/chặn chuyển khi không AVAILABLE. |
| Tài sản | Ghi tài sản thuộc nhóm quản lý kho; action set lấy từ assetActions(status), trả tài sản còn phụ thuộc role/status. | Cấp phát, bắt đầu dùng, báo sự cố, bảo trì, chuyển, thu hồi/thanh lý/trả theo policy. |
| Bảo trì | Nhân viên bảo trì theo phân công; quản lý kho xác nhận gửi đi và duyệt nhập lại khi đúng kho; ADMIN/FARM_OWNER quyết định REUSE/HOLD. | Chuẩn bị lịch/đối tác, bắt đầu, nhận, nghiệm thu, lập/duyệt/từ chối phiếu nhập lại, quyết định dùng lại/giữ lại. |
| Đơn hàng | Nhóm quản lý cửa hàng. canConfirmOrder/canShipOrder/canCompleteOrder/canStaffCancelDetail/canMarkPaid/canRemitCod quyết định theo trạng thái đơn, phiếu xuất và thanh toán. | Xác nhận, giao, hoàn tất, hủy, ghi nhận chuyển khoản, đối soát COD/hoàn tiền đúng điều kiện. Không giao đơn chuyển khoản chưa thanh toán hoặc chưa có phiếu xuất được duyệt. |
| Giao hàng | STORE_DELIVERY_ROLES; người đang giữ đơn giao hoặc quản lý cửa hàng theo guard; điều kiện còn phụ thuộc đơn, phiếu xuất và thanh toán. | Nhận giao, trả đơn, giao xong, đối soát chuyển khoản/COD, trả hàng về kho và xác nhận nhận/trả phiếu. |
| Bảo hành | Nhóm quản lý cửa hàng; nextSteps phụ thuộc status, loại bảo hành, quyết định khách và phiếu xuất đổi. | Gửi đối tác, báo giá, ghi quyết định khách, sửa, nhận lại, trả khách, đổi hàng, đóng/hủy; chỉ hiển thị bước hợp lệ tiếp theo. |
| Vật tư/kho | Ghi vật tư và kho dùng canManageWarehouse (ADMIN/FARM_OWNER/WAREHOUSE_MANAGER); Quản lý kho chỉ thấy hoặc đổi kho thuộc phạm vi được phân công khi không có quyền quản trị trại. | Tạo/sửa/ngưng vật tư; tạo/sửa/ngưng kho; xem kho được phân công; giữ trạng thái ACTIVE/INACTIVE và lỗi khi kho còn tồn/tài sản. |
| Danh mục | canWriteCatalog: danh mục shared chỉ ADMIN; danh mục thuộc trại: ADMIN/FARM_OWNER/WAREHOUSE_MANAGER. | Tạo/sửa/ngưng và kích hoạt lại theo loại tài nguyên. FARM_OWNER không sửa danh mục shared nếu chỉ có role này. |
| Sản phẩm/quy cách bán | Route cần STORE_MANAGE_ROLES. canEditCatalog chỉ ADMIN cho tạo/sửa sản phẩm, danh mục cửa hàng, cấu hình catalog và trạng thái DRAFT/PUBLISHED/ARCHIVED. canManageFarm (ADMIN/FARM_OWNER) cấu hình bán hàng và gắn/gỡ vật tư theo trại. | Tách quyền quản trị catalog chung khỏi quyền cấu hình cung cấp của trại; không đưa nút sửa catalog cho STORE_MANAGER/FARM_OWNER khi policy chỉ cho ADMIN. Giữ điều kiện danh mục, quy cách, vật tư và ảnh hiện có. |
| Tồn bán | Route navigation yêu cầu manageStore và trại có kho bán; màn đọc tồn vật lý/held/available và phân loại ON/OUT/OFF. | Thiết kế xem/lọc/tải lại; không biến trạng thái khả dụng thành quyền chỉnh tồn hoặc thay đổi số liệu. |
| Thanh toán cửa hàng | Route dùng STORE_MANAGE_ROLES. Giao dịch dùng PaymentResult và PaymentProvider enums hiện tại. | Mô phỏng/đối soát, lọc, xem giao dịch; giữ nguyên kết quả giao dịch và điều kiện thanh toán. |
| Báo cáo cửa hàng/bảo hành | Route dùng STORE_MANAGE_ROLES; bảo hành dùng nextSteps theo trạng thái, loại bảo hành, quyết định khách và phiếu xuất đổi. | Xem báo cáo; xử lý các bước bảo hành hiện có; chỉ hiện hành động hợp lệ tiếp theo. |
| Nhân sự | canManagePersonnel chỉ ADMIN/FARM_OWNER. canEditMember cho phép ADMIN sửa cả ADMIN/FARM_OWNER; FARM_OWNER không sửa thành viên ADMIN/FARM_OWNER. | Thêm/sửa/kích hoạt thành viên theo giới hạn trên; giữ nguyên bảo vệ chủ trại cuối cùng và các lỗi hiện có. |

Nguồn policy bắt buộc: web/features/auth/farm-roles.ts, web/shared/config/navigation.ts, web/features/stock-documents/stock-document.logic.ts, web/features/requests/requests.logic.ts, web/features/assets/asset.logic.ts, web/features/maintenance/maintenance.logic.ts, web/features/commerce/orders/order.logic.ts, web/features/deliveries/deliveries.logic.ts, web/features/store-warranties/warranty.logic.ts và guard/API của route tương ứng.

Mỗi dòng role–action trong bản bàn giao cần có các cột: Route | Role | Trạng thái | Hành động | Hiện/ẩn/khóa | Điều kiện | Nguồn policy/API | Frame | Kết quả review. Không suy quyền từ tên role hoặc quyền mở route.

## Viewport, theme và khả năng tiếp cận

- Viewport: 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 360×800.
- Mọi route có kiểm tra tràn tại các viewport chốt. Review trực quan sâu theo mẫu bố cục và các route có bố cục/hành động đặc thù.
- Chữ, nút và cột chứa action không bị cắt/che. Bảng cuộn ngang phải giữ được khả năng tìm thấy và thao tác.
- Kiểm tra focus, thứ tự Tab, bàn phím, tương phản và kích thước vùng nhấn. Body mục tiêu 14–16 px; không thu nhỏ chữ chỉ để nhét dữ liệu.
- Giữ token theme quản lý hiện có. Rà selector toàn cục và màu hard-code. Kiểm tra route quản lý và storefront riêng ở các theme sáng/tối dự án hỗ trợ.

Palette hiện tại cần bảo toàn khi làm layout: quản lý sáng dùng nền #fdfbfd, chữ #2d241e, primary #a16207, secondary #fef3c7, border #ede6dc; quản lý tối dùng nền #14110e, chữ #f5efe6, primary #f59e0b. Storefront có scope riêng `.storefront`, primary sáng #d97706; dark scope dùng primary #f59e0b. Giá trị đầy đủ nằm trong globals.css; mọi chỉnh token phải được xem là thay đổi design system riêng và không làm rò theme giữa hai khu vực.

Tiêu chí tiếp cận: hướng tới WCAG 2.2 AA cho contrast chữ/nền, trạng thái focus rõ và thao tác bàn phím; tối thiểu 4.5:1 cho chữ thường, 3:1 cho chữ lớn và thành phần giao diện. Vùng nhấn tối thiểu 24×24 CSS px; ưu tiên 40×40 px cho hành động thường dùng.

## Điều kiện hoàn tất theo cụm

1. 32/32 route có frame/trạng thái hoặc lý do loại trừ.
2. 100% action hiện có được ánh xạ role, trạng thái, điều kiện và nguồn policy; không còn CHỜ ĐỐI CHIẾU trước khi chốt cụm.
3. Không có enum tự đặt hoặc trạng thái áp nhầm nghiệp vụ.
4. Không có lỗi nghiêm trọng làm mất nội dung hoặc thao tác tại viewport chốt.
5. Không đổi API, validation, trạng thái, quyền hay logic; storefront và quản lý không ảnh hưởng theme lẫn nhau.

Thứ tự triển khai: rà component/token hiện tại → kho và phiếu → tài sản/bảo trì/QR → cửa hàng/giao hàng/thanh toán/bảo hành → tổ chức/lịch sử → rà responsive và cách ly theme.
