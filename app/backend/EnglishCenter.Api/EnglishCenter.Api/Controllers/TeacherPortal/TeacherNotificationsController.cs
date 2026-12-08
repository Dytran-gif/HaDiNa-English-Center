using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace EnglishCenter.Api.Controllers.TeacherPortal;

// Thông báo của Giáo viên (bảng Notifications): học viên nộp bài, học viên mới vào lớp, được phân công lớp, học viên đánh giá.
// Chấm đỏ = số chưa đọc; bấm một thông báo chỉ đánh dấu đã đọc thông báo đó (POST read { ids }).
[Route("api/teacher/notifications")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class TeacherNotificationsController(AppDbContext db) : TeacherControllerBase(db)
{
    // GET api/teacher/notifications - chấm đỏ = số thông báo CHƯA ĐỌC theo từng loại (giống Moodle: bấm cái nào mờ cái đó)
    // (tham số submissionsSince của FE cũ vẫn nhận nhưng không còn dùng)
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? submissionsSince)
    {
        await NotificationService.SyncAsync(Db, "teacher", UserId, teacherId: TeacherId);
        var unread = await NotificationService.UnreadCountsAsync(Db, "teacher", UserId);
        var history = await NotificationService.HistoryAsync(Db, "teacher", UserId);

        return new NotificationCountsResponse(AppTime.Now,
            Types.Select(t => new NotificationCountItem(t, unread.GetValueOrDefault(t))).ToList(),
            history.Select(n => new NotificationHistoryItem(n.Id, n.Type, n.Detail, n.OccurredAt, n.ReadAt != null, n.Link)).ToList());
    }

    private static readonly string[] Types = { "assignments", "enrollments", "classes", "reviews" };

    // POST api/teacher/notifications/read { ids?: number[], types?: string[] }
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead([FromBody] MarkReadRequest request)
    {
        var updated = await NotificationService.MarkReadAsync(Db, "teacher", UserId, request.Ids, request.Types);
        return Ok(new { updated });
    }
}
