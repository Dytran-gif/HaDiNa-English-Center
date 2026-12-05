// Báo cho chuông thông báo (components/layout/useNotifications) rằng số đếm vừa đổi do chính người dùng thao tác
// (vd Admin xóa / ghi danh yêu cầu tư vấn, xác nhận phiếu thu, duyệt đánh giá): chuông hỏi lại MỘT lần thay vì chờ lượt hỏi định kỳ.
export const NOTIFICATIONS_CHANGED = "notifications-changed";

export function notifyNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}
