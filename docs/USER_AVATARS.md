# Avatar kết nối backend

Tài khoản → Đổi ảnh → chọn JPG/PNG ≤2 MiB → xem trước → Lưu ảnh. Hủy ảnh chỉ bỏ nháp, Gỡ ảnh có xác nhận. Ảnh mặc định hoặc ảnh lỗi vẫn hiện chữ theo tên. Không có toast kết quả thao tác.

FE cắt giữa thành JPEG 256×256, gửi một PUT với version ảnh đang xem. API dùng actor từ JWT; version khác trả409, giữ nháp để người dùng hủy/chọn lại. Không tự retry PUT/DELETE. Kết quả chưa rõ khóa tiếp đến reload, cả khi chuyển trang giữa lúc request đang chạy. Gỡ thành công đọc lại GET để lấy counter thật, không đoán phiên bản.

Ảnh được tải gần viewport, cache theo actor/project/user. Header, hồ sơ, thành viên, người phụ trách ở issue/backlog/board, comment, audit và danh sách user dùng ID thật; lỗi/mất quyền dùng avatar chữ. Base64 không nhúng vào mọi DTO hoặc lưu localStorage.

Chạy `npm run test:regression` và `npm run build`. Bộ browser riêng `npm run test:avatars:browser` yêu cầu QA FE3136/BE8086 cùng DB riêng, owner QA chưa có ảnh. Biến môi trường: `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH`, `DISPLAY_CREDENTIALS` (JSON private có accounts/alias pm/email/password), `AVATAR_OUTPUT` (thư mục evidence), `AVATAR_FIXTURE` (JPEG thử). Không dùng tài khoản hoặc origin production. Các ca lưu/gỡ dùng QA thật; ca503 cuối được chặn ở browser và không ghi DB.

BE có hợp đồng `postman/specs/avatars.openapi.json`, migration016 và hướng dẫn `docs/USER_AVATARS.md` trong repo jira. Không thay quy tắc phân cấp hoặc tính năng sub-task.
