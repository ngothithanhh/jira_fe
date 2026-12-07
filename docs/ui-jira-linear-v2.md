# Giao diện hồ sơ và dự án V2

Bản thiết kế đã được duyệt trước khi triển khai. Chỉ sửa frontend; không đổi API, schema, dữ liệu hoặc cơ chế xác thực/phân quyền.

- Hồ sơ: khối nhận diện ngang, thông tin cá nhân và mật khẩu trong một trang liền mạch.
- Tổng quan: thẻ số liệu trung tính; hai cột độc lập cho tiến độ/công việc và thông tin/hoạt động.
- Tổng kết sprint: bộ chọn cùng trạng thái/ngày; số liệu hiện tại tách khỏi bảng cam kết và kết quả đã chốt. Thiếu snapshot vẫn hiển thị “Chưa có dữ liệu”, số 0 vẫn là 0.
- Cài đặt: form chính, thông tin chỉ đọc bên cạnh và vùng xóa gọn phía dưới. Mã dự án/trưởng dự án giữ nguyên giới hạn chỉnh sửa.
- Các khối chung dùng nền trắng, viền nhẹ, icon Lucide nhỏ không có ô nền màu. Giữ font, header, sidebar và các control hiện có.
- Trạng thái: `TO_DO` xám, `IN_PROGRESS` xanh dương, `DONE` xanh lá. Lấy nhóm theo `statusId`/`statusCategory` thật, không suy từ tên trạng thái.
- Tiến độ tổng quan dùng hoàn thành xanh lá/còn lại xám vì summary API chưa cung cấp số việc theo cả ba nhóm. Backlog có đủ từng issue nên giữ ba nhóm màu. Có chữ/số đi kèm, không chỉ dựa vào màu.
- Lỗi nằm tại form/hộp thoại; không thêm thông báo kết quả thao tác.

## Kiểm chứng

Chạy `npm run test:regression`, `npm run build` và các browser suite `connected-profile-project-layout`, `connected-reports-ui`, `connected-display`, `connected-ui-access`, `connected-board-layout` với cấu hình QA hiện có. Browser test chặn các request ghi nghiệp vụ; số liệu chủ yếu đọc từ QA, một số GET được thay bằng fixture để kiểm null/0 và màu theo nhóm có tên tùy biến.

## Backup

Tag `fe-before-jira-linear-v2-20261207` giữ source trước lần thay đổi này. Các tag backup trước đó tiếp tục được giữ. Khi triển khai, giữ thêm image/config của frontend đang chạy để khôi phục độc lập, không chạy migration hay thay backend/PostgreSQL.

## Tham khảo thiết kế

- [Jira Summary](https://community.atlassian.com/learning/lesson/use-jira-project-summary): nhóm thống kê, tiến độ và hoạt động.
- [Jira Sprint Report](https://support.atlassian.com/jira-software-cloud/docs/view-and-understand-the-sprint-report/): phân biệt cam kết đầu sprint và kết quả khi đóng.
- [Linear Profile](https://linear.app/docs/profile): nhóm danh tính và thông tin tài khoản.
- [Linear Design](https://linear.app/now/behind-the-latest-design-refresh): giảm màu nền/icon và đường viền cạnh tranh với nội dung.
- [Jira workflow status](https://support.atlassian.com/jira-cloud-administration/docs/what-is-a-workflow-status/): ba nhóm trạng thái xám, xanh dương và xanh lá.
