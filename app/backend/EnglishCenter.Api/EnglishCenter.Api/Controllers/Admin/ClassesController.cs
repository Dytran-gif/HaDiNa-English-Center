using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Admin;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Entities;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;

namespace EnglishCenter.Api.Controllers.Admin;

[ApiController]
[Route("api/admin/classes")]
[Authorize(Roles = "admin")]
public class ClassesController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ScheduleService _schedules;
    private readonly EnrollmentService _enrollments;
    private readonly IWebHostEnvironment _env;

    public ClassesController(AppDbContext db, ScheduleService schedules, EnrollmentService enrollments, IWebHostEnvironment env)
    {
        _db = db;
        _schedules = schedules;
        _enrollments = enrollments;
        _env = env;
    }

    private static DateOnly Today() => AppTime.Today;

    private static string StatusOf(DateOnly start, DateOnly end, DateOnly today) => ClassCalendar.Status(start, end, today);

    private async Task<string?> TeacherAvailabilityError(int teacherId, int? currentTeacherId)
    {
        var status = await _db.Users.Where(u => u.Id == teacherId && u.Role == "teacher").Select(u => u.Status).FirstOrDefaultAsync();
        if (status == null) return "Giáo viên không tồn tại";
        if (status == "OnLeave" && teacherId != currentTeacherId) return "Giáo viên đang tạm nghỉ, không thể xếp vào lớp";
        return null;
    }

    private static IQueryable<ClassResponse> Project(IQueryable<CourseClass> query)
    {
        return query.Select(c => new ClassResponse
        {
            Id = c.Id,
            Name = c.Name,
            CourseId = c.CourseId,
            CourseName = c.Course.Name,
            TeacherId = c.TeacherId,
            TeacherName = c.Teacher.FullName,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            MaxStudents = c.MaxStudents,
            EnrolledCount = c.Enrollments.Count(e => e.Status == "Active"),
            Schedules = c.Schedules
                .OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime)
                .Select(s => new ClassScheduleItem
                {
                    Id = s.Id,
                    DayOfWeek = s.DayOfWeek,
                    StartTime = s.StartTime,
                    EndTime = s.EndTime,
                    RoomId = s.RoomId,
                    RoomName = s.Room.Name
                }).ToList()
        });
    }

    // Lấy một lớp kèm danh sách học viên (trang chi tiết)
    private async Task<ClassResponse?> BuildDetail(int id)
    {
        var cls = await Project(_db.Classes.Where(c => c.Id == id)).FirstOrDefaultAsync();
        if (cls == null) return null;

        cls.Status = StatusOf(cls.StartDate, cls.EndDate, Today());

        cls.Students = await _db.Enrollments
            .Where(e => e.ClassId == id && e.Student.DeletedAt == null)
            .OrderBy(e => e.Student.FullName)
            .Select(e => new ClassStudentItem
            {
                EnrollmentId = e.Id,
                StudentId = e.StudentId,
                Code = e.Student.Code,
                FullName = e.Student.FullName,
                Phone = e.Student.Phone,
                Status = e.Status,
                FinalTuitionFee = e.FinalTuitionFee,
                PaidAmount = (e.Payments.Where(p => p.Status == "Confirmed" && p.Kind == "Payment").Sum(p => (decimal?)p.Amount) ?? 0)
                    - (e.Payments.Where(p => p.Status == "Confirmed" && p.Kind == "Refund").Sum(p => (decimal?)p.Amount) ?? 0)
            })
            .ToListAsync();

        foreach (var s in cls.Students)
        {
            var b = new TuitionBalance(s.FinalTuitionFee, s.PaidAmount, 0, 0);
            s.RemainingAmount = b.Remaining;
            s.PaymentStatus = b.Status;
            s.IsPaid = b.Remaining == 0;
        }

        return cls;
    }

    // GET api/admin/classes?courseId=&teacherId=&status=&page=1&pageSize=10
    [HttpGet]
    public async Task<IActionResult> GetAll(int? courseId, int? teacherId, string? status, string? search,
        DateOnly? date = null, int page = 1, int pageSize = 10)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 100) pageSize = 100;

        var today = Today();
        var query = _db.Classes.AsQueryable()
            .Where(c => c.DeletedAt == null)   // lớp đã lưu trữ không hiện trong danh sách quản lý
            .WhereContains(search, c => c.Name, c => c.Course.Name);

        if (courseId != null)
            query = query.Where(c => c.CourseId == courseId);
        if (teacherId != null)
            query = query.Where(c => c.TeacherId == teacherId);
        // ?date=yyyy-MM-dd: chỉ các lớp đang chạy vào ngày đó và có buổi học đúng thứ của ngày đó (dashboard "Lớp học hôm nay")
        if (date != null)
        {
            var day = date.Value;
            var weekday = (byte)AppTime.DayNo(day);
            query = query.Where(c => c.StartDate <= day && c.EndDate >= day && c.Schedules.Any(s => s.DayOfWeek == weekday));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            switch (status.Trim().ToLower())
            {
                case "upcoming":
                    query = query.Where(c => today < c.StartDate);
                    break;
                case "ongoing":
                    query = query.Where(c => c.StartDate <= today && today <= c.EndDate);
                    break;
                case "finished":
                    query = query.Where(c => today > c.EndDate);
                    break;
                case "active":   // tab "Đang hoạt động": sắp mở + đang học (lớp đã kết thúc nằm ở tab Lịch sử)
                    query = query.Where(c => today <= c.EndDate);
                    break;
                default:
                    return BadRequest(new { message = "status phải là Upcoming, Ongoing, Active hoặc Finished" });
            }
        }

        var total = await query.CountAsync();

        var items = await Project(query.OrderByDescending(c => c.StartDate).ThenBy(c => c.Id)
                .SlicePage(page, pageSize, total))
            .ToListAsync();

        foreach (var item in items)
            item.Status = StatusOf(item.StartDate, item.EndDate, today);

        return Ok(new PagedResult<ClassResponse>
        {
            Items = items,
            TotalItems = total,
            Page = page,
            PageSize = pageSize
        });
    }

    [HttpGet("available")]
    public async Task<IActionResult> GetAvailableAsync(string? search)
    {
        var today = AppTime.Today;
        var items = await _db.Classes.AsNoTracking()
            .Where(c => c.EndDate >= today && c.Enrollments.Count(e => e.Status == "Active") < c.MaxStudents)
            .WhereContains(search, c => c.Name, c => c.Course.Name)
            .OrderBy(c => c.Name).ThenBy(c => c.Id)
            .Select(c => new AvailableClassResponse
            {
                Id = c.Id,
                Name = c.Name,
                CourseId = c.CourseId,
                CourseName = c.Course.Name,
                TeacherName = c.Teacher.FullName,
                Enrolled = c.Enrollments.Count(e => e.Status == "Active"),
                Capacity = c.MaxStudents,
                Tuition = c.Course.Tuition,
                DiscountPercent = c.Course.DiscountPercent
            }).ToListAsync();

        foreach (var item in items)
            item.FinalTuition = item.Tuition - Math.Round(item.Tuition * item.DiscountPercent / 100, 2);

        return Ok(items);
    }

    // GET api/admin/classes/5
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(int id)
    {
        var cls = await BuildDetail(id);
        if (cls == null)
            return NotFound(new { message = "Không tìm thấy lớp học" });

        return Ok(cls);
    }

    // POST api/admin/classes
    [HttpPost]
    public async Task<IActionResult> Create(ClassRequest req)
    {
        await using var tx = await _db.Database.BeginTransactionAsync();
        await CoursesController.LockCourseAsync(_db, req.CourseId);   // không chen vào lúc khóa đang bị lưu trữ
        var course = await _db.Courses.FindAsync(req.CourseId);
        if (course == null || course.DeletedAt != null)   // khóa đã lưu trữ không xếp lớp được
            return BadRequest(new { message = "Khóa học không tồn tại" });

        var teacherError = await TeacherAvailabilityError(req.TeacherId, null);
        if (teacherError != null)
            return BadRequest(new { message = teacherError });

        var check = await _schedules.CheckAsync(null, req, course);
        if (check.Error != null)
            return StatusCode(check.StatusCode, new { message = check.Error });

        var cls = new CourseClass
        {
            Name = req.Name.Trim(),
            CourseId = req.CourseId,
            TeacherId = req.TeacherId,
            StartDate = req.StartDate,
            EndDate = check.EndDate,
            MaxStudents = req.MaxStudents,
            Schedules = req.Schedules.Select(s => new ClassSchedule
            {
                RoomId = s.RoomId,
                DayOfWeek = (byte)s.DayOfWeek,
                StartTime = s.StartTime,
                EndTime = s.EndTime
            }).ToList()
        };
        _db.Classes.Add(cls);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        var result = await BuildDetail(cls.Id);
        return CreatedAtAction(nameof(GetById), new { id = cls.Id }, result);
    }

    // PUT api/admin/classes/5 (thay toàn bộ lịch học bằng danh sách mới)
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(int id, ClassRequest req)
    {
        await using var tx = await _db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await ClassLifecycle.LockAsync(_db, id);
        var cls = await _db.Classes.Include(c => c.Schedules).FirstOrDefaultAsync(c => c.Id == id);
        if (cls == null)
            return NotFound(new { message = "Không tìm thấy lớp học" });
        if (cls.DeletedAt != null)
            return Conflict(new { message = "Lớp đã được lưu trữ, không sửa được" });

        await CoursesController.LockCourseAsync(_db, req.CourseId);
        var course = await _db.Courses.FindAsync(req.CourseId);
        if (course == null || course.DeletedAt != null)   // khóa đã lưu trữ không xếp lớp được
            return BadRequest(new { message = "Khóa học không tồn tại" });

        var teacherError = await TeacherAvailabilityError(req.TeacherId, cls.TeacherId);
        if (teacherError != null)
            return BadRequest(new { message = teacherError });

        if (cls.CourseId != req.CourseId && await _db.Enrollments.AnyAsync(e => e.ClassId == id))
            return Conflict(new { message = "Lớp đã có học viên ghi danh, không thể đổi khóa học" });

        var activeCount = await _db.Enrollments.CountAsync(e => e.ClassId == id && e.Status == "Active");
        if (req.MaxStudents != cls.MaxStudents && req.MaxStudents < activeCount)
            return Conflict(new { message = $"Lớp đang có {activeCount} học viên, sĩ số tối đa không được nhỏ hơn" });

        var check = await _schedules.CheckAsync(id, req, course, cls);
        if (check.Error != null)
            return StatusCode(check.StatusCode, new { message = check.Error });

        // Lịch mới có làm học viên trong lớp bị trùng với lớp khác họ đang học không
        if (check.ScheduleChanged && !req.Force)
        {
            var clashes = await _enrollments.StudentConflictsForScheduleAsync(id, req.StartDate, check.EndDate,
                req.Schedules.Select(s => new ClassCalendar.Slot(s.DayOfWeek, s.StartTime, s.EndTime)));
            if (clashes.Count > 0)
                return Conflict(new
                {
                    code = "STUDENT_SCHEDULE_CONFLICT",
                    message = $"Lịch mới trùng lịch học của {clashes.Count} học viên trong lớp: " +
                              string.Join("; ", clashes.Take(5)) + (clashes.Count > 5 ? $"; và {clashes.Count - 5} học viên khác" : "") +
                              ". Gửi lại với force = true nếu vẫn muốn lưu.",
                    studentConflicts = clashes
                });
        }

        // Xóa lịch cũ rồi thêm lịch mới, làm trong một transaction
        cls.Name = req.Name.Trim();
        cls.CourseId = req.CourseId;
        cls.TeacherId = req.TeacherId;
        cls.StartDate = req.StartDate;
        cls.EndDate = check.EndDate;
        cls.MaxStudents = req.MaxStudents;

        if (check.ScheduleChanged)
        {
            _db.ClassSchedules.RemoveRange(cls.Schedules.ToList());
            await _db.SaveChangesAsync();
            _db.ClassSchedules.AddRange(req.Schedules.Select(s => new ClassSchedule
            {
                ClassId = id,
                RoomId = s.RoomId,
                DayOfWeek = (byte)s.DayOfWeek,
                StartTime = s.StartTime,
                EndTime = s.EndTime
            }));
        }
        await _db.SaveChangesAsync();

        await tx.CommitAsync();

        var result = await BuildDetail(id);
        return Ok(result);
    }

    // DELETE api/admin/classes/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(int id)
    {
        await using var tx = await _db.Database.BeginTransactionAsync();
        await ClassLifecycle.LockAsync(_db, id);
        var cls = await _db.Classes.FindAsync(id);
        if (cls == null || cls.DeletedAt != null)
            return NotFound(new { message = "Không tìm thấy lớp học" });

        var finished = ClassCalendar.Status(cls.StartDate, cls.EndDate, Today()) == ClassCalendar.Finished;

        // Chưa có học viên: xóa hẳn. Bài tập GV giao cho lớp (FK Assignments -> Classes là Restrict) xóa cùng transaction,
        // file của bài tập chỉ xóa sau khi commit (rollback thì file vẫn còn).
        if (!await _db.Enrollments.AnyAsync(e => e.ClassId == id))
        {
            var assignments = await _db.AssignmentFiles.Where(a => a.ClassId == id).ToListAsync();
            var assignmentIds = assignments.Select(a => a.Id).ToList();
            assignments.AddRange(await _db.AssignmentFiles
                .Where(a => a.AssignmentId != null && assignmentIds.Contains(a.AssignmentId.Value) && a.ClassId != id).ToListAsync());
            _db.AssignmentFiles.RemoveRange(assignments);
            _db.Classes.Remove(cls);   // lịch học, điểm danh của lớp tự xóa theo (cascade)
            try { await _db.SaveChangesAsync(); }
            catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 547 })
            {
                return Conflict(new { message = "Lớp vẫn còn dữ liệu liên quan (đánh giá, nhận xét...), không thể xóa. Hãy tải lại danh sách." });
            }
            await tx.CommitAsync();
            foreach (var a in assignments) AssignmentFileStorage.Delete(_env, a.FilePath);
            return NoContent();
        }

        // Có học viên + lớp chưa kết thúc: không xóa được
        if (!finished)
            return Conflict(new { message = "Lớp đang học hoặc sắp khai giảng đã có học viên, không thể xóa. Hãy rút học viên hoặc chờ lớp kết thúc." });

        // Có học viên + lớp ĐÃ KẾT THÚC (tab Lịch sử): XÓA MỀM (DeletedAt) - ẩn ở Admin, Giáo viên, Học viên,
        // dữ liệu vẫn trong DB vì ghi danh mang phiếu thu (doanh thu, biên lai), điểm danh, bài tập, đánh giá.

        cls.DeletedAt = AppTime.Now;
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(new { archived = true, message = $"Đã xóa lớp {cls.Name}" });
    }

    // POST api/admin/classes/5/students  { "studentId": 2 }
    [HttpPost("{id}/students")]
    public async Task<IActionResult> AddStudent(int id, AddStudentRequest req)
    {
        if (req.ExtraDiscountAmount > 0 && string.IsNullOrWhiteSpace(req.DiscountNote))
            return BadRequest(new { message = "Nhập lý do khi có ưu đãi riêng", errors = new { discountNote = new[] { "Nhập lý do ưu đãi" } } });
        var result = await _enrollments.EnrollAsync(req.StudentId, id,
            new EnrollOptions(req.ExtraDiscountAmount, req.DiscountNote, req.ProrateRemaining));
        if (!result.Success)
            return StatusCode(result.StatusCode, new { message = result.Message });

        var detail = await BuildDetail(id);
        return StatusCode(StatusCodes.Status201Created, detail);
    }

    // DELETE api/admin/classes/5/students/12  (12 = id ghi danh)
    [HttpDelete("{id}/students/{enrollmentId}")]
    public async Task<IActionResult> RemoveStudent(int id, int enrollmentId)
    {
        var enrollment = await _db.Enrollments
            .FirstOrDefaultAsync(e => e.Id == enrollmentId && e.ClassId == id);
        if (enrollment == null)
            return NotFound(new { message = "Không tìm thấy ghi danh trong lớp này" });

        // Lớp đã kết thúc: học viên đã học xong, không rút được nữa (FE cũng ẩn nút "Rút khỏi lớp")
        var cls = await _db.Classes.FindAsync(id);
        if (cls != null && ClassCalendar.Status(cls.StartDate, cls.EndDate, Today()) == ClassCalendar.Finished)
            return Conflict(new { message = "Lớp đã kết thúc, không thể rút học viên" });

        var result = await _enrollments.WithdrawAsync(enrollment.StudentId, enrollmentId);
        if (!result.Success)
            return StatusCode(result.StatusCode, new { message = result.Message });

        return Ok(new { message = result.Message });
    }
}
