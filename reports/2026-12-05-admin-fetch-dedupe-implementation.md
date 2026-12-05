# Implementation — Giảm gọi API thừa ở cổng Admin (fetch dedupe)

Ngày: 2026-12-05. Nhánh: `hoang-branch-admin` (đã pull, không có gì mới). Yêu cầu: hết refetch khi cửa sổ lấy lại focus, không nháy khung "đang tải", không request đôi do StrictMode, chuyển trang không gọi lại thông báo.

## Đã làm

**`services/admin/useAdminApi.ts`**
- **GET dùng chung khi đang chạy** (`sharedGet`): GET giống hệt (cùng token + path) đang bay thì dùng chung một request. Nơi gọi hủy (AbortSignal) chỉ rời khỏi request; request thật bị hủy khi không còn ai chờ, sau một nhịp (`setTimeout 0`) để effect StrictMode gắn lại ngay vẫn dùng tiếp → dev chỉ còn **một** request, không còn dòng "(canceled)". Không cache kết quả; sau mỗi lệnh ghi (`send` / `upload`) GET mới luôn gọi lại máy chủ, không ghép vào request bắt đầu trước khi ghi xong.
- `send` thành công tới `consultations|payments|reviews` → `notifyNotificationsChanged()` (chuông hỏi lại một lần).
- **`useAdminQuery`**
  - Bỏ listener `focus`. Giữ sự kiện cùng tab (`courses-changed` / `consultations-changed`) và `storage` (tab khác).
  - Quay lại tab: `visibilitychange` (ẩn → hiện) và chỉ khi dữ liệu đã ≥ 60 giây.
  - Stale-while-revalidate: tải lại cùng path giữ dữ liệu cũ tới khi có dữ liệu mới. `loading` = chưa có dữ liệu cho path hiện tại (lần đầu, đổi trang / tìm kiếm) → chỉ lúc đó mới hiện khung đang tải. Thêm `refreshing` (đang tải ngầm).
- Quay lại tab sau khi lần tải trước bị lỗi (vd mất mạng rồi có lại) thì tải lại ngay, không cần chờ 60 giây.
- Nút "Tải lại" ở Yêu cầu tư vấn, ResourcePage (Khóa / GV / HV / Phòng), Đánh giá, Học phí dùng `loading || refreshing` để vẫn có spinner khi bấm.
- Hồ sơ lớp (chọn học viên để thêm) và hồ sơ học viên (chọn lớp để ghi danh): khóa chọn / nút cả khi đang tải lại ngầm (`refreshing`), như trước — tránh bấm ghi danh trùng khi danh sách chưa cập nhật.
- Kết quả GET dùng chung là chỉ đọc (ghi chú trong code): muốn sắp xếp / sửa thì sao chép trước.

**`components/layout/useNotifications.ts`** (dùng chung Admin / Giáo viên / Học viên)
- Bỏ `focus`. Hỏi khi mở layout; `POLL_MS` 30 → **60 giây**, bỏ qua khi tab ẩn, đang có request, hoặc vừa hỏi < 30 giây. Quay lại tab (`visibilitychange`) chỉ hỏi nếu lần trước ≥ 30 giây.
- Mỗi lúc một request (`inFlight`); có thay đổi trong lúc đang hỏi thì hỏi thêm đúng 1 lần sau đó. Đổi tài khoản khi request cũ đang chạy: bỏ kết quả của tài khoản cũ và hỏi lại cho tài khoản mới (không bật pop-up sai).
- Sự kiện `notifications-changed` (mới, `services/notificationEvents.ts`) + với Admin: `consultations-changed` và `storage` key `ecw_consultations_revision` → hỏi lại một lần (gộp trong 300 ms).
- Chuyển trang: đã xác minh không gọi GET (refresh đọc đường dẫn qua ref). Mở trang có chấm đỏ vẫn xóa chấm + lưu mốc "đã xem" tại máy; chỉ gửi `POST …/notifications/read` khi trang đó còn thông báo chưa đọc (giữ như cũ).

**`services/useCenterSettings.ts`** (tên trung tâm ở header/sidebar mọi cổng): `focus` → `visibilitychange`, vẫn chỉ tải lại khi dữ liệu ≥ 60 giây.

**Request `teachers?page=1&pageSize=10`**: không có component nào ở layout / header / sidebar tải danh sách giáo viên. F5 thẳng `/admin/consultations` không có request teachers (đã đo). Request đó chỉ phát sinh khi mở trang Giáo viên (ResourcePage) — Network của DevTools không xóa log khi chuyển trang trong SPA nên dòng cũ vẫn còn. Dropdown giáo viên ở Lớp học / bộ lọc chuyên môn đã lazy sẵn (`enabled` khi người dùng chạm vào).

**Docs:** `docs/api/NOTIFICATIONS.md` — nhịp hỏi mới.

## Kiểm thử

- `npm run lint` 0 lỗi (2 warning Fast Refresh có sẵn ở AuthContext / LanguageContext), `npm run typecheck` 0 lỗi, `npm run build` OK.
- Chrome headless + CDP đếm request `/api/` thật trên Vite dev (StrictMode bật) + API thử 5221 / DB `EnglishCenterDb_Test` (không đụng 5220 / 5173 / DB thật). Kết quả **18/18 PASS** (lần chạy đầy đủ có pha ẩn tab 65 giây):
  - a) F5 `/admin/consultations`: đúng 1 `consultations?…` + 1 `notifications?…`, không request bị hủy, không `teachers`. Ngoài ra chỉ có `admin/profile` (avatar/tên ở header) và `public/center` (tên trung tâm) — mỗi cái 1 lần, không lặp khi chuyển trang.
  - b) `blur`/`focus` cửa sổ 5 lần → 0 request.
  - c) Bấm "Lớp học" ở sidebar → chỉ `classes?page=1&pageSize=10&status=active`, không gọi thông báo; quay lại "Yêu cầu tư vấn" → 1 GET danh sách, không gọi thông báo.
  - d) Ẩn tab 65 giây → 0 request trong lúc ẩn (lượt hỏi 60 giây bị bỏ qua); hiện lại → 1 `notifications` + 1 danh sách (+ 1 `public/center` vì đã cũ ≥ 60 giây). Không nháy khung đang tải (MutationObserver theo dõi suốt lúc tải lại).
  - e) Xóa một yêu cầu tư vấn → 1 `DELETE`, 1 GET danh sách, 1 GET thông báo; dòng biến mất, không nháy khung đang tải.
  - f) Tab thứ hai gửi yêu cầu tư vấn (như form public: POST + `localStorage`) → tab 1: 1 GET danh sách (hiện dòng mới) + 1 GET thông báo (+ `POST …/read` vì đang mở đúng trang).
  - g) Cổng Học viên (dùng chung hook): F5 → đúng 1 `student/notifications`, focus không gọi lại thông báo.
  - Không có lỗi console / exception.
- Chưa đo bằng tay trên DevTools thật của Hoàng: cần khởi động lại Vite 5173 (hoặc chỉ F5) để nhận code mới.

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `components/layout/useNotifications.ts` | Dùng chung Admin / Teacher (Duy) / Student (Nam) | Hỏi thông báo ít hơn: 60 giây thay 30 giây, không hỏi khi focus, quay lại tab chỉ hỏi nếu ≥ 30 giây. Giao diện / chấm đỏ / pop-up / đánh dấu đã đọc giữ nguyên. |
| `services/useCenterSettings.ts` | Dùng chung mọi cổng + public | `focus` → `visibilitychange` (vẫn chỉ khi dữ liệu ≥ 60 giây). |
| `services/notificationEvents.ts` | Mới | Tên sự kiện + hàm phát `notifications-changed`. |
| `pages/admin/Components/Api/ResourcePage.tsx`, `Consultations/Consultations.tsx`, `Payments/PaymentsManagement.tsx`, `Reviews/ReviewsManagement.tsx` | Admin — `app/frontend/CLAUDE.md` ghi `src/pages/admin/` là của Duy: **báo Duy** | Chỉ đổi `loading` của nút "Tải lại" (thêm `refreshing`). |
| `pages/admin/Classes/ClassProfile.tsx`, `pages/admin/Components/Api/AccountProfile.tsx` | Admin (Duy) | Thêm `refreshing` vào điều kiện khóa chọn / nút ghi danh. |
| `services/admin/useAdminApi.ts` | Admin (dùng bởi mọi trang Admin) | `useAdminQuery` trả thêm `refreshing`; `loading` giờ chỉ đúng khi chưa có dữ liệu cho path hiện tại. |

Review: `reports/2026-12-05-admin-fetch-dedupe-review.md` (đã sửa 4 phát hiện, chạy lại kiểm thử 18/18 PASS).

## Ghi chú cho vùng khác (không sửa)

- **Nam (Student):** `useStudentQuery` (`services/student/useStudentApi.ts`) cùng kiểu cũ: nghe `focus` (vd focus lại cửa sổ gọi lại `student/dashboard`) và StrictMode tạo request đôi bị hủy (`student/dashboard`, `student/profile`). Có thể áp dụng cùng cách (bỏ `focus`, dùng chung request đang chạy, giữ dữ liệu cũ khi tải lại).
- `services/sharedResource.ts` (danh sách public: khóa học, GV, bài viết) vẫn nghe `focus` nhưng chỉ tải lại khi dữ liệu ≥ 60 giây — ngoài phạm vi Admin, chưa đổi.
- Lượt hỏi định kỳ 60 giây khi tab đang hiện chưa được đo riêng (logic giữ như cũ, chỉ đổi chu kỳ + điều kiện bỏ qua).
