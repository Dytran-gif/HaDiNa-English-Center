using EnglishCenter.Api.Data;
using EnglishCenter.Api.Entities;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Services;

// Bảng Notifications: tổng hợp (idempotent) từ dữ liệu sẵn có mỗi khi API thông báo được gọi.
// Không sửa luồng nghiệp vụ khác; DedupeKey bảo đảm mỗi sự kiện chỉ sinh 1 thông báo.
public static class NotificationService
{
    private const int HistoryTake = 40;
    /// <summary>Tiền tố nguồn của thông báo qr-payments trong DedupeKey: "...:qr-payments:qrpay:{paymentId}"</summary>
    public const string QrPaySource = "qrpay:";
    private const int KeepPerUser = 100;

    public static async Task SyncAsync(AppDbContext db, string role, int userId,
        int? studentId = null, int? teacherId = null, CancellationToken ct = default)
    {
        var rows = new List<(string Type, string? Detail, DateTime At, string Source, string? Link)>();

        if (role == "student" && studentId is > 0)
        {
            var regs = await db.CourseRegistrations.AsNoTracking()
                .Where(r => r.StudentId == studentId && r.Status == "Assigned" && r.AssignedAt != null)
                .Select(r => new { r.Id, At = r.AssignedAt!.Value, Course = r.Course.Name, Class = r.Class != null ? r.Class.Name : null })
                .ToListAsync(ct);
            foreach (var r in regs) rows.Add(("courses", $"Đã xếp lớp {r.Class ?? r.Course}", r.At, $"reg:{r.Id}", "/student/courses?tab=mine"));

            var pays = await db.Payments.AsNoTracking()
                .Where(p => p.Enrollment.StudentId == studentId
                    && (p.Status == PaymentService.Confirmed || p.Status == PaymentService.Rejected)
                    && p.ConfirmedAt != null)
                .Select(p => new { p.Id, At = p.ConfirmedAt!.Value, Course = p.Enrollment.Class.Course.Name, p.Status })
                .ToListAsync(ct);
            foreach (var p in pays)
                rows.Add(("tuition", $"{p.Course} · {(p.Status == PaymentService.Confirmed ? "đã xác nhận" : "bị từ chối")}", p.At, $"pay:{p.Id}", "/student/tuition"));

            var fbs = await db.StudentFeedbacks.AsNoTracking()
                .Where(f => f.StudentId == studentId)
                .Select(f => new { f.Id, f.CreatedAt, Teacher = f.Teacher.FullName })
                .ToListAsync(ct);
            foreach (var f in fbs) rows.Add(("feedback", $"GV {f.Teacher} vừa nhận xét bạn", f.CreatedAt, $"fb:{f.Id}", "/student/feedback"));

            // Bài tập mới GV giao cho lớp mình đang học (bài của 1 lớp, hoặc bài chung của GV lớp đó trong khóa)
            var asgs = await db.AssignmentFiles.AsNoTracking()
                .Where(a => a.FileType == "Teacher" && db.Enrollments.Any(e => e.StudentId == studentId && e.Status == "Active"
                    && e.Class.DeletedAt == null
                    && (a.ClassId == e.ClassId || (a.ClassId == null && a.CourseId == e.Class.CourseId && a.TeacherId == e.Class.TeacherId))))
                .Select(a => new { a.Id, a.Title, a.CreatedAt, a.DueAt })
                .ToListAsync(ct);
            foreach (var a in asgs)
                rows.Add(("assignments", a.DueAt != null ? $"{a.Title} · hạn {a.DueAt:HH:mm dd/MM}" : a.Title, a.CreatedAt, $"asg:{a.Id}", "/student/courses?tab=mine"));
        }
        else if (role == "teacher" && teacherId is > 0)
        {
            // Học viên nộp bài: ghi rõ AI nộp bài NÀO, lớp nào; bấm vào mở thẳng danh sách bài nộp của bài đó
            var subs = await db.AssignmentFiles.AsNoTracking()
                .Where(s => s.FileType == "Student" && s.TeacherId == teacherId)
                .Select(s => new
                {
                    s.Id, s.CreatedAt, s.Title, s.AssignmentId,
                    Student = db.Users.Where(u => u.Id == s.StudentId).Select(u => u.FullName).FirstOrDefault(),
                    ClassName = db.Classes.Where(c => c.Id == s.ClassId).Select(c => c.Name).FirstOrDefault(),
                    DueAt = db.AssignmentFiles.Where(a => a.Id == s.AssignmentId).Select(a => a.DueAt).FirstOrDefault()
                })
                .ToListAsync(ct);
            foreach (var s in subs)
                rows.Add(("assignments",
                    $"{s.Student} nộp \"{s.Title}\"{(s.ClassName != null ? $" · {s.ClassName}" : "")}{(s.DueAt != null && s.CreatedAt > s.DueAt ? " · nộp trễ" : "")}",
                    s.CreatedAt, $"sub:{s.Id}", s.AssignmentId != null ? $"/teacher/assignments?open={s.AssignmentId}" : "/teacher/assignments"));

            // Học viên mới vào lớp mình dạy
            var enrolls = await db.Enrollments.AsNoTracking()
                .Where(e => e.Class.TeacherId == teacherId && e.Class.DeletedAt == null && e.Status == "Active")
                .Select(e => new { e.Id, e.CreatedAt, e.ClassId, Student = e.Student.FullName, ClassName = e.Class.Name })
                .ToListAsync(ct);
            foreach (var e in enrolls)
                rows.Add(("enrollments", $"{e.Student} vào lớp {e.ClassName}", e.CreatedAt, $"enr:{e.Id}", $"/teacher/classes/{e.ClassId}"));

            // Được Admin phân công lớp sắp mở (bảng Classes không có ngày phân công -> ghi nhận lúc phát hiện lần đầu)
            var today = AppTime.Today;
            var classes = await db.Classes.AsNoTracking()
                .Where(c => c.TeacherId == teacherId && c.DeletedAt == null && c.StartDate >= today)
                .Select(c => new { c.Id, c.Name, Course = c.Course.Name, c.StartDate })
                .ToListAsync(ct);
            foreach (var c in classes)
                rows.Add(("classes", $"Lớp {c.Name} ({c.Course}) · khai giảng {c.StartDate:dd/MM/yyyy}", AppTime.Now,
                    $"class:{c.Id}:{teacherId}", $"/teacher/classes/{c.Id}"));

            // Học viên đánh giá mình (cả đánh giá chờ Admin duyệt)
            var reviews = await db.TeacherReviews.AsNoTracking()
                .Where(r => r.TeacherId == teacherId)
                .Select(r => new { r.Id, r.CreatedAt, r.Rating, ClassName = r.Class.Name })
                .ToListAsync(ct);
            foreach (var r in reviews)
                rows.Add(("reviews", $"{r.Rating}★ từ học viên lớp {r.ClassName}", r.CreatedAt, $"review:{r.Id}", "/teacher/feedback?tab=reviews"));
        }
        else if (role == "admin")
        {
            var pays = await db.Payments.AsNoTracking()
                .Where(p => p.Status == PaymentService.Pending && p.Kind == PaymentService.KindPayment)
                .Select(p => new { p.Id, p.CreatedAt, Student = p.Enrollment.Student.FullName, p.Amount })
                .ToListAsync(ct);
            foreach (var p in pays) rows.Add(("payments", $"{p.Student} · {p.Amount:N0}", p.CreatedAt, $"pay:{p.Id}", null));

            var reviews = await db.TeacherReviews.AsNoTracking()
                .Where(r => !r.IsPublished)
                .Select(r => new { r.Id, r.CreatedAt, Teacher = r.Teacher.FullName, Course = r.Class.Course.Name })
                .ToListAsync(ct);
            foreach (var r in reviews) rows.Add(("reviews", $"{r.Teacher} · {r.Course}", r.CreatedAt, $"review:{r.Id}", null));

            var consults = await db.ConsultationRequests.AsNoTracking()
                .Select(c => new { c.Id, c.CreatedAt, c.FullName, c.Phone })
                .ToListAsync(ct);
            foreach (var c in consults) rows.Add(("consultations", $"{c.FullName} · {c.Phone}", c.CreatedAt, $"consult:{c.Id}", null));

            // Học phí đã nhận qua mã QR (mô phỏng cổng thanh toán, tự xác nhận): AI trả bao nhiêu cho LỚP nào.
            // Gồm cả học viên tự đăng ký lớp + trả qua QR (mỗi phiếu thuộc đúng một lớp).
            var qrPays = await db.Payments.AsNoTracking()
                .Where(p => p.Status == PaymentService.Confirmed && p.Kind == PaymentService.KindPayment && p.ConfirmedByUserId == null
                    && p.TransferRef != null && p.TransferRef.StartsWith(QrPaymentSimulator.RefPrefix) && p.ConfirmedAt != null)
                .Select(p => new
                {
                    p.Id, At = p.ConfirmedAt!.Value, p.Enrollment.Student.Code, Student = p.Enrollment.Student.FullName, p.Amount,
                    ClassName = p.Enrollment.Class.Name, CourseName = p.Enrollment.Class.Course.Name
                })
                .ToListAsync(ct);
            foreach (var p in qrPays)
                rows.Add(("qr-payments", $"{p.Code} {p.Student} đã thanh toán {p.Amount:N0}đ cho lớp {p.ClassName} ({p.CourseName})",
                    p.At, $"{QrPaySource}{p.Id}", null));
        }

        if (rows.Count == 0) return;

        var keys = rows.Select(r => KeyOf(role, userId, r.Type, r.Source)).ToList();
        var existing = (await db.Notifications.AsNoTracking()
                .Where(n => n.UserId == userId && n.Role == role && keys.Contains(n.DedupeKey))
                .Select(n => n.DedupeKey)
                .ToListAsync(ct))
            .ToHashSet();

        var added = false;
        // Sự kiện cũ (trước khi có loại thông báo này) ghi nhận là đã đọc để không dội hàng loạt chấm đỏ
        var oldBefore = AppTime.Now.AddDays(-14);
        foreach (var r in rows)
        {
            var key = KeyOf(role, userId, r.Type, r.Source);
            if (!existing.Add(key)) continue;
            db.Notifications.Add(new Notification
            {
                UserId = userId,
                Role = role,
                Type = r.Type,
                Detail = Trunc(r.Detail),
                OccurredAt = r.At,
                DedupeKey = key,
                Link = r.Link,
                ReadAt = r.At < oldBefore ? AppTime.Now : null
            });
            added = true;
        }
        if (!added) return;

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { db.ChangeTracker.Clear(); } // 2 request đồng thời: unique index đã chặn, bỏ qua

        await PruneAsync(db, role, userId, ct);
    }

    // Số thông báo CHƯA ĐỌC theo từng loại (chấm đỏ của Giáo viên / Học viên)
    public static async Task<Dictionary<string, int>> UnreadCountsAsync(AppDbContext db, string role, int userId, CancellationToken ct = default) =>
        await db.Notifications.AsNoTracking()
            .Where(n => n.UserId == userId && n.Role == role && n.ReadAt == null)
            .GroupBy(n => n.Type)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);

    public static Task<List<Notification>> HistoryAsync(AppDbContext db, string role, int userId, CancellationToken ct = default) =>
        db.Notifications.AsNoTracking()
            .Where(n => n.UserId == userId && n.Role == role)
            .OrderByDescending(n => n.OccurredAt)
            .Take(HistoryTake)
            .ToListAsync(ct);

    public static async Task<int> MarkReadAsync(AppDbContext db, string role, int userId,
        IEnumerable<int>? ids, IEnumerable<string>? types)
    {
        var idList = ids?.ToList() ?? new List<int>();
        var typeList = types?.ToList() ?? new List<string>();

        var q = db.Notifications.Where(n => n.UserId == userId && n.Role == role && n.ReadAt == null);
        if (idList.Count > 0) q = q.Where(n => idList.Contains(n.Id));
        else if (typeList.Count > 0) q = q.Where(n => typeList.Contains(n.Type));
        else return 0;

        var now = AppTime.Now;
        return await q.ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAt, now));
    }

    private static string KeyOf(string role, int userId, string type, string source) => $"{role}:{userId}:{type}:{source}";

    private static string? Trunc(string? s) => s is null ? null : (s.Length <= 300 ? s : s[..300]);

    private static async Task PruneAsync(AppDbContext db, string role, int userId, CancellationToken ct)
    {
        var extra = await db.Notifications
            .Where(n => n.UserId == userId && n.Role == role)
            .OrderByDescending(n => n.OccurredAt)
            .Skip(KeepPerUser)
            .Select(n => n.Id)
            .ToListAsync(ct);
        if (extra.Count > 0)
            await db.Notifications.Where(n => extra.Contains(n.Id)).ExecuteDeleteAsync(ct);
    }
}
