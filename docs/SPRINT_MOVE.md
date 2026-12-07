# Chuyển sprint có xác nhận

Trong /app, kéo giữa nhóm hoặc chọn menu chuyển việc mở hộp ngắn: mã task, nơi đi, nơi đến, Hủy/Xác nhận. Hủy không gửi request; xác nhận gọi một POST atomic với sourceSprintId/targetSprintId, null=backlog. Sắp xếp cùng nhóm giữ luồng rank cũ.

BE mới phải có `POST projects/{projectId}/issues/{issueId}/sprint-move`; không ghép remove/add từ FE. Source thay đổi/CLOSED/thiếu quyền hiện lỗi trong hộp. Lỗi chưa rõ kết quả giữ latch actor:project qua điều hướng nội bộ; cần full reload trước chuyển tiếp, không tự retry.

Phản hồi thành công hiện trong vùng nội dung4giây. Lỗi nằm tại form/hộp thoại. /app không mount popup Sonner góc màn hình; chuông thông báo giữ nguyên. Notice đăng ký/đổi mật khẩu/đăng xuất chưa xác nhận hiện trong form đăng nhập.

Kiểm tra thủ công: Backlog → menu task → chọn sprint → Hủy; mở lại → Xác nhận; kéo từ sprint hiện tại sang sprint kế tiếp → kiểm task/nguồn/đích → Xác nhận; F5 để đối chiếu. Thử lưu hồ sơ và đăng xuất để xem phản hồi trong trang. Không dùng /ui-review để kiểm BE thật.

Regression: test connected + planning/ui-demo, build production. `tests/connected-sprint-move.browser.cjs` dùng MOVE_CREDENTIALS, MOVE_FIXTURE, MOVE_OUTPUT, PLAYWRIGHT_MODULE, CHROMIUM_PATH; script có mutation nên khóa target vào QA3136. Không gửi email hoặc chạy test write vào dữ liệu demo VPS.

Ngày 07/12/2026: 165 connected + 7 planning + 18 ui-demo PASS; production build PASS; browser Chromium QA đạt 9 nhóm gồm Hủy, xác nhận kép, kéo thả, chuyển trực tiếp, nguồn cũ409, mất phản hồi sau commit/điều hướng/reload, mobile/lưu hồ sơ, logout lỗi và đổi mật khẩu. Không khẳng định đã kiểm mọi trình duyệt hoặc mạng. Review độc lập không còn finding chặn trong phạm vi đã chốt.
