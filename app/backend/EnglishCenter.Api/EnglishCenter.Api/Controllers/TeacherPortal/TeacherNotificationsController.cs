using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.TeacherPortal;

// Chấm đỏ cho Giáo viên: bài nộp mới của học viên kể từ lần giáo viên mở trang Bài tập.
[Route("api/teacher/notifications")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class TeacherNotificationsController(AppDbContext db) : TeacherControllerBase(db)
{
    // GET api/teacher/notifications?submissionsSince=2026-12-01T10:00:00
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? submissionsSince)
    {
        var now = AppTime.Now;
        var from = NotificationWindow.SinceOrDefault(submissionsSince, now);
        var submissions = await Db.AssignmentFiles.AsNoTracking()
            .CountAsync(s => s.FileType == "Student" && s.TeacherId == TeacherId && s.CreatedAt > from);

        return new NotificationCountsResponse(now, new List<NotificationCountItem>
        {
            new("assignments", submissions),
        });
    }
}
