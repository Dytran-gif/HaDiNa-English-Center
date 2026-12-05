# Implementation — Hộp QR báo "mã đã bị thay" ngay khi mở (dev)

Ngày: 2026-12-05. Nhánh: `hoang-branch-admin`. Lỗi ghi trong `2026-12-05-english-public-paths-implementation.md` (mục "Ghi chú cho vùng khác").

## Nguyên nhân

- `QrPaymentDialog` tạo mã trong effect lúc mở hộp. Với `npm run dev`, StrictMode chạy effect hai lần, nên có **2 POST** tạo mã.
- Máy chủ chỉ giữ một mã chờ cho mỗi học viên. Nếu POST thứ nhất được xử lý sau, nó thay mã của POST thứ hai, trong khi hộp lại giữ mã của POST thứ hai. Lượt hỏi trạng thái kế tiếp trả `Cancelled/Replaced`, và hộp báo ngay "Mã QR này đã bị thay thế".
- Bản build production chạy effect một lần nên không bị. StrictMode vẫn giữ nguyên.

## Đã sửa (chỉ `pages/student/Tuition/Components/QrPaymentDialog.tsx`)

`ClassCheckoutDialog.tsx` không tạo mã (chỉ mở `QrPaymentDialog` với `checkout`), và `Tuition.tsx` cũng vậy, nên không phải sửa hai file này.

- **Tạo mã đúng một lần mỗi lần mở hộp:**
  - effect tạo mã có ref `started`. Lần chạy thứ hai của StrictMode trên cùng hộp bỏ qua, vì ref được giữ nguyên;
  - "Tạo mã QR mới" vẫn gọi `create()` trực tiếp, và máy chủ vẫn hủy mã chờ cũ.
- **Hủy mã khi hộp đóng thật:**
  - bấm Đóng hoặc Esc: `close()` hủy mã nếu còn `Waiting`;
  - hộp bị tháo khỏi trang (vd bấm menu sang trang khác): lệnh hủy được hoãn một nhịp (`setTimeout 0`). StrictMode giả tháo rồi gắn lại ngay trong cùng lượt nên xóa hẹn giờ đó, mã không bị hủy nhầm; tháo thật thì hẹn giờ chạy;
  - mã về sau lúc hộp đã đóng: hủy luôn, không để treo 30 giây;
  - mỗi mã chỉ gửi DELETE một lần (`cancelled` set). Hộp chỉ hủy mã nằm trong state của chính nó.
- **Hỏi trạng thái:**
  - dừng trong lúc đang tạo mã mới;
  - bỏ kết quả về muộn nếu đã có lần tạo mã mới hơn, mã không còn là mã hiện tại, hoặc hộp đã đóng. Vì vậy "Tạo mã QR mới" không còn chớp "đã bị thay" của mã cũ.
- Doc `docs/api/QR-PAYMENT-SIM.md`: ghi rõ lúc nào FE gọi DELETE, và mỗi lần mở chỉ có một POST.

## Kiểm thử

- `npm run lint` exit 0 (2 warning Fast Refresh có sẵn); `npm run typecheck` 0 lỗi; `npm run build` OK.
- **Chrome headless + CDP trên Vite dev** (StrictMode bật), cổng 5174 → API thử 5221 → DB `EnglishCenterDb_Test`. Học viên mới; đếm request trong Network. **12/12 PASS**:
  - **Checkout lớp (Khóa học), mở/đóng 10 lần:**
    - mỗi lần đúng 1 POST `enrollment-checkouts` và 1 DELETE đúng mã đó;
    - "đã bị thay" không lần nào xuất hiện (MutationObserver theo dõi suốt 4,6 giây, qua 2 lượt hỏi trạng thái);
    - máy chủ ghi `Cancelled/Closed`. Kết quả 10/10.
  - **QR học phí, mở/đóng 10 lần:** giống hệt, 10/10.
  - **Đóng khi máy chủ chưa trả mã** (giả lập trễ 1,5 giây): mã về sau bị hủy (1 POST, 1 DELETE, `Cancelled/Closed`).
  - **Rời trang khi hộp đang mở** (bấm menu Dashboard): 1 DELETE, mã `Cancelled/Closed`.
  - **Tab khác tạo mã:**
    - hộp vẫn báo đúng "Mã QR này đã bị thay thế";
    - "Tạo mã QR mới" cho mã mới đang chờ, không còn overlay cũ;
    - mã của tab kia thành `Cancelled/Replaced`.
  - **Mã hết hạn sau 30 giây:**
    - "Tạo mã QR mới" gửi đúng 1 POST;
    - mã cũ không trả được nữa (410 "Mã QR đã hết hạn…");
    - trả mã mới thành công, hộp báo "Thanh toán thành công" kèm biên lai.
  - **Checkout:** mở lại rồi trả → 1 POST, ghi danh + biên lai, hộp báo thành công.
- Đã dừng server thử và xóa config Vite tạm. Không đụng 5220 / 5173 / DB thật.

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `pages/student/Tuition/Components/QrPaymentDialog.tsx` | **Nam** (Student) | Chỉ đổi logic tạo / hủy / hỏi trạng thái mã. Giao diện, chữ, i18n và API không đổi. Dùng ở Học phí và hộp đăng ký lớp. |
| `docs/api/QR-PAYMENT-SIM.md` | Chung | Thêm ghi chú hành vi FE (DELETE, một POST mỗi lần mở). |
