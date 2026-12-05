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
        var rows = new List<(string Type, string? Detail, DateTime At, string Source)>();

        if (role == "student" && studentId is > 0)
        {
            var regs = await db.CourseRegistrations.AsNoTracking()
                .Where(r => r.StudentId == studentId && r.Status == "Assigned" && r.AssignedAt != null)
                .Select(r => new { r.Id, At = r.AssignedAt!.Value, Course = r.Course.Name, Class = r.Class != null ? r.Class.Name : null })
                .ToListAsync(ct);
            foreach (var r in regs) rows.Add(("courses", r.Class ?? r.Course, r.At, $"reg:{r.Id}"));

            var pays = await db.Payments.AsNoTracking()
                .Where(p => p.Enrollment.StudentId == studentId
                    && (p.Status == PaymentService.Confirmed || p.Status == PaymentService.Rejected)
                    && p.ConfirmedAt != null)
                .Select(p => new { p.Id, At = p.ConfirmedAt!.Value, Course = p.Enrollment.Class.Course.Name, p.Status })
                .ToListAsync(ct);
            foreach (var p in pays) rows.Add(("tuition", $"{p.Course} · {p.Status}", p.At, $"pay:{p.Id}"));

            var fbs = await db.StudentFeedbacks.AsNoTracking()
                .Where(f => f.StudentId == studentId)
                .Select(f => new { f.Id, f.CreatedAt, Teacher = f.Teacher.FullName })
                .ToListAsync(ct);
            foreach (var f in fbs) rows.Add(("feedback", f.Teacher, f.CreatedAt, $"fb:{f.Id}"));
        }
        else if (role == "teacher" && teacherId is > 0)
        {
            var subs = await db.AssignmentFiles.AsNoTracking()
                .Where(s => s.FileType == "Student" && s.TeacherId == teacherId)
                .Select(s => new { s.Id, s.CreatedAt, s.Title })
                .ToListAsync(ct);
            foreach (var s in subs) rows.Add(("assignments", s.Title, s.CreatedAt, $"sub:{s.Id}"));
        }
        else if (role == "admin")
        {
            var pays = await db.Payments.AsNoTracking()
                .Where(p => p.Status == PaymentService.Pending && p.Kind == PaymentService.KindPayment)
                .Select(p => new { p.Id, p.CreatedAt, Student = p.Enrollment.Student.FullName, p.Amount })
                .ToListAsync(ct);
            foreach (var p in pays) rows.Add(("payments", $"{p.Student} · {p.Amount:N0}", p.CreatedAt, $"pay:{p.Id}"));

            var reviews = await db.TeacherReviews.AsNoTracking()
                .Where(r => !r.IsPublished)
                .Select(r => new { r.Id, r.CreatedAt, Teacher = r.Teacher.FullName, Course = r.Class.Course.Name })
                .ToListAsync(ct);
            foreach (var r in reviews) rows.Add(("reviews", $"{r.Teacher} · {r.Course}", r.CreatedAt, $"review:{r.Id}"));

            var consults = await db.ConsultationRequests.AsNoTracking()
                .Select(c => new { c.Id, c.CreatedAt, c.FullName, c.Phone })
                .ToListAsync(ct);
            foreach (var c in consults) rows.Add(("consultations", $"{c.FullName} · {c.Phone}", c.CreatedAt, $"consult:{c.Id}"));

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
                    p.At, $"{QrPaySource}{p.Id}"));
        }

        if (rows.Count == 0) return;

        var keys = rows.Select(r => KeyOf(role, userId, r.Type, r.Source)).ToList();
        var existing = (await db.Notifications.AsNoTracking()
                .Where(n => n.UserId == userId && n.Role == role && keys.Contains(n.DedupeKey))
                .Select(n => n.DedupeKey)
                .ToListAsync(ct))
            .ToHashSet();

        var added = false;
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
                DedupeKey = key
            });
            added = true;
        }
        if (!added) return;

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { db.ChangeTracker.Clear(); } // 2 request đồng thời: unique index đã chặn, bỏ qua

        await PruneAsync(db, role, userId, ct);
    }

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
