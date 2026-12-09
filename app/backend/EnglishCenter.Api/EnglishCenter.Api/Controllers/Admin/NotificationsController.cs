using System.Security.Claims;
using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Common;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

// Chấm đỏ cho Admin: các yêu cầu đang CHỜ XỬ LÝ (tự hết khi Admin xử lý xong),
// riêng Yêu cầu tư vấn (không có trạng thái) thì tính số mới kể từ lần Admin mở trang đó.
// History: danh sách thông báo cũ (bảng Notifications) theo từng tài khoản Admin.
[ApiController]
[Route("api/admin/notifications")]
[Authorize(Roles = "admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class NotificationsController(AppDbContext db) : ControllerBase
{
    // GET api/admin/notifications?consultationsSince=2026-12-01T10:00:00&qrPaymentsSince=...
    [HttpGet]
    public async Task<NotificationCountsResponse> Get([FromQuery] DateTime? consultationsSince, [FromQuery] DateTime? qrPaymentsSince)
    {
        var now = AppTime.Now;
        var consultationsFrom = NotificationWindow.SinceOrDefault(consultationsSince, now);
        var qrPaymentsFrom = NotificationWindow.SinceOrDefault(qrPaymentsSince, now);

        var transfers = await db.Payments.AsNoTracking()
            .CountAsync(p => p.Status == PaymentService.Pending && p.Kind == PaymentService.KindPayment);
        var reviews = await db.TeacherReviews.AsNoTracking().CountAsync(r => !r.IsPublished);
        var consultations = await db.ConsultationRequests.AsNoTracking().CountAsync(c => c.CreatedAt > consultationsFrom);
        // Tiền học phí đã về qua mã QR (cổng thanh toán tự xác nhận) kể từ lần Admin mở trang Học phí
        var qrPayments = await db.Payments.AsNoTracking().CountAsync(p => p.Status == PaymentService.Confirmed
            && p.Kind == PaymentService.KindPayment && p.ConfirmedByUserId == null
            && p.TransferRef != null && p.TransferRef.StartsWith(QrPaymentSimulator.RefPrefix) && p.ConfirmedAt > qrPaymentsFrom);

        // Lịch sử thông báo (DB)
        var userId = CurrentUserId();
        var historyItems = new List<NotificationHistoryItem>();
        if (userId > 0)
        {
            await NotificationService.SyncAsync(db, "admin", userId);
            // Bỏ thông báo "Đăng ký khóa học chờ xếp lớp" cũ: trang đó đã gỡ (05/12/2026)
            var history = (await NotificationService.HistoryAsync(db, "admin", userId))
                .Where(n => n.Type != "course-registrations").ToList();
            var receipts = await QrReceiptsAsync(history);
            historyItems = history.Select(n => new NotificationHistoryItem(n.Id, n.Type, n.Detail, n.OccurredAt, n.ReadAt != null,
                receipts.TryGetValue(n.Id, out var receiptNo) ? $"/portal/payments?tab=receipts&search={Uri.EscapeDataString(receiptNo)}" : null))   // trang FE (cổng /portal, URL không chứa vai trò)
                .ToList();
        }

        return new NotificationCountsResponse(now, new List<NotificationCountItem>
        {
            new("payments", transfers),
            new("reviews", reviews),
            new("consultations", consultations),
            new("qr-payments", qrPayments),
        }, historyItems);
    }

    // POST api/admin/notifications/read { ids?: number[], types?: string[] }
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead([FromBody] MarkReadRequest request)
    {
        var userId = CurrentUserId();
        if (userId <= 0) return Unauthorized(new { message = "Token không hợp lệ" });
        var updated = await NotificationService.MarkReadAsync(db, "admin", userId, request.Ids, request.Types);
        return Ok(new { updated });
    }

    // Thông báo qr-payments -> số biên lai (tách paymentId từ DedupeKey "...:qr-payments:qrpay:{id}"), để bấm vào mở đúng phiếu
    private async Task<Dictionary<int, string>> QrReceiptsAsync(List<Entities.Notification> history)
    {
        var byPayment = new Dictionary<int, int>();   // paymentId -> notificationId
        foreach (var n in history.Where(n => n.Type == "qr-payments"))
        {
            var at = n.DedupeKey.LastIndexOf(NotificationService.QrPaySource, StringComparison.Ordinal);
            if (at >= 0 && int.TryParse(n.DedupeKey[(at + NotificationService.QrPaySource.Length)..], out var paymentId))
                byPayment[paymentId] = n.Id;
        }
        if (byPayment.Count == 0) return [];
        var ids = byPayment.Keys.ToList();
        var receipts = await db.Payments.AsNoTracking()
            .Where(p => ids.Contains(p.Id) && p.ReceiptNo != null)
            .Select(p => new { p.Id, p.ReceiptNo }).ToListAsync();
        return receipts.ToDictionary(p => byPayment[p.Id], p => p.ReceiptNo!);
    }

    private int CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
}
