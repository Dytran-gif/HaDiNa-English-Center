using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.StudentPortal;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

// Lưu ý: namespace phải là ...StudentPortal (không phải ...Student) vì tên "Student"
// đã trùng với entity Student, đặt tên Student sẽ phá các controller khác.
namespace EnglishCenter.Api.Controllers.StudentPortal;

// Học viên tự đăng ký lớp bằng cách THANH TOÁN QR (mô phỏng):
// chọn khóa -> GET courses/{courseId}/classes (danh sách lớp + trùng lịch) + GET eligibility (giới hạn, học phí từng lớp)
// -> POST enrollment-checkouts { classId } tạo mã QR 30 giây cho đúng lớp đó. CHƯA ghi danh ở bước này.
// Ghi danh + phiếu thu chỉ được tạo khi "ngân hàng" xác nhận (PaymentService.EnrollAndPayByQrAsync, một transaction).
// Trạng thái mã: GET/DELETE api/student/tuition/qr-sessions/{token} (dùng chung với mã trả nợ).
[Route("api/student/enrollment-checkouts")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class EnrollmentCheckoutsController(AppDbContext db, EnrollmentService enrollments, QrPaymentSimulator qr)
    : StudentControllerBase(db)
{
    // GET api/student/enrollment-checkouts/eligibility?courseId=5
    // message: câu giới hạn đăng ký (null = được đăng ký). quotes: học phí máy chủ sẽ thu cho từng lớp còn mở của khóa
    // (lớp đang học tính theo số buổi còn lại), để hộp chọn lớp hiện đúng số tiền trên mã QR.
    [HttpGet("eligibility")]
    public async Task<IActionResult> Eligibility([FromQuery] int? courseId)
    {
        var message = await AccountErrorAsync() ?? await enrollments.RegistrationLimitErrorAsync(StudentId);
        var quotes = new List<object>();
        if (courseId is int id)
        {
            var today = AppTime.Today;
            var classIds = await Db.Classes.AsNoTracking()
                .Where(c => c.CourseId == id && c.DeletedAt == null && c.EndDate >= today
                    && c.Course.IsPublished && c.Course.DeletedAt == null)
                .Select(c => c.Id).ToListAsync();
            foreach (var classId in classIds)
                if (await enrollments.QuoteForSelfCheckoutAsync(classId) is { } q)
                    quotes.Add(new
                    {
                        classId, amount = q.Quote.FinalTuitionFee, q.Prorated, q.RemainingSessions, q.TotalSessions
                    });
        }
        return Ok(new { message, quotes });
    }

    // POST api/student/enrollment-checkouts { classId } -> 201 mã QR (kind = Enrollment).
    // Kiểm tra giống lúc ghi danh để mã không chứa lớp không đăng ký được; lúc trả sẽ kiểm lại toàn bộ trong transaction.
    [HttpPost]
    public async Task<IActionResult> Create(StudentEnrollRequest req)
    {
        if (await AccountErrorAsync() is { } accountError) return Error(409, accountError);

        var cls = await Db.Classes.AsNoTracking()
            .Where(c => c.Id == req.ClassId && c.DeletedAt == null && c.Course.IsPublished && c.Course.DeletedAt == null)
            .Select(c => new { c.Id, c.Name, CourseName = c.Course.Name })
            .FirstOrDefaultAsync();
        if (cls == null) return Error(404, "Không tìm thấy lớp đang mở đăng ký");

        if (await Db.Enrollments.AnyAsync(e => e.StudentId == StudentId && e.ClassId == cls.Id))
            return Error(409, "Bạn đã có ghi danh trong lớp này");
        if (!(await enrollments.CheckAsync(StudentId, new[] { cls.Id })).TryGetValue(cls.Id, out var check))
            return Error(404, "Không tìm thấy lớp đang mở đăng ký");
        if (!check.CanEnroll) return Error(409, check.Reason ?? "Lớp này không đăng ký được");
        if (await enrollments.RegistrationLimitErrorAsync(StudentId) is { } limitError) return Error(409, limitError);

        var quote = await enrollments.QuoteForSelfCheckoutAsync(cls.Id);
        if (quote == null) return Error(404, "Không tìm thấy lớp đang mở đăng ký");
        if (quote.Quote.FinalTuitionFee <= 0)
            return Error(409, "Lớp này không thu học phí qua QR, vui lòng liên hệ trung tâm để ghi danh");

        var session = qr.CreateEnrollment(StudentId, UserId, cls.Id, cls.Name, cls.CourseName, quote);
        return StatusCode(201, TuitionController.ToQrDto(session));
    }

    // Tài khoản không được tự đăng ký: đã nghỉ (Dropped) hoặc bị khóa
    private async Task<string?> AccountErrorAsync() =>
        await Db.Users.AsNoTracking().AnyAsync(u => u.Id == StudentId && (u.Status == "Dropped" || u.IsLocked))
            ? "Tài khoản học viên đã nghỉ hoặc đang bị khóa, vui lòng liên hệ trung tâm"
            : null;
}
