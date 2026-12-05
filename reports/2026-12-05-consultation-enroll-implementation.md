# Yêu cầu tư vấn: "Xóa" = khách không phù hợp · "Ghi danh" từ yêu cầu — báo cáo implement

Ngày 05/12/2026 · Hoàng (Admin) · nhánh `hoang-branch-admin`

## Bước 0 — Điều tra "tư vấn xong bấm Xóa thì người đó thành đã ghi danh"

Không tìm thấy đường code nào tạo ghi danh từ yêu cầu tư vấn:

- `DELETE api/admin/consultations/{id}` chỉ chạy `ExecuteDeleteAsync` trên đúng dòng `ConsultationRequests`. Không đụng Users, Enrollments, CourseRegistrations hay Payments.
- Form tư vấn public (`ConsultationForm` / `services/public/consultations.ts`) chỉ gọi `POST api/public/consultations`, tức chỉ ghi vào `ConsultationRequests`.
- DB không có trigger. Không service nào đọc `ConsultationRequests` để tạo Enrollment hay CourseRegistration.
- Lúc kiểm tra, DB thật có 0 Enrollments và 0 CourseRegistrations.
- Kiểm thử A (bên dưới) xác nhận: sau DELETE, số học viên / ghi danh / đăng ký giữ nguyên.

Khả năng cao là nhầm lẫn ở giao diện, có hai nguồn:

1. Hộp thoại public tên "Đăng ký khóa học" và báo "Đã gửi đăng ký!", dù thực chất chỉ là yêu cầu tư vấn.
2. Nhãn "Đã ghi danh" của lớp đã kết thúc (task trước) hiển thị ở hồ sơ lớp / học viên.

Vì vậy không có gì phải gỡ. Xóa vẫn chỉ xóa đúng dòng yêu cầu.

## Thay đổi

**A) Xóa**
- Logic không đổi, chỉ thêm comment ghi rõ là chỉ xóa đúng dòng đó.
- Câu xác nhận đổi thành: "Khách không phù hợp: xóa vĩnh viễn yêu cầu và thông tin liên hệ này. Không tạo tài khoản, không ghi danh."

**B) Ghi danh — Backend**

`Controllers/Admin/ConsultationsController.cs`
- `GET {id}/enroll-options` trả về:
  - `consultation`
  - `course`: lấy theo `CourseSlug`; `null` nếu khóa đã xóa, lưu trữ hoặc ẩn.
  - `matchedStudent`: học viên trùng email, hoặc trùng SĐT sau khi chuẩn hóa `+84` → `0`; kèm `matchedBy`.
  - `classes`: lớp còn mở (chưa xóa, chưa kết thúc, chưa đầy), kèm lịch, giáo viên, sĩ số và học phí.
- `POST {id}/enroll { classId, studentId?, tempPassword?, extraDiscountAmount?, discountNote? }`:
  - Ghi danh qua `EnrollmentService.EnrollAsync`. Service này **không sửa**.
  - Thành công: xóa yêu cầu và trả `201 { studentId, studentCode, enrollmentId, created, message }`.
  - Lỗi: trả `{message}` kèm mã của service (400/404/409).

`Controllers/Admin/AdminStudentAccounts.cs` (mới)
- Hàm tạo tài khoản học viên dùng chung cho `POST api/admin/students` và luồng Ghi danh.
- Luật: email không trùng ở mọi vai trò, mã `HVxxxx` tự sinh, mật khẩu tạm ≥ 8 ký tự.
- Có `NormalizePhone`.

`Dtos/Admin/ConsultationEnrollRequest.cs` (mới)

**B) Ghi danh — Frontend**

`pages/admin/Consultations/Consultations.tsx`
- Mỗi dòng có nút **Ghi danh** (primary) đứng trước **Xóa**.
- Hộp thoại `EnrollDialog` dùng Dialog, FormField, Button, Notice, Badge. Nội dung:
  - Thông tin liên hệ.
  - "Học viên đã có tài khoản" (mã, tên, khớp email/SĐT, trạng thái) hoặc "Chưa có tài khoản" kèm ô mật khẩu tạm.
  - Chọn lớp, ưu đãi riêng và lý do.
- Thành công: tải lại danh sách, gọi `notifyCoursesChanged()`, hiện toast.
- Thêm `Consultations.css` (mới) để 2 nút luôn cùng một hàng.
- Sửa giao diện bảng (Hoàng báo các cột dính sát nhau): trang chưa import `../admin-shared.css`, nên `.admin-table` không có padding và đường kẻ. Đã thêm import. Bảng có `min-width: 980px`; màn hẹp thì cuộn ngang thay vì bóp cột.

**Docs:** cập nhật `docs/api/CONSULTATIONS.md`: ngữ nghĩa Xóa, 2 endpoint mới, bảng mã lỗi và cách đảm bảo nguyên tử.

## Khác với đề bài (cần Hoàng xác nhận)

1. **"Một transaction duy nhất".**
   - Không làm được nếu không sửa `EnrollmentService`: `EnrollAsync` tự mở transaction Serializable, và EF Core ném lỗi nếu đã có transaction bên ngoài, kể cả TransactionScope.
   - Cách đã làm:
     - Kiểm tra trước mọi thứ có thể kiểm tra: khóa, lớp thuộc khóa, lớp kết thúc hoặc đầy, mật khẩu, email/SĐT đã có tài khoản.
     - Sau đó mới tạo tài khoản. Nếu ghi danh thất bại thì **xóa bù** tài khoản vừa tạo.
   - Kết quả: không để lại tài khoản mồ côi và yêu cầu tư vấn được giữ nguyên. Đã kiểm thử bằng trigger chặn insert tạm thời trên DB thử.
   - Rủi ro còn lại: tiến trình API chết đúng giữa bước tạo tài khoản và bước ghi danh. Khi đó chỉ còn một tài khoản chưa ghi danh, Admin xóa được ở trang Học viên.
2. **Thêm trường `tempPassword`.** POST students bắt buộc Admin đặt mật khẩu tạm (≥ 8 ký tự), hệ thống không có mật khẩu mặc định. Vì vậy body của enroll có thêm trường này, chỉ bắt buộc khi tạo tài khoản mới.
3. **Đề bài bị cắt ở "Học viên đã có…"**, nên phần sau là tự suy ra:
   - Khi đã khớp tài khoản: hiện Notice "Học viên đã có tài khoản" và ghi danh vào tài khoản đó.
   - Nếu cố tạo tài khoản mới trùng email/SĐT thì API trả 409.
   - Yêu cầu không có email thì trả 400 và hướng dẫn tạo ở trang Học viên.

## Sửa sau phản hồi: dùng lớp khách đã chọn

Hoàng góp ý: khách đã chọn lớp ở trang chi tiết khóa, nên phiếu Ghi danh không được bắt chọn lại. Các ô ưu đãi và lý do cũng thừa.

- **Lưu lớp khách chọn.** Migration `20261205091418_ConsultationClassChoice` thêm `ConsultationRequests.ClassId` và `ClassName`, cả hai nullable và không có khóa ngoại.
- **Public:**
  - `POST api/public/consultations` nhận thêm `classId` (tùy chọn). Server kiểm tra lớp thuộc đúng khóa, chưa xóa và chưa kết thúc; sai thì trả 400. Tên lớp lấy từ DB.
  - `CourseDetail` truyền lớp vào `ConsultationDialog` → `ConsultationForm`. Form hiện ô "Lớp đăng ký" chỉ đọc và gửi kèm `classId`.
- **Admin:**
  - Danh sách trả và tìm theo `className`; cột đổi tên thành "Khóa học / Lớp".
  - Phiếu Ghi danh hiện lớp khách chọn ở dạng chỉ đọc (lịch, giáo viên, thời gian, sĩ số, học phí). Đã bỏ ô chọn lớp, ô ưu đãi và lý do.
  - Ô chọn lớp chỉ hiện khi yêu cầu chưa có lớp (form trang chủ, yêu cầu cũ) hoặc lớp đã chọn đã đầy, đã kết thúc hoặc đã bị xóa.
- **Kiểm thử:**
  - API: 10/10 PASS (lớp sai hoặc lớp khóa khác → 400; lưu đúng `ClassId`/`ClassName`; danh sách và tìm kiếm; ghi danh đúng lớp).
  - UI: khách bấm "Đăng ký" lớp Ms Hà → gửi → admin mở phiếu thấy lớp Ms Hà, không có ô chọn lớp hay ưu đãi → Ghi danh → toast "Đã tạo tài khoản HV0012 và ghi danh vào lớp Ms Hà". Yêu cầu không có lớp vẫn hiện ô chọn lớp.

## Sửa lần 2: bỏ hẳn chọn lớp

Hoàng góp ý: khách đã chọn khóa và lớp khi gửi form, nên phiếu chỉ hiển thị thông tin khách đăng ký. Admin không được chọn lớp trong bất kỳ trường hợp nào.

- **Backend:**
  - `enroll-options` bỏ danh sách `classes`, trả `class` (lớp khách chọn) và `problem` (lý do không ghi danh được, hoặc null).
  - `POST enroll` bỏ `ClassId` khỏi DTO và luôn ghi danh vào `ConsultationRequests.ClassId`.
  - Lỗi: chưa chọn lớp → 400; lớp đã xóa → 404; lớp đã kết thúc, đầy hoặc thuộc khóa khác → 409. Mọi kiểm tra chạy trước khi tạo tài khoản.
- **FE:** phiếu chỉ còn họ tên, SĐT, email, "Khóa học / Lớp" (vd "IELTS-BASIC · Lớp Ms Hà"), lịch học, giáo viên, thời gian, sĩ số, học phí, cùng phần tài khoản / mật khẩu tạm.
  - Không còn ô chọn lớp hay ưu đãi.
  - Có `problem` thì hiện "Không ghi danh được" kèm lý do và khóa nút Ghi danh.
- **Kiểm thử:**
  - API 6/6 PASS: client gửi `classId` khác vẫn vào đúng lớp khách chọn; chưa chọn lớp → 400; lớp đã xóa → 404; lớp đầy → 409. Không tạo tài khoản và giữ yêu cầu khi lỗi.
  - UI: khách đăng ký lớp Ms Hà → phiếu hiện đúng khóa/lớp → Ghi danh thành công. Yêu cầu chưa chọn lớp hiện cảnh báo và nút bị khóa.

## Ảnh hưởng vùng khác (báo Nam / Duy)

- `Controllers/Admin/StudentsController.cs` (`Create`) chuyển sang dùng `AdminStudentAccounts.CreateAsync`. Luật và thông báo giữ nguyên; đã bỏ hàm `NextCode()` không còn dùng.
- `EnrollmentService` **không sửa**.
- Đổi entity `ConsultationRequest` và `AppDbContext.Consultations.cs`, có migration mới `ConsultationClassChoice`. Người khác pull về rồi chạy API (tự áp migration) hoặc `dotnet ef database update`.
- Ghi danh từ tư vấn đi qua đúng luật chung, nên học viên mới thấy lớp ở cổng Học viên và giáo viên thấy học viên trong lớp như ghi danh bình thường.

## Kiểm tra

- `dotnet build`: 0 lỗi. Build ra thư mục tạm vì API của Hoàng đang giữ khóa `bin/`.
- FE: `npm run lint` (0 lỗi, chỉ 2 warning cũ), `npm run typecheck`, `npm run build` đều xanh.
- E2E API: **29/29 PASS** trên bản sao `EnglishCenterDb_Test` (cổng 5221), không đụng DB thật. Các ca:
  - Xóa không tạo gì.
  - enroll-options.
  - Thiếu hoặc ngắn mật khẩu, ưu đãi không có lý do → 400.
  - Ghi danh lỗi giữa chừng → không còn tài khoản mồ côi.
  - Tạo mới + ghi danh + ưu đãi → 201; SĐT chuẩn hóa; đăng nhập được bằng mật khẩu tạm.
  - Khớp học viên cũ theo SĐT `+84` → 201 `created:false`; cố tạo mới → 409.
  - Đã ghi danh lớp đó → 409 và giữ yêu cầu.
  - Lớp khác khóa → 400.
  - Khóa đã lưu trữ → `course:null` và 409.
  - `POST students` vẫn 201 / 409 như cũ.
- UI qua Chrome headless (1440px và 375px):
  - Mở hộp thoại; bấm Ghi danh khi thiếu mật khẩu thì báo lỗi tại ô.
  - Tạo mới thành công và hộp thoại đóng.
  - Học viên trùng SĐT hiện "Học viên đã có tài khoản" và toast "Đã ghi danh HV0004 vào lớp Ms Hà".
  - Hộp thoại vừa màn hình 375px.

## Kiểm thử thủ công

1. Chạy lại `chay-du-an.bat`. DB thật chưa có migration `ArchiveCourses` của task trước.
2. Gửi form tư vấn ở trang chủ, rồi vào Admin → Yêu cầu tư vấn:
   - Bấm **Xóa**, đọc câu xác nhận, xác nhận. Dòng mất; trang Học viên và Đăng ký khóa học không đổi.
   - Gửi lại yêu cầu, bấm **Ghi danh**, đặt mật khẩu tạm, chọn lớp, Ghi danh. Toast hiện mã HV; học viên đăng nhập được và thấy lớp.
   - Gửi yêu cầu bằng SĐT của một học viên có sẵn, bấm **Ghi danh**. Thấy "Học viên đã có tài khoản" và không có ô mật khẩu.

## Còn lại

- Có thể xóa: DB `EnglishCenterDb_Test` và file `F:\sql server\install\MSSQL17.MSSQLSERVER\MSSQL\Backup\EnglishCenterDb_for_test_2026-12-05.bak`.
- /review chưa chạy, đợi Hoàng yêu cầu.
