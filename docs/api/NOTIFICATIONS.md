# Thông báo chấm đỏ (Admin / Giáo viên / Học viên) — 2026-12-01

Không có bảng thông báo riêng (không migration): số đếm tính trực tiếp từ dữ liệu sẵn có.
FE hỏi lại mỗi **30 giây** và khi quay lại tab; số tăng so với lần trước thì hiện **pop-up đỏ** góc phải.
Huy hiệu đỏ hiện trên mục menu tương ứng và tổng trên **chuông** ở header (bấm chuông xem danh sách).

## API

Mọi response: `{ now: DateTime (giờ máy chủ), items: [{ key, count }] }`. `*Since` bỏ trống = 7 ngày gần nhất.

| Vai trò | API | key → mục menu | Cách đếm |
|---|---|---|---|
| Admin | GET `/api/admin/notifications?consultationsSince=&qrPaymentsSince=` | `course-registrations` → Đăng ký khóa học | Yêu cầu `Pending` (HV chưa xóa) |
| | | `payments` → Học phí | Phiếu `Kind=Payment`, `Status=Pending` (HV báo chuyển khoản) |
| | | `reviews` → Đánh giá giáo viên | Đánh giá `IsPublished = false` (chờ duyệt) |
| | | `consultations` → Yêu cầu tư vấn | `CreatedAt > consultationsSince` |
| | | `qr-payments` → Học phí | Phiếu trả qua mã QR mô phỏng (`Confirmed`, `ConfirmedByUserId = null`, `TransferRef` bắt đầu `QR-`), `ConfirmedAt > qrPaymentsSince`. Xem [QR-PAYMENT-SIM.md](./QR-PAYMENT-SIM.md) |
| Teacher | GET `/api/teacher/notifications?submissionsSince=` | `assignments` → Bài tập | Bài nộp (`FileType=Student`) của chính GV, `CreatedAt > since` |
| Student | GET `/api/student/notifications?coursesSince=&tuitionSince=&feedbackSince=` | `courses` → Khóa học | Yêu cầu đăng ký của mình đã `Assigned`, `AssignedAt > since` |
| | | `tuition` → Học phí | Phiếu của mình `Confirmed`/`Rejected`, `ConfirmedAt > since` |
| | | `feedback` → Nhận xét | Nhận xét GV gửi mình, `CreatedAt > since` |

- Mục Admin (trừ tư vấn) là **việc đang chờ xử lý**: tự giảm khi Admin xử lý xong.
- Mục "mới kể từ lần xem": khi người dùng mở trang tương ứng, FE lưu `now` của máy chủ vào
  `localStorage` (`notif.seen.<role>.<userId>.<key>`) và gửi lại ở lần hỏi sau. Mốc lưu theo trình duyệt
  (đổi máy/xóa dữ liệu trình duyệt thì tính lại 7 ngày gần nhất).
- Không cache (`NoStore`). Sai vai trò trả 403.

## FE

- `src/components/layout/useNotifications.ts` (hook hỏi API + mốc đã xem + phát hiện số tăng),
  `Notifications.tsx/.css` (chuông, huy hiệu, pop-up đỏ).
- Admin: `AdminLayout` gọi hook, truyền vào `Sidebar` (huy hiệu) và `Header` (chuông).
  Giáo viên/Học viên: `PortalLayout` (prop `notificationRole`, `notificationTexts`); Học viên song ngữ VI/EN.
