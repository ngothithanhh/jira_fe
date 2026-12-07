# Giao diện FE — 07/12/2026

Phạm vi: giao diện `/app`, component chung, test và build image FE. Không thêm/sửa endpoint BE, migration hoặc dữ liệu nghiệp vụ. Giữ lỗi ngay trong form và hộp xác nhận chuyển sprint; không thêm thông báo kết quả thao tác.

## Các phần đã thay đổi

1. Header/breadcrumb, nền, chữ, badge và tab dùng quy ước chung.
2. Bộ chọn ngắn dùng Radix Select; danh sách dài tìm kiếm/phân trang bằng picker đã có. Nhãn tiếng Việt không thay ID hoặc enum gửi API.
3. Board giãn cột, một nút tải lại, header cột dính và một vùng cuộn trên mỗi vùng kéo thả; hiển thị loại, avatar và WIP.
4. Nhật ký nhóm theo ngày, câu mô tả và bộ lọc theo tên. Mã issue lấy từ detail API, không suy ra từ ID; mất quyền hoặc refetch 403/404 thì bỏ liên kết/cache hiển thị tương ứng.
5. Tổng quan có việc của tôi, tiến độ sprint và hoạt động gần đây theo quyền. Biểu đồ bao trùm lịch sprint, có lưới, đường lý tưởng, vạch hôm nay và quan sát cuối ngày.
6. Danh sách issue có bộ lọc thu gọn/reset, sort của BE, sprint đang mở, điểm căn phải và lựa chọn nhiều dòng. Chỉ hỗ trợ đổi ưu tiên hoặc người phụ trách bằng API hiện có.
7. Backlog có số hiện/tổng, mở toàn bộ việc con và đơn vị điểm. Thành viên dùng badge vai trò, mở bản nháp bằng Sửa và chỉ lưu sau xác nhận. Hành động gỡ/xóa dùng màu cảnh báo và lý do khi bị khóa.
8. Bổ sung hồi quy, giữ focus sau sort, một tiêu đề chính trên màn quản trị và chặn tạo image FE nếu test logic/hợp đồng thất bại.

## Kiểm tra lại

Chạy trong repository FE:

```powershell
npm run test:regression
npm run build
```

`test:regression` gom các file `tests/*.test.mjs`, mock transport và tách `APP_ORIGIN` của server QA khỏi child process để test CSRF dùng đúng origin của từng kịch bản. Lỗi bất kỳ trả mã thoát khác 0. Lệnh không gọi DB/HTTP nghiệp vụ thật.

Browser: FE QA cần chạy tại `http://127.0.0.1:3136`, nối BE QA có dữ liệu SHOP và tài khoản `pm/admin/dev/outsider`. Tệp local có dạng `{ "accounts": [{ "alias": "pm", "email": "…", "password": "…" }] }`. Không commit tệp này.

```powershell
$env:DISPLAY_CREDENTIALS='C:/duong-dan-private/accounts.local.json'
$env:DISPLAY_OUTPUT='C:/duong-dan-ket-qua/ui-refresh'
$env:PLAYWRIGHT_MODULE='C:/duong-dan-node-modules/playwright'
$env:CHROMIUM_PATH='C:/duong-dan/chrome-headless-shell.exe'
npm run test:ui-refresh:browser
```

Runner chạy tuần tự 8 suite và ghi `summary.json`, ảnh và kết quả từng suite. Chỉ login/refresh và GET được chuyển tiếp. Mọi ghi nghiệp vụ được mock ở browser. Một số GET fixture dùng riêng để kiểm ID khác số issue, mất quyền, 403/404 hoặc dòng bị đẩy ra khỏi trang. Đây là bằng chứng FE xử lý payload/trạng thái, không phải bằng chứng lưu DB hay khóa đồng thời trên BE.

Luồng kiểm tra thủ công: Tổng quan → Việc của tôi; Công việc → Bộ lọc/reset/sort → chọn dòng → cập nhật ưu tiên/người phụ trách; Backlog → Mở rộng tất cả → chuyển sprint và Hủy/Xác nhận; Board → cuộn cột/kéo bằng bàn phím; Thành viên → Sửa → Hủy/Lưu; Báo cáo → Công việc còn lại → Theo ngày/Tab tới điểm; Nhật ký → lọc/ngày/mã công việc. Đối chiếu tài khoản thành viên, người ngoài dự án và quản trị viên.

## Giới hạn dữ liệu và xử lý lỗi

- Bulk chạy tuần tự, dừng lỗi đầu; những dòng đã lưu được giữ lại. Không tự retry. PUT chưa rõ kết quả khóa batch theo actor/project trong tab qua điều hướng; tải lại trang để đọc lại trạng thái.
- API sửa/phân công hiện không nhận `expectedVersion`. FE so snapshot trước từng PUT và kiểm actor/quyền, nhưng không tạo bảo đảm CAS cho khoảng giữa GET và PUT. BE và DB giữ nguyên.
- Cột sprint chỉ hiển thị membership của sprint mở; dấu `—` không khẳng định một issue đã hoàn thành nằm trong backlog. Hiện cần đọc issues của các sprint mở vì search chưa trả membership này.
- Đường lý tưởng là tham chiếu từ cam kết lúc bắt đầu, chỉ có khi đủ baseline/ngày hợp lệ. Actual dừng ở quan sát cuối, không thêm dữ liệu tương lai. Mỗi điểm theo ngày là quan sát cuối ngày có dữ liệu.
- Nhật ký không suy đoán tên trạng thái đích lịch sử từ trạng thái hiện tại; phần mô tả gốc vẫn nằm trong chi tiết.

## Backup và quay lại

Tag remote trước khi sửa: `fe-before-ui-refresh-20261207`, trỏ tới `cac77748939a1d187f22886fd6235f09ccf3c600`. Có thể checkout tag ở một thư mục riêng để xem hoặc tạo image rollback, không reset nhánh đang làm.

Bản ZIP nguồn nằm ngoài repo tại `outputs/fe-ui-refresh/backup/jira_fe-before-ui-refresh-20261207.zip`, SHA256 `2bab20ef57cf8657fd042dd6063026b0c284bedd9d4bb4dcb6096a0daaecb614`. ZIP chứa source được Git theo dõi, không chứa env/secret hoặc node_modules.

VPS lưu image FE cũ và cấu hình trước từng lần tại `/opt/scrum/releases/ui-refresh-partN-<commit>/`. Khi rollback chỉ đổi image FE và tạo lại frontend; không tạo lại backend/PostgreSQL, không chạy migration. Env chứa secret được giữ trên máy/VPS, không đưa vào Git hay tài liệu này.

## Hướng dẫn thiết kế đã tham khảo

Áp dụng token, độ tương phản, khoảng cách, nhãn và tương tác bàn phím phù hợp từ [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), bản nguồn `c07c6f51911d87841fefb4589e0ebeeb39e3b6d7`. Chỉ đọc bản skill trong workspace, không chạy binary/hook ngoài. Phản hồi tích cực đã đối chiếu tại [issue 56](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/issues/56), [PR 141](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/pull/141), [PR 152](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/pull/152). Giữ sắc xanh quen thuộc của sản phẩm; dùng skill có chọn lọc theo giao diện quản lý dự án hiện có.
