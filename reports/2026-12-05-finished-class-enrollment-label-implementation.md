# Nhãn ghi danh của lớp đã kết thúc ("Đã ghi danh") — báo cáo implement

- Ngày: 05/12/2026 · Người làm: Hoàng (vùng Admin) · Nhánh: `hoang-branch-admin`

## Vấn đề
Lớp `Finished` vẫn hiện badge "Đang ghi danh" cho học viên vì `Enrollment.Status` trong DB giữ `Active` sau khi lớp kết thúc, mà `Badge.tsx` / `adminFormat.ts` luôn map `Active → "Đang ghi danh"`. Nút "Rút khỏi lớp" cũng vẫn hiện.

## Thay đổi
| File | Nội dung |
|---|---|
| `app/frontend/src/pages/admin/Components/Api/adminFormat.ts` | Thêm `enrollmentBadge(status, classStatus)` trả props cho `<Badge>`: `Active` + lớp `Finished` → nhãn "Đã ghi danh", tone `info`; còn lại giữ `{ status }` như cũ. Không đổi mapping chung. |
| `app/frontend/src/pages/admin/Classes/ClassProfile.tsx` | Bảng "Học viên của lớp": dùng `enrollmentBadge(student.status, data.status)`; lớp kết thúc thì ô Thao tác hiện "—" thay cho nút "Rút khỏi lớp". |
| `app/frontend/src/pages/admin/Components/Api/AccountProfile.tsx` | Tab "Ghi danh & lớp học": dùng `enrollmentBadge(item.status, item.classStatus)`; `classStatus === "Finished"` thì hiện "—", ẩn nút rút. |
| `app/backend/.../Controllers/Admin/ClassesController.cs` | `RemoveStudent`: sau khi tìm thấy ghi danh, nếu `ClassCalendar.Status(...) == Finished` → `409 { message: "Lớp đã kết thúc, không thể rút học viên" }`. |
| `app/backend/.../Controllers/Admin/StudentsController.cs` | Thêm sau /review: `Withdraw` (`DELETE api/admin/students/{id}/enrollments/{enrollmentId}`, route mà tab Ghi danh của AccountProfile gọi) chặn lớp Finished bằng cùng điều kiện và cùng 409. |
| `app/backend/.../EnglishCenter.Api.http` | Ghi chú 409 ở request "Rút học viên khỏi lớp". |
| `docs/api/ADMIN_API.md` | Ghi lỗi 404/409 của `DELETE /api/admin/classes/{id}/students/{enrollmentId}` và 409 của `DELETE /api/admin/students/{id}/enrollments/{enrollmentId}`. |

Không đổi: `Badge.tsx`, mapping trong `adminFormat.ts`, `EnrollmentService.cs`, entity, migration, dữ liệu DB.

## Kiểm tra
- `npm run lint`: 0 lỗi (2 warning Fast Refresh cũ ở AuthContext / LanguageContext).
- `npm run typecheck`, `npm run build`: xanh.
- `dotnet build`: biên dịch 0 lỗi (build ra thư mục riêng; build vào `bin/` báo MSB3027 chỉ vì API đang chạy giữ file).
- API (bản build mới, cổng 5221):
  - `DELETE /api/admin/classes/26/students/57` (lớp 26 Finished) → `409 "Lớp đã kết thúc, không thể rút học viên"`; ghi danh 57 vẫn `Active` trong DB.
  - `DELETE /api/admin/classes/26/students/58` (ghi danh của lớp khác) → `404` như cũ.
- Giao diện (Chrome headless):
  - `/admin/classes/26` (Finished): badge "Đã ghi danh" tone info, cột Thao tác "—".
  - `/admin/classes/28` (Ongoing): badge "Đang ghi danh" tone success, có nút "Rút khỏi lớp".
  - `/admin/students/34?tab=classes`: lớp đang học giữ "Đang ghi danh" + nút rút; lớp đã kết thúc "Đã ghi danh" + "—".

## Kiểm thử thủ công
1. Admin › Lớp học › tab Lịch sử → mở một lớp đã kết thúc: bảng học viên hiện "Đã ghi danh" (màu xanh dương nhạt), không có nút "Rút khỏi lớp".
2. Mở một lớp Đang học / Sắp mở: vẫn "Đang ghi danh" (xanh lá) và có nút "Rút khỏi lớp".
3. Admin › Học viên › mở HV có cả lớp đã kết thúc và lớp đang học › tab "Ghi danh & lớp học": như hai bước trên theo từng dòng.
4. `EnglishCenter.Api.http`: sửa request "Rút học viên khỏi lớp" thành id lớp Finished + id ghi danh thuộc lớp đó → `409`.

## /review
Đã chạy `/code-review`. Kết quả gồm cả phần lịch sử lớp chưa commit trước đó:
- (important, đã sửa) Route rút qua `StudentsController` chưa chặn lớp Finished → thêm 409 như trên.
- (important, chưa sửa, của việc lịch sử lớp) Lịch/dashboard giáo viên (`TeacherClassesController.EventsAsync`, `TeacherStudentsController.Detail`) chưa lọc lớp đã xóa (`DeletedAt`).
- (nit) Link cũ `?status=Finished` trên tab Đang hoạt động hiện nút "Xóa bộ lọc" thừa; FE gửi `status=active/finished` chữ thường.
- (pre-existing) Tổng còn nợ ở dashboard học viên bỏ ghi danh `Dropped`, trang Học phí thì không.
- (nit) Sửa file ngoài vùng Admin ở việc trước (Student/Teacher portal) → báo Nam/Duy.

## Lưu ý còn lại
- 409 của `StudentsController.Withdraw` mới kiểm tra biên dịch; chưa gọi thật để tránh rút nhầm học viên trong DB nếu điều kiện sai. Kiểm tra tay: gọi route này với ghi danh thuộc lớp Finished → mong đợi 409.
- API trên cổng 5220 đang chạy bản cũ: khởi động lại `chay-du-an.bat` để có 409 mới.
