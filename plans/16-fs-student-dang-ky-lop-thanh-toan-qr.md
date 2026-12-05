# 16 — Học viên tự chọn lớp → thanh toán QR → được ghi danh (bỏ luồng "Đăng ký khóa học / Admin xếp lớp")

- **Loại:** plan
- **Vùng:** Student (Nam) + Admin + Public (Hoàng) + Services dùng chung
- **Người làm:** Hoàng
- **Phụ thuộc:** — (dùng lại mô phỏng QR đã có, xem `docs/api/QR-PAYMENT-SIM.md`)
- **Độ khó:** Cao (đổi luồng nghiệp vụ, chạm `EnrollmentService` / `PaymentService` dùng chung, gỡ một tính năng 2 vùng)

## Quyết định đã chốt (Hoàng duyệt 05/12/2026)

1. **Pending cũ: đề xuất A.**
   - Bước idempotent trong `Data/DatabaseBootstrapper.cs`: chỉ đổi `Status = "Pending"` sang `"Cancelled"` và log số dòng đã đổi.
   - Chạy mỗi lần khởi động đều an toàn. Không SQL tay, không migration.
2. **Thêm `GET api/student/enrollment-checkouts/eligibility`;** không đổi `GET api/student/courses/{id}/classes`.
   - Có `?courseId=` thì trả thêm `quotes[]` (số tiền do server tính cho từng lớp, kể cả lớp đang học tính theo buổi còn lại).
   - Hộp chọn lớp hiện đúng số tiền sẽ trả, không cần sửa endpoint của Nam.
3. **Transaction:**
   - `EnrollAndPayByQrAsync` mở transaction ngoài với `IsolationLevel.Serializable` (giống `EnrollAsync`) và khóa StudentLifecycle/ClassLifecycle.
   - `EnrollInCurrentTransactionAsync` kiểm tra có `CurrentTransaction` và isolation Serializable; sai thì `InvalidOperationException` (lỗi lập trình). Điều này được ghi rõ trong comment.
4. **Lớp đang học (Ongoing):**
   - Học viên tự mua dùng cùng công thức "tính theo buổi còn lại" như tùy chọn của Admin (`ProrateRemaining = true` khi lớp Ongoing).
   - Hộp chọn lớp và hộp QR hiện "Học phí tính theo X/Y buổi còn lại".
   - Số tiền luôn do server tính. Bước trả tính lại; lệch thì 409.
5. **Admin ghi danh thủ công luôn qua giới hạn đăng ký.**
   - Ghi trong `ADMIN_API.md` và ghi chú deprecated của `COURSE-REGISTRATIONS.md`.
   - Kiểm tra form ClassProfile / AccountProfile hiện nguyên câu 409.
6. **Chữ giao diện học viên** của hộp mới đặt trong `src/i18n/studentExtra.ts`, đủ VI và EN.
7. **Nhiều phiên QR:**
   - Tạo mã checkout (hoặc mã trả nợ) thì **mọi** mã đang chờ của cùng học viên, dù trả nợ hay checkout, đều thành `Cancelled`. Ghi trong `QR-PAYMENT-SIM.md`.
   - Hộp QR cũ thấy phiên bị `Cancelled` mà không phải do chính nó đóng: hiện câu rõ ràng "Mã này đã bị hủy vì bạn vừa tạo mã thanh toán khác" (`sx.qrReplaced`).
8. **Sau khi trả:** học viên mới phải có trong danh sách lớp và điểm danh của giáo viên. Chỉ kiểm thử, không sửa code Teacher.

## Mục tiêu

Học viên tự chọn **một lớp** của khóa, quét mã QR (mô phỏng) và trả **đủ** học phí. Ghi danh và phiếu thu chỉ được tạo **cùng lúc, trong một transaction**, đúng lúc "ngân hàng" xác nhận chuyển khoản. Nếu mã QR hết hạn, bị đóng hoặc tiền bị từ chối, không có gì được tạo. Admin thấy thông báo "HVxxxx Họ tên đã thanh toán … cho lớp … (khóa …)".

Gỡ luồng cũ "Học viên gửi yêu cầu Pending → Admin xếp lớp" ở cả Student lẫn Admin. Bảng `CourseRegistrations` được giữ lại để làm lịch sử.

## Phạm vi

**Trong phạm vi**
- **Học viên:**
  - Hộp chọn lớp: danh sách lớp, lớp trùng lịch bị khóa kèm lý do, câu báo giới hạn đăng ký.
  - Nút **Thanh toán** tạo phiên QR cho đúng lớp đó và hiện hộp QR có sẵn: 30 giây, mô phỏng quét, tạo mã mới, hỏi trạng thái mỗi 2 giây.
- **Ngân hàng giả lập** `/thanh-toan-qr/{token}`: hiện lớp, khóa, số tiền và trạng thái lỗi.
- **Service:** `PaymentService.EnrollAndPayByQrAsync` ghi danh rồi ghi phiếu thu Confirmed trong **một** transaction Serializable, có khóa StudentLifecycle/ClassLifecycle.
- **Thông báo Admin:** chuông hiện ai trả bao nhiêu cho lớp nào. Bấm vào mở trang Học phí, tab Biên lai, lọc đúng số biên lai.
- **Gỡ luồng cũ:**
  - API student `course-registrations`, API admin `course-registrations`.
  - Trang Admin Đăng ký khóa học: route, menu, tiêu đề, key thông báo.
  - Hộp đăng ký cũ và mục "Chờ xếp lớp" của học viên.
  - Phần Pending trong `EnrollmentService`.
- Docs: STUDENT_API, ADMIN_API, QR-PAYMENT-SIM, NOTIFICATIONS; COURSE-REGISTRATIONS đánh dấu deprecated. Thêm request vào `Student.http` và `Admin.http`.

**Ngoài phạm vi**
- Không đổi luồng QR trả nợ ở trang Học phí.
- Admin ghi danh thủ công từ hồ sơ học viên hoặc lớp: giữ nguyên.
- Không đổi Ghi danh từ Yêu cầu tư vấn.
- Không nối ngân hàng thật, không trả một phần, không tính học phí theo buổi còn lại.
- Không xóa bảng hay entity `CourseRegistration`.

## Đọc trước khi làm

- `.claude/context/backend.md`, `frontend.md`, `data-model.md`, `datetime.md`, `ownership.md`
- `docs/api/QR-PAYMENT-SIM.md`, `COURSE-REGISTRATIONS.md`, `NOTIFICATIONS.md`, `STUDENT_API.md`

| File (dòng) | Vì sao đọc |
|---|---|
| `Services/EnrollmentService.cs` L63–89 | `RegistrationLimitErrorAsync`: cộng thêm Pending, sẽ gỡ |
| `Services/EnrollmentService.cs` L128–163 | `CheckAsync`: luật trùng lịch, đầy, đang học khóa |
| `Services/EnrollmentService.cs` L166–257 | `EnrollAsync`: tự mở transaction Serializable, có nhánh Pending → Assigned |
| `Services/PaymentService.cs` L67–83 | `SaveWithReceiptAsync`: số biên lai, thử lại khi trùng |
| `Services/PaymentService.cs` L187–215 | `PayByQrAsync`: mẫu phiếu QR |
| `Services/QrPaymentSimulator.cs` (toàn bộ) | Phiên QR trong bộ nhớ: `Create`, `Get`, `BeginPay`, `EndPay` |
| `Controllers/Public/QrPaymentsController.cs` | GET thông tin và POST pay của "ngân hàng" |
| `Controllers/Student/TuitionController.cs` L116–157 | `qr-sessions` (tạo, xem, hủy) và `ToQrDto` |
| `Controllers/Student/CoursesController.cs` L192–243 | `GET courses/{courseId}/classes`, dùng lại |
| `Controllers/Student/CourseRegistrationsController.cs` | Gỡ |
| `Controllers/Student/EnrollmentsController.cs` L88–93 | POST trả 403, giữ |
| `Controllers/Admin/CourseRegistrationsController.cs` | Gỡ |
| `Controllers/Admin/NotificationsController.cs` L22–57 | Đếm và lịch sử |
| `Services/NotificationService.cs` L68–100 | Sync các mục admin |
| `Dtos/Common/NotificationCountsResponse.cs` | `NotificationHistoryItem` |
| FE `pages/student/Course/Course.tsx` L44–45, L122–127, L143–149 | Pending, mục "Chờ xếp lớp", hộp đăng ký |
| FE `pages/student/Course/Components/CourseRegistrationDialog.tsx` | Gỡ |
| FE `pages/student/Tuition/Components/QrPaymentDialog.tsx` | Dùng lại |
| FE `pages/QrPaymentSim.tsx` | Trang ngân hàng giả lập |
| FE `components/layout/useNotifications.ts` L18, L23, L122–129 | Key admin, đường dẫn lịch sử |
| FE `pages/admin/Layout/AdminLayout.tsx` L16–20 | Chữ thông báo admin |
| FE `data/AdminData/sidebarMenuItems.ts` L12, `pageTitles.ts` L4, `routes.tsx` L122 | Menu, tiêu đề, route của trang bị gỡ |
| FE `services/admin/useAdminApi.ts` L18, L39 | Regex tải lại theo đường dẫn |
| FE `services/student/useStudentApi.ts` L92, L723, L763 | Regex tải lại, `useStudentCourseClasses` |

## Thiết kế

### 1. Vì sao KHÔNG cần migration

- Phiên QR vẫn chỉ nằm trong bộ nhớ (`QrPaymentSimulator`, singleton, sống 30 giây). Chỉ thêm field trong class C#.
- Phiếu thu dùng các cột sẵn có: `Method = Transfer`, `TransferRef = QR-HDxxxxxx`, `ConfirmedByUserId = null`, `ReceiptNo` theo `Codes.NextReceiptNoAsync`.
- Thông báo Admin: `Notifications.Detail` (300 ký tự) đã đủ chứa câu "HVxxxx … lớp … (khóa)". Đường dẫn khi bấm được **suy ra lúc đọc** từ `DedupeKey` (`…:qr-payments:qrpay:{paymentId}`), không lưu cột mới.
- `CourseRegistrations` giữ nguyên bảng, chỉ thôi ghi.

### 2. Shared services: đổi tối thiểu, không đổi hành vi với caller cũ

**`EnrollmentService`**
- Tách phần thân `EnrollAsync` thành `internal async Task<(EnrollmentResult Result, Enrollment? Entity)> EnrollInCurrentTransactionAsync(int studentId, int classId, EnrollOptions options)`.
  - Hàm này giả định **caller đã mở transaction Serializable**.
  - Bên trong: khóa StudentLifecycle → kiểm tra lại học viên → khóa ClassLifecycle → luật → `Add` → `SaveChangesAsync`. **Không** commit.
- `EnrollAsync(studentId, classId, options)` = mở transaction Serializable → gọi hàm trên → commit. Giữ nguyên `catch (DbUpdateException)` → 409 như hiện tại.
  - Ba caller không đổi chữ ký: Admin `ClassesController` L380, `StudentsController` L291, `ConsultationsController` L180.
- **Gỡ 1 — `courseRegistrationId` và nhánh Pending → Assigned** (L187–192, L197–203, L238–243).
  - Caller duy nhất truyền `courseRegistrationId` là `/assign`, sẽ bị gỡ.
  - Ghi danh thủ công khớp một Pending không còn đổi Pending sang Assigned. Từ nay **luôn** qua giới hạn đăng ký, vì không còn yêu cầu nào "đã được tính trước".
- **Gỡ 2 — phần Pending trong `RegistrationLimitErrorAsync`** (L69–72) cùng tham số `excludeRegistrationId`.
  - Không còn yêu cầu chờ nào chiếm suất, nên chỉ đếm khóa Active/OnHold chưa kết thúc.
  - Câu lỗi đổi "đang học hoặc chờ xếp lớp N khóa" thành "đang học N khóa".
- Thêm `public async Task<TuitionQuote?> QuoteForClassAsync(int classId)`: cùng công thức như trong `EnrollAsync` (học phí đủ, giảm % theo khóa, không ưu đãi riêng).
  - Endpoint checkout dùng hàm này nên số tiền trên mã QR **trùng** số `FinalTuitionFee` được ghi.
- Giữ nguyên `WithdrawAsync` L285–286 (đổi yêu cầu Assigned cũ sang Cancelled): chỉ đụng dữ liệu cũ, vô hại.

**`PaymentService`**
- Constructor nhận thêm `EnrollmentService`. Cả hai đều Scoped, DI tự resolve; không nơi nào `new PaymentService(...)`.
- Thêm `EnrollAndPayByQrAsync(int studentUserId, int studentId, int classId, decimal amount, string reference)`:
  1. `BeginTransactionAsync(Serializable)`.
  2. Kiểm tra học viên chưa xóa, chưa Dropped, **chưa khóa** (`IsLocked`). Kiểm tra lớp và khóa chưa lưu trữ, khóa đã công bố.
  3. `EnrollInCurrentTransactionAsync`: chạy lại mọi luật (sĩ số, trùng lịch, đang học khóa, đã ở lớp, giới hạn đăng ký).
  4. Nếu `enrollment.FinalTuitionFee != amount` → 409 "Học phí lớp vừa thay đổi, vui lòng tạo mã mới".
  5. Thêm Payment `Confirmed` với số tiền = `FinalTuitionFee`, `Method = Transfer`, `TransferRef = reference`, `ConfirmedByUserId = null`, `Note = "Đăng ký lớp + thanh toán qua mã QR (mô phỏng)"`, rồi `SaveWithReceiptAsync`.
  6. Commit. Trả `ReceiptNos` và `EnrollmentId`.
- Lỗi ở bất kỳ bước nào thì `return` trước commit; `await using` dispose sẽ **rollback** cả Enrollment lẫn Payment.
- Deadlock SQL 1205 hoặc lỗi DB → 409 "Có giao dịch khác cùng lúc, vui lòng thử lại". Không để lọt 500.
- Không đổi `PayByQrAsync` và các hàm cũ.

**`QrPaymentSimulator` / `QrSession`** (chỉ thêm)
- `QrSession` có thêm:
  - `Kind`: `"Tuition"` (mặc định, luồng cũ) hoặc `"Enrollment"`.
  - `ClassId?`, `ClassName`, `CourseName`, `Error?`.
- Trạng thái mới `Failed`, chỉ dùng cho `Kind = "Enrollment"`.
  - Ngân hàng trả nhưng luật chặn (lớp vừa đầy, trùng lịch, chạm giới hạn) → phiên thành `Failed` kèm `Error`.
  - Phiên kết thúc tại đó (không trả lại được), hộp QR của học viên hiện lỗi.
- `CreateEnrollment(studentId, studentUserId, classId, className, courseName, amount)`: vẫn "mỗi học viên một mã đang chờ", nên mã nợ cũ đang chờ sẽ bị hủy.
- Thêm `Fail(session, message)`.
- Luồng `Kind = "Tuition"` giữ nguyên: lỗi khi trả thì phiên vẫn `Waiting` như hiện nay.

**`NotificationService` (admin)**
- Bỏ khối `course-registrations` (L70–74).
- `qr-payments` Detail đổi thành `"{Code} {FullName} đã thanh toán {Amount:N0}đ cho lớp {ClassName} ({CourseName})"`, áp cho mọi phiếu QR.
  - Phiếu QR trả nợ cũng là phiếu của một lớp, nên câu vẫn đúng.
  - Dòng thông báo cũ đã sinh giữ Detail cũ, vì có DedupeKey.

### 3. API

| Method | URL | Body | Response | Lỗi |
|---|---|---|---|---|
| GET | `api/student/courses/{courseId}/classes` (đã có, **không đổi**) | — | `StudentClassOptionDto[]`: lịch, ngày, GV, `enrolled/maxStudents`, `finalTuition`, `isFull`, `conflict`, `alreadyInCourse`, `canEnroll`, `reason` | 404 khóa ẩn / lưu trữ |
| GET | `api/student/enrollment-checkouts/eligibility` (**mới**) | — | `{ message: string \| null }`: câu giới hạn đăng ký, null nếu được đăng ký | — |
| POST | `api/student/enrollment-checkouts` (**mới**) | `{ classId }` | `201 QrSession` + `{ kind:"Enrollment", classId, className, courseName }` | 400 classId sai · 404 lớp/khóa không tồn tại, đã xóa, ẩn · 409 lớp kết thúc, đầy, trùng lịch, đang học khóa, đã ở lớp, giới hạn đăng ký, học viên nghỉ/khóa, học phí ≤ 0 |
| GET | `api/student/tuition/qr-sessions/{token}` (đã có) | — | `QrSession` (thêm `kind`, `error`, `className`, `courseName`) | 404 không phải mã của mình |
| DELETE | `api/student/tuition/qr-sessions/{token}` (đã có) | — | 204 | 404 |
| GET | `api/public/qr-payments/{token}` (đã có) | — | Thêm `kind`, `error`. Kind Enrollment: `items = [{ className, courseName, amount }]` lấy từ lớp | 404 |
| POST | `api/public/qr-payments/{token}/pay` (đã có) | — | Kind Enrollment gọi `EnrollAndPayByQrAsync` → `200 { message, receiptNos }` | 410 hết hạn / hủy · 409 đã trả · 409 luật (phiên → Failed) |
| POST | `api/student/enrollments` | — | **Giữ 403**, đổi câu: "Học viên đăng ký lớp bằng cách thanh toán QR (enrollment-checkouts)" | 403 |
| GET | `api/admin/notifications` | — | Bỏ key `course-registrations`. `history[]` thêm `link?` | — |
| ✕ | `api/student/course-registrations` (GET/POST/DELETE), `api/admin/course-registrations` (GET, POST `{id}/assign`) | — | **Gỡ** → 404 | — |

**Quyền sở hữu**
- `StudentId` / `UserId` luôn lấy từ JWT qua `StudentControllerBase`; client chỉ gửi `classId`.
- GET/DELETE phiên vẫn kiểm `session.StudentId == StudentId`.
- Phiên chỉ giữ `ClassId` và `Amount` do server tính. Lúc trả, server không tin gì từ "ngân hàng" ngoài token.

**`NotificationHistoryItem`** (Dtos/Common, dùng chung 3 vai trò): thêm tham số cuối `string? Link = null`.
- Teacher và Student không truyền nên shape JSON chỉ có thêm `link: null`.
- Admin, với `qr-payments`: tách `paymentId` từ `DedupeKey` → tra `ReceiptNo` → `link = /admin/payments?tab=receipts&search={ReceiptNo}`. Trang Học phí đã đọc sẵn tham số `tab` và `search`.
- Lịch sử admin **lọc bỏ** dòng `Type = "course-registrations"` cũ, vì trang đó không còn.

### 4. Frontend

**Học viên** (`pages/student/Course`, vùng Nam)
- Nút "Đăng ký khóa học" mở `ClassCheckoutDialog.tsx` (mới), thay `CourseRegistrationDialog`:
  1. Tải song song `courses/{id}/classes` và `enrollment-checkouts/eligibility`.
  2. Có câu giới hạn → hiện `sx-error`, khóa cả danh sách.
  3. Chỉ liệt kê lớp `!isFull && status !== "Finished"`.
     - Mỗi lớp: lịch, ngày bắt đầu – kết thúc, GV, "còn X/Y chỗ" (`maxStudents - enrolled` / `maxStudents`), học phí.
     - Lớp có `conflict` hoặc `alreadyInCourse` bị khóa và hiện `reason`.
  4. Chọn đúng một lớp (radio) → nút **Thanh toán** → mở `QrPaymentDialog` ở chế độ checkout.
  5. Thành công: hộp QR báo "Thanh toán thành công" + số biên lai, tải lại "Khóa của tôi" (`reloadEnrollments`) và `notifyCoursesChanged`.
  6. Phiên `Failed`: hiện `error` và nút "Chọn lớp khác" (quay lại bước 3, tải lại danh sách).
- Gỡ trong `Course.tsx`: `useStudentQuery("course-registrations")`, mục "Khóa đã đăng ký — chờ xếp lớp" và nút hủy của nó. Gỡ CSS `.course-registration-pending*` trong `Course.css`.
- `QrPaymentDialog.tsx` thêm prop tùy chọn `checkout?: { classId; className; courseName; amount }`:
  - Có prop: POST `enrollment-checkouts { classId }`. Không có: POST `tuition/qr-sessions` như cũ, nên trang Học phí không đổi.
  - Xử lý thêm `status === "Failed"`: dừng hỏi trạng thái, hiện `session.error`.
- `services/student/useStudentApi.ts`: regex L92 và L723 bỏ `course-registrations`, thêm `enrollment-checkouts`.
- `i18n/studentExtra.ts`: thêm khóa VI/EN cho hộp chọn lớp và thanh toán; bỏ các khóa `sx.reg*` không còn dùng.
- `types/courseRegistration.ts`: xóa (chỉ hai chỗ bị gỡ dùng).

**Public** (vùng Hoàng): `pages/QrPaymentSim.tsx`
- Hiện nhãn "Đăng ký lớp" kèm lớp và khóa.
- Trạng thái `Failed`: hiện `error`, không cho bấm trả lại.

**Admin** (vùng Hoàng)
- Xóa `pages/admin/CourseRegistrations/`.
- Bỏ route `course-registrations` (`routes.tsx` L122 + lazy import), menu (`sidebarMenuItems.ts` L12), tiêu đề (`pageTitles.ts` L4), chữ thông báo (`AdminLayout.tsx` L16).
- Regex `useAdminApi.ts` L18, L39 bỏ `course-registrations`.
- `components/layout/useNotifications.ts`:
  - Bỏ key admin `course-registrations` (L18).
  - Lịch sử dùng `h.link ?? path` (L122–129).
  - Pop-up đỏ của `qr-payments`: nếu chỉ tăng 1 thì hiện Detail của thông báo mới nhất ("HV0012 … lớp …") thay câu chung.

### 5. Yêu cầu Pending cũ — đề xuất (cần Hoàng chốt)

Sau thay đổi này, Pending cũ không còn chỗ hiện, không chiếm suất, không được đếm. Chỉ còn ảnh hưởng: khóa có yêu cầu cũ không xóa hẳn được, chỉ lưu trữ (luật `hasHistory` có sẵn).

- **Đề xuất A (khuyến nghị):** trong `Data/DatabaseBootstrapper.RunAsync`, sau `MigrateAsync`, chạy một lệnh idempotent:
  `CourseRegistrations.Where(Status == "Pending").ExecuteUpdate(Status = "Cancelled")`.
  - Mỗi máy dev tự dọn khi chạy API, không cần SQL tay, không migration.
  - Chạy lại nhiều lần cũng không đổi gì.
  - Học viên không bị báo gì, vì thông báo `courses` chỉ dựa trên `Assigned`.
- **Đề xuất B:** để nguyên. Vô hại, nhưng dữ liệu "treo" mãi ở trạng thái Pending.

(Không dùng migration dữ liệu: đề bài yêu cầu không thêm migration nếu không bắt buộc.)

### 6. Rủi ro

- **Hai người trả cùng lúc cho lớp còn 1 chỗ:**
  - Cả hai chạy `EnrollAndPayByQrAsync` với Serializable + `ClassLifecycle` lock, nên người sau thấy đầy → 409, phiên `Failed`.
  - Không phiếu thu "mồ côi", vì Enrollment và Payment cùng một transaction.
- **Số biên lai trong Serializable:** `NextReceiptNoAsync` đọc số lớn nhất có thể gây deadlock khi thu cùng lúc với Admin.
  - `SaveWithReceiptAsync` chỉ bắt `DbUpdateException`; bổ sung bắt `SqlException 1205` → 409 "thử lại". Phiên chưa Paid, học viên tạo mã mới.
- **Giá khóa đổi trong 30 giây:** so `FinalTuitionFee` với `amount` của phiên; lệch thì 409.
- **Mã nợ đang mở bị hủy khi học viên mở checkout** (một mã chờ mỗi học viên): chấp nhận, ghi trong doc.
- **Đổi hành vi Admin ghi danh thủ công:** trước đây khớp Pending thì bỏ qua giới hạn; nay luôn kiểm. Ghi trong "Ảnh hưởng vùng khác" và trong doc.
- **Vùng Nam:** nhiều file Student bị sửa hoặc xóa (bên dưới). Làm theo đúng code style từng file, thay đổi tối thiểu.

## File ảnh hưởng

### Sửa (vùng Admin / Public — Hoàng)
- `Controllers/Admin/NotificationsController.cs`: bỏ đếm `course-registrations`, thêm `link` cho `qr-payments`, lọc lịch sử cũ.
- `Controllers/Public/QrPaymentsController.cs`: nhánh `Kind = Enrollment`, trạng thái `Failed`.
- FE: `routes.tsx` (dùng chung), `data/AdminData/sidebarMenuItems.ts`, `pageTitles.ts`, `pages/admin/Layout/AdminLayout.tsx`, `services/admin/useAdminApi.ts`, `components/layout/useNotifications.ts`, `pages/QrPaymentSim.tsx`.
- `Admin.http`.

### Xóa
- `Controllers/Admin/CourseRegistrationsController.cs`
- `Controllers/Student/CourseRegistrationsController.cs`
- `CourseRegistrations.http`
- `Services/CourseRegistrationQueries.cs` và `Dtos/Common/CourseRegistrationResponse.cs`: chỉ hai controller trên dùng.
- FE `pages/admin/CourseRegistrations/`
- FE `pages/student/Course/Components/CourseRegistrationDialog.tsx`
- FE `types/courseRegistration.ts`

### Tạo
- `Controllers/Student/EnrollmentCheckoutsController.cs`: `GET eligibility`, `POST` (kế thừa `StudentControllerBase`).
- `Dtos/StudentPortal/EnrollmentCheckoutRequest.cs`: `{ [Range(1, ∞)] ClassId }`.
- FE `pages/student/Course/Components/ClassCheckoutDialog.tsx` (+ CSS trong `StudentExtra.css` hoặc `Course.css`).
- `reports/2026-12-05-student-class-checkout-qr-implementation.md`.

### Ảnh hưởng vùng khác / file dùng chung (báo Nam)
- **Services dùng chung:**
  - `EnrollmentService.cs`: tách hàm, gỡ Pending, thêm `QuoteForClassAsync`.
  - `PaymentService.cs`: constructor + `EnrollAndPayByQrAsync`.
  - `QrPaymentSimulator.cs`: `Kind`, `Failed`, `CreateEnrollment`.
  - `NotificationService.cs`: bỏ `course-registrations`, đổi Detail của `qr-payments`.
- **Dtos/Common:** `NotificationCountsResponse.cs` (`Link` tùy chọn), xóa `CourseRegistrationResponse.cs`.
- **Data:** `DatabaseBootstrapper.cs` (chỉ khi chọn đề xuất A).
- **Student BE (Nam):**
  - Tạo `EnrollmentCheckoutsController.cs`, `EnrollmentCheckoutRequest.cs`; xóa `CourseRegistrationsController.cs`.
  - `EnrollmentsController.cs`: chỉ đổi câu 403.
  - `TuitionController.cs`: `ToQrDto` thêm `kind`, `error`, `className`, `courseName`.
  - `CoursesController.cs`: chỉ sửa comment L15 (luồng mới).
  - `Student.http`.
- **Student FE (Nam):**
  - `pages/student/Course/Course.tsx`, `Course.css`, `Components/ClassCheckoutDialog.tsx` (mới), xóa `CourseRegistrationDialog.tsx`.
  - `pages/student/Tuition/Components/QrPaymentDialog.tsx`: prop `checkout` + `Failed`.
  - `services/student/useStudentApi.ts`: regex.
  - `i18n/studentExtra.ts`.
  - `types/courseRegistration.ts`: xóa.
- **Hành vi Admin đổi:** ghi danh thủ công không còn đổi Pending sang Assigned, và luôn qua giới hạn đăng ký. Trang Đăng ký khóa học bị gỡ.
- **Không đổi:** vùng Teacher, migration, bảng `CourseRegistrations`.

## Các task theo thứ tự

### Task 1: Tách `EnrollmentService` và gỡ phần Pending
- [x] Tạo `EnrollInCurrentTransactionAsync` từ L169–243 (bỏ nhánh registration). `EnrollAsync` bọc transaction + commit + `catch DbUpdateException` như cũ.
- [x] `RegistrationLimitErrorAsync(int studentId)`: bỏ Pending và tham số, sửa câu lỗi.
- [x] Thêm `QuoteForClassAsync(classId)`: cùng công thức L219–223 với `options` mặc định.
- Mẫu: `EnrollAsync` hiện tại.
- Bẫy: thứ tự khóa phải giữ **StudentLifecycle trước ClassLifecycle**, giống mọi nơi khác, để tránh deadlock. `CheckAsync` phải chạy **sau** khi đã khóa.
- Kiểm tra: `dotnet build -o <scratchpad>/bebuild` (bin đang bị API giữ khóa).

### Task 2: `PaymentService.EnrollAndPayByQrAsync`
- [x] Constructor nhận `EnrollmentService`.
- [x] Làm đúng 6 bước ở mục 2. Bắt `SqlException 1205` / `DbUpdateException` → 409.
- Mẫu: `PayByQrAsync` L190–215.
- Kiểm tra: build.

### Task 3: Mở rộng `QrPaymentSimulator` + `QrPaymentsController` + `ToQrDto`
- [x] `Kind`, `ClassId`, `ClassName`, `CourseName`, `Error`, `Failed`, `CreateEnrollment`, `Fail`.
- [x] Public GET: lấy items theo kind. POST pay: kind Enrollment gọi `EnrollAndPayByQrAsync`; lỗi thì `qr.Fail` + trả mã lỗi.
- [x] `TuitionController.ToQrDto`: thêm trường. GET/DELETE giữ nguyên.
- Bẫy: `EndPay(session, null)` phải giữ `Waiting` cho kind Tuition (không đổi hành vi cũ).

### Task 4: `EnrollmentCheckoutsController` (Student)
- [x] `GET eligibility` → `{ message }`.
- [x] `POST`:
  - Kiểm tra học viên (chưa xóa / Dropped / khóa), lớp (`DeletedAt == null`, khóa đã công bố, chưa lưu trữ).
  - Gọi `CheckAsync` (đầy / kết thúc / trùng / đang học khóa), kiểm tra đã ở lớp, `RegistrationLimitErrorAsync`, `QuoteForClassAsync` (> 0).
  - Gọi `qr.CreateEnrollment` → 201.
- [x] `EnrollmentsController` POST 403: đổi câu.
- Mẫu: `TuitionController.CreateQrSession` L120–128.
- Kiểm tra: gọi trong `Student.http`.

### Task 5: Gỡ API đăng ký cũ + thông báo
- [x] Xóa 2 controller, `CourseRegistrationQueries`, `CourseRegistrationResponse` / `RegisterCourseRequest`, `CourseRegistrations.http`.
- [x] `NotificationService`: bỏ khối admin `course-registrations`, đổi Detail của `qr-payments` (thêm Code, ClassName, CourseName).
- [x] Admin `NotificationsController`: bỏ đếm, thêm `link`, lọc lịch sử cũ. `NotificationHistoryItem` thêm `Link`.
- [x] (Nếu chọn A) `DatabaseBootstrapper`: hủy Pending cũ.
- Kiểm tra: `grep -rn "course-registrations\|CourseRegistrationQueries" Controllers Services` không còn route nào. Build 0 lỗi.

### Task 6: FE Admin + Public
- [x] Xóa trang Admin Đăng ký khóa học, route, menu, tiêu đề, chữ thông báo, regex.
- [x] `useNotifications`: bỏ key, dùng `link`, pop-up hiện Detail.
- [x] `QrPaymentSim.tsx`: nhãn đăng ký lớp + `Failed`.
- Kiểm tra: `npm run lint && npm run typecheck`.

### Task 7: FE Student
- [x] `ClassCheckoutDialog.tsx` (chọn lớp → Thanh toán → `QrPaymentDialog` chế độ checkout).
- [x] `QrPaymentDialog`: prop `checkout`, trạng thái `Failed`.
- [x] `Course.tsx`: bỏ Pending, nối hộp mới. Gỡ CSS / i18n / type thừa. Regex `useStudentApi`.
- Kiểm tra: `npm run lint && npm run typecheck && npm run build`.

### Task 8: Docs + `.http`
- [x] `STUDENT_API.md`: mục đăng ký lớp + checkout; bỏ `course-registrations` và dòng `courses/{id}/register` cũ.
- [x] `ADMIN_API.md`: bỏ `course-registrations`, ghi luật ghi danh thủ công mới.
- [x] `QR-PAYMENT-SIM.md`: kind Enrollment, `Failed`, `EnrollAndPayByQrAsync`.
- [x] `NOTIFICATIONS.md`: bỏ key, Detail mới, `link`; sửa câu sai "Không có bảng thông báo riêng" (thực tế đã có bảng `Notifications`).
- [x] `COURSE-REGISTRATIONS.md`: banner **Deprecated 05/12/2026** + link sang `QR-PAYMENT-SIM.md`.
- [x] `Student.http`, `Admin.http`.

### Task 9: Kiểm thử trên **DB thử** (bản sao `EnglishCenterDb_Test`, API 5221, Vite 5174 — không đụng DB thật và server 5220/5173 của Hoàng)

E2E bằng Python (API) + Chrome headless (UI), theo kịch bản demo:

- **a)** Chọn lớp → QR → quét → trả → có Enrollment + Payment `Confirmed` đủ tiền, học phí `Paid`. Lớp hiện ở Khóa của tôi / Lịch / Học phí. Chuông admin có "HVxxxx … lớp …"; bấm vào mở Học phí, tab Biên lai, lọc đúng số biên lai.
- **b)** Để mã hết hạn → không có Enrollment / Payment; "Tạo mã QR mới" hoạt động. Trả bằng mã cũ → 410.
- **c)** Đóng hộp (DELETE) → `Cancelled`, không có gì được tạo.
- **d)** Hạ `MaxStudents` của lớp (trên DB thử) hoặc để học viên khác trả trước trong 30 giây → trả bị 409, phiên `Failed`, không có Enrollment / Payment. Hai lần trả song song cho chỗ cuối cùng: đúng 1 thành công.
- **e)** Lớp trùng lịch bị khóa kèm lý do. Học viên đang có 3 khóa → hiện câu giới hạn, POST checkout → 409.
- **f)** Menu / trang Admin Đăng ký khóa học không còn. `GET/POST api/student/course-registrations` và `api/admin/course-registrations` → 404. `POST api/student/enrollments` → 403.
- **g)** QR trả nợ ở trang Học phí vẫn chạy như cũ.
- Thêm: học viên A không xem / hủy được phiên của B (404); học viên bị khóa → 409.

## Validation gate
```
cd app/frontend && npm run lint && npm run typecheck && npm run build
cd app/backend/EnglishCenter.Api && dotnet build      # API đang chạy thì: dotnet build -o <scratchpad>/bebuild
```

## Tiêu chí hoàn thành
- [x] Học viên chỉ được ghi danh khi đã trả đủ qua QR. Mọi luồng thất bại / hết hạn / đóng hộp đều không để lại Enrollment hay Payment.
- [x] Ghi danh + phiếu thu trong một transaction, cùng luật với Admin ghi danh (`EnrollmentService`).
- [x] Admin thấy "HVxxxx Họ tên đã thanh toán … cho lớp … (khóa)", bấm vào mở đúng biên lai. Phiếu hiện ở Học phí và doanh thu.
- [x] Luồng `course-registrations` (Student + Admin) đã gỡ; bảng giữ nguyên; không migration.
- [x] QR trả nợ ở trang Học phí và Admin ghi danh thủ công vẫn chạy.
- [x] `docs/api/*.md` khớp code; `Student.http` / `Admin.http` có request mới.
- [x] Validation gate xanh; kịch bản a–g PASS; báo cáo `reports/2026-12-05-student-class-checkout-qr-implementation.md`, rồi `/review`.
