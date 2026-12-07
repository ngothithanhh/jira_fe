# Chuyển sprint có xác nhận

Trong /app, kéo giữa nhóm hoặc chọn menu chuyển việc mở hộp ngắn: mã task, nơi đi, nơi đến, Hủy/Xác nhận. Hủy không gửi request; xác nhận gọi một POST atomic với sourceSprintId/targetSprintId, null=backlog. Sắp xếp cùng nhóm giữ luồng rank cũ.

BE mới phải có `POST projects/{projectId}/issues/{issueId}/sprint-move`; không ghép remove/add từ FE. Source thay đổi/CLOSED/thiếu quyền hiện lỗi trong hộp. Lỗi chưa rõ kết quả giữ latch actor:project qua điều hướng nội bộ; cần full reload trước chuyển tiếp, không tự retry.

Theo yêu cầu đã chốt lại: không hiện thông báo kết quả thao tác, kể cả banner trong nội dung hoặc notice sau chuyển trang. Thành công chỉ cập nhật dữ liệu/đóng form hoặc điều hướng. Lỗi vẫn nằm tại form/hộp thoại. /app không mount Sonner; hộp xác nhận chuyển sprint và chuông Notification giữ nguyên. Luồng thu hồi phiên và khóa khi chưa rõ kết quả không thay đổi.

Kiểm tra thủ công: Backlog → menu task → chọn sprint → Hủy; mở lại → Xác nhận; kéo từ sprint hiện tại sang sprint kế tiếp → kiểm task/nguồn/đích → Xác nhận; F5 để đối chiếu. Thử lưu hồ sơ: tên mới hiện đúng và không có thông báo kết quả. Nhập dữ liệu sai hoặc gây lỗi API: lỗi phải hiện ngay trong form. Đổi mật khẩu/đăng xuất chuyển sang đăng nhập mà không có notice kết quả. Không dùng /ui-review để kiểm BE thật.

Regression: test connected + planning/ui-demo, build production. `tests/connected-sprint-move.browser.cjs` dùng MOVE_CREDENTIALS, MOVE_FIXTURE, MOVE_OUTPUT, PLAYWRIGHT_MODULE, CHROMIUM_PATH; script có mutation nên khóa target vào QA3136. Không gửi email hoặc chạy test write vào dữ liệu demo VPS.

Lượt phát hành trước ngày 07/12/2026 đã kiểm transaction/permission ở BE và Chromium QA. Bản sửa giao diện này dùng lại BE đó; các test kiểm banner/notice cũ đã được gỡ hoặc cập nhật theo yêu cầu không có thông báo kết quả. Không khẳng định đã kiểm mọi trình duyệt hoặc mạng.

Bản sửa bỏ thông báo ngày 07/12/2026: 163 connected + 7 planning + 18 ui-demo PASS; production build PASS. Chromium trên DB QA riêng đạt 10 nhóm, gồm xác nhận sprint, Hủy, chống bấm đôi, stale409, mất phản hồi sau commit, mobile, lưu hồ sơ không thông báo, lỗi hồ sơ tại form, logout và đổi mật khẩu không notice. Dữ liệu/mật khẩu QA được phục hồi trong luồng kiểm. Bản này chỉ phát hành FE; backend và schema giữ phiên bản đã kiểm trước đó.
