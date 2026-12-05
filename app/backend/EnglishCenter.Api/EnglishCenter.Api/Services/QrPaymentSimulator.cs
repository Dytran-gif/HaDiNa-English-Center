using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace EnglishCenter.Api.Services;

// MÔ PHỎNG cổng thanh toán QR (đồ án, KHÔNG nối ngân hàng thật):
// 1. Học viên chọn các khoản còn nợ -> tạo một phiên QR, sống 30 giây (Lifetime).
// 2. "Ngân hàng" (trang /thanh-toan-qr/:token, giả lập app ngân hàng sau khi quét mã) gọi POST pay.
// 3. Trả thành công -> PaymentService.PayByQrAsync ghi phiếu thu Confirmed ngay (tiền đã về tài khoản trung tâm),
//    học viên nhận thông báo Học phí, Admin nhận thông báo "Đã nhận tiền qua QR".
// 4. Quá 30 giây chưa trả -> phiên Expired, học viên phải tạo mã mới.
// Hai loại phiên (Kind):
// - Tuition:    trả các khoản học phí còn nợ (trang Học phí) -> PaymentService.PayByQrAsync.
// - Enrollment: học viên tự chọn MỘT lớp rồi trả đủ học phí (trang Khóa học) -> PaymentService.EnrollAndPayByQrAsync
//               ghi danh + phiếu thu cùng một transaction; luật chặn lúc trả (lớp vừa đầy...) -> phiên Failed kèm lý do.
// Mỗi học viên chỉ MỘT mã đang chờ (cả hai loại): tạo mã mới thì mã cũ thành Cancelled (CancelReason = Replaced).
// Phiên chỉ giữ trong bộ nhớ (khởi động lại API là mất) - đủ cho phiên sống 30 giây, không cần bảng DB.
public class QrPaymentSimulator
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);
    public const string Waiting = "Waiting", Paid = "Paid", Expired = "Expired", Cancelled = "Cancelled", Failed = "Failed";
    public const string KindTuition = "Tuition", KindEnrollment = "Enrollment";
    /// <summary>Lý do Cancelled: học viên tự đóng hộp QR, hoặc mã bị thay bằng mã mới của cùng học viên</summary>
    public const string ReasonClosed = "Closed", ReasonReplaced = "Replaced";
    /// <summary>Tiền tố mã giao dịch của khoản trả qua QR (cột TransferRef) - dùng để nhận biết khi đếm thông báo</summary>
    public const string RefPrefix = "QR-";

    private readonly ConcurrentDictionary<string, QrSession> _sessions = new();

    // Mã trả nợ học phí (trang Học phí)
    public QrSession Create(int studentId, int studentUserId, IReadOnlyList<QrSessionItem> items) =>
        Add(new QrSession
        {
            Kind = KindTuition, StudentId = studentId, StudentUserId = studentUserId,
            Items = items, Total = items.Sum(i => i.Amount)
        });

    // Mã "đăng ký lớp": số tiền do máy chủ tính (EnrollmentService.QuoteForSelfCheckoutAsync), không nhận từ client
    public QrSession CreateEnrollment(int studentId, int studentUserId, int classId, string className, string courseName,
        ClassQuote quote) =>
        Add(new QrSession
        {
            Kind = KindEnrollment, StudentId = studentId, StudentUserId = studentUserId,
            ClassId = classId, ClassName = className, CourseName = courseName, Total = quote.Quote.FinalTuitionFee,
            Prorated = quote.Prorated, RemainingSessions = quote.RemainingSessions, TotalSessions = quote.TotalSessions
        });

    private QrSession Add(QrSession session)
    {
        Cleanup();
        // Mỗi học viên chỉ một mã đang chờ (trả nợ hay đăng ký lớp): tạo mã mới thì mã cũ hết hiệu lực
        foreach (var old in _sessions.Values.Where(s => s.StudentId == session.StudentId))
            lock (old) { if (old.Status == Waiting && !old.Paying) { old.Status = Cancelled; old.CancelReason = ReasonReplaced; } }

        var now = DateTime.UtcNow;
        session.Token = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        session.Reference = $"{RefPrefix}HD{RandomNumberGenerator.GetInt32(100000, 1000000)}";
        session.CreatedAt = now;
        session.ExpiresAt = now + Lifetime;
        session.Status = Waiting;
        _sessions[session.Token] = session;
        return session;
    }

    public QrSession? Get(string token)
    {
        if (!_sessions.TryGetValue(token, out var session)) return null;
        lock (session)
        {
            if (session.Status == Waiting && !session.Paying && DateTime.UtcNow > session.ExpiresAt) session.Status = Expired;
        }
        return session;
    }

    public void Cancel(QrSession session)
    {
        lock (session) { if (session.Status == Waiting && !session.Paying) { session.Status = Cancelled; session.CancelReason = ReasonClosed; } }
    }

    // Giữ chỗ để trả: chỉ một lần trả cho mỗi phiên, và chỉ khi phiên còn hạn
    public string? BeginPay(QrSession session)
    {
        lock (session)
        {
            if (session.Status == Waiting && DateTime.UtcNow > session.ExpiresAt) session.Status = Expired;
            if (session.Paying) return "Giao dịch đang được xử lý";
            if (session.Status == Paid) return "Mã QR này đã được thanh toán";
            if (session.Status == Failed) return session.Error ?? "Giao dịch đã bị từ chối, vui lòng tạo mã mới";
            if (session.Status != Waiting) return "Mã QR đã hết hạn, vui lòng tạo mã mới";
            session.Paying = true;
            return null;
        }
    }

    public void EndPay(QrSession session, IReadOnlyList<string>? receiptNos)
    {
        lock (session)
        {
            session.Paying = false;
            if (receiptNos == null) return;
            session.Status = Paid;
            session.PaidAt = DateTime.UtcNow;
            session.ReceiptNos = receiptNos;
        }
    }

    // Mã đăng ký lớp bị luật chặn lúc trả (lớp vừa đầy, trùng lịch...): kết thúc mã, học viên thấy lý do
    public void Fail(QrSession session, string message)
    {
        lock (session)
        {
            session.Paying = false;
            if (session.Status != Paid) { session.Status = Failed; session.Error = message; }
        }
    }

    private void Cleanup()
    {
        var cutoff = DateTime.UtcNow.AddMinutes(-15);
        foreach (var pair in _sessions)
            if (pair.Value.CreatedAt < cutoff) _sessions.TryRemove(pair.Key, out _);
    }
}

public record QrSessionItem(int EnrollmentId, decimal Amount);

public class QrSession
{
    public string Token { get; set; } = "";
    public string Kind { get; init; } = QrPaymentSimulator.KindTuition;
    public int StudentId { get; init; }
    public int StudentUserId { get; init; }
    public IReadOnlyList<QrSessionItem> Items { get; init; } = [];   // Kind = Tuition
    public int? ClassId { get; init; }                                // Kind = Enrollment
    public string ClassName { get; init; } = "";
    public string CourseName { get; init; } = "";
    public bool Prorated { get; init; }                               // học phí tính theo buổi còn lại (lớp đang học)
    public int RemainingSessions { get; init; }
    public int TotalSessions { get; init; }
    public decimal Total { get; init; }
    public string Reference { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public string Status { get; set; } = QrPaymentSimulator.Waiting;
    public string? CancelReason { get; set; }   // Closed | Replaced
    public string? Error { get; set; }          // lý do Failed
    public bool Paying { get; set; }
    public DateTime? PaidAt { get; set; }
    public IReadOnlyList<string> ReceiptNos { get; set; } = [];

    /// <summary>Số giây còn lại (tính theo giờ máy chủ, FE tự đếm lùi từ số này nên không lệch giờ máy học viên)</summary>
    public int SecondsLeft => Status == QrPaymentSimulator.Waiting
        ? Math.Max(0, (int)Math.Ceiling((ExpiresAt - DateTime.UtcNow).TotalSeconds)) : 0;
}
