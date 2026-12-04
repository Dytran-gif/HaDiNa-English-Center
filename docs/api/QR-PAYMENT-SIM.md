# Thanh toán học phí bằng mã QR (MÔ PHỎNG)

Đồ án không nối ngân hàng thật. Luồng này **giả lập** một cổng thanh toán QR để demo:

1. Học viên (trang Học phí) chọn các lớp còn nợ → **Thanh toán bằng mã QR**.
2. Hệ thống tạo một mã QR **sống 30 giây** cho đúng số còn phải đóng của các lớp đã chọn.
3. "Quét mã" = mở trang ngân hàng giả lập `/thanh-toan-qr/{token}` (mã QR chứa đường dẫn này; trên máy demo dùng nút **Mô phỏng quét mã**).
4. Bấm **Xác nhận chuyển khoản** → mỗi lớp một phiếu thu `Confirmed` ngay (tiền đã về tài khoản trung tâm, không cần Admin đối soát).
   - Học viên: hộp QR chuyển sang "Thanh toán thành công" + số biên lai; thông báo `tuition`.
   - Admin: phiếu hiện ở Học phí (Chuyển khoản, mã `QR-…`), doanh thu tăng; thông báo `qr-payments` (chấm đỏ + pop-up).
5. Quá 30 giây chưa trả → mã `Expired`, trả bằng mã cũ bị từ chối (410). Học viên bấm **Tạo mã QR mới**.

Phiên QR giữ **trong bộ nhớ** API (`Services/QrPaymentSimulator.cs`, singleton) — không có bảng DB, khởi động lại API thì mã đang chờ mất (mã chỉ sống 30 giây nên không ảnh hưởng). Mỗi học viên chỉ có một mã đang chờ: tạo mã mới thì mã cũ thành `Cancelled`.

Phiếu trả qua QR: `Method = Transfer`, `TransferRef = QR-HDxxxxxx`, `ConfirmedByUserId = null` (hệ thống tự xác nhận), `Note = "Thanh toán qua mã QR (mô phỏng)"`. Không cần migration (CHECK `Method IN ('Cash','Transfer')` giữ nguyên).

## Học viên — `api/student/tuition` (JWT role `student`)

| Method | Route | Mô tả |
|---|---|---|
| POST | `/api/student/tuition/qr-sessions` | Body `{ items: [{ enrollmentId, amount }] }` (giống `transfer-requests/batch`). Kiểm tra như báo chuyển khoản (khoản của mình, chưa nghỉ, `amount ≤ còn nợ − đang chờ`). `201` → `QrSession` |
| GET | `/api/student/tuition/qr-sessions/{token}` | Trạng thái mã (FE hỏi 2 giây/lần). `404` nếu không phải mã của mình |
| DELETE | `/api/student/tuition/qr-sessions/{token}` | Đóng hộp QR khi chưa trả → mã `Cancelled`. `204` |

`QrSession`: `{ token, amount, reference, status: "Waiting"|"Paid"|"Expired"|"Cancelled", secondsLeft, lifetimeSeconds: 30, receiptNos: string[] }`.
`secondsLeft` tính theo giờ máy chủ; FE đếm lùi từ số này (không phụ thuộc giờ máy học viên).

## Ngân hàng giả lập — `api/public/qr-payments` (không cần đăng nhập)

Chỉ bật ở **Development** hoặc khi `Payment:QrSimulation = true`; ngoài ra trả `404`. Token là chuỗi ngẫu nhiên 128 bit.

| Method | Route | Mô tả |
|---|---|---|
| GET | `/api/public/qr-payments/{token}` | `{ amount, reference, status, secondsLeft, bankName, accountNumber, accountName, items: [{ className, courseName, amount }], receiptNos }` |
| POST | `/api/public/qr-payments/{token}/pay` | "Ngân hàng" báo đã chuyển. `200 { message, receiptNos }`. `410` mã hết hạn / đã hủy, `409` đã trả rồi, `400/409` khoản không còn trả được (vd đã đóng tiền mặt trong lúc chờ). Tất cả khoản ghi trong MỘT transaction |

## Thông báo

- Học viên: `tuition` (sẵn có — phiếu `Confirmed`, `ConfirmedAt > tuitionSince`).
- Admin: thêm key `qr-payments` vào `GET /api/admin/notifications?qrPaymentsSince=` — phiếu `Confirmed` có `ConfirmedByUserId = null` và `TransferRef` bắt đầu `QR-`, `ConfirmedAt > qrPaymentsSince`. Mục menu: Học phí (cộng chung với `payments`). Xem [NOTIFICATIONS.md](./NOTIFICATIONS.md).

## Mã QR

FE tự vẽ mã QR (không thư viện): `pages/student/Tuition/Components/qrEncode.ts` — QR phiên bản 5, mức sửa lỗi L, chế độ byte, tối đa 106 byte. Đã kiểm tra giải mã bằng OpenCV (đường dẫn localhost, IP LAN, chuỗi 106 byte).
Muốn quét bằng điện thoại thật: chạy FE với `npm run dev -- --host` và mở trang Học phí bằng IP LAN của máy (vd `http://192.168.1.10:5173`) để mã QR chứa địa chỉ điện thoại truy cập được.
