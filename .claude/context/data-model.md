# Mô hình dữ liệu (EF Core → SQL Server `EnglishCenterDb`)

ERD gốc của đồ án: `docs/do-an/ERD-website-trung-tam-tieng-anh.mmd`. **Code là nguồn sự thật**, ERD nào lệch thì cập nhật ERD.
Cập nhật 01/12/2026 theo code thực tế (bản cũ mô tả `ClassSession`, `Submission`, `Exam`… đã bị bỏ từ 14/11/2026).

## Nhóm bảng (15 bảng nghiệp vụ, file trong `Entities/`)

| Nhóm | Entity (bảng) | Ai ghi | Ai đọc |
|---|---|---|---|
| Tài khoản | `User`, `Teacher`, `Student` | Admin (HV tự đăng ký qua `api/auth/register`) | tất cả |
| Đào tạo | `Course`, `CourseClass` (bảng `Classes`), `ClassSchedule`, `Room` | Admin | Teacher, Student, Public |
| Đăng ký khóa | `CourseRegistration` | **Student** gửi, Admin xếp lớp | Admin, Student |
| Ghi danh & học phí | `Enrollment`, `Payment` | Admin; Student chỉ tạo `Payment` Pending (báo chuyển khoản) | Admin, Student (của mình) |
| Điểm danh | `Attendance` | Teacher | Teacher, Student |
| Bài tập & bài nộp | `AssignmentFile` (bảng `Assignments`) | Teacher giao (`FileType=Teacher`), Student nộp (`FileType=Student`) | cả hai |
| Nhận xét | `StudentFeedback` (GV → HV) | Teacher | Student |
| Đánh giá GV | `TeacherReview` (HV → GV) | **Student**, Admin duyệt (`IsPublished`) | Admin, Public |
| Trang công khai | `PublicTeacherProfile`, `CenterSetting`, `ConsultationRequest` | Teacher/Admin; khách gửi tư vấn | Public, Admin |
| Blog | `Post` (`Slug` duy nhất, `Category`) | Admin (`api/admin/posts`) | Public (`api/public/posts`, chỉ bài `Published`) |
| Ảnh trang chủ (chưa có API) | `HomepageImage` | — (plan 21) | — |

**Buổi học không có bảng riêng**: buổi được tính từ lịch tuần (`ClassSchedule`) trong khoảng `StartDate`–`EndDate`
bằng `Services/ClassCalendar.cs` (số buổi, buổi kế tiếp, trạng thái lớp, trùng lịch).

DbSet chia partial theo vùng trong `Data/`: `AppDbContext.cs` (lõi), `.Student.cs` (`StudentFeedbacks`),
`.Reviews.cs` (`TeacherReviews`), `.Public.cs` (`PublicTeacherProfiles`), `.Consultations.cs`, `.CourseRegistrations.cs`.

## Quan hệ chính

```
User 1─1 Teacher 1─* CourseClass *─1 Course
User 1─1 Student 1─* Enrollment *─1 CourseClass 1─* ClassSchedule *─1 Room
                     Enrollment 1─* Payment            (nhiều đợt đóng / hoàn tiền)
Student 1─* CourseRegistration *─1 Course   (Assigned thì có ClassId)
CourseClass 1─* Attendance *─1 Student      (theo ngày: ClassId + StudentId + Date)
Teacher 1─* AssignmentFile (Teacher) 1─* AssignmentFile (Student, AssignmentId = bài gốc)
Teacher 1─0..1 PublicTeacherProfile
```

## Giá trị trạng thái (chuỗi)

| Field | Giá trị |
|---|---|
| `User.Role` | `admin` · `teacher` · `student` (chữ thường) |
| `Student.Status` | `Studying` · `OnHold` · `Dropped` |
| `Teacher.Status` | `Teaching` · `OnLeave` |
| `Enrollment.Status` | `Active` · `OnHold` · `Dropped` |
| `CourseRegistration.Status` | `Pending` · `Assigned` · `Cancelled` |
| `Payment.Kind` / `Status` | `Payment` · `Refund` / `Pending` · `Confirmed` · `Rejected` · `Cancelled` |
| `Payment.Method` | `Cash` · `Transfer` |
| `Attendance.Status` | `Present` · `Late` · `Absent` · `Excused` |
| `AssignmentFile.FileType` | `Teacher` (bài giao) · `Student` (bài nộp) |
| Trạng thái lớp (tính ra, không lưu) | `Upcoming` · `Ongoing` · `Finished` (`ClassCalendar.Status`) |
| `Post.Status` | `Draft` · `Published` |

## Luật dữ liệu quan trọng

- Học phí chỉ tính phiếu `Confirmed` (`Payment` cộng, `Refund` trừ). Học viên báo chuyển khoản tạo phiếu `Pending`;
  Admin xác nhận mới thành phiếu thu (`ReceiptNo`). Xem `Services/PaymentService.cs`.
- Ghi danh luôn qua `EnrollmentService.EnrollAsync`: lớp chưa kết thúc, còn chỗ, không trùng lịch, không học trùng khóa,
  và giới hạn đăng ký (≤ 3 khóa đang mở, nợ ≤ 8.000.000đ). **Không insert `Enrollments` bằng SQL tay.**
- Điểm danh chỉ cho ngày lớp có lịch, không phải ngày tương lai, chỉ học viên `Active` của lớp.
- File bài tập và bài nộp (`AssignmentFile`) chỉ lưu 7 ngày: `AssignmentFileCleanupService.RetentionDays` tự dọn file quá hạn.
- Thông báo chấm đỏ không có bảng riêng: tính từ các bảng trên (xem `docs/api/NOTIFICATIONS.md`).
