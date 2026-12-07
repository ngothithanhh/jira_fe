# Màu sắc và icon cho hồ sơ/dự án

Người dùng đã chốt tăng độ nổi màu và thêm icon ở các vị trí như mockup, dùng bộ Lucide hiện có. Giữ bố cục đã duyệt, font, kiểu nút/input và icon điều hướng; không đưa hình icon raster từ mockup vào sản phẩm.

`SURFACE_TONES` trong `project-ui/theme.ts` là bảng màu chung cho Card, MetricCard và SectionIcon: xanh dương cho thông tin, xanh lá cho số liệu hoàn thành đã chốt, đỏ cho cảnh báo, trung tính cho dữ liệu chưa có. Card giữ body trắng; header, viền và ô icon tăng sắc độ. Metric có nền nhạt theo tone. Nền trang và tab đang chọn đồng bộ màu mới.

Card/MetricCard nhận icon dưới dạng ReactNode, không nhận ID hoặc gọi API. SectionIcon dùng SVG20px/nét2px trong ô32px, ẩn khỏi cây accessibility vì bên cạnh luôn có nhãn chữ. Icon không thành nút bấm mới. Caller không truyền icon vẫn dùng Card bình thường.

Áp dụng: hồ sơ UserRound/ShieldCheck; tổng quan ListChecks/Users/CalendarDays/Timer, TrendingUp/History/Info; tổng kết Target/Clock/ListChecks/CircleAlert và CircleCheck; cài đặt Info/AlertTriangle. Snapshot thiếu giá trị vẫn hiện “Chưa có dữ liệu” và tone trung tính, không suy thành đã hoàn thành hoặc thay bằng số0.

Chỉ sửa trình bày FE; không đổi form/mutation, validation, quyền, query hoặc transport. Không sửa BE/DB, không thêm dependency hoặc toast.

Kiểm tra: `npm run test:regression`, `npm run build`; suite browser `connected-profile-project-layout`, `connected-reports-ui`, `connected-display`, `connected-ui-access`, `connected-board-layout`. FE QA3136 dùng API QA hiện có; các suite chặn ghi nghiệp vụ tại browser. Kiểm bốn trang ở390/768/1440px, label/focus, snapshot null/zero, lỗi form và phạm vi quyền; xem screenshot để kiểm màu/icon. Không coi mutation mock là bằng chứng ghi DB.

Backup trước đợt màu/icon: tag `fe-before-color-icons-20261207` → `2af169f37c4d0e61c9a0d34f9a94e1fd9fe52e40`; ZIP ngoài repo `outputs/color-icons/backup/jira_fe-before-color-icons.zip`, SHA256 `988e90df1364dd33df6d02f38caa8233c4f3278734e821e31920c09ce3f0e596`. Các backup avatar/bố cục trước đó vẫn giữ.

Rollback riêng FE: image trước thay đổi `scrum-frontend:fe-2af169f37c4d-47851580311-1`. Giữ image/config runtime trước phát hành, chỉ thay FRONTEND_IMAGE và tạo lại frontend; không restart backend/PostgreSQL hoặc chạy migration.
