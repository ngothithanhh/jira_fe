# Bố cục hồ sơ và dự án

Người dùng đã duyệt mockup bốn trang, sau đó giới hạn thay đổi: **chỉ lấy bố cục và màu sắc**, giữ icon và phong cách giao diện hiện tại. Giữ font hệ thống, bộ Lucide, header/sidebar, kiểu nút/input và góc3px; không thêm font, thư viện hoặc ảnh trang trí từ mockup.

## Phạm vi

- Hồ sơ: nhận diện/avatar bên trái, thông tin cá nhân và mật khẩu bên phải; mobile một cột. Hộp gỡ avatar bỏ câu mô tả, giữ tiêu đề, nút và lỗi inline.
- Tổng quan: bốn thẻ số liệu, tiến độ sprint/việc của tôi, hoạt động/thông tin dự án. Link và dữ liệu theo đúng project/actor cũ.
- Tổng kết sprint: bộ chọn sprint, trạng thái/ngày, số liệu hiện tại và hai snapshot lịch sử tách rõ. Số0 không bị thay bằng dấu trống; null/thiếu baseline không lấy số hiện tại bù vào.
- Cài đặt: form tên/mô tả và khối mã/trưởng dự án riêng; vùng xóa ở cuối. Mã vẫn chỉ đọc; PATCH không thêm key/lead/quyền vào payload.
- Component chung: Card dùng màu nền/viền và spacing thống nhất cho các trang. Field thêm layout row tùy chọn; Modal thêm compactBody tùy chọn; ProjectFields thêm showKey tùy chọn. Default của các caller cũ giữ nguyên. MetricCard chỉ trình bày props, không gọi API.

Chỉ sửa FE. Giữ nguyên các hàm xử lý mutation, validation, quyền, query keys và transport; không sửa BE, migration hoặc dữ liệu nghiệp vụ. Không thêm thông báo kết quả thao tác.

## Kiểm tra

`npm run test:regression` và `npm run build`.

`npm run test:profile-project-layout:browser`: FE QA `127.0.0.1:3136`, BE QA hiện có, tài khoản pm trong `DISPLAY_CREDENTIALS`. Cần `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH`, `DISPLAY_OUTPUT` và `LAYOUT_AVATAR_FIXTURE` trỏ tới JPEG thử. Các request đọc đi QA; ghi nghiệp vụ trả409 tại browser, không lưu DB. Kiểm hồ sơ/hủy/lỗi, validation mật khẩu, gỡ ảnh, layout390/768/1440px, PATCH settings và snapshot null/zero. GET ảnh/snapshot trong một số ca là fixture để kiểm FE, không phải bằng chứng BE lưu/gỡ ảnh.

Đã kiểm thêm các suite `connected-reports-ui`, `connected-polish`, `connected-display`, `connected-ui-access`, `connected-board-layout`: kiểm component chung, keyboard, quyền và vùng cuộn. Mọi ghi nghiệp vụ được chặn ở browser.

Áp dụng có chọn lọc hướng dẫn dashboard/grid/contrast từ bản [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/c07c6f51911d87841fefb4589e0ebeeb39e3b6d7) đã lưu ở workspace; quyết định của người dùng về icon/phong cách được ưu tiên hơn mockup hoặc gợi ý skill.

## Backup và quay lại

Tag `fe-before-profile-project-redesign-20261207` → `d27996da19f3418a24fd37307d53f4228c77327d`.

ZIP nguồn: `outputs/profile-project-redesign/backup/jira_fe-before-profile-project-redesign-20261207.zip` (ngoài repo FE), SHA256 `7fcc7117e0662ef4a2216979f424a20f6d9d9bf61edd5ab4fd30eed86c0caa13`. Không chứa env hoặc secret.

Image FE trước thay đổi: `scrum-frontend:de0aecb29e22-47844334660-1`. Khi rollback chỉ đổi FRONTEND_IMAGE về image cũ và tạo lại service frontend trong stack scrum-prod; giữ nguyên backend/PostgreSQL và DB/mail env. Backup image/env/site/runtime metadata được lưu riêng trước deploy; không reset nhánh hoặc chạy migration khi đổi giao diện.
