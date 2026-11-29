# Nhật ký bàn giao

## [2026-11-29] Cảnh báo trùng lịch khi học viên đăng ký khóa học

- Hộp đăng ký Student hiển thị lớp, thứ và giờ trùng. Còn lớp phù hợp thì vẫn cho gửi. Khi tất cả lớp còn chỗ trùng, API trả 409 trước khi tạo yêu cầu.
- Dùng ghi danh Active và lịch thực tế còn lại theo giờ Việt Nam. Admin vẫn kiểm tra lại khi xếp lớp. Xem `docs/api/COURSE-REGISTRATIONS.md`.
- Build FE/BE đạt. Đã kiểm tra 7 ca API và 4 thao tác Chrome trên dữ liệu local, không phát sinh bản ghi. Không cần migration.

## [2026-11-27] Xóa yêu cầu tư vấn sau khi xử lý

- Admin → Yêu cầu tư vấn có nút Xóa đỏ và xác nhận tên người gửi; thành công cập nhật danh sách/tổng số. Lỗi giữ dialog để thử lại.
- DELETE `/api/admin/consultations/{id}` chỉ Admin, 204/404; xóa vĩnh viễn yêu cầu, không ảnh hưởng tài khoản/ghi danh/phiếu thu; không migration.
- FE lint/typecheck/build và BE build đạt, reviewer PASS; 7 kiểm tra API với bản ghi QA đạt và đã dọn QA. API5220 đã chạy lại, AutoSetup=false. Xem reports `2026-11-27-consultation-delete-*`.

## [2026-11-27] Sửa lại nút public đăng ký khóa học → form tư vấn

- CTA trên chi tiết khóa luôn là Đăng ký khóa học cho mọi vai trò/khách; mở form thông tin tại chỗ, điền sẵn khóa đang xem. Gửi vào ConsultationRequests, xem ở Admin → Yêu cầu tư vấn.
- Dùng chung ConsultationForm với homepage, giữ lỗi/bản nháp và idempotency GUID. Không tạo tài khoản/ghi danh/phiếu thu từ form này; không xóa dữ liệu hoặc rollback bảng đã có.
- Chrome/API13 ca đạt, xác minh dòng ở Admin; đã dọn bản ghi QA chính xác. Xem `docs/api/PUBLIC-COURSE-CONSULTATION.md`. FE build/typecheck/lint đạt, cảnh báo cũ.

## [2026-11-27] Đăng ký khóa học, Admin xếp lớp

- Đã căn cột lớp public, bỏ đăng ký từng lớp, hiển thị nhiều giáo viên đúng từng lớp. Giữ khóa đã chọn qua đăng ký tài khoản/đăng nhập.
- Student gửi yêu cầu Pending bằng course ID, không tự ghi danh lớp. Admin có mục Đào tạo → Đăng ký khóa học để xếp lớp cùng khóa; Assigned và Enrollment lưu cùng transaction, có kiểm tra sĩ số/lịch.
- Migration `20261127093719_CourseRegistrationRequests` đã backup/verify và áp dụng local. Không backfill/đổi Enrollment/Payment cũ; pending không phát sinh học phí. Xem `docs/api/COURSE-REGISTRATIONS.md` và `CourseRegistrations.http`.
- 38 ca API, 14 ca Chrome và VerifyAdmin40 đạt. QA đã dọn; 4 Student/20 Enrollment/19 Payment gốc giữ nguyên, một đăng ký thật phát sinh trong lúc test vẫn giữ. Cần commit FE/BE/migration cùng nhau.

## [2026-11-27] Đổi tên lớp không bị chặn bởi lịch trùng có sẵn

- Nguyên nhân: Update luôn kiểm tra lại toàn bộ lịch, trong khi DB có lịch chồng nhau từ trước. ScheduleService nay so sánh lịch thực tế; đổi tên không kiểm tra xung đột cũ và không xóa/tạo lại các dòng lịch.
- Đổi giờ/ngày/phòng/giáo viên vẫn kiểm tra đầy đủ; thay sĩ số vẫn kiểm tra sức chứa và số đang học. Không tắt kiểm tra trùng lịch cho tạo mới hoặc Force.
- VerifyAdmin 36 checks và API đổi tên/lịch/giới hạn phòng trên QA đạt; lớp/khóa QA đã dọn. Không migration hoặc sửa lịch thật. Xem `docs/api/CLASS-FIELDS.md`.

## [2026-11-27] Chuyển tài khoản demo học viên sang Phạm Văn D

- Theo yêu cầu, Student ID3 / User ID6 (Pham Van D) dùng `student@demo.com`, mật khẩu demo `123456`; tài khoản mở và hồ sơ đang Studying. Đăng nhập API, profile và danh sách ghi danh đã kiểm tra thành công.
- Hồ sơ demo cũ ID1 vẫn giữ trạng thái đã xóa/khóa. Email của User ID3 đổi sang `archived.student.3.20261127@demo.invalid` để nhường email demo; không gộp hoặc chuyển ghi danh/phiếu thu giữa hai học viên.
- Đã backup/verify trước cập nhật: `EnglishCenterDB_before_demo_reassign_20261127.bak`. Chỉ cập nhật Users và thu hồi phiên cũ bằng TokenVersion; không migration hoặc sửa dữ liệu lớp/học phí. Công cụ tạm đã dọn.

## [2026-11-27] Xóa học viên đã khóa hoặc đã nghỉ, cập nhật sĩ số

- Admin được xóa nếu tài khoản khóa HOẶC trạng thái Dropped dù có ghi danh. Xóa khỏi danh sách bằng DeletedAt, chuyển ghi danh Dropped để sĩ số tự tính lại; giữ phiếu thu Confirmed/lịch sử. Pending được từ chối.
- Thêm migration `20261127084005_ArchiveDeletedStudents`, đã backup/verify và áp dụng local. Không global filter làm mất join báo cáo; login/JWT/mở khóa/ghi danh chặn hồ sơ đã xóa.
- Đã test API điều kiện, nhiều lớp, biên lai, phiên đăng nhập cũ và các thao tác đồng thời. Dọn đủ sáu tài khoản QA; giữ thao tác xóa ID1 từ phiên khác trong lúc kiểm tra. Xem `docs/api/STUDENT-DELETION.md`.
- Điểm danh cũ vẫn xem được, dòng học viên đã xóa chỉ đọc. Không sửa luật xóa lớp/khóa trong task này. FE/BE cần triển khai cùng migration.

## [2026-11-27] Khóa học public dùng chung DB với Admin

- Homepage 6 khóa + Xem tất cả; danh sách/chi tiết/menu/footer/tư vấn/khảo sát lấy API thật. Không còn chặn trang chi tiết theo slug trong dữ liệu tĩnh.
- Public chỉ lấy khóa công bố; giá sau giảm do BE trả. Làm mới sau sửa khóa/lớp/ghi danh, focus và sự kiện giữa các tab; lỗi/rỗng có trạng thái riêng.
- Không migration, không xóa/ghi đè dữ liệu khóa có sẵn. Giữ file nội dung tĩnh cũ nhưng không sử dụng ở UI. 46 kiểm tra API/trình duyệt đạt, khóa QA đã dọn và dữ liệu Admin so sánh trước/sau giữ nguyên.
- Xem `docs/api/PUBLIC-COURSES.md`; build FE/BE đạt, hai lint warning và bundle warning cũ. Commit cùng FE và BE; chưa commit/push trong phiên này.

## [2026-11-27] Bỏ mã lớp và link học online

- Bỏ khỏi form tạo/sửa lớp, entity, DTO và DB bằng migration `20261127075745_RemoveClassCodeAndMeetingUrl`; đã backup/verify và áp dụng local.
- Các trang Admin/Teacher/Student/Public chuyển sang tên lớp, liên kết vẫn bằng ID. Cần đưa FE/BE và migration lên cùng nhau; xem `docs/api/CLASS-FIELDS.md`.
- API CRUD lớp, ghi danh, lịch/học phí và các API đọc liên quan đã kiểm tra thành công. Đã dọn QA; số dòng trước/sau vẫn 13 lớp, 20 ghi danh, 18 lịch, 19 phiếu thu.
- Down chỉ khôi phục cấu trúc/mã LOP-ID; giá trị mã/link cũ nằm trong backup trước migration.

## [2026-11-27] Band kh?a h?c v? quy?n h?c ph?

- FE/API/SQL b?t bu?c Band t? < Band ??n, 0?9, b??c 0.5. S?a Range decimal tr?nh l?t gi? tr? s?t bi?n.
- Gi? quy?n Admin cho m?i API ghi kh?a h?c; live test kh?ch401, teacher/student403; admin s?a gi? th?nh c?ng. Ghi danh ??c gi? DB, gi? snapshot c?.
- ?? backup/verify DB, ?p d?ng StrictCourseBands; hai kh?a ID17/18 ?? ??i 5?6 theo x?c nh?n. QA course/student ?? x?a. Xem docs/api/COURSE-FORM.md; c?n commit migration k?m snapshot.
## [2026-11-27] Rút gọn form Khóa học Admin

- Bỏ Mã khóa/Đường dẫn website/Hiển thị website/Ảnh URL khỏi form theo yêu cầu. Metadata giữ ở DB vì mã lớp/public/ảnh phụ thuộc; tạo mới tự sinh, sửa giữ mã/slug cũ.
- API bảo toàn ảnh và trạng thái hiển thị khi request bỏ các trường đó; explicit null ảnh vẫn xóa, explicit visibility vẫn hoạt động. Không migration, không thay đổi lớp/ghi danh hiện có.
- Live API kiểm tra tạo tự sinh, sửa không mất metadata/không tự bật khóa ẩn, public routes đúng; đã xóa khóa QA. BuildFE/BE đạt, lintwarning cũ. Xem docs/api/COURSE-FORM.md.

## [2026-11-26] Ảnh giáo viên trong Admin, đồng bộ public và kiểm tra khóa/xóa

- Bảng Giáo viên có cột ảnh; Sửa/Hồ sơ có uploadJPG/PNG/WebP5MB. Tạo giáo viên trước rồi tải ảnh. APIAdmin lưu Users.AvatarUrl, public dùng cùng URL; không migration.
- usePublicTeachers cập nhật khi focus và tín hiệu mutation/upload cùng tab/khác tab. Lock/OnLeaveẩn, unlockhiện, delete thành côngẩn; guard giáo viên có lớp vẫn giữ nguyên.
- HTTP+DB QA: photo200/URLkhớp, bad400/anon401, lockdetail404/unlockhiện, deleteẩn. Đã dọn user/teacher/profile/photo thử, không đổi2GV thật. BuildFE/BE đạt, lintwarning cũ. docs/api/PUBLIC-TEACHERS.md.

## [2026-11-26] Hồ sơ giáo viên chỉ hiển thị chuyên môn và kinh nghiệm

- TeacherDetail giữ ảnh/tên, chỉ3mục Bằng cấp, Trình độ/chuyên môn, Kinh nghiệm giảng dạy; gỡ khối khóa phụ trách/giới thiệu/đánh giá khỏi trang này.
- Bổ sung Teachers.TeachingExperience nullable1000ký tự, migration TeacherTeachingExperience, API Admin/Public và form Sửa/Thêm giáo viên. Không tự tạo số năm kinh nghiệm; thiếu dữ liệu hiện Chưa cập nhật.
- Backup trước áp migrationDB; live Adminsave/publicread và maxLength400 đạt, đã khôi phục dữ liệu QA. FE/BE build đạt; lintwarning cũ. BE chạy5220 AutoSetup=false. Xem docs/api/PUBLIC-TEACHERS.md.

## [2026-11-26] Đồng bộ giáo viên Admin và public, gỡ mock

- Public trước đó hiện5hồ sơ mẫu TeacherIdNULL, Admin có2Teachers thật. Migration AlignPublicTeachers xóa đúng5mock, tạo2profile liên kết, ẩn orphan. DB đã backup/verify trước áp dụng.
- Public chỉ hiện Teaching+unlocked+linked+published. Tên/chuyên môn/bằng cấp/avatar từ Teachers/Users; teacher_id là ID thật. Tạo GV Admin tự tạo linked profile cùng transaction; sửa/status tự phản ánh public.
- Gỡ importer và5ảnh mock tools/db/public-teachers; dọn ảnh seed đã chép ở uploads/public-teachers. Không xóa avatar người dùng. CourseDetail dùng teacher_slug từ lớp thật thay vì local course teacher_id.
- API so khớp2GV thật,5slugmock404. QA create/update/OnLeave/Teaching/delete đạt; đã dọn dữ liệu QA, public còn2GV. BuildFE/BE đạt, lint warning cũ. Xem docs/api/PUBLIC-TEACHERS.md; máy khác cần pull migration rồi update DB.

## [2026-11-26] Pull về là chạy

- `chay-du-an.bat` (gốc repo): double-click mở backend + frontend + trình duyệt.
- `npm run dev`/`build` tự `npm ci` khi `package-lock.json` đổi (`scripts/ensure-deps.mjs`, ghi băm vào `node_modules/.deps-hash`); dùng `npm ci` để không sửa package-lock trên máy khác.
- `DatabaseBootstrapper`: DB đã có + có migration mới -> tự BACKUP (COPY_ONLY) trước khi migrate; backup lỗi thì chỉ cảnh báo. Tắt: `Database:BackupBeforeMigrate=false`.
- File dùng chung: `DatabaseBootstrapper.cs`, `package.json`, `.gitattributes` (`*.bat` giữ CRLF).

## [2026-11-25] Rà soát FE/BE/DB: mã lớp, học phí nhiều phiếu, đăng ký theo lớp, đánh giá GV

- Chi tiết: `reports/2026-11-25-ra-soat-va-sua.md`, API: `docs/api/CAP-NHAT-2026-11-25.md`, DB: `docs/DATABASE.md` mục 6.
- **Sửa ngoài vùng Teacher** (báo Hoàng, Nam): Public (Header, Register, Login, Auth.css, trang GV/khóa/testimonials), Student (Course, Dashboard, Schedule, Tuition, Feedback, useStudentApi), Admin (Payments, Classes, ClassProfile, AccountProfile, ResourcePage, Reviews), file dùng chung `AppDbContext*.cs`, `Program.cs`, entities, migration.
- Migration viết tay vì máy làm không tải được NuGet; **chưa build/chạy thật**. Người merge chạy `dotnet build`, `has-pending-model-changes`, backup rồi `database update`.
- FE: typecheck + build đạt, lint còn 2 cảnh báo cũ (AuthContext, LanguageContext).
- Bỏ `POST api/student/tuition/pay` và endpoint đăng ký theo khóa cũ của Student; FE đã chuyển sang API mới.

## [2026-11-25] Cài đặt trung tâm đồng bộ ra website public

- Admin đã lưu CenterSettings nhưng Public trước đó dùng siteConfig tĩnh. Thêm GET /api/public/center và useCenterSettings store dùng chung; save Admin publish bản lưu, đồng bộ tab khác/focus.
- Tên: Header/Hero/Footer/Contact; địa chỉ và điện thoại: Footer/Contact; điện thoại MiniCta. Settings giải thích nơi hiển thị. Không sửa email/marketing content hoặc thêm chức năng logo.
- Không migration. FE/BE build đạt; lint còn2warning cũ. API thật đã thử sửa3trường và GETpublic khớp, sau đó khôi phục nguyên dữ liệu gốc. BE chạy5220 AutoSetup=false.
- Chi tiết docs/api/CENTER-SETTINGS.md. Contact message form riêng vẫn chưa gửi; form tư vấn homepage hoạt động như trước.

## [2026-11-25] Hồ sơ Admin chỉnh sửa và lưu DB

- Trước đó Users chưa có họ tên/điện thoại; FE chỉ hiện tên thay thế. Thêm hai cột nullable FullName/Phone bằng migration AdminUserProfile, đã backup và áp dụng DB local.
- GET/PUT /api/admin/profile lấy đúng userId từ JWT, role admin; sửa tên/điện thoại, không sửa email/role. Form có tải/lỗi/thử lại, Lưu/Hủy, field errors; đồng bộ tên header/AuthContext sau lưu và tải lại từ DB.
- BE/FE build đạt, EF không lệch model, lint còn2warning cũ. API thật kiểm tra persist/reload, validate400, anon401, chặn đổi account/email/role từ payload. Đã khôi phục tên/điện thoại QA vềNULL để người dùng nhập thật.
- BE chạy5220 AutoSetup=false. Chi tiết docs/api/ADMIN-PROFILE.md. Máy khác pull migration/snapshot rồi update DB.

## [2026-11-25] Font và bố cục homepage trên mobile

- Tìm thấy font-family toàn cục trong3CSS Student: Payment, PaymentHistory, StudentCoursesFeedback. Selector `*` tác động cả public khi CSS được tải vào. Đã scope thành `.student-layout *`, giữ style bên Student.
- Public dùng Plus Jakarta Sans variable400–800 tự host, bộ Latin/Vietnamese/Latin-ext trong public/fonts kèm OFL. Preload Latin/Vietnamese từ HTML, font-display optional tránh đổi font muộn. Token chỉ override trong page-shell; không đổi root/Admin/Teacher.
- text-size-adjust100%, input mobile16px; Hero và FAQ về1cột dưới860px, thống kê1cột dưới360px để tránh overflow gây autosizing.
- Chrome headless giả lập320/390/768/1366, chặn Google Fonts: font thực render Plus Jakarta Sans custom, viewport không tràn ngang, Hero/FAQ1cột ở mobile và2cột desktop. Đã xem screenshot390px. Chưa test thiết bị thật/iOS.
- FE build/typecheck đạt, lint chỉ warning AuthContext cũ; bundle-size warning cũ còn. Mobile Admin vẫn hoãn; thay đổi này chỉ xử lý homepage/public theo yêu cầu mới.

## [2026-11-25] Đăng ký học viên public lưu DB thật

- /dang-ky trước chỉ báo thành công demo. Nay gọi POST /api/auth/register, tạo Users + Students trong cùng transaction, hash BCrypt, email duy nhất, role student cố định; không tự ghi danh lớp/thu học phí.
- Form bổ sung điện thoại, required/length/password-confirmation, busy/error/success thật và mã học viên. Login trim email.
- StudentCodeGenerator dùng chung với Admin; xét đuôi số để không sai khi qua HV9999. Public retry khi trùng mã do đăng ký đồng thời.
- Không cần migration: dùng bảng Users/Students hiện có. Đã kiểm tra trên DB thật: đăng ký, đăng nhập, Admin thấy hồ sơ, duplicate409, validate400, role403, concurrent mã khác nhau. Đã xóa3tài khoản/profiles QA; không xóa dữ liệu có sẵn.
- FE/BE build đạt, lint chỉ cảnh báo AuthContext cũ. BE đang chạy localhost5220, AutoSetup=false. Chi tiết docs/api/STUDENT-REGISTRATION.md.

## [2026-11-25] Form tư vấn homepage lưu DB + danh sách Admin

- DB trước đó chưa có bảng tư vấn. Tạo ConsultationRequests và migration 20261125023432_ConsultationRequests; đã backup COPY_ONLY/CHECKSUM, verify và áp dụng vào EnglishCenterDB local.
- POST /api/public/consultations lưu thông tin; validate dữ liệu và chống tạo trùng theo SubmissionId. GET /api/admin/consultations bảo vệ role admin, tìm kiếm + phân trang.
- Homepage gửi thật, giữ dữ liệu nếu lỗi. Sidebar Nội dung có Yêu cầu tư vấn, route /admin/consultations.
- FE build/typecheck, BE build đạt; lint chỉ warning AuthContext cũ. HTTP thật: validate400, create201, retry200; Admin tìm đúng1 dòng; anonymous list401. Đã xóa đúng bản ghi QA sau kiểm tra.
- BE đã chạy lại localhost5220 với AutoSetup=false. Máy khác pull cả migration/snapshot rồi update DB. Chi tiết docs/api/CONSULTATIONS.md. Form Contact riêng chưa thay đổi.

## [2026-11-25] Public Teacher lấy từ database, bỏ đánh giá sao

- Tạo PublicTeacherProfiles và API GET /api/public/teachers, /api/public/teachers/{slug}; nhập 5 hồ sơ/ảnh từ website, giữ slug cũ. Không tạo tài khoản đăng nhập hoặc thay đổi 2 Teachers vận hành.
- Public Teachers/About/Header/TeacherDetail/CourseDetail dùng API; bỏ data/teachers.ts và sao đánh giá public.
- DB local đã backup, áp migration và import; BE đã khởi động lại. FE build/lint và BE build đạt (FE còn warning cũ); live API kiểm tra đủ 5 hồ sơ và ảnh.
- Máy khác: xem docs/api/PUBLIC-TEACHERS.md và tools/db/public-teachers/install.ps1. Commit migration + snapshot + script + ảnh cùng nhau.
- Hồ sơ public là nội dung giới thiệu riêng, chưa có UI quản lý; Admin Teachers không tự sửa các hồ sơ này. Chi tiết: reports/2026-11-25-public-teachers.md.

## [2026-11-14] Duy (Claude) — Bỏ bảng Teacher, DB chung theo bản của Hải, DB tự dựng

**Đã xong**
- Schema chuẩn = DB của Hải (`tools/db/EnglishCenterDb.bak`, thay bản cũ 12 bảng): 14 bảng. Bỏ 22 bảng Teacher, cột `Students.TargetBand`, migration `TeacherFeatures` + `StudentFeedbackAndSubmissionFile`.
- Migration mới `20261114065932_StudentModuleTables`: `Assignments` (dạng file, FileType Teacher/Student) + `StudentFeedbacks`, viết `IF NOT EXISTS` vì DB của Hải đã có sẵn 2 bảng này. `AssignmentFile` nay là bảng thật (trước map dạng view).
- `Data/DatabaseBootstrapper.cs`: `dotnet run` ở Development tự restore `.bak` khi máy chưa có DB (không được thì EF tạo DB trống + seed), áp migration còn thiếu, seed tài khoản.
- Gỡ backend Teacher: `Controllers/TeacherPortal`, `Dtos/TeacherPortal`, `AppDbContext.Teacher.cs`, `TeacherSeeder`, Session/Notification/Stats/Submission/Gradebook service, `tools/db/demo`, `teacher-features.ps1`. `AppTime` tách ra `Services/AppTime.cs`. Admin bỏ chuông thông báo khi đổi lịch lớp.
- `dotnet build` PASS; `HasPendingModelChanges` = False (14 bảng, 2 migration). SQL migration qua sqlfluff (tsql) không lỗi.

- Cổng Giáo viên viết lại tối giản trên 14 bảng (BE `Controllers/TeacherPortal`, FE `pages/teacher`): Dashboard, Lịch dạy (sinh từ `ClassSchedules`), Lớp + chi tiết, Học viên + hồ sơ, Bài tập (giao file theo khóa, xem/tải bài nộp trong `Assignments`), Nhận xét (`StudentFeedbacks`), Hồ sơ. Header bỏ chuông thông báo. API: `docs/api/TEACHER_API.md`.
- Giữ lại **điểm danh** bằng 1 bảng `Attendances` (migration `AddAttendances`, tổng 15 bảng): trang Điểm danh (chọn lớp → ngày học → có mặt/muộn/vắng/có phép + ghi chú), cột chuyên cần ở chi tiết lớp, chuyên cần + vắng gần đây ở hồ sơ học viên, Dashboard báo buổi 7 ngày qua chưa điểm danh, Lịch dạy đánh dấu đã/chưa điểm danh. Ngày học tính từ `ClassSchedules`, không có bảng buổi học. `DatabaseBootstrapper` đổi tên `Attendances` kiểu Teacher cũ (cột `SessionId`) thành `Attendances_TeacherOld`.
- FE: sửa import `Teacher4.png` sai hoa/thường (build lỗi trên Linux). `npm run typecheck`, `build` PASS; lint 0 lỗi (1 cảnh báo cũ AuthContext).

**Việc tiếp theo**
- Chạy thử trên máy có SQL Server: đăng nhập `teacher@demo.com` → giao bài → đăng nhập học viên cùng khóa nộp bài → GV tải bài, viết nhận xét → HV xem ở trang Feedback.
- DB của Hải có thêm `Notifications`, `Announcements` (tạo tay, chưa có code) → muốn dùng thì thêm entity + migration.

**Bẫy cần biết**
- Chưa chạy thử trên SQL Server thật. File `.bak` tạo từ SQL Server 2025: máy bản cũ hơn sẽ không restore được (API tự chuyển sang tạo DB trống).
- Máy từng chạy migration Teacher: bảng `Assignments` kiểu Teacher được đổi tên `Assignments_TeacherOld`; 22 bảng Teacher cũ vẫn nằm trong DB (code không dùng). Muốn sạch: xóa DB rồi `dotnet run`.

## [2026-11-08] Duy (Claude) — Dữ liệu demo cổng Giáo viên

**Đã xong**
- `tools/db/demo/`: script tạo dữ liệu demo cho `teacher@demo.com` như đang dạy thật (ngày giờ tính từ hôm chạy): 4 lớp mới (đang dạy / sắp khai giảng / đã kết thúc), 16 học viên `HV2001`–`HV2016`, ~100 buổi học, giáo án, điểm danh, 15 tài liệu, 12 bài tập, 64 bài nộp (bài viết thật, ghi âm, quiz), lỗi highlight, bài kiểm tra + điểm, nhận xét, đề xuất lên lớp, đánh giá, yêu cầu, lịch rảnh, 1 kèm 1, thông báo.
- File demo thật trong `tools/db/demo/files/` (ảnh biểu đồ Task 1, PDF tài liệu, mp3 Speaking/Listening); `.ps1` chép vào `wwwroot/uploads/demo` (thư mục bị gitignore).
- Kiểm tra: tên cột và cột bắt buộc đối chiếu snapshot EF (0 lỗi); cú pháp T-SQL qua sqlfluff (0 lỗi). **Chưa chạy trên SQL Server thật** (máy làm việc không có).

**Việc tiếp theo**
- Gốc repo: `powershell -ExecutionPolicy Bypass -File tools\db\demo\teacher-demo-data.ps1`, rồi đăng nhập `teacher@demo.com` đi theo kịch bản trong `tools/db/demo/README.md`.

**Bẫy cần biết**
- Script chỉ chạy 1 lần (có `HV2001` thì bỏ qua). Muốn làm lại: restore DB rồi seed lại.
- Sửa dữ liệu ở `tools/db/demo/generator/*.py` rồi sinh lại `.sql`, không sửa tay file `.sql`.

## [2026-11-08] Duy (Claude) — Teacher-Module: hoàn thiện cổng Giáo viên + migration mới

**Đã xong**
- Merge `origin/main` (PR #3 Student, #4 Admin) vào nhánh Teacher: 4 file Student lấy bản của Nam (bỏ thay đổi `import React` cũ), gộp `BAN-GIAO.md` + `plans/README.md`.
- DB: migration **`20261108140000_StudentFeedbackAndSubmissionFile`** (viết tay, máy làm không có NuGet): bảng `StudentFeedbacks` của Nam (trước chỉ có script SQL, thiếu migration → snapshot lệch) dùng `IF NOT EXISTS`; cột `Submissions.AttachmentUrl` cho học viên đính kèm file bài làm. Tài liệu mới `docs/DATABASE.md`.
- Bỏ chức năng **GV gửi đơn xin nghỉ / đổi buổi** (BE endpoint + DTO, FE tab + modal); Admin cũng đã gỡ phần duyệt.
- Chi tiết lớp: nút **Giao bài tập** cho lớp, tab **Bài tập** của lớp, cột **Nhận xét** từng học viên (form dùng chung `Students/ReviewFormModal.tsx`).
- Dashboard: thêm *Lớp đang dạy* (sĩ số, tiến độ, buổi tới, HV cần chú ý), *Hạn nộp 7 ngày tới*, *Buổi chưa điểm danh* (sắp khóa 48h).
- Chấm bài hiện file học viên đính kèm; Hồ sơ GV hiện phản hồi từ `StudentFeedbacks`.
- Sửa lỗi: (1) chuông "học viên vừa nộp bài" trỏ `/teacher/grading/{assignmentId}` → đúng là `{submissionId}`; (2) `SessionService.SyncAsync` khi Admin đổi lịch tuần giữa khóa sinh thêm buổi "ma" ở quá khứ → nay chỉ sinh phần còn lại từ hôm nay; (3) buổi điểm danh mặc định bị quay vòng giờ qua nửa đêm.
- FE: lint 0 lỗi (1 warning cũ AuthContext), typecheck + build xanh. BE: Roslyn soát cú pháp các file sửa — **chưa `dotnet build` được** (NuGet bị chặn trên máy làm).

**Việc tiếp theo (trên máy Duy)**
- `app\backend\EnglishCenter.Api`: `dotnet build` → `EnglishCenter.Api`: `dotnet ef migrations has-pending-model-changes` (phải *No changes*) → `dotnet ef database update`.
- QA lại Teacher với BE thật (dashboard, giao bài từ lớp, nhận xét HV).
- Nam: API Student nộp bài (gọi `SubmissionService.SubmitAsync(..., attachmentUrl)`) + xem tài liệu buổi học (`SessionMaterials`).

**Bẫy cần biết**
- Yêu cầu *mở lại điểm danh* vẫn gửi được nhưng Admin chưa có API duyệt → nhóm cần chốt.
- Ai đã chạy `docs/admin/sql/2026-11-04-student-feedback-table.sql` vẫn `database update` bình thường (migration có kiểm tra tồn tại).

## [2026-11-06] Codex — Rút gọn Khóa học/Phòng học/Báo cáo

**Đã xong**
- Khóa học và Phòng học bỏ Chi tiết, đưa Xóa cạnh Sửa; giữ xác nhận có tên đối tượng. Học viên/Giáo viên vẫn có nhóm thao tác tài khoản.
- Báo cáo cố định12tháng, bỏ bộ chọn kỳ và bảng số liệu; giữ biểu đồ/CSV.
- Sửa lỗi build do AdminManagement.css không còn nhưng5file vẫn import: dùng các style desktop cần thiết trong AdminApi.css, không thêm media query mobile.
- BuildPASS; lint0errors/1warning AuthContext cũ;28Admin checksPASS. Không BE/DB mutation.

**Đang dở / tiếp theo**
- Mobile vẫn hoãn theo yêu cầu; to-do trong FE-ADMIN.md.

## [2026-11-06] Codex — Admin desktop UX (plan28), mobile deferred

**Đã xong**
- Student/Teacher/Class profiles, grouped actions/named confirmations, course cards, compact Payments/all-result filters, Dashboard links/date heading, Reports period/data table.
- Admin Dialog adapter; shared Public/Teacher/Student Modal untouched. Existing API/auth/schema kept.
- Build/typecheck PASS; lint0error/1oldwarning;89checks PASS (28Admin+28UI+16Blog+17desktop browser). ReviewPASS desktop. No real DB mutations in tests.

**Đang dở**
- User asked to defer mobile UI/UX. To-do checklist in docs/admin/FE-ADMIN.md. Shared fixes already made remain; no mobile acceptance claimed.
- Physical receipt print QA pending; Blog remains existing demo.

**Việc tiếp theo**
- Review desktop on FE5173. Do mobile only in a later requested pass; browser tests default desktop.

**Bẫy cần biết**
- Payments date/method filters fetch all API search pages before filtering; can take longer for large histories.
- Browser script uses fixture interception and blocks writes. Dedicated headless profile used only for UI QA; not a DB integration test.
- Details routes remain within Admin protection. No reintroduction of debt/detail export/teacher-request Admin features.

## [2026-11-02] Duy (Claude) — DB backup + FE Teacher nối API

**Đã xong**
- Soát file backup DB của nhóm (`tools/db/EnglishCenterDb.bak`): 12 bảng `InitialCreate`, đã ghi `__EFMigrationsHistory`, schema khớp snapshot; thiếu đúng 22 bảng Teacher + `Students.TargetBand`.
- Thêm `tools/db/restore-db.ps1` (restore backup vào SQL Server local, kiểm tra phiên bản, không ghi đè nếu không có `-Force`). `teacher-features.ps1` xử lý máy chưa có DB: hỏi restore, hoặc `-CreateFresh` để EF tạo mới.
- FE Teacher §1–§10 nối API thật (plan 30). Bỏ mock `src/data/TeacherData/*` không còn dùng.
- `Program.cs`: chỉ `UseHttpsRedirection` ngoài Development (proxy Vite không còn bị redirect). `.env.example`: `VITE_API_URL=` để trống.
- FE lint (0 lỗi, 1 warning cũ) + typecheck + build xanh. Chạy thử 18 màn Teacher với server giả: không lỗi runtime.

**Đang dở**
- Chưa sinh migration `TeacherFeatures` (máy làm việc không có .NET/SQL Server). Chưa chạy `dotnet build` sau khi sửa `Program.cs` (đổi 1 dòng).

**Việc tiếp theo**
- Trên Windows, từ gốc repo: `powershell -ExecutionPolicy Bypass -File tools\db\restore-db.ps1` → `powershell -ExecutionPolicy Bypass -File tools\db\teacher-features.ps1 -SeedDemo` → commit `Migrations/`.
- `dotnet run --launch-profile http` + `npm run dev`, đăng nhập `teacher@demo.com` / `123456`, đi lần lượt các trang Teacher.

**Bẫy cần biết**
- Backup tạo từ SQL Server 2025 (MSSQL17): máy dùng SQL Server 2022 trở xuống không restore được → dùng `-CreateFresh`.
- Sửa file dùng chung: `routes.tsx` (chỉ khối `/teacher`), `Program.cs` (1 dòng), `.env.example`; 4 file Student bỏ `import React` thừa để `npm run build` không lỗi (báo Nam).
- Admin chưa có API duyệt đơn của giáo viên (đã gỡ ở c145cd9): đơn nghỉ / đổi buổi / mở lại điểm danh sẽ nằm ở "Chờ xử lý".

## [2026-10-31] Codex — Chuyển Admin sang DB thật

**Đã xong**
- BE http://localhost:5220 / FE http://127.0.0.1:5173 dùng localhost/EnglishCenterDB bằng Windows Authentication. Dừng mock5174.
- Program chỉ migrate/seed khi chủ động bật Database:InitializeOnStartup=true; mặc định tắt. Không sửa schema hoặc seed trong lần chạy thật này.
- Build BE PASS0warning/error; login Admin/JWT, dashboard/revenue, danh sách Khóa/GV/HV/Lớp/Phòng/Payments/Center và GET chi tiết qua Vite proxy đều thành công. Số liệu DB1khóa/1lớp/2GV/2HV/0phiếu.

**Đang dở**
- Chưa thử thao tác ghi dữ liệu hay kiểm chứng toàn TeacherPortal (thiếu bảng mở rộng). Blog còn demo riêng.

**Việc tiếp theo**
- Mở /dang-nhap trên5173, đăng nhập máy chủ, không chọn demo. Hướng dẫn/command trong docs/admin/FE-ADMIN.md.

**Bẫy cần biết**
- Các thao tác thêm/sửa/xóa do người dùng thực hiện trên5173 sẽ ghi DB thật. Không bật initialize-on-startup để thử vì có thể migrate/seed ngoài ý muốn.
- DB có TokenVersion đã sửa ở lượt trước; không sửa migration cũ. Chạy BE cần tài khoản Windows có quyền SQL Server; sandbox không dùng được SSPI nên BE đã được mở ngoài sandbox theo phê duyệt.

## [2026-10-31] Codex — Bổ sung TokenVersion vào DB local

**Đã xong**
- Theo yêu cầu, thêm dbo.Users.TokenVersion int NOT NULL DEFAULT(0) vào localhost/EnglishCenterDB bằng Windows Authentication.
- Kiểm tra5user trước/sau, MinVersion=MaxVersion=0. Lưu script docs/admin/sql/2026-10-31-users-token-version.sql và cập nhật DB-CAN-LAM.

**Đang dở**
- Chưa khởi động BE với DB này; còn thiếu các bảng TeacherPortal. Không chạy migration/seed trong thao tác vừa rồi.

**Việc tiếp theo**
- Đối chiếu phần schema còn thiếu trước khi chạy toàn bộ backend với auto migrate/seed.

**Bẫy cần biết**
- Entity/InitialCreate/snapshot đã có TokenVersion, DB thực tế thiếu do schema drift. Không tạo migration thêm cột trùng, không sửa migration cũ. Script chỉ sửa DB local chỉ định, không chứa mật khẩu/kết nối bí mật.

## [2026-10-31] Codex — Fullstack Admin review/fix (plan27)

**Đã xong**
- Dashboard KPI/Báo cáo bỏ số mẫu, dùng dashboard/kpis và revenue-by-month (quyền Admin); doanh thu theo PaidDate,12tháng liên tục, tổng all-time; giữ bỏ công nợ/xuất chi tiết/đơn GV.
- Sửa overflow phân trang4controller, search CI_AI, status400, khóa requiredJson/field errors/unique race/xóa số lớp; FE field errors/dropdown band/preview/snapshot/clamp URL.
- Đồng bộ mật khẩu mới8ký tự, không đổi trùng cũ; AppTime UTC+7, bỏ2middleware lặp. Đã cập nhật API doc/http.
- FE build/typecheck PASS, lint0error/1warning cũ. BE build0warning/error. 89checks PASS (28Admin+28UI+16Blog+17BE không DB); review PASS. Mock HTTP KPI/revenue/400/401/404 đạt. Chi tiết reports/27-fs-admin-review-implementation.md.

**Đang dở**
- Chưa integration SQL Server/QA tương tác browser. Không chạy ASP.NET vì tự migrate/seed.
- Admin thiếu tên thật trong schema; Blog chưa API; phiếu0 bị constraint. Audit là lịch sử, không tính hoàn tất toàn spec.

**Việc tiếp theo**
- Mở http://127.0.0.1:5174/admin/dashboard hoặc /admin/reports xem bản thử đã restart.
- Nhóm DB chuẩn bị SQL Server rồi kiểm thử tổng hợp doanh thu, concurrent create/delete, validation và JWT. Tiếp tục audit Page3–5 riêng khi được yêu cầu.

**Bẫy cần biết**
- AppTime dùng chung Teacher/Student: nay UTC+7 độc lập server, không cập nhật timestamp đã lưu. Cần kiểm tra dữ liệu giờ cũ trước triển khai.
- Demo login cũ123456 vẫn dùng được; chỉ mật khẩu tạo/reset/đổi mới yêu cầu8. Không schema/migration/dependency.
- Dashboard lớp theo ngày dùng lịch tuần + khoảng ngày, chưa xét nghỉ/bù ClassSession; định nghĩa lớp mở giữ EndDate>=today theo code trước.

## [2026-10-31] Codex — Bảng thông tin Admin trên header

**Đã xong**
- Nhấn tên/avatar mở Dialog thông tin quản trị viên: họ tên, email, điện thoại, vai trò. Có nút Đóng/Esc/backdrop và bố cục responsive; dùng component/token Admin hiện có.
- FE build/typecheck PASS, lint 0 error/1 warning AuthContext cũ. Module Header trên preview trả HTTP200.

**Đang dở**
- Chưa QA tương tác bằng trình duyệt; không thêm chức năng sửa hồ sơ.

**Việc tiếp theo**
- Mở http://127.0.0.1:5174/admin/dashboard , nhấn tên/avatar góc trên để dùng thử.

**Bẫy cần biết**
- Chỉ lấy dữ liệu phiên đăng nhập. Login API hiện dùng email làm full_name fallback; bảng hiện Chưa cập nhật thay vì giả email là họ tên thật. Không đổi BE/auth.

## [2026-10-31] Codex — Gỡ Đơn giáo viên khỏi FE và BE Admin

**Đã xong**
- Theo yêu cầu mới, xóa menu/title/route/page/type FE; xóa TeacherRequestsController gồm GET danh sách, POST approve/reject. Gỡ mock handler và case render trang đã xóa.
- Bỏ link /admin/teacher-requests trong hai thông báo mới phát sinh từ TeacherPortal, giữ nội dung thông báo và logic gửi đơn.
- Cập nhật ADMIN_API, FE-ADMIN, tracker, context và hướng dẫn preview. Quyết định mới thay thế chủ trương giữ BE/hoãn FE trước đây.
- FE build/typecheck PASS; lint 0 error/1 warning AuthContext cũ; verify-admin 26 PASS. BE dotnet build --no-restore PASS 0 warning/0 error. Không chạy DB/migration.

**Đang dở**
- Không còn giao diện/API Admin duyệt các đơn Pending. Luồng gửi và dữ liệu đơn của TeacherPortal vẫn tồn tại, chưa có cơ chế xử lý thay thế.

**Việc tiếp theo**
- Refresh giao diện để kiểm tra nhóm Đào tạo; tiếp tục audit theo lượt khi được yêu cầu.

**Bẫy cần biết**
- Entity/DbSet TeacherRequest còn được TeacherPortal và SessionService dùng: không xóa bảng/migration hay dữ liệu cũ trong đợt gỡ Admin.
- Thông báo cũ đã lưu DB có thể vẫn chứa đường dẫn cũ; không sửa DB. AUDIT-ADMIN ngày 2026-10-30 là ảnh chụp lịch sử trước quyết định này.

## [2026-10-31] Codex — Dashboard lớp học theo ngày

**Đã xong**
- Bỏ Khóa học gần đây, thêm TodayClasses với ngày mặc định giờ Việt Nam và ô chọn ngày. Ba cột: tên lớp, giáo viên, số học viên Active. Dùng API classes hiện có, tải hết trang, lọc lịch theo thứ 1–7 và khoảng ngày lớp; mỗi lớp một hàng, sắp theo giờ đầu tiên.
- Reuse SectionCard/InputField/TableSkeleton/EmptyState/Notice; có lỗi/thử lại, không sửa backend/auth/route/dependency.
- Build/typecheck PASS, lint 0 error/1 warning cũ. Mock kiểm tra 31/10 có3 lớp, 01/11 có0, 02/11 có5. Bản thử: http://127.0.0.1:5174/admin/dashboard .

**Đang dở**
- Chưa thực hiện đầy đủ 1.5 theo spec: chưa endpoint dashboard riêng/giờ/phòng/link chi tiết; không coi bảng ba cột này là hoàn tất audit.

**Việc tiếp theo**
- Mở Dashboard kiểm tra giao diện; tiếp tục audit Page3–5 khi được yêu cầu.

**Bẫy cần biết**
- API dayOfWeek Monday=1, Sunday=7, JavaScript Sunday=0; không lọc chỉ theo thứ mà bỏ ngày bắt đầu/kết thúc lớp.
- Sĩ số là số Active hiện tại, không phải lịch sử điểm danh theo ngày. Giữ thay đổi Payment.cs và các tài liệu audit sẵn có của workspace.

## [2026-10-30] Codex — Audit ADMIN lượt 1/3, Page 1–2

**Đã xong**
- Đối chiếu 13 task FE + BE với ADMIN-SPEC; tạo docs/admin/AUDIT-ADMIN.md, cập nhật hai tracker theo mã spec. Tổng 26 nhãn: ✅2, ⚠️6, ❌11, 🔶6, ⏸0, ❓1; kiểm kê 8 mục dư, không xóa code.
- dotnet build PASS 0 warning/error; FE build PASS, lint 0 error/1 warning AuthContext có sẵn. Không chạy app/DB/migration.

**Đang dở**
- Chưa audit sâu Page3–8. Dashboard thiếu API/khối spec; Courses API có nhưng thiếu field/cấu trúc card/form theo spec.

**Việc tiếp theo**
- Lượt2 đọc AUDIT-ADMIN.md rồi audit Page3,4,5; lượt3 Page6,7,8 và mới tạo KE-HOACH-SUA.md.
- Xin chốt định nghĩa lớp đang mở, sort khóa, ảnh hưởng số buổi tới lớp cũ, cách đếm học viên, giới hạn form và phần dư theo bảng trong báo cáo.

**Bẫy cần biết**
- Total alias đã có; finalTuition tùy chọn. Không báo nhầm thiếu total hay FE đang đọc field khóa không tồn tại.
- Tracker cũ có quyết định chưa thấy xác nhận; audit không tự chốt. FE Đơn giáo viên vẫn có menu/route dù chủ trương hoãn; BE giữ có chủ đích.
- Chỉ bốn tài liệu thay đổi. Không tạo báo cáo review/plans ngoài danh sách đầu ra được cho phép.

## [2026-10-30] Codex — Blog đợt1 danh sách (plan26)

**Đã xong**
- Danh sách Blog mới: cover/fallback, search300ms/filterstatus, Badge/category legacy/date, icon actions, skeleton/empty/pagination; xác nhận xóa nêu tên bài và Toast thành công/lỗi.
- Kho demo v2 đọc admin_blog cũ, giữ backup, không giả lưu khi storage hỏng/đầy. Không có posts/Admin upload controller nên không gọi API giả; 8 yêu cầu BE trong BE-YEU-CAU-FE.md.
- Nút thêm/sửa sang màn compose trên route /admin/blog bằng query; giữ form demo văn bản cũ khỏi modal. Draft giữ compose, Published về list. Preview văn bản React escape, không HTML không sạch.
- Notice Blog một info; action cùng hàng desktop/xuống mobile. Ui props thêm đều optional, không đổi auth/routes/BE/deps.
- Build/lint qua nhóm, 0 lỗi (1 warning AuthContext có sẵn). 16 kiểm tra Blog và55 kiểm tra cũ PASS. Docs/tracker/design/plans cập nhật.

**Đang dở**
- Đúng phạm vi chỉ Việc1+6. Việc2 editor2 cột/toolbar/excerpt/cover/unsaved warning chưa xong; form hiện tại tối giản để giữ thao tác demo. Việc3 ảnh/HTML preview và Việc5 gallery sang đợt3/4.
- API posts/detail/mutations, upload, homepage-images và public chưa có; Category/Excerpt/Slug/ThumbnailAlt chưa thuộc entity hiện tại.
- Chưa có browser tool để ảnh/keyboard/viewport1440/1024/390; không coi SSR là QA tương tác.

**Việc tiếp theo**
1. Blog đợt2: editor 2 cột, title/excerpt theo BE chốt, không chèn hình.
2. Toolbar contentEditable/validate/focus/unsaved warning.
3. Save/load/404/error và trạng thái gửi đầy đủ; khi BE có API thật mới nối, rồi đợt3 ảnh+HTML preview.

**Bẫy cần biết**
- Không thêm Tiptap/DOMPurify lúc này vì convention cấm dependencies. Preview đợt1 là plain text React escape; sanitizer allowlist phải làm/kiểm tra trước HTML đợt3.
- Danh mục legacy chỉ demo, form ẩn, không gửi field giả lên BE. Chưa upload: không dùng endpoint Teacher thay Admin.
- Không reset seed khi storage lỗi; admin_blog_v2 chỉ ghi sau mutation và giữ admin_blog cũ.
- ConfirmDialog onFailure Blog đóng trước rồi toast để không bị native modal che; các callers cũ giữ lỗi inline mặc định.

---
## [2026-10-30] Codex — Dashboard/Cài đặt, plan 25

**Đã xong**
- QuickActions flex trái/gap12/nút40/icon SVG, dưới640 một cột; giữ đúng ba đích action=create. KPI một Link/thẻ, grid4/2/1, không lồng Card/StatBlock. Recent courses một SectionCard, ghost link và Badge neutral.
- Gộp hai banner demo/minh họa thành một Notice info; main padding-top24. Sửa skip-link clipping khi ẩn để tránh lộ viền ở góc, vẫn hiện khi Tab.
- Settings dùng hai SectionCard đồng bộ, heading18/600/gap16, input44/radius10/placeholder, disabled không nhạt cả form; footer cùng đáy, password help/match, dirty save. Retry trong Notice lỗi thực; demo không có lỗi đăng nhập đỏ giả trong Settings.
- Shared composition/style ở Ui/QuickActions, SectionCard, AdminPanels.css; token bổ sung chỉ Admin. Không sửa BE/API/route/auth/services/deps hoặc vùng khác.
- Build/lint qua từng nhóm, 0 lỗi (1 warning AuthContext có sẵn); 28 kiểm tra UI +27 API/session cũ PASS, 12 assertions SSR mục tiêu đạt. Docs/tracker cập nhật.

**Đang dở**
- Không có browser tool nên chưa chụp/đo viewport thực tế. Nguồn skip-link xác định từ code; chưa xác nhận trên ảnh người dùng.
- Việc6 mới có tiêu đề NHỊP, không có nội dung để triển khai. Các bảng/trang khác còn cần EmptyState/thông báo demo trung tính; không đánh F3-A.1 toàn bộ xong.

**Việc tiếp theo**
1. Khóa học mẫu F3-A.2: toolbar/skeleton/badge/icon action/ConfirmDialog.
2. Áp dụng trạng thái demo/rỗng/lỗi và toast mutation cho các bảng/trang còn lại.
3. Khi browser host sẵn sàng: QA tương tác/ảnh ở1440/1024/390, gồm dirty form/password/retry, link/keyboard/skip-link.

**Bẫy cần biết**
- Dashboard còn dữ liệu minh họa, không có API mới. Không sửa Dashboard.css vì Reports còn dùng class cũ; composition mới dùng AdminPanels.css.
- Padding20 KPI và radius10/12 là yêu cầu cụ thể được token hóa; khoảng cách còn lại thang4/8. Nút nhanh40, controls/form44.
- Không xóa skip-link, chỉ ẩn an toàn khi chưa focus. Không đổi route/logic auth để sửa UI.
- PowerShell dùng npm.cmd. Warning Fast Refresh AuthContext vẫn ngoài phạm vi, không suppress.

---
## [2026-10-30] Codex — FE Admin UI, đợt 1 F2 (plan 24)

**Đã xong**
- Tạo token scoped --admin-* trong Components/Ui/AdminTokens.css; primary xanh/disabled xám/danger đúng ngữ cảnh. Adapter Button/FormField/Tag nền, không đổi token hoặc UI Public/Teacher/Student.
- Bộ SVG thống nhất; Button 4 biến thể/loading/icon; FormField help/error/aria/hiện-ẩn mật khẩu; Notice, EmptyState, TableSkeleton, Badge, Pagination, ToastProvider và ConfirmDialog/native Dialog.
- Các page Admin đổi import Button/FormField sang adapter (không đổi API/validation nghiệp vụ). Feedback/Pager tái dùng Notice/Pagination; toast foundation chưa gắn mọi mutation.
- Sidebar chia 5 nhóm, drawer mobile, focus/Escape/native dialog; header tên/email/logout từ context cũ; không sửa auth/routes/BE.
- Build/lint qua từng nhóm, không lỗi; lint giữ 1 warning Fast Refresh AuthContext có sẵn. 28 kiểm tra UI SSR/contrast và 27 kiểm tra API/session/render cũ PASS.
- Tạo ADMIN-FE-TRACKER, DESIGN-SYSTEM; sửa tài liệu hiện trạng API/demo, token/đường dẫn. Tài liệu đồ án cũ thêm nhãn lịch sử, không viết lại lịch sử bàn giao.

**Đang dở**
- Đúng phạm vi: lần này chỉ đợt 1. Thông báo demo bị trùng, mẫu Khóa học, form Cài đặt thuộc đợt 2; chưa đánh xong.
- Không có ảnh trước/sau: cua_repl báo native pipe và browser access host unavailable. Chưa QA hình ảnh/keyboard ở 1440/1024/390.

**Việc tiếp theo**
1. F3-A.1: gom demo/chưa token thành một info + nút đăng nhập, EmptyState trung tính; lỗi mạng/server thật có thử lại.
2. F3-A.2: mẫu Khóa học với toolbar/search/skeleton/badge/icon action/ConfirmDialog/409.
3. F3-A.3: Cài đặt có dirty form, nhãn/khoảng cách, match mật khẩu khi gõ, ghi chú logo.

**Bẫy cần biết**
- Không sửa backend/API/auth/route, không thêm thư viện. Token UI ở Admin, không đổi global Button đang dùng đỏ ở vùng khác.
- ConfirmDialog onConfirm phải reject khi server lỗi, không nuốt lỗi rồi đóng. Đợt 2/3 mới thay các window.confirm và gắn toast mutation.
- Native dialog giữ trong DOM Admin để kế thừa token; menu tự đóng khi chọn route hoặc về viewport desktop. Hạ tầng chưa có DB thì chỉ kiểm tra FE, không khởi động BE auto migrate/seed.
- Một warning AuthContext ngoài phạm vi không được suppress hoặc sửa auth để làm số warning bằng 0.

**Cần người khác làm / chờ**
- F3-B Public thuộc Hoàng theo ownership, ghi cả 6 đề xuất ⏸ trong ADMIN-FE-TRACKER; không sửa trang chủ.
- Cần browser host để chụp trước/sau và QA tương tác; cần DB cho E2E nghiệp vụ sau.

---
## [2026-10-30] Codex — FE Admin theo API hiện có (plan 23)

**Đã xong**
- Thêm Giáo viên, Học viên, Lớp học, Đơn giáo viên, Cài đặt; menu/title/route tương ứng. /admin/users redirect sang Students.
- Nối API thật cho Khóa học/Phòng/Học phí, CRUD/reset/lock, lịch tuần lớp, ghi danh/rút, duyệt đơn, biên lai và in, cấu hình trung tâm/đổi mật khẩu cập nhật token.
- AuthContext thêm loginApi và token trong session hiện có, giữ đăng nhập demo; Login mặc định gọi BE, checkbox demo khi chưa có DB. Vite proxy /api và /uploads chỉ môi trường dev, không sửa CORS BE.
- Dashboard có 3 lối tắt action=create; Dashboard/Blog/Reports vẫn minh họa và có nhãn. CSS Admin hỗ trợ sidebar mobile và bảng cuộn.
- Sửa tối thiểu 6 lỗi typecheck baseline (import/export/type path). Lint PASS (1 warning baseline), typecheck/build PASS. Script scripts/verify-admin.mjs: 27/27 PASS.
- Hướng dẫn chạy và giới hạn trong docs/admin/FE-ADMIN.md; implementation/review reports plan 23.

**Đang dở**
- Chưa kiểm thử trình duyệt thật: native pipe/browser host của cua_repl không kết nối được. Chưa E2E SQL Server do DB chưa sẵn sàng; không khởi động BE để tránh auto migration/seed.
- Dashboard/Blog/Reports thật chờ BE; email update/logo upload chưa có API nên không làm thao tác giả.

**Việc tiếp theo**
- Khi DB sẵn sàng: npm.cmd run dev tại app/frontend, đăng nhập thật và thử CRUD, 409, token hết hạn, đổi mật khẩu, ghi danh/thu tiền/in.
- BE đợt 2 tiếp tục plan 22. Khi có API Dashboard/Blog/Reports thì nối phần FE còn lại.

**Bẫy cần biết**
- Dùng npm.cmd nếu PowerShell chặn npm.ps1. Tài khoản demo admin@demo.com / 123456 chỉ mở UI, không có token API nên không tải/lưu dữ liệu thật.
- Production cần reverse proxy /api, /uploads hoặc VITE_API_URL + CORS; Vite proxy không đi vào bản build.
- Token đổi mật khẩu được BE cấp lại; không dùng token cũ. Email update ở GV/HV vẫn không được BE nhận.
- Phòng gắn lịch lớp; đã bỏ phân bổ phòng theo khóa mock khỏi trang Rooms.

**Cần người khác làm / chờ**
- Chuẩn bị DB theo docs/admin/DB-CAN-LAM.md; không tự tạo/sửa migration trong đợt FE.
- Người giữ auth/Student lưu ý thay đổi chung trong plan 23; bốn file Student chỉ sửa import, không đổi nghiệp vụ.

---
## [2026-10-30] Codex — Admin, đợt 1 học phí (plan 20)

**Đã xong**
- Tạo tracker đối chiếu đủ 56 task của ADMIN-SPEC; không sửa spec người dùng đã cung cấp.
- GET payments + tìm tên/mã không dấu, POST thu đủ bằng giá snapshot, GET biên lai; GET students/{id}/payments + totalPaid; GET classes/available + giá.
- Thêm Total alias vào PagedResult, giữ field cũ. API doc và EnglishCenter.Api.http khớp endpoint mới.
- Build sau từng task và cuối đợt: 0 warning, 0 error. 24 kiểm tra console tạm PASS, có EF ToQueryString; không khởi động API/kết nối DB. Tự review ghi reports/20-be-admin-hoc-phi-review.md.

**Đang dở**
- 6.3.1 ⏸ phần phiếu học phí 0: DB constraint Amount > 0; thu dương đã có code.
- 6.4.1 ⏸ phần họ tên admin: User chưa có trường tên; createdByName tạm bằng email, doc nói rõ.
- 4.5.1: classes/available đã xong; route ghi danh chuẩn chưa thêm. B3 khác giữ trong tracker để đợt 5 xử lý.

**Việc tiếp theo**
1. Plan 22: GET dashboard/kpis (Studying, Upcoming+Ongoing, doanh thu PaidDate trong tháng).
2. Plan 22: revenue-by-month và new-students-by-month, đủ số tháng liên tục và điền 0.
3. Plan 22: today-classes theo ClassSchedule DayOfWeek 1–7 và almost-full-classes.

**Bẫy cần biết**
- Không tạo/sửa migration hoặc Entities/model; không chạy dotnet ef database update hay API.
- NuGet.Config ngoài sandbox làm build thường bị từ chối; build được cấp quyền ngoài sandbox đã xanh.
- Không có project test nên chưa chạy dotnet test. ToQueryString không kiểm chứng thực thi SQL hoặc race trên DB.
- AppTime dùng giờ máy chủ, cần cấu hình giờ Việt Nam. Validation DTO vẫn ProblemDetails (B3.f đợt 5).
- Form thu tiền dùng ghi danh của HV chưa thu; classes/available dành cho ghi danh mới. Không POST amount, không PUT/DELETE phiếu.

**Cần người khác làm / chờ**
- Người phụ trách DB chốt phiếu miễn phí và bổ sung tên người lập theo docs/admin/DB-CAN-LAM.md; chuẩn bị SQL Server để kiểm thử 401/403, duplicate đồng thời và tìm tên không dấu.
- Nhóm Teacher lưu ý PagedResult chỉ bổ sung total, vẫn giữ totalItems/totalPages.

---

**Đầu buổi:** đọc khối mới nhất, rồi bảng trạng thái trong `plans/README.md`.
**Cuối buổi:** chạy `/handoff` (hoặc tự viết theo mẫu dưới). Khối **mới nhất ở trên cùng**.

Lịch sử bàn giao cũ (giai đoạn chỉ có FE, 08/2026): `docs/do-an/5-Tong-quan-tien-do.md`.

---

## [2026-10-29] Dựng lại cấu trúc repo — Chung

**Đã xong**
- Gộp FE (`english-center-website`) và BE (`english-center-backend`) vào một repo: `app/frontend/`, `app/backend/`.
- Thêm lớp harness `.claude/` (context, skills `/plan` `/implement` `/validate` `/review` `/handoff`, agent `code-reviewer`, hooks).
- Gom tài liệu: `docs/api/` (hợp đồng API), `docs/conventions/`, `docs/do-an/` (báo cáo đồ án). Dữ liệu JSON cũ chuyển sang `docs/do-an/du-lieu-cu/`.
- Viết `docs/api/ADMIN_API.md` (tổng hợp từ code), spec `STUDENT_API.md`, `PUBLIC_API.md`.
- Lập backlog `plans/00`–`91`.
- **Không sửa logic code** FE hay BE. Chỉ di chuyển thư mục, thêm tài liệu và file README giữ chỗ.

**Việc tiếp theo** (theo thứ tự)
- `00` Duy: tạo + commit migration `TeacherFeatures` (chưa có thì API không chạy được).
- `02` Nam: sửa 6 lỗi typecheck ở `student/Course` (đang chặn hook Stop).
- `01` cả nhóm chốt cách nối API (CORS + `apiClient` bằng `fetch`).
- Điền người giữ vùng **Admin** trong `.claude/context/ownership.md` và `plans/README.md`.

**Bẫy cần biết**
- Backend chưa bật CORS. Đăng nhập FE vẫn là mock.
- Lỗi validate DTO trả ProblemDetails `{ errors }`, không phải `{ message }`.
- Hook trong `.claude/settings.json` viết cho **Windows** (`%CLAUDE_PROJECT_DIR%`). Máy macOS/Linux xem `.claude/settings.macos-linux.json`.

---

## Mẫu

```markdown
## [yyyy-mm-dd] <Tên> — <Vùng>

**Đã xong**
- ...

**Đang dở**
- ...

**Việc tiếp theo**
- ...

**Bẫy cần biết**
- ...

**Cần người khác làm / chờ**
- ...
```
