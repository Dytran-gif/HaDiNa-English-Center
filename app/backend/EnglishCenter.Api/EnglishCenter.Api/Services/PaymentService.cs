using System.Data;
using EnglishCenter.Api.Data;
using EnglishCenter.Api.Entities;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Services;

public class PaymentResult
{
    public bool Success { get; init; }
    public int StatusCode { get; init; }
    public string Message { get; init; } = "";
    public int? PaymentId { get; init; }
    public int? EnrollmentId { get; init; }
    public IReadOnlyList<string> ReceiptNos { get; init; } = [];

    public static PaymentResult Ok(string message, int? id = null) => new() { Success = true, StatusCode = 200, Message = message, PaymentId = id };
    public static PaymentResult Fail(int code, string message) => new() { Success = false, StatusCode = code, Message = message };
}

// Số tiền của một ghi danh
public record TuitionBalance(decimal Final, decimal Paid, decimal Refunded, decimal Pending)
{
    public decimal Net => Paid - Refunded;                     // đã thu thực
    public decimal Remaining => Math.Max(0, Final - Net);      // còn nợ
    public string Status => Net <= 0 && Refunded > 0 ? "Refunded"
        : Net <= 0 ? "Unpaid"
        : Net < Final ? "Partial"
        : "Paid";
}

// Mọi thay đổi tiền học đi qua đây.
// - Admin lập phiếu thu (Confirmed ngay) hoặc phiếu hoàn (Refund, Confirmed ngay).
// - Học viên chỉ gửi yêu cầu (Pending, chuyển khoản); Admin xác nhận / từ chối.
// - Phiếu đã xác nhận không xóa, chỉ hủy (Cancelled) kèm lý do.
// Doanh thu = tổng Confirmed (Payment) - tổng Confirmed (Refund), theo ngày ConfirmedAt.
public class PaymentService
{
    public const string Pending = "Pending", Confirmed = "Confirmed", Rejected = "Rejected", Cancelled = "Cancelled";
    public const string KindPayment = "Payment", KindRefund = "Refund";

    private readonly AppDbContext _db;
    private readonly EnrollmentService _enrollments;

    public PaymentService(AppDbContext db, EnrollmentService enrollments)
    {
        _db = db;
        _enrollments = enrollments;
    }

    public static TuitionBalance Balance(decimal final, IEnumerable<Payment> payments)
    {
        var list = payments.ToList();
        return new TuitionBalance(final,
            list.Where(p => p.Status == Confirmed && p.Kind == KindPayment).Sum(p => p.Amount),
            list.Where(p => p.Status == Confirmed && p.Kind == KindRefund).Sum(p => p.Amount),
            list.Where(p => p.Status == Pending && p.Kind == KindPayment).Sum(p => p.Amount));
    }

    private async Task<(Enrollment? enrollment, TuitionBalance balance)> LoadAsync(int enrollmentId)
    {
        var e = await _db.Enrollments.Include(x => x.Payments).Include(x => x.Student).FirstOrDefaultAsync(x => x.Id == enrollmentId);
        return (e, e == null ? new TuitionBalance(0, 0, 0, 0) : Balance(e.FinalTuitionFee, e.Payments));
    }

    private static string? Clean(string? s, int max) =>
        string.IsNullOrWhiteSpace(s) ? null : s.Trim().Length > max ? s.Trim()[..max] : s.Trim();

    // Lưu kèm cấp số biên lai; thử lại nếu trùng số do 2 người lập cùng lúc
    private async Task SaveWithReceiptAsync(Payment p)
    {
        for (var attempt = 1; ; attempt++)
        {
            if (p.Status == Confirmed && p.ReceiptNo == null)
                p.ReceiptNo = await Codes.NextReceiptNoAsync(_db, DateOnly.FromDateTime(p.ConfirmedAt ?? AppTime.Now));
            try
            {
                await _db.SaveChangesAsync();
                return;
            }
            catch (DbUpdateException) when (attempt < 3 && p.Status == Confirmed)
            {
                p.ReceiptNo = null;
            }
        }
    }

    // Admin lập phiếu thu: tiền mặt / chuyển khoản đã nhận, ghi nhận ngay
    public async Task<PaymentResult> CreateConfirmedAsync(int adminUserId, int enrollmentId, decimal amount, string method,
        DateOnly? paidDate, string? transferRef, string? note)
    {
        var studentId = await _db.Enrollments.Where(e => e.Id == enrollmentId).Select(e => (int?)e.StudentId).FirstOrDefaultAsync();
        if (studentId == null) return PaymentResult.Fail(404, "Không tìm thấy ghi danh");
        await using var tx = await _db.Database.BeginTransactionAsync();
        await StudentLifecycle.LockAsync(_db, studentId.Value);
        var (e, bal) = await LoadAsync(enrollmentId);
        if (e == null) return PaymentResult.Fail(404, "Không tìm thấy ghi danh");
        if (e.Status == "Dropped" || e.Student.DeletedAt != null) return PaymentResult.Fail(409, "Học viên đã nghỉ lớp này, không thu thêm");
        if (amount <= 0) return PaymentResult.Fail(400, "Số tiền phải lớn hơn 0");
        if (bal.Remaining <= 0) return PaymentResult.Fail(409, "Ghi danh này đã đóng đủ học phí");
        if (amount > bal.Remaining)
            return PaymentResult.Fail(400, $"Số tiền vượt số còn nợ ({bal.Remaining:N0}đ)");
        var date = paidDate ?? AppTime.Today;
        if (date > AppTime.Today) return PaymentResult.Fail(400, "Ngày thu không được ở tương lai");

        var now = AppTime.Now;
        var p = new Payment
        {
            EnrollmentId = e.Id, CreatedByUserId = adminUserId, Kind = KindPayment, Status = Confirmed,
            Amount = amount, Method = method, PaidDate = date, TransferRef = Clean(transferRef, 100), Note = Clean(note, 500),
            ConfirmedByUserId = adminUserId, ConfirmedAt = now, CreatedAt = now
        };
        _db.Payments.Add(p);
        await SaveWithReceiptAsync(p);
        await tx.CommitAsync();
        return PaymentResult.Ok($"Đã lập phiếu thu {p.ReceiptNo}", p.Id);
    }

    // Học viên báo đã chuyển khoản: tạo yêu cầu chờ xác nhận, chưa tính doanh thu
    public async Task<PaymentResult> RequestTransferAsync(int studentUserId, int studentId, int enrollmentId,
        decimal amount, string? transferRef, string? note)
    {
        await using var tx = await _db.Database.BeginTransactionAsync();
        await StudentLifecycle.LockAsync(_db, studentId);
        var result = await AddTransferRequestAsync(studentUserId, studentId, enrollmentId, amount, transferRef, note);
        if (!result.Success) return result;
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return PaymentResult.Ok("Đã gửi yêu cầu, trung tâm sẽ xác nhận sau khi kiểm tra tài khoản", result.PaymentId);
    }

    // Một lần chuyển khoản trả cho nhiều khoản học phí: tạo mỗi khoản một yêu cầu Pending (cùng mã giao dịch),
    // tất cả trong MỘT transaction — một khoản lỗi thì không khoản nào được ghi.
    public async Task<PaymentResult> RequestTransfersAsync(int studentUserId, int studentId,
        IReadOnlyList<(int EnrollmentId, decimal Amount)> items, string? transferRef, string? note)
    {
        if (CheckItems(items) is { } bad) return bad;

        await using var tx = await _db.Database.BeginTransactionAsync();
        await StudentLifecycle.LockAsync(_db, studentId);
        var total = 0m;
        foreach (var (enrollmentId, amount) in items)
        {
            var result = await AddTransferRequestAsync(studentUserId, studentId, enrollmentId, amount, transferRef, note);
            if (!result.Success) return result;   // transaction chưa commit -> tự rollback khi dispose
            total += amount;
        }
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return PaymentResult.Ok($"Đã gửi yêu cầu cho {items.Count} khoản ({total:N0}đ), trung tâm sẽ xác nhận sau khi kiểm tra tài khoản");
    }

    // Học viên được trả khoản này không (của mình, chưa nghỉ, số tiền <= còn nợ trừ phần đang chờ xác nhận)
    private async Task<PaymentResult?> CheckPayableAsync(int studentId, int enrollmentId, decimal amount)
    {
        var (e, bal) = await LoadAsync(enrollmentId);
        if (e == null || e.StudentId != studentId) return PaymentResult.Fail(404, "Không tìm thấy khoản học phí");
        if (e.Status == "Dropped" || e.Student.DeletedAt != null) return PaymentResult.Fail(409, "Bạn đã nghỉ lớp này");
        if (amount <= 0) return PaymentResult.Fail(400, "Số tiền phải lớn hơn 0");
        var canRequest = bal.Remaining - bal.Pending;
        if (canRequest <= 0)
            return PaymentResult.Fail(409, bal.Pending > 0
                ? "Bạn đã gửi yêu cầu cho toàn bộ số còn lại, vui lòng chờ trung tâm xác nhận"
                : "Khoản này đã đóng đủ");
        if (amount > canRequest)
        {
            var className = await _db.Classes.Where(c => c.Id == e.ClassId).Select(c => c.Name).FirstOrDefaultAsync();
            return PaymentResult.Fail(400, $"Số tiền vượt số còn phải đóng của lớp {className} ({canRequest:N0}đ)");
        }
        return null;
    }

    private static PaymentResult? CheckItems(IReadOnlyList<(int EnrollmentId, decimal Amount)> items)
    {
        if (items.Count == 0) return PaymentResult.Fail(400, "Hãy chọn ít nhất một khoản học phí");
        if (items.Select(i => i.EnrollmentId).Distinct().Count() != items.Count)
            return PaymentResult.Fail(400, "Mỗi khoản học phí chỉ được chọn một lần");
        return null;
    }

    // Tạo mã QR: chỉ kiểm tra (không ghi gì) để mã không chứa khoản không trả được
    public async Task<PaymentResult> ValidatePayableAsync(int studentId, IReadOnlyList<(int EnrollmentId, decimal Amount)> items)
    {
        if (CheckItems(items) is { } bad) return bad;
        foreach (var (enrollmentId, amount) in items)
            if (await CheckPayableAsync(studentId, enrollmentId, amount) is { } error) return error;
        return PaymentResult.Ok("");
    }

    // MÔ PHỎNG ngân hàng báo đã nhận tiền qua mã QR: ghi phiếu thu Confirmed ngay (không cần Admin đối soát),
    // mỗi khoản một phiếu, cùng mã giao dịch. Tất cả trong MỘT transaction: một khoản lỗi thì không ghi khoản nào.
    // ConfirmedByUserId = null nghĩa là hệ thống (cổng thanh toán) tự xác nhận.
    public async Task<PaymentResult> PayByQrAsync(int studentUserId, int studentId,
        IReadOnlyList<(int EnrollmentId, decimal Amount)> items, string reference)
    {
        if (CheckItems(items) is { } bad) return bad;
        await using var tx = await _db.Database.BeginTransactionAsync();
        await StudentLifecycle.LockAsync(_db, studentId);
        var now = AppTime.Now;
        var receipts = new List<string>();
        foreach (var (enrollmentId, amount) in items)
        {
            if (await CheckPayableAsync(studentId, enrollmentId, amount) is { } error) return error;   // chưa commit -> rollback
            var p = new Payment
            {
                EnrollmentId = enrollmentId, CreatedByUserId = studentUserId, Kind = KindPayment, Status = Confirmed,
                Amount = amount, Method = "Transfer", PaidDate = AppTime.Today, TransferRef = Clean(reference, 100),
                Note = "Thanh toán qua mã QR (mô phỏng)", ConfirmedByUserId = null, ConfirmedAt = now, CreatedAt = now
            };
            _db.Payments.Add(p);
            await SaveWithReceiptAsync(p);
            receipts.Add(p.ReceiptNo ?? "");
        }
        await tx.CommitAsync();
        var total = items.Sum(i => i.Amount);
        return new PaymentResult { Success = true, StatusCode = 200, ReceiptNos = receipts,
            Message = $"Thanh toán thành công {total:N0}đ cho {items.Count} khoản, biên lai {string.Join(", ", receipts)}" };
    }

    // MÔ PHỎNG ngân hàng báo đã nhận tiền cho mã QR "đăng ký lớp" (học viên tự chọn lớp ở cổng Student):
    // ghi danh + phiếu thu Confirmed đủ học phí trong MỘT transaction Serializable (khóa học viên rồi lớp),
    // mọi luật ghi danh (sĩ số, trùng lịch, giới hạn đăng ký, đã ở lớp) được kiểm lại tại đây.
    // Bất kỳ bước nào lỗi -> không commit -> không có ghi danh, không có phiếu thu.
    public async Task<PaymentResult> EnrollAndPayByQrAsync(int studentUserId, int studentId, int classId, decimal amount, string reference)
    {
        try
        {
            await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            await StudentLifecycle.LockAsync(_db, studentId);
            if (!await _db.Users.AnyAsync(u => u.Id == studentId && u.Role == "student" && u.DeletedAt == null
                    && u.Status != "Dropped" && !u.IsLocked))
                return PaymentResult.Fail(409, "Tài khoản học viên đã bị khóa, đã nghỉ hoặc đã bị xóa, không thể đăng ký");
            var cls = await _db.Classes.AsNoTracking()
                .Where(c => c.Id == classId && c.DeletedAt == null && c.Course.DeletedAt == null && c.Course.IsPublished)
                .Select(c => new { c.StartDate, c.EndDate, c.Name })
                .FirstOrDefaultAsync();
            if (cls == null) return PaymentResult.Fail(409, "Lớp hoặc khóa học đã ngừng mở đăng ký");

            var (enrolled, enrollment) = await _enrollments.EnrollInCurrentTransactionAsync(studentId, classId,
                EnrollmentService.SelfCheckoutOptions(cls.StartDate, cls.EndDate));
            if (!enrolled.Success || enrollment == null) return PaymentResult.Fail(enrolled.StatusCode, enrolled.Message);
            if (enrollment.FinalTuitionFee != amount)
                return PaymentResult.Fail(409, $"Học phí lớp {cls.Name} vừa thay đổi ({enrollment.FinalTuitionFee:N0}đ), vui lòng tạo mã QR mới");

            var now = AppTime.Now;
            var p = new Payment
            {
                EnrollmentId = enrollment.Id, CreatedByUserId = studentUserId, Kind = KindPayment, Status = Confirmed,
                Amount = amount, Method = "Transfer", PaidDate = AppTime.Today, TransferRef = Clean(reference, 100),
                Note = "Đăng ký lớp + thanh toán qua mã QR (mô phỏng)", ConfirmedByUserId = null, ConfirmedAt = now, CreatedAt = now
            };
            _db.Payments.Add(p);
            await SaveWithReceiptAsync(p);
            await tx.CommitAsync();
            return new PaymentResult
            {
                Success = true, StatusCode = 200, PaymentId = p.Id, EnrollmentId = enrollment.Id, ReceiptNos = [p.ReceiptNo ?? ""],
                Message = $"Đã đăng ký lớp {cls.Name} và thanh toán {amount:N0}đ, biên lai {p.ReceiptNo}"
            };
        }
        catch (Exception ex) when (ex is DbUpdateException || ex is SqlException { Number: 1205 }
                                   || ex.InnerException is SqlException { Number: 1205 })
        {
            // trùng ghi danh / deadlock khi nhiều giao dịch cùng lúc: transaction đã rollback, chưa ghi gì
            _db.ChangeTracker.Clear();
            return PaymentResult.Fail(409, "Có giao dịch khác cùng lúc, vui lòng tạo mã QR mới và thử lại");
        }
    }

    // Kiểm tra + thêm (chưa lưu) một yêu cầu chuyển khoản. Gọi trong transaction đã khóa học viên.
    private async Task<PaymentResult> AddTransferRequestAsync(int studentUserId, int studentId, int enrollmentId,
        decimal amount, string? transferRef, string? note)
    {
        if (await CheckPayableAsync(studentId, enrollmentId, amount) is { } error) return error;

        var p = new Payment
        {
            EnrollmentId = enrollmentId, CreatedByUserId = studentUserId, Kind = KindPayment, Status = Pending,
            Amount = amount, Method = "Transfer", PaidDate = AppTime.Today,
            TransferRef = Clean(transferRef, 100), Note = Clean(note, 500), CreatedAt = AppTime.Now
        };
        _db.Payments.Add(p);
        await _db.SaveChangesAsync();   // lấy Id; nằm trong transaction của hàm gọi nên vẫn rollback được
        return PaymentResult.Ok("", p.Id);
    }

    // Admin xác nhận yêu cầu chuyển khoản -> thành phiếu thu
    public async Task<PaymentResult> ConfirmAsync(int adminUserId, int paymentId, DateOnly? paidDate)
    {
        var studentId = await _db.Payments.Where(p => p.Id == paymentId).Select(p => (int?)p.Enrollment.StudentId).FirstOrDefaultAsync();
        if (studentId == null) return PaymentResult.Fail(404, "Không tìm thấy yêu cầu");
        await using var tx = await _db.Database.BeginTransactionAsync();
        await StudentLifecycle.LockAsync(_db, studentId.Value);
        var p = await _db.Payments.FirstOrDefaultAsync(x => x.Id == paymentId);
        if (p == null) return PaymentResult.Fail(404, "Không tìm thấy yêu cầu");
        if (p.Status != Pending) return PaymentResult.Fail(409, "Yêu cầu này đã được xử lý");
        var (enrollment, bal) = await LoadAsync(p.EnrollmentId);
        if (enrollment == null || enrollment.Student.DeletedAt != null || enrollment.Status == "Dropped")
            return PaymentResult.Fail(409, "Học viên đã nghỉ hoặc đã được xóa, không xác nhận khoản thu mới");
        if (p.Amount > bal.Remaining)
            return PaymentResult.Fail(409, $"Số tiền yêu cầu vượt số còn nợ ({bal.Remaining:N0}đ). Hãy từ chối và lập phiếu đúng số");
        var date = paidDate ?? p.PaidDate;
        if (date > AppTime.Today) return PaymentResult.Fail(400, "Ngày nhận tiền không được ở tương lai");

        p.Status = Confirmed;
        p.PaidDate = date;
        p.ConfirmedByUserId = adminUserId;
        p.ConfirmedAt = AppTime.Now;
        await SaveWithReceiptAsync(p);
        await tx.CommitAsync();
        return PaymentResult.Ok($"Đã xác nhận, số biên lai {p.ReceiptNo}", p.Id);
    }

    public async Task<PaymentResult> RejectAsync(int adminUserId, int paymentId, string reason)
    {
        if (string.IsNullOrWhiteSpace(reason)) return PaymentResult.Fail(400, "Cần nhập lý do từ chối");
        var p = await _db.Payments.FirstOrDefaultAsync(x => x.Id == paymentId);
        if (p == null) return PaymentResult.Fail(404, "Không tìm thấy yêu cầu");
        if (p.Status != Pending) return PaymentResult.Fail(409, "Yêu cầu này đã được xử lý");
        p.Status = Rejected;
        p.CancelReason = Clean(reason, 300);
        p.ConfirmedByUserId = adminUserId;
        p.ConfirmedAt = AppTime.Now;
        await _db.SaveChangesAsync();
        return PaymentResult.Ok("Đã từ chối yêu cầu", p.Id);
    }

    // Hủy phiếu đã xác nhận (lập nhầm). Không xóa: giữ số biên lai, doanh thu tự trừ ra.
    public async Task<PaymentResult> CancelAsync(int adminUserId, int paymentId, string reason)
    {
        if (string.IsNullOrWhiteSpace(reason)) return PaymentResult.Fail(400, "Cần nhập lý do hủy phiếu");
        var p = await _db.Payments.FirstOrDefaultAsync(x => x.Id == paymentId);
        if (p == null) return PaymentResult.Fail(404, "Không tìm thấy phiếu");
        if (p.Status != Confirmed) return PaymentResult.Fail(409, "Chỉ hủy được phiếu đã xác nhận");
        if (p.Kind == KindPayment)
        {
            // Không để số đã hoàn lớn hơn số đã thu sau khi hủy
            var (_, bal) = await LoadAsync(p.EnrollmentId);
            if (bal.Paid - p.Amount < bal.Refunded)
                return PaymentResult.Fail(409, "Ghi danh này đã có phiếu hoàn, hãy hủy phiếu hoàn trước");
        }
        p.Status = Cancelled;
        p.CancelReason = Clean(reason, 300);
        p.Note = Clean($"{p.Note} [Hủy bởi user #{adminUserId} lúc {AppTime.Now:dd/MM/yyyy HH:mm}]", 500);
        await _db.SaveChangesAsync();
        return PaymentResult.Ok($"Đã hủy phiếu {p.ReceiptNo}", p.Id);
    }

    // Phiếu hoàn tiền (học viên nghỉ...). Không vượt số đã thu thực.
    public async Task<PaymentResult> RefundAsync(int adminUserId, int enrollmentId, decimal amount, string method, string reason)
    {
        if (string.IsNullOrWhiteSpace(reason)) return PaymentResult.Fail(400, "Cần nhập lý do hoàn tiền");
        var (e, bal) = await LoadAsync(enrollmentId);
        if (e == null) return PaymentResult.Fail(404, "Không tìm thấy ghi danh");
        if (amount <= 0) return PaymentResult.Fail(400, "Số tiền phải lớn hơn 0");
        if (amount > bal.Net) return PaymentResult.Fail(400, $"Số hoàn vượt số đã thu ({bal.Net:N0}đ)");

        var now = AppTime.Now;
        var p = new Payment
        {
            EnrollmentId = e.Id, CreatedByUserId = adminUserId, Kind = KindRefund, Status = Confirmed,
            Amount = amount, Method = method, PaidDate = AppTime.Today, Note = Clean(reason, 500),
            ConfirmedByUserId = adminUserId, ConfirmedAt = now, CreatedAt = now
        };
        _db.Payments.Add(p);
        await SaveWithReceiptAsync(p);
        return PaymentResult.Ok($"Đã lập phiếu hoàn {p.ReceiptNo}", p.Id);
    }
}
