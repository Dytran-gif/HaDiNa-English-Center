# Implementation — Ô "Giảm giá (%)" gõ tay được, tối đa 100%

Ngày: 2026-12-12. Nhánh: `hoang-branch-admin`.

**Yêu cầu:**
- Form tạo/sửa khóa học: ô giảm giá hiện `0` khi chưa bấm vào. Bấm vào thì số 0 mất để gõ số mới.
- Giảm giá không được vượt quá 100%.

## Thay đổi

**Hành vi ô số (FE, `ResourcePage.tsx`):**

| Thao tác | Kết quả |
|---|---|
| Mở form, chưa bấm | Ô hiện `0` |
| Bấm vào ô đang là `0` | Ô trống, con trỏ nằm sẵn để gõ |
| Gõ `30` rồi rời ô | Giữ `30`; "Học phí sau giảm" tính lại ngay |
| Bấm vào rồi rời ô mà không gõ (hoặc gõ rồi xóa hết) | Trả lại `0` |
| Bấm vào ô đang là số khác 0 (vd `30`) | Không xóa, sửa bình thường |
| Tự xóa một số khác 0 rồi rời ô | Để trống; bấm Lưu thì trình duyệt báo ô bắt buộc |

Luật này áp cho mọi ô số (`type:"number"`) của form Admin chung. Hiện chỉ ô giảm giá có mặc định `0`. Ô số khác (vd Tổng số buổi = 16) không bị xóa khi bấm vào.

**Giới hạn 0–100% ở cả ba lớp:**
- FE:
  - `resourceConfigs.ts`: `max:100`, nên gõ `101` thì trình duyệt chặn Lưu;
  - `courseValidation.ts`: "Giảm giá phải từ 0 đến 100%.".
- BE DTO: `CourseRequest.DiscountPercent` có `[Range(0, 100)]`, sai thì trả 400 ProblemDetails `errors.DiscountPercent` "Giảm giá phải trong khoảng 0-100%".
- DB: `AppDbContext` đổi ràng buộc `CK_Courses_Discount` thành `BETWEEN 0 AND 100`. Thay đổi này đi qua migration mới **`20261212041240_CourseDiscountUpTo100`**, gồm drop rồi add ràng buộc; Down trả về 0–50.
- Giảm 100% thì học phí sau giảm là 0 VND. Cách tính `finalPrice` / snapshot ghi danh không đổi.

**Docs:**
- `docs/api/ADMIN_API.md`: giảm giá 0–100% và tên migration.
- `docs/api/COURSE-FORM.md`: 0–100% và hành vi ô nhập. Hai ký tự `?` bị lỗi mã hóa trên cùng dòng được sửa thành `–`.
- `docs/admin/ADMIN-SPEC.md`: `discountPercent` từ 0 đến 100.

## Kiểm thử

**Gate:**
- `npm run lint`: 0 lỗi, còn 2 cảnh báo Fast Refresh có từ trước.
- `npm run typecheck`: 0 lỗi.
- `npm run build`: OK.
- `dotnet build`: 0 lỗi, 48 cảnh báo có từ trước.

**Môi trường:** chạy API test cổng 5221 trên DB `EnglishCenterDb_Test` và Vite cổng 5174. API test tự áp migration `CourseDiscountUpTo100` khi khởi động. Dùng headless Chrome, bấm chuột và gõ phím thật. Kết quả: **30/30 PASS**.

**API:**
- `101` → 400 `errors.DiscountPercent`.
- `-1` → 400.
- `100` → 201, `finalPrice = 0`. Điều này cho thấy ràng buộc DB đã là 0–100.
- `75.5` → 201.
- PUT `100.01` → 400.

**UI tạo khóa:**
- Ô hiện `0`, `max = 100`; bấm các ô khác thì vẫn `0`.
- Bấm vào: ô trống và có focus. Gõ `30`: "Học phí sau giảm" = 2.800.000. Rời ô: giữ `30`.
- Bấm lại ô `30`: không xóa. Tự xóa rồi rời ô: để trống.
- Bấm rồi rời ô không gõ: trả `0`. Gõ rồi xóa hết: trả `0`.
- Gõ `101`:
  - ô báo `rangeOverflow` và trình duyệt chặn Lưu, không tạo khóa;
  - nếu bỏ qua chặn của trình duyệt thì FE vẫn báo "Giảm giá phải từ 0 đến 100%." và không gửi.
- Gõ `100` → lưu được (100%, sau giảm 0).

**UI sửa khóa** có giảm giá 0:
- Ô hiện `0`; bấm vào thì trống.
- Gõ `12.5` → lưu đúng 12.5.
- Ô Tổng số buổi (16) không bị xóa khi bấm.

**Dọn dẹp:** đã xóa 4 khóa test qua API. Tìm "Test Discount" còn 0 kết quả. Đã dừng server test và xóa file cấu hình Vite tạm.

## Lưu ý

- **Có migration mới.** Theo luật nhóm, mỗi migration chỉ một người tạo rồi commit.
  - Commit cả 3 file trong `Migrations/`: `20261212041240_CourseDiscountUpTo100.cs`, `.Designer.cs` và `AppDbContextModelSnapshot.cs`.
  - Máy khác pull về rồi chạy API ở Development là DB tự cập nhật (`DatabaseBootstrapper`). Không cần tạo lại migration.
- API đang chạy ở cổng 5220 (DB thật) **cần khởi động lại** để áp migration. Nếu chưa, lưu giảm giá trên 50% sẽ bị DB từ chối dù FE/DTO đã cho phép.
- Nếu sau này cần rollback: `dotnet ef database update ConsultationClassChoice`.

## Ảnh hưởng vùng khác

- **Duy (Admin):**
  - `pages/admin/Components/Api/ResourcePage.tsx`: xóa / trả `0` cho ô số khi focus / blur;
  - `resourceConfigs.ts`: `max:100`;
  - `courseValidation.ts`;
  - BE `Dtos/Admin/CourseRequest.cs`;
  - `docs/admin/ADMIN-SPEC.md`.
- **Dùng chung:**
  - `Data/AppDbContext.cs`: ràng buộc `CK_Courses_Discount`;
  - `Migrations/`: migration mới + snapshot;
  - `docs/api/ADMIN_API.md`, `docs/api/COURSE-FORM.md`.
- Trang public và cổng học viên chỉ hiển thị `discountPercent` / `finalPrice` lấy từ API, nên không cần sửa. Một khóa giảm 100% sẽ hiện giá 0 VND.
