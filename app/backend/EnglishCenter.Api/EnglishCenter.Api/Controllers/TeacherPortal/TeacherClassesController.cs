using EnglishCenter.Api.Data;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.TeacherPortal;

// Tổng quan, lớp phụ trách, lịch dạy. Lịch sinh từ ClassSchedules (lịch tuần) trong khoảng ngày của lớp,
// giống cách trang Lịch học của Student, không lưu buổi học riêng.
[Route("api/teacher")]
public class TeacherClassesController : TeacherControllerBase
{
    private const int MaxScheduleDays = 62;

    public TeacherClassesController(AppDbContext db) : base(db) { }

    // GET api/teacher/dashboard
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        var today = AppTime.Today;
        var classes = await MyClasses.AsNoTracking()
            .Select(c => new { c.Id, c.StartDate, c.EndDate })
            .ToListAsync();
        var ongoing = classes.Count(c => ClassCalendar.Status(c.StartDate, c.EndDate, today) == "Ongoing");

        var studentCount = await MyEnrollments.Select(e => e.StudentId).Distinct().CountAsync();
        var assignmentCount = await Db.AssignmentFiles
            .CountAsync(a => a.FileType == "Teacher" && a.TeacherId == TeacherId);

        var weekAgo = AppTime.Now.AddDays(-7);
        var recent = await (
            from s in Db.AssignmentFiles
            where s.FileType == "Student" && s.TeacherId == TeacherId
            from st in Db.Users.Where(x => x.Id == s.StudentId)
            from a in Db.AssignmentFiles.Where(x => x.Id == s.AssignmentId).DefaultIfEmpty()
            orderby s.CreatedAt descending
            select new
            {
                s.Id, s.AssignmentId, AssignmentTitle = a != null ? a.Title : s.Title,
                StudentCode = st.Code, StudentName = st.FullName,
                SubmittedAt = s.CreatedAt, HasFile = s.FilePath != ""
            })
            .Take(8)
            .ToListAsync();
        var newSubmissions = await Db.AssignmentFiles
            .CountAsync(s => s.FileType == "Student" && s.TeacherId == TeacherId && s.CreatedAt >= weekAgo);

        // Buổi 7 ngày qua (tính cả hôm nay) chưa điểm danh
        var lastWeek = await EventsAsync(today.AddDays(-6), today);
        var unmarked = lastWeek.Where(e => !e.AttendanceMarked)
            .GroupBy(e => (e.ClassId, e.Date)).Select(g => g.First())
            .OrderByDescending(e => e.Date).ToList();

        return Ok(new
        {
            ClassCount = classes.Count,
            OngoingClassCount = ongoing,
            StudentCount = studentCount,
            AssignmentCount = assignmentCount,
            NewSubmissionCount = newSubmissions,
            Today = lastWeek.Where(e => e.Date == today).ToList(),
            UnmarkedSessions = unmarked,
            RecentSubmissions = recent
        });
    }

    // GET api/teacher/classes?status=Ongoing|Upcoming|Finished&q= (q tìm theo mã lớp, tên lớp, tên khóa)
    [HttpGet("classes")]
    public async Task<IActionResult> Classes(string? status, string? q)
    {
        var today = AppTime.Today;
        var query = MyClasses.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(c => c.Name.Contains(term) || c.Course.Name.Contains(term));
        }
        var rows = await query
            .OrderByDescending(c => c.StartDate)
            .Select(c => new
            {
                c.Id, c.Name, c.CourseId, CourseName = c.Course.Name, c.StartDate, c.EndDate,
                c.MaxStudents,
                EnrolledCount = c.Enrollments.Count(e => e.Status == "Active"),
                Schedules = c.Schedules.OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime)
                    .Select(s => new { s.DayOfWeek, s.StartTime, s.EndTime, RoomName = s.Room.Name })
                    .ToList()
            })
            .ToListAsync();

        var items = rows
            .Select(c => new
            {
                c.Id, c.Name, c.CourseId, c.CourseName, c.StartDate, c.EndDate, c.MaxStudents,
                c.EnrolledCount, c.Schedules,
                Status = ClassCalendar.Status(c.StartDate, c.EndDate, today)
            })
            .Where(c => string.IsNullOrEmpty(status) || c.Status == status)
            .ToList();
        return Ok(items);
    }

    // GET api/teacher/classes/5 - thông tin lớp + danh sách học viên
    [HttpGet("classes/{id:int}")]
    public async Task<IActionResult> ClassDetail(int id)
    {
        var c = await MyClasses.AsNoTracking()
            .Where(x => x.Id == id)
            .Select(x => new
            {
                x.Id, x.Name, x.CourseId, CourseName = x.Course.Name, x.StartDate, x.EndDate,
                x.MaxStudents, CourseTotal = x.Course.TotalSessions,
                Schedules = x.Schedules.OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime)
                    .Select(s => new { s.DayOfWeek, s.StartTime, s.EndTime, RoomName = s.Room.Name })
                    .ToList(),
                Students = x.Enrollments.Where(e => e.Student.DeletedAt == null).OrderBy(e => e.Student.FullName)
                    .Select(e => new
                    {
                        e.Student.Id, e.Student.Code, e.Student.FullName, e.Student.Phone,
                        e.Student.Email, EnrollmentStatus = e.Status, EnrolledAt = e.CreatedAt
                    })
                    .ToList()
            })
            .FirstOrDefaultAsync();
        if (c == null) return Error(404, "Không tìm thấy lớp hoặc bạn không phụ trách lớp này");

        // Tổng số buổi tính từ lịch lớp, cùng cách tính với trang Lịch học của học viên
        var slots = c.Schedules.Select(s => new ClassCalendar.Slot(s.DayOfWeek, s.StartTime, s.EndTime)).ToList();
        return Ok(new
        {
            c.Id, c.Name, c.CourseId, c.CourseName, c.StartDate, c.EndDate, c.MaxStudents,
            TotalSessions = ClassCalendar.TotalSessions(c.StartDate, c.EndDate, slots, c.CourseTotal),
            SessionsDone = ClassCalendar.DoneSessions(c.StartDate, c.EndDate, slots, AppTime.Today, c.CourseTotal),
            c.Schedules, c.Students,
            EnrolledCount = c.Students.Count(s => s.EnrollmentStatus == "Active"),
            Status = ClassCalendar.Status(c.StartDate, c.EndDate, AppTime.Today)
        });
    }

    // GET api/teacher/schedule?from=2026-11-09&to=2026-11-15 - các buổi dạy trong khoảng ngày
    [HttpGet("schedule")]
    public async Task<IActionResult> Schedule(DateOnly? from, DateOnly? to)
    {
        var start = from ?? AppTime.StartOfWeek(AppTime.Today);
        var end = to ?? start.AddDays(6);
        if (end < start) return Error(400, "Ngày kết thúc phải sau ngày bắt đầu");
        if (end.DayNumber - start.DayNumber >= MaxScheduleDays) return Error(400, $"Chỉ xem tối đa {MaxScheduleDays} ngày");

        return Ok(await EventsAsync(start, end));
    }

    // GET api/teacher/schedule/history?classId=&from=&to= - lịch sử dạy: các buổi ĐÃ dạy (đến hôm nay), mới nhất trước,
    // kèm "Buổi n/tổng", sĩ số và số có mặt / muộn / vắng / có phép. Mặc định 90 ngày gần nhất, tối đa 366 ngày.
    [HttpGet("schedule/history")]
    public async Task<IActionResult> History(int? classId, DateOnly? from, DateOnly? to)
    {
        var today = AppTime.Today;
        var end = to == null || to > today ? today : to.Value;
        var start = from ?? end.AddDays(-89);
        if (end < start) return Error(400, "Ngày kết thúc phải sau ngày bắt đầu");
        if (end.DayNumber - start.DayNumber > 366) return Error(400, "Chỉ xem tối đa 1 năm");

        var events = await EventsAsync(start, end, classId);
        // Buổi hôm nay chỉ tính là "đã dạy" khi đã qua giờ kết thúc
        var now = TimeOnly.FromDateTime(AppTime.Now);
        return Ok(events.Where(e => e.Date < today || e.EndTime <= now)
            .OrderByDescending(e => e.Date).ThenByDescending(e => e.StartTime).ToList());
    }

    // Các buổi dạy trong khoảng ngày. Dùng ClassCalendar.Sessions giống lịch học của học viên
    // -> cùng số thứ tự "Buổi n/tổng" và cắt đúng theo số buổi của khóa.
    private async Task<List<ScheduleEvent>> EventsAsync(DateOnly from, DateOnly to, int? classId = null)
    {
        var classes = await MyClasses.AsNoTracking()
            .Where(c => c.StartDate <= to && c.EndDate >= from && (classId == null || c.Id == classId))
            .Select(c => new
            {
                c.Id, c.Name, CourseName = c.Course.Name, CourseTotal = c.Course.TotalSessions, c.StartDate, c.EndDate,
                Slots = c.Schedules.Select(s => new { s.DayOfWeek, s.StartTime, s.EndTime, RoomName = s.Room.Name }).ToList(),
                StudentCount = c.Enrollments.Count(e => e.Status == "Active" && e.Student.DeletedAt == null)
            })
            .ToListAsync();
        var ids = classes.Select(c => c.Id).ToList();

        // Điểm danh theo (lớp, ngày): đếm từng trạng thái
        var att = (await Db.Attendances.AsNoTracking()
                .Where(a => ids.Contains(a.ClassId) && a.Date >= from && a.Date <= to)
                .GroupBy(a => new { a.ClassId, a.Date, a.Status })
                .Select(g => new { g.Key.ClassId, g.Key.Date, g.Key.Status, Count = g.Count() })
                .ToListAsync())
            .GroupBy(x => (x.ClassId, x.Date))
            .ToDictionary(g => g.Key, g => g.ToDictionary(x => x.Status, x => x.Count));

        var events = new List<ScheduleEvent>();
        foreach (var c in classes)
        {
            var slots = c.Slots.Select(s => new ClassCalendar.Slot(s.DayOfWeek, s.StartTime, s.EndTime)).ToList();
            var all = ClassCalendar.Sessions(c.StartDate, c.EndDate, slots, c.CourseTotal).ToList();
            foreach (var s in all.Where(x => x.Date >= from && x.Date <= to))
            {
                var room = c.Slots.First(x => x.DayOfWeek == s.Slot.DayOfWeek && x.StartTime == s.Slot.StartTime).RoomName;
                att.TryGetValue((c.Id, s.Date), out var counts);
                int Get(string k) => counts != null && counts.TryGetValue(k, out var n) ? n : 0;
                events.Add(new ScheduleEvent(s.Date, c.Id, c.Name, c.CourseName, s.Slot.StartTime, s.Slot.EndTime, room, counts != null)
                {
                    SessionNo = s.Number,
                    TotalSessions = all.Count,
                    StudentCount = c.StudentCount,
                    Present = Get("Present"), Late = Get("Late"), Absent = Get("Absent"), Excused = Get("Excused")
                });
            }
        }
        // Lớp có 2 ca trong 1 ngày: điểm danh chung 1 lần/ngày nên giữ cả 2 ca, cùng trạng thái
        return events.OrderBy(e => e.Date).ThenBy(e => e.StartTime).ToList();
    }

    public record ScheduleEvent(DateOnly Date, int ClassId, string ClassName, string CourseName,
        TimeOnly StartTime, TimeOnly EndTime, string RoomName, bool AttendanceMarked)
    {
        public int SessionNo { get; init; }       // buổi thứ mấy của lớp
        public int TotalSessions { get; init; }   // tổng số buổi của lớp
        public int StudentCount { get; init; }    // sĩ số đang học
        public int Present { get; init; }
        public int Late { get; init; }
        public int Absent { get; init; }
        public int Excused { get; init; }
    }
}
