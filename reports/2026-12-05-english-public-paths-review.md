# Review — Đổi đường dẫn trang public sang tiếng Anh

Ngày: 2026-12-05. `/code-review medium` trên thay đổi chưa commit. Báo cáo triển khai: `2026-12-05-english-public-paths-implementation.md`.

## Đã sửa

| # | Mức | Vấn đề | Sửa |
|---|---|---|---|
| 1 | Quan trọng | Route cũ `${from}/*` của react-router **không phân biệt hoa thường**, nhưng `normalizeLegacyPath` lại phân biệt. `/Khoa-Hoc/x` hay `/DANG-NHAP` vào `LegacyRedirect`, đường dẫn không đổi, `<Navigate>` chuyển về chính nó → trang trắng. Trước thay đổi, URL này vẫn mở được trang. | `normalizeLegacyPath` so tiền tố không phân biệt hoa thường. `LegacyRedirect` nếu vẫn không đổi được (vd `/kho%61-hoc`) thì hiện trang 404, không chuyển hướng vòng. `portalRoleOf` cũng không phân biệt hoa thường (`/Teacher/...`). |
| 2 | Quan trọng | `safeReturnTo` chỉ chặn `//` và `/\` ở đầu chuỗi. `returnTo=%2F%09%2Fevil.com` (có ký tự tab) lọt qua; trình duyệt bỏ tab nên hiểu là `//evil.com`. Hậu quả: `navigate(…, { replace: true })` ném SecurityError, form báo lỗi dù đã đăng nhập; nếu sau này đổi sang push thì sẽ thật sự sang trang ngoài. | Để trình duyệt tự phân tích: `new URL(raw, location.origin)` và bắt buộc cùng origin. Dùng `pathname + search + hash` đã phân tích, nên đã bỏ ký tự lạ và tính sẵn `../` trước khi kiểm vai trò. |
| 3 | Nhỏ | Kiểm "không quay lại trang đăng nhập / đăng ký" so khớp chính xác; `/Login/`, `/REGISTER?x` lọt qua → đăng nhập xong lại thấy form đăng nhập. | So bằng chữ thường, bỏ `/` cuối. |

Sau khi sửa:
- lint / typecheck / build xanh.
- Kiểm thử trình duyệt (DB test) chạy lại toàn bộ: **85/85 PASS**. Có thêm ca:
  - tab / xuống dòng trong `returnTo`;
  - `/Login/`, `/REGISTER`, `/Teacher/...`, `/student/../admin/x`;
  - `/Khoa-Hoc/:slug?x=1#y`, `/DANG-NHAP?course=2`, `/Giao-Vien` → đường dẫn mới;
  - `/kho%61-hoc` → 404.
- Đăng nhập thật bằng form với `returnTo` = `/\t/evil.com`, `/Login/`, `/\evil.com`: vào `/student/dashboard`, không lỗi, không rời web (3/3).

## Không sửa

| # | Vấn đề | Lý do |
|---|---|---|
| 4 | Sửa file của vùng khác: `pages/admin/Layout/AdminLayout.tsx`, `pages/teacher/Profile/PublicProfileCard.tsx` (Duy), `pages/student/Tuition/Components/QrPaymentDialog.tsx` (Nam), file dùng chung `routes.tsx`, `components/ui/*`. | Yêu cầu task là cập nhật **mọi** chỗ dùng đường dẫn cũ; mỗi file chỉ đổi link sang `paths.*` (+ chú thích). Đã liệt kê trong "Ảnh hưởng vùng khác" để Hoàng báo Duy / Nam trước khi merge. |

## Kết luận

PASS.
