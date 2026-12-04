using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace EnglishCenter.Api.Services;

// MÔ PHỎNG cổng thanh toán QR (đồ án, KHÔNG nối ngân hàng thật):
// 1. Học viên chọn các khoản còn nợ -> tạo một phiên QR, sống 30 giây (Lifetime).
// 2. "Ngân hàng" (trang /thanh-toan-qr/:token, giả lập app ngân hàng sau khi quét mã) gọi POST pay.
// 3. Trả thành công -> PaymentService.PayByQrAsync ghi phiếu thu Confirmed ngay (tiền đã về tài khoản trung tâm),
//    học viên nhận thông báo Học phí, Admin nhận thông báo "Đã nhận tiền qua QR".
// 4. Quá 30 giây chưa trả -> phiên Expired, học viên phải tạo mã mới.
// Phiên chỉ giữ trong bộ nhớ (khởi động lại API là mất) - đủ cho phiên sống 30 giây, không cần bảng DB.
public class QrPaymentSimulator
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(30);
    public const string Waiting = "Waiting", Paid = "Paid", Expired = "Expired", Cancelled = "Cancelled";
    /// <summary>Tiền tố mã giao dịch của khoản trả qua QR (cột TransferRef) - dùng để nhận biết khi đếm thông báo</summary>
    public const string RefPrefix = "QR-";

    private readonly ConcurrentDictionary<string, QrSession> _sessions = new();

    public QrSession Create(int studentId, int studentUserId, IReadOnlyList<QrSessionItem> items)
    {
        Cleanup();
        // Mỗi học viên chỉ một mã đang chờ: tạo mã mới thì mã cũ hết hiệu lực
        foreach (var old in _sessions.Values.Where(s => s.StudentId == studentId))
            lock (old) { if (old.Status == Waiting && !old.Paying) old.Status = Cancelled; }

        var now = DateTime.UtcNow;
        var session = new QrSession
        {
            Token = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant(),
            StudentId = studentId,
            StudentUserId = studentUserId,
            Items = items,
            Total = items.Sum(i => i.Amount),
            Reference = $"{RefPrefix}HD{RandomNumberGenerator.GetInt32(100000, 1000000)}",
            CreatedAt = now,
            ExpiresAt = now + Lifetime,
            Status = Waiting
        };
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
        lock (session) { if (session.Status == Waiting && !session.Paying) session.Status = Cancelled; }
    }

    // Giữ chỗ để trả: chỉ một lần trả cho mỗi phiên, và chỉ khi phiên còn hạn
    public string? BeginPay(QrSession session)
    {
        lock (session)
        {
            if (session.Status == Waiting && DateTime.UtcNow > session.ExpiresAt) session.Status = Expired;
            if (session.Paying) return "Giao dịch đang được xử lý";
            if (session.Status == Paid) return "Mã QR này đã được thanh toán";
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
    public string Token { get; init; } = "";
    public int StudentId { get; init; }
    public int StudentUserId { get; init; }
    public IReadOnlyList<QrSessionItem> Items { get; init; } = [];
    public decimal Total { get; init; }
    public string Reference { get; init; } = "";
    public DateTime CreatedAt { get; init; }
    public DateTime ExpiresAt { get; init; }
    public string Status { get; set; } = QrPaymentSimulator.Waiting;
    public bool Paying { get; set; }
    public DateTime? PaidAt { get; set; }
    public IReadOnlyList<string> ReceiptNos { get; set; } = [];

    /// <summary>Số giây còn lại (tính theo giờ máy chủ, FE tự đếm lùi từ số này nên không lệch giờ máy học viên)</summary>
    public int SecondsLeft => Status == QrPaymentSimulator.Waiting
        ? Math.Max(0, (int)Math.Ceiling((ExpiresAt - DateTime.UtcNow).TotalSeconds)) : 0;
}
