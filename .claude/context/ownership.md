# Ai giữ phần nào (chia theo thư mục để không đụng nhau)

Cập nhật bảng này khi phân công thay đổi. Tên lấy theo `app/frontend/CLAUDE.md` cũ. Chỗ ghi `⟨cần điền⟩` thì nhóm tự điền.

## Vùng

| Vùng | Frontend | Backend | Người giữ |
|---|---|---|---|
| Public + nền auth | `src/pages/*.tsx` (public), `src/components/sections/`, `src/components/layout/`, `src/context/`, `src/components/ProtectedRoute.tsx` | `Controllers/Public/`, `Controllers/AuthController.cs` | Hoàng |
| Student | `src/pages/student/`, `src/types/StudentTypes/`, `src/i18n/` | `Controllers/Student/`, `Dtos/Student/`, `Dtos/StudentPortal/`, `Data/AppDbContext.Student.cs` | Nam |
| Teacher | `src/pages/teacher/`, `src/data/TeacherData/` | `Controllers/TeacherPortal/`, `Dtos/TeacherPortal/` | Duy (Dytran-gif) |
| Admin | `src/pages/admin/`, `src/data/AdminData/` | `Controllers/Admin/`, `Dtos/Admin/` | ⟨cần điền⟩ |
| Blog + ảnh trang chủ (plan 21) | `src/pages/admin/Blog/`, `src/services/usePublicPosts.ts`, trang `Blog`/`BlogDetail` | `Controllers/Admin/PostsController.cs`, `Controllers/Public/PostsController.cs`, (sắp tới) `HomepageImagesController` | Hoàng |

## File DÙNG CHUNG: sửa thì báo nhóm trước, PR riêng càng tốt

**Frontend**
- `src/routes.tsx`, `src/App.tsx`, `src/main.tsx`
- `src/styles/tokens.css`, `src/styles/global.css`
- `src/components/ui/`
- `src/context/`
- `src/services/apiClient.ts` (khi có)
- `src/types/index.ts` (barrel)
- `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig*.json`

**Backend**
- `Program.cs` (đăng ký service, middleware)
- `Data/AppDbContext.cs`, `Data/DbSeeder.cs`
- `Migrations/` (một người tạo một migration, xem `backend.md`)
- `Services/` dùng chung nhiều vùng: `EnrollmentService` (ghi danh + giới hạn đăng ký), `PaymentService` (học phí), `ScheduleService` (trùng lịch GV/phòng), `ClassCalendar` (lịch buổi học), `ClassLifecycle`/`StudentLifecycle` (khóa đồng thời), `FileStorageService`, `AssignmentFileStorage`, `TokenService`, `AppTime`
- `Entities/` dùng chung (`User`, `Course`, `CourseClass`, `Enrollment`…)
- `EnglishCenter.Api.csproj`

**Repo**
- `CLAUDE.md`, `.claude/`, `docs/api/README.md`, `docs/conventions/`

## Cách làm khi cần sửa file của vùng khác

1. Ghi rõ vào plan, mục "Ảnh hưởng vùng khác".
2. Nhắn chủ vùng. Họ duyệt PR đó.
3. Thay đổi càng nhỏ càng tốt, ví dụ chỉ thêm 1 dòng route hoặc 1 `AddScoped`.
