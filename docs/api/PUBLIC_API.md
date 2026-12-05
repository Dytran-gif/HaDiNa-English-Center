# API công khai cho khách (SPEC, CHƯA CODE)

> 2026-11-27: Classes no longer store Code or MeetingUrl. Class responses use id/name; references use classId/className. Student/course codes remain separate. Public open_classes use id/name, not code. See CLASS-FIELDS.md.

> **Trạng thái: đề xuất** (plan 40). Không cần token: `[AllowAnonymous]`, nằm ở `Controllers/Public/`.
> **Không** trả dữ liệu riêng tư: email / SĐT giáo viên, bài nháp, thông tin học viên.

| Method | URL | Mô tả | |
|---|---|---|---|
| GET | `/api/public/settings` | `{ name, logoUrl, address, phone, homepageImages: [{ url, altText }] }` | ⬜ |
| GET | `/api/public/courses?search=` | `[{ id, slug?, name, description, bandFrom, bandTo, totalSessions, sessionsPerWeek, tuition, discountPercent, finalTuition }]` | ⬜ |
| GET | `/api/public/courses/{idOrSlug}` | Chi tiết + `upcomingClasses` (lớp `Upcoming` còn chỗ: tên, ngày khai giảng, lịch tuần, `seatsLeft`) + syllabus | ⬜ |
| GET | `/api/public/teachers` | `[{ id, slug?, fullName, specialty, degree, avatarUrl, ratingAverage, ratingCount }]` (chỉ `Teaching`) | ⬜ |
| GET | `/api/public/teachers/{idOrSlug}` | + lớp đang dạy, vài nhận xét đánh giá (ẩn tên học viên) | ⬜ |
| GET | `/api/public/posts` | Bài `Published` đã tới ngày đăng, mới nhất trước: `[{ id, slug, title, category, thumbnailUrl, publishedAt, content[] }]` | ✅ |
| GET | `/api/public/posts/{slug}` | Chi tiết bài. 404 nếu là nháp / chưa tới ngày đăng / không có | ✅ |
| POST | `/api/public/contact` | (tùy chọn) form tư vấn `{ fullName, phone, email?, courseId?, message }`. Cần bảng mới | ⬜ |

**Cần chốt (plan 40):** FE đang dùng route theo **slug** (`/courses/:slug`, `/teachers/:slug`, `/blog/:slug`; trước 05/12/2026 là `/khoa-hoc/:slug`, `/giao-vien/:slug`), DB chưa có cột `Slug`.
- (a) Thêm cột `Slug` cho `Course`, `Teacher`, `Post` + migration, hoặc
- (b) Đổi route FE sang `:id`.


## Cập nhật 2026-11-25
Xem [CAP-NHAT-2026-11-25.md](CAP-NHAT-2026-11-25.md) — mã lớp, học phí nhiều phiếu/xác nhận, đăng ký theo lớp, đánh giá GV. Các mục cũ mâu thuẫn với file đó coi như đã thay.
