const roleNames:Record<string,string>={SYSTEM_ADMIN:'Quản trị viên hệ thống',PROJECT_MANAGER:'Quản lý dự án',SCRUM_MASTER:'Điều phối Scrum',PRODUCT_OWNER:'Chủ sản phẩm',DEVELOPER:'Lập trình viên',TESTER:'Kiểm thử viên',VIEWER:'Người xem'};
const priorities:Record<string,string>={HIGHEST:'Cao nhất',HIGH:'Cao',MEDIUM:'Trung bình',LOW:'Thấp',LOWEST:'Thấp nhất'};
const actions:Record<string,string>={CREATE_ISSUE:'tạo công việc',UPDATE_ISSUE:'cập nhật công việc',DELETE_ISSUE:'xóa công việc',CHANGE_STATUS:'chuyển trạng thái',ASSIGN_ISSUE:'đổi người phụ trách',MOVE_BOARD_ISSUE:'di chuyển công việc trên bảng',MOVE_SPRINT_ISSUE:'chuyển công việc giữa sprint',CREATE_PROJECT:'tạo dự án',UPDATE_PROJECT:'cập nhật dự án',CREATE_SPRINT:'tạo sprint',START_SPRINT:'bắt đầu sprint',COMPLETE_SPRINT:'hoàn tất sprint',ADD_COMMENT:'thêm bình luận',CREATE_COMMENT:'thêm bình luận',UPLOAD_ATTACHMENT:'tải lên tệp đính kèm'};
/** Chỉ dịch mã hệ thống đã biết; tên role do quản trị viên đặt không bị sửa hoặc gửi ngược thành nhãn tiếng Việt. */
export const roleLabel=(code:string)=>roleNames[code]??code;
/** Nhãn ưu tiên dành cho hiển thị; giá trị form và payload luôn là enum gốc. */
export const priorityLabel=(code:string|null|undefined)=>code?priorities[code]??code:'Chưa xác định';
/** Không đoán nghiệp vụ của mã mới; màn chi tiết vẫn có thể trình bày mã gốc để tra cứu. */
export const actionLabel=(code:string)=>actions[code]??'thực hiện thao tác khác';
