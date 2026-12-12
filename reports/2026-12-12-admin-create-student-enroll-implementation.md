# Implementation — Thêm học viên: chọn Khóa học → Lớp để ghi danh ngay

Ngày: 2026-12-12. Nhánh: `hoang-branch-admin`.

**Vấn đề:** form Admin › Học viên › "Thêm học viên" không có chỗ chọn khóa và lớp. Muốn ghi danh thì phải tạo xong, mở hồ sơ học viên, sang tab "Ghi danh & lớp học" rồi chọn lớp ở đó.

## Cách làm

- Cuối form "Thêm học viên" có thêm nhóm **"Ghi danh vào lớp (không bắt buộc)"**:
  - **Khóa học**: chỉ hiện những khóa đang có lớp chưa kết thúc và còn chỗ (lấy từ `GET api/admin/classes/available`, cùng nguồn với tab ghi danh trong hồ sơ). Mặc định là "Chưa ghi danh".
  - **Lớp**: chỉ hiện sau khi chọn khóa, chỉ gồm các lớp của khóa đó. Mỗi lớp hiện `Tên lớp · GV … · đã ghi danh/sĩ số · học phí`. Chọn lớp xong thì có thêm dòng "Học phí ghi danh: …".
  - Trạng thái **Nghỉ học**: nhóm này bị khóa và hiện ghi chú. Đổi lại sang "Đang học" thì lựa chọn cũ quay lại.
  - Form **Sửa** hồ sơ không có nhóm này. Ghi danh thêm hoặc rút lớp vẫn làm ở tab hồ sơ như trước.
- **Backend** `POST api/admin/students` nhận thêm `classId` (không bắt buộc):
  - không có `classId`: chạy như cũ;
  - có `classId`: tạo tài khoản rồi gọi `EnrollmentService.EnrollAsync`. Ghi danh dùng chung luật với nút "Ghi danh" trong hồ sơ: sĩ số, lớp đã kết thúc, trùng lịch, đang học khóa đó, giới hạn đăng ký. Học phí lấy từ khóa, không nhận từ client;
  - **ghi danh lỗi thì không tạo học viên**: tài khoản vừa tạo bị xóa (bù trừ, cùng cách với "Ghi danh" từ yêu cầu tư vấn). API trả mã lỗi của bước ghi danh (404/409) dạng `{ message: "Chưa tạo học viên vì không ghi danh được vào lớp đã chọn: …", errors: { classId: [...] } }`. FE hiện lỗi ở đầu form và ngay dưới ô Lớp, form vẫn mở để chọn lớp khác hoặc bỏ chọn;
  - gửi `classId` kèm trạng thái `Dropped` → 400, kiểm tra trước khi tạo tài khoản;
  - `classId` ≤ 0 → 400 ProblemDetails "Lớp không hợp lệ".
- Hàm xóa tài khoản vừa tạo (`RemoveCreatedAsync`) trước đây nằm riêng trong `ConsultationsController`. Nay chuyển sang `AdminStudentAccounts`, nơi đã chứa phần tạo tài khoản học viên dùng chung, để hai nơi gọi cùng một hàm. Thân hàm giữ nguyên.

## File đã sửa

- **BE:**
  - `Dtos/Admin/StudentCreateRequest.cs`: thêm `int? ClassId` (`[Range(1, …)]`);
  - `Controllers/Admin/StudentsController.cs` (`Create`): ghi danh khi có `classId`, bù trừ khi lỗi;
  - `Controllers/Admin/AdminStudentAccounts.cs`: thêm `RemoveCreatedAsync` dùng chung;
  - `Controllers/Admin/ConsultationsController.cs`: gọi hàm dùng chung, bỏ bản riêng. Hành vi không đổi.
- **FE:**
  - mới: `pages/admin/Components/Api/StudentClassPicker.tsx`, ô chọn Khóa → Lớp;
  - `pages/admin/Components/Api/ResourcePage.tsx`: chỉ hiện ô chọn khi tạo học viên; gửi `classId` khi đã chọn lớp và trạng thái khác Nghỉ học; thông báo "Đã tạo học viên và ghi danh vào lớp X.";
  - `pages/admin/Components/Api/AdminApi.css`: 2 dòng cho khoảng cách và đường kẻ của nhóm (`.admin-api-enroll`).
- **Docs:** `docs/api/ADMIN_API.md`, mục 4 Học viên: mô tả `classId` và các mã lỗi; sửa ví dụ `tempPassword` thành chuỗi ≥ 8 ký tự cho khớp luật hiện tại.
- Không thêm thư viện, không đổi entity, **không có migration**.

## Kiểm thử

- `npm run lint`: 2 warning Fast Refresh có sẵn (AuthContext, LanguageContext), không thêm warning mới. `npm run typecheck`: 0 lỗi. `npm run build`: OK. `dotnet build`: 0 lỗi (48 warning có sẵn).
- Chạy thử trên API 5221 + Vite dev 5174 + DB **`EnglishCenterDb_Test`**:
  - **API (10/10 PASS):**
    - không có `classId` → 201, không có ghi danh;
    - `classId` lớp còn chỗ → 201, ghi danh Active đúng lớp, học phí theo khóa, `currentClass` đúng;
    - lớp đầy (5/5) → 409 "Lớp đã đầy (5/5)" + `errors.classId`; **không còn tài khoản**, tạo lại cùng email → 201;
    - lớp không tồn tại → 404, không còn tài khoản;
    - `Dropped` + `classId` → 400, không còn tài khoản;
    - `classId: 0` → 400 ProblemDetails;
    - email trùng + `classId` → 409 "Email đã được sử dụng".
  - **Chrome headless (18/20 PASS ở script chính + 5/5 ở script bổ sung):**
    - danh sách khóa chỉ gồm khóa có lớp còn chỗ; ô Lớp chỉ hiện sau khi chọn khóa và lọc đúng (IELTS-BASIC → Ms An, Ms Hà);
    - Nghỉ học → ô khóa bị khóa, có ghi chú; đổi lại Đang học → lựa chọn còn nguyên;
    - Lưu → thông báo "Đã tạo học viên và ghi danh vào lớp Ms Hà.", form đóng, học viên có ghi danh, cột "Lớp hiện tại" = Ms Hà;
    - **Lớp đầy giữa chừng:** chọn lớp 0/1 trên form, trong lúc đó một học viên khác lấy chỗ cuối qua API, rồi bấm Lưu → form vẫn mở, lỗi "Lớp đã đầy (1/1)" ở đầu form và dưới ô Lớp, không có tài khoản mồ côi. Đổi lớp thì lỗi dưới ô biến mất. Bỏ chọn lớp rồi lưu lại → tạo thành công;
    - form Sửa không có ô chọn lớp; ở 375px không tràn ngang.
    - Script chính báo 2 FAIL do lỗi của chính script: danh sách xếp theo mã HV nên học viên mới nằm ở trang cuối, script lại tìm ở trang 1. Script bổ sung kiểm lại 2 mục này qua ô tìm kiếm: PASS.
  - Luồng "Ghi danh" từ yêu cầu tư vấn: chỉ chuyển hàm, build OK. Hàm dùng chung đã chạy trong các ca lỗi ở trên. Chưa chạy lại riêng luồng tư vấn vì ca bù trừ ở đó hiếm khi xảy ra: tư vấn đã kiểm lớp đầy/kết thúc trước khi tạo tài khoản.
- Đã xóa các học viên test, sĩ số lớp trở về như cũ. Đã dừng server thử và xóa config Vite tạm. Không đụng 5220 / 5173 / DB thật.

## Lưu ý

- API 5220 đang chạy là bản cũ, sẽ bỏ qua `classId`: học viên vẫn được tạo nhưng không ghi danh. Khởi động lại API để dùng tính năng mới.
- Ghi danh lúc tạo dùng học phí chuẩn của khóa, không có ưu đãi riêng. Cần ưu đãi riêng thì ghi danh ở hồ sơ học viên hoặc từ yêu cầu tư vấn như trước.
- Phiếu thu không tự lập. Thu tiền ở Học phí như mọi ghi danh khác.
- Chưa sửa (có sẵn, ngoài phạm vi): `ADMIN_API.md` ghi reset mật khẩu "≥ 6 ký tự" trong khi FE yêu cầu 8.

## Ảnh hưởng vùng khác

| File | Vùng | Thay đổi |
|---|---|---|
| `pages/admin/Components/Api/ResourcePage.tsx` | **Duy** (Admin, dùng cho mọi trang danh sách Admin) | Chỉ thêm phần dành cho `students` khi tạo mới; các tài nguyên khác không đổi. |
| `pages/admin/Components/Api/StudentClassPicker.tsx` (mới) | **Duy** | Ô chọn Khóa → Lớp. |
| `pages/admin/Components/Api/AdminApi.css` | **Duy** | Thêm 2 dòng `.admin-api-enroll`, không đổi class cũ. |
| BE `Controllers/Admin/StudentsController.cs`, `AdminStudentAccounts.cs`, `Dtos/Admin/StudentCreateRequest.cs` | **Duy** (Admin) | `classId` không bắt buộc khi tạo học viên + hàm bù trừ dùng chung. |
| BE `Controllers/Admin/ConsultationsController.cs` | **Duy** (Admin) | Gọi `AdminStudentAccounts.RemoveCreatedAsync`; hành vi không đổi. |
| `docs/api/ADMIN_API.md` | Dùng chung | Mô tả `classId` của `POST /api/admin/students`. |

**Báo nhóm:** `POST api/admin/students` có thêm `classId` (không bắt buộc). Client cũ không gửi trường này thì không bị ảnh hưởng.
