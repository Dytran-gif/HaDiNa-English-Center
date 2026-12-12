# Implementation — Số điện thoại đúng 10 chữ số + ô số tiền tự định dạng

Ngày: 2026-12-12. Nhánh: `hoang-branch-admin`.

**Yêu cầu:**
- Số điện thoại phải đủ 10 số.
- Ô nhập số tiền tự thêm dấu chấm ngăn cách hàng nghìn khi gõ.

## Luật mới

**Số điện thoại cá nhân** gồm số của học viên, phụ huynh, giáo viên, admin và khách để lại thông tin tư vấn.
- Luật: **đúng 10 chữ số, bắt đầu bằng 0**, vd `0912345678`. Thông báo lỗi: "Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0".
- **BE** dùng một luật chung `[VnPhone]` (`Dtos/VnPhoneAttribute.cs`):
  - chỉ bỏ khoảng trắng ở hai đầu, ngoài ra không nhận dấu cách, dấu chấm hay `+84`;
  - sai → 400 ProblemDetails `errors.Phone` / `errors.ParentPhone`;
  - để trống thì được, trừ ô bắt buộc (đã có `[Required]`).
- **FE** dùng hàm chung trong `src/utils/inputFormat.ts`:
  - ô chỉ nhận chữ số, tối đa 10;
  - dán `0912.345.678`, `0912 345 678` hoặc `+84 912 345 678` → tự thành `0912345678`;
  - bấm Lưu / Gửi khi chưa đủ 10 số thì báo lỗi ngay dưới ô, không gửi lên máy chủ;
  - Admin có thêm dòng gợi ý "Gồm 10 chữ số, bắt đầu bằng 0.".
- **Không áp** cho số của trung tâm (Admin › Cài đặt). Số này có thể là hotline 8 số hoặc máy bàn 11 số; DB test đang lưu `02741234561`.

**Ô số tiền:**
- Gõ `3000000` thì ô hiện `3.000.000`. Chữ cái và dấu phẩy bị bỏ qua.
- Sửa ở giữa số thì con trỏ vẫn đứng ngay sau chữ số vừa gõ, không nhảy về cuối.
- Số gửi lên API vẫn là số nguyên, hợp đồng API không đổi.

## Áp dụng ở đâu

| Màn hình | Số điện thoại | Số tiền |
|---|---|---|
| Đăng ký tài khoản (public) | SĐT, SĐT phụ huynh | |
| Form tư vấn (trang chủ, trang khóa học) | SĐT | |
| Admin › Học viên (thêm / sửa) | SĐT, SĐT phụ huynh | |
| Admin › Giáo viên (thêm / sửa) | SĐT | |
| Admin › Hồ sơ cá nhân | SĐT | |
| Admin › Khóa học (thêm / sửa) | | Học phí gốc |
| Admin › Học phí | | Số tiền thu đợt này, Số tiền hoàn |
| Admin › Lớp › chi tiết lớp | | Ưu đãi riêng (đ) |
| Học viên › Hồ sơ | SĐT, SĐT phụ huynh (trước đã kiểm 10 số, nay ô chỉ nhận chữ số) | |
| Học viên › Học phí | | Số tiền báo đã chuyển khoản |

BE áp `[VnPhone]` cho: `StudentCreateRequest`, `StudentUpdateRequest`, `TeacherCreateRequest`, `TeacherUpdateRequest`, `AdminProfileInput`, `RegisterStudentInput`, `ConsultationInput`, `StudentUpdateProfileRequest`. Luật cũ "8–15 chữ số" bị bỏ.

## Kiểm thử

- `npm run lint`: 2 warning Fast Refresh có sẵn. `npm run typecheck`: 0 lỗi. `npm run build`: OK. `dotnet build`: 0 lỗi (48 warning có sẵn).
- Chạy trên API 5221 + Vite dev 5174 + DB **`EnglishCenterDb_Test`**, tổng **51 kiểm tra đạt**:
  - **API (21):**
    - tạo học viên với SĐT 9 số, 11 số, không bắt đầu bằng 0, có dấu cách, `+84…`, có chữ → đều 400 `errors.Phone`;
    - SĐT phụ huynh sai → 400 `errors.ParentPhone`;
    - `" 0912345678 "` → 201, lưu `0912345678`;
    - sửa học viên với SĐT sai → 400;
    - giáo viên sai → 400, đúng → 201;
    - hồ sơ admin sai → 400, để trống → 200;
    - đăng ký `0912-345-678` → 400, SĐT phụ huynh sai → 400, đúng → 201;
    - học viên tự sửa hồ sơ sai → 400, đúng → 200;
    - tư vấn `+84 912 345 678` → 400, đúng → 201.
  - **Giao diện (30):**
    - gõ `09a1-2 345.678999` vào ô SĐT → `0912345678`;
    - dán `+84 987 654 321` → `0987654321`, dán `0912.345.111` → `0912345111`;
    - 7 số → báo lỗi dưới ô, không tạo học viên; sửa lại thì lỗi tự mất; đủ 10 số → tạo đúng;
    - học phí: `3000000` → `3.000.000`; `12a,5x00.000` → `12.500.000`; chèn "3" sau "12" → `123.500.000`, con trỏ đứng ngay sau số 3; Backspace → `12.500.000`;
    - lưu khóa → `tuition = 4500000`; mở sửa → hiện `4.500.000`;
    - số tiền thu `250.000`, dòng xác nhận "Tôi xác nhận đã nhận 250.000"; phiếu hoàn mặc định `300.000`, gõ thì `120.000`; ưu đãi riêng `200.000`;
    - hồ sơ admin, trang đăng ký, form tư vấn, hồ sơ học viên: ô chỉ nhận chữ số, thiếu số thì báo lỗi.
- **Lỗi tìm ra khi chạy thử và đã sửa:** lúc đầu ô SĐT đặt `maxLength=10`. Khi dán `0912.345.111`, trình duyệt cắt còn 10 ký tự **trước khi** code kịp bỏ dấu chấm, nên ra số thiếu. Đã bỏ giới hạn 10 ký tự ở thẻ input; giới hạn 10 chữ số do hàm `phoneInput` làm sau khi lọc.
- Đã xóa học viên, giáo viên, khóa học và yêu cầu tư vấn tạo ra khi test. DB test còn lại 1 phiếu thu 300.000 của học viên test đã xóa, vì hệ thống giữ phiếu thu. Đã dừng server thử và xóa config Vite tạm. Không đụng 5220 / 5173 / DB thật.

## Lưu ý

- **Số cũ trong DB không đúng luật** (vd có dấu cách, `+84`, máy bàn 11 số) vẫn hiển thị bình thường.
  - Khi Admin mở **Sửa** hồ sơ, số có dấu cách hoặc `+84` tự được đưa về dạng 10 số.
  - Số dài hơn 10 chữ số thì không bị cắt mà báo lỗi để Admin tự sửa trước khi lưu.
  - Học viên tự sửa hồ sơ cũng phải nhập đúng 10 số.
- API 5220 đang chạy bản cũ (vẫn nhận 8–15 số). Khởi động lại để luật mới có hiệu lực ở phía máy chủ; phía giao diện đã kiểm ngay sau khi Vite tải lại.

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `src/utils/inputFormat.ts` (mới) | **Dùng chung** | Hàm số điện thoại và số tiền cho mọi vùng. |
| `components/ui/ConsultationForm.tsx` | **Dùng chung** | SĐT 10 số, ô chỉ nhận chữ số. |
| `pages/Register.tsx` | Hoàng | SĐT, SĐT phụ huynh 10 số. |
| `pages/admin/Components/Api/ResourcePage.tsx`, `resourceConfigs.ts` | **Duy** | Kiểu ô `tel` (10 số) và `money` (định dạng); Học phí gốc dùng `money`. |
| `pages/admin/Payments/PaymentsManagement.tsx`, `Classes/ClassProfile.tsx`, `Profile/Profile.tsx` | **Duy** | Ô số tiền định dạng; SĐT hồ sơ admin 10 số. |
| `pages/student/Profile/Profile.tsx`, `pages/student/Tuition/Tuition.tsx` | **Nam** | Ô SĐT chỉ nhận chữ số (luật 10 số đã có sẵn); ô số tiền định dạng. |
| BE `Dtos/VnPhoneAttribute.cs` (mới), `Dtos/Admin/*Student*`, `*Teacher*`, `AdminProfileInput.cs` | **Duy** (Admin) | `[VnPhone]`. |
| BE `Dtos/RegisterStudentInput.cs`, `Dtos/ConsultationInput.cs` | Hoàng (public / auth) | `[VnPhone]`, bỏ luật 8–15 số. |
| BE `Dtos/Student/StudentProfileDto.cs` | **Nam** | `[VnPhone]` cho học viên tự sửa hồ sơ (khớp luật FE đã có). |
| `docs/api/ADMIN_API.md`, `ADMIN-PROFILE.md`, `CONSULTATIONS.md`, `STUDENT-REGISTRATION.md`, `STUDENT_API.md` | Dùng chung | Ghi luật 10 số. |

**Báo nhóm:** ô số điện thoại mới dùng `phoneInput` / `isPhone` / `PHONE_ERROR`, ô số tiền dùng `moneyText` + `onMoneyChange`, đều trong `src/utils/inputFormat.ts`. Đừng đặt `maxLength=10` cho ô SĐT. DTO mới có số điện thoại thì gắn `[VnPhone]`.
