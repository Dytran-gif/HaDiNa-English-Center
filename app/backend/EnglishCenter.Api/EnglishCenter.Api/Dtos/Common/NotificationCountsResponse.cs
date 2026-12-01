namespace EnglishCenter.Api.Dtos.Common;

// Số thông báo (chấm đỏ) cho Admin / Giáo viên / Học viên. Key khớp với mục menu ở FE.
// Now = giờ máy chủ: FE lưu làm mốc "đã xem" để không lệch giờ giữa trình duyệt và máy chủ.
public record NotificationCountItem(string Key, int Count);

public record NotificationCountsResponse(DateTime Now, List<NotificationCountItem> Items);

public static class NotificationWindow
{
    // Chưa có mốc "đã xem" (lần đầu dùng / máy mới) thì chỉ tính 7 ngày gần nhất
    public static DateTime SinceOrDefault(DateTime? since, DateTime now) => since ?? now.AddDays(-7);
}
