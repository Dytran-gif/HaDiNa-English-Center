using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Admin;
using EnglishCenter.Api.Entities;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

[ApiController, Authorize(Roles = "admin"), Route("api/admin/consultations")]
public class ConsultationsController(AppDbContext db, EnrollmentService enrollments) : ControllerBase
{
    // "Xóa" = khách không phù hợp: CHỈ xóa vĩnh viễn dòng ConsultationRequests này.
    // Không tạo tài khoản, không ghi danh, không đụng bảng nào khác.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var deleted = await db.ConsultationRequests.Where(x => x.Id == id).ExecuteDeleteAsync(ct);
        return deleted == 0
            ? NotFound(new { message = "Yêu cầu tư vấn không còn tồn tại." })
            : NoContent();
    }

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? search, int page = 1, int pageSize = 10, CancellationToken ct = default)
    {
        page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 100);
        if (search?.Length > 200) return BadRequest(new { message = "Từ khóa tối đa 200 ký tự." });
        var query = db.ConsultationRequests.AsNoTracking().WhereContains(search, x => x.FullName, x => x.Phone, x => x.Email, x => x.CourseName, x => x.ClassName!);
        var total = await query.CountAsync(ct);
        var totalPages = Math.Max(1, (int)Math.Ceiling(total / (double)pageSize));
        page = Math.Min(page, totalPages);
        var items = await query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(x => new { x.Id, x.FullName, x.Phone, x.Email, x.CourseName, x.ClassId, x.ClassName, x.CreatedAt }).ToListAsync(ct);
        return Ok(new { items, total, page, pageSize, totalPages });
    }

    // Khóa học của yêu cầu (tra theo slug đã chụp lúc gửi form). Khóa đã lưu trữ / ẩn khỏi website -> null.
    private Task<Course?> ResolveCourseAsync(string slug, CancellationToken ct) =>
        db.Courses.AsNoTracking().FirstOrDefaultAsync(c => c.Slug == slug && c.DeletedAt == null && c.IsPublished, ct);

    // Học viên đã có (chưa xóa) trùng email HOẶC số điện thoại (so theo chữ số, +84 = 0). Ưu tiên trùng email.
    private async Task<(User Student, string MatchedBy)?> MatchStudentAsync(ConsultationRequest c, CancellationToken ct)
    {
        var email = c.Email.Trim();
        if (email.Length > 0)
        {
            var byEmail = await db.Users.AsNoTracking()
                .FirstOrDefaultAsync(u => u.Role == "student" && u.DeletedAt == null && u.Email == email, ct);
            if (byEmail != null) return (byEmail, "email");
        }
        var phone = AdminStudentAccounts.NormalizePhone(c.Phone);
        if (phone.Length < 8) return null;
        var tail = phone[^8..];   // lọc thô trong SQL, so chính xác sau khi chuẩn hóa
        var candidates = await db.Users.AsNoTracking()
            .Where(u => u.Role == "student" && u.DeletedAt == null && u.Phone != null && u.Phone.Contains(tail))
            .ToListAsync(ct);
        var byPhone = candidates.FirstOrDefault(u => AdminStudentAccounts.NormalizePhone(u.Phone) == phone);
        return byPhone == null ? null : (byPhone, "phone");
    }

    // Lớp khách đã chọn khi gửi form (ConsultationRequests.ClassId) + lý do không ghi danh được (null = ghi danh được).
    // Admin KHÔNG chọn lại lớp: ghi danh luôn vào đúng lớp này.
    private async Task<(ChosenClass? Class, string? Problem)> ChosenClassAsync(ConsultationRequest c, Course? course, CancellationToken ct)
    {
        if (c.ClassId is not int classId)
            return (null, "Yêu cầu này chưa chọn lớp (gửi từ form trang chủ hoặc trước khi có chọn lớp). Liên hệ khách để đăng ký lại ở trang khóa học, hoặc xóa yêu cầu.");
        var today = AppTime.Today;
        var x = await db.Classes.AsNoTracking()
            .Where(k => k.Id == classId && k.DeletedAt == null)
            .Select(k => new
            {
                k.Id, k.Name, k.CourseId, k.StartDate, k.EndDate, k.MaxStudents, TeacherName = k.Teacher.FullName,
                EnrolledCount = k.Enrollments.Count(e => e.Status == "Active"),
                Slots = k.Schedules.OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime)
                    .Select(s => new { s.DayOfWeek, s.StartTime, s.EndTime }).ToList()
            })
            .FirstOrDefaultAsync(ct);
        if (x == null) return (null, $"Lớp {c.ClassName} khách chọn đã bị xóa, không ghi danh được.");
        var status = ClassCalendar.Status(x.StartDate, x.EndDate, today);
        var chosen = new ChosenClass(x.Id, x.Name, x.StartDate, x.EndDate, x.TeacherName, x.EnrolledCount, x.MaxStudents, status,
            string.Join(" · ", x.Slots.GroupBy(s => (s.StartTime, s.EndTime)).Select(g =>
                string.Join(", ", g.Select(s => s.DayOfWeek == 7 ? "CN" : $"T{s.DayOfWeek + 1}"))
                + $" {g.Key.StartTime:HH\\:mm}–{g.Key.EndTime:HH\\:mm}")),
            // Học phí niêm yết của khóa (chưa tính vào giữa khóa)
            course == null ? 0 : EnrollmentService.Quote(course.Tuition, course.DiscountPercent, 0, 1, 1, false, null).FinalTuitionFee);
        string? problem =
            course == null || x.CourseId != course.Id ? $"Lớp {x.Name} không thuộc khóa {c.CourseName} trong yêu cầu."
            : status == ClassCalendar.Finished ? $"Lớp {x.Name} đã kết thúc, không ghi danh được."
            : x.EnrolledCount >= x.MaxStudents ? $"Lớp {x.Name} đã đầy ({x.EnrolledCount}/{x.MaxStudents})."
            : null;
        return (chosen, problem);
    }

    private record ChosenClass(int Id, string Name, DateOnly StartDate, DateOnly EndDate, string TeacherName,
        int EnrolledCount, int MaxStudents, string Status, string Schedule, decimal Fee);

    // GET api/admin/consultations/5/enroll-options
    // Dữ liệu cho hộp thoại "Ghi danh": đúng những gì khách đăng ký (khóa + lớp), học viên đã có (nếu khớp),
    // và lý do không ghi danh được (nếu có).
    [HttpGet("{id:int}/enroll-options")]
    public async Task<IActionResult> EnrollOptions(int id, CancellationToken ct)
    {
        var c = await db.ConsultationRequests.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (c == null) return NotFound(new { message = "Yêu cầu tư vấn không còn tồn tại." });

        var course = await ResolveCourseAsync(c.CourseSlug, ct);
        var match = await MatchStudentAsync(c, ct);
        var (chosen, problem) = await ChosenClassAsync(c, course, ct);
        if (course == null) problem = $"Khóa {c.CourseName} đã ngừng mở hoặc đã bị xóa, không ghi danh được.";

        return Ok(new
        {
            Consultation = new { c.Id, c.FullName, c.Phone, c.Email, c.CourseSlug, c.CourseName, c.ClassId, c.ClassName, c.CreatedAt },
            Course = course == null ? null : new { course.Id, course.Name, course.Slug, course.Tuition, course.DiscountPercent },
            Class = chosen,
            Problem = problem,
            MatchedStudent = match == null ? null : new
            {
                match.Value.Student.Id, match.Value.Student.Code, match.Value.Student.FullName,
                match.Value.Student.Email, match.Value.Student.Phone, match.Value.Student.Status, match.Value.MatchedBy
            }
        });
    }

    // POST api/admin/consultations/5/enroll  { studentId?, tempPassword?, extraDiscountAmount?, discountNote? }
    // Ghi danh vào ĐÚNG lớp khách đã chọn trong yêu cầu: (tạo tài khoản nếu chưa có) -> EnrollmentService.EnrollAsync -> xóa yêu cầu.
    // EnrollAsync tự mở transaction Serializable riêng (EF không cho lồng transaction, và không được sửa service),
    // nên "tất cả hoặc không gì cả" làm bằng BÙ TRỪ: ghi danh lỗi thì xóa ngay tài khoản vừa tạo (chưa có dữ liệu nào khác).
    [HttpPost("{id:int}/enroll")]
    public async Task<IActionResult> Enroll(int id, ConsultationEnrollRequest req)
    {
        if (req.ExtraDiscountAmount > 0 && string.IsNullOrWhiteSpace(req.DiscountNote))
            return BadRequest(new { message = "Nhập lý do khi có ưu đãi riêng", errors = new { discountNote = new[] { "Nhập lý do ưu đãi" } } });

        var c = await db.ConsultationRequests.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        if (c == null) return NotFound(new { message = "Yêu cầu tư vấn không còn tồn tại." });

        var course = await ResolveCourseAsync(c.CourseSlug, HttpContext.RequestAborted);
        if (course == null)
            return Conflict(new { message = "Khóa học trong yêu cầu đã ngừng mở hoặc đã bị xóa, không ghi danh được." });

        // Kiểm tra trước (lớp chưa chọn / đã xóa / khác khóa / kết thúc / đầy) để hiếm khi phải bù trừ
        var (cls, problem) = await ChosenClassAsync(c, course, HttpContext.RequestAborted);
        if (cls == null) return c.ClassId == null ? BadRequest(new { message = problem }) : NotFound(new { message = problem });
        if (problem != null) return Conflict(new { message = problem });

        User? created = null;
        int studentId;
        if (req.StudentId is int existingId)
        {
            if (!await db.Users.AnyAsync(u => u.Id == existingId && u.Role == "student" && u.DeletedAt == null))
                return NotFound(new { message = "Không tìm thấy học viên" });
            studentId = existingId;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(c.Email))
                return BadRequest(new { message = "Yêu cầu không có email, không tạo được tài khoản. Hãy tạo học viên ở trang Học viên." });
            if (string.IsNullOrWhiteSpace(req.TempPassword))
                return BadRequest(new { message = "Nhập mật khẩu tạm cho tài khoản mới", errors = new { tempPassword = new[] { "Nhập mật khẩu tạm" } } });
            var match = await MatchStudentAsync(c, HttpContext.RequestAborted);
            if (match != null)
                return Conflict(new { message = match.Value.MatchedBy == "email"
                    ? $"Email đã thuộc học viên {match.Value.Student.Code} · {match.Value.Student.FullName}. Hãy ghi danh vào tài khoản đó."
                    : $"Số điện thoại đã thuộc học viên {match.Value.Student.Code} · {match.Value.Student.FullName}. Hãy ghi danh vào tài khoản đó." });

            var (student, status, error) = await AdminStudentAccounts.CreateAsync(db, new StudentAccountInput(
                c.FullName, c.Email, AdminStudentAccounts.NormalizePhone(c.Phone), req.TempPassword));
            if (student == null) return StatusCode(status, new { message = error });
            created = student;
            studentId = student.Id;
        }

        EnrollmentResult result;
        try
        {
            result = await enrollments.EnrollAsync(studentId, cls.Id, new EnrollOptions(req.ExtraDiscountAmount, req.DiscountNote?.Trim()));
        }
        catch
        {
            if (created != null) await RemoveCreatedAsync(created.Id);
            throw;
        }
        if (!result.Success)
        {
            if (created != null) await RemoveCreatedAsync(created.Id);   // không để lại tài khoản mồ côi
            return StatusCode(result.StatusCode, new { message = result.Message });
        }

        // Ghi danh xong: yêu cầu tư vấn đã xử lý -> xóa
        await db.ConsultationRequests.Where(x => x.Id == id).ExecuteDeleteAsync();

        var code = created?.Code ?? await db.Users.Where(u => u.Id == studentId).Select(u => u.Code).FirstAsync();
        return StatusCode(StatusCodes.Status201Created, new
        {
            StudentId = studentId,
            StudentCode = code,
            EnrollmentId = result.EnrollmentId,
            Created = created != null,
            Message = created != null
                ? $"Đã tạo tài khoản {code} và ghi danh vào lớp {cls.Name}"
                : $"Đã ghi danh {code} vào lớp {cls.Name}"
        });
    }

    // Bù trừ: xóa tài khoản vừa tạo khi ghi danh thất bại (tài khoản mới chưa có ghi danh / phiếu thu nào).
    // Không dùng token của request: client ngắt kết nối giữa chừng vẫn phải dọn.
    private async Task RemoveCreatedAsync(int userId)
    {
        db.ChangeTracker.Clear();
        await db.Users.Where(u => u.Id == userId && u.Role == "student").ExecuteDeleteAsync(CancellationToken.None);
    }
}
