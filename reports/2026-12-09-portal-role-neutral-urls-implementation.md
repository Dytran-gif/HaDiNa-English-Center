# Implementation — Cổng sau đăng nhập không lộ vai trò trên URL (`/portal`)

Ngày: 2026-12-09. Nhánh: `hoang-branch-admin`. Yêu cầu của thầy: URL không hiện `/admin` (hay vai trò khác), người dùng không thể đoán URL để vào trang của vai trò khác.

## Cách làm

- `/admin/*`, `/teacher/*`, `/student/*` → **một tiền tố chung `/portal/*`**, ví dụ `/admin/payments` → `/portal/payments`, `/teacher/attendance` → `/portal/attendance`.
- `routes.tsx` chọn cây trang theo `user.role` trong phiên đăng nhập. Mỗi lúc chỉ cây của vai trò đang đăng nhập được khai báo dưới `/portal`:
  - Admin mở `/portal/payments` → trang Học phí của Admin;
  - học viên hoặc giáo viên mở cùng URL → **404**. Trang của vai trò khác không tồn tại với họ, nên URL không cho biết trang đó có hay không;
  - chưa đăng nhập → `/login?returnTo=/portal/...`, đăng nhập xong quay lại đúng trang.
- **Lớp bảo vệ thật vẫn là API:** `api/admin|teacher|student/...` kiểm tra vai trò theo JWT. Sai vai trò → 403, không đổi. Giấu URL chỉ là lớp ngoài.
- **Link cũ** `/admin/...`, `/teacher/...`, `/student/...` (bookmark, link đã gửi) tự chuyển sang `/portal/...` (giữ query / hash) rồi áp dụng luật trên. Ví dụ học viên gõ `/admin/payments` sẽ đến `/portal/payments` và thấy 404.
- `returnTo` trỏ vào link cổng cũ của vai trò khác (vd học viên với `returnTo=/admin/payments`) bị bỏ qua.

## File đã sửa

- **Nền chung (Hoàng):**
  - `data/publicPaths.ts`: thêm `PORTAL`, `portalPath()`; thêm 3 dòng chuyển hướng cổng cũ vào `LEGACY_PATHS`; `safeReturnTo` loại link cổng cũ của vai trò khác;
  - `routes.tsx`: cây trang theo vai trò dưới `/portal`;
  - `pages/Login.tsx`, `Register.tsx`, `Profile.tsx`: sau khi đăng nhập về `/portal` (dashboard).
- **Trang cổng:** chỉ đổi chuỗi đường dẫn `"/admin|teacher|student/..."` thành `"/portal/..."`, 144 chỗ trong 29 file (menu, tiêu đề trang, nút, link chi tiết, `navigate`). Không đổi giao diện, logic hay API.
- **BE:** `Controllers/Admin/NotificationsController.cs`, link biên lai QR trong thông báo → `/portal/payments?...`.
- **Docs:** `docs/api/README.md` (thêm mục cổng `/portal`), `docs/api/NOTIFICATIONS.md`, `.claude/context/architecture.md`, `frontend.md`, `auth.md`.

## Kiểm thử

- `npm run lint` exit 0 (2 warning Fast Refresh có sẵn); `npm run typecheck` 0 lỗi; `npm run build` OK; `dotnet build` 0 lỗi.
- Grep `src/`: không còn chuỗi đường dẫn `/admin`, `/teacher`, `/student`, trừ 3 dòng chuyển hướng trong `publicPaths.ts` (các kết quả khác là đường dẫn import thư mục mã nguồn).
- **Chrome headless trên Vite dev** 5174 → API thử 5221 → DB `EnglishCenterDb_Test`. **42/42 PASS**:
  - **Chưa đăng nhập:** `/portal/payments` → `/login?returnTo=…`; `/admin/payments?tab=receipts` → `/portal/...` → login.
  - **Admin:**
    - đăng nhập bằng form → quay lại `/portal/payments?tab=receipts`;
    - đi hết 12 trang trong menu, tất cả dưới `/portal`, không trang nào còn link có vai trò;
    - chi tiết học viên và lớp, nút quay lại;
    - `/admin/classes?action=create` và `/admin/users` cũ chuyển đúng; F5 vẫn ở nguyên trang; `/account` → `/portal/profile`;
    - `/portal/tuition`, `/portal/attendance` → 404;
    - link thông báo biên lai dùng `/portal/payments?...`.
  - **Học viên:**
    - 6 trang menu đều dưới `/portal`;
    - `/portal/payments`, `/portal/settings`, `/portal/teachers`, `/portal/attendance`, `/portal/students/1` → 404;
    - gõ `/admin/payments` → 404; token học viên gọi `api/admin/payments` → 403;
    - `/student/tuition` cũ → `/portal/tuition`.
  - **Giáo viên:**
    - 8 trang menu và chi tiết lớp dưới `/portal`;
    - `/portal/payments`, `/portal/tuition`, `/portal/settings`, `/portal/rooms` → 404;
    - `/teachers` (public) vẫn là trang public; `/teacher/dashboard` cũ → `/portal/dashboard`;
    - token giáo viên gọi `api/student/tuition` → 403.
  - **Đăng xuất** → `/`. Học viên đăng nhập với `returnTo=/admin/payments` → bỏ qua, vào `/portal/dashboard`.
- Đã dừng server thử, xóa config Vite tạm. Không đụng 5220 / 5173 / DB thật.

## Lưu ý

- API 5220 đang chạy là bản cũ. Khởi động lại để link thông báo biên lai dùng `/portal/...`; trước khi khởi động lại, link cũ `/admin/...` vẫn chuyển đúng.
- Docs lịch sử (`docs/admin/ADMIN-SPEC.md`, `FE-ADMIN.md`, `AUDIT-ADMIN.md`, `plans/*`, report cũ) còn ghi `/admin/...` vì là ghi chép tại thời điểm viết. Bảng ánh xạ nằm ở `docs/api/README.md`.

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `src/routes.tsx` | **Dùng chung** | Cây trang theo vai trò dưới `/portal` (đọc `useAuth()`); route `/admin`, `/teacher`, `/student` thành chuyển hướng. |
| `pages/admin/**` (10 file), `data/AdminData/pageTitles.ts`, `sidebarMenuItems.ts` | **Duy** | Chỉ đổi chuỗi `/admin/...` → `/portal/...`. |
| `pages/teacher/**` (10 file), `data/TeacherData/pageTitles.ts` | **Duy** | Chỉ đổi chuỗi `/teacher/...` → `/portal/...`. |
| `pages/student/**` (6 file) | **Nam** | Chỉ đổi chuỗi `/student/...` → `/portal/...`. |
| `components/layout/useNotifications.ts` | Dùng chung 3 cổng | Đường dẫn trang của từng loại thông báo → `/portal/...`. |
| BE `Controllers/Admin/NotificationsController.cs` | Admin | Link biên lai → `/portal/payments?...`. |

**Báo nhóm:** từ nay link trong trang cổng viết `/portal/<trang>` (hoặc `portalPath("<trang>")`). Không viết `/admin/...`, `/teacher/...`, `/student/...` nữa. Trang mới khai báo trong đúng cây vai trò ở `routes.tsx`.
