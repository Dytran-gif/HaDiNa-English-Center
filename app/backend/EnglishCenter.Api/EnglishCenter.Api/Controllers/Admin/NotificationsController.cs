using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

// Chấm đỏ cho Admin: các yêu cầu đang CHỜ XỬ LÝ (tự hết khi Admin xử lý xong),
// riêng Yêu cầu tư vấn (không có trạng thái) thì tính số mới kể từ lần Admin mở trang đó.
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

        return new NotificationCountsResponse(now, new List<NotificationCountItem>
        {
            new("course-registrations", courseRegistrations),
            new("payments", transfers),
            new("reviews", reviews),
            new("consultations", consultations),
        });
    }
}
