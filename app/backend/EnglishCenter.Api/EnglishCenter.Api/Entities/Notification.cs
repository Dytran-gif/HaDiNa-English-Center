namespace EnglishCenter.Api.Entities;

// Thông báo nhận được của một tài khoản (bảng Notifications).
// Không bảng nào khác ghi thông báo khi sự kiện xảy ra: NotificationService tổng hợp (idempotent)
// từ dữ liệu sẵn có mỗi khi API thông báo được gọi (xem Services/NotificationService.cs).
// - student: courses (được xếp lớp), tuition (học phí đã xác nhận / từ chối), feedback (nhận xét mới)
// - teacher: assignments (học viên nộp bài)
// - admin:   payments, reviews, consultations (mục đang chờ xử lý), qr-payments (ai trả cho lớp nào)
public class Notification
{
    public int Id { get; set; }
    public int UserId { get; set; }          // người nhận (Users.Id)
    public string Role { get; set; } = "";   // admin | teacher | student
    public string Type { get; set; } = "";   // khoá mục, khớp key ở FE (courses, tuition, ...)
    public string? Detail { get; set; }      // mô tả ngắn: tên lớp / khóa / học viên / giáo viên
    public DateTime OccurredAt { get; set; } // thời điểm sự kiện
    public DateTime? ReadAt { get; set; }    // null = chưa xem
    public string DedupeKey { get; set; } = ""; // "{role}:{userId}:{type}:{sourceId}" - chống sinh trùng
}
