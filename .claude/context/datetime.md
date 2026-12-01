# Ngày giờ

## Luật vàng

**Toàn hệ thống dùng giờ địa phương của trung tâm (Việt Nam, UTC+7). Không dùng UTC, không gửi `Z`.**

| Kiểu | C# | JSON | Ví dụ |
|---|---|---|---|
| Ngày | `DateOnly` | `"yyyy-MM-dd"` | `"2026-11-05"` |
| Giờ | `TimeOnly` | `"HH:mm:ss"` | `"18:00:00"` |
| Thời điểm | `DateTime` (Kind = Local/Unspecified) | `"yyyy-MM-ddTHH:mm:ss"` | `"2026-11-10T23:59:00"` |

Ngoại lệ đã có sẵn: `User.CreatedAt` có default `SYSUTCDATETIME()` (chỉ để log), hạn token JWT tính theo UTC (`TokenService`).

## Backend: dùng `AppTime` (`Services/AppTime.cs`)

`AppTime` cố định UTC+7, **không phụ thuộc múi giờ của máy chủ**.

```csharp
AppTime.Now                    // DateTime hiện tại (giờ VN)
AppTime.Today                  // DateOnly hôm nay
AppTime.At(date, time)         // ghép DateOnly + TimeOnly → DateTime
AppTime.DayNo(date)            // Thứ Hai = 1 … Chủ nhật = 7 (khớp ClassSchedule.DayOfWeek)
AppTime.StartOfWeek(date)      // Thứ Hai của tuần
```
Không gọi `DateTime.Now`/`DateTime.UtcNow` trực tiếp trong controller/service nghiệp vụ.

## Lịch học: `Services/ClassCalendar.cs`

Không có bảng buổi học. Mọi thứ tính từ lịch tuần trong khoảng `StartDate`–`EndDate` của lớp:

| Việc | Hàm |
|---|---|
| Danh sách buổi / tổng số buổi / số buổi đã học | `Sessions`, `TotalSessions`, `DoneSessions` |
| Buổi kế tiếp (chưa kết thúc) | `Next` |
| Trạng thái lớp `Upcoming/Ongoing/Finished` | `ClassCalendar.Status` |
| Hai lớp trùng lịch (cùng thứ, giờ chồng nhau, có ngày chung còn lại) | `Overlaps` |

Hai ca nối tiếp nhau (ca trước kết thúc đúng lúc ca sau bắt đầu) **không** tính là trùng.

## Mốc nghiệp vụ (hằng số, đừng hardcode lại)

| Luật | Ở đâu |
|---|---|
| Điểm danh: chỉ ngày lớp có lịch, không cho ngày tương lai, chỉ học viên `Active`; sửa được các ngày đã qua (không khóa theo giờ) | `TeacherAttendanceController.Save` |
| File bài tập / bài nộp lưu 7 ngày | `AssignmentFileCleanupService.RetentionDays` |
| Giới hạn đăng ký: ≤ 3 khóa đang mở, nợ ≤ 8.000.000đ | `EnrollmentService.MaxOpenCourses`, `MaxOutstandingTuition` |
| Thông báo: chưa có mốc "đã xem" thì tính 7 ngày gần nhất | `NotificationWindow.SinceOrDefault` |
| Token đăng nhập hết hạn sau 8 giờ | `Jwt:ExpireHours` (appsettings) |

## Frontend

- Hiển thị: tách chuỗi trực tiếp (`"2026-11-05"` → `05/11/2026`) hoặc `new Date("2026-11-05T18:00:00")`. Chuỗi không có `Z` nên trình duyệt hiểu là giờ máy, đúng giờ VN.
- Gửi lên: **không** dùng `toISOString()` (ra UTC + `Z`). Format tay `yyyy-MM-ddTHH:mm:ss`.
- Mốc "đã xem" của thông báo dùng giờ **máy chủ** trả về (`now`), không dùng giờ trình duyệt.
- Tuần bắt đầu **Thứ Hai**.
