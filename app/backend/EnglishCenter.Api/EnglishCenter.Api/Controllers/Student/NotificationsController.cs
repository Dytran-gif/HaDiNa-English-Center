using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

// Lưu ý: namespace ...StudentPortal (không phải ...Student) vì trùng tên entity Student.
namespace EnglishCenter.Api.Controllers.StudentPortal;

// Chấm đỏ cho Học viên: phản hồi MỚI kể từ lần học viên mở trang tương ứng
// - courses:  yêu cầu đăng ký khóa đã được xếp lớp
// - tuition:  khoản chuyển khoản / phiếu thu đã được xác nhận hoặc bị từ chối
// - feedback: nhận xét mới của giáo viên
// History: danh sách thông báo cũ (bảng Notifications) - bấm vào để đi tới đúng trang, đã xem thì mờ.
[Route("api/student/notifications")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class NotificationsController(AppDbContext db) : StudentControllerBase(db)
{
    // GET api/student/notifications?coursesSince=...&tuitionSince=...&feedbackSince=...
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? coursesSince,
        [FromQuery] DateTime? tuitionSince, [FromQuery] DateTime? feedbackSince)
    {
        var now = AppTime.Now;
        var coursesFrom = NotificationWindow.SinceOrDefault(coursesSince, now);
        var tuitionFrom = NotificationWindow.SinceOrDefault(tuitionSince, now);
        var feedbackFrom = NotificationWindow.SinceOrDefault(feedbackSince, now);

        var assigned = await Db.CourseRegistrations.AsNoTracking()
            .CountAsync(r => r.StudentId == StudentId && r.Status == "Assigned" && r.AssignedAt > coursesFrom);
        var payments = await Db.Payments.AsNoTracking()
            .CountAsync(p => p.Enrollment.StudentId == StudentId
                && (p.Status == PaymentService.Confirmed || p.Status == PaymentService.Rejected)
                && p.ConfirmedAt > tuitionFrom);
        var feedback = await Db.StudentFeedbacks.AsNoTracking()
            .CountAsync(f => f.StudentId == StudentId && f.CreatedAt > feedbackFrom);

        // Lịch sử thông báo (DB): tổng hợp sự kiện còn thiếu rồi trả danh sách mới nhất trước
        await NotificationService.SyncAsync(Db, "student", UserId, studentId: StudentId);
        var history = await NotificationService.HistoryAsync(Db, "student", UserId);

        return new NotificationCountsResponse(now, new List<NotificationCountItem>
        {
            new("courses", assigned),
            new("tuition", payments),
            new("feedback", feedback),
        }, history.Select(n => new NotificationHistoryItem(n.Id, n.Type, n.Detail, n.OccurredAt, n.ReadAt != null)).ToList());
    }

    // POST api/student/notifications/read { ids?: number[], types?: string[] }
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead([FromBody] MarkReadRequest request)
    {
        var updated = await NotificationService.MarkReadAsync(Db, "student", UserId, request.Ids, request.Types);
        return Ok(new { updated });
    }
}
