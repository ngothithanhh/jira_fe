# Picker đối tượng trong giao diện connected

Các màn `/app` dùng bộ chọn có tìm kiếm cho công việc cha, người phụ trách, project báo cáo, board và sprint. Nhập để tìm; chọn dòng hoặc dùng mũi tên + Enter; Esc đóng. Mỗi trang20 kết quả, có nút tải thêm; người trùng tên hiện username/email. Nhãn và dấu chọn giữ nguyên khi tìm tiếp hoặc ID không nằm trong trang đầu.

`src/components/project-ui/entity-picker.tsx` chỉ trình bày, không gọi API. `src/features/connected/lookups/picker.tsx` xử lý debounce300ms, query có actor/project, đọc API qua BFF và giữ selected riêng. Ưu tiên, nhóm trạng thái và số dòng/trang vẫn dùng select. Toast và xác nhận chuyển sprint nằm ngoài đợt này.

BE bổ sung GET `lookups/projects` và `projects/{projectId}/lookups/{members|boards|sprints}`; công việc cha dùng issue-search đã có. Cần phát hành BE trước FE hoặc cùng cửa sổ bảo trì; FE mới không dùng được với BE cũ thiếu lookup. Không cần migration. API save hiện có tiếp tục là nơi kiểm phân quyền và membership.

Kiểm nhanh: tạo issue → tìm công việc cha theo mã/tên → chọn; mở chi tiết → tìm người phụ trách bằng username → lưu; thử các bộ lọc trên Issue/Backlog/Board; tìm board/sprint trong lịch sử; chọn project/sprint trong Báo cáo và F5. Không nhận nhầm người trùng tên; không mất lựa chọn khi tìm không khớp; lỗi mạng phải hiện Thử lại.

Regression: `npm run test:connected`, `npm run test:planning`, `npm run test:ui-demo`, `npm run build`. Browser mới: `node tests/connected-pickers.browser.cjs` với `PICKER_CREDENTIALS`, `PICKER_FIXTURE`, `PICKER_OUTPUT`, `PLAYWRIGHT_MODULE`, `CHROMIUM_PATH`. Script có mutation chỉ chạy QA localhost3135. Credential không đưa lên Git.

Acceptance07/12/2026: build production đạt,184testFE/BFF đạt,9nhóm browser QA đạt và không có pageerror. Đã kiểm lookup ngoài trang đầu, lưu đúng ID, người trùng tên, pinnedselection, F5, mobile, lỗi/retry, đổi phiên và renameboard làm mới nhãn. BE có267unitPASS và15request/26assertion QA PASS; không coi đây là kiểm thử tải/chạy đồng thời.
