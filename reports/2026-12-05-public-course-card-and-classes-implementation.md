# Thẻ khóa học thẳng hàng + lớp của khóa trên trang chi tiết — báo cáo implement

- Ngày: 05/12/2026 · Người làm: Hoàng (Public + Admin) · Nhánh: `hoang-branch-admin`

## Task 1 — CourseCard: "Thời lượng" thẳng hàng "Học phí"
| File | Thay đổi |
|---|---|
| `components/ui/CourseCard.tsx` | `dl.course-card__meta` gồm 2 cột; mỗi cột 3 hàng: nhãn · giá gốc · giá trị. "16 buổi" và giá sau giảm cùng nằm hàng 3 (`.course-card__value`). Giá gốc (`<del>`) là `<dd class="course-card__was">` hàng 2, chỉ render khi `discount_percent > 0`; có chữ ẩn "Giá gốc" cho trình đọc màn hình |
| `components/ui/CourseCard.css` | `.course-card__meta` thành grid 2 cột `minmax(0, 1fr)`; mỗi cột `grid-template-rows: auto 1.2rem auto` — hàng giá gốc **luôn giữ chỗ 1.2rem** nên thẻ không giảm giá có khối meta cao bằng thẻ có giảm giá. Bỏ `del { display: block }` và `flex-wrap` cũ. Chỉ dùng token sẵn có (`--muted`, `--ink`, `--line`) |

`components/ui` là thư mục dùng chung: chỉ sửa đúng 2 file này. Hai nơi dùng (`pages/Courses.tsx`, `components/sections/CourseShowcase.tsx`) không cần đổi.

## Task 2 — Trang chi tiết khóa: các lớp của khóa
| File | Thay đổi |
|---|---|
| `Controllers/Public/CoursesController.cs` | `open_classes`: lọc thêm `DeletedAt == null` (trước đó chỉ `EndDate >= hôm nay`; lớp lưu trữ luôn đã kết thúc nên vốn không lọt, nay lọc tường minh); thêm `max_students`; sắp xếp `Upcoming` trước theo ngày khai giảng rồi `Ongoing` (dùng `ClassCalendar.Status`). Không thêm dữ liệu riêng tư (chỉ số đếm) |
| `services/usePublicCourse.ts` | Type `PublicOpenClass` thêm `max_students` |
| `pages/CourseDetail.tsx` | Mỗi lớp: tên + Tag trạng thái (`Upcoming` "Sắp khai giảng" vàng, `Ongoing` "Đang học" xanh), lịch tuần, "Thời gian học" `dd/MM/yyyy – dd/MM/yyyy` (tách chuỗi `yyyy-MM-dd`, không qua `new Date` → không lệch múi giờ; trước đây dùng `new Date("yyyy-MM-dd")` = UTC), giáo viên (link `/giao-vien/{slug}` khi có), "Còn X/Y chỗ" hoặc "Đã đủ". Đổi câu hướng dẫn thành "Chọn lớp phù hợp lịch của bạn, rồi bấm Đăng ký khóa học để trung tâm liên hệ xếp lớp." Giữ empty state. Không thêm đăng ký theo lớp |
| `pages/CourseDetail.css` | `.course-classes__head` (tên + tag), `.course-classes__full`, `.course-classes__nowrap` (ngày, sĩ số không gãy dòng); điện thoại ≤ 520px: "Thời gian học" chiếm cả hàng, Giáo viên + Sĩ số chia đôi |
| `docs/api/PUBLIC-COURSES.md` | Mô tả `open_classes`: lọc, thứ tự, các trường, `max_students` mới |

## Kiểm tra
- `npm run lint` (0 lỗi; 2 warning Fast Refresh cũ), `npm run typecheck`, `npm run build`, `dotnet build`: xanh.
- Dữ liệu thử: bản sao DB thật (`EnglishCenterDb_Test`, 2 khóa của bạn: **IELTS** giảm 10%, **IELTS-BASIC** không giảm, 2 lớp đang học) + thêm qua API: 1 lớp sắp mở đã đủ (1/1), 1 lớp sắp mở còn chỗ, 1 lớp lưu trữ (`DeletedAt` set, ngày còn ở tương lai để thử bộ lọc). FE Vite trỏ API test; DB thật không bị thay đổi.
- `/khoa-hoc` (Chrome headless, đo bằng `getBoundingClientRect`):
  - 1440px: hai thẻ cạnh nhau — nhãn cùng y=515, "16 buổi" và giá sau giảm cùng y=555 ở **cả hai** thẻ, đáy khối meta cùng y=596, nút "Xem chi tiết" cùng y=610. Thẻ IELTS hiện "~~2.000.000 VND~~" nhỏ, xám giữa nhãn và "1.800.000 VND".
  - 375px: một cột; trong mỗi thẻ "16 buổi" cùng hàng giá sau giảm; khối meta cao bằng nhau (95–96px).
  - Trang chủ (CourseShowcase) cũng thẳng hàng như trên.
- `/khoa-hoc/ielts-basic` (có lớp): thấy 4 lớp theo thứ tự Lớp Sắp Mở A (Sắp khai giảng, 15/12/2026 – 03/04/2027, Lê Thu Hà, **Đã đủ**), Lớp Sắp Mở B (Sắp khai giảng, Còn 12/12 chỗ), Ms Hà (Đang học, Còn 14/14 chỗ), Ms An (Đang học, Còn 16/16 chỗ); lớp lưu trữ không xuất hiện; tên giáo viên là link. 375px: ngày không gãy, Giáo viên/Sĩ số chia 2 cột.
- `/khoa-hoc/ielts` (không có lớp): hiện câu hướng dẫn mới và empty state "Hiện chưa có lớp mới. Để lại thông tin để trung tâm báo khi mở lớp."
- API: `open_classes[]` có đúng các khóa `end_date, id, max_students, name, schedule, seats_left, start_date, status, teacher_name, teacher_slug`.

## Ảnh hưởng vùng khác
- `components/ui/CourseCard.*` là thư mục UI dùng chung (chỉ Public dùng CourseCard) — báo nhóm.
- API public thêm trường `max_students` (chỉ thêm, không đổi/bỏ trường cũ).

## Còn lại
- Kiểm tra tay trên máy bạn sau khi chạy lại `chay-du-an.bat` (API 5220 đang chạy code cũ, DB thật chưa có migration `ArchiveCourses` của việc trước — API mới sẽ tự áp khi khởi động).

---

# Đợt 2 — Trang chi tiết khóa chỉ còn danh sách lớp + lỗi "Còn 14/undefined chỗ"

## Nguyên nhân "undefined"
Code BE đã trả `max_students` (đợt 1), type FE đã có `max_students: number`; nhưng API đang chạy ở cổng 5220 là **bản cũ** (chưa khởi động lại sau khi sửa) nên JSON thiếu trường này → FE in `Còn 14/undefined chỗ`. Sửa phía FE để không bao giờ in "undefined": thiếu `max_students` thì hiện `Còn X chỗ`.

## Thay đổi
| File | Nội dung |
|---|---|
| `pages/CourseDetail.tsx` | Bỏ Tag band, h1 tên khóa, mô tả, ô tóm tắt (giá, Thời lượng, Lịch học, Trình độ + 2 nút), mục "Giáo viên giảng dạy" (TeacherCard + `usePublicTeachersBySlugs`). Còn lại: nút "← Tất cả khoá học", **h1 duy nhất "Lớp đang mở"** + câu hướng dẫn, danh sách lớp, empty state, loading/error/NotFound, ConsultationDialog. Tên lớp thành `h2`. Mỗi lớp thêm nút **"Đăng ký"** (aria-label "Đăng ký lớp {tên}") mở ConsultationDialog của khóa. Empty state có nút "Để lại thông tin" (mở cùng hộp thoại — nếu không thì sau khi bỏ ô tóm tắt, trang không lớp nào sẽ không còn cách nào đăng ký). Tab trình duyệt: "Lớp đang mở \| {tên trung tâm}" (`PageShell title`). Hàm `seatsText` xử lý "Đã đủ" / "Còn X/Y chỗ" / "Còn X chỗ" |
| `pages/CourseDetail.css` | Xóa CSS không dùng: `.course-detail__tags`, `__desc`, `__outline*`, `__teachers`, `.course-detail .teacher-card`, `.course-detail h2`, `.course-summary*`, `.course-classes__code`. Thêm `__empty`, `__actions`, style `h2` của lớp; thẻ lớp ≥ 760px thành 3 cột [tên + lịch] [thời gian · giáo viên · sĩ số] [nút]; `max-width` trang 760 → 960px cho đủ chỗ cột nút. Không đụng CSS dùng chung |
| `docs/api/PUBLIC-COURSES.md` | Mô tả trang chi tiết mới + fallback khi thiếu `max_students` |

BE `Controllers/Public/CoursesController.cs` và `usePublicCourse.ts`: đã đúng từ đợt 1 (`max_students = x.MaxStudents` cạnh `seats_left`; type có `max_students: number`), không sửa thêm.

## Kiểm tra
- `npm run lint` (0 lỗi), `npm run typecheck`, `npm run build`: xanh. BE không đổi ở đợt này (đã build ở đợt 1).
- Chrome headless, 1440px và 375px:
  - **API mới** (bản sao DB): `/khoa-hoc/ielts-basic` — đúng 1 `h1` "Lớp đang mở", không còn giá / ô tóm tắt / "Giáo viên giảng dạy"; 4 lớp: Lớp Sắp Mở A (Sắp khai giảng, link `/giao-vien/le-thu-ha`, **Đã đủ**), Lớp Sắp Mở B (Sắp khai giảng, giáo viên **không có hồ sơ công khai → chữ thường, không link**, Còn 12/12 chỗ), Ms Hà, Ms An (Đang học, Còn 14/14, 16/16 chỗ); mỗi lớp có nút "Đăng ký"; bấm → hộp thoại "Đăng ký khóa học". `/khoa-hoc/ielts` — empty state + nút "Để lại thông tin". 375px: thời gian học một hàng, Giáo viên/Sĩ số chia đôi, nút dưới cùng.
  - **API cũ đang chạy ở 5220** (thiếu `max_students`): hiện "Còn 14 chỗ", "Còn 16 chỗ"; trang không chứa chữ "undefined".

## Còn lại
- Chạy lại `chay-du-an.bat` để API 5220 dùng code mới (có `max_students`, migration `ArchiveCourses`); khi đó trang hiện "Còn X/Y chỗ".
- Nút "Đăng ký" vẫn bật với lớp "Đã đủ" vì nó đăng ký theo **khóa**, không theo lớp; nếu muốn có thể tắt nút ở lớp đã đủ.
- `/review` của đợt 1 bị dừng giữa chừng theo yêu cầu, đợt này chưa chạy.
