# Form tạo chung và Backlog

Các điểm tạo tại Công việc và các hàng cuối nhóm Backlog/Sprint dùng chung CreateIssue. Người phụ trách có picker tìm kiếm thành viên project, không bắt buộc, mặc định Chưa phân công. Không có EDIT_ISSUE thì picker khóa nhưng vẫn tạo chưa phân công bằng CREATE_ISSUE. Tạo dưới sprint cần MANAGE_SPRINT; form gửi sprintId cùng POST tạo, không ghép tạo rồi chuyển.

Backlog giữ Tạo sprint ở đầu trang cùng Tải lại. Cuối mỗi nhóm có hàng ngang + Tạo công việc, kể cả nhóm trống; nhãn truy cập ghi rõ tên nhóm. Hàng sprint khóa khi thiếu quyền sprint. Hủy không gửi mutation.

Badge dùng StatusLozenge không có dấu chấm. Backlog, Công việc và nhãn mapping dùng cùng STATUS_STYLES theo category API. Tên cột độc lập tên trạng thái: đổi columnName không đổi issue_statuses/màu. Cột có nhiều status giữ màu từng status. Đích chuyển board cũng dùng màu status được ánh xạ.

Giữ thêm/đổi tên/xóa/thứ tự/WIP/mapping cột. Cột mới chưa mapping không có đích để kéo sang; cần mapping, cạnh workflow hợp lệ và WIP còn chỗ. Đổi cấu hình invalidation board/board-catalog/lookups cùng actor/project, không đổi tên status toàn hệ thống.

Cấu hình board giữ hộp thoại và bản nháp khi tải lại sau lưu. Đang tải board/quyền/danh mục chỉ khóa thao tác ghi, không hiện cảnh báo lỗi. Chỉ lỗi đọc thật hoặc không còn MANAGE_BOARD mới cảnh báo và chặn ghi; nút Thử lại chỉ đọc lại board/quyền, không gửi lại PATCH. Kiểm tra `npm run test:board-refresh:browser` với cùng biến môi trường fixture bên dưới; test lưu tên cột QA, mô phỏng GET chậm/503 và thu hồi quyền để kiểm cảnh báo, chống bấm đôi và giữ bản nháp.

POST tạo khóa bấm đôi. Lỗi400/403/409 giữ draft để sửa; kết quả chưa rõ hoặc đã commit nhưng completion lỗi khóa tạo, chỉ cho tải lại xác nhận, không tự gửi lại. Không bật lại thông báo kết quả nổi.

Hợp đồng BE: docs/ISSUE_CREATION.md trong repo jira. Browser chỉ ghi project QA mới; trên production kiểm đọc/mở/Hủy, không sửa bộ demo.

Bookmark cũ `/projects/{id}/backlog` chuyển sang `/app/projects/{id}/backlog`, dùng chung gate, phiên và form mới.

Kiểm tra bằng `npm run test:create-assignee:browser` sau khi chuẩn bị fixture bằng script BE và chạy collection QA. Cấu hình local: `CREATE_QA_FIXTURE` trỏ fixture.json ngoài Git, `DISPLAY_CREDENTIALS` trỏ accounts.local.json, `DISPLAY_OUTPUT` là thư mục ảnh/kết quả; `PLAYWRIGHT_MODULE` và `CHROMIUM_PATH` nếu trình duyệt dùng bản cài riêng. Test chỉ chấp nhận origin3136/API8086, ghi project QA mới, kiểm cả POST commit nhưng refetch lỗi, JSON phản hồi hỏng và mất quyền phân công khi đang nhập. Không kiểm gửi mail thật hoặc cam kết mọi tình huống tranh chấp đồng thời.
