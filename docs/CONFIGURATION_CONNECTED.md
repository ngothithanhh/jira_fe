# Danh mục chung và cấu hình dự án

Loại công việc dùng chung cho toàn hệ thống, mặc định luôn là Task. Cài đặt dự án chỉ còn Thông tin và Quy tắc trạng thái; không còn màn gán/gỡ/chọn mặc định. GET projects/{projectId}/issue-types vẫn kiểm quyền xem project và trả toàn bộ danh mục, default=true chỉ cho Task. Các API ghi cấu hình loại theo project đã ngừng; BFF không mở các route ghi này.

Form tạo issue và tạo nhanh backlog dùng cờ mặc định từ BE, giữ lựa chọn khác của người dùng khi refetch. BE vẫn nhận issueTypeId cụ thể, không đổi loại issue cũ. System Admin quản lý danh mục tại /app/admin/issue-types; Task khóa sửa/xóa, loại khác chỉ xóa được khi chưa có issue. Không dùng toast kết quả; lỗi nằm tại form.

Workflow giữ cấu hình riêng từng project và quyền MANAGE_WORKFLOW, xem [workflow](../../jira/docs/PROJECT_WORKFLOWS.md).
