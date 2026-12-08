# Thông báo chấm đỏ (Admin / Giáo viên / Học viên) — 2026-12-01

Số đếm tính trực tiếp từ dữ liệu sẵn có. Lịch sử chuông lưu ở bảng `Notifications` (`NotificationService.SyncAsync`, chống trùng bằng `DedupeKey`).
FE hỏi khi mở layout, rồi mỗi **60 giây** khi tab đang hiện (bỏ qua khi tab ẩn hoặc đang có request); quay lại tab (ẩn → hiện) thì hỏi nếu lần trước đã ≥ 30 giây. Không hỏi lại khi cửa sổ chỉ lấy lại focus (vd bấm DevTools) và không hỏi khi chuyển trang. Admin thao tác làm đổi số (xóa / ghi danh yêu cầu tư vấn, phiếu thu, đánh giá) hoặc có yêu cầu tư vấn mới từ tab khác thì hỏi lại đúng một lần (2026-12-05). Số tăng so với lần trước thì hiện **pop-up đỏ** góc phải.
Huy hiệu đỏ hiện trên mục menu tương ứng và tổng trên **chuông** ở header (bấm chuông xem danh sách).

## API

Mọi response: `{ now: DateTime (giờ máy chủ), items: [{ key, count }] }`. `*Since` bỏ trống = 7 ngày gần nhất.

| Vai trò | API | key → mục menu | Cách đếm |
|---|---|---|---|
| Admin | GET `/api/admin/notifications?consultationsSince=&qrPaymentsSince=` | `payments` → Học phí | Phiếu `Kind=Payment`, `Status=Pending` (HV báo chuyển khoản) |
| | | `reviews` → Đánh giá giáo viên | Đánh giá `IsPublished = false` (chờ duyệt) |
| | | `consultations` → Yêu cầu tư vấn | `CreatedAt > consultationsSince` |
| | | `qr-payments` → Học phí | Phiếu trả qua mã QR mô phỏng (`Confirmed`, `ConfirmedByUserId = null`, `TransferRef` bắt đầu `QR-`), `ConfirmedAt > qrPaymentsSince`. Nội dung: "{mã HV} {tên} đã thanh toán {số tiền} cho lớp {lớp} ({khóa})"; mục lịch sử có `link` tới biên lai. Xem [QR-PAYMENT-SIM.md](./QR-PAYMENT-SIM.md) |
| Teacher | GET `/api/teacher/notifications` | `assignments` → Bài tập | Số thông báo CHƯA ĐỌC: học viên nộp bài ("{HV} nộp \"{bài}\" · {lớp} · nộp trễ"), `link` = `/teacher/assignments?open={id bài}` |
| | | `enrollments` → Lớp phụ trách | Học viên mới vào lớp mình dạy, `link` = trang lớp |
| | | `classes` → Lớp phụ trách | Được phân công lớp sắp khai giảng (ghi nhận lúc phát hiện lần đầu) |
| | | `reviews` → Nhận xét & đánh giá | Học viên đánh giá mình (cả đánh giá chờ duyệt), `link` = `/teacher/feedback?tab=reviews` |
| Student | GET `/api/student/notifications` | `courses` → Khóa học | Số CHƯA ĐỌC: yêu cầu đăng ký đã được xếp lớp |
| | | `tuition` → Học phí | Phiếu của mình đã xác nhận / bị từ chối |
| | | `feedback` → Nhận xét | Nhận xét GV gửi mình |
| | | `assignments` → Khóa học | GV giao bài tập mới cho lớp mình (kèm hạn nộp) |

- **Giáo viên / Học viên (từ 08/12/2026) giống Moodle:** chấm đỏ = số thông báo chưa đọc trong bảng `Notifications`.
  Bấm một thông báo chỉ thông báo đó mờ đi (`POST read { ids: [id] }`); có nút "Đánh dấu tất cả đã đọc" (`POST read { types }`).
  Mở trang KHÔNG tự đánh dấu cả loại là đã đọc. Sự kiện cũ hơn 14 ngày khi thêm lần đầu ghi nhận sẵn là đã đọc.
  Cột `Notifications.Link`: đường dẫn riêng của thông báo. Tham số `...Since` cũ vẫn nhận nhưng không dùng.
- Mục Admin (trừ tư vấn) là **việc đang chờ xử lý**: tự giảm khi Admin xử lý xong.
- Mục "mới kể từ lần xem": khi người dùng mở trang tương ứng, FE lưu `now` của máy chủ vào
  `localStorage` (`notif.seen.<role>.<userId>.<key>`) và gửi lại ở lần hỏi sau. Mốc lưu theo trình duyệt
  (đổi máy/xóa dữ liệu trình duyệt thì tính lại 7 ngày gần nhất).
- Không cache (`NoStore`). Sai vai trò trả 403.
- Lịch sử (mảng `history` trong response): mỗi mục có thêm `link` (có thể `null`). Mục `qr-payments` link tới `/admin/payments?tab=receipts&search={số biên lai}` (suy ra từ `DedupeKey = qrpay:{paymentId}`, không thêm cột). Mục cũ `course-registrations` bị lọc khỏi lịch sử (2026-12-05).
- Pop-up: khi chỉ có đúng 1 thông báo mới, pop-up hiện nội dung chi tiết của mục lịch sử mới nhất và bấm được (đi tới `link`).

## FE

- `src/components/layout/useNotifications.ts` (hook hỏi API + mốc đã xem + phát hiện số tăng),
  `Notifications.tsx/.css` (chuông, huy hiệu, pop-up đỏ).
- Admin: `AdminLayout` gọi hook, truyền vào `Sidebar` (huy hiệu) và `Header` (chuông).
  Giáo viên/Học viên: `PortalLayout` (prop `notificationRole`, `notificationTexts`); Học viên song ngữ VI/EN.
