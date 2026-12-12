# API chức năng Admin

> 2026-11-27: Classes no longer store Code or MeetingUrl. Class responses use id/name; references use classId/className. Student/course codes remain separate. Public open_classes use id/name, not code. See CLASS-FIELDS.md.

Tất cả cần token của tài khoản **admin** (`[Authorize(Roles = "admin")]`). Quy ước chung xem [README.md](./README.md).
Doc này được **tổng hợp từ code hiện tại** (`Controllers/Admin/`). Ví dụ request đầy đủ: `EnglishCenter.Api.http`.

## 1. Khóa học: `api/admin/courses`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/courses?search=&page=1&pageSize=16` | Danh sách (phân trang) |
| GET | `/api/admin/courses/{id}` | Chi tiết |
| POST | `/api/admin/courses` | Tạo. 409 "Tên khóa học đã tồn tại" |
| PUT | `/api/admin/courses/{id}` | Sửa. 409 trùng tên |
| DELETE | `/api/admin/courses/{id}` | Không tồn tại / đã lưu trữ: `404`. Còn lớp **đang hiện** (`DeletedAt` null): `409` "Khóa học đang được {n} lớp sử dụng, không thể xóa" (n chỉ đếm lớp chưa lưu trữ). Không lớp nào, không yêu cầu đăng ký, không bài tập: **xóa hẳn** `204` (lỗi FK đồng thời → `409`). Ngược lại (chỉ còn lớp đã lưu trữ / lịch sử đăng ký): **lưu trữ** — `Courses.DeletedAt`, `IsPublished = false`, yêu cầu đăng ký `Pending` → `Cancelled`; trả `200 { archived: true, message: "Đã xóa khóa học {name}" }` (migration `ArchiveCourses` 05/12/2026). Khóa đã lưu trữ: ẩn khỏi `GET /api/admin/courses` (cả dropdown chọn khóa), chi tiết `404`, sửa `404`, tạo/sửa lớp với khóa này `400`, ẩn khỏi `api/public/courses` (slug → `404`) và đăng ký khóa của học viên; tên/mã/slug được **nhả** (index unique lọc `[DeletedAt] IS NULL`) nên tạo lại khóa cùng tên được. Lịch sử (ghi danh, phiếu thu, lớp đã lưu trữ, Học phí học viên) vẫn hiện tên khóa |

```json
{ "name": "IELTS 6.5", "description": "...", "bandFrom": 5.0, "bandTo": 6.5,
  "totalSessions": 30, "sessionsPerWeek": 3, "tuition": 4000000, "discountPercent": 10 }
```
Luật: band 0–9 bước 0.5, `bandFrom ≤ bandTo`, `sessionsPerWeek` 1–7 và ≤ `totalSessions`, giảm giá 0–100% (DB có ràng buộc `CK_Courses_Discount` 0–100 từ migration `CourseDiscountUpTo100`).

## 2. Lớp học: `api/admin/classes`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/classes?courseId=&teacherId=&status=Upcoming\|Ongoing\|Active\|Finished&date=yyyy-MM-dd&page=1&pageSize=10` | Danh sách (phân trang), có `enrolledCount`, không gồm lớp đã xóa. `Active` = sắp mở + đang học (tab "Đang hoạt động"), `Finished` = tab "Lịch sử lớp học". `date` (tùy chọn, 01/12/2026): chỉ lớp đang chạy vào ngày đó và có buổi học đúng thứ của ngày đó (dashboard "Lớp học hôm nay"); ngày sai định dạng trả 400 |
| GET | `/api/admin/classes/{id}` | Chi tiết + lịch tuần + học viên |
| POST | `/api/admin/classes` | Tạo lớp + lịch tuần. Bỏ trống `endDate` thì tự tính theo `totalSessions`. 409 nếu trùng phòng / trùng lịch GV |
| PUT | `/api/admin/classes/{id}` | Sửa. 409 "Lớp đã có học viên ghi danh, không thể đổi khóa học", 409 nếu `maxStudents` < số đang học |
| DELETE | `/api/admin/classes/{id}` | **Chưa có ghi danh**: xóa hẳn `204`, xóa cùng transaction các bài tập GV giao cho lớp (bảng `Assignments`, FK Restrict) và file của chúng (sau khi commit); còn dữ liệu khác chặn FK (SqlException 547) → `409 { message }` thay vì 500. **Có ghi danh + lớp chưa kết thúc**: `409`. **Có ghi danh + lớp đã kết thúc** (tab Lịch sử): **xóa mềm** (`Classes.DeletedAt`, migration `ArchiveClasses` 04/12/2026) — ẩn khỏi `GET /api/admin/classes`, danh sách lớp của giáo viên (Admin) và trang giáo viên công khai; giữ ghi danh, phiếu thu/doanh thu, điểm danh, đánh giá. Trả `200 { archived: true, message }`. Lớp đã lưu trữ: sửa `409`, xóa lại `404`. Lớp đã xóa cũng **ẩn khỏi cổng Giáo viên** (lớp của tôi, lịch dạy, dashboard, học viên + chuyên cần, điểm danh, bài tập) **và cổng Học viên** (khóa của tôi, lịch, lịch sử, đánh giá, nhận xét, giáo viên/lớp trong chi tiết khóa) và tab "Ghi danh & lớp học" của chi tiết học viên (Admin); chỉ trang Học phí của học viên và Học phí/Doanh thu của Admin còn giữ phiếu thu. FE: tab "Lịch sử lớp học" (`?status=finished`) trên trang Lớp học có nút Xóa |
| POST | `/api/admin/classes/{id}/students` | Thêm học viên: `{ "studentId" }` (dùng `EnrollmentService`). Từ 2026-12-05 **luôn** kiểm giới hạn đăng ký (tối đa 3 khóa đang học, nợ ≤ 8 triệu): vượt → `409 { message }`, FE hiện nguyên câu |
| DELETE | `/api/admin/classes/{id}/students/{enrollmentId}` | Rút học viên. `404` nếu ghi danh không thuộc lớp; `409 { "message": "Lớp đã kết thúc, không thể rút học viên" }` nếu lớp đã kết thúc (`Finished`). FE: lớp `Finished` hiện ghi danh `Active` là "Đã ghi danh" và ẩn nút rút (dữ liệu `Enrollment.Status` không đổi) |

```json
{ "name": "IELTS 6.5 - Tối 3-5", "courseId": 1, "teacherId": 1, "startDate": "2026-11-03",
  "endDate": null, "maxStudents": 15,
  "schedules": [ { "dayOfWeek": 2, "startTime": "18:00:00", "endTime": "20:00:00", "roomId": 1 } ] }
```
Luật: ít nhất 1 lịch/tuần, giờ bắt đầu < giờ kết thúc, các dòng lịch không trùng nhau.

## 3. Phòng học: `api/admin/rooms`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/rooms` | Tất cả (không phân trang) `[{ id, name, capacity }]` |
| GET | `/api/admin/rooms/{id}` | Chi tiết |
| POST | `/api/admin/rooms` | `{ "name": "P101", "capacity": 25 }` → 201. 409 trùng tên |
| PUT | `/api/admin/rooms/{id}` | Sửa. 409 trùng tên |
| DELETE | `/api/admin/rooms/{id}` | 204. 409 "Phòng đang được dùng trong lịch học, không thể xóa" |

## 4. Học viên: `api/admin/students`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/students?search=&status=Studying\|OnHold\|Dropped&page=1&pageSize=10` | Tìm theo tên / SĐT / mã HV |
| GET | `/api/admin/students/{id}` | Chi tiết + các ghi danh |
| POST | `/api/admin/students` | Tạo học viên + tài khoản. 409 "Email đã được sử dụng". `classId` (không bắt buộc): tạo xong ghi danh luôn vào lớp đó, cùng luật với `POST .../{id}/enrollments`. Ghi danh lỗi thì **không tạo học viên** và trả mã lỗi của ghi danh (404/409) dạng `{ "message", "errors": { "classId": [..] } }`; `classId` kèm `status: "Dropped"` → 400 |
| PUT | `/api/admin/students/{id}` | Sửa hồ sơ (không đổi email) |
| DELETE | `/api/admin/students/{id}` | 409 nếu đã có ghi danh / phiếu thu (chuyển trạng thái `Dropped` thay vì xóa) |
| POST | `/api/admin/students/{id}/reset-password` | `{ "newPassword" }` (≥ 6 ký tự) |
| POST | `/api/admin/students/{id}/lock` · `/unlock` | Khóa / mở tài khoản (khóa thì token cũ bị thu hồi) |
| POST | `/api/admin/students/{id}/enrollments` | Ghi danh `{ "classId" }`. Luôn kiểm giới hạn đăng ký như trên (`409 { message }`) |
| DELETE | `/api/admin/students/{id}/enrollments/{enrollmentId}` | Rút khỏi lớp. `409 { "message": "Lớp đã kết thúc, không thể rút học viên" }` nếu lớp đã kết thúc |

```json
{ "fullName": "Phạm Văn D", "phone": "0900000004", "email": "hv@demo.com", "dateOfBirth": "2008-05-20",
  "address": "...", "parentName": "...", "parentPhone": "...", "status": "Studying", "tempPassword": "matkhau123", "classId": 3 }
```

`classId` bỏ trống hoặc `null` = chỉ tạo tài khoản (ghi danh sau ở hồ sơ học viên). FE lấy danh sách lớp chọn được từ `GET /api/admin/classes/available`.

`phone` (bắt buộc) và `parentPhone` (không bắt buộc) khi tạo / sửa: đúng 10 chữ số, bắt đầu bằng 0 (vd `0912345678`, không dấu cách / `+84`); sai → 400 ProblemDetails `errors.Phone` / `errors.ParentPhone` "Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0".

## 5. Giáo viên: `api/admin/teachers`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/teachers?search=&specialty=&status=Teaching\|OnLeave&page=1&pageSize=10` | Danh sách |
| GET | `/api/admin/teachers/{id}` | Chi tiết + lớp phụ trách |
| POST | `/api/admin/teachers` | Tạo GV + tài khoản. 409 trùng email |
| PUT | `/api/admin/teachers/{id}` | Sửa |
| DELETE | `/api/admin/teachers/{id}` | 409 nếu đang phụ trách lớp (chuyển `OnLeave`) |
| POST | `/api/admin/teachers/{id}/reset-password` · `/lock` · `/unlock` | Như học viên |

```json
{ "fullName": "Lê Văn C", "phone": "0900000003", "email": "gv@demo.com", "specialty": "IELTS",
  "degree": "IELTS 8.0, TESOL", "hireDate": "2026-01-10", "status": "Teaching", "tempPassword": "123456" }
```

`phone` (bắt buộc) khi tạo / sửa: đúng 10 chữ số, bắt đầu bằng 0, như học viên. Số điện thoại của trung tâm (`settings/center`) không áp luật này (hotline / máy bàn có thể 8 hoặc 11 số).

## 6. Đơn giáo viên — đã gỡ khỏi Admin

Theo yêu cầu ngày 2026-10-31, đã xóa GET /api/admin/teacher-requests và POST approve/reject. Không còn controller hay API thay thế cho chức năng duyệt đơn trong Admin. Entity/DB và luồng gửi đơn của cổng Giáo viên vẫn còn; không có migration hay xóa dữ liệu trong thay đổi này.

## 7. Cài đặt: `api/admin/settings`

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/settings/center` | Thông tin trung tâm `{ name, logoUrl, address, phone }` |
| PUT | `/api/admin/settings/center` | `{ "name", "address", "phone" }` |
| POST | `/api/admin/settings/change-password` | `{ "currentPassword", "newPassword", "confirmPassword" }` (≥ 6 ký tự). 400 "Mật khẩu hiện tại không đúng" |

---

## CHƯA CÓ (backlog)

| Nhóm | Plan |
|---|---|
| Ảnh trang chủ `api/admin/homepage-images` (Blog đã xong, xem mục Blog bên dưới) | [plans/21](../../plans/21-be-admin-blog-trang-chu.md) |
| Dashboard còn lại (học viên mới/lớp sắp đầy); báo cáo mở rộng `api/admin/reports/*` | [plans/22](../../plans/22-be-admin-bao-cao.md) |

## 8. Học phí: `api/admin/payments` — đợt 1

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/payments?page=1&pageSize=10&search=` | Phiếu thu: PaidDate mới nhất trước, Id giảm dần nếu cùng ngày; tìm chứa tên/mã HV bằng Vietnamese_CI_AI. |
| POST | `/api/admin/payments` | Tạo phiếu đóng đủ một lần, BE tính số tiền. |
| GET | `/api/admin/payments/{id}` | Dữ liệu biên lai, cấu hình trung tâm và người lập. |
| GET | `/api/admin/students/{id}/payments` | Lịch sử và tổng đã đóng của một HV. |
| GET | `/api/admin/classes/available?search=` | Lớp còn chỗ và giá cho ghi danh mới. |

GET trả `{ items: [{ id, enrollmentId, studentId, studentCode, studentName, classId, className, courseName, tuitionFee, discountPercent, discountAmount, amount, paidDate, method }], total, totalItems, page, pageSize, totalPages }`. Giá/giảm giá lấy snapshot ghi danh. Page mặc định 1, pageSize mặc định 10, tối đa 100; page quá lớn trả items rỗng. Không có PUT/DELETE phiếu thu.

`PagedResult` dùng chung thêm `total = totalItems`; giữ `totalItems`, `totalPages` và field cũ cho Teacher/Admin. Các field danh sách khóa/lớp/HV/GV còn thiếu được theo dõi trong ADMIN-TRACKER.

### Tạo phiếu — 6.3.1

`POST /api/admin/payments` trả 201, Location `/api/admin/payments/{id}`, body là PaymentResponse như danh sách.

```json
{ "studentId": 1, "classId": 1, "method": "Cash", "paidDate": "2026-10-30", "note": "Đã xác nhận nhận đủ tiền" }
```

Hoặc `{ "enrollmentId": 1, "method": "Transfer" }`. Chỉ gửi một cách xác định ghi danh. Bỏ paidDate/null thì dùng AppTime.Today. Method bắt buộc đúng Cash/Transfer; note tối đa 500 ký tự. Không có field amount trong request; BE luôn lấy FinalTuitionFee đã chốt lúc ghi danh, không lấy giá khóa hiện tại. Admin chỉ gọi POST sau khi xác nhận đã nhận tiền.

Lỗi: 401 token/claim thiếu; 404 không có ghi danh; 409 đã có phiếu (kể cả tạo đồng thời nhờ unique EnrollmentId); 400 ghi danh không Active, ngày tương lai hoặc DTO sai. Giao dịch bao gồm đọc ghi danh và lưu phiếu. Validation DTO còn ProblemDetails hiện tại (B3.f xử lý đợt 5); lỗi nghiệp vụ có message tiếng Việt.

Giới hạn DB: Amount phải > 0, nên ghi danh miễn phí hiện trả 400, không tự tạo phiếu. Phần này ⏸ chờ quyết định trong DB-CAN-LAM.md.

### Biên lai — 6.4.1

`GET /api/admin/payments/{id}` trả `{ payment: PaymentResponse, center: { name, logoUrl, address, phone }, createdByUserId, createdByName, createdByEmail, note }`. payment có học viên/mã, lớp/khóa, tuitionFee, discountPercent, discountAmount, amount, method, paidDate. Giá là snapshot ghi danh; center lấy cấu hình hiện tại Id=1. Không trả entity/User/password/hash.

404 nếu phiếu không tồn tại hoặc chưa có cấu hình trung tâm (message phân biệt). Giới hạn: User admin chưa có họ tên, nên createdByName tạm bằng createdByEmail. Phần họ tên ⏸ chờ DB-CAN-LAM.md; không coi email là tên thật.

### Lịch sử học phí học viên — 4.6.3

`GET /api/admin/students/{id}/payments` trả `{ items: [PaymentResponse], totalPaid }`, sắp PaidDate DESC, Id DESC. Tổng tính từ cùng danh sách trả về; gồm tất cả phiếu đã đóng kể cả ghi danh đã rút (Dropped). Không phân trang. HV tồn tại chưa có phiếu: `{ items: [], totalPaid: 0 }`; HV không tồn tại: 404 message.

### Lớp còn chỗ — phần 4.5.1

`GET /api/admin/classes/available?search=` trả mảng `[{ id, name, courseId, courseName, enrolled, capacity, tuition, discountPercent, finalTuition }]`, theo tên lớp rồi Id. Chỉ Upcoming/Ongoing (EndDate >= AppTime.Today), enrolled = số Enrollment.Active, enrolled < capacity. Tìm chứa tên lớp/khóa bằng Vietnamese_CI_AI. Không phân trang, không có kết quả trả `[]`.

Giá là giá hiện tại của khóa dành cho ghi danh mới; finalTuition = tuition - Round(tuition * discountPercent / 100, 2), cùng cách làm tròn với EnrollmentService. Phiếu thu vẫn dùng snapshot giá cũ. Endpoint này chọn lớp để ghi danh; form thu tiền lấy ghi danh chưa thu từ chi tiết HV hiện có. Route ghi danh chuẩn còn thiếu, xem tracker.

## FE Admin (2026-10-30)

Các trang FE hiện gọi đúng API đã có: teachers, students, courses, classes, rooms, payments và settings. /admin/users chuyển hướng sang /admin/students. Email update và logo upload chưa được FE gửi vì BE chưa hỗ trợ. Dashboard KPI và Reports dùng API dashboard; Blog dùng `api/admin/posts`. Chi tiết route, chạy thử và giới hạn: [FE-ADMIN.md](../admin/FE-ADMIN.md).

## 9. Dashboard / nguồn số liệu Báo cáo — 2026-10-31

Tất cả endpoint dưới đây yêu cầu Bearer token với role admin, không có endpoint public tương ứng.

| Method | URL | Response / quy tắc |
|---|---|---|
| GET | `/api/admin/dashboard/kpis` | `{ activeStudents, openClasses, teachers, monthlyRevenue, totalRevenue }`. Học viên trạng thái Studying; lớp EndDate >= hôm nay (Upcoming + Ongoing, đồng nhất Courses hiện có); teachers tổng hồ sơ; doanh thu SUM Amount theo PaidDate. monthlyRevenue trong tháng hiện tại; totalRevenue toàn bộ lịch sử. Không phiếu trả 0. |
| GET | `/api/admin/dashboard/revenue-by-month?months=12` | Mảng `{ month: "yyyy-MM", revenue }`, tăng dần, gồm tháng hiện tại; tháng thiếu phiếu trả 0. months từ 1–36, ngoài khoảng trả 400 `{message}`. Khoảng query từ đầu tháng đầu tiên đến trước đầu tháng tiếp theo, dùng giờ Việt Nam. |

FE Dashboard và Reports gọi chung hai API này qua useAdminQuery; lỗi hiển thị -- và Notice/thử lại, không coi lỗi tải là doanh thu0. Reports xuất CSV doanh thu đúng 12 tháng đang hiển thị; không tái thêm xuất chi tiết/công nợ/đơn giáo viên. Bảng lớp theo ngày tiếp tục dùng GET classes có schedules và tải đủ các trang.

### Các sửa hợp đồng Admin trong cùng đợt

- GET courses/teachers/students tìm kiếm qua Vietnamese_CI_AI; status sai ở teachers/students trả400 (Teaching/OnLeave và Studying/OnHold/Dropped). Phân trang cực lớn trả items rỗng, giữ total/page/pageSize, không nhân int tràn.
- Course bandFrom/bandTo/tuition bắt buộc có property JSON; 0 là hợp lệ, bỏ trường bị400 từ JSON formatter. Các trường số buổi thiếu vẫn bị400 bởi Range; discountPercent mặc định0. Lỗi trùng name409 có `{ message, errors: { name: [...] } }`, gồm trường hợp đua unique khi SaveChanges.
- Tạo/reset tài khoản và đổi mật khẩu Admin yêu cầu tối thiểu8 ký tự. Đăng nhập tài khoản demo cũ vẫn chấp nhận mật khẩu đang có; không đổi dữ liệu/hash của tài khoản cũ. Đổi mật khẩu trùng mật khẩu hiện tại bị400 với errors.NewPassword.
- AppTime dùng UTC+7 cố định, trả DateTime Unspecified, không phụ thuộc timezone server; không cập nhật hồi tố dữ liệu thời gian cũ.
- Request thủ công: `app/backend/EnglishCenter.Api/EnglishCenter.Api/Admin.http`. Chưa chạy API/DB vì Program tự migrate/seed khi khởi động.

## Cập nhật 2026-11-25
Xem [CAP-NHAT-2026-11-25.md](CAP-NHAT-2026-11-25.md) — mã lớp, học phí nhiều phiếu/xác nhận, đăng ký theo lớp, đánh giá GV. Các mục cũ mâu thuẫn với file đó coi như đã thay.

## Blog (2026-12-01)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/admin/posts?search=&status=Draft\|Published&page=1&pageSize=10` | Danh sách `{ items, total, page, pageSize, totalPages }` |
| GET | `/api/admin/posts/{id}` | Chi tiết |
| GET | `/api/admin/posts/categories` | Danh mục đang dùng (gợi ý khi soạn) |
| POST | `/api/admin/posts` | Tạo. Body `{ title, content: string[], status, category?, thumbnailUrl?, slug?, publishedAt? }` → 201 |
| PUT | `/api/admin/posts/{id}` | Sửa (cùng body). Sửa tiêu đề **giữ nguyên slug** để link cũ không gãy |
| DELETE | `/api/admin/posts/{id}` | Xóa |
| POST | `/api/admin/posts/thumbnail` | multipart `file` (JPG/PNG/WebP ≤ 2 MB) → `{ url: "/uploads/posts/..." }` |

- `slug` bỏ trống thì tạo từ tiêu đề (trùng thì thêm `-2`, `-3`…); slug tự đặt bị trùng → 409.
- `Published` bắt buộc có nội dung; `PublishedAt` = ngày gửi (hoặc ngày đăng lần đầu). Về `Draft` thì xóa `PublishedAt` → ẩn khỏi trang công khai.
- `thumbnailUrl` chỉ nhận `/uploads/posts/...` hoặc link http(s). Nội dung lưu dạng văn bản thuần (đoạn cách nhau 1 dòng trống), FE hiển thị không chạy HTML.
- Migration `20261201164521_PostSlugCategory` thêm cột `Slug` (unique) và `Category`.
