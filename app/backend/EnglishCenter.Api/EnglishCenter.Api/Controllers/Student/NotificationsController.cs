using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

// Lưu ý: namespace ...StudentPortal (không phải ...Student) vì trùng tên entity Student.
namespace EnglishCenter.Api.Controllers.StudentPortal;

// Thông báo của Học viên (bảng Notifications), chấm đỏ = số chưa đọc:
// - courses:  yêu cầu đăng ký khóa đã được xếp lớp
// - assignments: GV giao bài tập mới
// - tuition:  khoản chuyển khoản / phiếu thu đã được xác nhận hoặc bị từ chối
// - feedback: nhận xét mới của giáo viên
// History: danh sách thông báo cũ (bảng Notifications) - bấm vào để đi tới đúng trang, đã xem thì mờ.
[Route("api/student/notifications")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class NotificationsController(AppDbContext db) : StudentControllerBase(db)
{
    // GET api/student/notifications - chấm đỏ = số thông báo CHƯA ĐỌC theo từng loại; bấm cái nào chỉ cái đó mờ.
    // (tham số ...Since của FE cũ vẫn nhận nhưng không còn dùng)
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? coursesSince,
        [FromQuery] DateTime? tuitionSince, [FromQuery] DateTime? feedbackSince)
    {
        await NotificationService.SyncAsync(Db, "student", UserId, studentId: StudentId);
        var unread = await NotificationService.UnreadCountsAsync(Db, "student", UserId);
        var history = await NotificationService.HistoryAsync(Db, "student", UserId);

        return new NotificationCountsResponse(AppTime.Now,
            Types.Select(t => new NotificationCountItem(t, unread.GetValueOrDefault(t))).ToList(),
            history.Select(n => new NotificationHistoryItem(n.Id, n.Type, n.Detail, n.OccurredAt, n.ReadAt != null, n.Link)).ToList());
    }

    private static readonly string[] Types = { "courses", "tuition", "feedback", "assignments" };

    // POST api/student/notifications/read { ids?: number[], types?: string[] }
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead([FromBody] MarkReadRequest request)
    {
        var updated = await NotificationService.MarkReadAsync(Db, "student", UserId, request.Ids, request.Types);
        return Ok(new { updated });
    }
}
