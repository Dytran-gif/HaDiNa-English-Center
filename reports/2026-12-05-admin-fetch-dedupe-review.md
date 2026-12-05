# Review — Giảm gọi API thừa ở cổng Admin

Ngày: 2026-12-05. `/code-review medium` trên thay đổi chưa commit. Báo cáo triển khai: `2026-12-05-admin-fetch-dedupe-implementation.md`.

## Đã sửa

| # | Mức | Vấn đề | Sửa |
|---|---|---|---|
| 1 | Quan trọng | `useNotifications`: đổi tài khoản khi request cũ đang chạy → lượt hỏi cho tài khoản mới bị bỏ, kết quả của tài khoản cũ ghi vào chuông. | Ghi tài khoản của request đang chạy; khác tài khoản thì hỏi lại 1 lần cho tài khoản hiện tại (đọc qua ref); kết quả về muộn của tài khoản cũ bị bỏ; mốc "lần trước" (pop-up) reset khi đổi tài khoản. |
| 2 | Quan trọng | `useAdminQuery`: tải lỗi (mất mạng) rồi quay lại tab không tự thử lại (chỉ thử khi dữ liệu thành công đã ≥ 60 giây). | Quay lại tab: tải lại nếu lần trước lỗi **hoặc** dữ liệu đã cũ. |
| 3 | Quan trọng | `loading` không còn bật khi tải lại ngầm → nơi dùng `loading` để khóa thao tác (chọn học viên ở Hồ sơ lớp, chọn lớp ở Hồ sơ học viên) để mở trong lúc danh sách đang cập nhật. | Thêm `refreshing` vào các điều kiện khóa đó. Dashboard / Cài đặt chỉ dùng `loading` cho khung đang tải → giữ dữ liệu cũ khi tải lại là đúng ý. |
| 5 | Nhỏ | Các nơi chờ chung nhận cùng một object kết quả. | Ghi chú "chỉ đọc, muốn sắp xếp / sửa thì sao chép" trong `useAdminApi.ts` (các nơi hiện tại đều đã sao chép trước khi sort). |

Sau khi sửa: lint / typecheck / build xanh; kiểm thử trình duyệt chạy lại 18/18 PASS.

## Không sửa

| # | Vấn đề | Lý do |
|---|---|---|
| 4 | Bỏ `focus`: dashboard để ở cửa sổ khác luôn hiện sẽ không tự cập nhật khi chỉ chuyển focus qua lại. | Đúng yêu cầu ("không refetch chỉ vì focus"). Vẫn cập nhật khi: tab ẩn → hiện (≥ 60 giây), sự kiện cùng tab / tab khác, bấm Tải lại. |
| 6 | (Plan 16) Mã QR đăng ký lớp đang học tạo lúc 23:59 và trả sau 0:00 → số buổi còn lại đổi → 409, mã `Failed`; deadlock 1205 cũng thành `Failed`. | Ngoài phạm vi task này. Hành vi hiện tại có chủ đích (409 "học phí vừa thay đổi, tạo mã QR mới"); có thể cải tiến sau: ghim ngày báo giá trong phiên QR, coi deadlock là lỗi thử lại được. |
| 7 | Sửa file trong `src/pages/admin/` (Duy theo `app/frontend/CLAUDE.md`). | Đã liệt kê trong "Ảnh hưởng vùng khác" của báo cáo triển khai để Hoàng báo Duy. |

## Kết luận

PASS.
