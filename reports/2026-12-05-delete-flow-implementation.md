# Luồng xóa lớp / khóa học (xóa hẳn · lưu trữ · 409) — báo cáo implement

- Ngày: 05/12/2026 · Người làm: Hoàng (vùng Admin) · Nhánh: `hoang-branch-admin`

## Luật sau khi sửa

**Xóa lớp** `DELETE /api/admin/classes/{id}`
| Tình huống | Kết quả |
|---|---|
| Không có ghi danh | Xóa hẳn `204`. Bài tập GV giao cho lớp (`Assignments.ClassId`, FK Restrict) + bài nộp trỏ tới chúng xóa cùng transaction; file xóa bằng `AssignmentFileStorage.Delete` **sau khi commit**. SqlException 547 → `409 { message }` (trước đây 500) |
| Có ghi danh + lớp đã kết thúc | Xóa mềm `Classes.DeletedAt`, `200 { archived: true, message }` (giữ nguyên) |
| Có ghi danh + lớp chưa kết thúc | `409` (giữ nguyên) |

Lưu ý: luật "lớp đã kết thúc không có học viên cũng xóa mềm" (thay đổi chưa commit của việc trước) đã được thay bằng luật trên: không có ghi danh → luôn xóa hẳn.

**Xóa khóa học** `DELETE /api/admin/courses/{id}` (trong transaction)
| Tình huống | Kết quả |
|---|---|
| Không tồn tại / đã lưu trữ | `404` |
| Còn lớp `DeletedAt == null` | `409 "Khóa học đang được {n} lớp sử dụng, không thể xóa"` (n chỉ đếm lớp đang hiện) |
| Không lớp nào, không `CourseRegistrations`, không `Assignments.CourseId` | Xóa hẳn `204` (547 → `409`) |
| Còn lại (chỉ lớp đã lưu trữ / lịch sử đăng ký / bài tập) | Lưu trữ: `DeletedAt = AppTime.Now`, `IsPublished = false`, yêu cầu đăng ký `Pending` → `Cancelled`; `200 { archived: true, message: "Đã xóa khóa học {name}" }` |

Thêm điều kiện `Assignments.CourseId` (bài tập giao chung cho khóa, `ClassId` NULL) vào nhánh "còn lịch sử" vì FK `Assignments → Courses` cũng là Restrict; nếu không, xóa hẳn sẽ luôn rơi vào 409.

## Thay đổi
| File | Nội dung |
|---|---|
| `Entities/Course.cs` | `public DateTime? DeletedAt { get; set; }` |
| `Data/AppDbContext.cs` | Index unique `Name`, `Code`, `Slug` của Course: `.HasFilter("[DeletedAt] IS NULL")` |
| `Migrations/20261205075114_ArchiveCourses.cs` (+ Designer, Snapshot) | Thêm cột `Courses.DeletedAt`, tạo lại 3 index unique có filter. Snapshot chỉ đổi khối Course |
| `Controllers/Admin/CoursesController.cs` | `Delete` theo luật trên; danh sách / chi tiết / sửa bỏ khóa đã lưu trữ (`404`); kiểm tra trùng tên, mã, slug khi tạo/sửa bỏ qua khóa đã lưu trữ |
| `Controllers/Admin/ClassesController.cs` | `Delete` theo luật trên (thêm `IWebHostEnvironment`); `Create`/`Update` từ chối khóa đã lưu trữ (`400 "Khóa học không tồn tại"`) |
| `Controllers/Public/CoursesController.cs` | Danh sách + chi tiết theo slug lọc `DeletedAt == null` (slug lưu trữ → 404) |
| `Controllers/Student/CourseRegistrationsController.cs` | Từ chối đăng ký khóa đã lưu trữ (404 như khóa chưa công bố) |
| `Controllers/Student/CoursesController.cs` | Danh mục khóa đang mở + danh sách lớp để đăng ký lọc `DeletedAt == null`. **Không** lọc trang chi tiết khóa của chính học viên (lịch sử) |
| FE `pages/admin/Components/Api/adminFormat.ts` | Helper `deleteMessage(result, fallback)`: lấy `message` khi máy chủ trả `{ archived: true }` |
| FE `pages/admin/Components/Api/ResourcePage.tsx` | `mutate` nhận tiêu đề toast dạng hàm theo kết quả; xóa khóa học hiện message của máy chủ khi lưu trữ. 409 vẫn hiện trong hộp xác nhận (giữ nguyên) |
| FE `pages/admin/Classes/ClassesManagement.tsx` | Xóa lớp dùng cùng helper |
| `docs/api/ADMIN_API.md` | Dòng `DELETE classes` và `DELETE courses`: 204 / 200 archived / 404 / 409 |
| `docs/api/PUBLIC-COURSES.md`, `docs/api/COURSE-REGISTRATIONS.md` | Khóa lưu trữ: slug public 404, đăng ký 404 |
| `docs/DATABASE.md` | Unique lọc theo `DeletedAt`, mục lưu trữ (bỏ dòng `Classes.Code` đã lỗi thời: bảng không còn cột này) |

Không lọc khóa đã lưu trữ ở các màn lịch sử: ghi danh, phiếu thu, biên lai, lớp đã lưu trữ, lịch sử học viên, bài tập GV (`MyCourseIds` lấy từ lớp đang hiện nên khóa lưu trữ tự không còn trong dropdown giao bài). Dashboard Admin chỉ đếm lớp (`EndDate >= hôm nay`), không đếm khóa → không cần sửa.

## Ảnh hưởng vùng khác (báo Nam / Duy)
- **Dùng chung**: `Entities/Course.cs`, `Data/AppDbContext.cs`, `Migrations/` (migration `ArchiveCourses` — mọi người pull về chạy API là tự áp, hoặc `dotnet ef database update`).
- **Public** (Hoàng): `Controllers/Public/CoursesController.cs`.
- **Student (Nam)**: `Controllers/Student/CourseRegistrationsController.cs`, `Controllers/Student/CoursesController.cs` — chỉ thêm `&& c.DeletedAt == null`.
- Thay đổi chưa commit từ việc trước vẫn còn trên nhánh: `Controllers/TeacherPortal/*` (Duy), `Controllers/Student/CoursesController.cs` (Nam), `Controllers/Admin/StudentsController.cs` — lọc lớp đã xóa.
- Không sửa `Services/EnrollmentService.cs`, không thêm package.

## Kiểm tra
- `npm run lint` (0 lỗi, 2 warning Fast Refresh cũ), `npm run typecheck`, `npm run build`: xanh.
- `dotnet build`: 0 lỗi (build ra thư mục riêng vì API của bạn đang giữ khóa `bin/Debug`; migration tạo bằng `--configuration Release` cùng lý do).
- Kiểm thử tự động trên **bản sao DB** `EnglishCenterDb_Test` (khôi phục từ backup DB thật, API test cổng 5221; DB thật không bị chạm, chưa áp migration): **23/23 PASS**
  - a) lớp không học viên + 1 bài tập GV có file → `204`, xóa dòng `Assignments`, xóa file, xóa lớp.
  - b) lớp đã kết thúc có học viên → `200 archived`, không còn ở tab Lịch sử.
  - c) lớp sắp mở có học viên → `409`.
  - d) khóa không dùng → `204`, xóa hẳn.
  - e) "IELTS 6.5" chỉ còn lớp đã lưu trữ → `200 archived`, `DeletedAt` + `IsPublished=false`; ẩn khỏi danh sách Admin (nguồn dropdown), chi tiết `404`, public list + slug `404`, tạo lớp với khóa này `400`, xóa lại `404`; ghi danh lịch sử và trang Học phí của học viên vẫn hiện "IELTS 6.5".
  - f) khóa còn 1 lớp đang hiện → `409 "Khóa học đang được 1 lớp sử dụng…"`.
  - g) tạo lại "IELTS 6.5" → `201`, dùng lại mã `IE65` + slug `ielts-6-5`; slug public trỏ sang khóa mới; tạo lớp cho khóa mới thành công.
- Giao diện (Chrome headless, FE trỏ API test): xóa khóa chỉ còn lớp lưu trữ → toast "Đã xóa khóa học UI Archive Test", danh sách còn 0; xóa khóa còn lớp → hộp xác nhận hiện "Khóa học đang được 1 lớp sử dụng, không thể xóa".

## Kiểm thử thủ công (sau khi chạy lại `chay-du-an.bat` để áp migration)
1. Tạo lớp chưa có học viên, GV giao 1 bài tập cho lớp → Admin xóa lớp: thành công, không lỗi 500.
2. Lớp đã kết thúc có học viên → tab Lịch sử › Xóa: biến mất, toast "Đã xóa lớp …".
3. Lớp đang học có học viên → Xóa: hộp thoại báo 409.
4. Khóa mới chưa dùng → Xóa: biến mất.
5. Khóa chỉ còn lớp đã xóa → Xóa: toast "Đã xóa khóa học …"; không còn ở Khóa học, dropdown tạo lớp, website; Học phí / lịch sử học viên vẫn hiện tên khóa.
6. Khóa còn lớp đang hiện → Xóa: hộp thoại báo "đang được N lớp sử dụng".
7. Tạo khóa mới trùng tên khóa vừa lưu trữ → thành công.

## /review
Đã chạy `/code-review` (bao gồm cả các thay đổi chưa commit của việc trước):
- (important, **đã sửa**) Race: khóa đang bị lưu trữ trong lúc Admin khác tạo lớp cho khóa đó → lớp sống trên khóa đã lưu trữ. Sửa: `CoursesController.LockCourseAsync` (`UPDLOCK, HOLDLOCK` dòng Courses, cùng kiểu `ClassLifecycle.LockAsync`) gọi trong `Delete` khóa học và trong `Create`/`Update` lớp (`Create` nay có transaction). Chạy lại bộ kiểm thử: 23/23 PASS.
- (nit, **đã sửa**) Doc Public/Student: `PUBLIC-COURSES.md`, `COURSE-REGISTRATIONS.md` ghi rõ khóa lưu trữ → 404.
- (important, chưa sửa — thuộc việc lọc lớp đã xóa trước đó, vùng Teacher) Dashboard GV (`assignmentCount`, bài nộp gần đây), `TeacherStudentsController` bài nộp + `FeedbackQuery` chưa lọc lớp đã xóa.
- (important, chưa sửa — quyết định cần bạn) Tab "Ghi danh & lớp học" Admin ẩn ghi danh của lớp đã xóa nên không thấy **còn nợ** của lớp đó ở trang chi tiết HV (học viên vẫn thấy ở Học phí). Cân nhắc hiện lại dòng đó (gắn nhãn "Lớp đã xóa", không có thao tác).
- (nit, giữ nguyên có chủ đích) `GET api/student/courses/{id}/detail` không lọc khóa lưu trữ: đây là trang khóa của chính học viên (lịch sử), theo yêu cầu "không lọc màn lịch sử".
- (nit) Tab Đang hoạt động: `?status=finished` (chữ thường) không bị đổi về `active`.
- (nit) Sửa file vùng Student/Teacher → báo Nam/Duy (xem "Ảnh hưởng vùng khác"); TEACHER_API.md / STUDENT_API.md chưa ghi việc lọc lớp đã xóa của việc trước.

## Còn lại
- DB thử `EnglishCenterDb_Test` và các file backup `EnglishCenterDb_for_test_2026-12-05.bak` vẫn còn trên SQL Server, xóa khi không cần.
