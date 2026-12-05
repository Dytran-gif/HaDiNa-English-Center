# Review — 16 Học viên chọn lớp → thanh toán QR

Ngày: 2026-12-05. Đối tượng: thay đổi chưa commit của plan 16 (`/code-review medium`). Báo cáo triển khai: `2026-12-05-student-class-checkout-qr-implementation.md`.

Không có lỗi đúng/sai trong code mới của plan 16 (transaction, khóa, kiểm lại luật, tính lại học phí, Failed/Replaced). Các phát hiện dưới đây là hệ quả hoặc vấn đề có sẵn ở luồng liên quan, **chưa sửa**, chờ Hoàng quyết.

## Liên quan trực tiếp tới plan 16

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| 1 | Quan trọng | Thông báo `courses` của Học viên chỉ đếm `CourseRegistrations.Status = Assigned` (`NotificationService.cs` L23, `Controllers/Student/NotificationsController.cs` L29). Luồng tạo dòng Assigned đã gỡ → khi Admin ghi danh thủ công / từ phiếu tư vấn, học viên không còn được báo. (Ghi danh qua QR thì HV tự làm nên không cần báo.) | Tính `courses` từ `Enrollments` do người khác tạo (cần biết thời điểm ghi danh). Chạm vùng Nam → bàn trước, plan riêng. |
| 2 | Nhỏ | Bước hủy Pending cũ chỉ chạy khi `Database:AutoSetup` (Development). | Đúng quyết định A đã duyệt; đồ án không có môi trường production. Nếu deploy thật: thêm SQL `UPDATE` một lần hoặc migration. |

## Có sẵn từ luồng Yêu cầu tư vấn (ngoài plan 16)

| # | Vấn đề | Đề xuất |
|---|---|---|
| 3 | Phiếu tư vấn khớp HV đã nghỉ (`Dropped`) → Ghi danh 409 "đã nghỉ", tạo tài khoản mới cũng 409 (trùng SĐT) → kẹt. (`ConsultationsController.cs` ~L241) | Báo rõ trong `enroll-options` / cho kích hoạt lại HV. |
| 4 | Email trùng tài khoản đã xóa mềm / GV / Admin: `enroll-options` báo "chưa có tài khoản" nhưng tạo thì 409 "Email đã được sử dụng". (`AdminStudentAccounts.cs` L30) | Kiểm tra email giống `CreateAsync` và báo trước. |
| 5 | Trang public `CourseDetail.tsx` ~L199 vẫn cho bấm "Đăng ký" lớp đã đủ; API public không chặn → phiếu không bao giờ ghi danh được. | Ẩn/khóa nút khi hết chỗ; API public từ chối lớp đầy. |
| 6 | Đổi slug khóa → phiếu tư vấn cũ báo "khóa đã ngừng" dù lớp còn mở (`ResolveCourseAsync` theo slug). | Có `ClassId` thì lấy khóa từ lớp. |
| 7 | Ghi danh từ phiếu tư vấn vào lớp đang học tính đủ học phí, còn QR tự đăng ký tính theo buổi còn lại → lệch giá. | Dùng `SelfCheckoutOptions` hoặc cho Admin chọn tính theo buổi còn lại. |

## Kết luận

PASS cho plan 16 (gate xanh, E2E 49/49 API + 7/7 UI trên DB thử). Mục 1 nên làm sớm (plan riêng, phối hợp Nam); mục 3–7 gom thành một plan sửa luồng tư vấn.
