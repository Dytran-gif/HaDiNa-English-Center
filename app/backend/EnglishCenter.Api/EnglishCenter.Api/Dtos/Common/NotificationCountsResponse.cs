namespace EnglishCenter.Api.Dtos.Common;

// Số thông báo (chấm đỏ) cho Admin / Giáo viên / Học viên. Key khớp với mục menu ở FE.
// Now = giờ máy chủ: FE lưu làm mốc "đã xem" để không lệch giờ giữa trình duyệt và máy chủ.
public record NotificationCountItem(string Key, int Count);

// Một thông báo trong lịch sử (bảng Notifications).
// Link: đường dẫn riêng khi bấm (vd Admin qr-payments -> đúng biên lai); null = trang của mục (FE tự chọn).
public record NotificationHistoryItem(int Id, string Type, string? Detail, DateTime At, bool Read, string? Link = null);

public record NotificationCountsResponse(DateTime Now, List<NotificationCountItem> Items,
    List<NotificationHistoryItem> History);

// POST đánh dấu đã xem: theo danh sách Id, hoặc theo loại (mở đúng trang thì cả mục đó coi như đã xem)
public record MarkReadRequest(List<int>? Ids, List<string>? Types);

public static class NotificationWindow
{
    // Chưa có mốc "đã xem" (lần đầu dùng / máy mới) thì chỉ tính 7 ngày gần nhất
    public static DateTime SinceOrDefault(DateTime? since, DateTime now) => since ?? now.AddDays(-7);
}
