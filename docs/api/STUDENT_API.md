# API chức năng Student (SPEC, CHƯA CODE)

> 2026-11-27: Classes no longer store Code or MeetingUrl. Class responses use id/name; references use classId/className. Student/course codes remain separate. Public open_classes use id/name, not code. See CLASS-FIELDS.md.

> **Trạng thái: đề xuất.** Đây là hợp đồng để nhóm Student code BE (plan 10–14) và FE (plan 15) song song.
> Đổi gì thì sửa ở đây trước. Mục nào đã code xong thì đổi nhãn `⬜` thành `✅`.

Tất cả cần token của tài khoản **student**. Học viên chỉ thấy **dữ liệu của mình** và của **lớp mình đang học** (`Enrollment.Status = Active`). Quy ước chung xem [README.md](./README.md).

Dữ liệu dùng chung với Teacher (bảng nào bên nào ghi): xem mục cuối [TEACHER_API.md](./TEACHER_API.md) và `.claude/context/data-model.md`.

## 1. Dashboard ✅ (plan 10)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/dashboard` | `student` (id, code, fullName, email, avatarUrl), `nextLesson` (buổi học sắp tới **gần nhất** theo `ClassSchedules` của các lớp đang học, kèm `courseId` để mở popup chi tiết khóa và `nextDate/startTime/endTime`; không có lịch thì lấy khóa đang học đầu tiên; không có khóa nào thì `null`), `courses` (khóa đang học theo `Enrollment.Status = Active`, shape theo `Course` trong FE `GeneralTypes.ts`), `lessonSlots` (mảng lịch tuần `{courseId, dayOfWeek, startTime, endTime}` của các khóa đang học — FE dùng đồng hồ máy học viên để tự tính buổi kế tiếp theo thời gian thực, vì `nextLesson` chỉ đúng tại thời điểm tải trang), `unpaidTotal` (tổng học phí còn phải đóng của các ghi danh chưa nghỉ, cùng cách tính với `GET /api/student/tuition`), `notifications` (rỗng vì DB chưa có bảng thông báo) |

> Chỉ dùng các bảng có sẵn trong DB: `Students`, `Users`, `Enrollments`, `Classes`, `Courses` (khớp `types/StudentTypes/MainTypes/GeneralTypes.ts`). Khi DB có bảng thông báo (type `AppNotification`), gán dữ liệu vào `notifications` tại chỗ đã ghi chú trong `Controllers/Student/DashboardController.cs`.

## 2. Hồ sơ & lớp của tôi 🔵 (plan 10) — phần Hồ sơ ✅

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/profile` ✅ | `{ code, fullName, email, role, avatarUrl, phone, dateOfBirth, address, parentName, parentPhone, status, targetBand }` của học viên đang đăng nhập |
| PUT | `/api/student/profile` ✅ | `{ dateOfBirth, phone, address, parentPhone }` — học viên tự cập nhật thông tin được phép (họ tên, email, mã, trạng thái do Admin quản lý). `phone` / `parentPhone` có nhập thì phải đúng 10 chữ số, bắt đầu bằng 0 (400 ProblemDetails). Trả `{ message }` |
| POST | `/api/student/profile/avatar` ✅ | multipart `file` (jpg/jpeg/png/webp ≤ 5 MB). Ảnh lưu vào `wwwroot/uploads/avatars/`, đường dẫn `/uploads/avatars/{ten}` ghi vào `Users.AvatarUrl`; **file avatar cũ bị xóa khỏi đĩa** (chỉ xóa khi đường dẫn cũ bắt đầu bằng `/uploads/avatars/` nên ảnh của tài khoản khác hay link ngoài không bị đụng). Trả `{ avatarUrl, message }`; `400` khi sai định dạng/quá cỡ/chưa chọn file |
| POST | `/api/student/profile/change-password` ✅ | `{ currentPassword, newPassword, confirmPassword }`. `400` sai mật khẩu cũ / mật khẩu mới < 8 ký tự / trùng mật khẩu cũ. Thành công: `TokenVersion++` (token cũ mất hiệu lực) và trả `{ message, token }` mới — FE dùng `replaceToken` giữ phiên |
| POST | `/api/student/profile/logout` | Tăng `TokenVersion` |
| GET | `/api/student/classes?status=Ongoing\|Upcoming\|Finished` | Lớp đã/đang học: khóa, GV, lịch tuần, `progressPercent`, `attendanceRate` |
| GET | `/api/student/classes/{id}` | Chi tiết: syllabus (bài nào đã dạy), danh sách buổi, tài liệu từng buổi. 404 nếu không học lớp này |
| GET | `/api/student/courses` ✅ | Danh sách khóa học của trung tâm (trang Courses): mảng khóa học theo type `Course` trong FE `GeneralTypes.ts`; `imageUrl` luôn `null` vì bảng Courses chưa có cột ảnh (FE tự dùng ảnh mặc định) |
| GET | `/api/student/enrollments` ✅ | Các ghi danh của học viên (khối Registered Courses trang Courses): `[{ enrollmentId, status, course }]`, mới nhất trước |
| DELETE | `/api/student/enrollments/{id}` ✅ | Hủy ghi danh của chính mình. `409` nếu ghi danh **đã thanh toán** (có phiếu thu) — không cho tự hủy |
| POST | `/api/student/enrollments` | **Không dùng**: trả `403` — học viên đăng ký lớp bằng cách thanh toán QR (dưới) |
| GET | `/api/student/courses/{id}/classes` ✅ | Lớp của khóa: lịch, sĩ số, `isFull`, `canEnroll`, `reason` (trùng lịch / đang học khóa này) — dùng cho hộp chọn lớp |
| GET | `/api/student/enrollment-checkouts/eligibility?courseId=` ✅ | (2026-12-05) Giới hạn đăng ký (`message`) + học phí máy chủ sẽ thu cho từng lớp (`quotes`). Chi tiết: [QR-PAYMENT-SIM.md](./QR-PAYMENT-SIM.md) |
| POST | `/api/student/enrollment-checkouts` ✅ | (2026-12-05) `{ classId }` → mã QR 30 giây. **Chỉ ghi danh khi thanh toán thành công** (ghi danh + phiếu thu một transaction). Thay luồng cũ `course-registrations` (đã gỡ, xem [COURSE-REGISTRATIONS.md](./COURSE-REGISTRATIONS.md)) |

## 3. Lịch học & yêu cầu 🔵 (plan 11) — phần Lịch học ✅

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/schedule?date=YYYY-MM-DD` ✅ | Thời khóa biểu **tuần** chứa ngày `date` của học viên đang đăng nhập: `{ weekStart, weekEnd, days, sessions, notices }`. `sessions` tính từ `ClassSchedules` của các lớp đang học (Active): chỉ buổi trong khoảng `[StartDate, EndDate]` của lớp, kèm `sessionNo` (buổi thứ mấy của khóa), `teacherName`, `roomName`, `startTime/endTime` ("HH:mm"). Tuần không có buổi nào thì trả mảng rỗng. `notices` luôn rỗng vì DB chưa có bảng thông báo |
| GET | `/api/student/schedule/history` ✅ | Khóa đã qua = các ghi danh **không còn Active** (`OnHold`/`Dropped`): `[{ enrollmentId, status, registeredAt, classId, className, startDate, endDate, courseName, band, totalSessions, teacherName }]` |

> ⚠️ Giới hạn DB: chưa có bảng **semester** (học kỳ), bảng **thông báo** (AppNotification) và bảng **buổi hủy** (ClassSessions) — nên không có dữ liệu kỳ học, thông báo hủy/đổi lịch, và không đánh dấu buổi hủy trong thời khóa biểu. Khi có các bảng này thì bổ sung endpoint/field tương ứng.

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/requests?status=` | Đơn đã gửi + trạng thái + `responseNote` |
| POST | `/api/student/requests` | Xem body dưới. → `201 { id }` |
| DELETE | `/api/student/requests/{id}` | Hủy đơn `Pending` của mình |
| GET | `/api/student/teachers/{teacherId}/availability?from=&to=` | Khung rảnh **chưa đặt** của GV đang dạy mình |
| GET | `/api/student/one-on-one` | Các buổi 1 kèm 1 của mình |

```json
{ "type": "Leave", "sessionId": 15, "reason": "Em bị ốm" }
{ "type": "Reschedule", "sessionId": 15, "reason": "...", "date": "2026-11-08", "startTime": "18:00:00", "endTime": "20:00:00" }
{ "type": "OneOnOneBooking", "availabilityId": 7, "reason": "Luyện Speaking Part 2" }
{ "type": "OneOnOneBooking", "teacherId": 1, "date": "2026-11-09", "startTime": "09:00:00", "endTime": "10:00:00" }
{ "type": "OneOnOneCancel", "oneOnOneSessionId": 3, "reason": "..." }
```
Lỗi: 403 buổi không thuộc lớp mình · 409 buổi đã diễn ra / khung giờ đã có người đặt / đã có đơn chờ cho buổi này.

## 4. Bài tập & nộp bài ⬜ (plan 12)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/assignments?classId=&state=todo\|submitted\|graded` | `title, skill, type, dueAt, isLate, myStatus, overallBand?` |
| GET | `/api/student/assignments/{id}` | Đề, `minWords`, `attachmentUrl`, `allowLate`, câu hỏi Quiz (**không có** `correctAnswer`), `attempts` (lịch sử nộp) |
| POST | `/api/student/assignments/{id}/submit` | `{ content?, audioUrl?, answers? }`. Gọi `SubmissionService.SubmitAsync`. 409 quá hạn và `allowLate=false` |
| POST | `/api/student/files?folder=submissions` | Upload audio Speaking → `{ url }` |
| GET | `/api/student/submissions/{id}` | Bài nộp của mình. Điểm (`tr/cc/lr/gra` hoặc `fc/lr/gra/p`, `overallBand`), `feedback`, `feedbackAudioUrl`, `annotations` **chỉ khi `Published`**. `Returned` thì có `returnNote` |

Quiz `answers`: `{ "12": "B", "13": "photosynthesis" }` (key = id câu hỏi).

## 4b. File bài tập + nộp bài (popup Present Lessons) ✅

> Bảng dùng chung: `Assignments` (học viên đã tạo sẵn trong DB, CHECK `FileType IN ('Student','Teacher')`).
> `FileType='Teacher'` = file GV giao (StudentId NULL); `FileType='Student'` = bài nộp của HV.
> `CourseId` phân biệt khóa; `AssignmentId` (bài nộp) = Id bài tập gốc → khớp đúng bài, không lẫn khi trùng tiêu đề.
> File vật lý lưu ở `wwwroot/uploads/AssignmentUploads/`; tự xóa sau 7 ngày bằng `AssignmentFileCleanupService`.

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/courses/{courseId}/detail` ✅ | Chi tiết khóa cho popup: `{ id, name, description, bandFrom/To, totalSessions, sessionsPerWeek, tuition, discountPercent, teachers[{fullName, specialty, degree}], classes[{id, name, startDate, endDate, maxStudents, teacherName, schedules[{dayOfWeek, startTime, endTime, roomName}]}] }` |
| GET | `/api/student/assignments?courseId=` ✅ | Bài tập GV giao **đúng khóa** (`CourseId = courseId`): `[{ id, title, description, fileName, hasFile, createdAt, mySubmission }]`. `mySubmission` = bài nộp mới nhất của chính mình trong khóa đó (null nếu chưa nộp) |
| GET | `/api/student/assignments/{id}/download` ✅ | Tải file GV giao (tên gốc). `403` nếu không thuộc khóa học này |
| POST | `/api/student/assignments/{id}/submit` ✅ | Nộp bài (multipart `file`: pdf/doc/docx ≤ 15MB). `StudentId` từ token, không tin client; `CourseId` copy từ bài tập. Lưu vào `AssignmentUploads/StudentSubmissions/` |
| GET | `/api/student/assignments/{id}/my-submission/download` ✅ | Tải bài nộp mới nhất của chính mình |

> Phía giáo viên (xem/tải bài nộp) do người làm module Teacher tự viết — dữ liệu nằm trong bảng `Assignments` (cột `FileType='Teacher'` = bài GV giao, `'Student'` = bài nộp của HV, `CourseId` = khóa, `StudentId` khác NULL).

## 4c. Điểm danh (tab Điểm danh của popup Present Lessons) ✅

> Bảng `Attendances` (nhóm đã tạo trong DB): `Id, ClassId, StudentId, Date, Status, Note, CreatedAt, UpdatedAt`,
> CHECK `Status IN ('Present','Late','Absent','Excused')`, unique `(ClassId, StudentId, Date)`.
> Chỉ trả điểm danh của **chính học viên đang đăng nhập** trong các lớp thuộc khóa `courseId`.

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/attendance?courseId=&page=1` ✅ | Điểm danh phân trang **10 buổi/trang**, buổi mới nhất trước: `{ items: [{ id, sessionNumber, date, status, note }], totalItems, page, pageSize, summary: { present, late, absent, excused } }`. `sessionNumber` = số buổi theo thứ tự ngày (1 = buổi sớm nhất). `404` nếu khóa không tồn tại |

## 5. Kết quả học tập ⬜ (plan 13)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/classes/{id}/grades` | Hàng của mình trong sổ điểm: cột bài tập + bài kiểm tra, điểm tổng kết, `Pass/Fail`, trọng số |
| GET | `/api/student/classes/{id}/attendance` | Từng buổi: `status`, `note`. Tổng: `attendanceRate`, `absenceRate` |
| GET | `/api/student/progress` | `bandHistory`, `targetBand`, `examHistory` |
| GET | `/api/student/reviews?classId=` | Nhận xét định kỳ GV viết |
| GET | `/api/student/final-report?classId=` | Phiếu cuối khóa (JSON). `/print` trả HTML để in |
| POST | `/api/student/teacher-ratings` | `{ classId, score: 1-5, comment }`. 409 nếu đã đánh giá lớp này |

## 5b. Nhận xét của giáo viên ✅ (trang Feedback)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/feedback/classes` ✅ | Các lớp đang học (Active) của học viên để chọn xem nhận xét: `{ classId, className, courseId, courseName, description, bandFrom/To, totalSessions, sessionsPerWeek, tuition, teacherId, teacherName }` |
| GET | `/api/student/feedback?classId=` ✅ | Nhận xét giáo viên viết cho **chính học viên đang đăng nhập** trong lớp `classId` (mới nhất trước): `[{ id, content, createdAt, teacherName }]`. `403` nếu học viên không có ghi danh lớp này. Chỉ lọc theo `StudentId` từ token — không bao giờ trả nhận xét của học viên khác |

> Bảng `StudentFeedbacks` tạo bằng script `docs/admin/sql/2026-11-04-student-feedback-table.sql` (DB local đang drift schema, chưa dùng được `dotnet ef migrations add` — nó sẽ kéo theo toàn bộ bảng TeacherFeatures của plan 00). Khi nhóm tạo migration `TeacherFeatures`, nhớ gộp bảng này vào cùng migration. Cấu trúc bảng gồm `Id, StudentId (học viên nhận nhận xét), TeacherId (giáo viên viết), ClassId, Content, CreatedAt` — không cần thay đổi schema cho logic mới.

## 6. Học phí ✅ (plan 14) — trang Tuition

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/tuition` ✅ | Mỗi ghi danh: `enrollmentId, className, courseName, bandFrom, bandTo, totalSessions, tuitionFee, discountPercent, discountAmount, finalTuitionFee, paymentId, paidAmount, paidDate, method, note, isPaid` (mới nhất trước) |
| POST | `/api/student/tuition/pay` ✅ | Body `{ enrollmentIds: number[] }`. Tạo `Payment` (Amount = `finalTuitionFee`, Method `Cash` giả lập, PaidDate hôm nay) cho các ghi danh **chưa thanh toán** của mình; bỏ qua khoản đã đóng. `409` nếu không còn khoản nào hợp lệ. Trả `{ created, message }` |
| POST/GET/DELETE | `/api/student/tuition/qr-sessions[/{token}]` ✅ | Thanh toán bằng mã QR **mô phỏng** (mã sống 30 giây, trả xong là phiếu thu `Confirmed`). Chi tiết: [QR-PAYMENT-SIM.md](./QR-PAYMENT-SIM.md) |

## 7. Thông báo ⬜ (plan 14)

| Method | URL | Mô tả |
|---|---|---|
| GET | `/api/student/notifications?unreadOnly=` | Thông báo của mình (`type, title, content, link, isRead, createdAt`) |
| GET | `/api/student/notifications/unread-count` | Số trên chuông |
| POST | `/api/student/notifications/{id}/read` · `/read-all` | Đánh dấu đã đọc |
| GET | `/api/student/announcements?classId=` | Thông báo GV gửi lớp mình |


## Cập nhật 2026-11-25
Xem [CAP-NHAT-2026-11-25.md](CAP-NHAT-2026-11-25.md) — mã lớp, học phí nhiều phiếu/xác nhận, đăng ký theo lớp, đánh giá GV. Các mục cũ mâu thuẫn với file đó coi như đã thay.
