using System.Security.Claims;
using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

// Chấm đỏ cho Admin: các yêu cầu đang CHỜ XỬ LÝ (tự hết khi Admin xử lý xong),
// riêng Yêu cầu tư vấn (không có trạng thái) thì tính số mới kể từ lần Admin mở trang đó.
// History: danh sách thông báo cũ (bảng Notifications) theo từng tài khoản Admin.
[ApiController]
[Route("api/admin/notifications")]
[Authorize(Roles = "admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class NotificationsController(AppDbContext db) : ControllerBase
{
    // GET api/admin/notifications?consultationsSince=2026-12-01T10:00:00
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? consultationsSince)
    {
        var now = AppTime.Now;
        var consultationsFrom = NotificationWindow.SinceOrDefault(consultationsSince, now);

        var courseRegistrations = await db.CourseRegistrations.AsNoTracking()
            .CountAsync(r => r.Status == "Pending" && r.Student.DeletedAt == null);
        var transfers = await db.Payments.AsNoTracking()
            .CountAsync(p => p.Status == PaymentService.Pending && p.Kind == PaymentService.KindPayment);
        var reviews = await db.TeacherReviews.AsNoTracking().CountAsync(r => !r.IsPublished);
        var consultations = await db.ConsultationRequests.AsNoTracking().CountAsync(c => c.CreatedAt > consultationsFrom);

        // Lịch sử thông báo (DB)
        var userId = CurrentUserId();
        var historyItems = new List<NotificationHistoryItem>();
        if (userId > 0)
        {
            await NotificationService.SyncAsync(db, "admin", userId);
            var history = await NotificationService.HistoryAsync(db, "admin", userId);
            historyItems = history.Select(n => new NotificationHistoryItem(n.Id, n.Type, n.Detail, n.OccurredAt, n.ReadAt != null)).ToList();
        }

        return new NotificationCountsResponse(now, new List<NotificationCountItem>
        {
            new("course-registrations", courseRegistrations),
            new("payments", transfers),
            new("reviews", reviews),
            new("consultations", consultations),
        }, historyItems);
    }

    // POST api/admin/notifications/read { ids?: number[], types?: string[] }
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead([FromBody] MarkReadRequest request)
    {
        var userId = CurrentUserId();
        if (userId <= 0) return Unauthorized(new { message = "Token không hợp lệ" });
        var updated = await NotificationService.MarkReadAsync(db, "admin", userId, request.Ids, request.Types);
        return Ok(new { updated });
    }

    private int CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
}
