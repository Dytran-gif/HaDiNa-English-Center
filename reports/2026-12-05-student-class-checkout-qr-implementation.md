# Implementation — 16 Học viên chọn lớp → thanh toán QR → được ghi danh

Ngày: 2026-12-05. Plan: `plans/16-fs-student-dang-ky-lop-thanh-toan-qr.md` (đã tick đủ task). Người làm: Hoàng (+ Claude).

## Đã làm

**Luồng mới.** Trang Khóa học → Đăng ký khóa mới → chọn khóa → hộp `ClassCheckoutDialog` liệt kê lớp chưa kết thúc và còn chỗ (lịch, ngày, GV, còn X/Y chỗ, học phí). Lớp trùng lịch / đang học khóa này bị khóa kèm lý do; vượt giới hạn đăng ký thì hiện câu giới hạn và khóa cả hộp. Lớp đang học hiện "Học phí tính theo X/Y buổi còn lại". Bấm "Thanh toán" → `POST api/student/enrollment-checkouts { classId }` tạo mã QR 30 giây (`kind = Enrollment`), **chưa ghi gì vào DB**. "Ngân hàng" xác nhận → `PaymentService.EnrollAndPayByQrAsync`: một transaction `Serializable`, khóa HV rồi lớp, kiểm lại mọi luật qua `EnrollmentService.EnrollInCurrentTransactionAsync`, tính lại học phí (khác số trên mã → 409), tạo `Enrollment` + `Payment Confirmed` (Transfer, `QR-…`, `ConfirmedByUserId = null`, số biên lai chung) rồi commit. Lỗi bất kỳ → rollback, 409, mã `Failed` (hộp QR hiện lý do + nút "Chọn lại lớp").

**Backend**
- `EnrollmentService`: tách lõi `EnrollInCurrentTransactionAsync` (assert transaction Serializable, không commit); `EnrollAsync` giữ nguyên hành vi với 3 caller cũ (Admin Classes/Students, Consultations). Công thức học phí gom về `QuoteFor`; thêm `QuoteForSelfCheckoutAsync`, `SelfCheckoutOptions` (lớp `Ongoing` → tính theo buổi còn lại). Bỏ phần Pending khỏi giới hạn đăng ký và bỏ chuyển Pending → Assigned.
- `QrPaymentSimulator`: `Kind`, `Failed`, `CancelReason` (`Closed` / `Replaced`), `CreateEnrollment`, `Fail`. Mỗi HV chỉ một mã đang chờ **bất kể loại**.
- Mới `Controllers/Student/EnrollmentCheckoutsController.cs` (`GET eligibility?courseId=` trả `{ message, quotes[] }`, `POST`).
- `QrPaymentsController` (public), `TuitionController.ToQrDto`: trường mới; pay theo kind.
- Thông báo Admin `qr-payments`: "HVxxxx Họ tên đã thanh toán …đ cho lớp … (khóa)", lịch sử có `link` tới biên lai (suy từ `DedupeKey`, không thêm cột). Bỏ key `course-registrations`.
- Gỡ: 2 `CourseRegistrationsController`, `CourseRegistrationQueries`, `CourseRegistrationResponse.cs`, `CourseRegistrations.http`. Bảng + entity giữ nguyên, **không migration**.
- `DatabaseBootstrapper`: đổi Pending cũ → Cancelled mỗi lần khởi động (idempotent, log số dòng).

**Frontend**
- Admin/Public: gỡ trang/route/menu/tiêu đề Đăng ký khóa học; pop-up thông báo hiện chi tiết + bấm mở biên lai; **chuông Admin hiện lịch sử** (trước chỉ hiện số đếm theo mục, nên không thấy "ai trả lớp nào") — `AdminLayout` truyền `events`/`onRead` giống `PortalLayout`. `QrPaymentSim` hiện nhãn đăng ký lớp + trạng thái bị từ chối.
- Student: `ClassCheckoutDialog` mới; `QrPaymentDialog` thêm chế độ `checkout`, `Failed`, thông báo "mã đã bị thay thế"; `Course.tsx` bỏ "Chờ xếp lớp"; chữ VI/EN trong `i18n/studentExtra.ts` (bỏ các key `sx.reg*`, `sx.cancelRequest*` không còn dùng); CSS hộp QR tách ra `QrPaymentDialog.css` (trước nằm trong `Tuition.css` nên mở ở trang Khóa học bị vỡ bố cục).
- Admin ClassProfile / AccountProfile: đã hiện nguyên `message` của 409 → không cần sửa.

**Docs:** `STUDENT_API.md` (thêm checkout, bỏ dòng `courses/{id}/register` đã không còn), `ADMIN_API.md` (ghi danh thủ công luôn kiểm giới hạn), `QR-PAYMENT-SIM.md`, `NOTIFICATIONS.md` (sửa câu sai "không có bảng"), `COURSE-REGISTRATIONS.md` (banner đã gỡ). `Student.http`, `Admin.http` có request mới.

## Lệch so với plan

- `POST enrollment-checkouts` dùng lại `StudentEnrollRequest { ClassId }` sẵn có thay vì tạo DTO mới.
- `eligibility` trả thêm `quotes[]` (quyết định 2) để hộp chọn lớp hiện đúng số tiền mà không sửa `GET courses/{id}/classes` của Nam.
- Thêm ngoài plan: chuông Admin hiện lịch sử (cần cho yêu cầu "bấm vào mở biên lai"); tách CSS hộp QR.

## Kiểm thử (DB thử `EnglishCenterDb_Test`, API 5221, Vite 5174 — không đụng DB thật / server 5220, 5173)

- Gate: `npm run lint` 0 lỗi (2 warning Fast Refresh có sẵn ở AuthContext / LanguageContext), `typecheck` 0 lỗi, `build` OK, `dotnet build` 0 lỗi (warning duy nhất là NETSDK1194 do build `-o`).
- Bootstrapper: chèn 2 dòng Pending → khởi động → log "đã hủy 2 yêu cầu…", DB còn 2 `Cancelled`.
- API E2E (`checkout_e2e.py`): **49/49 PASS**
  - a) đủ luồng: tạo mã chưa ghi gì; trả → Enrollment Active + Payment Confirmed `QR-`, `ConfirmedByUserId null`, biên lai khớp; Khóa của tôi / Học phí / Lịch có lớp; trả lại → 409; thông báo Admin đúng câu + link; GV thấy HV trong danh sách lớp.
  - b) lớp đang học: báo giá 17/21 buổi = 2.429.000đ; mã hết hạn → `Expired`, trả → 410, không có gì; tạo mã mới OK; trả cuối cùng đúng số tiền đã tính theo buổi còn lại; GV thấy HV trong bảng điểm danh.
  - c) DELETE → `Cancelled/Closed`, trả → 410, không có gì. Tạo mã thứ hai → mã đầu `Cancelled/Replaced`.
  - d) Admin lấp chỗ cuối trong lúc chờ → trả 409, mã `Failed` có lý do, không có gì; trả lại mã Failed → 409. Hai HV trả song song chỗ cuối: đúng 1 thành công (1 ghi danh, 1 phiếu).
  - e) lớp trùng lịch `canEnroll=false` + lý do, checkout → 409; HV đang 3 khóa: eligibility trả câu giới hạn, checkout 409 cùng câu; Admin ghi danh thủ công → 409 "tối đa 3".
  - f) `api/student/course-registrations`, `api/admin/course-registrations` → 404; `POST api/student/enrollments` → 403.
  - g) QR trả nợ trang Học phí vẫn trả được; tạo mã đăng ký lớp thay mã trả nợ đang chờ (`Replaced`).
  - Thêm: HV khác xem mã → 404; HV bị khóa trong lúc chờ → trả 409 + `Failed`, không ghi danh.
- UI (Chrome headless, `checkout-ui.mjs`): 7/7 PASS — hộp chọn lớp + "Học phí tính theo 17/21 buổi còn lại", hộp QR, "Thanh toán thành công" + biên lai, lớp ở Khóa của tôi, menu Admin không còn Đăng ký khóa học, chuông Admin "HV0035 … đã thanh toán 2,429,000đ cho lớp …", bấm → `/admin/payments?tab=receipts&search=PT-2612-0013`; URL cũ `/admin/course-registrations` → trang 404.
- Dữ liệu thử (khóa/lớp/HV tên `E2E…`, `UI…`) để lại trên DB **thử**, không ảnh hưởng DB thật.

## Ảnh hưởng vùng khác (báo Nam)

| File | Thay đổi |
|---|---|
| `src/pages/student/Course/Course.tsx` | Bỏ "Chờ xếp lớp" + hộp cũ; nối `ClassCheckoutDialog` |
| `src/pages/student/Course/Components/ClassCheckoutDialog.tsx` | **Mới** |
| `src/pages/student/Course/Components/CourseRegistrationDialog.tsx` | **Xóa** |
| `src/pages/student/Course/Course.css` | Bỏ `.course-registration-pending*` |
| `src/pages/student/Tuition/Components/QrPaymentDialog.tsx` | Thêm prop `checkout`, `Failed`, "Replaced"; `onClose(paid)` (Tuition.tsx không phải sửa) |
| `src/pages/student/Tuition/Components/QrPaymentDialog.css` | **Mới** — chuyển `.qr-pay*` từ `Tuition.css` sang |
| `src/pages/student/Tuition/Tuition.css` | Bỏ khối `.qr-pay*` (đã chuyển) |
| `src/i18n/studentExtra.ts` | Thêm `sx.ck*`, `sx.qrReplaced*`; bỏ `sx.reg*`, `sx.cancelRequest*`, `sx.level/duration/refFee` (không còn dùng) |
| `src/services/student/useStudentApi.ts` | Regex làm mới: bỏ `course-registrations`, thêm `enrollment-checkouts` |
| `src/types/courseRegistration.ts` | **Xóa** |
| `Controllers/Student/EnrollmentCheckoutsController.cs` | **Mới** |
| `Controllers/Student/CourseRegistrationsController.cs` | **Xóa** |
| `Controllers/Student/TuitionController.cs` | `ToQrDto` thêm trường |
| `Controllers/Student/EnrollmentsController.cs` | Đổi câu 403 |
| `Controllers/Student/CoursesController.cs` | Chỉ sửa chú thích |
| Dùng chung: `Services/EnrollmentService.cs`, `PaymentService.cs`, `QrPaymentSimulator.cs`, `NotificationService.cs`, `Data/DatabaseBootstrapper.cs`, `Dtos/Common/*`, `Entities/Notification.cs` (chú thích), `src/routes.tsx` | Như mục "Đã làm" |
| Duy (Admin Payments / Teacher) | Không sửa code. Ghi danh thủ công giờ luôn kiểm giới hạn đăng ký (409 hiện nguyên câu). GV thấy HV mới trong danh sách lớp / điểm danh (đã kiểm). |

## Còn lại / lưu ý

- Trang Admin Học phí ghi phiếu QR là "Học viên báo CK" (nhãn có sẵn cho phiếu HV tạo, cũng áp dụng cho QR trả nợ trước đây) — không sửa vì ngoài phạm vi; nếu muốn nhãn "Thanh toán QR" thì báo Duy.
- Thông báo `courses` phía Học viên vẫn đếm yêu cầu cũ `Assigned` (chỉ dữ liệu lịch sử); đăng ký qua QR do chính HV làm nên không phát thông báo này.
- API 5220 của Hoàng đang chạy bản cũ: cần khởi động lại (`chay-du-an.bat`) để có endpoint mới và bước hủy Pending cũ.
