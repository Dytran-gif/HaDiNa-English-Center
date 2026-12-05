# Implementation — Đổi đường dẫn trang PUBLIC sang tiếng Anh

Ngày: 2026-12-05. Nhánh: `hoang-branch-admin` (khớp `origin`). Chỉ đổi **URL**; chữ trên giao diện vẫn tiếng Việt, slug trong DB giữ nguyên.

| Cũ | Mới |
|---|---|
| `/ve-chung-toi` | `/about` |
| `/khoa-hoc`, `/khoa-hoc/:slug` | `/courses`, `/courses/:slug` |
| `/giao-vien`, `/giao-vien/:slug` | `/teachers`, `/teachers/:slug` |
| `/lien-he` | `/contact` |
| `/dang-nhap` | `/login` |
| `/dang-ky` | `/register` |
| `/tai-khoan` | `/account` |
| `/thanh-toan-qr/:token` | `/qr-payment/:token` |

`/blog`, `/blog/:slug`, `/student/*`, `/teacher/*`, `/admin/*` không đổi.

## Đã làm

**1. Gom đường dẫn về một chỗ: `src/data/publicPaths.ts` (mới)**
- `paths`: hằng số + hàm dựng link (`paths.course(slug)`, `paths.teacher(slug)`, `paths.qrPayment(token)`; có `encodeURIComponent`, slug ASCII hiện tại không đổi gì khi mã hóa).
- `routePaths`: pattern cho `<Route path>`.
- `loginPath({ returnTo, course })`, `registerPath({ course, returnTo })`: dựng query bằng `URLSearchParams`, bỏ giá trị rỗng.
- `LEGACY_PATHS`: bảng cũ → mới, **nơi duy nhất** trong FE còn đường dẫn tiếng Việt.
- `normalizeLegacyPath`: đổi tiền tố cũ, giữ phần sau (slug / token), query, hash.
  - Chỉ khớp nguyên đoạn: `/khoa-hocx` không bị đổi.
  - Không phân biệt hoa thường, giống route của react-router.
- `portalRoleOf`: nhận cổng theo đúng một đoạn đường dẫn (`/teacher`, `/teacher/...` là cổng giáo viên; `/teachers` là trang public). Không phân biệt hoa thường.
- `safeReturnTo(raw, role)`:
  - chỉ nhận đường dẫn trong web: phải bắt đầu bằng `/`, rồi trình duyệt tự phân tích bằng `new URL` và phải cùng origin. Vì vậy chặn được `//evil.com`, `/\evil.com`, `/<tab>/evil.com`;
  - chuẩn hóa đường dẫn cũ;
  - bỏ qua `/login` / `/register` (kể cả `/Login/`) và cổng của vai trò khác.

**2. Cập nhật mọi chỗ dùng** (không còn chuỗi đường dẫn viết tay):
- **Route và menu:** `routes.tsx`; header (menu chính, 3 menu con, 4 nút Đăng nhập / Đăng ký desktop và mobile); footer; `PageShell` (tiêu đề trang Đăng nhập / Đăng ký); `siteConfig` (menu chính, link chính sách).
- **Khối trang chủ và component dùng chung:** Hero, AboutTeaser, CourseShowcase, CourseSurvey, HomeFaq, CourseCard, MiniCta, TeacherCard.
- **Trang:** CourseDetail (nút quay lại, link giáo viên); TeacherDetail (nút quay lại); Login; Register; Profile (`/account`).
- **Trang của vùng khác:** QrPaymentDialog (nội dung mã QR); PublicProfileCard của giáo viên; nút đăng nhập ở AdminLayout.

**3. Chuyển hướng tương thích ngược: `components/LegacyRedirect.tsx` (mới)**
- `routes.tsx` sinh một route `${from}/*` cho mỗi dòng của `LEGACY_PATHS`. Route này khớp cả đường dẫn gốc lẫn đường dẫn con.
- `LegacyRedirect` dùng `<Navigate replace>` tới `normalizeLegacyPath(pathname) + search + hash`, nên nút Back không quay lại URL cũ.
- Đường dẫn không đổi được (vd mã hóa lạ `/kho%61-hoc`) hiện trang 404, không chuyển hướng vòng về chính nó.
- Route `*` (trang 404) giữ nguyên ở cuối.

**4. Quay lại trang đang mở sau khi đăng nhập** (trước đây chưa có)
- `ProtectedRoute`: khi chưa đăng nhập, chuyển sang `/login?returnTo=<pathname+search+hash>`. Sai vai trò vẫn về `/` như cũ.
- `Login`: sau khi đăng nhập, đi tới `safeReturnTo(returnTo, role)`.
  - Không có `returnTo` hợp lệ thì giữ luồng cũ: `?course=` với học viên, còn lại `/<role>`.
  - Bây giờ dùng `replace: true`, nên nút Back không quay về trang đăng nhập.
- Link "Đăng ký" trên trang Login và link "Đăng nhập" trên trang Register mang theo `returnTo`. Register tự đăng nhập xong cũng đi tới `returnTo` (nếu hợp lệ cho học viên).
- `returnTo` tiếng Việt cũ (vd `/dang-nhap?returnTo=/khoa-hoc/x`) được chuẩn hóa thành `/courses/x`.
- Profile (`/account`) khi chưa đăng nhập: `/login?returnTo=%2Faccount`. Khi đã đăng nhập thì như cũ: về trang hồ sơ / dashboard theo vai trò.

**5. `/teachers` và `/teacher/*` không lẫn nhau**
- react-router so khớp theo đoạn, và `portalRoleOf` cũng vậy.
- Header dùng `NavLink` với đường dẫn mới, nên mục "Giáo viên" sáng trên `/teachers` và `/teachers/:slug`. Trong cổng giáo viên không có header public.

**6. Backend** (chỉ sửa chú thích, không có logic route nào dựa vào các đường dẫn này): `Entities/Course.cs`, `Dtos/Admin/CourseRequest.cs`, `Controllers/TeacherPortal/TeacherPublicProfileController.cs`, `Services/QrPaymentSimulator.cs`, `Controllers/Public/QrPaymentsController.cs`.
- `NotificationService` chỉ trỏ `/admin/...`, nên không có link public nào phải đổi.
- Các link khác do API trả về cũng không có đường dẫn public.

**7. Docs:**
- `docs/api/README.md`: thêm mục "Đường dẫn trang public" với bảng cũ → mới, cách FE dựng link và luồng `returnTo`.
- Đổi đường dẫn trong: `docs/api/CONSULTATIONS.md`, `PUBLIC-COURSES.md`, `PUBLIC_API.md`, `QR-PAYMENT-SIM.md`, `STUDENT-REGISTRATION.md`; `docs/admin/FE-ADMIN.md`; `.claude/context/architecture.md`, `auth.md` (luồng ProtectedRoute + `returnTo`), `frontend.md` (dùng `publicPaths.ts`); `app/frontend/CLAUDE.md`.

## Không đổi (cố ý)

- **Nội dung bài blog trong DB không viết lại.** Link cũ trong bài (`/khoa-hoc/...`, `/lien-he`...) vẫn chạy nhờ chuyển hướng, giữ nguyên slug / query / hash.
- **Slug trong DB giữ nguyên.** Đây là giá trị slug, không phải đường dẫn, và vẫn hợp lệ dưới đường dẫn mới (vd `/courses/khoa-hoc-12`):
  - slug mặc định `"khoa-hoc"` (`CoursesController.cs:83`) và `"giao-vien"` (`TeachersController.cs:251`, `TeacherPublicProfileController.cs:67`);
  - slug `khoa-hoc-{Id}` / `giao-vien-{Id}` sinh trong 2 migration (`docs/DATABASE.md` cũng ghi slug này).
- `RegisterCta.tsx` `id="dang-ky-tu-van"` là anchor trong trang, không phải đường dẫn; không link nào trỏ tới, nên để nguyên.
- Tài liệu lịch sử (`plans/*`, `docs/do-an/*`, `docs/BAN-GIAO.md`, các report cũ) giữ nguyên vì là ghi chép tại thời điểm đó.

## Kiểm thử

- **FE:** `npm run lint` exit 0 (chỉ 2 warning Fast Refresh có sẵn ở AuthContext / LanguageContext); `npm run typecheck` 0 lỗi; `npm run build` OK.
- **BE:** `dotnet build` 0 lỗi (48 warning có sẵn). Build ra thư mục tạm vì `bin` đang bị API 5220 khóa.
- **Grep `app/`** (bỏ `node_modules`, `dist`, `bin`, `obj`) tìm `ve-chung-toi|khoa-hoc|giao-vien|lien-he|dang-nhap|dang-ky|tai-khoan|thanh-toan-qr`. Chỉ còn:
  - bảng `LEGACY_PATHS` và 2 dòng chú thích (`publicPaths.ts`, `LegacyRedirect.tsx`);
  - 3 slug mặc định ở BE và 2 migration (slug DB);
  - anchor `dang-ky-tu-van`.
- **Trình duyệt:** Chrome headless + CDP, chạy trên Vite thử 5174 → API thử 5221 → DB `EnglishCenterDb_Test`. Không đụng 5220 / 5173 / DB thật. Đã dừng server thử và xóa config Vite tạm.
  - **Hàm trong `publicPaths.ts`**, gọi thẳng trong trình duyệt qua module Vite:
    - normalize (có slug, query, hash; `/khoa-hocx` không bị đổi);
    - `portalRoleOf` (`/teachers` → null, `/teacher` / `/teacher/...` / `/teacher?x` → teacher);
    - `safeReturnTo` (từ chối `//evil.com`, `/\evil.com`, `https://…`, cổng vai trò khác, `/login` / `/register`; chuẩn hóa đường dẫn cũ);
    - `loginPath` / `registerPath`.
  - **Header và footer (khách):**
    - mọi link dùng đường dẫn mới, không còn đường dẫn cũ (cả link trong trang chủ);
    - 8 trang hiện đúng và mục menu sáng đúng: `/`, `/about`, `/courses`, `/teachers`, `/blog`, `/contact`, `/courses/:slug` (Khoá học), `/teachers/:slug` (Giáo viên);
    - bấm từng link trên header điều hướng đúng (Về chúng tôi, Khoá học, Giáo viên, Blog, Liên hệ, Đăng nhập, Đăng ký);
    - rê chuột vào menu con: giáo viên → `/teachers/:slug`, khóa học → `/courses/:slug`, bấm vào mở đúng trang;
    - menu mobile 390 px sáng "Giáo viên" trên `/teachers`.
  - **Thẻ và link trong trang:**
    - thẻ khóa học → `/courses/:slug`;
    - trang chi tiết khóa: nút quay lại `/courses`, link giáo viên `/teachers/:slug` mở đúng trang;
    - thẻ giáo viên → `/teachers/:slug`, nút quay lại `/teachers`;
    - Liên hệ có form;
    - slug khóa không tồn tại → trang 404.
  - **URL cũ:**
    - `/ve-chung-toi`, `/ve-chung-toi?a=1#b`, `/khoa-hoc?level=b1#top`, `/khoa-hoc/:slug?x=1#lop`, `/giao-vien`, `/giao-vien/:slug#bio`, `/lien-he?ref=blog`, `/dang-nhap?course=5`, `/dang-ky?course=5`, `/thanh-toan-qr/abc123?x=1`, `/khoa-hoc/` → đường dẫn mới, giữ nguyên query và hash;
    - `/tai-khoan` → `/account` → `/login?returnTo=%2Faccount` (khách) hoặc `/student/dashboard` (học viên).
  - **404:** `/khong-ton-tai`, `/khoa-hocx`, `/coursesx`, `/teachersabc`, `/teacherx`, `/abc/def`.
  - **Đăng nhập rồi quay lại** (học viên mới tạo trên DB test):
    - `/student/tuition?tab=x#top` → `/login?returnTo=…`; link Đăng ký giữ `returnTo`;
    - đăng nhập bằng form → quay lại `/student/tuition?tab=x#top`;
    - học viên mở `/teacher/dashboard` → `/`;
    - `/dang-nhap?returnTo=/khoa-hoc/:slug` → `/login?...` → đăng nhập → `/courses/:slug`.
  - **QR:**
    - **Checkout lớp ở Khóa học:**
      - "Mô phỏng quét mã" mở `http://localhost:5174/qr-payment/<token>`;
      - trang ngân hàng hiện đúng số tiền;
      - trả tiền thành công, học viên thấy "Thanh toán thành công" kèm số biên lai.
    - **QR học phí:**
      - mở `/qr-payment/<token>`;
      - **mở bằng đường dẫn cũ `/thanh-toan-qr/<token>` cũng chuyển sang trang ngân hàng** (mã QR in trước khi đổi vẫn dùng được);
      - trả thành công, hộp thoại học phí báo thành công.
  - **Đăng xuất:**
    - đăng xuất từ cổng học viên → về `/`, phiên đăng nhập đã bị xóa;
    - sau đó mở `/student` → `/login?returnTo=%2Fstudent`.
  - **Giáo viên:**
    - `teacher@demo.com` đăng nhập qua `/login?returnTo=%2Fteacher%2Fdashboard` → `/teacher/dashboard` hiện cổng giáo viên;
    - `/teacher` → `/teacher/dashboard`;
    - giáo viên vẫn mở được `/teachers` (trang public, mục "Giáo viên" sáng);
    - link hồ sơ public ở `/teacher/profile` → `/teachers/:slug`, mở đúng trang.
  - **Kết quả:**
    - Lần chạy đầu: 66/71 pass. 5 lỗi đều không phải lỗi của thay đổi này:
      - 2 lỗi do script đặt kỳ vọng sai: menu con giáo viên chỉ tải khi rê chuột thật; `/account` khi đã đăng nhập vốn chuyển về dashboard;
      - 2 lỗi do script tìm hộp thoại đăng xuất bằng `[role=dialog]`, trong khi đó là `<dialog>`;
      - 1 lỗi QR học phí là lỗi dev có sẵn, xem "Ghi chú cho vùng khác".
    - Chạy lại các phần đó với script đã sửa, kèm 2 kiểm tra thêm cho link hồ sơ giáo viên: 15/15 pass.
    - **Sau khi sửa theo review** (xem `2026-12-05-english-public-paths-review.md`):
      - chạy lại toàn bộ: **85/85 pass**, có thêm ca hoa thường, `returnTo` chứa tab / `../`, và `/kho%61-hoc` → 404;
      - đăng nhập thật bằng form với `returnTo` độc (`/\t/evil.com`, `/Login/`, `/\evil.com`): vào `/student/dashboard`, không lỗi (3/3).

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `src/routes.tsx` | **Dùng chung** | Route public dùng `routePaths.*` + route chuyển hướng đường dẫn cũ. Route `/student`, `/teacher`, `/admin`, `/blog`, 404 không đổi. |
| `components/ProtectedRoute.tsx` | Nền auth (Hoàng), mọi cổng dùng | Chưa đăng nhập → `/login?returnTo=<trang đang mở>` (trước: `/dang-nhap`). Sai vai trò vẫn về `/`. |
| `components/ui/CourseCard.tsx`, `MiniCta.tsx`, `TeacherCard.tsx` | **Dùng chung** (`components/ui`) | Chỉ đổi link sang `paths.*`. |
| `data/siteConfig.ts` | Public (Hoàng) | Menu chính + link chính sách dùng `paths.*`. |
| `pages/student/Tuition/Components/QrPaymentDialog.tsx` | **Nam** (Student) | Mã QR chứa `/qr-payment/<token>` (trước: `/thanh-toan-qr/<token>`, mã cũ vẫn dùng được). Chỉ đổi 1 dòng `payUrl` + chú thích. |
| `pages/teacher/Profile/PublicProfileCard.tsx` | **Duy** (Teacher) | Link "hồ sơ public" → `/teachers/:slug` + chú thích. |
| `pages/admin/Layout/AdminLayout.tsx` | **Duy** (Admin) | Nút "Đăng nhập" trong thông báo hết phiên → `/login`. |
| BE: `Entities/Course.cs`, `Dtos/Admin/CourseRequest.cs`, `Controllers/TeacherPortal/TeacherPublicProfileController.cs`, `Services/QrPaymentSimulator.cs`, `Controllers/Public/QrPaymentsController.cs` | Dùng chung / Duy / Hoàng | Chỉ chú thích. |
| Docs: `docs/api/*` (6 file), `docs/admin/FE-ADMIN.md`, `.claude/context/architecture.md`, `auth.md`, `frontend.md`, `app/frontend/CLAUDE.md` | Chung | Đường dẫn mới + bảng ánh xạ. |

**Cần báo nhóm:** từ nay link tới trang public phải lấy từ `src/data/publicPaths.ts` (`paths.*`, `loginPath`, `registerPath`), không viết tay `"/courses"`. Bookmark và link cũ vẫn chạy.

## Ghi chú cho vùng khác (không sửa)

- **Nam (Student) — `QrPaymentDialog`:** lỗi có sẵn, không do thay đổi này, và chỉ xảy ra ở dev.
  - Hiện tượng:
    - StrictMode chạy effect "tạo mã khi mở hộp" hai lần, nên có 2 request `POST qr-sessions`;
    - nếu máy chủ xử lý request thứ hai trước, mã thứ nhất thay thế mã thứ hai;
    - hộp thoại (giữ kết quả của lần tạo sau) hiện ngay "Mã QR này đã được thay", phải bấm "Tạo mã QR mới".
  - Gặp 1 trong 3 lần mở hộp QR khi kiểm thử. Bản build production chạy effect một lần nên không bị.
  - Hướng sửa nếu muốn: hủy / hoãn tạo mã trong cleanup của effect (như `sharedGet` bên Admin), hoặc bỏ qua mã do lần tạo cũ sinh ra.
  - **Đã sửa** cùng ngày: xem `2026-12-05-qr-dialog-strictmode-race-implementation.md`.

## Việc của Hoàng

- Vite 5173 tự nhận code mới (HMR). API 5220 không cần khởi động lại (BE chỉ đổi chú thích).
- Commit gồm 2 file mới: `src/data/publicPaths.ts`, `src/components/LegacyRedirect.tsx`.
