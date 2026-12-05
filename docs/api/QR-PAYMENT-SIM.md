# Thanh toán học phí bằng mã QR (MÔ PHỎNG)

Đồ án không nối ngân hàng thật. Luồng này **giả lập** một cổng thanh toán QR để demo. Có hai loại mã (`kind`):

| `kind` | Tạo ở | Trả xong thì |
|---|---|---|
| `Tuition` | Trang Học phí — trả khoản **còn nợ** của lớp đã ghi danh | Mỗi lớp một phiếu thu `Confirmed` |
| `Enrollment` (2026-12-05, plan 16) | Trang Khóa học → Đăng ký khóa mới → chọn **một lớp** | **Ghi danh + phiếu thu `Confirmed` đủ học phí** trong một transaction (xem mục "Đăng ký lớp + thanh toán") |

Luồng trả nợ (`Tuition`):

1. Học viên (trang Học phí) chọn các lớp còn nợ → **Thanh toán bằng mã QR**.
2. Hệ thống tạo một mã QR **sống 30 giây** cho đúng số còn phải đóng của các lớp đã chọn.
3. "Quét mã" = mở trang ngân hàng giả lập `/qr-payment/{token}` (mã QR chứa đường dẫn này; trên máy demo dùng nút **Mô phỏng quét mã**).
4. Bấm **Xác nhận chuyển khoản** → mỗi lớp một phiếu thu `Confirmed` ngay (tiền đã về tài khoản trung tâm, không cần Admin đối soát).
   - Học viên: hộp QR chuyển sang "Thanh toán thành công" + số biên lai; thông báo `tuition`.
   - Admin: phiếu hiện ở Học phí (Chuyển khoản, mã `QR-…`), doanh thu tăng; thông báo `qr-payments` (chấm đỏ + pop-up).
5. Quá 30 giây chưa trả → mã `Expired`, trả bằng mã cũ bị từ chối (410). Học viên bấm **Tạo mã QR mới**.

Phiên QR giữ **trong bộ nhớ** API (`Services/QrPaymentSimulator.cs`, singleton) — không có bảng DB, khởi động lại API thì mã đang chờ mất (mã chỉ sống 30 giây nên không ảnh hưởng).

**Mỗi học viên chỉ có MỘT mã đang chờ, bất kể loại**: tạo mã mới (trả nợ hay đăng ký lớp, ở tab nào) thì mã đang chờ cũ thành `Cancelled` với `cancelReason = "Replaced"`. Hộp QR cũ (nếu còn mở) hiện "Mã QR này đã bị thay thế" thay vì "hết hạn". Đóng hộp QR → `Cancelled` với `cancelReason = "Closed"`.

Phiếu trả qua QR: `Method = Transfer`, `TransferRef = QR-HDxxxxxx`, `ConfirmedByUserId = null` (hệ thống tự xác nhận), `Note = "Thanh toán qua mã QR (mô phỏng)"`. Không cần migration (CHECK `Method IN ('Cash','Transfer')` giữ nguyên).

## Học viên — `api/student/tuition` (JWT role `student`)

| Method | Route | Mô tả |
|---|---|---|
| POST | `/api/student/tuition/qr-sessions` | Body `{ items: [{ enrollmentId, amount }] }` (giống `transfer-requests/batch`). Kiểm tra như báo chuyển khoản (khoản của mình, chưa nghỉ, `amount ≤ còn nợ − đang chờ`). `201` → `QrSession` |
| GET | `/api/student/tuition/qr-sessions/{token}` | Trạng thái mã (FE hỏi 2 giây/lần). `404` nếu không phải mã của mình |
| DELETE | `/api/student/tuition/qr-sessions/{token}` | Đóng hộp QR khi chưa trả → mã `Cancelled`. `204`. FE gọi khi bấm Đóng, khi rời trang lúc hộp đang mở, và khi mã về sau lúc hộp đã đóng |

`QrSession`: `{ token, kind: "Tuition"|"Enrollment", amount, reference, status: "Waiting"|"Paid"|"Expired"|"Cancelled"|"Failed", cancelReason: "Closed"|"Replaced"|null, error: string|null, secondsLeft, lifetimeSeconds: 30, receiptNos: string[], classId, className, courseName, prorated, remainingSessions, totalSessions }` (6 trường cuối chỉ có nghĩa với `kind = Enrollment`).
`Failed`: "ngân hàng" đã bấm trả nhưng máy chủ từ chối (vd lớp vừa đầy) — **không ghi danh, không phiếu thu**; `error` là lý do. Mã `Failed` không trả lại được.
`secondsLeft` tính theo giờ máy chủ; FE đếm lùi từ số này (không phụ thuộc giờ máy học viên).

## Đăng ký lớp + thanh toán — `api/student/enrollment-checkouts` (plan 16)

| Method | Route | Mô tả |
|---|---|---|
| GET | `/api/student/enrollment-checkouts/eligibility?courseId=` | `{ message, quotes: [{ classId, amount, prorated, remainingSessions, totalSessions }] }`. `message` = lý do không được đăng ký thêm (tài khoản nghỉ/khóa, đang học 3 khóa, nợ > 8 triệu) hoặc `null`. `quotes` = học phí máy chủ sẽ thu cho từng lớp chưa kết thúc của khóa (bỏ trống `courseId` → `quotes: []`) |
| POST | `/api/student/enrollment-checkouts` | Body `{ classId }`. Kiểm tra: tài khoản (409), lớp/khóa đang mở (404), đã ở lớp (409), lớp kết thúc / đầy / đang học khóa này / trùng lịch (409), giới hạn đăng ký (409), học phí > 0 (409). `201` → `QrSession` (`kind = Enrollment`). **Chưa tạo gì trong DB** |

Trạng thái / đóng mã dùng chung `GET/DELETE /api/student/tuition/qr-sessions/{token}`.

**Học phí**: luôn do máy chủ tính (`EnrollmentService.QuoteForSelfCheckoutAsync`) — học phí khóa trừ ưu đãi; lớp **đang học** (`Ongoing`) tính theo số buổi còn lại (`prorated = true`, FE hiện "Học phí tính theo X/Y buổi còn lại"). Client không gửi số tiền.

**Lúc "ngân hàng" xác nhận** (`PaymentService.EnrollAndPayByQrAsync`): một transaction `Serializable`, khóa học viên rồi lớp (`StudentLifecycle` → `ClassLifecycle`), kiểm lại toàn bộ: tài khoản, lớp/khóa còn mở, đã ở lớp, giới hạn đăng ký, lớp kết thúc, sĩ số, đang học khóa này, trùng lịch; tính lại học phí — khác số trên mã → 409 "Học phí lớp … vừa thay đổi". Qua hết thì tạo `Enrollment` (`Active`) + `Payment` (`Kind = Payment`, `Confirmed`, `Method = Transfer`, `TransferRef = QR-…`, `ConfirmedByUserId = null`, `Note = "Đăng ký lớp + thanh toán qua mã QR (mô phỏng)"`, số biên lai như mọi phiếu) rồi commit. Bất kỳ lỗi nào → rollback, `409 { message }`, mã thành `Failed`.

Không xác nhận (đóng hộp, hết 30 giây) → không có ghi danh, không phiếu thu, không giữ chỗ.

## Ngân hàng giả lập — `api/public/qr-payments` (không cần đăng nhập)

Chỉ bật ở **Development** hoặc khi `Payment:QrSimulation = true`; ngoài ra trả `404`. Token là chuỗi ngẫu nhiên 128 bit.

| Method | Route | Mô tả |
|---|---|---|
| GET | `/api/public/qr-payments/{token}` | `{ kind, amount, reference, status, error, secondsLeft, bankName, accountNumber, accountName, items: [{ className, courseName, amount }], receiptNos, prorated, remainingSessions, totalSessions }` |
| POST | `/api/public/qr-payments/{token}/pay` | "Ngân hàng" báo đã chuyển. `200 { message, receiptNos }`. `410` mã hết hạn / đã hủy, `409` đã trả rồi hoặc mã `Failed`, `400/409` khoản không còn trả được (vd đã đóng tiền mặt trong lúc chờ; lớp vừa đầy, trùng lịch… với `kind = Enrollment` → mã thành `Failed`). Tất cả ghi trong MỘT transaction |

## Thông báo

- Học viên: `tuition` (sẵn có — phiếu `Confirmed`, `ConfirmedAt > tuitionSince`).
- Admin: thêm key `qr-payments` vào `GET /api/admin/notifications?qrPaymentsSince=` — phiếu `Confirmed` có `ConfirmedByUserId = null` và `TransferRef` bắt đầu `QR-`, `ConfirmedAt > qrPaymentsSince`. Mục menu: Học phí (cộng chung với `payments`). Nội dung (lịch sử chuông + pop-up): "{mã HV} {tên} đã thanh toán {số tiền} cho lớp {lớp} ({khóa})"; bấm mở biên lai (`/admin/payments?tab=receipts&search={số biên lai}`). Xem [NOTIFICATIONS.md](./NOTIFICATIONS.md).

## Mã QR

FE tự vẽ mã QR (không thư viện): `pages/student/Tuition/Components/qrEncode.ts` — QR phiên bản 5, mức sửa lỗi L, chế độ byte, tối đa 106 byte. Đã kiểm tra giải mã bằng OpenCV (đường dẫn localhost, IP LAN, chuỗi 106 byte).
Mỗi lần mở hộp QR, FE gửi **đúng một** POST tạo mã, kể cả `npm run dev` (StrictMode chạy effect hai lần). Trước 05/12/2026, dev gửi 2 POST nên hộp đôi khi báo ngay "mã đã bị thay".
Muốn quét bằng điện thoại thật: chạy FE với `npm run dev -- --host` và mở trang Học phí bằng IP LAN của máy (vd `http://192.168.1.10:5173`) để mã QR chứa địa chỉ điện thoại truy cập được.
