using EnglishCenter.Api.Data;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Public;

// MÔ PHỎNG phía NGÂN HÀNG của thanh toán QR (đồ án, không nối ngân hàng thật).
// Mã QR trên trang Học phí trỏ tới trang /thanh-toan-qr/{token}; trang đó đóng vai app ngân hàng sau khi quét:
// GET xem thông tin giao dịch, POST pay = "xác nhận chuyển khoản" -> phiếu thu Confirmed ngay.
// Token là chuỗi ngẫu nhiên 128 bit nên không cần đăng nhập (giống người khác quét mã hộ cũng trả được).
// Chỉ bật ở Development hoặc khi đặt Payment:QrSimulation = true; ngoài ra trả 404 để không ai "trả tiền giả" trên máy thật.
[ApiController, AllowAnonymous, Route("api/public/qr-payments")]
public class QrPaymentsController(AppDbContext db, PaymentService payments, QrPaymentSimulator qr,
    IConfiguration config, IWebHostEnvironment env) : ControllerBase
{
    private bool Enabled => env.IsDevelopment() || config.GetValue<bool>("Payment:QrSimulation");

    // GET api/public/qr-payments/{token}
    [HttpGet("{token}")]
    public async Task<IActionResult> Get(string token)
    {
        var session = Enabled ? qr.Get(token) : null;
        if (session == null) return NotFound(new { message = "Mã QR không hợp lệ" });

        var ids = session.Items.Select(i => i.EnrollmentId).ToList();
        var names = await db.Enrollments.AsNoTracking().Where(e => ids.Contains(e.Id))
            .Select(e => new { e.Id, ClassName = e.Class.Name, CourseName = e.Class.Course.Name })
            .ToListAsync();
        var bank = config.GetSection("Payment:Bank");
        return Ok(new
        {
            amount = session.Total,
            reference = session.Reference,
            status = session.Status,
            secondsLeft = session.SecondsLeft,
            bankName = bank["BankName"] ?? "",
            accountNumber = bank["AccountNumber"] ?? "",
            accountName = bank["AccountName"] ?? "",
            items = session.Items.Select(i =>
            {
                var n = names.FirstOrDefault(x => x.Id == i.EnrollmentId);
                return new { className = n?.ClassName ?? "", courseName = n?.CourseName ?? "", amount = i.Amount };
            }),
            receiptNos = session.ReceiptNos
        });
    }

    // POST api/public/qr-payments/{token}/pay - "ngân hàng" báo đã chuyển tiền
    [HttpPost("{token}/pay")]
    public async Task<IActionResult> Pay(string token)
    {
        var session = Enabled ? qr.Get(token) : null;
        if (session == null) return NotFound(new { message = "Mã QR không hợp lệ" });

        var blocked = qr.BeginPay(session);
        if (blocked != null)
            return StatusCode(session.Status == QrPaymentSimulator.Paid ? 409 : 410, new { message = blocked });

        IReadOnlyList<string>? receipts = null;
        try
        {
            var result = await payments.PayByQrAsync(session.StudentUserId, session.StudentId,
                session.Items.Select(i => (i.EnrollmentId, i.Amount)).ToList(), session.Reference);
            if (!result.Success) return StatusCode(result.StatusCode, new { message = result.Message });
            receipts = result.ReceiptNos;
            return Ok(new { message = result.Message, receiptNos = receipts });
        }
        finally
        {
            qr.EndPay(session, receipts);
        }
    }
}
